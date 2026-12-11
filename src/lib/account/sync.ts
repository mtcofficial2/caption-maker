import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { friendlyAuth, loadConfig } from '#lib/account/config.js';
import { planMerge, planSettings, shouldApplyDeletion } from '#lib/account/merge.js';
import { readSettings } from '#lib/account/settings.js';
import { validateDesign } from '#lib/document/validate.js';
import type { DesignDocument, UserTemplate } from '#lib/document/types.js';
import { db } from '#lib/persist/db.js';
import { loadPreferences, savePreferences } from '#lib/persist/preferences.js';
import { putProject } from '#lib/persist/projects.js';

const BUCKET = 'chameleon-assets';

export type SyncResult = { ok: true; changed: boolean } | { ok: false; error: string };

let client: SupabaseClient | null = null;
let clientStamp = '';

export function accountClient(): SupabaseClient | null {
  const config = loadConfig();
  if (!config || typeof window === 'undefined') return null;
  const stamp = `${config.url}\n${config.anonKey}`;
  if (client && clientStamp === stamp) return client;
  client = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storageKey: 'chameleon.auth.v1'
    }
  });
  clientStamp = stamp;
  return client;
}

export function resetAccountClient() {
  client = null;
  clientStamp = '';
}

export async function syncAccount(): Promise<SyncResult> {
  const supabase = accountClient();
  if (!supabase) return { ok: false, error: 'Add the Supabase project before signing in.' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'You are offline. Designs stay on this device until the connection returns.' };
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) return { ok: false, error: friendlyAuth(error.message) };
  const userId = data.session?.user.id;
  if (!userId) return { ok: true, changed: false };
  try {
    await pushDeletes(supabase, userId);
    const removed = await applyDeletions(supabase);
    const projectsChanged = await syncProjects(supabase, userId);
    const templatesChanged = await syncTemplates(supabase, userId);
    const settingsChanged = await syncPreferences(supabase, userId);
    await syncAssets(supabase, userId);
    return { ok: true, changed: removed || projectsChanged || templatesChanged || settingsChanged };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : 'The account could not be synced.';
    return { ok: false, error: friendlyAuth(message) };
  }
}

async function pushDeletes(supabase: SupabaseClient, userId: string) {
  const rows = await db.outbox.orderBy('seq').toArray();
  for (const row of rows) {
    const marked = await supabase.from('deletions').upsert(
      { user_id: userId, entity: row.entity, id: row.id, deleted_at: row.at },
      { onConflict: 'user_id,entity,id' }
    );
    fail(marked.error);
    if (row.entity === 'asset') {
      const removed = await supabase.storage.from(BUCKET).remove([`${userId}/${row.id}`]);
      fail(removed.error);
      const deleted = await supabase.from('assets').delete().eq('id', row.id);
      fail(deleted.error);
    } else {
      const table = row.entity === 'project' ? 'projects' : 'templates';
      const deleted = await supabase.from(table).delete().eq('id', row.id);
      fail(deleted.error);
    }
    if (row.seq !== undefined) await db.outbox.delete(row.seq);
  }
}

async function applyDeletions(supabase: SupabaseClient): Promise<boolean> {
  const listed = await supabase.from('deletions').select('entity, id, deleted_at');
  fail(listed.error);
  const rows = (listed.data ?? []) as { entity: string; id: string; deleted_at: string }[];
  let changed = false;
  for (const row of rows) {
    if (row.entity === 'project') {
      const local = await db.projects.get(row.id);
      if (!local) continue;
      if (!shouldApplyDeletion(local.updatedAt, row.deleted_at)) {
        const cleared = await supabase.from('deletions').delete().eq('entity', 'project').eq('id', row.id);
        fail(cleared.error);
        continue;
      }
      await db.projects.delete(row.id);
      changed = true;
    } else if (row.entity === 'template') {
      const local = await db.templates.get(row.id);
      if (!local) continue;
      if (!shouldApplyDeletion(local.updatedAt, row.deleted_at)) {
        const cleared = await supabase.from('deletions').delete().eq('entity', 'template').eq('id', row.id);
        fail(cleared.error);
        continue;
      }
      await db.templates.delete(row.id);
      changed = true;
    } else if (row.entity === 'asset') {
      if (await assetReferenced(row.id)) continue;
      if (await db.assets.get(row.id)) {
        await db.assets.delete(row.id);
        changed = true;
      }
    }
  }
  return changed;
}

async function syncProjects(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const listed = await supabase.from('projects').select('id, document, updated_at');
  fail(listed.error);
  const remote = ((listed.data ?? []) as { id: string; document: unknown; updated_at: string }[]).flatMap((row) => {
    const design = validateDesign(row.document);
    if (!design.ok) return [];
    return [{ id: row.id, updatedAt: design.doc.updatedAt, doc: design.doc }];
  });
  const local = await db.projects.toArray();
  const blocked = await deletionIds(supabase, 'project');
  for (const row of remote) {
    if (!blocked.has(row.id)) continue;
    const deleted = await supabase.from('projects').delete().eq('id', row.id);
    fail(deleted.error);
  }
  const plan = planMerge(
    local.map((doc) => ({ id: doc.id, updatedAt: doc.updatedAt })),
    remote.filter((row) => !blocked.has(row.id)).map((row) => ({ id: row.id, updatedAt: row.updatedAt }))
  );
  for (const id of plan.upload) {
    const doc = local.find((item) => item.id === id);
    if (!doc) continue;
    const saved = await supabase.from('projects').upsert(
      { user_id: userId, id: doc.id, document: doc, updated_at: doc.updatedAt },
      { onConflict: 'user_id,id' }
    );
    fail(saved.error);
  }
  let changed = false;
  for (const id of plan.download) {
    const row = remote.find((item) => item.id === id);
    if (!row) continue;
    await putProject(row.doc, false);
    changed = true;
  }
  return changed;
}

async function syncTemplates(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const listed = await supabase.from('templates').select('id, template, updated_at');
  fail(listed.error);
  const remote = ((listed.data ?? []) as { id: string; template: unknown }[]).flatMap((row) => {
    const template = asTemplate(row.template);
    if (!template) return [];
    return [{ id: row.id, updatedAt: template.updatedAt, template }];
  });
  const local = await db.templates.toArray();
  const blocked = await deletionIds(supabase, 'template');
  for (const row of remote) {
    if (!blocked.has(row.id)) continue;
    const deleted = await supabase.from('templates').delete().eq('id', row.id);
    fail(deleted.error);
  }
  const plan = planMerge(
    local.map((template) => ({ id: template.id, updatedAt: template.updatedAt })),
    remote.filter((row) => !blocked.has(row.id)).map((row) => ({ id: row.id, updatedAt: row.updatedAt }))
  );
  for (const id of plan.upload) {
    const template = local.find((item) => item.id === id);
    if (!template) continue;
    const saved = await supabase.from('templates').upsert(
      { user_id: userId, id: template.id, template, updated_at: template.updatedAt },
      { onConflict: 'user_id,id' }
    );
    fail(saved.error);
  }
  let changed = false;
  for (const id of plan.download) {
    const row = remote.find((item) => item.id === id);
    if (!row) continue;
    await db.templates.put(row.template);
    changed = true;
  }
  return changed;
}

async function syncPreferences(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const local = loadPreferences();
  const listed = await supabase.from('preferences').select('settings, updated_at').eq('user_id', userId).maybeSingle();
  fail(listed.error);
  const row = listed.data as { settings: unknown; updated_at: string } | null;
  const remoteAt = row?.updated_at ?? null;
  const action = planSettings(local.updatedAt, remoteAt);
  if (action === 'upload') {
    const saved = await supabase.from('preferences').upsert(
      {
        user_id: userId,
        settings: { lastProjectId: local.lastProjectId },
        updated_at: local.updatedAt
      },
      { onConflict: 'user_id' }
    );
    fail(saved.error);
    return false;
  }
  if (action === 'download' && row) {
    const settings = readSettings(row.settings);
    savePreferences({ lastProjectId: settings.lastProjectId, updatedAt: row.updated_at }, false);
    return true;
  }
  return false;
}

async function syncAssets(supabase: SupabaseClient, userId: string) {
  const projects = await db.projects.toArray();
  const templates = await db.templates.toArray();
  const ids = assetIds([...projects, ...templates.map((item) => item.document)]);
  const listed = await supabase.from('assets').select('id, content_type, created_at');
  fail(listed.error);
  const remote = new Map(((listed.data ?? []) as { id: string; content_type: string; created_at: string }[]).map((row) => [row.id, row]));
  for (const id of ids) {
    const local = await db.assets.get(id);
    const far = remote.get(id);
    if (local && !far) {
      const uploaded = await supabase.storage.from(BUCKET).upload(`${userId}/${id}`, local.blob, {
        contentType: contentType(local.type),
        upsert: true
      });
      fail(uploaded.error);
      const saved = await supabase.from('assets').upsert(
        { user_id: userId, id, content_type: contentType(local.type), created_at: local.createdAt },
        { onConflict: 'user_id,id' }
      );
      fail(saved.error);
    } else if (far && !local) {
      const downloaded = await supabase.storage.from(BUCKET).download(`${userId}/${id}`);
      fail(downloaded.error);
      if (!downloaded.data) continue;
      await db.assets.put({ id, blob: downloaded.data, type: far.content_type || 'application/octet-stream', createdAt: far.created_at });
    }
  }
}

async function assetReferenced(id: string): Promise<boolean> {
  const projects = await db.projects.toArray();
  const templates = await db.templates.toArray();
  return assetIds([...projects, ...templates.map((item) => item.document)]).includes(id);
}

function assetIds(docs: DesignDocument[]): string[] {
  const ids = new Set<string>();
  for (const doc of docs) {
    if (doc.canvas.background.type === 'image' && doc.canvas.background.assetId) ids.add(doc.canvas.background.assetId);
    if (doc.video?.logoAssetId) ids.add(doc.video.logoAssetId);
  }
  return [...ids];
}

function asTemplate(value: unknown): UserTemplate | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<UserTemplate>;
  const design = validateDesign(row.document);
  if (!design.ok || row.schemaVersion !== 1) return null;
  if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.createdAt !== 'string' || typeof row.updatedAt !== 'string') return null;
  if (row.kind && row.kind !== design.doc.kind) return null;
  return {
    schemaVersion: 1,
    id: row.id.slice(0, 80),
    name: row.name.slice(0, 40),
    kind: design.doc.kind,
    document: design.doc,
    createdAt: row.createdAt.slice(0, 40),
    updatedAt: row.updatedAt.slice(0, 40)
  };
}

async function deletionIds(supabase: SupabaseClient, entity: string): Promise<Set<string>> {
  const listed = await supabase.from('deletions').select('id').eq('entity', entity);
  fail(listed.error);
  return new Set(((listed.data ?? []) as { id: string }[]).map((row) => row.id));
}

function contentType(type: string): string {
  if (!type || type.endsWith('/*')) return 'application/octet-stream';
  return type;
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
