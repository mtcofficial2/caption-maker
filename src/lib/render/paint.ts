import { fontStack } from '#lib/catalog/fonts.js';
import type { DesignDocument, TextBlock } from '#lib/document/types.js';
import { blockByRole, frameSize, measureCard, type CardLayout } from '#lib/render/layout.js';
import { canvasMeasurer, fitWrapped, type Measurer } from '#lib/render/measure.js';

export type PaintResult = {
  logicalWidth: number;
  logicalHeight: number;
  fileWidth: number;
  fileHeight: number;
  label: string;
  cardLeft: number;
  cardTop: number;
  cardWidth: number;
  cardHeight: number;
};

function roundRectPath(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
}

function paintLines(
  context: CanvasRenderingContext2D,
  lines: string[],
  lineHeight: number,
  left: number,
  top: number,
  align: CanvasTextAlign,
  centerX: number
) {
  context.textBaseline = 'middle';
  context.textAlign = align;
  lines.forEach((line, i) => {
    const y = top + lineHeight * i + lineHeight / 2;
    context.fillText(line, align === 'center' ? centerX : left, y);
  });
}

function paintCard(context: CanvasRenderingContext2D, doc: DesignDocument, box: CardLayout, measurer: Measurer) {
  const mastBlock = blockByRole(doc, 'masthead');
  const headBlock = blockByRole(doc, 'headline');
  const footBlock = blockByRole(doc, 'footer');
  const { width, height, inset, mast: mastFit, foot: footFit, headLines, headSize, headTracking, headLine, headPadTop, mastH, headH, footH, radius } = box;
  context.clearRect(0, 0, width, height);
  context.save();
  roundRectPath(context, 0, 0, width, height, radius);
  context.clip();
  context.fillStyle = headBlock?.fill ?? '#ffffff';
  context.fillRect(0, 0, width, height);
  context.fillStyle = mastBlock?.fill ?? '#0750ad';
  context.fillRect(0, 0, width, mastH);
  if (footH > 0) {
    context.fillStyle = footBlock?.fill ?? mastBlock?.fill ?? '#0750ad';
    context.fillRect(0, mastH + headH, width, footH);
  }
  context.fillStyle = 'rgba(255,255,255,.28)';
  context.fillRect(0, mastH - 1, width, 1);
  if (footH > 0) context.fillRect(0, mastH + headH, width, 1);

  if (mastFit.lines.length && mastBlock) {
    const block = mastFit.lines.length * mastFit.lineHeight;
    const top = (mastH - block) / 2;
    measurer.setFont(mastBlock.font.weight, mastFit.size, fontStack(mastBlock.font.family), mastFit.tracking);
    context.fillStyle = mastBlock.color;
    paintLines(context, mastFit.lines, mastFit.lineHeight, 0, top, 'center', width / 2);
  }

  if (headBlock) {
    measurer.setFont(headBlock.font.weight, headSize, fontStack(headBlock.font.family), headTracking);
    context.fillStyle = headBlock.color;
    paintLines(context, headLines, headLine, inset, mastH + headPadTop, headBlock.align, width / 2);
  }

  if (footH > 0 && footFit.lines.length && footBlock) {
    const block = footFit.lines.length * footFit.lineHeight;
    const top = mastH + headH + (footH - block) / 2;
    measurer.setFont(footBlock.font.weight, footFit.size, fontStack(footBlock.font.family), footFit.tracking);
    context.fillStyle = footBlock.color;
    paintLines(context, footFit.lines, footFit.lineHeight, 0, top, 'center', width / 2);
  }

  context.restore();
  context.save();
  roundRectPath(context, 0.5, 0.5, width - 1, height - 1, Math.max(0, radius - 0.5));
  context.strokeStyle = 'rgba(20, 16, 12, .14)';
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function sourceSize(image: CanvasImageSource): { width: number; height: number } {
  if (image instanceof HTMLImageElement) return { width: image.naturalWidth, height: image.naturalHeight };
  if (image instanceof SVGImageElement) {
    return { width: image.width.baseVal.value || 1, height: image.height.baseVal.value || 1 };
  }
  if (image instanceof HTMLVideoElement) return { width: image.videoWidth || 1, height: image.videoHeight || 1 };
  if (image instanceof VideoFrame) return { width: image.displayWidth || 1, height: image.displayHeight || 1 };
  return { width: image.width, height: image.height };
}

function drawPhoto(context: CanvasRenderingContext2D, image: CanvasImageSource, frameW: number, frameH: number, fit: 'cover' | 'contain', focus: { x: number; y: number }) {
  const { width: iw, height: ih } = sourceSize(image);
  if (!iw || !ih) return;
  const scale = fit === 'cover' ? Math.max(frameW / iw, frameH / ih) : Math.min(frameW / iw, frameH / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = fit === 'contain' ? (frameW - dw) / 2 : -(dw - frameW) * focus.x;
  const dy = fit === 'contain' ? (frameH - dh) / 2 : -(dh - frameH) * focus.y;
  context.drawImage(image, dx, dy, dw, dh);
}

function paintTagline(context: CanvasRenderingContext2D, block: TextBlock, frameW: number, frameH: number, measurer: Measurer) {
  if (!block.text.trim()) return;
  const size = block.font.size === 'auto' ? Math.max(18, Math.round(frameW * 0.014)) : block.font.size;
  const fitted = fitWrapped(measurer, block.text, frameW * 0.9, {
    weight: block.font.weight,
    family: fontStack(block.font.family),
    size,
    min: block.font.min,
    trackEm: block.font.trackingEm,
    leading: block.font.leading
  });
  if (!fitted.lines.length) return;
  measurer.setFont(block.font.weight, fitted.size, fontStack(block.font.family), fitted.tracking);
  context.fillStyle = block.color;
  const blockH = fitted.lines.length * fitted.lineHeight;
  paintLines(context, fitted.lines, fitted.lineHeight, 0, frameH * 0.975 - blockH / 2, 'center', frameW / 2);
}

export function renderDesign(canvas: HTMLCanvasElement, doc: DesignDocument, image: CanvasImageSource | null): PaintResult {
  const context = canvas.getContext('2d');
  if (!context) {
    return { logicalWidth: 0, logicalHeight: 0, fileWidth: 0, fileHeight: 0, label: 'Preview unavailable', cardLeft: 0, cardTop: 0, cardWidth: 0, cardHeight: 0 };
  }
  const measurer = canvasMeasurer(context);
  const card = measureCard(doc, measurer);
  const frame = frameSize(doc, card);
  const ratio = doc.export.pixelRatio;
  canvas.width = Math.max(1, Math.round(frame.width * ratio));
  canvas.height = Math.max(1, Math.round(frame.height * ratio));
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  let cardLeft = 0;
  let cardTop = 0;
  if (doc.kind === 'caption-card') {
    paintCard(context, doc, card, measurer);
    cardLeft = 0;
    cardTop = 0;
  } else {
    context.clearRect(0, 0, frame.width, frame.height);
    const background = doc.canvas.background;
    context.fillStyle = background.type === 'image' ? background.fallback : '#242424';
    context.fillRect(0, 0, frame.width, frame.height);
    if (background.type === 'image' && image) {
      drawPhoto(context, image, frame.width, frame.height, background.fit, background.focus);
    } else if (background.type === 'image') {
      const g = context.createLinearGradient(0, 0, frame.width, frame.height);
      g.addColorStop(0, '#555555');
      g.addColorStop(1, '#202020');
      context.fillStyle = g;
      context.fillRect(0, 0, frame.width, frame.height);
    }
    if (background.type === 'image' && background.scrim) {
      const shade = context.createLinearGradient(0, 0, 0, frame.height);
      shade.addColorStop(0, 'rgba(0,0,0,.22)');
      shade.addColorStop(0.42, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,.2)');
      context.fillStyle = shade;
      context.fillRect(0, 0, frame.width, frame.height);
    }
    const placedLeft = typeof doc.overlay.centerX === 'number' ? doc.overlay.centerX * frame.width - card.width / 2 : (frame.width - card.width) / 2;
    const placedTop = typeof doc.overlay.centerY === 'number' ? doc.overlay.centerY * frame.height - card.height / 2 : (frame.height * doc.overlay.topPercent) / 100;
    const left = Math.max(0, Math.min(placedLeft, Math.max(0, frame.width - card.width)));
    const top = Math.max(0, Math.min(placedTop, Math.max(0, frame.height - card.height)));
    cardLeft = left;
    cardTop = top;
    context.save();
    context.translate(left, top);
    if (doc.overlay.shadow) {
      context.save();
      context.shadowColor = doc.overlay.shadow.color;
      context.shadowBlur = doc.overlay.shadow.blur;
      context.shadowOffsetY = doc.overlay.shadow.offsetY;
      roundRectPath(context, 0, 0, card.width, card.height, card.radius);
      context.fillStyle = blockByRole(doc, 'masthead')?.fill ?? '#0750ad';
      context.fill();
      context.restore();
    }
    paintCard(context, doc, card, measurer);
    context.restore();
    const tag = blockByRole(doc, 'tagline');
    if (tag) paintTagline(context, tag, frame.width, frame.height, measurer);
  }

  const label =
    doc.kind === 'caption-card'
      ? `${frame.width} × ${frame.height} px · file ${canvas.width} × ${canvas.height}`
      : `${frame.width} × ${frame.height} px · ${doc.canvas.aspectRatio ?? 'fixed'}`;
  return {
    logicalWidth: frame.width,
    logicalHeight: frame.height,
    fileWidth: canvas.width,
    fileHeight: canvas.height,
    label,
    cardLeft,
    cardTop,
    cardWidth: card.width,
    cardHeight: card.height
  };
}

export function paintCaptionOnFrame(context: CanvasRenderingContext2D, doc: DesignDocument, measurer: Measurer) {
  const card = measureCard(doc, measurer);
  const frame = frameSize(doc, card);
  const placed =
    doc.kind === 'video' && doc.video
      ? {
          left: doc.video.captionX * frame.width - card.width / 2,
          top: doc.video.captionY * frame.height - card.height / 2
        }
      : { left: (frame.width - card.width) / 2, top: (frame.height * doc.overlay.topPercent) / 100 };
  const left = Math.max(0, Math.min(placed.left, Math.max(0, frame.width - card.width)));
  const top = Math.max(0, Math.min(placed.top, Math.max(0, frame.height - card.height)));
  context.save();
  context.translate(left, top);
  if (doc.overlay.shadow) {
    context.save();
    context.shadowColor = doc.overlay.shadow.color;
    context.shadowBlur = doc.overlay.shadow.blur;
    context.shadowOffsetY = doc.overlay.shadow.offsetY;
    roundRectPath(context, 0, 0, card.width, card.height, card.radius);
    context.fillStyle = blockByRole(doc, 'masthead')?.fill ?? '#0750ad';
    context.fill();
    context.restore();
  }
  paintCard(context, doc, card, measurer);
  context.restore();
  const tag = blockByRole(doc, 'tagline');
  if (tag) paintTagline(context, tag, frame.width, frame.height, measurer);
  return { left, top, width: card.width, height: card.height };
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('The image could not be created.'));
      else resolve(blob);
    }, 'image/png');
  });
}
