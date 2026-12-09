import { describe, expect, it } from 'vitest';
import { evenPlaybackSize, importRoute } from '#lib/video/playable.js';

describe('importRoute', () => {
  it('keeps a file the editor can play', () => {
    expect(importRoute(true, true, true)).toBe('keep');
    expect(importRoute(true, false, true)).toBe('keep');
  });

  it('transcodes with WebCodecs before the Android decoder', () => {
    expect(importRoute(false, true, true)).toBe('web');
    expect(importRoute(false, false, true)).toBe('native');
    expect(importRoute(false, false, false)).toBe('keep');
  });
});

describe('evenPlaybackSize', () => {
  it('keeps a 1080p portrait frame and caps a larger one', () => {
    expect(evenPlaybackSize(1080, 1920)).toEqual({ width: 1080, height: 1920 });
    expect(evenPlaybackSize(2160, 3840)).toEqual({ width: 1080, height: 1920 });
    expect(evenPlaybackSize(1919, 1079).width % 2).toBe(0);
    expect(evenPlaybackSize(1919, 1079).height % 2).toBe(0);
  });
});
