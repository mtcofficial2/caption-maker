import { describe, expect, it } from 'vitest';
import { clampCaptionScale, clampTextScale, pinchScale, pointerDistance } from '#lib/editor/pinch.js';

describe('pinchScale', () => {
  it('grows when the fingers move apart and shrinks when they come together', () => {
    expect(pinchScale(1, 100, 125)).toBe(1.25);
    expect(pinchScale(1, 100, 70)).toBe(0.7);
    expect(pinchScale(0.8, 200, 150)).toBe(0.6);
  });

  it('clamps the uniform caption scale', () => {
    expect(pinchScale(1, 100, 400)).toBe(1.25);
    expect(pinchScale(0.5, 100, 40)).toBe(0.45);
    expect(clampCaptionScale(0.1)).toBe(0.45);
    expect(clampCaptionScale(3)).toBe(1.25);
    expect(clampCaptionScale(Number.NaN)).toBe(1);
  });

  it('clamps each text scale without touching the caption scale', () => {
    expect(clampTextScale(0.2)).toBe(0.5);
    expect(clampTextScale(1.4)).toBe(1.3);
    expect(clampTextScale(0.75)).toBe(0.75);
    expect(clampTextScale(Number.NaN)).toBe(1);
  });

  it('keeps the starting scale when the span is not usable', () => {
    expect(pinchScale(0.78, 0, 40)).toBe(0.78);
    expect(pointerDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});
