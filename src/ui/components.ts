import { icon, type IconName } from './icons';

export type StatusKind = 'info' | 'ok' | 'warning' | 'error';

export interface ButtonOptions {
  id?: string;
  testid?: string;
  label?: string;
  icon?: IconName;
  title?: string;
  className?: string;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
}

/** Кнопка: опционально иконка + текст, id/data-testid/title/class. */
export function button(opts: ButtonOptions): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = opts.type ?? 'button';
  if (opts.id) el.id = opts.id;
  if (opts.testid) el.dataset.testid = opts.testid;
  if (opts.title) el.title = opts.title;
  if (opts.className) el.className = opts.className;
  if (opts.disabled) el.disabled = true;
  if (opts.icon) el.appendChild(icon(opts.icon));
  if (opts.label) el.appendChild(document.createTextNode(opts.label));
  if (opts.onClick) el.addEventListener('click', opts.onClick);
  return el;
}

export interface SliderRowOptions {
  label: string;
  /** отображаемое значение рядом с подписью (например, "0%") */
  value: string;
  min: number;
  max: number;
  step?: number;
  /** id и data-testid инпута */
  testid: string;
  /** data-testid value-спана, по умолчанию `${testid}-value`; id спана — valueId ?? valueTestid */
  valueTestid?: string;
  valueId?: string;
  inputValue?: number;
  onInput?: (input: HTMLInputElement) => void;
}

export interface SliderRow {
  label: HTMLLabelElement;
  input: HTMLInputElement;
  valueEl: HTMLElement;
}

/** Строка "подпись + range-инпут": label.hint[for] > span[data-testid=…-value] + input[type=range]. */
export function sliderRow(opts: SliderRowOptions): SliderRow {
  const valueTestid = opts.valueTestid ?? `${opts.testid}-value`;
  const label = document.createElement('label');
  label.className = 'hint';
  label.htmlFor = opts.testid;
  label.append(document.createTextNode(`${opts.label} `));
  const valueEl = document.createElement('span');
  valueEl.id = opts.valueId ?? valueTestid;
  valueEl.dataset.testid = valueTestid;
  valueEl.textContent = opts.value;
  label.appendChild(valueEl);
  const input = document.createElement('input');
  input.type = 'range';
  input.id = opts.testid;
  input.dataset.testid = opts.testid;
  input.min = String(opts.min);
  input.max = String(opts.max);
  if (opts.step !== undefined) input.step = String(opts.step);
  input.value = String(opts.inputValue ?? opts.min);
  if (opts.onInput) input.addEventListener('input', () => opts.onInput?.(input));
  return { label, input, valueEl };
}

export interface SectionOptions {
  id: string;
  title: string;
  open?: boolean;
  /** data-testid у summary, по умолчанию `${id}-summary` */
  testid?: string;
}

export interface Section {
  details: HTMLDetailsElement;
  summary: HTMLElement;
}

/** Аккордеон-секция: <details id><summary data-testid>…</summary>…</details>. */
export function section(opts: SectionOptions): Section {
  const details = document.createElement('details');
  details.id = opts.id;
  if (opts.open) details.open = true;
  const summary = document.createElement('summary');
  summary.dataset.testid = opts.testid ?? `${opts.id}-summary`;
  summary.textContent = opts.title;
  details.appendChild(summary);
  return { details, summary };
}

export interface ModalOptions {
  id?: string;
  testid?: string;
  closeTestid?: string;
  onClose?: () => void;
}

/** Модалка на <dialog>: .modal-head (заголовок + кнопка закрытия) + .modal-body. */
export function modal(
  title: string,
  body: HTMLElement | DocumentFragment | string,
  opts: ModalOptions = {},
): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  if (opts.id) dialog.id = opts.id;
  if (opts.testid) dialog.dataset.testid = opts.testid;
  const head = document.createElement('div');
  head.className = 'modal-head';
  const titleEl = document.createElement('p');
  titleEl.className = 'hint';
  titleEl.textContent = title;
  const closeBtn = button({
    icon: 'close',
    title: 'Закрыть',
    testid: opts.closeTestid,
    className: 'modal-close',
  });
  if (opts.onClose) closeBtn.addEventListener('click', opts.onClose);
  head.append(titleEl, closeBtn);
  const bodyEl = document.createElement('div');
  bodyEl.className = 'modal-body';
  if (typeof body === 'string') bodyEl.textContent = body;
  else bodyEl.appendChild(body);
  dialog.append(head, bodyEl);
  return dialog;
}

/** Строка статуса (например, #upload-status): <p class="hint" data-testid>. */
export function statusLine(testid: string, className = 'hint'): HTMLElement {
  const el = document.createElement('p');
  el.className = className;
  el.dataset.testid = testid;
  return el;
}

/** Пишет сообщение в statusLine и выставляет data-kind. */
export function setStatus(el: HTMLElement, message: string, kind: StatusKind = 'info'): void {
  el.textContent = message;
  el.dataset.kind = kind;
}

/** Временный тост поверх страницы (auto-remove после timeoutMs). */
export function toast(message: string, kind: StatusKind = 'info', timeoutMs = 4000): HTMLElement {
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.kind = kind;
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), timeoutMs);
  return el;
}

/** Бейдж: <span class="badge">. */
export function badge(text: string, className = 'badge'): HTMLElement {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

/** Empty state: иконка + заголовок + текст. */
export function emptyState(iconName: IconName, title: string, text: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'empty-state';
  const titleEl = document.createElement('h3');
  titleEl.textContent = title;
  const textEl = document.createElement('p');
  textEl.textContent = text;
  el.append(icon(iconName, 'empty-state-icon'), titleEl, textEl);
  return el;
}
