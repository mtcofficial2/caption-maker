import { describe, expect, it } from 'vitest';
import { applyPreviewAudio, nextSound, previewAudio } from '#lib/video/preview-audio.js';

describe('preview audio', () => {
  it('turns sound on when the user plays', () => {
    const video = { muted: true, volume: 0 };
    expect(applyPreviewAudio(video, true)).toEqual({ muted: false, volume: 1 });
    expect(video).toEqual({ muted: false, volume: 1 });
    expect(previewAudio(true)).toEqual({ muted: false, volume: 1 });
  });

  it('mutes and unmutes from the sound toggle', () => {
    expect(nextSound(true)).toBe(false);
    const video = { muted: false, volume: 1 };
    applyPreviewAudio(video, nextSound(true));
    expect(video).toEqual({ muted: true, volume: 0 });
    applyPreviewAudio(video, nextSound(false));
    expect(video).toEqual({ muted: false, volume: 1 });
  });
});
