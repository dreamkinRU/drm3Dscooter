/** Toast-уведомления: короткие сообщения поверх UI, живут в #toast-root (aria-live=polite). */

export type ToastKind = 'info' | 'ok' | 'warning' | 'error';

const TOAST_ROOT_ID = 'toast-root';
const TOAST_TTL_MS = 4000;
const MAX_TOASTS = 3;

export function showToast(message: string, kind: ToastKind = 'info'): void {
  const root = document.getElementById(TOAST_ROOT_ID);
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.kind = kind;
  el.dataset.testid = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  root.appendChild(el);
  while (root.children.length > MAX_TOASTS) root.firstElementChild?.remove();
  window.setTimeout(() => {
    el.remove();
  }, TOAST_TTL_MS);
}
