import { nudge } from '#lib/account/nudge.js';
import { createId, nowIso } from '#lib/document/id.js';
import type { AssetRecord, DesignDocument, UserTemplate } from '#lib/document/types.js';
import { db } from '#lib/persist/db.js';
import { upsertVideoTemplate, withRenamedTemplate } from '#lib/video/template.js';

export async function listProjects(): Promise<DesignDocument[]> {
  const rows = await db.projects.toArray();
  return rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getProject(id: string): Promise<DesignDocument | undefined> {
  return db.projects.get(id);
}

export async function putProject(doc: DesignDocument, sync = true): Promise<void> {
  await db.projects.put(doc);
  if (sync) nudge();
}

export async function putAsset(record: AssetRecord): Promise<void> {
  await db.assets.put(record);
  nudge();
}

export async function deleteProject(id: string): Promise<void> {
  const existing = await db.projects.get(id);
  const assetId = existing?.canvas.background.type === 'image' ? existing.canvas.background.assetId : null;
  await db.outbox.add({ entity: 'project', id, at: nowIso() });
  await db.projects.delete(id);
  await db.clips.delete(id).catch(() => undefined);
  if (assetId) {
    const projects = await db.projects.toArray();
    const used = projects.some((item) => item.canvas.background.type === 'image' && item.canvas.background.assetId === assetId);
    if (!used) await db.outbox.add({ entity: 'asset', id: assetId, at: nowIso() });
  }
  nudge();
}

export async function listTemplates(): Promise<UserTemplate[]> {
  const rows = await db.templates.toArray();
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveTemplateFrom(doc: DesignDocument, name: string): Promise<UserTemplate> {
  const clean = structuredClone(doc);
  const headline = clean.blocks.find((block) => block.role === 'headline');
  if (headline) headline.text = '';
  if (clean.canvas.background.type === 'image') clean.canvas.background.assetId = null;
  const trimmed = (name.trim() || clean.blocks.find((block) => block.role === 'masthead')?.text || 'My template').slice(0, 40);
  const existing = (await db.templates.toArray()).find((item) => item.name.toLowerCase() === trimmed.toLowerCase());
  const stamp = nowIso();
  const template: UserTemplate = {
    schemaVersion: 1,
    id: existing?.id ?? createId('tpl'),
    name: trimmed,
    kind: clean.kind,
    document: clean,
    createdAt: existing?.createdAt ?? stamp,
    updatedAt: stamp
  };
  template.document.name = trimmed;
  template.document.templateId = template.id;
  await db.templates.put(template);
  nudge();
  return template;
}

export async function saveVideoTemplate(doc: DesignDocument, name: string): Promise<UserTemplate> {
  const existing = await db.templates.toArray();
  const template = upsertVideoTemplate(existing, doc, name, nowIso(), createId('tpl'));
  await db.templates.put(template);
  nudge();
  return template;
}

export async function renameTemplate(id: string, name: string): Promise<void> {
  const template = await db.templates.get(id);
  if (!template) return;
  await db.templates.put(withRenamedTemplate(template, name, nowIso()));
  nudge();
}

export async function duplicateTemplate(id: string): Promise<UserTemplate | null> {
  const template = await db.templates.get(id);
  if (!template) return null;
  const copy = structuredClone(template);
  const stamp = nowIso();
  copy.id = createId('tpl');
  copy.name = `${template.name} copy`.slice(0, 40);
  copy.document.name = copy.name;
  copy.document.templateId = copy.id;
  copy.createdAt = stamp;
  copy.updatedAt = stamp;
  await db.templates.put(copy);
  nudge();
  return copy;
}

export async function deleteTemplate(id: string): Promise<void> {
  await db.outbox.add({ entity: 'template', id, at: nowIso() });
  await db.templates.delete(id);
  nudge();
}
