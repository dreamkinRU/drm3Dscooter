import { expect, test, type Page } from '@playwright/test';

/** Ждёт, пока дефолтная модель загрузится и появится хотя бы один хотспот. */
async function waitForModel(page: Page): Promise<void> {
  await expect(page.locator('.hotspot').first()).toBeAttached();
}

test('сцена инициализируется, список деталей отображается', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  const list = page.getByTestId('parts-list');
  await expect(list).toBeVisible();
  await expect(list.locator('li')).toHaveCount(8);
});

test('выбор детали в списке открывает её описание', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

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
  await waitForModel(page);
  // дефолтная модель (реальный scooter.glb): распознаны не все 8 деталей, 'Дека' есть
  await expect(page.locator('.hotspot', { hasText: 'Дека' })).toHaveCount(1);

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

test('взрыв-схема: слайдер разводит детали, хотспот уезжает и возвращается', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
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
  await expect.poll(async () => dist(await readXY(), before)).toBeGreaterThan(5);

  await page.getByTestId('explode-range').fill('0');
  await expect.poll(async () => dist(await readXY(), before)).toBeLessThan(1);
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
  // у плейсхолдера все 8 деталей; у реальной модели распознаётся часть (сейчас 5)
  const count = await page.locator('.hotspot').count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(8);
  await expect(page.locator('.hotspot', { hasText: 'Переднее колесо' })).toHaveCount(1);
});
