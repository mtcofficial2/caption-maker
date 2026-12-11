import { describe, expect, it } from 'vitest';
import { clampScale, pinchScale, pointerDistance } from '#lib/editor/pinch.js';

describe('pinchScale', () => {
  it('grows when the fingers move apart and shrinks when they come together', () => {
    expect(pinchScale(80, 100, 120)).toBe(96);
    expect(pinchScale(80, 100, 70)).toBe(56);
  });

  it('clamps to the caption width bounds', () => {
    expect(pinchScale(90, 100, 200)).toBe(100);
    expect(pinchScale(50, 100, 40)).toBe(40);
    expect(clampScale(12)).toBe(40);
    expect(clampScale(140)).toBe(100);
  });

  it('keeps the starting width when the span is not usable', () => {
    expect(pinchScale(78, 0, 40)).toBe(78);
    expect(pointerDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});
