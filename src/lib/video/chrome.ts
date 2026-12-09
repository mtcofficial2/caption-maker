import type { DesignDocument } from '#lib/document/types.js';
import { canvasMeasurer } from '#lib/render/measure.js';
import { paintCaptionOnFrame } from '#lib/render/paint.js';
import { chromeLayout, formatDateChip, type VideoSettings } from '#lib/video/settings.js';

const ACCENT = '#0750ad';

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
}

function glass(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  roundRect(context, x, y, w, h, h / 2);
  context.fillStyle = 'rgba(10, 14, 22, 0.5)';
  context.fill();
  context.strokeStyle = 'rgba(255,255,255,0.28)';
  context.lineWidth = 1;
  context.stroke();
}

function strokeFrame(context: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number; radius: number; gap: number }) {
  const { x, y, w, h, radius, gap } = box;
  const r = Math.min(radius, w / 3, h / 3);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.arcTo(x + w, y, x + w, y + r, r);
  context.lineTo(x + w, y + h - r);
  context.arcTo(x + w, y + h, x + w - r, y + h, r);
  context.lineTo(x + gap, y + h);
  context.moveTo(x, y + h - gap);
  context.lineTo(x, y + r);
  context.arcTo(x, y, x + r, y, r);
  context.strokeStyle = 'rgba(255,255,255,0.72)';
  context.lineWidth = Math.max(1.25, w * 0.0016);
  context.lineJoin = 'round';
  context.stroke();
}

export function paintVideoChrome(context: CanvasRenderingContext2D, doc: DesignDocument, width: number, height: number, elapsed = 1) {
  const settings = doc.video;
  if (!settings) return;
  const layout = chromeLayout(width, height);
  const intro = Math.max(0, Math.min(1, elapsed / 0.45));
  context.save();
  context.globalAlpha = intro;

  const strength = Math.max(0, Math.min(100, settings.gradient)) / 100;
  if (strength > 0) {
    const shade = context.createLinearGradient(0, layout.gradientTop, 0, height);
    shade.addColorStop(0, 'rgba(8,10,16,0)');
    shade.addColorStop(1, `rgba(8,10,16,${0.88 * strength})`);
    context.fillStyle = shade;
    context.fillRect(0, layout.gradientTop, width, height - layout.gradientTop);
  }

  if (settings.showFrame) strokeFrame(context, layout.frame);

  if (settings.showBrand) {
    const { x, y, h } = layout.brand;
    const mark = Math.round(h * 0.62);
    const label = settings.brandName.trim().toUpperCase() || 'CHAMELEON';
    context.font = `600 ${Math.round(h * 0.36)}px Oxygen, Figtree, sans-serif`;
    const textW = context.measureText(label).width;
    const chipW = Math.min(layout.brand.w, Math.ceil(h * 1.15 + textW));
    glass(context, x, y, chipW, h);
    context.fillStyle = ACCENT;
    context.beginPath();
    context.arc(x + h * 0.5, y + h / 2, mark / 2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.font = `700 ${Math.round(mark * 0.62)}px Oxygen, Figtree, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const letter = label[0] || 'C';
    context.fillText(letter, x + h * 0.5, y + h / 2 + 0.5);
    context.textAlign = 'left';
    context.font = `600 ${Math.round(h * 0.36)}px Oxygen, Figtree, sans-serif`;
    context.fillStyle = '#f4efe6';
    context.fillText(label, x + h * 0.95, y + h / 2 + 0.5);
  }

  if (settings.showDate) {
    const chip = formatDateChip(settings.date);
    if (chip) {
      const { y, h } = layout.date;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.font = `700 ${Math.round(h * 0.36)}px Oxygen, Figtree, sans-serif`;
      const parts = [chip.day, chip.month, chip.year];
      const gap = Math.round(h * 0.42);
      const widths = parts.map((part) => context.measureText(part).width);
      const total = widths.reduce((sum, width) => sum + width, 0) + gap * (parts.length - 1);
      const chipW = Math.min(layout.date.w, Math.ceil(total + h * 1.15));
      const x = layout.date.x + layout.date.w - chipW;
      glass(context, x, y, chipW, h);
      let cursor = x + (chipW - total) / 2;
      parts.forEach((part, index) => {
        context.fillStyle = part === chip.month ? ACCENT : '#f7f4ee';
        context.fillText(part, cursor, y + h / 2 + 0.5);
        cursor += widths[index] + gap;
      });
    }
  }

  if (settings.showBug && settings.footerText.trim()) {
    const names = (Object.entries(settings.socials) as [string, boolean][])
      .filter(([, on]) => on)
      .map(([id]) => (id === 'x' ? 'X' : id === 'tiktok' ? 'Tt' : id === 'instagram' ? 'Ig' : id === 'youtube' ? 'Yt' : 'Fb'));
    const line = [settings.footerText.toUpperCase(), names.join('  ')].filter(Boolean).join('   ·   ');
    context.font = `600 ${Math.round(layout.bug.h * 0.4)}px Oxygen, Figtree, sans-serif`;
    const textW = context.measureText(line).width;
    const y = height - layout.bug.bottom - layout.bug.h / 2;
    const x = width - layout.bug.right - textW;
    context.strokeStyle = ACCENT;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x - 16, y - layout.bug.h * 0.28);
    context.lineTo(x - 16, y + layout.bug.h * 0.28);
    context.stroke();
    context.fillStyle = 'rgba(247,244,238,0.92)';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.fillText(line, x, y);
  }

  context.restore();
  const measurer = canvasMeasurer(context);
  paintCaptionOnFrame(context, doc, measurer);
}

export function drawFitted(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  frameW: number,
  frameH: number,
  fit: 'cover' | 'contain',
  focus: { x: number; y: number }
) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : 'width' in source ? Number(source.width) : 1;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : 'height' in source ? Number(source.height) : 1;
  if (!width || !height) return;
  const scale = fit === 'cover' ? Math.max(frameW / width, frameH / height) : Math.min(frameW / width, frameH / height);
  const dw = width * scale;
  const dh = height * scale;
  const dx = fit === 'contain' ? (frameW - dw) / 2 : -(dw - frameW) * focus.x;
  const dy = fit === 'contain' ? (frameH - dh) / 2 : -(dh - frameH) * focus.y;
  context.drawImage(source, dx, dy, dw, dh);
}
