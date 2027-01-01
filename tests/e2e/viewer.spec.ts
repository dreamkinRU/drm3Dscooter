import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { buildGlb } from './glb-fixture';

/** Ждёт, пока дефолтная модель загрузится и появится хотя бы один хотспот. */
async function waitForModel(page: Page): Promise<void> {
  await expect(page.locator('.hotspot').first()).toBeAttached();
}

/** Вкладка «Взрыв-схема» по умолчанию свёрнута — раскрываем перед работой со слайдерами. */
async function openExplode(page: Page): Promise<void> {
  const acc = page.locator('#acc-explode');
  if ((await acc.getAttribute('open')) === null) await page.getByTestId('acc-explode-summary').click();
  await expect(acc).toHaveAttribute('open', '');
}

test('сцена инициализируется, панель деталей (группы кнопок справа) отображается', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  // левый список деталей убран — детали только в правой панели (группы кнопок)
  await expect(page.getByTestId('parts-list')).toHaveCount(0);
  await expect(page.locator('#parts-panel')).toHaveCount(0);
  await expect(page.getByTestId('parts-filter')).toHaveCount(0);
  const buttons = page.locator('#part-groups .part-btn');
  await expect(buttons.first()).toBeVisible();
  await expect(buttons.count()).resolves.toBeGreaterThanOrEqual(8);

  // вкладка «Взрыв-схема» по умолчанию свёрнута
  await expect(page.locator('#acc-explode')).not.toHaveAttribute('open', '');

  // тонкий статус-подвал: модель, детали, FPS/meshes
  await expect(page.getByTestId('footer-status')).toContainText('scooter.glb');
  await expect(page.getByTestId('footer-status')).toContainText('деталей:');
  await expect(page.getByTestId('footer-stats')).toContainText('meshes');
});

test('взрыв-схема снимает выделение детали', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const deck = page.getByTestId('part-btn-deck');
  await deck.click();
  await expect(deck).toHaveClass(/active/);
  await openExplode(page);
  await page.getByTestId('explode-range').fill('100');
  await expect(deck).not.toHaveClass(/active/);
});

test('выбор детали в списке открывает её описание', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const deck = page.getByTestId('part-btn-deck');
  await deck.click();

  const details = page.getByTestId('part-details');
  await expect(details).toContainText('Дека');
  await expect(details).toContainText('SC-DCK-01');

  // выбранный пункт подсвечен
  await expect(deck).toHaveClass(/active/);
});

test('выбор детали в списке наводит камеру на неё (fly-to)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  // 'Руль' далеко от центра модели — полёт камеры заметно двигает хотспот
  await expect(page.locator('.hotspot', { hasText: 'Руль' })).toHaveCount(1);

  const handlebarHotspot = page.locator('.hotspot', { hasText: 'Руль' });
  const readTransform = () => handlebarHotspot.evaluate((el) => el.style.transform);

  const before = await readTransform();
  await page.getByTestId('part-btn-handlebar').click();

  // ждём окончания полёта (800 мс) и проверяем, что хотспот уехал; плавность — в unit-тестах smoothstep/computeFocusPose
  // ждём не фиксированный таймаут, а реального изменения позиции hotspot (полёт камеры 800 мс)
  await expect.poll(async () => await readTransform(), { timeout: 5000 }).not.toBe(before);
  await expect(page.getByTestId('part-details')).toContainText('SC-HDL-01');
});

test('взрыв-схема: слайдер разводит детали, хотспот уезжает и возвращается', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openExplode(page);
  await expect(page.locator('.hotspot', { hasText: 'Руль' })).toHaveCount(1);

  const handlebarHotspot = page.locator('.hotspot', { hasText: 'Руль' });
  const readXY = async () => {
    const t = await handlebarHotspot.evaluate((el) => el.style.transform);
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(t);
    return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
  };
  const dist = (a: { x: number; y: number } | null, b: { x: number; y: number } | null) =>
    a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;

  // ждём первый рендер: хотспот спозиционирован (без fixed-timeout)
  await expect.poll(async () => await readXY()).not.toBeNull();
  const before = await readXY();

  await page.getByTestId('explode-range').fill('100');
  await expect.poll(async () => dist(await readXY(), before), { timeout: 15000 }).toBeGreaterThan(5);

  await page.getByTestId('explode-range').fill('0');
  await expect.poll(async () => dist(await readXY(), before), { timeout: 15000 }).toBeLessThan(1);
});

test('настройки взрыв-схемы: режим направления и сила применяются и сохраняются в localStorage', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openExplode(page);

  await page.getByTestId('explode-mode').selectOption('vertical');
  await page.getByTestId('explode-strength').fill('150');
  const settings = await page.evaluate(() =>
    (window as unknown as { __viewer: { getExplodeSettings(): unknown } }).__viewer.getExplodeSettings(),
  );
  expect(settings).toMatchObject({ mode: 'vertical', strength: 1.5 });
  await expect(page.getByTestId('explode-strength-value')).toHaveText('150%');

  // vertical-режим: хотспот руля (выше центра модели) при взрыве уходит вверх по экрану (y уменьшается)
  const handlebar = page.locator('.hotspot', { hasText: 'Руль' });
  const readY = async () => {
    const t = await handlebar.evaluate((el) => el.style.transform);
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(t);
    return m ? parseFloat(m[2]) : null;
  };
  await expect.poll(async () => await readY()).not.toBeNull();
  const before = (await readY()) as number;
  await page.getByTestId('explode-range').fill('100');
  await expect
    .poll(async () => (await readY()) as number, { timeout: 15000 })
    .toBeLessThan(before - 5);

  const stored = await page.evaluate(() => localStorage.getItem('drm3dscooter.explode'));
  expect(JSON.parse(stored ?? '{}')).toMatchObject({ mode: 'vertical', strength: 1.5 });
});

test('хотспоты не накладываются друг на друга (de-clutter)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const positions = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('.hotspot:not(.hotspot-hidden)')).map((el) => {
      const t = (el as HTMLElement).style.transform;
      const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(t);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    });
  });
  const pts = positions.filter((p): p is { x: number; y: number } => p !== null);
  expect(pts.length).toBeGreaterThan(1);
  for (let i = 0; i < pts.length; i += 1) {
    for (let j = i + 1; j < pts.length; j += 1) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      expect(d).toBeGreaterThanOrEqual(20);
    }
  }
});

test('горячие клавиши: E — взрыв, L — режим названий (цикл), C — сечение; в input не срабатывают', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openExplode(page);

  await page.keyboard.press('e');
  await expect(page.getByTestId('explode-value')).toHaveText('100%');
  await page.keyboard.press('e');
  await expect(page.getByTestId('explode-value')).toHaveText('0%');

  // L — цикл режимов «Название»: visible -> edit -> hidden -> visible
  await page.keyboard.press('l');
  await expect(page.getByTestId('viewer')).toHaveClass(/hotspot-edit-mode/);
  await page.keyboard.press('l');
  await expect(page.getByTestId('viewer')).toHaveClass(/hotspots-hidden/);
  await page.keyboard.press('l');
  await expect(page.getByTestId('viewer')).not.toHaveClass(/hotspots-hidden/);
  await expect(page.getByTestId('viewer')).not.toHaveClass(/hotspot-edit-mode/);

  await page.keyboard.press('c');
  await expect(page.getByTestId('clip-value')).toHaveText('50%');
  await page.keyboard.press('c');
  await expect(page.getByTestId('clip-value')).toHaveText('0%');

  // в фокусе input — горячие клавиши не срабатывают
  await page.getByTestId('explode-range').focus();
  await page.keyboard.press('e');
  await expect(page.getByTestId('explode-value')).toHaveText('0%');
});

test('экспорт взрыв-схемы в .glb (текущее разведённое состояние)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openExplode(page);
  await page.getByTestId('explode-range').fill('100');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('explode-export').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-exploded\.glb$/);
  // после экспорта состояние взрыва не сбросилось
  await expect(page.getByTestId('explode-value')).toHaveText('100%');
});

test('рулетка: 2 клика по модели дают замер в мм, M/Escape — вкл/выкл режима', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.getByTestId('btn-measure').click();
  let mode = await page.evaluate(() =>
    (window as unknown as { __viewer: { isMeasureMode(): boolean } }).__viewer.isMeasureMode(),
  );
  expect(mode).toBe(true);

  // клики по canvas в спроецированных точках bbox модели (центр может быть «дыркой» между деталями)
  await page.evaluate(() => {
    const v = (window as unknown as { __viewer: any }).__viewer;
    const canvas = document.querySelector('#viewer-container canvas') as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const box = v.modelBox as { min: any; max: any; getCenter(t: any): any; getSize(t: any): any };
    const center = box.getCenter(new box.min.constructor());
    const size = box.getSize(new box.min.constructor());
    const toScreen = (p: any) => {
      const ndc = p.clone().project(v.camera);
      return [rect.x + ((ndc.x + 1) / 2) * rect.width, rect.y + ((1 - ndc.y) / 2) * rect.height];
    };
    const click = (x: number, y: number) =>
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
    // плотная 3D-сетка внутри bbox: самокат «тонкий», но по деке/колёсам/рулю точно попадём
    for (const fx of [0.15, 0.35, 0.5, 0.65, 0.85]) {
      for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        for (const fz of [0.2, 0.5, 0.8]) {
          const p = center.clone();
          p.x += (fx - 0.5) * size.x;
          p.y += (fy - 0.5) * size.y;
          p.z += (fz - 0.5) * size.z;
          const [x, y] = toScreen(p);
          click(x, y);
        }
      }
    }
  });
  await expect
    .poll(
      async () =>
        await page.evaluate(
          () => (window as unknown as { __viewer: { getMeasurements(): unknown[] } }).__viewer.getMeasurements().length,
        ),
      { timeout: 15000 },
    )
    .toBeGreaterThanOrEqual(1);
  await expect(page.locator('.measure-label').first()).toHaveText(/^\d+ мм$/);

  // M выключает режим
  await page.keyboard.press('m');
  mode = await page.evaluate(() =>
    (window as unknown as { __viewer: { isMeasureMode(): boolean } }).__viewer.isMeasureMode(),
  );
  expect(mode).toBe(false);

  // Escape тоже выключает
  await page.getByTestId('btn-measure').click();
  await page.keyboard.press('Escape');
  mode = await page.evaluate(() =>
    (window as unknown as { __viewer: { isMeasureMode(): boolean } }).__viewer.isMeasureMode(),
  );
  expect(mode).toBe(false);

  // клик по лейблу удаляет замер (dispatch: метки могут перекрываться и перехватывать pointer events)
  while ((await page.locator('.measure-label').count()) > 0) {
    await page.evaluate(() => {
      document
        .querySelector('.measure-label')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
  }
  await expect(page.locator('.measure-label')).toHaveCount(0);
});

test('заметка к детали: сохраняется в localStorage и подставляется после reload', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  // выбираем деталь через список (хотспот на экране движется при damping — клик по нему нестабилен)
  const handlebarItem = page.getByTestId('part-btn-handlebar');
  await handlebarItem.click();
  await page.getByTestId('note-text').fill('проверить болты после 100 км');
  await page.getByTestId('note-url').fill('https://example.com/rulevaya');
  await page.getByTestId('note-save').click();
  await expect(page.getByTestId('note-saved')).toContainText('проверить болты');
  const stored = await page.evaluate(() => localStorage.getItem('drm3dscooter.notes'));
  expect(stored ?? '').toContain('scooter.glb::');

  await page.reload();
  await waitForModel(page);
  await page.getByTestId('part-btn-handlebar').click();
  await expect(page.getByTestId('note-text')).toHaveValue('проверить болты после 100 км');
  await expect(page.getByTestId('note-url')).toHaveValue('https://example.com/rulevaya');
});

test('редактор меток: drag хотспота сохраняет привязку в localStorage и применяется после reload', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.getByTestId('btn-labels').click(); // visible -> edit
  const editMode = await page.evaluate(() =>
    (window as unknown as { __viewer: { isHotspotEditMode(): boolean } }).__viewer.isHotspotEditMode(),
  );
  expect(editMode).toBe(true);

  const hotspot = page.locator('.hotspot').first();
  // ждём, пока метка перестанет двигаться (damping камеры), без фиксированных таймаутов
  await expect
    .poll(async () => {
      const t1 = await hotspot.evaluate((el) => (el as HTMLElement).style.transform);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const t2 = await hotspot.evaluate((el) => (el as HTMLElement).style.transform);
      return t1 === t2;
    })
    .toBe(true);

  const before = await page.evaluate(() =>
    Object.keys(
      (window as unknown as { __viewer: { getAnchorOverrides(): Record<string, unknown> } }).__viewer.getAnchorOverrides(),
    ).length,
  );
  expect(before).toBe(0);

  // drag детерминированно: pointerdown на метке, pointermove/pointerup на window (как в обработчике редактора)
  await hotspot.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const opts = (x: number, y: number) => ({
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      isPrimary: true,
    });
    el.dispatchEvent(new PointerEvent('pointerdown', opts(cx, cy)));
    window.dispatchEvent(new PointerEvent('pointermove', opts(cx + 80, cy + 60)));
    window.dispatchEvent(new PointerEvent('pointerup', opts(cx + 80, cy + 60)));
  });

  await expect
    .poll(async () =>
      await page.evaluate(() =>
        Object.keys(
          (window as unknown as { __viewer: { getAnchorOverrides(): Record<string, unknown> } }).__viewer.getAnchorOverrides(),
        ).length,
      ),
    )
    .toBeGreaterThanOrEqual(1);
  const stored = await page.evaluate(() => localStorage.getItem('drm3dscooter.anchors'));
  expect(stored ?? '').toContain('scooter.glb');

  // после reload сохранённая привязка применяется автоматически
  await page.reload();
  await waitForModel(page);
  const after = await page.evaluate(() =>
    Object.keys(
      (window as unknown as { __viewer: { getAnchorOverrides(): Record<string, unknown> } }).__viewer.getAnchorOverrides(),
    ).length,
  );
  expect(after).toBeGreaterThanOrEqual(1);
});

test('кнопка «Название»: 3 режима — показать / редактировать / скрыть (цикл)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const container = page.getByTestId('viewer');
  const btn = page.getByTestId('btn-labels');
  const hotspot = page.locator('.hotspot').first();
  const visibility = () => hotspot.evaluate((el) => getComputedStyle(el).visibility);

  // старт: visible
  expect(await visibility()).toBe('visible');
  await expect(container).not.toHaveClass(/hotspots-hidden/);

  await btn.click(); // visible -> edit
  await expect(container).toHaveClass(/hotspot-edit-mode/);
  await expect(btn).toHaveClass(/edit/);
  expect(await visibility()).toBe('visible');

  await btn.click(); // edit -> hidden
  await expect(container).toHaveClass(/hotspots-hidden/);
  await expect(btn).not.toHaveClass(/edit/);
  expect(await visibility()).toBe('hidden');

  await btn.click(); // hidden -> visible
  await expect(container).not.toHaveClass(/hotspots-hidden/);
  await expect(container).not.toHaveClass(/hotspot-edit-mode/);
  await expect(btn).not.toHaveClass(/edit/);
  expect(await visibility()).toBe('visible');

  // hotkey L — тот же цикл
  await page.keyboard.press('l');
  await expect(container).toHaveClass(/hotspot-edit-mode/);
});


test('группы кнопок деталей в правой панели: 4 секции, клик выбирает деталь', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const groups = page.getByTestId('part-groups').locator('.part-group');
  await expect(groups).toHaveCount(4);
  await expect(page.locator('.part-group-title').first()).toHaveText('Рулевая');
  // на демо-модели есть Руль, но нет Демпфера — кнопки только для распознанных деталей
  await expect(page.getByTestId('part-btn-handlebar')).toBeVisible();
  await expect(page.getByTestId('part-btn-handlebar')).not.toHaveClass(/part-unassigned/);
  await expect(page.getByTestId('part-btn-damper')).toHaveClass(/part-unassigned/);
  await page.getByTestId('part-btn-handlebar').click();
  await expect(page.getByTestId('part-btn-handlebar')).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#part=handlebar');
  await expect(page.getByTestId('part-details').locator('h2')).toHaveText('Руль');
});

test('освещение — модалка: 💡 открывает, слайдер меняет свет, ✕ закрывает', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const modal = page.getByTestId('lighting-modal');
  await expect(modal).not.toBeVisible();
  await page.getByTestId('btn-lighting').click();
  await expect(modal).toBeVisible();
  const isOpen = await page.evaluate(
    () => (document.querySelector('dialog#lighting-modal') as HTMLDialogElement | null)?.open,
  );
  expect(isOpen).toBe(true);
  await page.getByTestId('light-key').fill('0');
  const key = await page.evaluate(() =>
    (window as unknown as { __viewer: { getLighting(): { key: number } } }).__viewer.getLighting().key,
  );
  expect(key).toBe(0);
  await page.getByTestId('lighting-close').click();
  await expect(modal).not.toBeVisible();
});

test('редактор взрыв-схемы: угол отлёта, поворот, скорость — применяются и сохраняются', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openExplode(page);
  await page.getByTestId('explode-yaw').fill('45');
  await page.getByTestId('explode-spin').fill('60');
  await page.getByTestId('explode-duration').fill('1200');
  await expect(page.getByTestId('explode-yaw-value')).toHaveText('45°');
  await expect(page.getByTestId('explode-spin-value')).toHaveText('60°');
  await expect(page.getByTestId('explode-duration-value')).toHaveText('1200 мс');
  const settings = await page.evaluate(() =>
    (window as unknown as { __viewer: { getExplodeSettings(): Record<string, unknown> } }).__viewer.getExplodeSettings(),
  );
  expect(settings).toMatchObject({ yawDeg: 45, spinDeg: 60, durationMs: 1200 });
  const stored = await page.evaluate(() => localStorage.getItem('drm3dscooter.explode'));
  expect(JSON.parse(stored ?? '{}')).toMatchObject({ yawDeg: 45, spinDeg: 60, durationMs: 1200 });
});

test('кнопка загрузки — иконка в подвале рядом с логотипом, с тултипом и без текста', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const btn = page.getByTestId('upload-model');
  await expect(btn).toBeVisible();
  const title = await btn.getAttribute('title');
  expect(title).toContain('Загрузить свою модель (.glb / .fbx / .obj / .zip)');
  const text = (await btn.textContent()) ?? '';
  expect(text.trim().length).toBeLessThanOrEqual(2);
  // в шапке, сразу после заголовка
  const inFooter = await btn.evaluate((el) => el.closest('#app-footer') !== null);
  expect(inFooter).toBe(true);
});

test('basis-транскодер для KTX2-текстур отдаётся с сайта (vendor/basis)', async ({ page }) => {
  const wasm = await page.request.get('vendor/basis/basis_transcoder.wasm');
  expect(wasm.ok()).toBe(true);
  expect((await wasm.body()).length).toBeGreaterThan(100_000);

  const js = await page.request.get('vendor/basis/basis_transcoder.js');
  expect(js.ok()).toBe(true);
  expect((await js.body()).length).toBeGreaterThan(10_000);
});

test('дефолтно грузится реальная модель public/models/scooter.glb (не плейсхолдер)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  // у реальной модели распознаётся часть деталей (имена + позиция), но не больше 16 (каталог расширен)
  const count = await page.locator('.hotspot').count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(16);
  await expect(page.locator('.hotspot', { hasText: 'Переднее колесо' })).toHaveCount(1);
});

test('в подвале показана точная версия сборки из package.json', async ({ page }) => {
  await page.goto('/');
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  expect(version).toMatch(/^\d+\.\d+\.\d+(?:-rc\.\d+)?$/);
  await expect(page.getByTestId('app-version')).toHaveText(`v${version}`);
});

test('необработанная ошибка (unhandledrejection) показывается в статусе загрузки', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    Promise.reject(new Error('boom-test'));
  });
  await expect(page.getByTestId('upload-status')).toContainText('boom-test');
});

test('раздел «Освещение»: слайдеры меняют свет, сброс возвращает дефолт, выбор сохраняется', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const getLighting = () =>
    page.evaluate(
      () => (window as unknown as { __viewer: { getLighting(): Record<string, number> } }).__viewer.getLighting(),
    );
  const before = await getLighting();
  expect(before.key).toBeCloseTo(2.6, 5);
  expect(before.exposure).toBeCloseTo(1.15, 5);

  // слайдеры живут в модалке освещения
  await page.getByTestId('btn-lighting').click();
  await expect(page.getByTestId('lighting-modal')).toBeVisible();
  await page.getByTestId('light-key').fill('400');
  await expect.poll(async () => (await getLighting()).key, { timeout: 5000 }).toBeCloseTo(4, 5);
  await page.getByTestId('light-exposure').fill('50');
  await expect.poll(async () => (await getLighting()).exposure, { timeout: 5000 }).toBeCloseTo(0.5, 5);

  // перезагрузка: значение из localStorage
  await page.reload();
  await waitForModel(page);
  await expect.poll(async () => (await getLighting()).key, { timeout: 5000 }).toBeCloseTo(4, 5);

  await page.getByTestId('btn-lighting').click();
  await page.getByTestId('lighting-reset').click();
  await expect.poll(async () => (await getLighting()).key, { timeout: 5000 }).toBeCloseTo(2.6, 5);
  await page.getByTestId('lighting-close').click();
  await expect(page.getByTestId('lighting-modal')).not.toBeVisible();
});

test('тулбар: автовращение, подписи, сброс камеры, снимок PNG', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  // автовращение включается/выключается
  const rotateBtn = page.getByTestId('btn-rotate');
  await rotateBtn.click();
  const isRotating = () =>
    page.evaluate(() => (window as unknown as { __viewer: { isAutoRotate(): boolean } }).__viewer.isAutoRotate());
  await expect.poll(isRotating).toBe(true);
  await expect(rotateBtn).toHaveClass(/active/);
  await rotateBtn.click();
  await expect.poll(isRotating).toBe(false);

  // «Название»: цикл visible -> edit -> hidden -> visible
  await page.getByTestId('btn-labels').click();
  await expect(page.getByTestId('viewer')).toHaveClass(/hotspot-edit-mode/);
  await page.getByTestId('btn-labels').click();
  await expect(page.getByTestId('viewer')).toHaveClass(/hotspots-hidden/);
  await page.getByTestId('btn-labels').click();
  await expect(page.getByTestId('viewer')).not.toHaveClass(/hotspots-hidden/);

  // снимок -> download
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('btn-snapshot').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^drm3dscooter-.*\.png$/);

  // сброс камеры не падает
  await page.getByTestId('btn-reset-camera').click();
  await expect(page.locator('.hotspot').first()).toBeAttached();
});

test('хеш #part= выбирает деталь при открытии, клик по детали обновляет URL', async ({ page }) => {
  await page.goto('/#part=deck');
  await waitForModel(page);
  await expect(page.getByTestId('part-details')).toContainText('SC-DCK-01');

  await page.getByTestId('part-btn-handlebar').click();
  await expect
    .poll(async () => page.evaluate(() => window.location.hash))
    .toBe('#part=handlebar');
  await expect(page.getByTestId('part-details')).toContainText('Руль');
});

test('нераспознанные детали в правой панели — красная обводка (part-unassigned)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  // у дефолтной модели Демпфер не распознан — красная обводка
  const damper = page.getByTestId('part-btn-damper');
  await expect(damper).toHaveClass(/part-unassigned/);
  expect(await damper.evaluate((el) => getComputedStyle(el).borderColor)).toBe('rgb(217, 138, 138)');
  await expect(page.getByTestId('part-btn-handlebar')).not.toHaveClass(/part-unassigned/);

  // после загрузки модели только с Дekой: Дека назначена, Руль — нет
  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.getByTestId('part-btn-deck')).not.toHaveClass(/part-unassigned/);
  await expect(page.getByTestId('part-btn-handlebar')).toHaveClass(/part-unassigned/);
});


test('сечение модели: слайдер двигает clipping-плоскость, есть процент', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const getClip = () =>
    page.evaluate(() => (window as unknown as { __viewer: { getClipping(): number } }).__viewer.getClipping());
  expect(await getClip()).toBe(0);
  await page.getByTestId('clip-range').fill('60');
  await expect(page.getByTestId('clip-value')).toHaveText('60%');
  await expect.poll(getClip, { timeout: 5000 }).toBeCloseTo(0.6, 5);
  await page.getByTestId('clip-range').fill('0');
  await expect.poll(getClip, { timeout: 5000 }).toBe(0);
});

test('заголовок с бейджем версии влезает, горизонтального скролла нет', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  // шапка (логотип/версия/загрузка) живёт в подвале и всегда видна
  await expect(page.getByTestId('app-footer')).toContainText('drm3Dscooter');
  await expect(page.getByTestId('app-version')).toBeVisible();
  await expect(page.getByTestId('upload-model')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('понятие «Батарея» единообразно: везде «Батарея», без «Аккумулятор»', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await page.getByTestId('part-btn-battery_pack').click();
  await expect(page.getByTestId('part-details').locator('h2')).toHaveText('Батарея');
  await expect(page.getByTestId('part-details')).toContainText('SC-BAT-01');
  await expect(page.locator('body')).not.toContainText('Аккумулятор');
});

test('привязки названий сохраняются в каталог вместе с моделью и применяются при открытии', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');

  await page.evaluate(() =>
    (window as unknown as { __viewer: { setAnchorOverrides(a: Record<string, [number, number, number]>): void } }).__viewer.setAnchorOverrides({
      deck: [0.1, 0.2, 0.3],
    }),
  );
  await page.getByTestId('btn-catalog').click(); // модалка каталога
  await expect(page.getByTestId('catalog-modal')).toBeVisible();
  await page.getByTestId('catalog-save').click();
  await expect(page.getByTestId('upload-status')).toContainText('Сохранено в каталог');

  // открыть из каталога — сохранённая привязка применяется
  await page.getByTestId('catalog-open').first().click();
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  const anchors = await page.evaluate(
    () => (window as unknown as { __viewer: { getAnchorOverrides(): Record<string, [number, number, number]> } }).__viewer.getAnchorOverrides(),
  );
  expect(anchors.deck).toEqual([0.1, 0.2, 0.3]);
});

test('мобильная версия (390px): подвал с логотипом/версией/загрузкой всегда прижат внизу, метки полупрозрачные и в пределах экрана', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForModel(page);

  const footer = page.getByTestId('app-footer');
  await expect(footer).toBeVisible();
  await expect(footer).toContainText('drm3Dscooter');
  await expect(page.getByTestId('app-version')).toBeVisible();
  await expect(page.getByTestId('upload-model')).toBeVisible();
  const fb = await footer.boundingBox();
  expect(fb).not.toBeNull();
  expect((fb as { y: number; height: number }).y + (fb as { height: number }).height).toBeGreaterThanOrEqual(844 - 2);

  // метки полупрозрачные
  const opacity = await page
    .locator('.hotspot')
    .first()
    .evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(opacity).toBeLessThan(0.9);
  expect(opacity).toBeGreaterThan(0.3);

  // ни одна метка не выходит за правый край экрана
  const count = await page.locator('.hotspot').count();
  for (let i = 0; i < count; i += 1) {
    const box = await page.locator('.hotspot').nth(i).boundingBox();
    if (box) expect(box.x + box.width).toBeLessThanOrEqual(390 + 1);
  }

  // мобильный контракт: ни рельса, ни футер, ни топбар не выходят за вьюпорт по горизонтали
  for (const sel of ['#topbar', '#viewer-toolbar', '#app-footer']) {
    const box = await page.locator(sel).boundingBox();
    expect(box).not.toBeNull();
    expect((box as { x: number; width: number }).x).toBeGreaterThanOrEqual(-1);
    expect((box as { x: number; width: number }).x + (box as { width: number }).width).toBeLessThanOrEqual(390 + 1);
  }
});

test('каталог — модалка по кнопке в подвале, а не всегда на экране', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  // до открытия модалки содержимое каталога скрыто
  await expect(page.getByTestId('catalog-list')).toBeHidden();
  const btn = page.getByTestId('btn-catalog');
  expect(await btn.evaluate((el) => el.closest('#app-footer') !== null)).toBe(true);
  await btn.click();
  await expect(page.getByTestId('catalog-modal')).toBeVisible();
  await expect(page.getByTestId('catalog-list')).toBeVisible();
  await page.getByTestId('catalog-close').click();
  await expect(page.getByTestId('catalog-modal')).not.toBeVisible();
});

test('взрыв по каждой детали: слайдер детали меняет override и сохраняется после reload', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openExplode(page);
  const partId = await page.evaluate(
    () => (window as unknown as { __viewer: { getRegisteredPartIds(): string[] } }).__viewer.getRegisteredPartIds()[0],
  );
  const slider = page.getByTestId(`explode-part-${partId}`);
  await expect(slider).toBeVisible();
  await slider.fill('200');
  const val = await page.evaluate(
    (id) =>
      (window as unknown as { __viewer: { getPartExplodeOverrides(): Record<string, { strength?: number }> } }).__viewer.getPartExplodeOverrides()[id]?.strength,
    partId,
  );
  expect(val).toBeCloseTo(2, 5);
  const stored = await page.evaluate(() => localStorage.getItem('drm3dscooter.explodeParts'));
  expect(stored ?? '').toContain(partId);

  await page.reload();
  await waitForModel(page);
  const after = await page.evaluate(
    (id) =>
      (window as unknown as { __viewer: { getPartExplodeOverrides(): Record<string, { strength?: number }> } }).__viewer.getPartExplodeOverrides()[id]?.strength,
    partId,
  );
  expect(after).toBeCloseTo(2, 5);
});

test('сечение: замок блокирует общий слайдер, per-part срез сохраняется', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await page.getByTestId('clip-lock').check();
  await expect(page.getByTestId('clip-range')).toBeDisabled();
  await page.getByTestId('clip-lock').uncheck();
  await expect(page.getByTestId('clip-range')).toBeEnabled();

  const partId = await page.evaluate(
    () => (window as unknown as { __viewer: { getRegisteredPartIds(): string[] } }).__viewer.getRegisteredPartIds()[0],
  );
  await page.getByTestId(`clip-part-${partId}`).fill('60');
  const clip = await page.evaluate(
    (id) => (window as unknown as { __viewer: { getPartClipOverrides(): Record<string, number> } }).__viewer.getPartClipOverrides()[id],
    partId,
  );
  expect(clip).toBeCloseTo(0.6, 5);
  const stored = await page.evaluate(() => localStorage.getItem('drm3dscooter.clipParts'));
  expect(stored ?? '').toContain(partId);
});

test('редактор деталей: кнопка в аккордеоне открывает маппинг даже для распознанной модели', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await expect(page.locator('#mapping-block')).toBeHidden();
  await page.getByTestId('acc-parts-summary').click();
  await page.getByTestId('mapping-open').click();
  await expect(page.locator('#acc-parts')).toHaveAttribute('open', '');
  await expect(page.locator('#mapping-block')).toBeVisible();
  await expect(page.locator('#mapping-list select').first()).toBeVisible();
});
