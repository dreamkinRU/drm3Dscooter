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
  | 'edit'
  | 'split'
  | 'phone';

const ICON_PATHS: Record<IconName, string> = {
  light: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.2 2.2h4.8c.1-.9.5-1.6 1.2-2.2A6 6 0 0 0 12 3z"/>',
  snapshot:
    '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  labels: '<path d="M3 11V4a1 1 0 0 1 1-1h7l10 10-8 8L3 11z"/><circle cx="8" cy="8" r="1.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  upload: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/><path d="M5 21h14"/>',
  ruler: '<rect x="2.5" y="9" width="19" height="6" rx="1"/><path d="M7 9v3"/><path d="M11 9v3"/><path d="M15 9v3"/><path d="M19 9v3"/>',
  compare: '<path d="M8 17V7"/><path d="m5 10 3-3 3 3"/><path d="M16 7v10"/><path d="m13 14 3 3 3-3"/>',
  catalog:
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  close: '<path d="m6 6 12 12"/><path d="M18 6 6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  edit: '<path d="M12 20h8"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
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
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;

export const icons: Record<string, string> = {
  lighting: wrap('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.7 1 1.5 1 2.5h6c0-1 .2-1.8 1-2.5A6 6 0 0 0 12 3z"/>'),
  snapshot: wrap('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>'),
  reset: wrap('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  rotate: wrap('<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 3v4h-4"/>'),
  labels: wrap('<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.4"/>'),
  measure: wrap('<rect x="3" y="9" width="18" height="7" rx="1.5"/><path d="M7 9v3M11 9v3M15 9v3M19 9v3"/>'),
  compare: wrap('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>'),
  ar: wrap('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10.5 5h3"/><path d="M12 9l3 1.8v3.4L12 16l-3-1.8v-3.4L12 9z"/>'),
  upload: wrap('<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>'),
  catalog: wrap('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>'),
  close: wrap('<path d="M6 6l12 12M18 6L6 18"/>'),
  help: wrap('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8"/><circle cx="12" cy="17.2" r="0.4" fill="currentColor"/>'),
  download: wrap('<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>'),
  edit: wrap('<path d="M4 20h4l11-11a2.1 2.1 0 0 0-3-3L5 17l-1 3z"/><path d="M13.5 6.5l3 3"/>'),
  delete: wrap('<path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6 7l1 13h10l1-13"/>'),
  'chevron-up': wrap('<path d="M6 14l6-6 6 6"/>'),
  split: wrap('<path d="M12 3v4"/><path d="M12 7l-5 5"/><path d="M12 7l5 5"/><rect x="3" y="12" width="6" height="8" rx="1.5"/><rect x="15" y="12" width="6" height="8" rx="1.5"/>'),
  box: wrap('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4 7.5l8 4.5 8-4.5"/><path d="M12 12v9"/>'),
  explode: wrap('<circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/>'),
  clip: wrap('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 15L15 4"/><path d="M9 20L20 9"/>'),
};

export function injectIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const svg = icons[el.dataset.icon ?? ''];
    if (svg && !el.querySelector('svg')) el.innerHTML = svg;
  });
}
