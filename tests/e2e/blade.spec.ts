import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('Blade GT II: поиск, осмотр, отчёт и восстановление по ссылке', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./blade/');
  await page.getByRole('searchbox').fill('Батарея');
  await page.locator('#list').getByRole('button', { name: 'Батарея' }).click();
  await expect(page.locator('.card')).toContainText('30 А·ч');
  await page.getByText('Осмотр и заметки').click();
  await page.getByRole('checkbox').first().check();
  await page.locator('textarea').fill('Осмотр корпуса');
  await page.reload();
  await expect(page.locator('#part')).toHaveValue('battery_pack');
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await expect(page.locator('textarea')).toHaveValue('Осмотр корпуса');
  await page.locator('#part').selectOption('rear_wheel');
  await expect(page.locator('textarea')).toHaveValue('');
  const pending = page.waitForEvent('download');
  await page.getByText('Скачать отчёт по самокату').click();
  const file = await pending;
  expect(await readFile(await file.path(), 'utf8')).toContain('Осмотр корпуса');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});
test('Blade GT II: задний узел и экспорт схемы', async ({ page }) => {
  await page.goto('./blade/#part=rear_wheel&view=3d');
  await expect(page.locator('#scene canvas')).toBeVisible();
  await expect(page.locator('#part option')).toHaveCount(6);
  await page.locator('[data-action=animate]').click();
  await expect(page.locator('#player output')).toHaveText('0 %');
  await page.locator('[data-action=all]').click();
  await expect(page.locator('#part option')).toHaveCount(15);
  await page.locator('#part').selectOption('deck');
  await page.locator('#direction').selectOption('vertical');
  await page.reload();
  await expect(page.locator('#direction')).toHaveValue('vertical');
  await expect(page.locator('#scene canvas')).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByText('Экспорт схемы в GLB').click();
  const file = await pending;
  const data = await readFile(await file.path());
  expect(data.toString('ascii', 0, 4)).toBe('glTF');
  expect(data.readUInt32LE(8)).toBe(data.length);
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  expect(json.nodes.map((n: { name: string }) => n.name)).toEqual(
    expect.arrayContaining(['rear_wheel', 'front_wheel', 'battery_pack']),
  );
});

test('Blade GT II: вращаемый обзор, изоляция, фото и полный экран', async ({ page }) => {
  await page.goto('./blade/');
  const scene = page.locator('#scene canvas');
  await expect(scene).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#caption h1')).toHaveText('Teverun Blade GT II');
  await page.locator('[data-action="solo"]').click();
  await expect(page.locator('#caption h1')).toHaveText('Заднее колесо');
  await page.locator('[data-action="wide"]').click();
  await expect(page.locator('aside')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('aside')).toBeVisible();
  await expect(page.locator('#caption h1')).toHaveText('Teverun Blade GT II');
  await page.locator('[data-action="photo"]').click();
  await expect(page.locator('#photo img')).toBeVisible();
  await page.locator('#photo [data-action="part:front_wheel"]').click();
  await page.locator('[data-action="model"]').click();
  await expect(scene).toBeVisible();
  await expect(page.locator('.card .heading')).toContainText('Переднее колесо');
});
