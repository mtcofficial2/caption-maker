import { describe, expect, it } from 'vitest';
import { readSettings } from '#lib/account/settings.js';

describe('readSettings', () => {
  it('reads a last-opened design id', () => {
    expect(readSettings({ lastProjectId: 'prj_1' })).toEqual({ lastProjectId: 'prj_1' });
  });

  it('drops missing or unusable values', () => {
    expect(readSettings(null)).toEqual({ lastProjectId: null });
    expect(readSettings({})).toEqual({ lastProjectId: null });
    expect(readSettings({ lastProjectId: 12 })).toEqual({ lastProjectId: null });
    expect(readSettings({ lastProjectId: '   ' })).toEqual({ lastProjectId: null });
    expect(readSettings({ lastProjectId: 'x'.repeat(81) })).toEqual({ lastProjectId: null });
  });
});
