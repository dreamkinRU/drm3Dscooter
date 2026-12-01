import './ui/tokens.css';
import './style.css';
import { button, section, sliderRow } from './ui/components';
import { icon } from './ui/icons';
import { DEFAULT_LIGHTING, Viewer, type LightingSettings } from './viewer';
import {
  catalogId,
  clearCatalog,
  deleteModel,
  formatBytes,
  getModel,
  glbNameFor,
  listModels,
  saveModel,
  type CatalogEntry,
} from './catalog';
import { parsePartHash, partHash } from './share-link';
import { demoCatalog, type PartInfo } from './parts';
import { buildPlaceholderScooter } from './placeholder-scooter';
import {
  DEFAULT_EXPLODE_SETTINGS,
  type ExplodeMode,
  type ExplodeSettings,
} from './exploded-view';

// Тулбар, compare-bar, аккордеон и футер собираются билдерами из src/ui (id/data-testid сохранены).
function buildToolbar(): void {
  const toolbar = document.querySelector<HTMLElement>('#viewer-toolbar');
  if (!toolbar) return;
  toolbar.textContent = '';
  toolbar.append(
    button({ id: 'btn-lighting', testid: 'btn-lighting', icon: 'light', title: 'Освещение' }),
    button({ id: 'btn-snapshot', testid: 'btn-snapshot', icon: 'snapshot', label: 'Снимок', title: 'Снимок PNG (S)' }),
    button({
      id: 'btn-reset-camera',
      testid: 'btn-reset-camera',
      icon: 'target',
      label: 'Камера',
      title: 'Сбросить камеру (R)',
    }),
    button({ id: 'btn-rotate', testid: 'btn-rotate', icon: 'rotate', label: 'Вращение', title: 'Автовращение' }),
    button({
      id: 'btn-labels',
      testid: 'btn-labels',
      icon: 'labels',
      label: 'Названия',
      title: 'Названия деталей: скрыть / показать / редактировать положение (L)',
    }),
    button({
      id: 'btn-measure',
      testid: 'btn-measure',
      icon: 'ruler',
      label: 'Рулетка',
      title: 'Рулетка: 2 клика по модели (M)',
    }),
    button({
      id: 'btn-compare',
      testid: 'btn-compare',
      icon: 'compare',
      label: 'Сравнить',
      title: 'Сравнить две модели рядом (V)',
    }),
    button({
      id: 'btn-ar',
      testid: 'btn-ar',
      icon: 'phone',
      label: 'AR',
      title: 'AR: модель в реальном масштабе через камеру телефона (WebXR)',
    }),
  );
}

function buildCompareBar(): void {
  const bar = document.querySelector<HTMLElement>('#compare-bar');
  if (!bar) return;
  bar.textContent = '';
  const hint = document.createElement('span');
  hint.className = 'hint';
  hint.textContent = 'Модель B:';
  const upload = button({
    id: 'compare-upload',
    testid: 'compare-upload',
    icon: 'upload',
    label: 'Загрузить',
    title: 'Загрузить вторую модель (.glb / .fbx / .obj / .zip)',
  });
  const name = document.createElement('span');
  name.id = 'compare-name';
  name.dataset.testid = 'compare-name';
  const exit = button({
    id: 'compare-exit',
    testid: 'compare-exit',
    icon: 'close',
    title: 'Выйти из режима сравнения',
  });
  const fileInput = document.createElement('input');
  fileInput.id = 'compare-file-input';
  fileInput.type = 'file';
  fileInput.accept = '.glb,.gltf,.fbx,.obj,.zip';
  fileInput.hidden = true;
  bar.append(hint, upload, name, exit, fileInput);
}

function buildAccordion(): void {
  const acc = document.querySelector<HTMLElement>('#right-accordion');
  if (!acc) return;
  acc.textContent = '';

  const explodeSec = section({ id: 'acc-explode', title: 'Взрыв-схема', open: true });
  const explodeBlock = document.createElement('div');
  explodeBlock.id = 'explode-block';
  const explodeSlider = sliderRow({
    label: 'Взрыв-схема',
    value: '0%',
    min: 0,
    max: 100,
    testid: 'explode-range',
    valueTestid: 'explode-value',
    valueId: 'explode-value',
    inputValue: 0,
  });
  explodeBlock.append(explodeSlider.label, explodeSlider.input);
  const explodeHint = document.createElement('p');
  explodeHint.className = 'hint';
  explodeHint.id = 'explode-hint';
  explodeHint.dataset.testid = 'explode-hint';
  explodeBlock.appendChild(explodeHint);
  const settings = document.createElement('div');
  settings.className = 'explode-settings';
  const modeLabel = document.createElement('label');
  modeLabel.className = 'hint';
  modeLabel.htmlFor = 'explode-mode';
  modeLabel.textContent = 'Направление разделения (общее)';
  const modeSelect = document.createElement('select');
  modeSelect.id = 'explode-mode';
  modeSelect.dataset.testid = 'explode-mode';
  for (const [value, text] of [
    ['radial', 'От центра модели'],
    ['proportional', 'По расстоянию от центра'],
    ['vertical', 'Вертикально (вверх/вниз)'],
  ]) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = text;
    modeSelect.appendChild(opt);
  }
  settings.append(modeLabel, modeSelect);
  const strength = sliderRow({
    label: 'Сила (общая)',
    value: '100%',
    min: 25,
    max: 200,
    testid: 'explode-strength',
    valueTestid: 'explode-strength-value',
    inputValue: 100,
  });
  const yaw = sliderRow({
    label: 'Угол отклонения',
    value: '0°',
    min: -90,
    max: 90,
    testid: 'explode-yaw',
    valueTestid: 'explode-yaw-value',
    inputValue: 0,
  });
  const spin = sliderRow({
    label: 'Поворот деталей',
    value: '0°',
    min: 0,
    max: 120,
    testid: 'explode-spin',
    valueTestid: 'explode-spin-value',
    inputValue: 0,
  });
  const duration = sliderRow({
    label: 'Скорость анимации',
    value: '600 мс',
    min: 100,
    max: 2000,
    step: 50,
    testid: 'explode-duration',
    valueTestid: 'explode-duration-value',
    inputValue: 600,
  });
  settings.append(strength.label, strength.input, yaw.label, yaw.input, spin.label, spin.input, duration.label, duration.input);
  explodeBlock.appendChild(settings);
  const partsHint = document.createElement('p');
  partsHint.className = 'hint';
  partsHint.textContent = 'Сила показа деталей:';
  const explodeParts = document.createElement('div');
  explodeParts.id = 'explode-parts';
  explodeParts.dataset.testid = 'explode-parts';
  const explodeExport = button({
    id: 'explode-export',
    testid: 'explode-export',
    label: 'Экспорт взрыва (.glb)',
  });
  explodeBlock.append(partsHint, explodeParts, explodeExport);
  explodeSec.details.appendChild(explodeBlock);

  const partsSec = section({ id: 'acc-parts', title: 'Редактор деталей' });
  const mappingOpen = button({
    id: 'mapping-open',
    testid: 'mapping-open',
    label: 'Сопоставить меши вручную',
  });
  const mappingBlock = document.createElement('div');
  mappingBlock.id = 'mapping-block';
  mappingBlock.hidden = true;
  const mappingHint = document.createElement('p');
  mappingHint.className = 'hint';
  mappingHint.textContent = 'Детали не распознаны — сопоставьте меши вручную (сохраняется):';
  const mappingList = document.createElement('div');
  mappingList.id = 'mapping-list';
  const mappingApply = button({ id: 'mapping-apply', testid: 'mapping-apply', label: 'Применить' });
  mappingBlock.append(mappingHint, mappingList, mappingApply);
  partsSec.details.append(mappingOpen, mappingBlock);

  const clipSec = section({ id: 'acc-clip', title: 'Сечение', open: true });
  const clipBlock = document.createElement('div');
  clipBlock.id = 'clip-block';
  const clipSlider = sliderRow({
    label: 'Общее сечение сверху',
    value: '0%',
    min: 0,
    max: 100,
    testid: 'clip-range',
    valueTestid: 'clip-value',
    valueId: 'clip-value',
    inputValue: 0,
  });
  clipBlock.append(clipSlider.label, clipSlider.input);
  const lockRow = document.createElement('label');
  lockRow.className = 'hint clip-lock-row';
  lockRow.htmlFor = 'clip-lock';
  const clipLock = document.createElement('input');
  clipLock.id = 'clip-lock';
  clipLock.dataset.testid = 'clip-lock';
  clipLock.type = 'checkbox';
  lockRow.append(clipLock, icon('lock'), document.createTextNode(' замок: общий срез заблокирован'));
  const clipHint = document.createElement('p');
  clipHint.className = 'hint';
  clipHint.textContent = 'Срез по показанной детали:';
  const clipParts = document.createElement('div');
  clipParts.id = 'clip-parts';
  clipParts.dataset.testid = 'clip-parts';
  clipBlock.append(lockRow, clipHint, clipParts);
  clipSec.details.appendChild(clipBlock);

  acc.append(explodeSec.details, partsSec.details, clipSec.details);
}

function buildFooter(): void {
  const footer = document.querySelector<HTMLElement>('#app-footer');
  if (!footer) return;
  footer.textContent = '';
  const logo = document.createElement('span');
  logo.className = 'footer-logo';
  logo.textContent = 'drm3Dscooter';
  const version = document.createElement('span');
  version.id = 'app-version';
  version.className = 'version';
  version.dataset.testid = 'app-version';
  const catalogBtn = button({
    id: 'btn-catalog',
    testid: 'btn-catalog',
    icon: 'catalog',
    label: 'Каталог самокатов',
    title: 'Каталог самокатов — сохранённые в этом браузере модели',
  });
  const uploadBtn = button({
    id: 'upload-model',
    testid: 'upload-model',
    icon: 'upload',
    className: 'icon-btn',
    title: 'Загрузить свою модель (.glb / .fbx / .obj / .zip)',
  });
  const fileInput = document.createElement('input');
  fileInput.id = 'model-file-input';
  fileInput.type = 'file';
  fileInput.accept = '.glb,.gltf,.fbx,.obj,.zip';
  fileInput.hidden = true;
  footer.append(logo, version, catalogBtn, uploadBtn, fileInput);
}

buildToolbar();
buildCompareBar();
buildAccordion();
buildFooter();

const container = document.querySelector<HTMLElement>('#viewer-container');
const detailsEl = document.querySelector<HTMLElement>('#part-details-body');
const uploadButtonEl = document.querySelector<HTMLButtonElement>('#upload-model');
const fileInputEl = document.querySelector<HTMLInputElement>('#model-file-input');
const uploadStatusEl = document.querySelector<HTMLElement>('#upload-status');
const mappingBlockEl = document.querySelector<HTMLElement>('#mapping-block');
const mappingListEl = document.querySelector<HTMLElement>('#mapping-list');
const mappingApplyEl = document.querySelector<HTMLButtonElement>('#mapping-apply');
const explodeRangeEl = document.querySelector<HTMLInputElement>('#explode-range');
const explodeValueEl = document.querySelector<HTMLElement>('#explode-value');
const explodeHintEl = document.querySelector<HTMLElement>('#explode-hint');
const explodeModeEl = document.querySelector<HTMLSelectElement>('#explode-mode');
const explodeStrengthEl = document.querySelector<HTMLInputElement>('#explode-strength');
const explodeStrengthValueEl = document.querySelector<HTMLElement>('#explode-strength-value');
const explodeExportEl = document.querySelector<HTMLButtonElement>('#explode-export');
const explodeYawEl = document.querySelector<HTMLInputElement>('#explode-yaw');
const explodeYawValueEl = document.querySelector<HTMLElement>('#explode-yaw-value');
const explodeSpinEl = document.querySelector<HTMLInputElement>('#explode-spin');
const explodeSpinValueEl = document.querySelector<HTMLElement>('#explode-spin-value');
const explodeDurationEl = document.querySelector<HTMLInputElement>('#explode-duration');
const explodeDurationValueEl = document.querySelector<HTMLElement>('#explode-duration-value');
const btnLightingEl = document.querySelector<HTMLButtonElement>('#btn-lighting');
const lightingModalEl = document.querySelector<HTMLDialogElement>('#lighting-modal');
const lightingCloseEl = document.querySelector<HTMLButtonElement>('#lighting-close');
const partGroupsEl = document.querySelector<HTMLElement>('#part-groups');
const clipRangeEl = document.querySelector<HTMLInputElement>('#clip-range');
const clipValueEl = document.querySelector<HTMLElement>('#clip-value');
const appVersionEl = document.querySelector<HTMLElement>('#app-version');
const lightingEls = {
  key: document.querySelector<HTMLInputElement>('#light-key'),
  fill: document.querySelector<HTMLInputElement>('#light-fill'),
  hemi: document.querySelector<HTMLInputElement>('#light-hemi'),
  ambient: document.querySelector<HTMLInputElement>('#light-ambient'),
  exposure: document.querySelector<HTMLInputElement>('#light-exposure'),
};
const lightingResetEl = document.querySelector<HTMLButtonElement>('#lighting-reset');
const catalogSaveEl = document.querySelector<HTMLButtonElement>('#catalog-save');
const catalogListEl = document.querySelector<HTMLUListElement>('#catalog-list');
const catalogClearEl = document.querySelector<HTMLButtonElement>('#catalog-clear');
const catalogTotalEl = document.querySelector<HTMLElement>('#catalog-total');
const btnSnapshotEl = document.querySelector<HTMLButtonElement>('#btn-snapshot');
const btnResetCameraEl = document.querySelector<HTMLButtonElement>('#btn-reset-camera');
const btnRotateEl = document.querySelector<HTMLButtonElement>('#btn-rotate');
const btnLabelsEl = document.querySelector<HTMLButtonElement>('#btn-labels');
const btnMeasureEl = document.querySelector<HTMLButtonElement>('#btn-measure');
const btnCompareEl = document.querySelector<HTMLButtonElement>('#btn-compare');
const compareBarEl = document.querySelector<HTMLElement>('#compare-bar');
const compareUploadEl = document.querySelector<HTMLButtonElement>('#compare-upload');
const compareNameEl = document.querySelector<HTMLElement>('#compare-name');
const compareExitEl = document.querySelector<HTMLButtonElement>('#compare-exit');
const compareFileInputEl = document.querySelector<HTMLInputElement>('#compare-file-input');
const btnArEl = document.querySelector<HTMLButtonElement>('#btn-ar');
const btnCatalogEl = document.querySelector<HTMLButtonElement>('#btn-catalog');
const catalogModalEl = document.querySelector<HTMLDialogElement>('#catalog-modal');
const catalogCloseEl = document.querySelector<HTMLButtonElement>('#catalog-close');
const accPartsEl = document.querySelector<HTMLDetailsElement>('#acc-parts');
const mappingOpenEl = document.querySelector<HTMLButtonElement>('#mapping-open');
const explodePartsEl = document.querySelector<HTMLElement>('#explode-parts');
const clipPartsEl = document.querySelector<HTMLElement>('#clip-parts');
const clipLockEl = document.querySelector<HTMLInputElement>('#clip-lock');

if (
  !container ||
  !detailsEl ||
  !document.querySelector('#part-details') ||
  !uploadButtonEl ||
  !fileInputEl ||
  !uploadStatusEl ||
  !mappingBlockEl ||
  !mappingListEl ||
  !mappingApplyEl ||
  !explodeRangeEl ||
  !explodeValueEl ||
  !explodeHintEl ||
  !explodeModeEl ||
  !explodeStrengthEl ||
  !explodeStrengthValueEl ||
  !explodeExportEl ||
  !explodeYawEl ||
  !explodeYawValueEl ||
  !explodeSpinEl ||
  !explodeSpinValueEl ||
  !explodeDurationEl ||
  !explodeDurationValueEl ||
  !btnLightingEl ||
  !lightingModalEl ||
  !lightingCloseEl ||
  !partGroupsEl ||
  !clipRangeEl ||
  !clipValueEl ||
  !appVersionEl ||
  !lightingResetEl ||
  Object.values(lightingEls).some((el) => !el) ||
  !catalogSaveEl ||
  !catalogListEl ||
  !catalogClearEl ||
  !catalogTotalEl ||
  !btnSnapshotEl ||
  !btnResetCameraEl ||
  !btnRotateEl ||
  !btnLabelsEl ||
  !btnMeasureEl ||
  !btnCompareEl ||
  !compareBarEl ||
  !compareUploadEl ||
  !compareNameEl ||
  !compareExitEl ||
  !compareFileInputEl ||
  !btnArEl ||
  !btnCatalogEl ||
  !catalogModalEl ||
  !catalogCloseEl ||
  !accPartsEl ||
  !mappingOpenEl ||
  !explodePartsEl ||
  !clipPartsEl ||
  !clipLockEl
) {
  throw new Error(
    'Нарушена структура DOM: требуются #viewer-container, #part-details, ' +
      '#upload-model, #model-file-input, #upload-status, #mapping-block, #mapping-list, #mapping-apply, #explode-range, #explode-mode, #explode-strength, #app-version, ' +
      '#lighting-block (#light-key, #light-fill, #light-hemi, #light-ambient, #light-exposure, #lighting-reset), ' +
      '#catalog-block (#catalog-save, #catalog-list, #catalog-clear, #catalog-total), ' +
      '#viewer-toolbar (#btn-snapshot, #btn-reset-camera, #btn-rotate, #btn-labels, #btn-compare, #btn-ar)',
  );
}

// Ненулевые алиасы: тип, суженный проверкой выше, фиксируется в объявлении
// и корректно работает внутри замыканий и function-деклараций.
const detailsView = detailsEl;
const uploadButton = uploadButtonEl;
const fileInput = fileInputEl;
const uploadStatus = uploadStatusEl;
const mappingBlock = mappingBlockEl;
const mappingList = mappingListEl;
const mappingApply = mappingApplyEl;
const explodeRange = explodeRangeEl;
const explodeValue = explodeValueEl;
const explodeHint = explodeHintEl;
const explodeMode = explodeModeEl;
const explodeStrength = explodeStrengthEl;
const explodeStrengthValue = explodeStrengthValueEl;
const explodeExport = explodeExportEl;
const explodeYaw = explodeYawEl;
const explodeYawValue = explodeYawValueEl;
const explodeSpin = explodeSpinEl;
const explodeSpinValue = explodeSpinValueEl;
const explodeDuration = explodeDurationEl;
const explodeDurationValue = explodeDurationValueEl;
const btnLighting = btnLightingEl;
const lightingModal = lightingModalEl;
const lightingClose = lightingCloseEl;
const partGroups = partGroupsEl;
const clipRange = clipRangeEl;
const clipValue = clipValueEl;
const lightInputs = lightingEls as Record<keyof LightingSettings, HTMLInputElement>;
const lightingReset = lightingResetEl;
const catalogSave = catalogSaveEl;
const catalogList = catalogListEl;
const catalogClear = catalogClearEl;
const catalogTotal = catalogTotalEl;
const btnSnapshot = btnSnapshotEl;
const btnResetCamera = btnResetCameraEl;
const btnRotate = btnRotateEl;
const btnLabels = btnLabelsEl;
const btnMeasure = btnMeasureEl;
const btnCompare = btnCompareEl;
const compareBar = compareBarEl;
const compareUpload = compareUploadEl;
const compareName = compareNameEl;
const compareExit = compareExitEl;
const compareFileInput = compareFileInputEl;
const btnAr = btnArEl;
const btnCatalog = btnCatalogEl;
const catalogModal = catalogModalEl;
const catalogClose = catalogCloseEl;
const accParts = accPartsEl;
const mappingOpen = mappingOpenEl;
const explodeParts = explodePartsEl;
const clipParts = clipPartsEl;
const clipLock = clipLockEl;

// Версия сборки в шапке (из package.json через vite define) — помогает отличать деплои при баг-репортах
appVersionEl.textContent = `v${__APP_VERSION__}`;

// Глобальные ловушки: любой необработанный error/unhandledrejection показываем в статусе загрузки,
// чтобы "пустой экран без ошибки" больше не возникал
window.addEventListener('error', (event) => {
  setUploadStatus(`Ошибка (v${__APP_VERSION__}): ${event.message}`, 'error');
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason as Error | undefined;
  setUploadStatus(`Ошибка (v${__APP_VERSION__}): ${reason?.message ?? String(reason)}`, 'error');
});

const ANCHORS_STORAGE_KEY = 'drm3dscooter.anchors';
const MAPPING_STORAGE_KEY = 'drm3dscooter.mapping';
const EXPLODE_PARTS_STORAGE_KEY = 'drm3dscooter.explodeParts';
const CLIP_PARTS_STORAGE_KEY = 'drm3dscooter.clipParts';

/** localStorage-хранилище вида { [имя файла модели]: value } — для маппинга/взрыва/сечения по деталям. */
function loadModelMap<T>(key: string): Record<string, T> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, T>;
  } catch {
    return {};
  }
}

function saveModelMap<T>(key: string, value: T): void {
  try {
    const all = loadModelMap<T>(key);
    all[modelKey()] = value;
    localStorage.setItem(key, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

function loadAllAnchors(): Record<string, Record<string, [number, number, number]>> {
  try {
    return JSON.parse(localStorage.getItem(ANCHORS_STORAGE_KEY) ?? '{}') as Record<
      string,
      Record<string, [number, number, number]>
    >;
  } catch {
    return {};
  }
}

function saveAnchorsForCurrentModel(anchors: Record<string, [number, number, number]>): void {
  try {
    const all = loadAllAnchors();
    all[modelKey()] = anchors;
    localStorage.setItem(ANCHORS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

/** Применяет сохранённые ручные привязки меток для текущей модели. */
function applySavedAnchors(): void {
  viewer.setAnchorOverrides(loadAllAnchors()[modelKey()] ?? {});
}

/** Применяет сохранённые для текущей модели ручные настройки: маппинг, взрыв и сечение по деталям, привязки названий. */
function applySavedModelSettings(): void {
  const key = modelKey();
  const savedMapping = loadModelMap<Record<number, string>>(MAPPING_STORAGE_KEY)[key];
  if (savedMapping && Object.keys(savedMapping).length > 0) {
    viewer.applyPartMapping(demoCatalog, savedMapping);
  }
  viewer.setPartExplodeOverrides(
    loadModelMap<Record<string, { strength?: number }>>(EXPLODE_PARTS_STORAGE_KEY)[key] ?? {},
  );
  viewer.setPartClipOverrides(loadModelMap<Record<string, number>>(CLIP_PARTS_STORAGE_KEY)[key] ?? {});
  applySavedAnchors();
  renderPartSettingsLists();
}

/** Пер-строчки настроек «на каждую деталь»: взрыв (сила) и сечение — в правой панели-аккордеоне. */
function renderPartSettingsLists(): void {
  const partIds = viewer.getRegisteredPartIds();
  const names: Record<string, string> = {};
  for (const part of Object.values(demoCatalog) as PartInfo[]) names[part.id] = part.name;
  const explodeCur = viewer.getPartExplodeOverrides();
  const clipCur = viewer.getPartClipOverrides();
  explodeParts.textContent = '';
  clipParts.textContent = '';
  if (partIds.length === 0) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'Детали не распознаны — назначьте их в «Редакторе деталей»';
    explodeParts.appendChild(hint);
    clipParts.appendChild(hint.cloneNode(true));
    return;
  }
  for (const partId of partIds) {
    const rowE = document.createElement('label');
    rowE.className = 'part-setting-row';
    const nameE = document.createElement('span');
    nameE.textContent = names[partId] ?? partId;
    const valE = document.createElement('span');
    valE.dataset.testid = `explode-part-val-${partId}`;
    const rangeE = document.createElement('input');
    rangeE.type = 'range';
    rangeE.min = '0';
    rangeE.max = '200';
    rangeE.dataset.testid = `explode-part-${partId}`;
    const strength = explodeCur[partId]?.strength ?? 1;
    rangeE.value = String(Math.round(strength * 100));
    valE.textContent = `${rangeE.value}%`;
    rangeE.addEventListener('input', () => {
      valE.textContent = `${rangeE.value}%`;
      viewer.setPartExplodeOverride(partId, { strength: Number(rangeE.value) / 100 });
      saveModelMap(EXPLODE_PARTS_STORAGE_KEY, viewer.getPartExplodeOverrides());
    });
    rowE.append(nameE, rangeE, valE);
    explodeParts.appendChild(rowE);

    const rowC = document.createElement('label');
    rowC.className = 'part-setting-row';
    const nameC = document.createElement('span');
    nameC.textContent = names[partId] ?? partId;
    const valC = document.createElement('span');
    valC.dataset.testid = `clip-part-val-${partId}`;
    const rangeC = document.createElement('input');
    rangeC.type = 'range';
    rangeC.min = '0';
    rangeC.max = '100';
    rangeC.dataset.testid = `clip-part-${partId}`;
    const clipT = clipCur[partId] ?? 0;
    rangeC.value = String(Math.round(clipT * 100));
    valC.textContent = `${rangeC.value}%`;
    rangeC.addEventListener('input', () => {
      valC.textContent = `${rangeC.value}%`;
      viewer.setPartClipOverride(partId, Number(rangeC.value) / 100);
      saveModelMap(CLIP_PARTS_STORAGE_KEY, viewer.getPartClipOverrides());
    });
    rowC.append(nameC, rangeC, valC);
    clipParts.appendChild(rowC);
  }
}

const viewer = new Viewer(container, {
  onAnchorsChange: (anchors) => saveAnchorsForCurrentModel(anchors),
  onArStateChange: (active) => btnAr.classList.toggle('active', active),
  onPartSelect: (partId) => {
    for (const btn of Array.from(partGroups.querySelectorAll<HTMLElement>('.part-btn'))) {
      btn.classList.toggle('active', btn.dataset.partId === partId);
    }
    renderDetails(partId);
    // share-хеш: #part=<id> в URL
    const url = partId
      ? `${window.location.pathname}${window.location.search}${partHash(partId)}`
      : `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', url);
  },
});

// доступ к viewer из консоли/e2e
(window as unknown as { __viewer: Viewer }).__viewer = viewer;

/** Режимы кнопки «Название»: hidden — не показывать, visible — показать, edit — редактировать привязку. */
type LabelsMode = 'hidden' | 'visible' | 'edit';
const LABELS_NEXT: Record<LabelsMode, LabelsMode> = { visible: 'edit', edit: 'hidden', hidden: 'visible' };
let labelsMode: LabelsMode = 'visible';

function applyLabelsMode(mode: LabelsMode): void {
  labelsMode = mode;
  viewer.setLabelsVisible(mode !== 'hidden');
  viewer.setHotspotEditMode(mode === 'edit');
  btnLabels.classList.toggle('active', mode !== 'hidden');
  btnLabels.classList.toggle('edit', mode === 'edit');
}


const LIGHTING_STORAGE_KEY = 'drm3dscooter.lighting';
const EXPLODE_STORAGE_KEY = 'drm3dscooter.explode';
const NOTES_STORAGE_KEY = 'drm3dscooter.notes';

interface PartNote {
  text: string;
  url: string;
}

/** Ключ заметок привязан к имени файла модели (у дефолтной — 'scooter.glb'). */
function modelKey(): string {
  return currentUploadedFile?.name ?? 'scooter.glb';
}

function loadNotes(): Record<string, PartNote> {
  try {
    return JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) ?? '{}') as Record<string, PartNote>;
  } catch {
    return {};
  }
}

function saveNote(partId: string, note: PartNote): void {
  const all = loadNotes();
  const key = `${modelKey()}::${partId}`;
  if (note.text || note.url) all[key] = note;
  else delete all[key];
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

function loadExplodeSettings(): ExplodeSettings {
  try {
    const raw = localStorage.getItem(EXPLODE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EXPLODE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ExplodeSettings>;
    const mode: ExplodeMode =
      parsed.mode === 'radial' || parsed.mode === 'proportional' || parsed.mode === 'vertical'
        ? parsed.mode
        : DEFAULT_EXPLODE_SETTINGS.mode;
    const strength = Number.isFinite(parsed.strength)
      ? Math.min(Math.max(Number(parsed.strength), 0.25), 2)
      : DEFAULT_EXPLODE_SETTINGS.strength;
    const yawDeg = Number.isFinite(parsed.yawDeg)
      ? Math.min(Math.max(Number(parsed.yawDeg), -180), 180)
      : (DEFAULT_EXPLODE_SETTINGS.yawDeg ?? 0);
    const spinDeg = Number.isFinite(parsed.spinDeg)
      ? Math.min(Math.max(Number(parsed.spinDeg), 0), 360)
      : (DEFAULT_EXPLODE_SETTINGS.spinDeg ?? 0);
    const durationMs = Number.isFinite(parsed.durationMs)
      ? Math.min(Math.max(Number(parsed.durationMs), 50), 5000)
      : (DEFAULT_EXPLODE_SETTINGS.durationMs ?? 600);
    return { mode, strength, yawDeg, spinDeg, durationMs };
  } catch {
    return { ...DEFAULT_EXPLODE_SETTINGS };
  }
}

function saveExplodeSettings(settings: ExplodeSettings): void {
  try {
    localStorage.setItem(EXPLODE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

setupUpload();
setupExplode();
setupLighting();
setupCatalog();
setupViewerToolbar();
setupClipping();
setupHotkeys();
setupCompare();
setupAr();
setupMappingOpen();
void loadModel();

function setupExplode(): void {
  explodeRange.addEventListener('input', () => {
    explodeValue.textContent = `${explodeRange.value}%`;
    viewer.setExploded(Number(explodeRange.value) / 100);
  });

  // панель ручных настроек взрыв-схемы: режим направления + сила, с сохранением в localStorage
  const saved = loadExplodeSettings();
  explodeMode.value = saved.mode;
  explodeStrength.value = String(Math.round(saved.strength * 100));
  explodeStrengthValue.textContent = `${explodeStrength.value}%`;
  explodeYaw.value = String(saved.yawDeg ?? 0);
  explodeYawValue.textContent = `${explodeYaw.value}°`;
  explodeSpin.value = String(saved.spinDeg ?? 0);
  explodeSpinValue.textContent = `${explodeSpin.value}°`;
  explodeDuration.value = String(saved.durationMs ?? 600);
  explodeDurationValue.textContent = `${explodeDuration.value} мс`;
  viewer.setExplodeSettings(saved);

  const applyExplodeSettings = (): void => {
    const settings: ExplodeSettings = {
      mode: explodeMode.value as ExplodeMode,
      strength: Number(explodeStrength.value) / 100,
      yawDeg: Number(explodeYaw.value),
      spinDeg: Number(explodeSpin.value),
      durationMs: Number(explodeDuration.value),
    };
    explodeStrengthValue.textContent = `${explodeStrength.value}%`;
    explodeYawValue.textContent = `${explodeYaw.value}°`;
    explodeSpinValue.textContent = `${explodeSpin.value}°`;
    explodeDurationValue.textContent = `${explodeDuration.value} мс`;
    viewer.setExplodeSettings(settings);
    saveExplodeSettings(settings);
  };
  explodeMode.addEventListener('change', applyExplodeSettings);
  explodeStrength.addEventListener('input', applyExplodeSettings);
  explodeYaw.addEventListener('input', applyExplodeSettings);
  explodeSpin.addEventListener('input', applyExplodeSettings);
  explodeDuration.addEventListener('input', applyExplodeSettings);

  // экспорт текущего состояния взрыв-схемы в .glb (позиции мешей уже сдвинуты)
  explodeExport.addEventListener('click', () => {
    void viewer.exportGLB({ keepExploded: true }).then((blob) => {
      const base = (currentUploadedFile?.name ?? 'scooter.glb').replace(/\.[^.]+$/, '');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${base}-exploded.glb`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
  });
}

/** Горячие клавиши: E — взрыв, C — сечение, L — режим названий (скрыть/показать/редактировать), R — камера, S — снимок, V — сравнение моделей. */
function setupHotkeys(): void {
  window.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && viewer.isMeasureMode()) {
      viewer.setMeasureMode(false);
      btnMeasure.classList.remove('active');
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'm') {
      btnMeasure.click();
    } else if (key === 'e') {
      explodeRange.value = Number(explodeRange.value) === 0 ? '100' : '0';
      explodeRange.dispatchEvent(new Event('input'));
    } else if (key === 'c') {
      clipRange.value = Number(clipRange.value) === 0 ? '50' : '0';
      clipRange.dispatchEvent(new Event('input'));
    } else if (key === 'l') {
      btnLabels.click();
    } else if (key === 'r') {
      viewer.resetCamera();
    } else if (key === 's') {
      btnSnapshot.click();
    } else if (key === 'v') {
      btnCompare.click();
    }
  });
}

/** Подсказка под слайдером: сколько деталей распознано (иначе разъедутся отдельные меши). */
function updateExplodeHint(): void {
  const n = viewer.getRegisteredPartIds().length;
  explodeHint.textContent =
    n > 0
      ? `Распознано деталей: ${n} — разъезжаются как единые блоки`
      : 'Детали не распознаны — разъезжаются отдельные меши модели';
}

function resetExplode(): void {
  explodeRange.value = '0';
  explodeValue.textContent = '0%';
  viewer.setExploded(0);
}

function resetClipping(): void {
  clipRange.value = '0';
  clipValue.textContent = '0%';
  viewer.setClipping(0);
}

function loadLighting(): LightingSettings {
  try {
    const raw = localStorage.getItem(LIGHTING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LIGHTING };
    return { ...DEFAULT_LIGHTING, ...(JSON.parse(raw) as Partial<LightingSettings>) };
  } catch {
    return { ...DEFAULT_LIGHTING };
  }
}

function saveLighting(settings: LightingSettings): void {
  try {
    localStorage.setItem(LIGHTING_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

function setupLighting(): void {
  const initial = loadLighting();
  for (const [name, input] of Object.entries(lightInputs) as [keyof LightingSettings, HTMLInputElement][]) {
    input.value = String(Math.round(initial[name] * 100));
  }
  viewer.setLighting(initial);
  for (const [name, input] of Object.entries(lightInputs) as [keyof LightingSettings, HTMLInputElement][]) {
    input.addEventListener('input', () => {
      const next: LightingSettings = { ...viewer.getLighting(), [name]: Number(input.value) / 100 };
      viewer.setLighting(next);
      saveLighting(next);
    });
  }
  lightingReset.addEventListener('click', () => {
    const defaults = { ...DEFAULT_LIGHTING };
    for (const [name, input] of Object.entries(lightInputs) as [keyof LightingSettings, HTMLInputElement][]) {
      input.value = String(Math.round(defaults[name] * 100));
    }
    viewer.setLighting(defaults);
    saveLighting(defaults);
  });
}

/** Режим сравнения двух моделей: split-view с перетаскиваемым разделителем и загрузкой модели B. */
/** AR-режим (WebXR immersive-ar): модель в реальном масштабе на полу через камеру телефона. */
function setupAr(): void {
  // на телефоне (узкий экран) длинные подсказки в статус не выводим — они занимают 2 строки; достаточно подсветки кнопки
  const isPhoneLayout = (): boolean => window.matchMedia('(max-width: 900px)').matches;
  btnAr.addEventListener('click', () => {
    if (viewer.isArActive()) {
      viewer.stopAR();
      return;
    }
    if (!isPhoneLayout()) setUploadStatus('Проверяю поддержку AR (WebXR)…', 'info');
    void viewer.startAR().then((ok) => {
      if (ok) {
        if (!isPhoneLayout()) {
          setUploadStatus('AR: наведите камеру на пол и коснитесь экрана, чтобы поставить модель', 'info');
        }
      } else {
        setUploadStatus(
          'AR не поддерживается этим устройством/браузером: нужен WebXR immersive-ar (например, Chrome на Android)',
          'warning',
        );
      }
    });
  });
}

function setupCompare(): void {
  btnCompare.addEventListener('click', () => {
    const on = !viewer.isCompareMode();
    if (on) {
      // в режиме сравнения замеры и редактирование меток отключаем
      if (viewer.isMeasureMode()) {
        viewer.setMeasureMode(false);
        btnMeasure.classList.remove('active');
      }
      if (labelsMode === 'edit') applyLabelsMode('visible');
      viewer.setCompareMode(true);
      compareBar.hidden = false;
      btnCompare.classList.add('active');
    } else {
      viewer.setCompareMode(false);
      viewer.clearCompareModel();
      compareBar.hidden = true;
      compareName.textContent = '';
      btnCompare.classList.remove('active');
    }
  });
  compareExit.addEventListener('click', () => {
    if (viewer.isCompareMode()) btnCompare.click();
  });
  compareUpload.addEventListener('click', () => compareFileInput.click());
  compareFileInput.addEventListener('change', () => {
    const file = compareFileInput.files?.[0];
    // Сброс, чтобы повторный выбор того же файла снова вызывал change
    compareFileInput.value = '';
    if (!file || !viewer.isCompareMode()) return;
    setUploadStatus(`Загружаю вторую модель «${file.name}»…`, 'info');
    void viewer
      .loadCompareFile(file)
      .then(() => {
        compareName.textContent = file.name;
        setUploadStatus(
          `Сравнение: A = ${currentUploadedFile?.name ?? 'scooter.glb'} · B = ${file.name} (${viewer.getCompareMeshCount()} мешей)`,
          'ok',
        );
      })
      .catch((error: unknown) => {
        const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
        setUploadStatus(`Не удалось загрузить модель B${detail}`, 'error');
      });
  });
}

function setupViewerToolbar(): void {
  btnSnapshot.addEventListener('click', () => {
    const dataUrl = viewer.captureSnapshot();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `drm3dscooter-${Date.now()}.png`;
    a.click();
  });
  btnResetCamera.addEventListener('click', () => viewer.resetCamera());
  btnRotate.addEventListener('click', () => {
    const on = !viewer.isAutoRotate();
    viewer.setAutoRotate(on);
    btnRotate.classList.toggle('active', on);
  });
  btnLabels.addEventListener('click', () => applyLabelsMode(LABELS_NEXT[labelsMode]));
  applyLabelsMode('visible');
  btnMeasure.addEventListener('click', () => {
    const on = !viewer.isMeasureMode();
    viewer.setMeasureMode(on);
    btnMeasure.classList.toggle('active', on);
  });
  btnLighting.addEventListener('click', () => {
    if (!lightingModal.open) lightingModal.showModal();
  });
  lightingClose.addEventListener('click', () => lightingModal.close());
}

/** Группы быстрых кнопок деталей в правой панели (выше описания детали). */
const PART_GROUPS: { title: string; buttons: { label: string; partId: string }[] }[] = [
  {
    title: 'Рулевая',
    buttons: [
      { label: 'Стойка', partId: 'stem' },
      { label: 'Руль', partId: 'handlebar' },
      { label: 'Демпфер', partId: 'damper' },
      { label: 'Свет', partId: 'front_light' },
    ],
  },
  {
    title: 'Перед',
    buttons: [
      { label: 'Колесо', partId: 'front_wheel' },
      { label: 'Крыло', partId: 'front_fender' },
      { label: 'Аморт.', partId: 'front_suspension' },
    ],
  },
  {
    title: 'Дека',
    buttons: [
      { label: 'Дека', partId: 'deck' },
      { label: 'Батарея', partId: 'battery_pack' },
      { label: 'Контроллер', partId: 'controller' },
    ],
  },
  {
    title: 'Зад',
    buttons: [
      { label: 'Колесо', partId: 'rear_wheel' },
      { label: 'Крыло', partId: 'rear_fender' },
      { label: 'Аморт.', partId: 'rear_suspension' },
    ],
  },
];

function renderPartGroups(): void {
  partGroups.textContent = '';
  const registered = new Set(viewer.getRegisteredPartIds());
  for (const group of PART_GROUPS) {
    const wrap = document.createElement('div');
    wrap.className = 'part-group';
    const title = document.createElement('span');
    title.className = 'part-group-title';
    title.textContent = group.title;
    const row = document.createElement('div');
    row.className = 'part-group-buttons';
    for (const b of group.buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'part-btn';
      btn.dataset.testid = `part-btn-${b.partId}`;
      btn.dataset.partId = b.partId;
      btn.textContent = b.label;
      // деталь не назначена ни одному мешу модели — красная обводка
      if (!registered.has(b.partId)) btn.classList.add('part-unassigned');
      btn.addEventListener('click', () => viewer.selectPart(b.partId, { focus: true }));
      row.appendChild(btn);
    }
    wrap.append(title, row);
    partGroups.appendChild(wrap);
  }
}

/** Кнопка «Сопоставить меши вручную» в аккордеоне «Редактор деталей» — открывает панель маппинга в любой момент. */
function setupMappingOpen(): void {
  mappingOpen.addEventListener('click', () => showMappingPanel());
}

function setupClipping(): void {
  clipRange.addEventListener('input', () => {
    clipValue.textContent = `${clipRange.value}%`;
    viewer.setClipping(Number(clipRange.value) / 100);
  });
  // замок: блокируем общий слайдер среза от случайного изменения
  clipLock.addEventListener('change', () => {
    clipRange.disabled = clipLock.checked;
  });
}

function setupCatalog(): void {
  // каталог — не на экране всегда, а модалкой по кнопке в подвале
  btnCatalog.addEventListener('click', () => {
    void renderCatalog().then(() => {
      if (!catalogModal.open) catalogModal.showModal();
    });
  });
  catalogClose.addEventListener('click', () => catalogModal.close());
  catalogSave.addEventListener('click', () => {
    void saveCurrentToCatalog();
  });
  catalogList.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>('.catalog-row');
    if (!row?.dataset.id) return;
    if (target.closest('.catalog-del')) {
      void deleteModel(row.dataset.id).then(renderCatalog);
    } else if (target.closest('.catalog-open')) {
      void openFromCatalog(row.dataset.id);
    } else if (target.closest('.catalog-download')) {
      void downloadCatalogEntry(row.dataset.id);
    } else if (target.closest('.catalog-edit')) {
      startRename(row.dataset.id, row);
    }
  });
  catalogClear.addEventListener('click', () => {
    void clearCatalog().then(renderCatalog);
  });
  void renderCatalog();
}

async function downloadCatalogEntry(id: string): Promise<void> {
  const record = await getModel(id);
  if (!record) return;
  const url = URL.createObjectURL(record.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.storedName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

let catalogEntriesCache: CatalogEntry[] = [];

function startRename(id: string, row: HTMLElement): void {
  const entry = catalogEntriesCache.find((e) => e.id === id);
  const nameEl = row.querySelector<HTMLElement>('.catalog-name');
  if (!entry || !nameEl) return;
  const input = document.createElement('input');
  input.className = 'catalog-rename';
  input.dataset.testid = 'catalog-rename';
  input.value = entry.name;
  nameEl.replaceWith(input);
  input.focus();
  input.select();
  const commit = () => {
    void (async () => {
      const next = input.value.trim();
      if (next && next !== entry.name) {
        const record = await getModel(id);
        if (record) {
          record.name = next;
          await saveModel(record);
        }
      }
      await renderCatalog();
    })();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
    if (event.key === 'Escape') {
      input.value = entry.name;
      input.blur();
    }
  });
  input.addEventListener('blur', commit);
}

async function saveCurrentToCatalog(): Promise<void> {
  if (!currentUploadedFile) return;
  const file = currentUploadedFile;
  setUploadStatus(`Сохраняю «${file.name}» в каталог…`, 'info');
  try {
    const thumb = viewer.captureThumbnail(160);
    let blob: Blob = file;
    let storedName = file.name;
    let hasGlb = false;
    try {
      const glb = await viewer.exportGLB();
      if (glb.size > 0) {
        blob = glb;
        storedName = glbNameFor(file.name);
        hasGlb = true;
      }
    } catch {
      // конвертация не удалась — сохраняем исходный файл как есть
    }
    await saveModel({
      id: catalogId(),
      name: file.name,
      storedName,
      hasGlb,
      size: blob.size,
      addedAt: Date.now(),
      thumb,
      partsCount: viewer.getRegisteredPartIds().length,
      anchors: viewer.getAnchorOverrides(),
      mapping: viewer.getPartMapping(),
      explodeParts: viewer.getPartExplodeOverrides(),
      clipParts: viewer.getPartClipOverrides(),
      blob,
    });
    await renderCatalog();
    setUploadStatus(`Сохранено в каталог: ${file.name}${hasGlb ? ' (конвертировано в .glb)' : ''}`, 'ok');
  } catch (error) {
    const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
    setUploadStatus(`Не удалось сохранить в каталог${detail}`, 'error');
  }
}

async function openFromCatalog(id: string): Promise<void> {
  const record = await getModel(id);
  if (!record) return;
  await handleModelUpload(new File([record.blob], record.storedName, { type: record.blob.type }));
  // все ручные настройки, сохранённые в каталоге вместе с моделью (переопределяют localStorage)
  if (record.anchors && Object.keys(record.anchors).length > 0) {
    viewer.setAnchorOverrides(record.anchors);
    saveAnchorsForCurrentModel(record.anchors);
  }
  if (record.mapping && Object.keys(record.mapping).length > 0) {
    viewer.applyPartMapping(demoCatalog, record.mapping);
    saveModelMap(MAPPING_STORAGE_KEY, record.mapping);
  }
  if (record.explodeParts && Object.keys(record.explodeParts).length > 0) {
    viewer.setPartExplodeOverrides(record.explodeParts);
    saveModelMap(EXPLODE_PARTS_STORAGE_KEY, record.explodeParts);
  }
  if (record.clipParts && Object.keys(record.clipParts).length > 0) {
    viewer.setPartClipOverrides(record.clipParts);
    saveModelMap(CLIP_PARTS_STORAGE_KEY, record.clipParts);
  }
  attachHotspots();
  renderPartGroups();
  renderPartSettingsLists();
  updateExplodeHint();
}

async function renderCatalog(): Promise<void> {
  let entries: CatalogEntry[] = [];
  try {
    entries = await listModels();
  } catch {
    entries = [];
  }
  catalogEntriesCache = entries;
  const total = entries.reduce((sum, e) => sum + e.size, 0);
  catalogTotal.textContent = entries.length
    ? `${entries.length} ${pluralModels(entries.length)} · ${formatBytes(total)}`
    : '';
  catalogList.textContent = '';
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'catalog-empty';
    li.textContent = 'Пока пусто — загрузите модель и нажмите «Сохранить»';
    catalogList.appendChild(li);
    return;
  }
  for (const entry of entries) {
    const li = document.createElement('li');
    li.className = 'catalog-row';
    li.dataset.id = entry.id;
    if (entry.thumb) {
      const img = document.createElement('img');
      img.className = 'catalog-thumb';
      img.alt = '';
      img.src = entry.thumb;
      li.appendChild(img);
    } else {
      li.appendChild(document.createElement('span')).className = 'catalog-thumb-placeholder';
    }
    const meta = document.createElement('div');
    meta.className = 'catalog-meta';
    const name = document.createElement('span');
    name.className = 'catalog-name';
    name.textContent = entry.name;
    const size = document.createElement('span');
    size.className = 'catalog-size';
    size.textContent = `${formatBytes(entry.size)}${entry.hasGlb ? ' · .glb' : ''}${entry.partsCount ? ` · ${entry.partsCount} дет.` : ''}`;
    meta.append(name, size);
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'catalog-open';
    open.dataset.testid = 'catalog-open';
    open.textContent = 'Открыть';
    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'catalog-download';
    download.dataset.testid = 'catalog-download';
    download.title = 'Скачать файл';
    download.appendChild(icon('download'));
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'catalog-edit';
    edit.dataset.testid = 'catalog-edit';
    edit.title = 'Переименовать';
    edit.appendChild(icon('edit'));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'catalog-del';
    del.dataset.testid = 'catalog-delete';
    del.appendChild(icon('close'));
    const actions = document.createElement('div');
    actions.className = 'catalog-actions';
    actions.append(open, download, edit, del);
    li.append(meta, actions);
    catalogList.appendChild(li);
  }
}

function pluralModels(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'модель';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'модели';
  return 'моделей';
}

function setupUpload(): void {
  uploadButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    // Сброс, чтобы повторный выбор того же файла тоже вызвал change
    fileInput.value = '';
    if (file) void handleModelUpload(file);
  });
}

let currentUploadedFile: File | null = null;

async function handleModelUpload(file: File): Promise<void> {
  hideMappingPanel();
  resetExplode();
  resetClipping();
  catalogSave.disabled = true;
  setUploadStatus(`Загружаю «${file.name}»…`, 'info');
  try {
    // таймаут: если парсинг завис (большой OBJ/FBX), показываем ошибку вместо "пустоты"
    const model = await Promise.race([
      viewer.loadModelFile(file),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('превышено время загрузки (60 с)')), 60_000),
      ),
    ]);
    currentUploadedFile = file;
    viewer.registerParts(demoCatalog, model);
    applySavedModelSettings();
    attachHotspots();
    viewer.requestRender();
    catalogSave.disabled = false;
    const recognized = viewer.getRegisteredPartIds().length;
    updateExplodeHint();
    renderPartGroups();
    applyHashPart();
    if (recognized > 0) {
      setUploadStatus(`Готово: распознано деталей — ${recognized}`, 'ok');
    } else {
      const meshCount = viewer.getMeshList().length;
      const names = viewer.getMeshNames().slice(0, 6).join(', ');
      setUploadStatus(
        `Модель загружена (мешей: ${meshCount}), но детали не распознаны: проверьте имена мешей${names ? ` (найдены: ${names})` : ''} — ниже панель ручного сопоставления`,
        'warning',
      );
      showMappingPanel();
    }
  } catch (error) {
    console.error('Не удалось загрузить модель:', error);
    const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
    setUploadStatus(`Не удалось загрузить файл${detail || ': ожидается .glb, .gltf, .fbx, .obj или .zip'}`, 'error');
  }
}

type StatusKind = 'info' | 'ok' | 'warning' | 'error';

function setUploadStatus(message: string, kind: StatusKind = 'info'): void {
  uploadStatus.textContent = message;
  uploadStatus.dataset.kind = kind;
}

/** Панель ручного сопоставления мешей модели деталям каталога (когда авто-распознавание не сработало). */
function showMappingPanel(): void {
  accParts.open = true;
  mappingList.textContent = '';
  const selects: HTMLSelectElement[] = [];
  for (const mesh of viewer.getMeshList()) {
    const row = document.createElement('label');
    row.className = 'mapping-row';
    const label = document.createElement('span');
    label.textContent = `#${mesh.index} ${mesh.name || '(без имени)'}`;
    const select = document.createElement('select');
    select.dataset.meshIndex = String(mesh.index);
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = '— не деталь —';
    select.appendChild(empty);
    for (const part of Object.values(demoCatalog) as PartInfo[]) {
      const option = document.createElement('option');
      option.value = part.id;
      option.textContent = part.name;
      select.appendChild(option);
    }
    row.append(label, select);
    mappingList.appendChild(row);
    selects.push(select);
  }
  mappingApply.onclick = () => {
    const mapping: Record<number, string> = {};
    for (const select of selects) {
      if (select.value) mapping[Number(select.dataset.meshIndex)] = select.value;
    }
    viewer.applyPartMapping(demoCatalog, mapping);
    saveModelMap(MAPPING_STORAGE_KEY, mapping);
    attachHotspots();
    viewer.requestRender();
    const recognized = viewer.getRegisteredPartIds().length;
    updateExplodeHint();
    renderPartGroups();
    renderPartSettingsLists();
    if (recognized > 0) {
      setUploadStatus(`Готово: распознано деталей — ${recognized}`, 'ok');
      hideMappingPanel();
    } else {
      setUploadStatus('Маппинг не применён: выберите хотя бы одну деталь', 'warning');
    }
  };
  mappingBlock.hidden = false;
}

function hideMappingPanel(): void {
  mappingBlock.hidden = true;
}

async function loadModel(): Promise<void> {
  const modelUrl = 'models/scooter.glb';
  try {
    const probe = await fetch(modelUrl, { method: 'HEAD' });
    if (probe.ok) {
      const model = await viewer.loadGLB(modelUrl);
      viewer.registerParts(demoCatalog, model);
      applySavedModelSettings();
      if (viewer.getRegisteredPartIds().length === 0) showMappingPanel();
    } else {
      showPlaceholder();
    }
  } catch {
    showPlaceholder();
  }
  attachHotspots();
  viewer.requestRender();
  applySavedAnchors();
  resetExplode();
  resetClipping();
  updateExplodeHint();
  renderPartGroups();
  renderPartSettingsLists();
  applyHashPart();
}

function applyHashPart(): void {
  const partId = parsePartHash(window.location.hash);
  if (partId) viewer.selectPart(partId, { focus: true });
}

/** Хотспоты: имя детали над каждой зарегистрированной частью. */
function attachHotspots(): void {
  const labels: Record<string, string> = {};
  for (const part of Object.values(demoCatalog) as PartInfo[]) {
    labels[part.id] = part.name;
  }
  viewer.addHotspotsForParts(labels);
}

function showPlaceholder(): void {
  const placeholder = buildPlaceholderScooter();
  viewer.setModel(placeholder);
  viewer.registerParts(demoCatalog, placeholder);
}

function renderDetails(partId: string | null): void {
  detailsView.textContent = '';
  if (!partId) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'Выберите деталь в списке или кликните по ней на модели';
    detailsView.appendChild(hint);
    return;
  }

  const part = demoCatalog[partId];
  if (!part) return;

  const title = document.createElement('h2');
  title.textContent = part.name;
  detailsView.appendChild(title);

  const description = document.createElement('p');
  description.textContent = part.description;
  detailsView.appendChild(description);

  if (part.specs) {
    const dl = document.createElement('dl');
    for (const [key, value] of Object.entries(part.specs)) {
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      dd.textContent = value;
      dl.append(dt, dd);
    }
    detailsView.appendChild(dl);
  }

  if (part.articul) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = `Артикул: ${part.articul}`;
    detailsView.appendChild(badge);
  }

  // заметка пользователя к детали (текст + ссылка), хранится в localStorage
  const saved = loadNotes()[`${modelKey()}::${partId}`];
  if (saved?.text || saved?.url) {
    const savedEl = document.createElement('p');
    savedEl.className = 'note-saved';
    savedEl.dataset.testid = 'note-saved';
    savedEl.textContent = saved.text ?? '';
    if (saved.url) {
      const link = document.createElement('a');
      link.href = saved.url;
      link.textContent = saved.url;
      link.target = '_blank';
      link.rel = 'noopener';
      savedEl.append(document.createElement('br'), link);
    }
    detailsView.appendChild(savedEl);
  }
  const noteText = document.createElement('textarea');
  noteText.id = 'note-text';
  noteText.dataset.testid = 'note-text';
  noteText.className = 'note-input';
  noteText.rows = 3;
  noteText.placeholder = 'Заметка к детали…';
  noteText.value = saved?.text ?? '';
  const noteUrl = document.createElement('input');
  noteUrl.type = 'url';
  noteUrl.id = 'note-url';
  noteUrl.dataset.testid = 'note-url';
  noteUrl.className = 'note-input';
  noteUrl.placeholder = 'Ссылка (артикул, магазин)…';
  noteUrl.value = saved?.url ?? '';
  const noteSave = document.createElement('button');
  noteSave.type = 'button';
  noteSave.id = 'note-save';
  noteSave.dataset.testid = 'note-save';
  noteSave.textContent = 'Сохранить заметку';
  noteSave.addEventListener('click', () => {
    saveNote(partId, { text: noteText.value.trim(), url: noteUrl.value.trim() });
    renderDetails(partId);
  });
  detailsView.append(noteText, noteUrl, noteSave);
}
