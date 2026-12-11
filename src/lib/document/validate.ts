import { FONTS } from '#lib/catalog/fonts.js';
import { normalizeHex } from '#lib/document/color.js';
import type { Align, Background, BlockRole, DesignDocument, Fit, FontToken, Kind, TextBlock, VideoSettings } from '#lib/document/types.js';
import { CAPTION_SCALE_MAX, CAPTION_SCALE_MIN, TEXT_SCALE_MAX, TEXT_SCALE_MIN } from '#lib/editor/pinch.js';
import { readVideoSettings } from '#lib/video/settings.js';

const KINDS = new Set<Kind>(['caption-card', 'photo-graphic', 'video']);
const ROLES = new Set<BlockRole>(['masthead', 'headline', 'footer', 'tagline']);
const FAMILIES = new Set<FontToken>(FONTS.map((font) => font.id));
const ALIGNS = new Set<Align>(['left', 'center', 'right']);
const FITS = new Set<Fit>(['cover', 'contain']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  return value.slice(0, max);
}

function numberIn(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

function scaleIn(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const next = Math.max(min, Math.min(max, value));
  return Math.round(next * 1000) / 1000;
}

function parseBlock(value: unknown): TextBlock | null {
  if (!isRecord(value)) return null;
  const role = value.role;
  const align = value.align;
  const font = value.font;
  if (typeof role !== 'string' || !ROLES.has(role as BlockRole)) return null;
  if (typeof align !== 'string' || !ALIGNS.has(align as Align)) return null;
  if (!isRecord(font)) return null;
  const family = font.family;
  if (typeof family !== 'string' || !FAMILIES.has(family as FontToken)) return null;
  const weight = numberIn(font.weight, 100, 900);
  const min = numberIn(font.min, 8, 200);
  const trackingEm = numberIn(font.trackingEm, -0.2, 0.4);
  const leading = numberIn(font.leading, 0.8, 2);
  const maxLines = numberIn(font.maxLines, 1, 12);
  const size = font.size === 'auto' ? 'auto' : numberIn(font.size, 8, 240);
  const color = normalizeHex(value.color) ?? (role === 'tagline' ? text(value.color, 32) : null);
  const fill = value.fill === 'transparent' ? 'transparent' : normalizeHex(value.fill);
  const id = text(value.id, 80);
  const copy = text(value.text, role === 'headline' ? 2000 : 280);
  if (!weight || !min || trackingEm === null || !leading || !maxLines || size === null || !color || !fill || !id || copy === null) {
    return null;
  }
  return {
    id,
    role: role as BlockRole,
    text: copy,
    align: align as Align,
    color,
    fill,
    font: { family: family as FontToken, weight, size, min, trackingEm, leading, maxLines }
  };
}

function parseBackground(value: unknown): Background | null {
  if (!isRecord(value)) return null;
  if (value.type === 'transparent') return { type: 'transparent' };
  if (value.type === 'solid') {
    const color = normalizeHex(value.color);
    return color ? { type: 'solid', color } : null;
  }
  if (value.type === 'video') {
    const fit = value.fit;
    const fallback = normalizeHex(value.fallback) ?? '#101216';
    const focus = value.focus;
    if (typeof fit !== 'string' || !FITS.has(fit as Fit) || !isRecord(focus)) return null;
    const x = numberIn(focus.x, 0, 1);
    const y = numberIn(focus.y, 0, 1);
    if (x === null || y === null) return null;
    return { type: 'video', fit: fit as Fit, focus: { x, y }, fallback };
  }
  if (value.type !== 'image') return null;
  const fit = value.fit;
  const fallback = normalizeHex(value.fallback);
  const focus = value.focus;
  if (typeof fit !== 'string' || !FITS.has(fit as Fit) || !fallback || !isRecord(focus)) return null;
  const x = numberIn(focus.x, 0, 1);
  const y = numberIn(focus.y, 0, 1);
  if (x === null || y === null || typeof value.scrim !== 'boolean') return null;
  const assetId = value.assetId === null ? null : text(value.assetId, 80);
  if (assetId === null && value.assetId !== null) return null;
  return { type: 'image', assetId, fit: fit as Fit, focus: { x, y }, fallback, scrim: value.scrim };
}

export function validateDesign(value: unknown): { ok: true; doc: DesignDocument } | { ok: false; error: string } {
  if (!isRecord(value)) return { ok: false, error: 'This file is not a design.' };
  if (value.schemaVersion !== 1) {
    if (typeof value.schemaVersion === 'number' && value.schemaVersion > 1) {
      return { ok: false, error: 'This file was made with a newer version of Chameleon. It was not opened.' };
    }
    return { ok: false, error: 'This file is not a Chameleon design.' };
  }
  const kind = value.kind;
  if (typeof kind !== 'string' || !KINDS.has(kind as Kind)) return { ok: false, error: 'The design type is missing.' };
  const canvas = value.canvas;
  const overlay = value.overlay;
  const exp = value.export;
  if (!isRecord(canvas) || !isRecord(overlay) || !isRecord(exp)) {
    return { ok: false, error: 'The design is missing its canvas.' };
  }
  const width = numberIn(canvas.width, 320, 2160);
  const radius = numberIn(overlay.radius, 0, 80);
  const widthPercent = numberIn(overlay.widthPercent, 40, 100);
  const topPercent = numberIn(overlay.topPercent, 0, 70);
  const pixelRatio = numberIn(exp.pixelRatio, 1, 3);
  const background = parseBackground(canvas.background);
  if (!width || radius === null || !widthPercent || topPercent === null || !pixelRatio || !background) {
    return { ok: false, error: 'Some canvas settings are outside the supported range.' };
  }
  if (canvas.mode !== 'content-height' && canvas.mode !== 'fixed') {
    return { ok: false, error: 'The canvas mode is not supported.' };
  }
  const height = canvas.height === null ? null : numberIn(canvas.height, 200, 4000);
  if (canvas.mode === 'fixed' && !height) return { ok: false, error: 'The graphic size is missing.' };
  if (!Array.isArray(value.blocks)) return { ok: false, error: 'The design has no text.' };
  const blocks = value.blocks.map(parseBlock);
  if (blocks.some((block) => !block)) return { ok: false, error: 'A text block could not be read.' };
  const parsed = blocks as TextBlock[];
  if (!parsed.some((block) => block.role === 'headline')) return { ok: false, error: 'The headline is missing.' };
  let shadow: DesignDocument['overlay']['shadow'] = null;
  if (overlay.shadow !== null) {
    if (!isRecord(overlay.shadow)) return { ok: false, error: 'The shadow settings could not be read.' };
    const blur = numberIn(overlay.shadow.blur, 0, 80);
    const offsetY = numberIn(overlay.shadow.offsetY, -40, 40);
    const color = text(overlay.shadow.color, 40);
    if (blur === null || offsetY === null || !color) return { ok: false, error: 'The shadow settings could not be read.' };
    shadow = { color, blur, offsetY };
  }
  const id = text(value.id, 80);
  const name = text(value.name, 80);
  const starterId = text(value.starterId, 80);
  const createdAt = text(value.createdAt, 40);
  const updatedAt = text(value.updatedAt, 40);
  const filename = text(exp.filename, 80);
  if (!id || !name || !starterId || !createdAt || !updatedAt || !filename || (exp.format !== 'png' && exp.format !== 'mp4')) {
    return { ok: false, error: 'The design is missing a name or file setting.' };
  }
  if (kind === 'video' && background.type !== 'video') {
    return { ok: false, error: 'The video design is missing its frame.' };
  }
  const video: VideoSettings | undefined = kind === 'video' ? readVideoSettings(value.video) : undefined;
  const templateId = value.templateId === null ? null : text(value.templateId, 80);
  if (templateId === null && value.templateId !== null) return { ok: false, error: 'The template reference could not be read.' };
  const showFooter = value.showFooter === false ? false : true;
  const aspectRatio = canvas.aspectRatio === null ? null : text(canvas.aspectRatio, 16);
  return {
    ok: true,
    doc: {
      schemaVersion: 1,
      id,
      name,
      kind: kind as Kind,
      starterId,
      templateId,
      createdAt,
      updatedAt,
      showFooter,
      canvas: {
        mode: canvas.mode,
        width,
        height: canvas.mode === 'fixed' ? height : null,
        aspectRatio,
        background
      },
      overlay: {
        widthPercent,
        topPercent,
        ...(numberIn(overlay.centerX, 0, 1) !== null ? { centerX: numberIn(overlay.centerX, 0, 1) as number } : {}),
        ...(numberIn(overlay.centerY, 0, 1) !== null ? { centerY: numberIn(overlay.centerY, 0, 1) as number } : {}),
        ...(scaleIn(overlay.captionScale, CAPTION_SCALE_MIN, CAPTION_SCALE_MAX) !== undefined
          ? { captionScale: scaleIn(overlay.captionScale, CAPTION_SCALE_MIN, CAPTION_SCALE_MAX) }
          : {}),
        ...(scaleIn(overlay.publisherScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) !== undefined
          ? { publisherScale: scaleIn(overlay.publisherScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) }
          : {}),
        ...(scaleIn(overlay.headlineScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) !== undefined
          ? { headlineScale: scaleIn(overlay.headlineScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) }
          : {}),
        ...(scaleIn(overlay.footerScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) !== undefined
          ? { footerScale: scaleIn(overlay.footerScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) }
          : {}),
        radius,
        shadow
      },
      export: { format: exp.format === 'mp4' ? 'mp4' : 'png', pixelRatio, filename },
      blocks: parsed,
      ...(video ? { video } : {})
    }
  };
}
