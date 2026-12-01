import { expect, test } from '@playwright/test';
import { buildGlb, waitForModel } from './glb-fixture';

test('онбординг: виден при первом визите, скрывается по ✕ и не показывается после reload; «?» открывает снова', async ({ page }) => {
  await page.goto('/');
  const help = page.getByTestId('help-modal');
  await expect(help).toBeVisible();
  await expect(help).toContainText('Как пользоваться');

  await page.getByTestId('help-close').click();
  await expect(help).not.toBeVisible();

  await page.reload();
  await expect(help).not.toBeVisible();

  await page.keyboard.press('?');
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).not.toBeVisible();
});

test('empty state виден при загрузке страницы', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const empty = page.getByTestId('empty-state');
  await expect(empty).toBeVisible();
  await expect(page.getByTestId('empty-upload')).toBeVisible();
  await expect(page.getByTestId('empty-open-editor')).toBeVisible();

  // CTA «Открыть редактор деталей» открывает аккордеон редактора
  await page.getByTestId('empty-open-editor').click();
  await expect(page.locator('#acc-parts')).toHaveAttribute('open', '');
});

test('toast: ошибка загрузки и успех показываются тостом', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.locator('#model-file-input').setInputFiles({
    name: 'broken.glb',
    mimeType: 'model/gltf-binary',
    buffer: Buffer.from('это не glb, извините', 'utf8'),
  });
  const errorToast = page.locator('[data-testid="toast"]', { hasText: 'Не удалось загрузить файл' });
  await expect(errorToast.first()).toBeVisible();

  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей');
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const el = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="toast"]')).find((t) =>
          (t.textContent ?? '').includes('распознано деталей'),
        );
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }),
    )
    .toBe(true);
});

test('a11y: aria-label на icon-only кнопках, aria у dialog, focus-visible с двумя контурами', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const missingLabels = await page.evaluate(() => {
    const buttons = Array.from(
      document.querySelectorAll<HTMLElement>('#viewer-toolbar button, #app-footer button, .modal-head button'),
    );
    return buttons.filter((b) => !b.getAttribute('aria-label')).map((b) => b.id || b.dataset.testid || b.className);
  });
  expect(missingLabels).toEqual([]);

  const dialogsOk = await page.evaluate(() =>
    Array.from(document.querySelectorAll('dialog')).every(
      (d) => Boolean(d.getAttribute('aria-label') || d.getAttribute('aria-labelledby')),
    ),
  );
  expect(dialogsOk).toBe(true);

  // Tab до первой кнопки тулбара — focus-visible должен дать outline + box-shadow
  let testid = '';
  for (let i = 0; i < 25 && testid !== 'btn-lighting'; i += 1) {
    await page.keyboard.press('Tab');
    testid = await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset?.testid ?? '');
  }
  expect(testid).toBe('btn-lighting');
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement as HTMLElement);
    return { style: cs.outlineStyle, width: cs.outlineWidth, shadow: cs.boxShadow };
  });
  expect(ring.style).not.toBe('none');
  expect(ring.width).toBe('2px');
  expect(ring.shadow).not.toBe('none');
});

test('мобильный (390px): правая панель — bottom sheet (наполовину по умолчанию), тулбар не выпадает за экран', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForModel(page);

  const panel = page.getByTestId('part-details');
  const toggle = page.getByTestId('sheet-toggle');
  await expect(toggle).toBeVisible();
  await expect(panel).toHaveClass(/snap-half/);

  await toggle.click();
  await expect(panel).toHaveClass(/snap-full/);
  await toggle.click();
  await expect(panel).toHaveClass(/snap-collapsed/);
  await toggle.click();
  await expect(panel).toHaveClass(/snap-half/);

  // свайп за ручку вверх переводит collapsed -> half
  await toggle.click(); // half -> full
  await toggle.click(); // full -> collapsed
  await expect(panel).toHaveClass(/snap-collapsed/);
  const handle = page.getByTestId('sheet-handle');
  // ждём конца CSS-перехода (transform 0.24s): boundingBox стабилен, иначе drag уйдёт в canvas
  let prevY = -1;
  await expect
    .poll(
      async () => {
        const b = await handle.boundingBox();
        const y = b?.y ?? -1;
        const stable = Math.abs(y - prevY) < 1;
        prevY = y;
        return stable && y > 0;
      },
      { timeout: 3000 },
    )
    .toBe(true);
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2, box!.y - 120, { steps: 5 });
  await page.mouse.up();
  await expect(panel).toHaveClass(/snap-half/);

  // страница не имеет горизонтального переполнения, AR-кнопка доступна
  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflowX).toBeLessThanOrEqual(0);
  await expect(page.getByTestId('btn-ar')).toBeVisible();
});

test('desktop (>900px): bottom sheet не активируется, панель — обычная', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await expect(page.getByTestId('sheet-toggle')).not.toBeVisible();
  await expect(page.getByTestId('part-details')).not.toHaveClass(/sheet/);
});
