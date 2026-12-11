import { heightForAspect } from '#lib/catalog/presets.js';
import type { FrameStyle, VideoSettings } from '#lib/document/types.js';

export type { VideoSettings };

export const VIDEO_ASPECTS = ['9/16', '4/5', '1/1'] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];
export const SOCIALS = ['facebook', 'tiktok', 'instagram', 'x', 'youtube', 'whatsapp'] as const;
export type SocialId = (typeof SOCIALS)[number];
export const MAX_EXPORT_SECONDS = 180;
export const VIDEO_FPS = 30;
export const EXPORT_QUALITIES = ['1080', '720'] as const;
export type ExportQuality = (typeof EXPORT_QUALITIES)[number];
export const DEFAULT_EXPORT_QUALITY: ExportQuality = '1080';
/** 1080p. A portrait 9:16 frame is 1080×1920, and export never goes larger. */
export const MAX_EXPORT_SHORT_EDGE = 1080;
export const MAX_EXPORT_LONG_EDGE = 1920;

export type SocialFlags = Record<SocialId, boolean>;

export type ChromeBox = { x: number; y: number; w: number; h: number };

export type ChromeLayout = {
  style: FrameStyle;
  margin: number;
  brand: ChromeBox;
  date: ChromeBox;
  frame: ChromeBox & { radius: number; gap: number; stroke: number };
  gradientTop: number;
  bug: { right: number; bottom: number; h: number };
};

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function localDateString(today = new Date()): string {
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
}

/** Today's local date while automatic dating is on. A manual date is used only when it is off. */
export function resolvedDate(settings: Pick<VideoSettings, 'autoDate' | 'date'>, today = new Date()): string {
  if (settings.autoDate === false) return settings.date;
  return localDateString(today);
}

export function defaultVideoSettings(today = new Date()): VideoSettings {
  return {
    frame: 'newsroom',
    showBrand: true,
    brandName: 'Chameleon',
    showDate: true,
    autoDate: true,
    date: localDateString(today),
    dateStrip: '#0750ad',
    dateInk: '#141820',
    showFrame: true,
    gradient: 78,
    showBug: true,
    footerText: 'Chameleon',
    socials: { facebook: true, tiktok: true, instagram: true, x: true, youtube: true, whatsapp: true },
    captionX: 0.5,
    captionY: 0.7,
    trimStart: 0,
    trimEnd: 0,
    sourceDuration: 0,
    exportQuality: DEFAULT_EXPORT_QUALITY
  };
}

function evenDown(value: number): number {
  const floored = Math.floor(value + 1e-4);
  return Math.max(2, floored - (floored % 2));
}

export function videoOutputSize(aspect: string, quality: ExportQuality = DEFAULT_EXPORT_QUALITY): { width: number; height: number } {
  const safe = (VIDEO_ASPECTS as readonly string[]).includes(aspect) ? aspect : '9/16';
  const shortEdge = quality === '720' ? 720 : MAX_EXPORT_SHORT_EDGE;
  return sizeForWidth(safe, Math.min(shortEdge, MAX_EXPORT_SHORT_EDGE));
}

function sizeForWidth(aspect: string, width: number): { width: number; height: number } {
  const evenWidth = evenDown(Math.min(width, MAX_EXPORT_SHORT_EDGE));
  let height = heightForAspect(aspect, evenWidth);
  if (height % 2) height -= 1;
  height = Math.max(2, height);
  const longEdge = Math.max(evenWidth, height);
  if (longEdge <= MAX_EXPORT_LONG_EDGE) return { width: evenWidth, height };
  const scale = MAX_EXPORT_LONG_EDGE / longEdge;
  return sizeForWidth(aspect, evenWidth * scale);
}

/**
 * Pixel size of an export. 1080p is the default and the ceiling. The frame is
 * shrunk when drawing the source at the requested size would enlarge it.
 */
export function exportFrameSize(options: {
  aspect: string;
  quality?: ExportQuality | null;
  sourceWidth?: number;
  sourceHeight?: number;
  fit?: 'cover' | 'contain';
}): { width: number; height: number; limitedBySource: boolean } {
  const quality = options.quality === '720' ? '720' : DEFAULT_EXPORT_QUALITY;
  const aspect = (VIDEO_ASPECTS as readonly string[]).includes(options.aspect) ? options.aspect : '9/16';
  const requested = videoOutputSize(aspect, quality);
  const srcW = options.sourceWidth ?? 0;
  const srcH = options.sourceHeight ?? 0;
  if (srcW < 2 || srcH < 2) return { ...requested, limitedBySource: false };
  const fit = options.fit === 'contain' ? 'contain' : 'cover';
  const drawn = (size: { width: number; height: number }) =>
    fit === 'cover' ? Math.max(size.width / srcW, size.height / srcH) : Math.min(size.width / srcW, size.height / srcH);
  if (!(drawn(requested) > 1.002)) return { ...requested, limitedBySource: false };
  let sized = sizeForWidth(aspect, requested.width / drawn(requested));
  while (drawn(sized) > 1.002 && sized.width > 2) sized = sizeForWidth(aspect, sized.width - 2);
  return { ...sized, limitedBySource: true };
}

export function exportBitrate(width: number, height: number): number {
  const ratio = (Math.max(2, width) * Math.max(2, height)) / (1080 * 1920);
  return Math.max(800_000, Math.round(6_000_000 * ratio));
}

export function chromeLayout(width: number, height: number, frame: FrameStyle = 'newsroom'): ChromeLayout {
  if (frame === 'minimal') {
    const margin = Math.round(width * 0.046);
    const chipH = Math.round(width * 0.042);
    const dateW = Math.round(width * 0.3);
    return {
      style: 'minimal',
      margin,
      brand: { x: margin, y: margin, w: Math.round(width * 0.4), h: chipH },
      date: { x: width - margin - dateW, y: margin, w: dateW, h: chipH },
      frame: {
        x: Math.round(margin * 0.55),
        y: Math.round(margin * 0.55),
        w: width - Math.round(margin * 1.1),
        h: height - Math.round(margin * 1.1),
        radius: Math.round(width * 0.02),
        gap: Math.round(width * 0.11),
        stroke: Math.max(1.5, width * 0.0018)
      },
      gradientTop: Math.round(height * 0.58),
      bug: { right: margin, bottom: Math.round(margin * 0.72), h: chipH }
    };
  }
  const margin = Math.round(width * 0.04);
  const dateW = Math.round(width * 0.155);
  const dateH = Math.round(width * 0.2);
  return {
    style: 'newsroom',
    margin,
    brand: { x: margin, y: margin + Math.round(width * 0.012), w: Math.round(width * 0.48), h: Math.round(width * 0.11) },
    date: { x: width - margin - dateW, y: margin + Math.round(width * 0.02), w: dateW, h: dateH },
    frame: {
      x: margin,
      y: margin,
      w: width - margin * 2,
      h: height - margin * 2,
      radius: Math.round(width * 0.028),
      gap: Math.round(width * 0.2),
      stroke: Math.round((width * 6) / 1080)
    },
    gradientTop: Math.round(height * 0.66),
    bug: { right: margin, bottom: Math.round(margin * 0.9), h: Math.round(width * 0.052) }
  };
}

export function formatDateChip(iso: string): { day: string; month: string; year: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { day: String(day).padStart(2, '0'), month: MONTHS[month - 1], year: match[1] };
}

export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`;
}

export function clampTrim(start: number, end: number, duration: number): { start: number; end: number; limited: boolean } {
  const length = Number.isFinite(duration) ? Math.max(0, duration) : 0;
  const from = Math.max(0, Math.min(start, length));
  let to = end > 0 ? Math.min(end, length || end) : length;
  if (to < from) to = from;
  const limited = to - from > MAX_EXPORT_SECONDS;
  if (limited) to = from + MAX_EXPORT_SECONDS;
  return { start: from, end: to, limited };
}

export function placeCaption(frameW: number, frameH: number, cardW: number, cardH: number, x: number, y: number) {
  const left = x * frameW - cardW / 2;
  const top = y * frameH - cardH / 2;
  return {
    left: Math.max(0, Math.min(left, Math.max(0, frameW - cardW))),
    top: Math.max(0, Math.min(top, Math.max(0, frameH - cardH)))
  };
}

export function headerBottom(width: number, height: number, frame: FrameStyle = 'newsroom'): number {
  const layout = chromeLayout(width, height, frame);
  return Math.max(layout.brand.y + layout.brand.h, layout.date.y + layout.date.h) + Math.round(width * 0.012);
}

export function snapCaption(
  x: number,
  y: number,
  cardW: number,
  cardH: number,
  frameW: number,
  frameH: number,
  frame: FrameStyle = 'newsroom'
) {
  const tolX = frameW * 0.018;
  const tolY = frameH * 0.018;
  const safe = frameW * 0.04;
  const topLine = headerBottom(frameW, frameH, frame);
  let cx = x * frameW;
  let cy = y * frameH;
  const guides: string[] = [];
  const halfW = cardW / 2;
  const halfH = cardH / 2;
  if (Math.abs(cx - frameW / 2) < tolX) {
    cx = frameW / 2;
    guides.push('cx');
  }
  if (Math.abs(cy - frameH / 2) < tolY) {
    cy = frameH / 2;
    guides.push('cy');
  }
  if (Math.abs(cx - halfW - safe) < tolX) {
    cx = safe + halfW;
    guides.push('left');
  }
  if (Math.abs(cx + halfW - (frameW - safe)) < tolX) {
    cx = frameW - safe - halfW;
    guides.push('right');
  }
  if (Math.abs(cy - halfH - topLine) < tolY) {
    cy = topLine + halfH;
    guides.push('top');
  }
  if (Math.abs(cy + halfH - (frameH - safe)) < tolY) {
    cy = frameH - safe - halfH;
    guides.push('bottom');
  }
  return { x: cx / frameW, y: cy / frameH, guides };
}

function hexColor(value: unknown, fallback: string) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}

function unit(value: unknown, fallback: number) {
  return typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback;
}

export function readVideoSettings(value: unknown, today = new Date()): VideoSettings {
  const base = defaultVideoSettings(today);
  if (!value || typeof value !== 'object') return base;
  const row = value as Partial<VideoSettings>;
  const socials = { ...base.socials };
  if (row.socials && typeof row.socials === 'object') {
    for (const id of SOCIALS) {
      const flag = (row.socials as Partial<SocialFlags>)[id];
      if (typeof flag === 'boolean') socials[id] = flag;
    }
  }
  const date = typeof row.date === 'string' && formatDateChip(row.date) ? row.date : base.date;
  const gradient = typeof row.gradient === 'number' && row.gradient >= 0 && row.gradient <= 100 ? row.gradient : base.gradient;
  return {
    frame: row.frame === 'minimal' ? 'minimal' : 'newsroom',
    showBrand: row.showBrand !== false,
    brandName: typeof row.brandName === 'string' && row.brandName.trim() ? row.brandName.slice(0, 40) : base.brandName,
    showDate: row.showDate !== false,
    autoDate: row.autoDate === false ? false : true,
    date,
    dateStrip: hexColor(row.dateStrip, base.dateStrip),
    dateInk: hexColor(row.dateInk, base.dateInk),
    showFrame: row.showFrame !== false,
    gradient,
    showBug: row.showBug !== false,
    footerText: typeof row.footerText === 'string' ? row.footerText.slice(0, 40) : base.footerText,
    socials,
    captionX: unit(row.captionX, base.captionX),
    captionY: unit(row.captionY, base.captionY),
    trimStart: typeof row.trimStart === 'number' && row.trimStart >= 0 ? row.trimStart : 0,
    trimEnd: typeof row.trimEnd === 'number' && row.trimEnd >= 0 ? row.trimEnd : 0,
    sourceDuration: typeof row.sourceDuration === 'number' && row.sourceDuration >= 0 ? row.sourceDuration : 0,
    exportQuality: row.exportQuality === '720' ? '720' : '1080'
  };
}
