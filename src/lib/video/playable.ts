import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } from 'mediabunny';

export type ImportRoute = 'keep' | 'web' | 'native';

/** Keep a file the editor can already play. Otherwise transcode with WebCodecs, then the Android decoder. */
export function importRoute(canPlay: boolean, canDecode: boolean, native: boolean): ImportRoute {
  if (canPlay) return 'keep';
  if (canDecode) return 'web';
  if (native) return 'native';
  return 'keep';
}

export function evenPlaybackSize(width: number, height: number): { width: number; height: number } {
  const longEdge = Math.max(width, height);
  const scale = longEdge > 1920 ? 1920 / longEdge : 1;
  const even = (value: number) => Math.max(2, Math.floor((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

export function videoElementCanPlay(file: Blob): Promise<boolean> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.remove();
      resolve(ok && video.videoWidth > 0);
    };
    const timer = window.setTimeout(() => finish(false), 8000);
    video.onloadeddata = () => finish(true);
    video.onerror = () => finish(false);
    video.src = url;
  });
}

export async function webCodecsCanDecode(file: Blob): Promise<boolean> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return false;
    return await track.canDecode();
  } catch {
    return false;
  } finally {
    input.dispose();
  }
}

export async function transcodeWithWebCodecs(file: Blob): Promise<Blob> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  try {
    const track = await input.getPrimaryVideoTrack();
    const size = track ? evenPlaybackSize(await track.getDisplayWidth(), await track.getDisplayHeight()) : undefined;
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        codec: 'avc',
        hardwareAcceleration: 'prefer-hardware',
        ...(size ? { width: size.width, height: size.height, fit: 'contain' as const } : {})
      },
      audio: { codec: 'aac' }
    });
    if (!conversion.isValid) throw new Error('This video could not be converted for the editor.');
    await conversion.execute();
    if (!target.buffer) throw new Error('This video could not be converted for the editor.');
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    input.dispose();
  }
}

export async function ensurePlayable(file: Blob, nativeTranscode?: (file: Blob) => Promise<Blob>): Promise<Blob> {
  if (!file.size) return file;
  const canPlay = await videoElementCanPlay(file).catch(() => false);
  const canDecode = canPlay ? false : await webCodecsCanDecode(file).catch(() => false);
  const route = importRoute(canPlay, canDecode, Boolean(nativeTranscode));
  if (route === 'keep') return file;
  try {
    if (route === 'web') return await transcodeWithWebCodecs(file);
    if (nativeTranscode) return await nativeTranscode(file);
  } catch (error) {
    console.error(error);
  }
  return file;
}
