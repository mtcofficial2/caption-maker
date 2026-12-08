export type Settings = {
  lastProjectId: string | null;
};

export function readSettings(value: unknown): Settings {
  if (!value || typeof value !== 'object') return { lastProjectId: null };
  const id = (value as { lastProjectId?: unknown }).lastProjectId;
  if (typeof id !== 'string') return { lastProjectId: null };
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 80) return { lastProjectId: null };
  return { lastProjectId: trimmed };
}
