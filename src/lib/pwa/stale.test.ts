import { describe, expect, it } from 'vitest';
import { isStaleModuleError, planStaleReload } from '#lib/pwa/stale.js';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    }
  };
}

describe('stale module reload', () => {
  it('recognises a missing dynamic import', () => {
    const error = new TypeError('Failed to fetch dynamically imported module: https://mtcofficial2.github.io/caption-maker/_app/immutable/chunks/BQt5lUsv.js');
    expect(isStaleModuleError(error)).toBe(true);
    expect(isStaleModuleError(new Error('The video could not be read.'))).toBe(false);
  });

  it('reloads once, then stops so it cannot loop', () => {
    const storage = memoryStorage();
    const error = new TypeError('Failed to fetch dynamically imported module: /chunks/old.js');
    expect(planStaleReload(storage, error)).toBe('reload');
    expect(planStaleReload(storage, error)).toBe('stop');
    expect(planStaleReload(storage, new Error('nope'))).toBe('ignore');
  });
});
