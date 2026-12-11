import { createId, nowIso } from '#lib/document/id.js';
import type { DesignDocument, UserTemplate } from '#lib/document/types.js';

export function defaultTemplateName(doc: DesignDocument): string {
  const name = doc.name.trim();
  if (name && !/^untitled\b/i.test(name)) return name.slice(0, 40);
  const publisher = doc.blocks.find((block) => block.role === 'masthead')?.text.trim();
  return (publisher || 'My video look').slice(0, 40);
}

export function templateSummary(template: UserTemplate): string {
  const doc = template.document;
  const frame = doc.video?.frame === 'minimal' ? 'Minimal' : 'Newsroom';
  const aspect = doc.canvas.aspectRatio ?? '';
  const publisher = doc.blocks.find((block) => block.role === 'masthead')?.text.trim() ?? '';
  return [frame, aspect, publisher].filter(Boolean).join(' · ');
}

/** Visual settings only. The source file and trim are not part of a template. */
export function captureVideoTemplate(doc: DesignDocument, options: { includeHeadline: boolean }): DesignDocument {
  const clean = structuredClone(doc);
  if (!options.includeHeadline) {
    const headline = clean.blocks.find((block) => block.role === 'headline');
    if (headline) headline.text = '';
  }
  if (clean.video) {
    clean.video.trimStart = 0;
    clean.video.trimEnd = 0;
    clean.video.sourceDuration = 0;
  }
  return clean;
}

/**
 * Paint `look` onto `current`.
 * The project id and the open video's trim stay. An empty template headline keeps the current headline.
 */
export function applyVideoLook(current: DesignDocument, look: DesignDocument): DesignDocument {
  const next = structuredClone(look);
  next.id = current.id;
  next.createdAt = current.createdAt;
  next.name = current.name;
  next.updatedAt = current.updatedAt;
  next.kind = current.kind;
  next.starterId = current.starterId;
  next.export = { ...next.export, filename: current.export.filename, format: current.export.format };
  if (next.video && current.video) {
    next.video.trimStart = current.video.trimStart;
    next.video.trimEnd = current.video.trimEnd;
    next.video.sourceDuration = current.video.sourceDuration;
  }
  const brought = next.blocks.find((block) => block.role === 'headline')?.text.trim() ?? '';
  if (!brought) {
    const kept = current.blocks.find((block) => block.role === 'headline');
    const headline = next.blocks.find((block) => block.role === 'headline');
    if (headline && kept) headline.text = kept.text;
  }
  return next;
}

export function projectFromVideoTemplate(template: UserTemplate, now = nowIso(), id = createId('prj')): DesignDocument {
  const doc = structuredClone(template.document);
  doc.id = id;
  doc.name = template.name;
  doc.templateId = template.id;
  doc.createdAt = now;
  doc.updatedAt = now;
  if (doc.video) {
    doc.video.trimStart = 0;
    doc.video.trimEnd = 0;
    doc.video.sourceDuration = 0;
  }
  return doc;
}

export function storedTemplateName(name: string, fallback: string): string {
  return (name.trim() || fallback).slice(0, 40);
}

export function upsertVideoTemplate(existing: UserTemplate[], doc: DesignDocument, name: string, now: string, id: string): UserTemplate {
  const trimmed = storedTemplateName(name, defaultTemplateName(doc));
  const match = existing.find((item) => item.kind === 'video' && item.name.toLowerCase() === trimmed.toLowerCase());
  const template: UserTemplate = {
    schemaVersion: 1,
    id: match?.id ?? id,
    name: trimmed,
    kind: 'video',
    document: structuredClone(doc),
    createdAt: match?.createdAt ?? now,
    updatedAt: now
  };
  template.document.name = trimmed;
  template.document.templateId = template.id;
  template.document.kind = 'video';
  return template;
}

export function withRenamedTemplate(template: UserTemplate, name: string, now: string): UserTemplate {
  const next = structuredClone(template);
  next.name = storedTemplateName(name, template.name);
  next.document.name = next.name;
  next.updatedAt = now;
  return next;
}

export function withoutTemplate(templates: UserTemplate[], id: string): UserTemplate[] {
  return templates.filter((item) => item.id !== id);
}
