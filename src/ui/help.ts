/** Онбординг: модалка «Как пользоваться» при первом визите (localStorage-флаг), закрытие по ✕/Esc, открытие по «?». */

const ONBOARDED_KEY = 'drm3dscooter.onboarded';

export interface HelpModalOptions {
  modal: HTMLDialogElement;
  closeButton: HTMLButtonElement;
  openButton?: HTMLButtonElement | null;
}

function isEditableTarget(target: HTMLElement | null): boolean {
  return (
    !!target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  );
}

export function initHelp({ modal, closeButton, openButton }: HelpModalOptions): { open: () => void } {
  const markSeen = (): void => {
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // приватный режим и т.п. — просто не сохраняем
    }
  };
  // non-modal show(): справка не блокирует клики по приложению (pointer-events см. в CSS)
  const open = (): void => {
    if (!modal.open) modal.show();
  };
  const close = (): void => {
    if (modal.open) modal.close();
  };
  closeButton.addEventListener('click', close);
  modal.addEventListener('close', markSeen);
  openButton?.addEventListener('click', () => {
    if (modal.open) close();
    else open();
  });
  let seen = false;
  try {
    seen = localStorage.getItem(ONBOARDED_KEY) === '1';
  } catch {
    seen = false;
  }
  if (!seen) open();
  window.addEventListener('keydown', (event) => {
    if (isEditableTarget(event.target as HTMLElement | null)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '?' && !modal.open) open();
    if (event.key === 'Escape' && modal.open) close();
  });
  return { open };
}
