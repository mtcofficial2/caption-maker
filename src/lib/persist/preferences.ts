const KEY = 'chameleon.prefs.v1';

export type Preferences = {
  lastProjectId: string | null;
};

const EMPTY: Preferences = { lastProjectId: null };

export function loadPreferences(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Preferences | null;
    if (!raw || typeof raw !== 'object') return { ...EMPTY };
    return { lastProjectId: typeof raw.lastProjectId === 'string' ? raw.lastProjectId : null };
  } catch {
    return { ...EMPTY };
  }
}

export function savePreferences(prefs: Preferences): void {
  localStorage.setItem(KEY, JSON.stringify(prefs));
}

export function rememberProject(id: string): void {
  try {
    const prefs = loadPreferences();
    prefs.lastProjectId = id;
    savePreferences(prefs);
  } catch {
    /* Preferences are optional. The design itself is stored separately. */
  }
}
