import { isNewer } from '#lib/account/merge.js';
import { nudge } from '#lib/account/nudge.js';
import { nowIso } from '#lib/document/id.js';
import { db, type PreferenceRecord } from '#lib/persist/db.js';

const KEY = 'chameleon.prefs.v1';
const UNSET = '1970-01-01T00:00:00.000Z';

export type Preferences = {
  lastProjectId: string | null;
  updatedAt: string;
};

const EMPTY: Preferences = { lastProjectId: null, updatedAt: UNSET };

export function loadPreferences(): Preferences {
  const read = readLocal();
  if (read) return read;
  return { ...EMPTY };
}

export function savePreferences(prefs: Preferences, sync = true): void {
  const next: Preferences = {
    lastProjectId: typeof prefs.lastProjectId === 'string' && prefs.lastProjectId ? prefs.lastProjectId : null,
    updatedAt: prefs.updatedAt || nowIso()
  };
  writeLocal(next);
  void db.preferences.put({ id: 'local', ...next }).catch(() => undefined);
  if (sync) nudge();
}

export function rememberProject(id: string): void {
  try {
    const prefs = loadPreferences();
    if (prefs.lastProjectId === id) return;
    savePreferences({ lastProjectId: id, updatedAt: nowIso() });
  } catch {
    /* Preferences are optional. The design itself is stored separately. */
  }
}

/** Dexie is the offline cache. localStorage stays so the studio can read settings immediately. */
export async function hydratePreferences(): Promise<void> {
  try {
    const local = loadPreferences();
    const cached = await db.preferences.get('local');
    if (cached && isNewer(cached.updatedAt, local.updatedAt)) {
      writeLocal({ lastProjectId: cached.lastProjectId, updatedAt: cached.updatedAt });
      return;
    }
    if (!cached || isNewer(local.updatedAt, cached.updatedAt)) {
      const row: PreferenceRecord = { id: 'local', lastProjectId: local.lastProjectId, updatedAt: local.updatedAt };
      await db.preferences.put(row);
    }
  } catch {
    /* IndexedDB can be unavailable. The localStorage copy still works offline. */
  }
}

function readLocal(): Preferences | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<Preferences> | null;
    if (!raw || typeof raw !== 'object') return null;
    const lastProjectId = typeof raw.lastProjectId === 'string' && raw.lastProjectId ? raw.lastProjectId : null;
    if (typeof raw.updatedAt === 'string' && raw.updatedAt) {
      return { lastProjectId, updatedAt: raw.updatedAt };
    }
    const migrated = { lastProjectId, updatedAt: UNSET };
    writeLocal(migrated);
    return migrated;
  } catch {
    return null;
  }
}

function writeLocal(prefs: Preferences): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(prefs));
}
