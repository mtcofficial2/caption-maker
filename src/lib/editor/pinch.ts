/** Uniform caption scale. 1 keeps the designed card; lower shrinks it as a rectangle. */
export const CAPTION_SCALE_MIN = 0.45;
export const CAPTION_SCALE_MAX = 1.25;
/** Publisher, headline, and footer text scales. They do not change the card width. */
export const TEXT_SCALE_MIN = 0.5;
export const TEXT_SCALE_MAX = 1.3;

export function pointerDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Scale after a pinch. A shorter finger span shrinks the card.
 * A longer span grows it. The result stays inside the caption scale bounds.
 */
export function pinchScale(startScale: number, startDistance: number, nextDistance: number): number {
  if (!(startDistance > 0) || !Number.isFinite(nextDistance)) return clampCaptionScale(startScale);
  return clampCaptionScale(startScale * (nextDistance / startDistance));
}

export function clampCaptionScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const next = Math.max(CAPTION_SCALE_MIN, Math.min(CAPTION_SCALE_MAX, scale));
  return Math.round(next * 1000) / 1000;
}

export function clampTextScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const next = Math.max(TEXT_SCALE_MIN, Math.min(TEXT_SCALE_MAX, scale));
  return Math.round(next * 1000) / 1000;
}

export function preventPinchZoom(node: HTMLElement) {
  const stop = (event: TouchEvent) => {
    if (event.touches.length >= 2) event.preventDefault();
  };
  node.addEventListener('touchstart', stop, { passive: false });
  node.addEventListener('touchmove', stop, { passive: false });
  return {
    destroy() {
      node.removeEventListener('touchstart', stop);
      node.removeEventListener('touchmove', stop);
    }
  };
}

export function clampScale(width: number): number {
  if (!Number.isFinite(width)) return 40;
  return Math.max(40, Math.min(100, Math.round(width)));
}
