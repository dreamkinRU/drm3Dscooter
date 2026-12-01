# drm3Dscooter

Онлайн-вьюер 3D-моделей электросамокатов с интерактивными описаниями запчастей и деталей.
Скелет фазы 1: отображение существующих моделей. AI-генерация из фотографий (фаза 2)
пойдёт через [drmAIcu](https://github.com/dreamkinRU/drmAIcu).

> **Живой сайт:** https://dreamkinru.github.io/drm3Dscooter/
> (деплоится автоматически на каждый пуш в main через GitHub Actions)

## Что уже работает

- Three.js-вьюер с рендером «по требованию» (кадр рисуется только при движении камеры
  или интерактиве: экономит батарею, бюджет продукта — 30 FPS);
- студийное окружение (RoomEnvironment), ACES tone mapping, MSAA;
- клик по детали на модели или в списке: подсветка детали, панель с описанием,
  артикулом и характеристиками из JSON-каталога;
- HTML-хотспоты, следующие за деталями при вращении;
- пикинг ускорен через [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh);
- загрузка реального GLB из `public/models/scooter.glb` (meshopt-сжатие поддерживается);
  если файла нет, показывается самокат-плейсхолдер из примитивов;
- загрузка своей 3D-модели (.glb/.gltf/.fbx/.obj) по кнопке в боковой панели;
- загрузка zip-архива с составом (source/ + textures/, вкл. вложенный zip): модель ищется по приоритету .glb/.gltf/.fbx/.obj, ресурсы архива (.bin, .mtl, текстуры) подставляются загрузчикам автоматически;
- версия сборки (из `package.json`) в шапке — для баг-репортов; необработанные ошибки/зависания загрузки показываются в статусе;
- контракт AI-провайдера (`src/ai/provider.ts`) с заглушкой для будущей интеграции drmAIcu.

## Стек

| Компонент | Инструмент |
| --- | --- |
| Сборка | Vite + TypeScript (strict) |
| 3D | three + three-mesh-bvh |
| Unit-тесты | Vitest |
| E2E | Playwright (headless Chromium, SwiftShader WebGL) |
| Lint | ESLint (flat config) + typescript-eslint |
| CI/CD | GitHub Actions: lint → typecheck → unit → build → e2e → GitHub Pages |

Всё перечисленное бесплатное (open-source, Actions и Pages для публичного репозитория).

## Быстрый старт

```bash
npm install
npm run dev        # http://localhost:5173/drm3Dscooter/
npm test           # unit-тесты
npm run check      # типы
npm run lint       # ESLint
npm run build      # прод-сборка в dist/
npm run test:e2e   # Playwright (сначала npm run build)
```

GitHub Actions после каждого пуша в `main` собирает сайт и публикует его на
GitHub Pages: **https://dreamkinru.github.io/drm3Dscooter/**

## Конвейер ассетов

1. Исходники моделей (`.blend`, `.fbx`, сырые `.glb`) живут в `assets-src/` (Git LFS).
2. Оптимизированный для веба GLB кладётся в `public/models/`.
3. Оптимизация одной командой (нужен установленный gltf-transform):

   ```bash
   npm install -g @gltf-transform/cli
   npm run optimize:model -- assets-src/scooter_source.glb public/models/scooter.glb
   ```

   Что делает: meshopt-сжатие геометрии, текстуры → WebP 2048px, квантизация вершин.
   Для мобильных продов — KTX2: `npm run optimize:model:ktx2 -- assets-src/scooter_source.glb public/models/scooter.glb` (во вьюере KTX2 декодируется через `KTX2Loader` + basis-транскодер из `public/vendor/basis/`).

## Конвенция имён деталей

Каталог деталей (`src/parts.ts`) связывается с моделью по именам мешей/узлов:

| Ключ каталога | Пример имени в Blender | Что это |
| --- | --- | --- |
| `deck` | `Deck`, `deck.001` | дека |
| `battery_pack` | `Battery_Pack` | аккумулятор |
| `stem` | `Stem` | рулевая стойка |
| `handlebar` | `Handlebar` | руль |
| `front_wheel` / `rear_wheel` | `Front_Wheel_1` | колёса |
| `front_light` | `Front_Light` | фара |
| `rear_fender` | `Rear_Fender` | заднее крыло |

Правила: английские snake_case имена, регистр не важен, суффиксы `.001` и `_1` Дополнительно работает fuzzy-распознавание по ключевым словам: `Front Wheel` -> `front_wheel`, `Battery Pack.001` -> `battery_pack`, `Руль` -> `handlebar` и т.п. (см. `PART_ALIASES` в `src/parts.ts`); если деталь не нашлась, в статусе загрузки показываются найденные имена мешей. Если имена совсем generic (например, все меши названы `mesh`), появляется панель ручного маппинга: каждому мешу (по индексу) можно назначить деталь каталога.
игнорируются. Договариваться об именах нужно до моделирования: от этого
зависит пикинг и вся карта описаний.

Загрузка OBJ/FBX/zip-архивов: если у мешей нет нормалей, они вычисляются автоматически, а OBJ-материалы переводятся в DoubleSide (`src/model-prepare.ts`); в сцене добавлены Hemisphere + Directional источники, потому что IBL (`scene.environment`) освещает только PBR-материалы, а Phong/Lambert от OBJ/FBX без них были бы чёрными. Статус загрузки имеет уровни `info` / `ok` / `warning` / `error` — «детали не распознаны» это `warning`, а не ошибка. Взрыв-схема на каждом кадре сдвигает кэшированный bbox детали, а не обходит вершины геометрии.

Нераспознанные детали: меш с массивом материалов (FBX из Blender — сотни групп в одном меше) режется на под-меши по `materialIndex` с именем вида «меш материал» (`splitByMaterial` в `src/model-prepare.ts`), поэтому распознавание идёт по именам материалов (`Red Light` → задний фонарь, `Light White`/`Blinker` → фара, `Floor` → дека, `Charger` → батарея, `Guide`/`frame` → стойка, `Glass` → руль). Модели нестандартного масштаба (FBX в сантиметрах) нормализуются до ~1.6 м, камера подстраивает near/far и лимиты зума под размер модели. Если деталь одна и имя общее — остаётся панель ручного сопоставления.

Дополнительно детали распознаются **по положению в модели** (`src/part-position.ts`, фолбэк для мешей без совпадения по именам: верх → руль, верхняя середина → стойка, низ спереди (+Z) → переднее колесо, низ сзади → заднее, низ в центре → дека, середина спереди/сзади → фара/крыло, центр → батарея; деталь размером с всю модель позицией не определяется). В боковой панели есть раздел «Освещение» (слайдеры: основной/заполняющий свет, небо-земля, фоновый, экспозиция; выбор хранится в localStorage, есть сброс). Освещение: Ambient + Hemisphere + 2 Directional (IBL allein не освещает Phong/Lambert), `toneMappingExposure = 1.15`, DoubleSide для всех загружаемых моделей и подъём чёрных материалов без текстуры (`liftBlackMaterials`).

## Структура

```
src/
  main.ts                  # сборка UI: список деталей, панель описания
  viewer.ts                # Three.js-вьюер: рендер по требованию, пикинг, хотспоты
  parts.ts                 # типы каталога деталей + демо-каталог
  placeholder-scooter.ts   # самокат-плейсхолдер из примитивов
  ai/provider.ts           # контракт AI-генерации (фаза 2, drmAIcu) + заглушка
tests/
  unit/                    # Vitest: чистая логика (карта деталей, имена)
  e2e/                     # Playwright: инициализация сцены, клик по детали
scripts/
  optimize-model.mjs       # обёртка над gltf-transform
public/models/             # оптимизированные GLB (прод)
assets-src/                # исходники моделей (Git LFS)
.github/workflows/ci.yml   # CI + деплой на GitHub Pages
```

## Каталог «Мои модели»

Загруженная модель сохраняется в IndexedDB (`src/catalog.ts`) по кнопке «Сохранить текущую модель в каталог»: вместе с файлом кладутся превью-кадр (160px) и, если удалось, модель конвертируется в `.glb` через `GLTFExporter` (`viewer.exportGLB()`). Из каталога модель открывается в один клик обычным пайплайном загрузки; записи переживают перезагрузку страницы и хранятся локально в браузере.

## Дорожная карта

- [x] Фаза 1: реальная модель самоката (`public/models/scooter.glb`) вместо плейсхолдера (`public/models/scooter.glb`, 578 КБ, meshopt+WebP; исходник `assets-src/scooter_source.glb` из tier-scooter.zip)
- [x] Фаза 1: плавный fly-to камеры к детали при выборе в списке (lerp вместо мгновенного)
- [x] Фаза 1: KTX2-продакшн текстуры для мобильных (KTX2Loader + basis-транскодер из `public/vendor/basis/`; сборка: `npm run optimize:model:ktx2 -- <in.glb> <out.glb>`)
- [ ] Фаза 2: плагин drmAIcu — image-to-3D на локальной GPU, вьюер подключается
      через контракт `AIProvider` без изменений UI
- [x] Фаза 2: взрыв-схема (слайдер «Взрыв-схема» в боковой панели, детали расходятся от центра модели)
- [ ] Фаза 2 (опционально): режим AR

## Связь с drmAIcu

Вьюер знает про AI только интерфейс из `src/ai/provider.ts`:
`generateModel(photos) → jobId`, `getJob(jobId) → { status, resultUrl }`.
Реализация в drmAIcu (плагин/домен с image-to-3D моделью, например SPAR3D)
подменяет заглушку, когда будет готова. Никакого кода вьюера менять не нужно.
