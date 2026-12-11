import type { DesignDocument, SocialId } from '#lib/document/types.js';
import { canvasMeasurer } from '#lib/render/measure.js';
import { paintCaptionOnFrame } from '#lib/render/paint.js';
import { drawSocialBadge } from '#lib/video/icons.js';
import { chromeLayout, formatDateChip, resolvedDate, SOCIALS, type ChromeLayout } from '#lib/video/settings.js';

const ACCENT = '#0750ad';

export type IconSlot = { id: SocialId; cx: number; cy: number; r: number };
export type ChromePaint = {
  card: { left: number; top: number; width: number; height: number };
  icons: IconSlot[];
};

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

function activeSocials(flags: Partial<Record<SocialId, boolean>> | undefined): SocialId[] {
  return SOCIALS.filter((id) => flags?.[id]);
}

function strokeFrame(context: CanvasRenderingContext2D, box: ChromeLayout['frame'], color: string, shadow: boolean) {
  const { x, y, w, h, radius, gap, stroke } = box;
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
  context.strokeStyle = color;
  context.lineWidth = stroke;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  if (shadow) {
    context.shadowColor = 'rgba(0,0,0,0.4)';
    context.shadowBlur = Math.max(6, stroke * 1.6);
    context.shadowOffsetY = 1;
  }
  context.stroke();
  context.shadowColor = 'transparent';
}

function drawMonogram(context: CanvasRenderingContext2D, letter: string, x: number, y: number, size: number, logo: CanvasImageSource | null) {
  context.save();
  context.shadowColor = 'rgba(0,0,0,0.4)';
  context.shadowBlur = size * 0.16;
  context.beginPath();
  context.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  if (logo) {
    context.fillStyle = '#ffffff';
    context.fill();
    context.shadowColor = 'transparent';
    context.clip();
    context.drawImage(logo, x, y, size, size);
  } else {
    context.fillStyle = ACCENT;
    context.fill();
    context.shadowColor = 'transparent';
    context.fillStyle = '#ffffff';
    context.font = `700 ${Math.round(size * 0.48)}px Figtree, Oxygen, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(letter, x + size / 2, y + size / 2 + size * 0.02);
  }
  context.restore();
}

function paintNewsroom(
  context: CanvasRenderingContext2D,
  doc: DesignDocument,
  width: number,
  height: number,
  layout: ChromeLayout,
  logo: CanvasImageSource | null,
  drawIcons: boolean,
  layer: 'base' | 'header'
): IconSlot[] {
  const settings = doc.video;
  if (!settings) return [];
  const letter = (settings.brandName.trim()[0] || 'C').toUpperCase();
  if (layer === 'header') {
    if (settings.showFrame) strokeFrame(context, layout.frame, 'rgba(255,255,255,0.9)', true);
  } else {
    return paintFooter(context, doc, width, height, layout, logo, drawIcons, letter);
  }

  if (settings.showBrand) {
    const size = layout.brand.h;
    drawMonogram(context, letter, layout.brand.x, layout.brand.y, size, logo);
    context.save();
    context.shadowColor = 'rgba(0,0,0,0.55)';
    context.shadowBlur = 8;
    context.fillStyle = '#f7f4ee';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.font = `750 ${Math.round(size * 0.4)}px Figtree, Oxygen, sans-serif`;
    context.fillText(settings.brandName.trim() || 'Chameleon', layout.brand.x + size + size * 0.16, layout.brand.y + size * 0.52);
    context.restore();
  }

  if (settings.showDate) {
    const chip = formatDateChip(resolvedDate(settings));
    if (chip) {
      const { x, y, w, h } = layout.date;
      const ring = Math.max(6, w * 0.07);
      context.save();
      context.shadowColor = 'rgba(0,0,0,0.35)';
      context.shadowBlur = 10;
      for (const cx of [x + w * 0.32, x + w * 0.68]) {
        context.beginPath();
        context.arc(cx, y + ring * 0.15, ring, 0, Math.PI * 2);
        context.fillStyle = '#f4f1ea';
        context.fill();
        context.lineWidth = Math.max(2, ring * 0.28);
        context.strokeStyle = '#b7b1a6';
        context.stroke();
      }
      roundRect(context, x, y + ring * 0.7, w, h - ring * 0.7, Math.round(w * 0.1));
      context.fillStyle = '#fbfaf7';
      context.fill();
      context.shadowColor = 'transparent';
      context.fillStyle = settings.dateStrip || ACCENT;
      context.fillRect(x, y + ring * 0.7, w, Math.round(h * 0.16));
      context.fillStyle = settings.dateInk || '#141820';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      const bodyTop = y + ring * 0.7 + h * 0.2;
      const bodyH = h - ring * 0.7 - h * 0.2;
      context.font = `800 ${Math.round(bodyH * 0.38)}px Figtree, Oxygen, sans-serif`;
      context.fillText(chip.day, x + w / 2, bodyTop + bodyH * 0.28);
      context.font = `750 ${Math.round(bodyH * 0.2)}px Figtree, Oxygen, sans-serif`;
      context.fillStyle = settings.dateStrip || ACCENT;
      context.fillText(chip.month, x + w / 2, bodyTop + bodyH * 0.58);
      context.fillStyle = settings.dateInk || '#141820';
      context.font = `700 ${Math.round(bodyH * 0.16)}px Figtree, Oxygen, sans-serif`;
      context.fillText(chip.year, x + w / 2, bodyTop + bodyH * 0.8);
      context.restore();
    }
  }

  return [];
}

function paintMinimal(
  context: CanvasRenderingContext2D,
  doc: DesignDocument,
  width: number,
  height: number,
  layout: ChromeLayout,
  logo: CanvasImageSource | null,
  drawIcons: boolean,
  layer: 'base' | 'header'
): IconSlot[] {
  const settings = doc.video;
  if (!settings) return [];
  const letter = (settings.brandName.trim()[0] || 'C').toUpperCase();
  if (layer === 'base') return paintFooter(context, doc, width, height, layout, logo, drawIcons, letter);
  if (settings.showFrame) strokeFrame(context, layout.frame, 'rgba(255,255,255,0.9)', true);
  if (settings.showBrand) {
    const { x, y, h } = layout.brand;
    const label = settings.brandName.trim() || 'Chameleon';
    context.font = `650 ${Math.round(h * 0.36)}px Figtree, Oxygen, sans-serif`;
    const textW = context.measureText(label.toUpperCase()).width;
    const chipW = Math.min(layout.brand.w, Math.ceil(h * 1.2 + textW));
    roundRect(context, x, y, chipW, h, h / 2);
    context.fillStyle = 'rgba(10, 14, 22, 0.5)';
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.28)';
    context.lineWidth = 1;
    context.stroke();
    drawMonogram(context, letter, x + h * 0.16, y + h * 0.16, h * 0.68, logo);
    context.fillStyle = '#f4efe6';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.fillText(label.toUpperCase(), x + h * 0.95, y + h / 2);
  }
  if (settings.showDate) {
    const chip = formatDateChip(resolvedDate(settings));
    if (chip) {
      const { y, h } = layout.date;
      context.font = `700 ${Math.round(h * 0.36)}px Figtree, Oxygen, sans-serif`;
      const parts = [chip.day, chip.month, chip.year];
      const gap = Math.round(h * 0.42);
      const widths = parts.map((part) => context.measureText(part).width);
      const total = widths.reduce((sum, item) => sum + item, 0) + gap * (parts.length - 1);
      const chipW = Math.min(layout.date.w, Math.ceil(total + h * 1.15));
      const x = layout.date.x + layout.date.w - chipW;
      roundRect(context, x, y, chipW, h, h / 2);
      context.fillStyle = 'rgba(10, 14, 22, 0.5)';
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.28)';
      context.lineWidth = 1;
      context.stroke();
      let cursor = x + (chipW - total) / 2;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      parts.forEach((part, index) => {
        context.fillStyle = part === chip.month ? ACCENT : '#f7f4ee';
        context.fillText(part, cursor, y + h / 2);
        cursor += widths[index] + gap;
      });
    }
  }
  return [];
}

function paintFooter(
  context: CanvasRenderingContext2D,
  doc: DesignDocument,
  width: number,
  height: number,
  layout: ChromeLayout,
  logo: CanvasImageSource | null,
  drawIcons: boolean,
  letter: string
): IconSlot[] {
  const settings = doc.video;
  if (!settings?.showBug) return [];
  const icons = activeSocials(settings.socials);
  const name = settings.footerText.trim();
  if (!name && !icons.length && !settings.showBrand) return [];
  const y = height - layout.bug.bottom - layout.bug.h / 2;
  const badge = layout.bug.h * 0.46;
  let cursor = width - layout.bug.right;
  const mark = layout.bug.h * 0.86;
  if (settings.showBrand) {
    cursor -= mark;
    drawMonogram(context, letter, cursor, y - mark / 2, mark, logo);
    cursor -= badge * 0.45;
    context.strokeStyle = '#d0122d';
    context.lineWidth = Math.max(2, width * 0.0022);
    context.beginPath();
    context.moveTo(cursor, y - layout.bug.h * 0.28);
    context.lineTo(cursor, y + layout.bug.h * 0.28);
    context.stroke();
    cursor -= badge * 0.45;
  }
  const slots: IconSlot[] = [];
  for (const id of [...icons].reverse()) {
    cursor -= badge;
    slots.push({ id, cx: cursor, cy: y, r: badge });
    if (drawIcons) drawSocialBadge(context, id, cursor, y, badge);
    cursor -= badge + badge * 0.28;
  }
  if (name) {
    context.font = `700 ${Math.round(layout.bug.h * 0.38)}px Figtree, Oxygen, sans-serif`;
    context.fillStyle = '#f7f4ee';
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.shadowColor = 'rgba(0,0,0,0.55)';
    context.shadowBlur = 6;
    context.fillText(name.toUpperCase(), cursor, y);
    context.shadowColor = 'transparent';
  }
  return slots.reverse();
}

export function paintVideoChrome(
  context: CanvasRenderingContext2D,
  doc: DesignDocument,
  width: number,
  height: number,
  elapsed = 1,
  extras?: { logo?: CanvasImageSource | null; drawIcons?: boolean }
): ChromePaint {
  const settings = doc.video;
  const layout = chromeLayout(width, height, settings?.frame ?? 'newsroom');
  const intro = Math.max(0, Math.min(1, elapsed / 0.45));
  const logo = extras?.logo ?? null;
  const drawIcons = extras?.drawIcons !== false;
  let icons: IconSlot[] = [];
  context.save();
  context.globalAlpha = intro;
  const strength = Math.max(0, Math.min(100, settings?.gradient ?? 0)) / 100;
  if (strength > 0) {
    const shade = context.createLinearGradient(0, layout.gradientTop, 0, height);
    shade.addColorStop(0, 'rgba(8,10,16,0)');
    shade.addColorStop(1, `rgba(8,10,16,${0.9 * strength})`);
    context.fillStyle = shade;
    context.fillRect(0, layout.gradientTop, width, height - layout.gradientTop);
  }
  const paint = layout.style === 'minimal' ? paintMinimal : paintNewsroom;
  icons = paint(context, doc, width, height, layout, logo, drawIcons, 'base');
  context.restore();
  const measurer = canvasMeasurer(context);
  const card = paintCaptionOnFrame(context, doc, measurer);
  paint(context, doc, width, height, layout, logo, drawIcons, 'header');
  return { card, icons };
}

function sourcePixelSize(source: CanvasImageSource): { width: number; height: number } {
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (typeof VideoFrame !== 'undefined' && source instanceof VideoFrame) {
    return { width: source.displayWidth || source.codedWidth, height: source.displayHeight || source.codedHeight };
  }
  const record = source as CanvasImageSource & {
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  return {
    width: Number(record.videoWidth || record.naturalWidth || record.width) || 0,
    height: Number(record.videoHeight || record.naturalHeight || record.height) || 0
  };
}

export function drawFitted(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  frameW: number,
  frameH: number,
  fit: 'cover' | 'contain',
  focus: { x: number; y: number }
) {
  const { width, height } = sourcePixelSize(source);
  if (!width || !height) return;
  const scale = fit === 'cover' ? Math.max(frameW / width, frameH / height) : Math.min(frameW / width, frameH / height);
  const dw = width * scale;
  const dh = height * scale;
  const dx = fit === 'contain' ? (frameW - dw) / 2 : -(dw - frameW) * focus.x;
  const dy = fit === 'contain' ? (frameH - dh) / 2 : -(dh - frameH) * focus.y;
  context.drawImage(source, dx, dy, dw, dh);
}
