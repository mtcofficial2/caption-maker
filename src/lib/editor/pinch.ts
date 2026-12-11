export const CAPTION_SCALE_MIN = 40;
export const CAPTION_SCALE_MAX = 100;

export function pointerDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Width percent after a pinch. Growing the finger span grows the caption. */
export function pinchScale(startWidth: number, startDistance: number, nextDistance: number): number {
  if (!(startDistance > 0) || !Number.isFinite(nextDistance)) return clampScale(startWidth);
  return clampScale(startWidth * (nextDistance / startDistance));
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
  if (!Number.isFinite(width)) return CAPTION_SCALE_MIN;
  return Math.max(CAPTION_SCALE_MIN, Math.min(CAPTION_SCALE_MAX, Math.round(width)));
}
