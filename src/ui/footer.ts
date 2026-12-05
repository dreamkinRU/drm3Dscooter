import type { PartInfo } from '../parts';
import type { Viewer } from '../viewer';

/** Зависимости статус-футера, поставляемые из main.ts. */
export interface FooterDeps {
  viewer: Viewer;
  statusEl: HTMLElement;
  statsEl: HTMLElement;
  topbarModelEl: HTMLElement;
  partDetailsEl: HTMLElement;
  modelKey: () => string;
  catalog: Record<string, PartInfo>;
}

/** Статус-полоса внизу + имя модели в топбаре; обновление каждые 500 мс. */
export function startFooterStatus(deps: FooterDeps): void {
  const update = (): void => {
    const meshes = deps.viewer.getMeshList().length;
    const parts = deps.viewer.getRegisteredPartIds().length;
    const selId = deps.viewer.getSelectedPartId();
    const sel = selId ? deps.catalog[selId]?.name ?? selId : null;
    const mode = deps.partDetailsEl.classList.contains('edit-mode') ? 'Редактор деталей · ' : '';
    deps.statusEl.textContent = `${mode}${deps.modelKey()} · деталей: ${parts}${sel ? ` · выделено: ${sel}` : ''}`;
    deps.statsEl.textContent = `${deps.viewer.getFps()} FPS · ${meshes} meshes`;
    deps.topbarModelEl.textContent = deps.modelKey();
  };
  setInterval(update, 500);
  update();
}
