import { expect, test } from '@playwright/test';

test('сцена инициализируется, список деталей отображается', async ({ page }) => {
  await page.goto('/');

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  const list = page.getByTestId('parts-list');
  await expect(list).toBeVisible();
  await expect(list.locator('li')).toHaveCount(8);
});

test('выбор детали в списке открывает её описание', async ({ page }) => {
  await page.goto('/');

  const deck = page.getByTestId('parts-list').locator('li', { hasText: 'Дека' });
  await deck.click();

  const details = page.getByTestId('part-details');
  await expect(details).toContainText('Дека');
  await expect(details).toContainText('SC-DCK-01');

  // выбранный пункт подсвечен
  await expect(deck).toHaveClass(/active/);
});

test('выбор детали в списке плавно наводит камеру (fly-to, а не мгновенный прыжок)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hotspot')).toHaveCount(8);

  const deckHotspot = page.locator('.hotspot', { hasText: 'Дека' });
  const readTransform = () => deckHotspot.evaluate((el) => el.style.transform);

  const before = await readTransform();
  await page.getByTestId('parts-list').locator('li', { hasText: 'Дека' }).click();

  // середина полёта (длительность 800 мс): позиция хотспота ещё не конечная
  await page.waitForTimeout(150);
  const mid = await readTransform();
  // после окончания полёта хотспот в конечной позиции
  await page.waitForTimeout(1200);
  const after = await readTransform();

  expect(mid).not.toBe(after);
  expect(before).not.toBe(after);
  await expect(page.getByTestId('part-details')).toContainText('SC-DCK-01');
});

test('взрыв-схема: слайдер разводит детали, хотспот уезжает', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hotspot')).toHaveCount(8);

  const handlebarHotspot = page.locator('.hotspot', { hasText: 'Руль' });
  const readTransform = () => handlebarHotspot.evaluate((el) => el.style.transform);

  const before = await readTransform();
  await page.getByTestId('explode-range').fill('100');
  await page.waitForTimeout(900); // анимация ~0.6с
  const after = await readTransform();

  expect(before).not.toBe(after);

  // обратно
  await page.getByTestId('explode-range').fill('0');
  await page.waitForTimeout(900);
  const restored = await readTransform();
  expect(restored).toBe(before);
});

test('basis-транскодер для KTX2-текстур отдаётся с сайта (vendor/basis)', async ({ page }) => {
  const wasm = await page.request.get('vendor/basis/basis_transcoder.wasm');
  expect(wasm.ok()).toBe(true);
  expect((await wasm.body()).length).toBeGreaterThan(100_000);

  const js = await page.request.get('vendor/basis/basis_transcoder.js');
  expect(js.ok()).toBe(true);
  expect((await js.body()).length).toBeGreaterThan(10_000);
});
