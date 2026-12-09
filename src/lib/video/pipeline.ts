import {
  ALL_FORMATS,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  type InputVideoTrack,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeAudio
} from 'mediabunny';
import type { DesignDocument } from '#lib/document/types.js';
import { paintCompositedFrame } from '#lib/video/composite.js';
import { acceptFrame } from '#lib/video/frames.js';
import { clampTrim, exportBitrate, exportFrameSize, type ExportQuality } from '#lib/video/settings.js';

export type ExportSignal = { readonly aborted: boolean };

export type EncodedVideo = {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  frames: number;
  codec: string;
  acceleration: 'prefer-hardware' | 'prefer-software' | 'no-preference';
  audio: boolean;
  limitedBySource: boolean;
  quality: ExportQuality;
  trimLimited: boolean;
};

export type Probe = { width: number; height: number; duration: number };

const LEVELS = [
  { macroblocks: 8192, bitrate: 20_000_000, id: '28' },
  { macroblocks: 8704, bitrate: 50_000_000, id: '2a' },
  { macroblocks: 22080, bitrate: 135_000_000, id: '32' },
  { macroblocks: 36864, bitrate: 240_000_000, id: '33' }
];

function cancelled() {
  return new Error('Export cancelled.');
}

async function* openDecodedFrames(
  videoTrack: InputVideoTrack,
  start: number,
  end: number
): AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number }> {
  const attempts = ['prefer-hardware', 'no-preference', 'prefer-software'] as const;
  let lastError: unknown;
  for (const hardwareAcceleration of attempts) {
    const sink = new CanvasSink(videoTrack, {
      poolSize: 2,
      decoderOptions: { hardwareAcceleration }
    });
    const iterator = sink.canvases(start, end);
    try {
      const first = await Promise.race([
        iterator.next(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('The decoder timed out.')), 8000))
      ]);
      if (!first.done) yield first.value;
      yield* iterator;
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('This browser cannot decode this video.');
}

function webKit() {
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return /AppleWebKit/i.test(agent) && !/Chrome|Chromium|Edg|OPR|Android|CriOS/i.test(agent);
}

function avcCodec(profile: '64' | '4d' | '42', width: number, height: number, bitrate: number) {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const level = LEVELS.find((item) => macroblocks <= item.macroblocks && bitrate <= item.bitrate) ?? LEVELS[LEVELS.length - 1];
  const constraints = profile === '42' ? '40' : '00';
  return `avc1.${profile}${constraints}${level.id}`;
}

function avcConfig(
  codec: string,
  width: number,
  height: number,
  bitrate: number,
  hardwareAcceleration: 'prefer-hardware' | 'prefer-software' | 'no-preference',
  bitrateMode: 'constant' | 'variable'
): VideoEncoderConfig {
  return {
    codec,
    width,
    height,
    bitrate,
    bitrateMode,
    latencyMode: 'quality',
    hardwareAcceleration,
    avc: { format: 'avc' }
  };
}

/** isConfigSupported can report success for a config that configure() then rejects. */
async function encoderConfigWorks(config: VideoEncoderConfig): Promise<boolean> {
  try {
    const support = await VideoEncoder.isConfigSupported(config);
    if (!support.supported) return false;
    const encoder = new VideoEncoder({
      output() {},
      error() {}
    });
    try {
      encoder.configure(config);
      return true;
    } finally {
      encoder.close();
    }
  } catch {
    return false;
  }
}

async function selectEncoder(width: number, height: number, bitrate: number): Promise<{
  fullCodecString: string;
  hardwareAcceleration: 'prefer-hardware' | 'prefer-software' | 'no-preference';
  bitrateMode: 'constant' | 'variable';
}> {
  const profiles = webKit() ? (['4d', '64', '42'] as const) : (['64', '4d', '42'] as const);
  const accelerations = ['prefer-hardware', 'no-preference', 'prefer-software'] as const;
  const modes = ['variable', 'constant'] as const;
  for (const hardwareAcceleration of accelerations) {
    for (const profile of profiles) {
      for (const bitrateMode of modes) {
        const fullCodecString = avcCodec(profile, width, height, bitrate);
        const config = avcConfig(fullCodecString, width, height, bitrate, hardwareAcceleration, bitrateMode);
        if (await encoderConfigWorks(config)) return { fullCodecString, hardwareAcceleration, bitrateMode };
      }
    }
  }
  throw new Error('This browser cannot encode an MP4.');
}

function drawingContext(width: number, height: number, alpha: boolean) {
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });
  const read = (options: CanvasRenderingContext2DSettings) =>
    canvas.getContext('2d', options) as CanvasRenderingContext2D | null;
  let context: CanvasRenderingContext2D | null = null;
  try {
    context = read({ alpha, desynchronized: true });
  } catch {
    context = read({ alpha });
  }
  return { canvas, context };
}

export async function probeVideo(file: Blob): Promise<Probe> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('This video has no picture.');
    const [width, height, duration] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight(), track.computeDuration()]);
    return { width, height, duration };
  } finally {
    input.dispose();
  }
}

export async function renderOverlayPng(
  doc: DesignDocument,
  width: number,
  height: number,
  logo: CanvasImageSource | null
): Promise<Blob> {
  const { canvas, context } = drawingContext(width, height, true);
  if (!context) throw new Error('The caption overlay could not be prepared.');
  paintCompositedFrame(context, doc, null, { width, height }, 1, logo, true);
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: 'image/png' });
  }
  return new Promise((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The caption overlay could not be prepared.'));
    }, 'image/png');
  });
}

export function describeExport(info: EncodedVideo): string {
  const profile = info.codec.includes('avc1.64')
    ? 'H.264 High profile'
    : info.codec.includes('avc1.4d')
      ? 'H.264 Main profile'
      : info.codec.includes('avc1.42')
        ? 'H.264 Baseline profile'
        : 'H.264';
  return [
    `MP4 at ${info.width}×${info.height}, ${profile}, ${
      info.acceleration === 'prefer-hardware'
        ? 'hardware encoder.'
        : info.acceleration === 'prefer-software'
          ? 'software encoder.'
          : 'hardware encoder when the browser provides one.'
    }`,
    info.audio ? 'Includes the original audio.' : 'The soundtrack could not be encoded in this browser.',
    info.limitedBySource ? `The source is smaller than ${info.quality}p, so the export stays at the source size.` : '',
    info.trimLimited ? 'Only the first 3 minutes were exported.' : ''
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Decode each source frame once, paint the caption, and encode it.
 * Frames are not sampled on a timer, so a picture is never repeated to fill 30fps.
 */
export async function encodeCaptionedVideo(options: {
  doc: DesignDocument;
  file: Blob;
  logo: ImageBitmap | null;
  signal: ExportSignal;
  onProgress: (value: number) => void;
}): Promise<EncodedVideo> {
  const { doc, file, signal, onProgress } = options;
  const logo = options.logo;
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    if (signal.aborted) throw cancelled();
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) throw new Error('This video has no picture.');
    if (!(await videoTrack.canDecode())) throw new Error('This browser cannot decode this video.');
    const [displayWidth, displayHeight, duration, stats] = await Promise.all([
      videoTrack.getDisplayWidth(),
      videoTrack.getDisplayHeight(),
      videoTrack.computeDuration(),
      videoTrack.computePacketStats(48)
    ]);
    const background = doc.canvas.background;
    const fit = background.type === 'video' ? background.fit : 'cover';
    const quality: ExportQuality = doc.video?.exportQuality === '720' ? '720' : '1080';
    const size = exportFrameSize({
      aspect: doc.canvas.aspectRatio ?? '9/16',
      quality,
      sourceWidth: displayWidth,
      sourceHeight: displayHeight,
      fit
    });
    const trim = clampTrim(doc.video?.trimStart ?? 0, doc.video?.trimEnd ?? 0, duration);
    const bitrate = exportBitrate(size.width, size.height);
    const encoder = await selectEncoder(size.width, size.height, bitrate);
    const fps = stats.averagePacketRate > 1 ? stats.averagePacketRate : 30;
    const { canvas, context } = drawingContext(size.width, size.height, false);
    const isCanvas =
      (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) ||
      (typeof HTMLCanvasElement !== 'undefined' && canvas instanceof HTMLCanvasElement);
    if (!context || !isCanvas) throw new Error('The video frame could not be prepared.');
    const audioTrack = await input.getPrimaryAudioTrack();
    let audioSource: AudioSampleSource | null = null;
    if (audioTrack && (await audioTrack.canDecode())) {
      const [channels, sampleRate] = await Promise.all([audioTrack.getNumberOfChannels(), audioTrack.getSampleRate()]);
      const audioQuality = new Quality({ bitrate: 128_000 });
      if (await canEncodeAudio('aac', { numberOfChannels: Math.min(2, channels), sampleRate, quality: audioQuality })) {
        audioSource = new AudioSampleSource({ codec: 'aac', quality: audioQuality });
      }
    }
    const target = new BufferTarget();
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target
    });
    let codec = encoder.fullCodecString;
    const videoSource = new CanvasSource(canvas, {
      codec: 'avc',
      quality: new Quality({ bitrate, bitrateMode: encoder.bitrateMode }),
      hardwareAcceleration: encoder.hardwareAcceleration,
      latencyMode: 'quality',
      keyFrameInterval: 2,
      fullCodecString: encoder.fullCodecString,
      onEncoderConfig: (config) => {
        codec = config.codec;
      }
    });
    output.addVideoTrack(videoSource);
    if (audioSource) output.addAudioTrack(audioSource);
    let frames = 0;
    try {
      await output.start();
      const decoded = await openDecodedFrames(videoTrack, trim.start, trim.end);
      let previous = -1;
      const span = Math.max(0.001, trim.end - trim.start);
      for await (const wrapped of decoded) {
        if (signal.aborted) throw cancelled();
        const sampleDuration = wrapped.duration > 0 ? wrapped.duration : 1 / fps;
        const timing = acceptFrame(previous, { timestamp: wrapped.timestamp, duration: sampleDuration }, trim.start, trim.end);
        if (!timing) continue;
        previous = timing.timestamp;
        paintCompositedFrame(context, doc, wrapped.canvas, size, timing.timestamp, logo, false);
        await videoSource.add(timing.timestamp, timing.duration);
        frames += 1;
        onProgress(Math.min(0.9, ((timing.timestamp + timing.duration) / span) * 0.9));
      }
      if (!frames) throw new Error('The selection has no video frames.');
      if (audioSource && audioTrack) {
        const audioSink = new AudioSampleSink(audioTrack);
        for await (const sample of audioSink.samples(trim.start, trim.end)) {
          if (signal.aborted) throw cancelled();
          let current = sample;
          try {
            if (current.timestamp < trim.start - 0.0001) {
              const skip = Math.round((trim.start - current.timestamp) * current.sampleRate);
              if (skip >= current.numberOfFrames) continue;
              const trimmed = current.trim(Math.max(0, skip));
              current.close();
              current = trimmed;
            }
            if (current.timestamp + current.duration > trim.end + 0.0001) {
              const keep = Math.max(1, Math.floor((trim.end - current.timestamp) * current.sampleRate));
              if (keep < current.numberOfFrames) {
                const trimmed = current.trim(0, keep);
                current.close();
                current = trimmed;
              }
            }
            current.setTimestamp(Math.max(0, current.timestamp - trim.start));
            if (current.numberOfFrames < 1) continue;
            await audioSource.add(current);
          } finally {
            current.close();
          }
        }
        onProgress(0.98);
      }
      if (signal.aborted) throw cancelled();
      await output.finalize();
    } catch (error) {
      if (output.state !== 'finalized') await output.cancel().catch(() => undefined);
      throw error;
    }
    if (!target.buffer) throw new Error('The video file could not be finished.');
    onProgress(1);
    return {
      buffer: target.buffer,
      width: size.width,
      height: size.height,
      frames,
      codec,
      acceleration: encoder.hardwareAcceleration,
      audio: Boolean(audioSource),
      limitedBySource: size.limitedBySource,
      quality,
      trimLimited: trim.limited
    };
  } finally {
    input.dispose();
    logo?.close();
  }
}
