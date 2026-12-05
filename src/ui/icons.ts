/** Inline SVG-набор иконок (замена emoji): единый стиль — stroke 1.5, currentColor. */

export type IconName =
  | 'light'
  | 'snapshot'
  | 'target'
  | 'rotate'
  | 'labels'
  | 'search'
  | 'upload'
  | 'ruler'
  | 'compare'
  | 'catalog'
  | 'download'
  | 'close'
  | 'lock'
  | 'unlock'
  | 'edit'
  | 'split'
  | 'phone';

const ICON_PATHS: Record<IconName, string> = {
  light: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.2 2.2h4.8c.1-.9.5-1.6 1.2-2.2A6 6 0 0 0 12 3z"/>',
  snapshot:
    '<path d="M14.5 4h-5L7.7 6.3a1 1 0 0 1-.83.45H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.75a2 2 0 0 0-2-2h-2.87a1 1 0 0 1-.83-.45L14.5 4z"/><circle cx="12" cy="13" r="3.2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  labels: '<path d="M12.6 2.6a2 2 0 0 0-1.4-.6H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4l-8.7-8.7z"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  ruler: '<path d="M21.3 8.7a2.4 2.4 0 0 0-3.4 0L8.7 17.9a2.4 2.4 0 0 0 0 3.4l2.6 2.6a2.4 2.4 0 0 0 3.4 0l9.2-9.2a2.4 2.4 0 0 0 0-3.4z"/><path d="m7.5 10.5 2 2"/><path d="m10.5 7.5 2 2"/><path d="m13.5 4.5 2 2"/><path d="m16.5 13.5 2 2"/>',
  compare: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  catalog:
    '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.75-1.35"/>',
  edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="m15 5 4 4"/>',
  split: '<path d="M12 3v4"/><path d="M12 7l-5 5"/><path d="M12 7l5 5"/><rect x="3" y="12" width="6" height="8" rx="1.5"/><rect x="15" y="12" width="6" height="8" rx="1.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
};

/** SVG-разметка иконки (viewBox 24, stroke 1.5, currentColor). */
export function iconSvg(name: IconName): string {
  const paths = ICON_PATHS[name];
  if (!paths) throw new Error(`Неизвестная иконка: ${String(name)}`);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    paths +
    '</svg>'
  );
}

/** Создаёт inline SVG-элемент иконки. */
export function icon(name: IconName, className = 'btn-icon'): SVGSVGElement {
  const template = document.createElement('template');
  template.innerHTML = iconSvg(name).trim();
  const svg = template.content.firstElementChild;
  if (!(svg instanceof SVGSVGElement)) throw new Error(`Не удалось создать иконку: ${name}`);
  svg.classList.add(className);
  return svg;
}

/** [data-icon]-инжектор для статической разметки (re-skin #39). */
/** SVG-иконки UI kit: stroke currentColor, 24x24. Инъекция — через injectIcons() по [data-icon]. */

const wrap = (inner: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;

/* Современный thin-line набор (в духе lucide, stroke 1.5) */
export const icons: Record<string, string> = {
  lighting: wrap('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
  snapshot: wrap('<path d="M14.5 4h-5L7.7 6.3a1 1 0 0 1-.83.45H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.75a2 2 0 0 0-2-2h-2.87a1 1 0 0 1-.83-.45L14.5 4z"/><circle cx="12" cy="13" r="3.2"/>'),
  reset: wrap('<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/>'),
  rotate: wrap('<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>'),
  labels: wrap('<path d="M12.6 2.6a2 2 0 0 0-1.4-.6H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4l-8.7-8.7z"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none"/>'),
  measure: wrap('<path d="M21.3 8.7a2.4 2.4 0 0 0-3.4 0L8.7 17.9a2.4 2.4 0 0 0 0 3.4l2.6 2.6a2.4 2.4 0 0 0 3.4 0l9.2-9.2a2.4 2.4 0 0 0 0-3.4z" transform="rotate(45 12 12)"/><path d="m7.5 10.5 2 2"/><path d="m10.5 7.5 2 2"/><path d="m13.5 4.5 2 2"/><path d="m16.5 13.5 2 2"/>'),
  compare: wrap('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>'),
  ar: wrap('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'),
  upload: wrap('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>'),
  catalog: wrap('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>'),
  close: wrap('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  help: wrap('<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'),
  download: wrap('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>'),
  edit: wrap('<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="m15 5 4 4"/>'),
  delete: wrap('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>'),
  'chevron-up': wrap('<path d="m18 15-6-6-6 6"/>'),
  'chevron-right': wrap('<path d="m9 18 6-6-6-6"/>'),
  split: wrap('<path d="M12 3v5"/><path d="m12 8-6 6"/><path d="m12 8 6 6"/><rect x="3" y="14" width="6" height="7" rx="1.5"/><rect x="15" y="14" width="6" height="7" rx="1.5"/>'),
  box: wrap('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'),
  explode: wrap('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M19.1 4.9l-2.2 2.2M7.1 16.9l-2.2 2.2"/>'),
  clip: wrap('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 15 15 3"/><path d="M9 21 21 9"/>'),
  env: wrap('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/>'),
};

export function injectIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const svg = icons[el.dataset.icon ?? ''];
    // вставляем SVG в начало, не затирая остальное содержимое (подписи .rail-label/.btn-label)
    if (svg && !el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', svg);
  });
}
