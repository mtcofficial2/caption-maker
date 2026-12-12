import { Capacitor } from '@capacitor/core';
import { ensureVideoFonts } from '#lib/catalog/fonts.js';
import type { DesignDocument } from '#lib/document/types.js';
import { paintCompositedFrame } from '#lib/video/composite.js';
import { describeExport, encodeCaptionedVideo, type EncodedVideo, type ExportSignal } from '#lib/video/pipeline.js';
import { clampTrim, videoOutputSize } from '#lib/video/settings.js';

export type ExportResult = {
  blob: Blob;
  filename: string;
  format: 'mp4' | 'webm';
  note: string;
  /** `device` means a phone already stored or shared the file. */
  delivered?: 'file' | 'device';
};

export type ExportJob = {
  doc: DesignDocument;
  file: Blob;
  logo?: Blob | null;
  signal: AbortSignal;
  onProgress: (value: number) => void;
  sourcePath?: string;
  known?: { width: number; height: number; duration: number };
};

function filename(doc: DesignDocument, ext: string) {
  const base = (doc.export.filename || 'chameleon-video').replace(/\.(png|mp4|webm)$/i, '');
  return `${base}.${ext}`;
}

function isCancel(error: unknown) {
  return error instanceof Error && error.message === 'Export cancelled.';
}

class WorkerStartupError extends Error {}

function hasWebCodecs() {
  return typeof VideoEncoder === 'function' && typeof VideoDecoder === 'function' && typeof VideoFrame === 'function';
}

function resultFromEncoded(doc: DesignDocument, encoded: EncodedVideo): ExportResult {
  return {
    blob: new Blob([encoded.buffer], { type: 'video/mp4' }),
    filename: filename(doc, 'mp4'),
    format: 'mp4',
    note: describeExport(encoded),
    delivered: 'file'
  };
}

async function encodeOnMain(job: ExportJob): Promise<ExportResult> {
  await ensureVideoFonts(job.doc);
  const logo = job.logo ? await createImageBitmap(job.logo).catch(() => null) : null;
  const encoded = await encodeCaptionedVideo({
    doc: job.doc,
    file: job.file,
    logo,
    signal: job.signal,
    onProgress: job.onProgress
  });
  return resultFromEncoded(job.doc, encoded);
}

function exportInWorker(job: ExportJob): Promise<ExportResult> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' });
    } catch (error) {
      reject(new WorkerStartupError(error instanceof Error ? error.message : 'The export worker could not start.'));
      return;
    }
    let settled = false;
    let started = false;
    const finish = (error?: Error, result?: ExportResult) => {
      if (settled) return;
      settled = true;
      job.signal.removeEventListener('abort', abort);
      worker.terminate();
      if (result) resolve(result);
      else reject(error ?? new Error('The video could not be created.'));
    };
    const abort = () => worker.postMessage({ type: 'cancel' });
    job.signal.addEventListener('abort', abort);
    worker.onerror = () => {
      finish(started ? new Error('The video could not be created.') : new WorkerStartupError('The export worker could not start.'));
    };
    worker.onmessage = (event: MessageEvent<{ type: string; value?: number; message?: string } & Partial<EncodedVideo>>) => {
      const data = event.data;
      if (data.type === 'progress' && typeof data.value === 'number') {
        started = true;
        job.onProgress(data.value);
        return;
      }
      if (data.type === 'error') {
        const message = data.message || 'The video could not be created.';
        if (message === 'Export cancelled.') finish(new Error(message));
        else finish(started ? new Error(message) : new WorkerStartupError(message));
        return;
      }
      if (data.type === 'done' && data.buffer && data.width && data.height) {
        finish(
          undefined,
          resultFromEncoded(job.doc, {
            buffer: data.buffer,
            width: data.width,
            height: data.height,
            frames: data.frames ?? 0,
            codec: data.codec ?? '',
            acceleration: data.acceleration === 'prefer-software' || data.acceleration === 'no-preference' ? data.acceleration : 'prefer-hardware',
            audio: Boolean(data.audio),
            limitedBySource: Boolean(data.limitedBySource),
            quality: data.quality === '720' ? '720' : '1080',
            trimLimited: Boolean(data.trimLimited)
          })
        );
      }
    };
    worker.postMessage({ type: 'start', doc: job.doc, file: job.file, logo: job.logo ?? null });
  });
}

async function exportWithWebCodecs(job: ExportJob): Promise<ExportResult> {
  const workerReady = typeof Worker === 'function' && typeof OffscreenCanvas === 'function';
  if (workerReady) {
    try {
      return await exportInWorker(job);
    } catch (error) {
      if (isCancel(error) || job.signal.aborted) throw error instanceof Error ? error : new Error('Export cancelled.');
      if (!(error instanceof WorkerStartupError)) throw error;
      console.error(error);
    }
  }
  return encodeOnMain(job);
}

function seek(video: HTMLVideoElement, time: number) {
  const target = Math.max(0, time);
  return new Promise<void>((resolve) => {
    const finish = () => {
      video.removeEventListener('seeked', finish);
      if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(() => resolve());
      else resolve();
    };
    if (Math.abs(video.currentTime - target) < 0.001 && video.readyState >= 2) {
      finish();
      return;
    }
    const timer = window.setTimeout(finish, 700);
    video.addEventListener(
      'seeked',
      () => {
        window.clearTimeout(timer);
        finish();
      },
      { once: true }
    );
    video.currentTime = target;
  });
}

async function loadVideo(file: Blob) {
  const video = document.createElement('video');
  video.muted = true; // Hidden decoder only. The export copies the source audio track separately.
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

async function exportWebm(job: ExportJob, video: HTMLVideoElement, logo: CanvasImageSource | null): Promise<ExportResult> {
  const { doc, signal, onProgress } = job;
  const { width, height } = videoOutputSize(doc.canvas.aspectRatio ?? '9/16', doc.video?.exportQuality === '720' ? '720' : '1080');
  const trim = clampTrim(doc.video?.trimStart ?? 0, doc.video?.trimEnd ?? 0, video.duration || 0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('The video frame could not be prepared.');
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ? 'video/webm;codecs=vp8,opus' : 'video/webm';
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  const captured = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
  captured?.getAudioTracks().forEach((item) => stream.addTrack(item));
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
  let lastTime = -1;
  await video.play();
  const span = Math.max(0.2, trim.end - trim.start);
  while (video.currentTime < trim.end - 0.05 && performance.now() - started < span * 1000 + 1500) {
    if (signal.aborted) {
      video.pause();
      throw new Error('Export cancelled.');
    }
    await new Promise<void>((resolve) => {
      if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(() => resolve());
      else requestAnimationFrame(() => resolve());
    });
    if (video.currentTime <= lastTime + 0.0005) continue;
    lastTime = video.currentTime;
    paintCompositedFrame(context, doc, video, { width, height }, video.currentTime - trim.start, logo, false);
    track?.requestFrame();
    onProgress(Math.min(0.98, (video.currentTime - trim.start) / span));
  }
  video.pause();
  recorder.stop();
  await stopped;
  onProgress(1);
  return {
    blob: new Blob(parts, { type: 'video/webm' }),
    filename: filename(doc, 'webm'),
    format: 'webm',
    note: 'WebM, because this browser cannot encode an MP4.',
    delivered: 'file'
  };
}

export async function exportVideo(job: ExportJob): Promise<ExportResult> {
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    const { exportVideoNative } = await import('#lib/native/export.js');
    return exportVideoNative(job);
  }
  if (hasWebCodecs()) {
    try {
      return await exportWithWebCodecs(job);
    } catch (error) {
      if (isCancel(error) || job.signal.aborted) throw error instanceof Error ? error : new Error('Export cancelled.');
      console.error(error);
    }
  }
  const video = await loadVideo(job.file);
  const logo = await loadLogo(job.logo);
  try {
    return await exportWebm(job, video, logo);
  } finally {
    URL.revokeObjectURL(video.src);
    video.remove();
    if (logo) URL.revokeObjectURL(logo.src);
  }
}

export type { ExportSignal };
