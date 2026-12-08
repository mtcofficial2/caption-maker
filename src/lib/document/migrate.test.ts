import { describe, expect, it } from 'vitest';
import { parseDesignFile, templateFromLegacy } from './migrate.js';

describe('legacy templates', () => {
  it('turns a saved publication preset into a text-card template', () => {
    const template = templateFromLegacy({
      id: 'saved-abc',
      name: 'Desk',
      brand: 'DESK',
      footer: 'More on Desk',
      color: '#abc'
    });
    expect(template?.id).toBe('saved-abc');
    expect(template?.document.blocks.find((block) => block.role === 'masthead')?.text).toBe('DESK');
    expect(template?.document.blocks.find((block) => block.role === 'masthead')?.fill).toBe('#aabbcc');
    expect(template?.document.blocks.find((block) => block.role === 'headline')?.text).toBe('');
  });

  it('drops a preset that has no color', () => {
    expect(templateFromLegacy({ id: 'x', name: 'X', brand: 'B', footer: 'F', color: 'nope' })).toBeNull();
  });

  it('refuses a newer design file', () => {
    const result = parseDesignFile(JSON.stringify({ schemaVersion: 9, document: { schemaVersion: 9 } }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/newer version/);
  });
});
