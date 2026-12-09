import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { DesignDocument } from '#lib/document/types.js';
import { drawFitted, paintVideoChrome } from '#lib/video/chrome.js';
import { clampTrim, VIDEO_FPS, videoOutputSize } from '#lib/video/settings.js';

export type ExportResult = {
  blob: Blob;
  filename: string;
  format: 'mp4' | 'webm';
  note: string;
};

export type ExportJob = {
  doc: DesignDocument;
  file: Blob;
  logo?: Blob | null;
  signal: AbortSignal;
  onProgress: (value: number) => void;
};

function filename(doc: DesignDocument, ext: string) {
  const base = (doc.export.filename || 'chameleon-video').replace(/\.(png|mp4|webm)$/i, '');
  return `${base}.${ext}`;
}

function seek(video: HTMLVideoElement, time: number) {
  const target = Math.max(0, time);
  return new Promise<void>((resolve) => {
    const finish = () => {
      video.removeEventListener('seeked', finish);
      resolve();
    };
    if (Math.abs(video.currentTime - target) < 0.02 && video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = window.setTimeout(finish, 700);
    video.addEventListener('seeked', () => {
      window.clearTimeout(timer);
      finish();
    }, { once: true });
    video.currentTime = target;
  });
}

async function loadVideo(file: Blob) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('style', 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none');
  document.body.appendChild(video);
  video.src = URL.createObjectURL(file);
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error('The video could not be read.'));
  });
  return video;
}

function paintFrame(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  doc: DesignDocument,
  width: number,
  height: number,
  elapsed: number,
  logo: CanvasImageSource | null
) {
  const background = doc.canvas.background;
  const fit = background.type === 'video' ? background.fit : 'cover';
  const focus = background.type === 'video' ? background.focus : { x: 0.5, y: 0.5 };
  context.fillStyle = background.type === 'video' ? background.fallback : '#101216';
  context.fillRect(0, 0, width, height);
  if (video.readyState >= 2 && video.videoWidth) drawFitted(context, video, width, height, fit, focus);
  paintVideoChrome(context, doc, width, height, elapsed, { logo, drawIcons: true });
}

async function loadLogo(blob?: Blob | null) {
  if (!blob) return null;
  const img = new Image();
  const url = URL.createObjectURL(blob);
  img.src = url;
  try {
    await img.decode();
    return img;
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

async function soundtrack(file: Blob, start: number, end: number) {
  if (typeof AudioContext !== 'function' || typeof AudioEncoder !== 'function') return null;
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const rate = buffer.sampleRate;
    const channels = Math.min(2, buffer.numberOfChannels);
    const supported = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: rate,
      numberOfChannels: channels,
      bitrate: 128_000
    });
    if (!supported.supported) return null;
    const from = Math.max(0, Math.floor(start * rate));
    const to = Math.min(buffer.length, Math.max(from + 1, Math.floor(end * rate)));
    return { buffer, rate, channels, from, to };
  } catch {
    return null;
  } finally {
    await context.close();
  }
}

async function writeAudio(
  muxer: Muxer<ArrayBufferTarget>,
  audio: NonNullable<Awaited<ReturnType<typeof soundtrack>>>,
  signal: AbortSignal
) {
  const encoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: () => undefined
  });
  encoder.configure({
    codec: 'mp4a.40.2',
    sampleRate: audio.rate,
    numberOfChannels: audio.channels,
    bitrate: 128_000
  });
  const chunk = 4096;
  for (let offset = audio.from; offset < audio.to; offset += chunk) {
    if (signal.aborted) throw new Error('Export cancelled.');
    const frames = Math.min(chunk, audio.to - offset);
    const planar = new Float32Array(frames * audio.channels);
    for (let channel = 0; channel < audio.channels; channel += 1) {
      planar.set(audio.buffer.getChannelData(channel).subarray(offset, offset + frames), channel * frames);
    }
    const data = new AudioData({
      format: 'f32-planar',
      sampleRate: audio.rate,
      numberOfFrames: frames,
      numberOfChannels: audio.channels,
      timestamp: Math.round(((offset - audio.from) / audio.rate) * 1e6),
      data: planar
    });
    encoder.encode(data);
    data.close();
  }
  await encoder.flush();
  encoder.close();
}

async function exportMp4(job: ExportJob, video: HTMLVideoElement, logo: CanvasImageSource | null): Promise<ExportResult> {
  const { doc, file, signal, onProgress } = job;
  const { width, height } = videoOutputSize(doc.canvas.aspectRatio ?? '9/16');
  const trim = clampTrim(doc.video?.trimStart ?? 0, doc.video?.trimEnd ?? 0, video.duration || doc.video?.sourceDuration || 0);
  const frames = Math.max(1, Math.ceil((trim.end - trim.start) * VIDEO_FPS));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('The video frame could not be prepared.');
  const audio = await soundtrack(file, trim.start, trim.end);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: VIDEO_FPS },
    ...(audio ? { audio: { codec: 'aac' as const, numberOfChannels: audio.channels, sampleRate: audio.rate } } : {}),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset'
  });
  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      encoderError = error instanceof Error ? error : new Error(String(error));
    }
  });
  const baseline = await VideoEncoder.isConfigSupported({ codec: 'avc1.420028', width, height, bitrate: 4_500_000 });
  videoEncoder.configure({
    codec: baseline.supported ? 'avc1.420028' : 'avc1.4d0028',
    width,
    height,
    bitrate: 4_500_000,
    framerate: VIDEO_FPS,
    avc: { format: 'avc' }
  });
  for (let index = 0; index < frames; index += 1) {
    if (signal.aborted) throw new Error('Export cancelled.');
    if (encoderError) throw encoderError;
    const time = Math.min(trim.start + index / VIDEO_FPS, Math.max(trim.start, (video.duration || trim.end) - 0.04));
    await seek(video, time);
    paintFrame(context, video, doc, width, height, time - trim.start, logo);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((index / VIDEO_FPS) * 1e6),
      duration: Math.round(1e6 / VIDEO_FPS)
    });
    videoEncoder.encode(frame, { keyFrame: index % 30 === 0 });
    frame.close();
    onProgress(((index + 1) / frames) * (audio ? 0.82 : 0.94));
  }
  await videoEncoder.flush();
  videoEncoder.close();
  if (audio) {
    await writeAudio(muxer, audio, signal);
    onProgress(0.98);
  }
  if (signal.aborted) throw new Error('Export cancelled.');
  muxer.finalize();
  onProgress(1);
  return {
    blob: new Blob([target.buffer], { type: 'video/mp4' }),
    filename: filename(doc, 'mp4'),
    format: 'mp4',
    note: [
      audio ? 'MP4 with the original audio.' : 'MP4 without audio. This browser cannot encode the soundtrack.',
      trim.limited ? `Only the first ${Math.round(trim.end - trim.start)} seconds were exported.` : ''
    ].filter(Boolean).join(' ')
  };
}

async function exportWebm(job: ExportJob, video: HTMLVideoElement, logo: CanvasImageSource | null): Promise<ExportResult> {
  const { doc, signal, onProgress } = job;
  const { width, height } = videoOutputSize(doc.canvas.aspectRatio ?? '9/16');
  const trim = clampTrim(doc.video?.trimStart ?? 0, doc.video?.trimEnd ?? 0, video.duration || 0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('The video frame could not be prepared.');
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ? 'video/webm;codecs=vp8,opus' : 'video/webm';
  const stream = canvas.captureStream(VIDEO_FPS);
  const captured = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
  captured?.getAudioTracks().forEach((track) => stream.addTrack(track));
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) parts.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  await seek(video, trim.start);
  recorder.start(200);
  const started = performance.now();
  await video.play();
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal.aborted) {
        video.pause();
        reject(new Error('Export cancelled.'));
        return;
      }
      const elapsed = video.currentTime - trim.start;
      paintFrame(context, video, doc, width, height, elapsed, logo);
      onProgress(Math.min(0.98, elapsed / Math.max(0.2, trim.end - trim.start)));
      if (video.currentTime >= trim.end - 0.05 || performance.now() - started > (trim.end - trim.start) * 1000 + 1500) {
        video.pause();
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  await stopped;
  onProgress(1);
  return {
    blob: new Blob(parts, { type: 'video/webm' }),
    filename: filename(doc, 'webm'),
    format: 'webm',
    note: 'WebM, because this browser cannot encode an MP4.'
  };
}

export async function exportVideo(job: ExportJob): Promise<ExportResult> {
  const video = await loadVideo(job.file);
  const logo = await loadLogo(job.logo);
  try {
    if (typeof VideoEncoder === 'function') {
      try {
        return await exportMp4(job, video, logo);
      } catch (error) {
        if (job.signal.aborted || (error instanceof Error && error.message === 'Export cancelled.')) throw error;
        console.error(error);
      }
    }
    return await exportWebm(job, video, logo);
  } finally {
    URL.revokeObjectURL(video.src);
    video.remove();
    if (logo) URL.revokeObjectURL(logo.src);
  }
}
