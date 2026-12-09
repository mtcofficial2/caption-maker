import type { DesignDocument } from '#lib/document/types.js';
import { drawFitted, paintVideoChrome } from '#lib/video/chrome.js';

export function paintCompositedFrame(
  context: CanvasRenderingContext2D,
  doc: DesignDocument,
  source: CanvasImageSource | null,
  output: { width: number; height: number },
  elapsed: number,
  logo: CanvasImageSource | null,
  transparent = false
) {
  const designW = doc.canvas.width || output.width;
  const designH = doc.canvas.height || output.height;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in context) context.imageSmoothingQuality = 'high';
  if (transparent) {
    context.clearRect(0, 0, output.width, output.height);
  } else {
    const background = doc.canvas.background;
    context.fillStyle = background.type === 'video' ? background.fallback : '#101216';
    context.fillRect(0, 0, output.width, output.height);
    if (source) {
      const fit = background.type === 'video' ? background.fit : 'cover';
      const focus = background.type === 'video' ? background.focus : { x: 0.5, y: 0.5 };
      drawFitted(context, source, output.width, output.height, fit, focus);
    }
  }
  const scaleX = designW > 0 ? output.width / designW : 1;
  const scaleY = designH > 0 ? output.height / designH : 1;
  context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  paintVideoChrome(context, doc, designW, designH, elapsed, { logo, drawIcons: true });
  context.setTransform(1, 0, 0, 1, 0, 0);
}
