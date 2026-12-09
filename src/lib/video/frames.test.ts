import { describe, expect, it } from 'vitest';
import { acceptFrame, clipFrame } from '#lib/video/frames.js';

describe('clipFrame', () => {
  it('keeps each decoded frame once inside the trim', () => {
    const frames = Array.from({ length: 600 }, (_, index) => ({ timestamp: index / 30, duration: 1 / 30 }));
    const kept = [];
    let previous = -1;
    for (const frame of frames) {
      const next = acceptFrame(previous, frame, 0, 20);
      if (!next) continue;
      kept.push(next);
      previous = next.timestamp;
    }
    expect(kept).toHaveLength(600);
    expect(kept[0]?.timestamp).toBe(0);
    expect(kept[599]?.timestamp).toBeCloseTo(599 / 30, 5);
  });

  it('drops a second frame that lands on the same output time', () => {
    const first = acceptFrame(-1, { timestamp: 1, duration: 1 / 30 }, 0, 5);
    const repeat = acceptFrame(first?.timestamp ?? 0, { timestamp: 1, duration: 1 / 30 }, 0, 5);
    expect(first?.duration).toBeCloseTo(1 / 30, 5);
    expect(repeat).toBeNull();
  });

  it('clips a frame that hangs over the trim edges', () => {
    expect(clipFrame({ timestamp: 0, duration: 1 }, 0.25, 0.75)).toEqual({ timestamp: 0, duration: 0.5 });
    expect(clipFrame({ timestamp: 2, duration: 1 / 30 }, 0, 2)).toBeNull();
  });
});
