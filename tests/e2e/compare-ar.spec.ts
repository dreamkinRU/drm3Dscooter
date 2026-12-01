import { expect, test } from '@playwright/test';
import { buildGlb, waitForModel } from './glb-fixture';

interface ViewerProbe {
  isCompareMode(): boolean;
  hasCompareModel(): boolean;
  getCompareMeshCount(): number;
  getCompareSplit(): number;
  setCompareSplit(t: number): void;
}

function viewerProbe(page: import('@playwright/test').Page): Promise<ViewerProbe> {
  return page.evaluate(() => (window as unknown as { __viewer: ViewerProbe }).__viewer);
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

  // разделитель по центру по умолчанию
  await expect(page.getByTestId('compare-divider')).toHaveCSS('left', '50%');

  // split меняется через API и отражается на divider
  await page.evaluate(() => viewerProbeLike().setCompareSplit(0.7));
  await expect(page.getByTestId('compare-divider')).toHaveCSS('left', '70%');
  // clamp: больше 0.8 не уйдёт
  await page.evaluate(() => viewerProbeLike().setCompareSplit(0.99));
  await expect(page.getByTestId('compare-divider')).toHaveCSS('left', '80%');

  function viewerProbeLike(): ViewerProbe {
    return (window as unknown as { __viewer: ViewerProbe }).__viewer;
  }
});

test('режим сравнения: загрузка модели B и выход из режима', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.getByTestId('btn-compare').click();
  await expect(page.getByTestId('compare-bar')).toBeVisible();
  expect(await viewerProbe(page).then((v) => v.hasCompareModel())).toBe(false);

  await page.locator('#compare-file-input').setInputFiles({
    name: 'scooter-b.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });

  await expect(page.getByTestId('compare-name')).toHaveText('scooter-b.glb');
  await expect(page.getByTestId('upload-status')).toContainText('Сравнение');
  expect(await viewerProbe(page).then((v) => v.hasCompareModel())).toBe(true);
  expect(await viewerProbe(page).then((v) => v.getCompareMeshCount())).toBeGreaterThanOrEqual(1);

  // выход: режим выключен, метки снова видны, модель B очищена
  await page.getByTestId('compare-exit').click();
  await expect(page.locator('#viewer-container')).not.toHaveClass(/compare-mode/);
  await expect(page.getByTestId('compare-bar')).toBeHidden();
  expect(await viewerProbe(page).then((v) => v.hasCompareModel())).toBe(false);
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
