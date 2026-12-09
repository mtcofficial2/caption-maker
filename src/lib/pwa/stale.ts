const RELOAD_KEY = 'chameleon.stale-reload';

export function isStaleModuleError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
  return /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload/i.test(text);
}

export function planStaleReload(storage: Pick<Storage, 'getItem' | 'setItem'>, error: unknown): 'reload' | 'stop' | 'ignore' {
  if (!isStaleModuleError(error)) return 'ignore';
  if (storage.getItem(RELOAD_KEY) === '1') return 'stop';
  storage.setItem(RELOAD_KEY, '1');
  return 'reload';
}

export function reloadOnceForStaleModule(error: unknown): 'reload' | 'stop' | 'ignore' {
  if (typeof sessionStorage === 'undefined') return 'ignore';
  const plan = planStaleReload(sessionStorage, error);
  if (plan === 'reload') location.reload();
  return plan;
}
