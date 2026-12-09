import { describe, expect, it } from 'vitest';
import { shouldBlockAdjustWheel } from '#lib/editor/adjust.js';

describe('shouldBlockAdjustWheel', () => {
  it('blocks a scroll over a slider that is not focused', () => {
    expect(shouldBlockAdjustWheel('range', false)).toBe(true);
    expect(shouldBlockAdjustWheel('number', false)).toBe(true);
  });

  it('allows a scroll while the control is focused or while another control is under the pointer', () => {
    expect(shouldBlockAdjustWheel('range', true)).toBe(false);
    expect(shouldBlockAdjustWheel('text', false)).toBe(false);
    expect(shouldBlockAdjustWheel('text', true)).toBe(false);
  });
});
