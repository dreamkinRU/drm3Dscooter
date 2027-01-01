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
  await expect(page.locator('#part option')).toHaveCount(9);
  await page.locator('[data-action=animate]').click();
  await expect(page.locator('#player output')).toHaveText('0 %');
  await page.locator('[data-action=all]').click();
  await expect(page.locator('#part option')).toHaveCount(21);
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

test('Blade GT II: ракурсы по фото, выбор подвески, фон и AR', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./blade/#shot=tail&kit=rebound&bg=pearl');
  await expect(page.locator('#scene canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.card')).toContainText('Сменный');
  await expect(page.locator('#stage')).toHaveAttribute('data-bg', 'pearl');
  await page.locator('[data-action="kit:standard"]').click();
  await expect(page.locator('.card')).toContainText('Базовый');
  await page.locator('[data-action="shot:damper"]').click();
  await expect(page.locator('.card')).toContainText('Рулевой демпфер');
  await page.locator('[data-action=background]').click();
  await page.locator('[data-action="bg:sand"]').click();
  await page.reload();
  await expect(page.locator('#stage')).toHaveAttribute('data-bg', 'sand');
  await expect(page.locator('.shots .on')).toHaveText('Демпфер');
  await page.locator('[data-action=ar]').click();
  await expect(page.locator('dialog .qr svg')).toBeVisible();
  await expect(page.locator('dialog a[download]').first()).toHaveAttribute('href', /blade\.glb/);
  await page.keyboard.press('Escape');
  await page.locator('[data-action="kit:rebound"]').click();
  await page.locator('[data-action=ar]').click();
  await expect(page.locator('dialog a[download]').last()).toHaveAttribute('href', /blade-rebound\.usdz/);
  expect(errors).toEqual([]);
});

test('Blade GT II: сборки AR различаются регуляторами на обеих подвесках', async ({ request }) => {
  for (const kit of ['standard', 'rebound']) {
    const path = './blade/blade' + (kit === 'standard' ? '' : '-rebound');
    const glb = await request.get(path + '.glb');
    expect(glb.ok()).toBe(true);
    const bytes = await glb.body();
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    expect(bytes.length).toBeLessThan(10000000);
    const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    expect(json.nodes.find((n: any) => n.extras?.drmModel)?.extras.suspension).toBe(kit);
    for (const id of [
      'front_arm',
      'front_drive_arm',
      'swingarm',
      'rear_drive_arm',
      'damper',
      'tail_lamp',
      'footrest',
    ]) {
      expect(json.nodes.some((n: any) => n.name === id && n.children?.length)).toBe(true);
    }
    const lateral = (id: string) => json.nodes.find((n: any) => n.name === id && n.children)?.matrix[14];
    for (const [brake, motor] of [
      ['front_arm', 'front_drive_arm'],
      ['swingarm', 'rear_drive_arm'],
    ]) {
      expect(lateral(brake) * lateral(motor)).toBeLessThan(0);
    }
    expect(lateral('front_arm') * lateral('swingarm')).toBeLessThan(0);
    for (const id of ['rear_suspension', 'front_suspension']) {
      const group = json.nodes.find((n: any) => n.name === id && n.children?.length);
      const materials = group.children.flatMap((i: number) =>
        json.meshes[json.nodes[i].mesh].primitives.map((p: any) => json.materials[p.material].name),
      );
      expect(materials.includes('Damping dial print')).toBe(kit === 'rebound');
    }
    const usdz = await request.get(path + '.usdz');
    expect(usdz.ok()).toBe(true);
    const data = await usdz.body();
    expect(data.toString('ascii', 0, 2)).toBe('PK');
    expect(data.toString('ascii', 30, 40)).toBe('model.usda');
  }
});
