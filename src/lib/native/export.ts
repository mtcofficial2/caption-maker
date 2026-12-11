import { Capacitor } from '@capacitor/core';
import { ensureVideoFonts } from '#lib/catalog/fonts.js';
import type { ExportJob, ExportResult } from '#lib/video/export.js';
import { chameleon } from '#lib/native/plugin.js';
import { probeVideo, renderOverlayPng } from '#lib/video/pipeline.js';
import { clampTrim, exportBitrate, exportFrameSize } from '#lib/video/settings.js';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      const comma = value.indexOf(',');
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reject(reader.error ?? new Error('The video could not be prepared.'));
    reader.readAsDataURL(blob);
  });
}

export async function pickDeviceVideo() {
  return chameleon.pickVideo();
}

export function deviceVideoUrl(path: string) {
  return Capacitor.convertFileSrc(path);
}

export async function transcodeDeviceVideo() {
  return chameleon.transcode();
}

export async function exportVideoNative(job: ExportJob): Promise<ExportResult> {
  await ensureVideoFonts(job.doc);
  const logo = job.logo ? await createImageBitmap(job.logo).catch(() => null) : null;
  const handle = await chameleon.addListener('progress', (event) => {
    job.onProgress(0.25 + Math.max(0, Math.min(1, event.value)) * 0.75);
  });
  const abort = () => {
    void chameleon.cancel();
  };
  job.signal.addEventListener('abort', abort);
  try {
    if (job.signal.aborted) throw new Error('Export cancelled.');
    const probed = job.known ?? (await probeVideo(job.file));
    const background = job.doc.canvas.background;
    const fit = background.type === 'video' ? background.fit : 'cover';
    const letterbox = background.type === 'video' && background.fallback ? background.fallback : '#101216';
    const focus = background.type === 'video' ? background.focus : { x: 0.5, y: 0.5 };
    const quality = job.doc.video?.exportQuality === '720' ? '720' : '1080';
    const size = exportFrameSize({
      aspect: job.doc.canvas.aspectRatio ?? '9/16',
      quality,
      sourceWidth: probed.width,
      sourceHeight: probed.height,
      fit
    });
    const trim = clampTrim(job.doc.video?.trimStart ?? 0, job.doc.video?.trimEnd ?? 0, probed.duration);
    const overlay = await renderOverlayPng(job.doc, size.width, size.height, logo);
    if (!job.sourcePath) {
      await chameleon.beginFile();
      const chunk = 512 * 1024;
      for (let offset = 0; offset < job.file.size; offset += chunk) {
        if (job.signal.aborted) throw new Error('Export cancelled.');
        await chameleon.appendFile({ data: await blobToBase64(job.file.slice(offset, offset + chunk)) });
        job.onProgress(Math.min(0.2, ((offset + chunk) / Math.max(1, job.file.size)) * 0.2));
      }
    }
    const filename = (job.doc.export.filename || 'chameleon-video').replace(/\.(png|mp4|webm)$/i, '') + '.mp4';
    const saved = await chameleon.export({
      overlay: await blobToBase64(overlay),
      width: size.width,
      height: size.height,
      trimStart: trim.start,
      trimEnd: trim.end,
      fit,
      background: letterbox,
      focusX: focus.x,
      focusY: focus.y,
      bitrate: exportBitrate(size.width, size.height),
      filename,
      limitedBySource: size.limitedBySource,
      quality,
      ...(job.sourcePath ? { sourcePath: job.sourcePath } : {})
    });
    job.onProgress(1);
    const limit = size.limitedBySource ? ` The source is smaller than ${quality}p, so the export stays at the source size.` : '';
    return {
      blob: new Blob(),
      filename,
      format: 'mp4',
      note: `MP4 at ${size.width}×${size.height}, encoded on the device with the hardware video encoder.${limit} ${saved.note}`,
      delivered: 'device'
    };
  } finally {
    job.signal.removeEventListener('abort', abort);
    await handle.remove();
    logo?.close();
  }
}
