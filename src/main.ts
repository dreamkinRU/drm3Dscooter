import './style.css';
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
import { parts as bladeParts, type Id as BladePartId } from './blade/parts';
import {
  AUTO_ACCEPT_THRESHOLD,
  autoAcceptMapping,
  recordNameStat,
  suggestPart,
  type NameStats,
  type PartSuggestion,
} from './mapping-suggest';
import { buildPlaceholderScooter } from './placeholder-scooter';
import {
  type ExplodeMode,
  type ExplodeSettings,
} from './exploded-view';
import { icon, icons, iconSvg, injectIcons } from './ui/icons';
import { startFooterStatus } from './ui/footer';
import { setupEnvironment as setupEnvironmentRail, setupHintsToggle as setupHintsToggleRail, setupMobileSections as setupMobileSectionsRail, setupRailSections as setupRailSectionsRail } from './ui/rail';
import { showToast } from './ui/toast';
import type { MeshPickInfo } from './viewer/types';
import { initHelp } from './ui/help';
import { initBottomSheet } from './ui/bottom-sheet';

const container = document.querySelector<HTMLElement>('#viewer-container');
const detailsEl = document.querySelector<HTMLElement>('#part-details-body');
const uploadButtonEl = document.querySelector<HTMLButtonElement>('#upload-model');
const fileInputEl = document.querySelector<HTMLInputElement>('#model-file-input');
const uploadStatusEl = document.querySelector<HTMLElement>('#upload-status');
const mappingBlockEl = document.querySelector<HTMLElement>('#mapping-block');
const mappingListEl = document.querySelector<HTMLElement>('#mapping-list');
const mappingApplyEl = document.querySelector<HTMLButtonElement>('#mapping-apply');
const mappingFilterEl = document.querySelector<HTMLInputElement>('#mapping-filter');
const mappingAcceptAutoEl = document.querySelector<HTMLButtonElement>('#mapping-accept-auto');
const mappingUndoEl = document.querySelector<HTMLButtonElement>('#mapping-undo');
const mappingCounterEl = document.querySelector<HTMLElement>('#mapping-counter');
const mappingSelectedEl = document.querySelector<HTMLElement>('#mapping-selected');
const mappingMergeEl = document.querySelector<HTMLButtonElement>('#mapping-merge');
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
const footerStatusEl = document.querySelector<HTMLElement>('#footer-status');
const footerStatsEl = document.querySelector<HTMLElement>('#footer-stats');
const topbarModelEl = document.querySelector<HTMLElement>('#topbar-model');
const btnHardReloadEl = document.querySelector<HTMLButtonElement>('#btn-hard-reload');
const btnViewShadedEl = document.querySelector<HTMLButtonElement>('#btn-view-shaded');
const btnViewWireframeEl = document.querySelector<HTMLButtonElement>('#btn-view-wireframe');
const btnViewXrayEl = document.querySelector<HTMLButtonElement>('#btn-view-xray');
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
const btnEditPartsEl = document.querySelector<HTMLButtonElement>('#btn-edit-parts');
const btnCatalogEl = document.querySelector<HTMLButtonElement>('#btn-catalog');
const catalogModalEl = document.querySelector<HTMLDialogElement>('#catalog-modal');
const catalogCloseEl = document.querySelector<HTMLButtonElement>('#catalog-close');
const accPartsEl = document.querySelector<HTMLDetailsElement>('#acc-parts');
const accExplodeEl = document.querySelector<HTMLDetailsElement>('#acc-explode');
const accClipEl = document.querySelector<HTMLDetailsElement>('#acc-clip');
const btnRailExplodeEl = document.querySelector<HTMLButtonElement>('#btn-rail-explode');
const btnRailClipEl = document.querySelector<HTMLButtonElement>('#btn-rail-clip');
const accEnvEl = document.querySelector<HTMLDetailsElement>('#acc-env');
const btnRailEnvEl = document.querySelector<HTMLButtonElement>('#btn-rail-env');
const arBarEl = document.querySelector<HTMLElement>('#ar-bar');
const arScaleDownEl = document.querySelector<HTMLButtonElement>('#ar-scale-down');
const arScaleUpEl = document.querySelector<HTMLButtonElement>('#ar-scale-up');
const arLockEl = document.querySelector<HTMLButtonElement>('#ar-lock');
const arRingsEl = document.querySelector<HTMLElement>('#ar-rings');
const btnHintsToggleEl = document.querySelector<HTMLButtonElement>('#btn-hints-toggle');
const mappingOpenEl = document.querySelector<HTMLButtonElement>('#mapping-open');
const explodePartsEl = document.querySelector<HTMLElement>('#explode-parts');
const clipPartsEl = document.querySelector<HTMLElement>('#clip-parts');
const clipLockEl = document.querySelector<HTMLInputElement>('#clip-lock');
const partDetailsEl = document.querySelector<HTMLElement>('#part-details');
const btnHelpEl = document.querySelector<HTMLButtonElement>('#btn-help');
const helpModalEl = document.querySelector<HTMLDialogElement>('#help-modal');
const helpCloseEl = document.querySelector<HTMLButtonElement>('#help-close');
const sheetToggleEl = document.querySelector<HTMLButtonElement>('#sheet-toggle');
const sheetHandleEl = document.querySelector<HTMLElement>('#sheet-handle');
const loadingOverlayEl = document.querySelector<HTMLElement>('#loading-overlay');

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
  !mappingFilterEl ||
  !mappingAcceptAutoEl ||
  !mappingUndoEl ||
  !mappingCounterEl ||
  !mappingSelectedEl ||
  !mappingMergeEl ||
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
  !footerStatusEl ||
  !footerStatsEl ||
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
  !btnEditPartsEl ||
  !btnCatalogEl ||
  !catalogModalEl ||
  !catalogCloseEl ||
  !accPartsEl ||
  !accExplodeEl ||
  !accClipEl ||
  !btnRailExplodeEl ||
  !btnRailClipEl ||
  !accEnvEl ||
  !btnRailEnvEl ||
  !arBarEl ||
  !arScaleDownEl ||
  !arScaleUpEl ||
  !arLockEl ||
  !arRingsEl ||
  !btnHintsToggleEl ||
  !mappingOpenEl ||
  !explodePartsEl ||
  !clipPartsEl ||
  !clipLockEl ||
  !partDetailsEl ||
  !btnHelpEl ||
  !helpModalEl ||
  !helpCloseEl ||
  !sheetToggleEl ||
  !sheetHandleEl ||
  !loadingOverlayEl ||
  !topbarModelEl ||
  !btnHardReloadEl ||
  !btnViewShadedEl ||
  !btnViewWireframeEl ||
  !btnViewXrayEl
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
const mappingFilter = mappingFilterEl;
const mappingAcceptAuto = mappingAcceptAutoEl;
const mappingUndo = mappingUndoEl;
const mappingCounter = mappingCounterEl;
const mappingSelected = mappingSelectedEl;
const mappingMerge = mappingMergeEl;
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
const btnEditParts = btnEditPartsEl;
const btnCatalog = btnCatalogEl;
const catalogModal = catalogModalEl;
const catalogClose = catalogCloseEl;
const accParts = accPartsEl;
const accExplode = accExplodeEl;
const accClip = accClipEl;
const btnRailExplode = btnRailExplodeEl;
const btnRailClip = btnRailClipEl;
const accEnv = accEnvEl;
const btnRailEnv = btnRailEnvEl;
const arBar = arBarEl;
const arScaleDown = arScaleDownEl;
const arScaleUp = arScaleUpEl;
const arLock = arLockEl;
const arRings = arRingsEl;
const btnHintsToggle = btnHintsToggleEl;
const mappingOpen = mappingOpenEl;
const explodeParts = explodePartsEl;
const clipParts = clipPartsEl;
const clipLock = clipLockEl;
const partDetails = partDetailsEl;
const topbarModel = topbarModelEl;
const btnHardReload = btnHardReloadEl;
const btnViewShaded = btnViewShadedEl;
const btnViewWireframe = btnViewWireframeEl;
const btnViewXray = btnViewXrayEl;
const btnHelp = btnHelpEl;
const helpModal = helpModalEl;
const helpClose = helpCloseEl;
const sheetToggle = sheetToggleEl;
const sheetHandle = sheetHandleEl;
const loadingOverlay = loadingOverlayEl;

injectIcons();

// Версия сборки в шапке (из package.json через vite define) — помогает отличать деплои при баг-репортах
const footerStatus = footerStatusEl as HTMLElement;
const footerStats = footerStatsEl as HTMLElement;

appVersionEl.textContent = `v${__APP_VERSION__}`;
// версия приложения — единожды в статус-подвале (#app-version), в шапке не дублируем
/** Жёсткий перезапуск: чистим Cache Storage и service worker'ы, затем reload (настройки в localStorage не трогаем). */
btnHardReload.addEventListener('click', () => {
  void (async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch { /* caches может не быть (http) */ }
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
    } catch { /* нет SW */ }
    window.location.reload();
  })();
});

// Глобальные ловушки: любой необработанный error/unhandledrejection показываем в статусе загрузки,
// чтобы "пустой экран без ошибки" больше не возникал
window.addEventListener('error', (event) => {
  setUploadStatus(`Ошибка (v${__APP_VERSION__}): ${event.message}`, 'error');
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason as Error | undefined;
  setUploadStatus(`Ошибка (v${__APP_VERSION__}): ${reason?.message ?? String(reason)}`, 'error');
});

import { loadModelState, saveModelState, type ModelState } from './state';

const MAPPING_STORAGE_KEY = 'drm3dscooter.mapping';
const NAME_STATS_STORAGE_KEY = 'drm3dscooter.nameStats';
const EXPLODE_PARTS_STORAGE_KEY = 'drm3dscooter.explodeParts';
const CLIP_PARTS_STORAGE_KEY = 'drm3dscooter.clipParts';

/** localStorage-хранилище вида { [имя файла модели]: value } — для маппинга/взрыва/сечения по деталям. */
function loadModelMap<T>(key: string): Record<string, T> {
  const state = loadModelState(modelKey());
  const perModel: Record<string, unknown> = {
    [MAPPING_STORAGE_KEY]: state.mapping,
    [EXPLODE_PARTS_STORAGE_KEY]: state.explode.parts,
    [CLIP_PARTS_STORAGE_KEY]: state.clip.parts,
  };
  const value = perModel[key];
  return (value === undefined ? {} : { [modelKey()]: value }) as Record<string, T>;
}

function saveModelMap<T>(key: string, value: T): void {
  if (key === MAPPING_STORAGE_KEY) {
    saveModelState(modelKey(), { mapping: value as Record<number, string> });
  } else if (key === EXPLODE_PARTS_STORAGE_KEY) {
    saveModelState(modelKey(), { explode: { parts: value as Record<string, Partial<ExplodeSettings>> } });
  } else if (key === CLIP_PARTS_STORAGE_KEY) {
    saveModelState(modelKey(), { clip: { parts: value as Record<string, number> } });
  }
}

/** Глобальный словарь обучения «нормализованное имя меша -> partId» (не привязан к файлу модели). */
function loadNameStats(): NameStats {
  try {
    return JSON.parse(localStorage.getItem(NAME_STATS_STORAGE_KEY) ?? '{}') as NameStats;
  } catch {
    return {};
  }
}

function saveNameStats(stats: NameStats): void {
  try {
    localStorage.setItem(NAME_STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

function loadAllAnchors(): Record<string, Record<string, [number, number, number]>> {
  return { [modelKey()]: loadModelState(modelKey()).anchors };
}

function saveAnchorsForCurrentModel(anchors: Record<string, [number, number, number]>): void {
  saveModelState(modelKey(), { anchors });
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
    loadModelMap<Record<string, Partial<ExplodeSettings>>>(EXPLODE_PARTS_STORAGE_KEY)[key] ?? {},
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

    // per-детальные параметры взрыва: режим, угол отлёта, поворот, длительность (issue #36)
    const ov = explodeCur[partId] ?? {};
    const globalEx = viewer.getExplodeSettings();
    const extraE = document.createElement('div');
    extraE.className = 'part-setting-extra';

    const modeE = document.createElement('select');
    modeE.dataset.testid = `explode-part-${partId}-mode`;
    modeE.title = 'Режим разлёта детали';
    for (const [value, label] of [
      ['radial', 'Радиально'],
      ['proportional', 'Пропорционально'],
      ['vertical', 'Вертикально'],
    ] as Array<[ExplodeMode, string]>) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      modeE.appendChild(opt);
    }
    modeE.value = ov.mode ?? globalEx.mode;
    modeE.addEventListener('change', () => {
      viewer.setPartExplodeOverride(partId, { mode: modeE.value as ExplodeMode });
      saveModelMap(EXPLODE_PARTS_STORAGE_KEY, viewer.getPartExplodeOverrides());
    });
    extraE.appendChild(modeE);

    const mkRange = (
      testid: string,
      title: string,
      min: number,
      max: number,
      step: number,
      value: number,
      fmt: (v: string) => string,
      apply: (v: number) => void,
    ): void => {
      const range = document.createElement('input');
      range.type = 'range';
      range.min = String(min);
      range.max = String(max);
      range.step = String(step);
      range.dataset.testid = testid;
      range.title = title;
      range.value = String(value);
      const val = document.createElement('span');
      val.dataset.testid = `${testid}-val`;
      val.textContent = fmt(range.value);
      range.addEventListener('input', () => {
        val.textContent = fmt(range.value);
        apply(Number(range.value));
        saveModelMap(EXPLODE_PARTS_STORAGE_KEY, viewer.getPartExplodeOverrides());
      });
      extraE.append(range, val);
    };
    mkRange(
      `explode-part-${partId}-yaw`,
      'Угол отлёта детали, градусы',
      -90, 90, 1,
      Math.round(ov.yawDeg ?? globalEx.yawDeg ?? 0),
      (v) => `${v}°`,
      (v) => viewer.setPartExplodeOverride(partId, { yawDeg: v }),
    );
    mkRange(
      `explode-part-${partId}-spin`,
      'Поворот детали при разлёте, градусы',
      0, 120, 1,
      Math.round(ov.spinDeg ?? globalEx.spinDeg ?? 0),
      (v) => `${v}°`,
      (v) => viewer.setPartExplodeOverride(partId, { spinDeg: v }),
    );
    mkRange(
      `explode-part-${partId}-duration`,
      'Длительность анимации детали, мс',
      100, 2000, 50,
      Math.round(ov.durationMs ?? globalEx.durationMs ?? 600),
      (v) => `${v} мс`,
      (v) => viewer.setPartExplodeOverride(partId, { durationMs: v }),
    );
    explodeParts.appendChild(extraE);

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
  onArStateChange: (active) => {
    btnAr.classList.toggle('active', active);
    arBar.hidden = !active;
    arRings.hidden = !active || viewer.arIsLocked();
    if (active) requestAnimationFrame(updateArRings);
  },
  onArPlaced: () => setUploadStatus('AR: модель установлена — тап по полу перемещает, −/+ меняют размер', 'ok'),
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



interface PartNote {
  text: string;
  url: string;
}

/** Ключ заметок привязан к имени файла модели (у дефолтной — 'scooter.glb'). */
function modelKey(): string {
  return currentUploadedFile?.name ?? 'scooter.glb';
}

function loadNotes(): Record<string, PartNote> {
  return loadModelState(modelKey()).notes;
}

function saveNote(partId: string, note: PartNote): void {
  const notes = loadNotes();
  if (note.text || note.url) notes[partId] = note;
  else delete notes[partId];
  saveModelState(modelKey(), { notes });
}

function loadExplodeSettings(): ExplodeSettings {
  return loadModelState(modelKey()).explode.global;
}

function saveExplodeSettings(settings: ExplodeSettings): void {
  saveModelState(modelKey(), { explode: { global: settings } });
}

// объявлено ДО setup*-вызовов: modelKey() читает currentUploadedFile синхронно.
let currentUploadedFile: File | null = null;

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
viewer.setMeshPickHandler(handleMeshPick);
initHelp({ modal: helpModal, closeButton: helpClose, openButton: btnHelp });
const bottomSheet = initBottomSheet(partDetails, sheetToggle, sheetHandle);

const railDeps = {
  viewer,
  sections: [
    [accExplode, btnRailExplode],
    [accClip, btnRailClip],
    [accEnv, btnRailEnv],
  ] as [HTMLDetailsElement, HTMLButtonElement][],
  allSections: [accExplode, accParts, accClip, accEnv],
  bottomSheet,
  hintsToggle: btnHintsToggle,
};

setupRailSectionsRail(railDeps);
setupEnvironmentRail({ viewer });
setupHintsToggleRail({ hintsToggle: btnHintsToggle });
setupMobileSectionsRail({ allSections: [accExplode, accParts, accClip, accEnv] });
renderDetails(null);
void loadModel();

/** Тонкая статус-полоска в подвале: модель, детали, выделение, FPS/meshes. */
startFooterStatus({
  viewer,
  statusEl: footerStatus,
  statsEl: footerStats,
  topbarModelEl: topbarModel,
  partDetailsEl: partDetails,
  modelKey,
  catalog: demoCatalog,
});

function setupExplode(): void {
  explodeRange.addEventListener('input', () => {
    explodeValue.textContent = `${explodeRange.value}%`;
    viewer.setExploded(Number(explodeRange.value) / 100);
    // при разборке/сборке взрыв-схемы деталь больше не «остаётся выбранной»
    viewer.selectPart(null);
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
  return loadModelState(modelKey()).lighting;
}

function saveLighting(settings: LightingSettings): void {
  saveModelState(modelKey(), { lighting: settings });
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
  // размер модели в AR кнопками +/-
  arScaleDown.addEventListener('click', () => viewer.arAdjustScale(0.8));
  arScaleUp.addEventListener('click', () => viewer.arAdjustScale(1.25));
  // замок редактирования: блокирует drag/twist/кольца/размер (тап-размещение всегда работает)
  const syncArLockUi = (): void => {
    const locked = viewer.arIsLocked();
    arLock.classList.toggle('active', locked);
    arLock.dataset.icon = locked ? 'lock' : 'unlock';
    arLock.innerHTML = iconSvg(locked ? 'lock' : 'unlock');
    arLock.title = locked
      ? 'Замок включён: перемещение, вращение и размер заблокированы. Нажми, чтобы разблокировать'
      : 'Замок выключен: двигай пальцем, крути кольцами или two-finger twist, меняй размер. Нажми, чтобы заблокировать';
    arLock.setAttribute('aria-pressed', String(locked));
    if (viewer.isArActive()) arRings.hidden = locked;
  };
  arLock.addEventListener('click', () => {
    viewer.arSetLocked(!viewer.arIsLocked());
    syncArLockUi();
  });
  syncArLockUi();
  // два кольца вращения (вертикальная ось Y / горизонтальная ось X): drag по кольцу = поворот на 360°
  for (const ring of Array.from(arRings.querySelectorAll<HTMLElement>('.ar-ring'))) {
    let lastAngle = 0;
    ring.addEventListener('pointerdown', (event) => {
      if (!viewer.isArActive() || viewer.arIsLocked()) return;
      event.stopPropagation();
      ring.setPointerCapture(event.pointerId);
      const r = ring.getBoundingClientRect();
      lastAngle = Math.atan2(event.clientY - (r.top + r.height / 2), event.clientX - (r.left + r.width / 2));
    });
    ring.addEventListener('pointermove', (event) => {
      if (!ring.hasPointerCapture(event.pointerId)) return;
      const r = ring.getBoundingClientRect();
      const angle = Math.atan2(event.clientY - (r.top + r.height / 2), event.clientX - (r.left + r.width / 2));
      let delta = angle - lastAngle;
      if (delta > Math.PI) delta -= 2 * Math.PI;
      if (delta < -Math.PI) delta += 2 * Math.PI;
      lastAngle = angle;
      if (ring.dataset.axis === 'x') viewer.arRotateX(delta);
      else viewer.arRotateY(delta);
    });
  }
  // жесты на канвасе: 1 палец = перемещение модели (drag), 2 пальца = twist (поворот вокруг Y)
  const arPointers = new Map<number, { x: number; y: number }>();
  let lastTwistAngle: number | null = null;
  container?.addEventListener('pointerdown', (event) => {
    if (!viewer.isArActive()) return;
    arPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  window.addEventListener('pointermove', (event) => {
    if (!viewer.isArActive() || !arPointers.has(event.pointerId)) return;
    arPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (arPointers.size === 2) {
      const [p1, p2] = [...arPointers.values()];
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      if (lastTwistAngle !== null && !viewer.arIsLocked()) {
        let delta = angle - lastTwistAngle;
        if (delta > Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;
        viewer.arRotateY(delta);
      }
      lastTwistAngle = angle;
    } else {
      lastTwistAngle = null;
      if (arPointers.size === 1) viewer.arScreenDragTo(event.clientX, event.clientY);
    }
  });
  const endArPointer = (event: PointerEvent): void => {
    arPointers.delete(event.pointerId);
    lastTwistAngle = null;
  };
  window.addEventListener('pointerup', endArPointer);
  window.addEventListener('pointercancel', endArPointer);
}

/** Каждый кадр позиционирует AR-кольца по центру модели на экране. */
function updateArRings(): void {
  if (!viewer.isArActive()) return;
  requestAnimationFrame(updateArRings);
  if (viewer.arIsLocked()) {
    arRings.hidden = true;
    return;
  }
  const c = viewer.arPlacedScreenCenter();
  if (!c) {
    arRings.hidden = true;
    return;
  }
  arRings.hidden = false;
  arRings.style.transform = `translate(${c.x}px, ${c.y}px)`;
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
  // вход/выход из режима редактирования деталей (панель сопоставления/разделения объектов)
  btnEditParts.addEventListener('click', () => {
    if (mappingBlock.hidden) showMappingPanel();
    else hideMappingPanel();
  });
  // сегмент режима отображения модели в топбаре
  const viewButtons: [HTMLButtonElement, 'shaded' | 'wireframe' | 'xray'][] = [
    [btnViewShaded, 'shaded'],
    [btnViewWireframe, 'wireframe'],
    [btnViewXray, 'xray'],
  ];
  for (const [btn, mode] of viewButtons) {
    btn.addEventListener('click', () => {
      viewer.setViewMode(mode);
      for (const [b] of viewButtons) b.classList.toggle('active', b === btn);
    });
  }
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
      { label: 'Рычаг', partId: 'front_arm' },
      { label: 'С кабелем', partId: 'front_drive_arm' },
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
      { label: 'Площадка', partId: 'footrest' },
      { label: 'Фонарь', partId: 'tail_lamp' },
      { label: 'Рычаг', partId: 'swingarm' },
      { label: 'С кабелем', partId: 'rear_drive_arm' },
      { label: 'Диск', partId: 'rotor' },
      { label: 'Гайка', partId: 'axle_nut' },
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
      if (['footrest', 'tail_lamp', 'swingarm', 'rotor', 'axle_nut', 'rear_drive_arm', 'front_arm', 'front_drive_arm'].includes(b.partId) && !registered.has(b.partId)) continue;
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
    saveModelState(modelKey(), { clip: { global: viewer.getClipping() } });
  });
  // замок: блокируем общий слайдер среза от случайного изменения
  clipLock.addEventListener('change', () => {
    clipRange.disabled = clipLock.checked;
    saveModelState(modelKey(), { clip: { locked: clipLock.checked } });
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

function currentModelStateFromViewer(): ModelState {
  const stored = loadModelState(modelKey());
  return {
    anchors: viewer.getAnchorOverrides(),
    mapping: viewer.getPartMapping(),
    explode: { global: viewer.getExplodeSettings(), parts: viewer.getPartExplodeOverrides() },
    clip: { global: viewer.getClipping(), locked: clipLock.checked, parts: viewer.getPartClipOverrides() },
    lighting: viewer.getLighting(),
    notes: stored.notes,
  };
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
      state: currentModelStateFromViewer(),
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
  // встроенное состояние модели — в единый store, чтобы handleModelUpload применил его единым путём
  if (record.state) saveModelState(record.storedName, record.state);
  await handleModelUpload(new File([record.blob], record.storedName, { type: record.blob.type }));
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
    download.setAttribute('aria-label', 'Скачать файл');
    download.appendChild(iconSpan('download'));
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'catalog-edit';
    edit.dataset.testid = 'catalog-edit';
    edit.title = 'Переименовать';
    edit.setAttribute('aria-label', 'Переименовать');
    edit.appendChild(iconSpan('edit'));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'catalog-del';
    del.dataset.testid = 'catalog-delete';
    del.title = 'Удалить';
    del.setAttribute('aria-label', 'Удалить модель');
    del.appendChild(iconSpan('delete'));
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


const MAX_MODEL_FILE_MB = 50;

async function handleModelUpload(file: File): Promise<void> {
  hideMappingPanel();
  resetExplode();
  resetClipping();
  catalogSave.disabled = true;
  setLoading(true);
  setUploadStatus(`Загружаю «${file.name}»…`, 'info');
  // guard: слишком большой файл likely повесит мобильный браузер
  if (file.size > MAX_MODEL_FILE_MB * 1024 * 1024) {
    setLoading(false);
    setUploadStatus(
      `Файл ${file.name} весит ${(file.size / 1024 / 1024).toFixed(0)} МБ — больше лимита ${MAX_MODEL_FILE_MB} МБ. Сконвертируйте модель (например, через scripts/optimize-model.mjs)`,
      'warning',
    );
    return;
  }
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
      // частичное распознавание — открываем редактор для оставшихся мешей
      if (recognized < viewer.getMeshList().length && !isBladeModel()) showMappingPanel();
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
  } finally {
    setLoading(false);
  }
}

type StatusKind = 'info' | 'ok' | 'warning' | 'error';

function setUploadStatus(message: string, kind: StatusKind = 'info'): void {
  uploadStatus.textContent = message;
  uploadStatus.dataset.kind = kind;
  // успех — короткий toast, ошибка — toast + inline-статус (сам inline уже выше)
  if (kind === 'ok' || kind === 'error') showToast(message, kind);
}

function setLoading(on: boolean): void {
  loadingOverlay.hidden = !on;
}

/** Строки редактора деталей по индексу mesh (заполняется в showMappingPanel). */
const rowByMeshIndex = new Map<number, { row: HTMLElement; select: HTMLSelectElement }>();

function setMappingSelected(meshIndex: number | null, meshName = ''): void {
  if (meshIndex == null) {
    mappingSelected.hidden = true;
    mappingSelected.textContent = '';
    return;
  }
  mappingSelected.hidden = false;
  mappingSelected.textContent = `Выбрана в 3D: #${meshIndex} ${meshName || '(без имени)'}`;
}

/** Подсветить mesh в 3D и его строку в редакторе (клик по кнопке «в 3D» у строки). */
function pickMappingRow(meshIndex: number, meshName: string): void {
  viewer.highlightMeshByIndex(meshIndex);
  setMappingSelected(meshIndex, meshName);
  for (const entry of rowByMeshIndex.values()) entry.row.classList.remove('picked');
  const entry = rowByMeshIndex.get(meshIndex);
  if (!entry) return;
  entry.row.classList.add('picked');
  entry.row.scrollIntoView({ block: 'nearest' });
}

/** Клик по детали на самой 3D-модели: всегда подсвечиваем mesh; пока открыт редактор — ещё и его строку в списке. */
function handleMeshPick(info: MeshPickInfo): void {
  if (info.meshIndex < 0) return;
  if (mappingBlock.hidden) {
    viewer.highlightMeshByIndex(info.meshIndex);
    if (!info.partId) {
      showToast(
        `Деталь «${info.meshName || `#${info.meshIndex}`}» не распознана — откройте «Редактор деталей»`,
        'warning',
      );
    }
    return;
  }
  pickMappingRow(info.meshIndex, info.meshName);
  rowByMeshIndex.get(info.meshIndex)?.select.focus();
}

/** Панель ручного сопоставления meshes модели деталям каталога (когда auto-распознавание не сработало). */
/** Контекстное меню (ПКМ по строке редактора деталей / детали): «Показать в 3D», «Разделить объект». */
const ctxMenu = document.createElement('div');
ctxMenu.className = 'ctx-menu';
ctxMenu.hidden = true;
document.body.appendChild(ctxMenu);

function hideCtxMenu(): void {
  ctxMenu.hidden = true;
}

function showCtxMenu(x: number, y: number, items: { label: string; onClick: () => void }[]): void {
  ctxMenu.textContent = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      hideCtxMenu();
      item.onClick();
    });
    ctxMenu.appendChild(btn);
  }
  ctxMenu.hidden = false;
  const rect = ctxMenu.getBoundingClientRect();
  ctxMenu.style.left = `${Math.min(x, window.innerWidth - rect.width - 8)}px`;
  ctxMenu.style.top = `${Math.min(y, window.innerHeight - rect.height - 8)}px`;
}

window.addEventListener('click', hideCtxMenu);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideCtxMenu();
});

function showMappingPanel(): void {
  accParts.open = true;
  partDetails.classList.add('edit-mode');
  mappingList.textContent = '';
  mappingFilter.value = '';
  const header = document.createElement('div');
  header.className = 'mapping-header';
  header.setAttribute('aria-hidden', 'true');
  for (const col of ['', 'Меш', 'Авто', '', '', 'Деталь']) {
    const span = document.createElement('span');
    span.textContent = col;
    header.appendChild(span);
  }
  mappingList.appendChild(header);
  setMappingSelected(null);
  btnEditParts.classList.add('active');
  const meshList = viewer.getMeshList();
  const currentMapping = viewer.getPartMapping();
  const nameStats = loadNameStats();
  const suggestions: (PartSuggestion | null)[] = viewer
    .getMeshSuggestInputs()
    .map((input) => suggestPart(demoCatalog, input, nameStats));
  const selects: HTMLSelectElement[] = [];
  const checkboxes: HTMLInputElement[] = [];
  const rows: { row: HTMLElement; meshName: string }[] = [];
  // Снапшот "до превью": значения до pre-fill suggestion-ами — baseline для undo после accept-auto.
  const baseSnapshot: string[] = [];

  function updateMappingCounter(): void {
    const named = selects.filter((select) => select.value).length;
    mappingCounter.textContent = `${named} из ${selects.length} назначено`;
  }

  /** Live-превью подписей: применяем текущие назначения из select'ов, не сохраняя их. */
  function previewMappingLabels(): void {
    const mapping: Record<number, string> = {};
    for (const select of selects) {
      if (select.value) mapping[Number(select.dataset.meshIndex)] = select.value;
    }
    viewer.applyPartMapping(demoCatalog, mapping);
    attachHotspots();
    renderPartGroups();
    renderPartSettingsLists();
    updateExplodeHint();
  }

  meshList.forEach((mesh, i) => {
    const suggestion = suggestions[i] ?? null;
    const row = document.createElement('label');
    row.className = 'mapping-row';
    const label = document.createElement('span');
    label.className = 'mapping-mesh-name';
    label.textContent = `#${mesh.index} ${mesh.name || '(без имени)'}`;
    const badge = document.createElement('span');
    badge.className = 'mapping-suggest-badge';
    badge.dataset.testid = `mapping-suggest-${i}`;
    if (suggestion) {
      const pct = Math.round(suggestion.confidence * 100);
      badge.classList.add(suggestion.confidence >= AUTO_ACCEPT_THRESHOLD ? 'high' : 'low');
      badge.textContent = `авто ~${pct}%`;
      badge.title = `источник: ${suggestion.source}`;
    } else {
      badge.classList.add('none');
      badge.textContent = '—';
    }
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
    baseSnapshot.push(select.value);
    if (suggestion) select.value = suggestion.partId;
    else if (currentMapping[mesh.index]) select.value = currentMapping[mesh.index];
    // живые подписи: при назначении детали в редакторе hotspot появляется/меняется сразу
    select.addEventListener('change', () => {
      updateMappingCounter();
      previewMappingLabels();
    });
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'mapping-check';
    check.dataset.testid = `mapping-check-${i}`;
    check.dataset.meshIndex = String(mesh.index);
    check.title = 'Выбрать для объединения';
    check.addEventListener('change', updateMergeButton);
    const locate = document.createElement('button');
    locate.type = 'button';
    locate.className = 'mapping-locate';
    locate.dataset.testid = `mapping-locate-${i}`;
    locate.title = 'Показать в 3D';
    locate.setAttribute('aria-label', `Показать mesh #${mesh.index} в 3D`);
    locate.append(icon('target', 'btn-icon'));
    locate.addEventListener('click', () => pickMappingRow(mesh.index, mesh.name));
    const splitBtn = document.createElement('button');
    splitBtn.type = 'button';
    splitBtn.className = 'mapping-split';
    splitBtn.dataset.testid = `mapping-split-${i}`;
    splitBtn.title = 'Разделить объект на связные части';
    splitBtn.setAttribute('aria-label', `Разделить mesh #${mesh.index} на части`);
    splitBtn.append(icon('split', 'btn-icon'));
    splitBtn.addEventListener('click', () => splitMappingMesh(mesh.index, mesh.name));
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showCtxMenu(e.clientX, e.clientY, [
        { label: 'Показать в 3D', onClick: () => pickMappingRow(mesh.index, mesh.name) },
        { label: 'Разделить объект', onClick: () => splitMappingMesh(mesh.index, mesh.name) },
      ]);
    });
    row.append(check, label, badge, locate, splitBtn, select);
    mappingList.appendChild(row);
    selects.push(select);
    checkboxes.push(check);
    rows.push({ row, meshName: (mesh.name || `#${mesh.index}`).toLowerCase() });
  });

  // click-to-identify: клик по мешу в 3D подсвечивает меш и его строку в списке, затем выбираем группу
  rowByMeshIndex.clear();
  selects.forEach((select, i) => {
    rowByMeshIndex.set(Number(select.dataset.meshIndex), { row: rows[i].row, select });
  });

  // объединение выбранных (чекбоксами) meshes в один объект
  function updateMergeButton(): void {
    mappingMerge.disabled = checkboxes.filter((c) => c.checked).length < 2;
  }
  updateMergeButton();
  mappingMerge.onclick = () => {
    const indices = checkboxes
      .filter((c) => c.checked)
      .map((c) => Number(c.dataset.meshIndex))
      .filter((n) => Number.isInteger(n));
    const merged = viewer.mergeMeshesByIndices(demoCatalog, indices);
    if (merged >= 2) {
      saveModelMap(MAPPING_STORAGE_KEY, viewer.getPartMapping());
      attachHotspots();
      renderPartGroups();
      renderPartSettingsLists();
      updateExplodeHint();
      showToast(`Объединено объектов: ${merged} — назначьте одну деталь`, 'ok');
      showMappingPanel();
    } else {
      showToast('Отметьте минимум 2 объекта для объединения', 'warning');
    }
  };

  mappingFilter.oninput = () => {
    const query = mappingFilter.value.trim().toLowerCase();
    for (const { row, meshName } of rows) {
      row.style.display = !query || meshName.includes(query) ? '' : 'none';
    }
  };

  let lastAutoSnapshot: string[] | null = null;
  mappingAcceptAuto.onclick = () => {
    const auto = autoAcceptMapping(
      selects.map((select, i) => ({
        index: Number(select.dataset.meshIndex),
        suggestion: suggestions[i] ?? null,
      })),
    );
    for (const select of selects) {
      const partId = auto[Number(select.dataset.meshIndex)];
      if (partId) select.value = partId;
    }
    lastAutoSnapshot = baseSnapshot.slice();
    mappingUndo.disabled = !lastAutoSnapshot.some((value, i) => value !== selects[i].value);
    updateMappingCounter();
  };
  mappingUndo.onclick = () => {
    const snapshot = lastAutoSnapshot;
    if (!snapshot) return;
    selects.forEach((select, i) => {
      select.value = snapshot[i];
    });
    lastAutoSnapshot = null;
    mappingUndo.disabled = true;
    updateMappingCounter();
  };
  mappingUndo.disabled = true;
  updateMappingCounter();

  mappingApply.onclick = () => {
    const mapping: Record<number, string> = {};
    for (const select of selects) {
      if (select.value) mapping[Number(select.dataset.meshIndex)] = select.value;
    }
    // обучение: ручная пара «имя меша -> деталь» уходит в глобальный словарь nameStats
    let stats = loadNameStats();
    for (const mesh of meshList) {
      const partId = mapping[mesh.index];
      if (partId && mesh.name) stats = recordNameStat(stats, mesh.name, partId);
    }
    saveNameStats(stats);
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
  btnEditParts.classList.remove('active');
  partDetails.classList.remove('edit-mode');
  for (const entry of rowByMeshIndex.values()) entry.row.classList.remove('picked');
  rowByMeshIndex.clear();
  setMappingSelected(null);
  viewer.highlightMeshByIndex(null);
}

/** Разделить mesh на связные части (например, крыло, слитое с колесом) и перестроить редактор. */
function splitMappingMesh(meshIndex: number, meshName: string): void {
  const partsCount = viewer.splitMeshByIndex(demoCatalog, meshIndex);
  if (partsCount > 1) {
    saveModelMap(MAPPING_STORAGE_KEY, viewer.getPartMapping());
    attachHotspots();
    renderPartGroups();
    renderPartSettingsLists();
    updateExplodeHint();
    showToast(`Объект «${meshName || `#${meshIndex}`}» разделён на ${partsCount} частей — назначьте каждой свою деталь`, 'ok');
    showMappingPanel();
  } else if (partsCount === 1) {
    showToast('Объект состоит из одной связной части — разделять нечего', 'warning');
  }
}

async function loadModel(): Promise<void> {
  const modelUrl = 'models/scooter.glb';
  setLoading(true);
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
  setLoading(false);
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

function iconSpan(name: string): HTMLElement {
  const span = document.createElement('span');
  span.className = 'btn-icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = icons[name] ?? '';
  return span;
}

/** Empty state: деталь не выбрана / детали модели не распознаны — CTA «Загрузить модель» и «Открыть редактор деталей». */
function renderEmptyState(): void {
  const wrap = document.createElement('div');
  wrap.className = 'empty-state';
  wrap.dataset.testid = 'empty-state';
  wrap.appendChild(iconSpan('box'));
  const title = document.createElement('p');
  title.className = 'empty-title';
  title.textContent = 'Деталь не выбрана';
  const text = document.createElement('p');
  text.className = 'hint';
  text.textContent = 'Кликните по детали на модели или в списке справа — либо загрузите свою модель.';
  const actions = document.createElement('div');
  actions.className = 'empty-state-actions';
  const uploadCta = document.createElement('button');
  uploadCta.type = 'button';
  uploadCta.className = 'btn-primary';
  uploadCta.dataset.testid = 'empty-upload';
  uploadCta.append(iconSpan('upload'), document.createTextNode('Загрузить модель'));
  uploadCta.addEventListener('click', () => uploadButton.click());
  const editorCta = document.createElement('button');
  editorCta.type = 'button';
  editorCta.className = 'btn-secondary';
  editorCta.dataset.testid = 'empty-open-editor';
  editorCta.append(iconSpan('edit'), document.createTextNode('Открыть редактор деталей'));
  editorCta.addEventListener('click', () => {
    accParts.open = true;
    mappingOpen.click();
  });
  actions.append(uploadCta, editorCta);
  wrap.append(title, text, actions);
  detailsView.appendChild(wrap);
}

function isBladeModel(): boolean {
  const model = viewer.state.modelRoot;
  if (!model) return false;
  let blade = false;
  model.traverse((node) => {
    if (node.userData.drmModel === 'teverun-blade-gt-ii') blade = true;
  });
  return blade;
}

function renderDetails(partId: string | null): void {
  detailsView.textContent = '';
  if (!partId) {
    renderEmptyState();
    return;
  }

  const blade = isBladeModel() && Object.hasOwn(bladeParts, partId) ? bladeParts[partId as BladePartId] : undefined;
  const part: PartInfo = blade
    ? { id: partId, name: blade.name, description: 'Teverun Blade GT II · Визуальная модель', specs: blade.specs }
    : demoCatalog[partId];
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
  const saved = loadNotes()[partId];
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
