import { describe, expect, it } from 'vitest';
import { normalizeHex } from './color.js';

describe('normalizeHex', () => {
  it('expands a 3-digit hex', () => {
    expect(normalizeHex('#abc')).toBe('#aabbcc');
    expect(normalizeHex('ABC')).toBe('#aabbcc');
  });

  it('accepts a 6-digit hex', () => {
    expect(normalizeHex('#0750AD')).toBe('#0750ad');
  });

  it('rejects values that are not a color', () => {
    expect(normalizeHex('#abcd')).toBeNull();
    expect(normalizeHex('gg0000')).toBeNull();
    expect(normalizeHex('')).toBeNull();
  });
});
