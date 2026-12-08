import { templateFromLegacy } from '#lib/document/migrate.js';
import { db } from '#lib/persist/db.js';

const TEMPLATE_KEY = 'chameleon-caption-templates-v1';
const MIGRATED_KEY = 'chameleon-caption-migrated-v1';

export async function importLegacyTemplates(): Promise<number> {
  if (typeof localStorage === 'undefined') return 0;
  let raw: unknown;
  try {
    raw = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || '[]');
  } catch {
    return 0;
  }
  if (!Array.isArray(raw)) return 0;
  let imported = 0;
  for (const item of raw) {
    const template = templateFromLegacy(item);
    if (!template) continue;
    try {
      const existing = await db.templates.get(template.id);
      if (existing) continue;
      await db.templates.put(template);
      imported += 1;
    } catch {
      /* Leave the original keys in place so the older page can still read them. */
    }
  }
  try {
    localStorage.setItem(MIGRATED_KEY, new Date().toISOString());
  } catch {
    /* The import itself already succeeded. */
  }
  return imported;
}
