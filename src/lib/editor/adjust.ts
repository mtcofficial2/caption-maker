/** Wheel and trackpad scroll should not move a slider or number field unless that field is focused. */
export function shouldBlockAdjustWheel(controlType: string, focused: boolean): boolean {
  if (controlType !== 'range' && controlType !== 'number') return false;
  return !focused;
}

export function blockAccidentalAdjust(node: HTMLElement) {
  const onWheel = (event: WheelEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (!shouldBlockAdjustWheel(target.type, document.activeElement === target)) return;
    event.preventDefault();
  };
  node.addEventListener('wheel', onWheel, { passive: false });
  return {
    destroy() {
      node.removeEventListener('wheel', onWheel);
    }
  };
}
