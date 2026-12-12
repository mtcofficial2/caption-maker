/** Shared motion. Springs stay on transform and opacity so video playback and pinch stay smooth. */
export const SPRING = 'cubic-bezier(0.22, 1.15, 0.36, 1)';
export const PRESS_SCALE = 0.97;
export const SHEET_DISMISS_PX = 90;

export function motionAllowed(reduce: boolean): boolean {
  return !reduce;
}

export function sheetShouldDismiss(distance: number): boolean {
  return distance > SHEET_DISMISS_PX;
}

export type HapticKind = 'light' | 'medium' | 'success';

/** Native impact name. Web builds call this and then skip the plugin. */
export function hapticStyle(kind: HapticKind): 'light' | 'medium' | 'success' {
  if (kind === 'success') return 'success';
  if (kind === 'medium') return 'medium';
  return 'light';
}

export async function tap(kind: HapticKind = 'light'): Promise<void> {
  if (typeof window === 'undefined') return;
  const native = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
  if (!native) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    const style = hapticStyle(kind);
    if (style === 'success') {
      await Haptics.notification({ type: NotificationType.Success });
      return;
    }
    await Haptics.impact({ style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } catch {
    /* The web build and browsers have no haptic motor. */
  }
}

/** Drag a sheet by its handle. A long downward drag closes the dialog. */
export function sheetDrag(node: HTMLElement) {
  let startY = 0;
  let distance = 0;
  let dragging = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function onDown(event: PointerEvent) {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('.sheet-handle')) return;
    dragging = true;
    startY = event.clientY;
    distance = 0;
    node.setPointerCapture(event.pointerId);
  }

  function onMove(event: PointerEvent) {
    if (!dragging) return;
    distance = Math.max(0, event.clientY - startY);
    node.style.transform = `translateY(${distance}px)`;
  }

  function onUp(event: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    if (node.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
    if (sheetShouldDismiss(distance)) node.closest('dialog')?.close();
    node.style.transform = reduced ? '' : '';
    distance = 0;
    node.style.transition = 'transform 420ms cubic-bezier(0.22, 1.15, 0.36, 1)';
    node.style.transform = '';
    window.setTimeout(() => {
      node.style.transition = '';
    }, 460);
  }

  node.addEventListener('pointerdown', onDown);
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerup', onUp);
  node.addEventListener('pointercancel', onUp);
  return {
    destroy() {
      node.removeEventListener('pointerdown', onDown);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerup', onUp);
      node.removeEventListener('pointercancel', onUp);
    }
  };
}
