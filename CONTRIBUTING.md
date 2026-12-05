# Как контрибьютить (тесты и разработка)

## Требования

- Node.js 22, npm.
- Для e2e — браузер Chromium от Playwright (скачивается отдельно, см. ниже).

## Установка

```bash
npm install
```

## Команды

```bash
npm run dev            # dev-сервер (vite), http://localhost:5173/drm3Dscooter/
npm run build          # typecheck + прод-сборка в dist/
npm run check          # tsc --noEmit
npm run lint           # ESLint
npm test               # unit-тесты (Vitest, node-окружение, браузер не нужен)
npm run test:coverage  # unit-тесты + отчёт покрытия (v8); пороги >=80% строк/функций по каждому из модулей ниже
npm run test:e2e       # e2e (Playwright); сначала нужен npm run build
```

## Как запускать тесты локально

### Unit (Vitest)

```bash
npm test                 # все тесты разом
npx vitest run tests/unit/state.test.ts   # один файл
npx vitest watch         # watch-режим
npm run test:coverage    # покрытие; отчёт — в консоль и coverage/ (html)
```

Покрытие считаем только по «новым» модулям (см. `coverage.include` в `vite.config.ts`):
`src/state.ts`, `src/mapping-suggest.ts`, `src/exploded-view.ts`, `src/clipping.ts`, `src/archive-model.ts`.
Порог — **≥80% строк/функций на файл** (`coverage.thresholds.perFile`); при падении порога `test:coverage` падает.

### E2e (Playwright)

```bash
npm run build                          # e2e ходит в vite preview собранного приложения
npx playwright install chromium        # браузер; локально обычно достаточно chromium
npm run test:e2e
```

В CI браузер ставится как `npx playwright install --with-deps chromium` — флаг `--with-deps`
доставляет системные библиотеки (libglib и др.), которых нет в минимальном CI-образе.
Локально на десктопе/Mac ставить зависимости обычно не нужно.

Полезные опции:

```bash
npx playwright test --shard=1/2        # один шард из двух (так CI делит e2e на 2 параллельные job)
npx playwright test tests/e2e/upload.spec.ts   # один spec-файл
npx playwright test --ui               # UI-режим
npx playwright show-report             # последний html-отчёт (playwright-report/)
```

WebGL в headless-CI — софтверный (SwiftShader, флаг `--enable-unsafe-swiftshader` в `playwright.config.ts`).

## Правила для e2e-тестов (стабильность)

- **Не используйте `page.waitForTimeout`** — это главный источник флейков. Ждите события:
  `expect(locator).toBeVisible()/toHaveText()/...`, `expect.poll(...)` для значений из `page.evaluate`,
  `page.waitForEvent('download')` и т.п.
- Ретраи в CI — только страховка (`retries: 1` в `playwright.config.ts`). Если конкретный тест
  нестабилен, пометьте его локально `test.describe.configure({ retries: 2 })` в его spec-файле
  и оставьте issue на корневую причину — глобально ретраи не поднимать.
- Каждый тест изолирован: своя страница/контекст, `localStorage` чистый. Не полагайтесь на порядок тестов.
- При падении в CI выгружаются артефакты `playwright-report-shard-*` (html-отчёт) и
  `test-results-shard-*` (скриншоты/видео/трейсы падавших тестов) — смотрите их в первую очередь.

## CI

- `build-and-test`: lint + typecheck + unit + coverage + build, с кешем npm (`cache: 'npm'`), таймаут 15 минут.
- `e2e`: отдельная job после `build-and-test`, **2 шарда** (`--shard=1/2`, `--shard=2/2`), таймаут 30 минут;
  падение одного шарда не роняет другой (`fail-fast: false`).
- `deploy-pages`: только на push в `main`, деплой `dist/` на GitHub Pages.

## Ветки и PR

- Работайте в ветке вида `vibe/<тема>` или `fix/<тема>`, PR — в `main`.
- Перед PR локально: `npm run lint && npm run check && npm test && npm run test:coverage && npm run build`.
  E2e желательно прогнать хотя бы один раз: `npm run build && npm run test:e2e`.

## Ветки и PR
- Ветки задач: `vibe/<short-slug>-93e0a1`; PR открываем как draft, в `main` мержим после зелёного CI.
- Коммиты — conventional (`feat:`, `fix:`, `ui:`, `docs:`, `chore:`, `test:`).
- Новые интерактивные UI-элементы получают стабильный `data-testid` (на них завязаны e2e).
- Покрытие целевых модулей — ≥80% (порог в `vite.config.ts`).
- Архитектура и карта модулей — `docs/architecture.md`.
