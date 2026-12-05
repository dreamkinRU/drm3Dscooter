import * as THREE from 'three';
import type { Hotspot, RegisteredPart } from './types';
import type { Viewer } from './index';

/**
 * Санити-проверка сохранённых anchor-override (localStorage): значение должно лежать внутри
 * bbox модели, расширенного на 100% диагонали. Иначе — мусор из старой версии/другого масштаба
 * модели, и метки «улетают» в сторону. Возвращает отфильтрованную карту и число отброшенных.
 */
export function sanitizeAnchorOverrides(
  overrides: Record<string, [number, number, number]>,
  parts: ReadonlyMap<string, RegisteredPart>,
): { kept: Record<string, [number, number, number]>; dropped: number } {
  const modelBox = new THREE.Box3();
  for (const part of parts.values()) modelBox.union(part.bbox);
  const kept: Record<string, [number, number, number]> = {};
  let dropped = 0;
  let expanded = modelBox;
  if (!modelBox.isEmpty()) {
    const size = modelBox.getSize(new THREE.Vector3());
    const margin = Math.max(size.length(), 1);
    expanded = modelBox.clone().expandByVector(new THREE.Vector3(margin, margin, margin));
  }
  for (const [partId, v] of Object.entries(overrides)) {
    if (!Array.isArray(v) || v.length !== 3 || v.some((n) => !Number.isFinite(n))) {
      dropped += 1;
      continue;
    }
    if (!expanded.isEmpty() && !expanded.containsPoint(new THREE.Vector3(v[0], v[1], v[2]))) {
      dropped += 1;
      continue;
    }
    kept[partId] = [v[0], v[1], v[2]];
  }
  return { kept, dropped };
}

/**
 * HTML-хотспоты над деталями: создание меток, ручные anchor-override
 * (drag в режиме редактирования), проекция на экран с de-clutter.
 */
export class HotspotsModule {
  constructor(private readonly v: Viewer) {}

  /** Создаёт HTML-хотспоты над каждой зарегистрированной деталью. */
  addHotspotsForParts(labels: Record<string, string>): void {
    const s = this.v.state;
    for (const [partId, part] of s.parts) {
      const label = labels[partId];
      if (!label) continue;
      const override = s.anchorOverrides.get(partId);
      const anchor = override
        ? override.clone()
        : new THREE.Vector3(part.center.x, part.bbox.max.y + 0.06, part.center.z);
      this.addHotspot(partId, anchor, label);
    }
  }

  addHotspot(partId: string, anchor: THREE.Vector3, label: string): HTMLButtonElement {
    const s = this.v.state;
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'hotspot';
    element.textContent = label;
    const hotspot: Hotspot = { partId, anchor: anchor.clone(), element };
    // после drag клика не должно выбирать деталь и дёргать камеру
    let suppressClick = false;
    element.addEventListener('click', (event) => {
      event.stopPropagation();
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      this.v.selectPart(partId, { focus: true });
    });
    // редактор меток: drag перемещает anchor, dblclick сбрасывает на авто
    element.addEventListener('pointerdown', (event) => this.handleHotspotPointerDown(event, hotspot, () => { suppressClick = true; }));
    element.addEventListener('dblclick', (event) => {
      event.stopPropagation();
      if (s.hotspotEditMode) this.clearAnchorOverride(partId);
    });
    this.v.container.appendChild(element);
    s.hotspots.push(hotspot);
    this.v.requestRender();
    return element;
  }

  /** Режим редактирования привязок меток: метки можно перетаскивать мышью. */
  setHotspotEditMode(on: boolean): void {
    const s = this.v.state;
    s.hotspotEditMode = on;
    this.v.container.classList.toggle('hotspot-edit-mode', on);
    for (const hotspot of s.hotspots) hotspot.element.classList.toggle('hotspot-edit', on);
    this.v.requestRender();
  }

  isHotspotEditMode(): boolean {
    return this.v.state.hotspotEditMode;
  }

  /** Ручные привязки меток (partId -> anchor); применяются поверх авто-anchor. */
  setAnchorOverrides(overrides: Record<string, [number, number, number]>): void {
    const s = this.v.state;
    // отбрасываем сохранённые anchors вне модели (мусор из старых версий) — иначе метки улетают в сторону
    const { kept, dropped } = sanitizeAnchorOverrides(overrides, s.parts);
    if (dropped > 0) console.info(`[hotspots] отброшено ${dropped} сохранённых привязок меток вне модели`);
    s.anchorOverrides.clear();
    for (const [partId, v] of Object.entries(kept)) {
      s.anchorOverrides.set(partId, new THREE.Vector3(v[0], v[1], v[2]));
    }
    this.refreshHotspotAnchors();
    this.v.requestRender();
  }

  getAnchorOverrides(): Record<string, [number, number, number]> {
    const out: Record<string, [number, number, number]> = {};
    for (const [partId, v] of this.v.state.anchorOverrides) out[partId] = [v.x, v.y, v.z];
    return out;
  }

  clearAnchorOverride(partId: string): void {
    const s = this.v.state;
    if (!s.anchorOverrides.delete(partId)) return;
    this.refreshHotspotAnchors();
    s.onAnchorsChange?.(this.getAnchorOverrides());
    this.v.requestRender();
  }

  refreshHotspotAnchors(): void {
    const s = this.v.state;
    for (const hotspot of s.hotspots) {
      const part = s.parts.get(hotspot.partId);
      if (!part) continue;
      const override = s.anchorOverrides.get(hotspot.partId);
      if (override) hotspot.anchor.copy(override);
      else hotspot.anchor.set(part.center.x, part.bbox.max.y + 0.06, part.center.z);
    }
  }

  private handleHotspotPointerDown(event: PointerEvent, hotspot: Hotspot, onDragged: () => void): void {
    if (!this.v.state.hotspotEditMode) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const onMove = (e: PointerEvent): void => this.handleHotspotDrag(e, hotspot);
    const onUp = (e: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      this.handleHotspotDrag(e, hotspot);
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) onDragged();
      this.v.state.onAnchorsChange?.(this.getAnchorOverrides());
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  private handleHotspotDrag(event: PointerEvent, hotspot: Hotspot): void {
    // сначала луч в модель (привязка к поверхности), иначе — плоскость через центр детали перпендикулярно камере
    const s = this.v.state;
    this.v.parts.updatePointer(event);
    s.raycaster.setFromCamera(s.pointer, this.v.camera);
    let point: THREE.Vector3 | null = null;
    const hits = s.modelRoot
      ? s.raycaster.intersectObjects(s.modelRoot.children, true).filter((h) => (h.object as THREE.Mesh).isMesh)
      : [];
    if (hits.length > 0) point = hits[0].point;
    if (!point) {
      const part = s.parts.get(hotspot.partId);
      const normal = new THREE.Vector3();
      this.v.camera.getWorldDirection(normal);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, part ? part.center : hotspot.anchor);
      const hit = new THREE.Vector3();
      if (s.raycaster.ray.intersectPlane(plane, hit)) point = hit;
    }
    if (!point) return;
    hotspot.anchor.copy(point);
    s.anchorOverrides.set(hotspot.partId, point.clone());
    this.v.requestRender();
  }

  /** Проецирует anchor всех меток на экран и расставляет их с минимальным зазором по вертикали (~24px). */
  updateHotspots(): void {
    const s = this.v.state;
    // свежие матрицы камеры даже если в этом кадре не было render — иначе проекция меток врёт
    this.v.camera.updateMatrixWorld();
    // позиционируем относительно контейнера вьюера (канвас заполняет его целиком),
    // на узком экране рельса перекрывает левую часть — метки не загоняем под неё
    const rect = this.v.container.getBoundingClientRect();
    // на реальном телефоне aspect камеры может рассинхронизироваться с размером контейнера
    // (URL-bar/visualViewport) — тогда проекции меток «уплывают»; чиним сразу
    if (rect.width > 0 && rect.height > 0) {
      const want = rect.width / rect.height;
      if (Math.abs(this.v.camera.aspect - want) / want > 0.02) this.v.refreshLayout();
    }
    const rail = document.getElementById('viewer-toolbar');
    const railW =
      window.innerWidth <= 900 && rail ? rail.getBoundingClientRect().width + 8 : 0;
    const projected = new THREE.Vector3();
    const visible: { hotspot: Hotspot; x: number; y: number }[] = [];
    for (const hotspot of s.hotspots) {
      projected.copy(hotspot.anchor).project(this.v.camera);
      const inFront = projected.z < 1;
      hotspot.element.classList.toggle('hotspot-hidden', !inFront);
      if (!inFront) continue;
      visible.push({
        hotspot,
        x: ((projected.x + 1) / 2) * rect.width,
        y: ((1 - projected.y) / 2) * rect.height,
      });
    }
    const MIN_GAP = 26;
    visible.sort((a, b) => a.y - b.y || a.x - b.x);
    // de-clutter в 2D: несколько проходов разводим пересекающиеся метки в обе стороны,
    // а не выстраиваем вертикальной колонкой (иначе метки «болтаются в стороне» от деталей)
    for (let pass = 0; pass < 4; pass += 1) {
      for (let i = 0; i < visible.length; i += 1) {
        for (let j = i + 1; j < visible.length; j += 1) {
          const a = visible[i];
          const b = visible[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < MIN_GAP && dist > 1e-6) {
            const push = (MIN_GAP - dist) / 2;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x -= ux * push;
            a.y -= uy * push;
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
    }
    for (const { hotspot, x, y } of visible) {
      // на узком экране (телефон) метка не должна уходить за край — прижимаем внутрь
      const halfW = hotspot.element.offsetWidth / 2 + 6;
      const minX = Math.max(Math.min(halfW, rect.width / 2), railW);
      const maxX = Math.max(rect.width - halfW, rect.width / 2);
      const cx = Math.min(Math.max(x, minX), maxX);
      // обе границы по Y: метка не должна уходить за пределы контейнера
      const cy = Math.min(Math.max(y, 10), Math.max(rect.height - 10, 10));
      hotspot.element.style.transform = `translate(-50%, -50%) translate(${cx}px, ${cy}px)`;
    }
  }
}
