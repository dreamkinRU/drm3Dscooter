import { expect, test } from '@playwright/test';
import { buildGlb, waitForModel } from './glb-fixture';

interface ViewerProbe {
  isCompareMode(): boolean;
  hasCompareModel(): boolean;
  getCompareMeshCount(): number;
  setCompareSplit(t: number): void;
}

test('режим сравнения: split-view, разделитель, теги, скрытие меток', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const container = page.locator('#viewer-container');
  await expect(container).not.toHaveClass(/compare-mode/);
  await expect(page.getByTestId('compare-divider')).toBeHidden();

  await page.getByTestId('btn-compare').click();
  await expect(container).toHaveClass(/compare-mode/);
  await expect(page.getByTestId('compare-bar')).toBeVisible();
  await expect(page.getByTestId('compare-divider')).toBeVisible();
  await expect(page.getByTestId('compare-tag-a')).toBeVisible();
  await expect(page.getByTestId('compare-tag-b')).toBeVisible();

  // hotspot-ы скрыты в режиме сравнения
  const visibility = await page
    .locator('.hotspot')
    .first()
    .evaluate((el) => getComputedStyle(el).visibility);
  expect(visibility).toBe('hidden');

  const dividerLeft = () =>
    page.getByTestId('compare-divider').evaluate((el) => (el as HTMLElement).style.left);

  // разделитель по центру по умолчанию
  expect(await dividerLeft()).toBe('50%');

  // split меняется через API и отражается на divider
  await page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer.setCompareSplit(0.7));
  expect(await dividerLeft()).toBe('70%');
  // clamp: выше 0.8 не уйдёт
  await page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer.setCompareSplit(0.99));
  expect(await dividerLeft()).toBe('80%');
});

test('режим сравнения: загрузка модели B и выход из режима', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.getByTestId('btn-compare').click();
  await expect(page.getByTestId('compare-bar')).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer.hasCompareModel()),
  ).toBe(false);

  await page.locator('#compare-file-input').setInputFiles({
    name: 'scooter-b.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });

  await expect(page.getByTestId('compare-name')).toHaveText('scooter-b.glb');
  await expect(page.getByTestId('upload-status')).toContainText('Сравнение');
  expect(
    await page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer.hasCompareModel()),
  ).toBe(true);
  expect(
    await page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer.getCompareMeshCount()),
  ).toBeGreaterThanOrEqual(1);

  // выход: режим выключен, метки снова видны, модель B очищена
  await page.getByTestId('compare-exit').click();
  await expect(page.locator('#viewer-container')).not.toHaveClass(/compare-mode/);
  await expect(page.getByTestId('compare-bar')).toBeHidden();
  expect(
    await page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer.hasCompareModel()),
  ).toBe(false);
  const visibility = await page
    .locator('.hotspot')
    .first()
    .evaluate((el) => getComputedStyle(el).visibility);
  expect(visibility).toBe('visible');
});

test('hotkey V переключает режим сравнения', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.keyboard.press('v');
  await expect(page.locator('#viewer-container')).toHaveClass(/compare-mode/);
  await page.keyboard.press('v');
  await expect(page.locator('#viewer-container')).not.toHaveClass(/compare-mode/);
});

test('AR: без поддержки WebXR показываем понятное сообщение, а не падаем', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await expect(page.getByTestId('btn-ar')).toBeVisible();
  await page.getByTestId('btn-ar').click();
  // headless-браузер без immersive-ar -> предупреждение в статусе, кнопка не активна
  await expect(page.getByTestId('upload-status')).toContainText('AR не поддерживается');
  await expect(page.getByTestId('btn-ar')).not.toHaveClass(/active/);
  await expect(page.locator('#viewer-container')).not.toHaveClass(/ar-active/);
});

test('AR на телефоне (390px): длинная подсказка «наведите камеру» не показывается', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForModel(page);

  await page.getByTestId('btn-ar').click();
  // headless без WebXR -> предупреждение показываем, а длинную AR-подсказку — нет
  await expect(page.getByTestId('upload-status')).toContainText('AR не поддерживается');
  await expect(page.getByTestId('upload-status')).not.toContainText('наведите');
});
