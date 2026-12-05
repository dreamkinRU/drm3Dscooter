import type { EnvironmentPreset, Viewer } from '../viewer';
import type { BottomSheetHandle } from './bottom-sheet';

/** Зависимости рельсы/панелей, которые поставляет main.ts. */
export interface RailDeps {
  viewer: Viewer;
  sections: [HTMLDetailsElement, HTMLButtonElement][];
  allSections: HTMLDetailsElement[];
  bottomSheet: BottomSheetHandle;
  hintsToggle: HTMLButtonElement;
}

const MOBILE_QUERY = '(max-width: 900px)';

/**
 * Рельса-секции: иконки «Взрыв-схема»/«Сечение»/«Окружение» открывают соответствующую секцию
 * в правой панели. Панель — аккордеон: при открытии одной секции остальные сворачиваются.
 * На мобильном выбор секции поднимает bottom sheet.
 */
export function setupRailSections(deps: RailDeps): void {
  const { sections, allSections, bottomSheet } = deps;
  for (const [acc, btn] of sections) {
    btn.addEventListener('click', () => {
      acc.open = !acc.open;
      if (acc.open && window.matchMedia(MOBILE_QUERY).matches) bottomSheet.open();
    });
    acc.addEventListener('toggle', () => {
      btn.classList.toggle('active', acc.open);
      if (acc.open) for (const other of allSections) if (other !== acc) other.open = false;
    });
  }
  for (const acc of allSections) {
    acc.addEventListener('toggle', () => {
      if (acc.open) for (const other of allSections) if (other !== acc) other.open = false;
    });
  }
  for (const [acc, btn] of sections) btn.classList.toggle('active', acc.open);
}

/** Секция «Окружение»: пресеты фона сцены / пола под моделью (чипы). */
export function setupEnvironment(deps: Pick<RailDeps, 'viewer'>): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#env-block [data-env]'));
  const syncActive = (preset: string): void => {
    for (const b of buttons) b.classList.toggle('active', b.dataset.env === preset);
  };
  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.env as EnvironmentPreset;
      deps.viewer.setEnvironment(preset);
      syncActive(preset);
    });
  }
  syncActive('ground'); // дефолтный пресет
}

/**
 * Подсказки (title) у кнопок левой рельсы: на мобильном по умолчанию выключены,
 * включаются переключателем «Подсказки» в футере.
 */
export function setupHintsToggle(deps: Pick<RailDeps, 'hintsToggle'>): void {
  const railButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#viewer-toolbar button'));
  for (const b of railButtons) if (b.title) b.dataset.hint = b.title;
  const mq = window.matchMedia(MOBILE_QUERY);
  let hintsOn = !mq.matches;
  const apply = (): void => {
    document.body.classList.toggle('hints-on', hintsOn);
    deps.hintsToggle.classList.toggle('active', hintsOn);
    for (const b of railButtons) {
      if (hintsOn && b.dataset.hint) b.title = b.dataset.hint;
      else b.removeAttribute('title');
    }
  };
  deps.hintsToggle.addEventListener('click', () => {
    hintsOn = !hintsOn;
    apply();
  });
  mq.addEventListener('change', (e) => {
    hintsOn = !e.matches;
    apply();
  });
  apply();
}

/** На мобильном все секции-аккордеоны свёрнуты по умолчанию (максимум обзора 3D). */
export function setupMobileSections(deps: Pick<RailDeps, 'allSections'>): void {
  const mq = window.matchMedia(MOBILE_QUERY);
  const collapse = (): void => {
    if (!mq.matches) return;
    for (const acc of deps.allSections) acc.open = false;
  };
  mq.addEventListener('change', collapse);
  collapse();
}
