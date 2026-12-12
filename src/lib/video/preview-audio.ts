export type PreviewAudio = { muted: boolean; volume: number };

/** Sound is on unless the user has chosen mute. Play uses this, not a stuck autoplay mute. */
export function previewAudio(soundOn: boolean): PreviewAudio {
  return soundOn ? { muted: false, volume: 1 } : { muted: true, volume: 0 };
}

export function nextSound(soundOn: boolean): boolean {
  return !soundOn;
}

export function applyPreviewAudio(video: { muted: boolean; volume: number }, soundOn: boolean): PreviewAudio {
  const next = previewAudio(soundOn);
  video.muted = next.muted;
  video.volume = next.volume;
  return next;
}
