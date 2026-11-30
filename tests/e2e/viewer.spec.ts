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
