# Архитектура

```
index.html ──► src/main.ts (bootstrap, UI-обвязка)
                  │
                  ▼
            src/viewer/index.ts (facade Viewer)
                  │
   ┌──────────────┼───────────────┬──────────────┐
   ▼              ▼               ▼              ▼
 core.ts     parts.ts      hotspots.ts    explode.ts / clip.ts
 (рендер,     (выбор,       (HTML-метки)  (взрыв, сечение)
  камера,     split/merge)
  resize)  compare.ts / measure.ts / ar.ts / ground.ts
                  │
            three.js + three-mesh-bvh (отдельный vendor-чанк)
                  ▲
        src/ar-mode.ts — лениво (dynamic import при старте AR)

src/state/    — персист: localStorage (state.v1) + IndexedDB (модели каталога)
src/ui/       — компоненты: bottom-sheet, icons, toast, help, components
src/*.ts      — домен: mesh-split, mapping-suggest, model-prepare, catalog, share-link…
```

## Потоки данных
- Модель: `public/models/scooter.glb` или upload → `viewer.loadModelFile` → `model-prepare` (meshopt/de-interleave) → parts/hotspots.
- Состояние UI: `src/state/store.ts` (верzion Ami) + legacy-миграции; deep-link `#part=<id>`.
- Рендер: on-demand (`requestRender`), FPS в статус-бар; AR — отдельный XR rAF-цикл.

## Производительность
- `vite.config.ts`: `manualChunks` — three в vendor-чанке; AR грузится лениво.
- Лимит размера загружаемой модели: 50 МБ (guard в `handleModelUpload`).
- e2e в CI — 4 шарда на SwiftShader; мобильный контракт (390px) проверяет, что UI не выходит за вьюпорт.
