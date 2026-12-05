/** Мобильный bottom sheet (≤900px) для правой панели: snap-точки collapsed/half/full, свайп за ручку, кнопка-тоггл. */

export type SheetSnap = 'collapsed' | 'half' | 'full';

const SNAP_ORDER: SheetSnap[] = ['collapsed', 'half', 'full'];
const DRAG_THRESHOLD_PX = 40;
const MOBILE_QUERY = '(max-width: 900px)';

export interface BottomSheetHandle {
  /** Раскрыть шит полностью (например, при выборе секции в рельсе на мобильном). */
  open(): void;
  isEnabled(): boolean;
}

export function initBottomSheet(panel: HTMLElement, toggle: HTMLButtonElement, handle: HTMLElement): BottomSheetHandle {
  const mq = window.matchMedia(MOBILE_QUERY);
  let enabled = false;
  let snap: SheetSnap = 'half';
  let dragging = false;
  let startY = 0;

  const apply = (): void => {
    panel.classList.toggle('sheet', enabled);
    panel.classList.remove('snap-collapsed', 'snap-half', 'snap-full');
    if (enabled) panel.classList.add(`snap-${snap}`);
    toggle.classList.toggle('visible', enabled);
    toggle.setAttribute('aria-expanded', String(enabled && snap !== 'collapsed'));
  };

  const setSnap = (next: SheetSnap): void => {
    snap = next;
    apply();
  };

  const step = (dir: 1 | -1): void => {
    const i = SNAP_ORDER.indexOf(snap);
    const next = SNAP_ORDER[Math.min(SNAP_ORDER.length - 1, Math.max(0, i + dir))];
    setSnap(next);
  };

  toggle.addEventListener('click', () => {
    const i = SNAP_ORDER.indexOf(snap);
    setSnap(SNAP_ORDER[(i + 1) % SNAP_ORDER.length]);
  });

  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging) return;
    panel.style.setProperty('--drag-dy', `${event.clientY - startY}px`);
  };
  const endDrag = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    window.removeEventListener('mousemove', onPointerMove as EventListener);
    window.removeEventListener('mouseup', endDrag as EventListener);
    panel.classList.remove('dragging');
    panel.style.removeProperty('--drag-dy');
    const dy = event.clientY - startY;
    if (dy < -DRAG_THRESHOLD_PX) step(1);
    else if (dy > DRAG_THRESHOLD_PX) step(-1);
    else apply();
  };
  const beginDrag = (clientY: number, pointerId?: number): void => {
    if (!enabled || dragging) return;
    dragging = true;
    startY = clientY;
    if (pointerId !== undefined) {
      try {
        handle.setPointerCapture(pointerId);
      } catch {
        // headless: продолжаем с window-слушателями
      }
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('mousemove', onPointerMove as EventListener);
    window.addEventListener('mouseup', endDrag as EventListener);
    panel.classList.add('dragging');
  };
  handle.addEventListener('pointerdown', (event) => beginDrag(event.clientY, event.pointerId));
  handle.addEventListener('mousedown', (event) => beginDrag(event.clientY));

  const onMediaChange = (): void => {
    enabled = mq.matches;
    if (enabled && !panel.classList.contains('sheet')) snap = 'half';
    apply();
  };
  mq.addEventListener('change', onMediaChange);
  onMediaChange();
  return {
    open: () => {
      if (enabled) setSnap('full');
    },
    isEnabled: () => enabled,
  };
}
