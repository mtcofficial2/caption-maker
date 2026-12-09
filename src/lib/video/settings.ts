import { heightForAspect } from '#lib/catalog/presets.js';
import type { VideoSettings } from '#lib/document/types.js';

export type { VideoSettings };

export const VIDEO_ASPECTS = ['9/16', '4/5', '1/1'] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];
export const SOCIALS = ['facebook', 'tiktok', 'instagram', 'x', 'youtube'] as const;
export type SocialId = (typeof SOCIALS)[number];
export const MAX_EXPORT_SECONDS = 45;
export const VIDEO_FPS = 30;

export type SocialFlags = Record<SocialId, boolean>;

export type ChromeBox = { x: number; y: number; w: number; h: number };

export type ChromeLayout = {
  margin: number;
  brand: ChromeBox;
  date: ChromeBox;
  frame: ChromeBox & { radius: number; gap: number };
  gradientTop: number;
  bug: { right: number; bottom: number; h: number };
};

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function defaultVideoSettings(today = new Date()): VideoSettings {
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return {
    showBrand: true,
    brandName: 'Chameleon',
    showDate: true,
    date: `${today.getFullYear()}-${month}-${day}`,
    showFrame: true,
    gradient: 72,
    showBug: true,
    footerText: 'Chameleon',
    socials: { facebook: true, tiktok: true, instagram: true, x: true, youtube: false },
    trimStart: 0,
    trimEnd: 0,
    sourceDuration: 0
  };
}

export function videoOutputSize(aspect: string): { width: number; height: number } {
  const safe = (VIDEO_ASPECTS as readonly string[]).includes(aspect) ? aspect : '9/16';
  const width = 1080;
  let height = heightForAspect(safe, width);
  if (height % 2) height += 1;
  return { width, height };
}

export function chromeLayout(width: number, height: number): ChromeLayout {
  const margin = Math.round(width * 0.046);
  const chipH = Math.round(width * 0.042);
  const dateW = Math.round(width * 0.3);
  const brandW = Math.round(width * 0.4);
  return {
    margin,
    brand: { x: margin, y: margin, w: brandW, h: chipH },
    date: { x: width - margin - dateW, y: margin, w: dateW, h: chipH },
    frame: {
      x: Math.round(margin * 0.55),
      y: Math.round(margin * 0.55),
      w: width - Math.round(margin * 1.1),
      h: height - Math.round(margin * 1.1),
      radius: Math.round(width * 0.02),
      gap: Math.round(width * 0.11)
    },
    gradientTop: Math.round(height * 0.58),
    bug: { right: margin, bottom: Math.round(margin * 0.72), h: chipH }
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

export function clampTrim(start: number, end: number, duration: number): { start: number; end: number; limited: boolean } {
  const length = Number.isFinite(duration) ? Math.max(0, duration) : 0;
  const from = Math.max(0, Math.min(start, length));
  let to = end > 0 ? Math.min(end, length || end) : length;
  if (to < from) to = from;
  const limited = to - from > MAX_EXPORT_SECONDS;
  if (limited) to = from + MAX_EXPORT_SECONDS;
  return { start: from, end: to, limited };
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
    showBrand: row.showBrand !== false,
    brandName: typeof row.brandName === 'string' && row.brandName.trim() ? row.brandName.slice(0, 40) : base.brandName,
    showDate: row.showDate !== false,
    date,
    showFrame: row.showFrame !== false,
    gradient,
    showBug: row.showBug !== false,
    footerText: typeof row.footerText === 'string' ? row.footerText.slice(0, 40) : base.footerText,
    socials,
    trimStart: typeof row.trimStart === 'number' && row.trimStart >= 0 ? row.trimStart : 0,
    trimEnd: typeof row.trimEnd === 'number' && row.trimEnd >= 0 ? row.trimEnd : 0,
    sourceDuration: typeof row.sourceDuration === 'number' && row.sourceDuration >= 0 ? row.sourceDuration : 0
  };
}
