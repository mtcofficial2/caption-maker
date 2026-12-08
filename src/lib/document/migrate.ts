import { createCaptionCard } from '#lib/catalog/starters.js';
import { normalizeHex } from '#lib/document/color.js';
import { nowIso } from '#lib/document/id.js';
import type { DesignDocument, UserTemplate } from '#lib/document/types.js';
import { validateDesign } from '#lib/document/validate.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function templateFromLegacy(item: unknown): UserTemplate | null {
  if (!isRecord(item)) return null;
  const color = normalizeHex(item.color);
  if (typeof item.id !== 'string' || typeof item.name !== 'string' || typeof item.brand !== 'string' || typeof item.footer !== 'string' || !color) {
    return null;
  }
  const doc = createCaptionCard();
  const stamp = nowIso();
  doc.templateId = item.id.slice(0, 80);
  doc.name = item.name.slice(0, 40);
  const mast = doc.blocks.find((block) => block.role === 'masthead');
  const foot = doc.blocks.find((block) => block.role === 'footer');
  if (mast) {
    mast.text = item.brand.slice(0, 80);
    mast.fill = color;
  }
  if (foot) {
    foot.text = item.footer.slice(0, 140);
    foot.fill = color;
  }
  doc.updatedAt = stamp;
  doc.createdAt = stamp;
  return {
    schemaVersion: 1,
    id: item.id.slice(0, 80),
    name: doc.name,
    kind: 'caption-card',
    document: doc,
    createdAt: stamp,
    updatedAt: stamp
  };
}

export type DesignFile = {
  schemaVersion: 1;
  document: DesignDocument;
  assets?: { id: string; dataUrl: string }[];
};

export function parseDesignFile(text: string): { ok: true; file: DesignFile } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (isRecord(raw) && isRecord(raw.document)) {
    const validated = validateDesign(raw.document);
    if (!validated.ok) return validated;
    const assets = Array.isArray(raw.assets)
      ? raw.assets.flatMap((item) => {
          if (!isRecord(item) || typeof item.id !== 'string' || typeof item.dataUrl !== 'string') return [];
          if (!item.dataUrl.startsWith('data:image/')) return [];
          return [{ id: item.id.slice(0, 80), dataUrl: item.dataUrl }];
        })
      : [];
    return { ok: true, file: { schemaVersion: 1, document: validated.doc, assets } };
  }
  const legacy = templateFromLegacy(raw);
  if (legacy) return { ok: true, file: { schemaVersion: 1, document: legacy.document } };
  if (isRecord(raw) && typeof raw.schemaVersion === 'number' && raw.schemaVersion > 1) {
    return { ok: false, error: 'This file was made with a newer version of Chameleon. It was not opened.' };
  }
  const direct = validateDesign(raw);
  if (!direct.ok) return direct;
  return { ok: true, file: { schemaVersion: 1, document: direct.doc } };
}
