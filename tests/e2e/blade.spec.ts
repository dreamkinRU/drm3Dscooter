import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('Blade GT II: поиск, осмотр, отчёт и восстановление по ссылке', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./blade/');
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#grip')).toHaveText('Детали (21)');
  await page.locator('#grip').click();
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

test('Blade GT II: вращаемый обзор, изоляция и фото без панели масштаба', async ({ page }) => {
  test.setTimeout(100000);
  await page.goto('./blade/');
  const scene = page.locator('#scene canvas');
  await expect(scene).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#caption h1')).toHaveText('Teverun Blade GT II');
  await page.locator('[data-action=labels]').click();
  await page.locator('[data-action="filter:main"]').click();
  await page.locator('#scene [data-part=rear_wheel]:visible').click();
  await expect(page.locator('#scene [data-part=rear_wheel]:visible')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('[data-action=return]')).toHaveCount(0);
  await page.locator('#scene [data-part=rear_wheel]:visible').click();
  await expect(page.locator('.focus3d:visible')).toHaveCount(0);
  await expect(page.locator('#caption h1')).toHaveText('Заднее колесо');
  await expect(page.locator('[data-action=wide],[data-action=plus],[data-action=minus]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('aside')).toBeVisible();
  await expect(page.locator('#caption h1')).toHaveText('Teverun Blade GT II');
  await page.locator('[data-action="model"]').click();
  await expect(page.locator('#photo img')).toBeVisible();
  await page.locator('#photo [data-part=front_wheel]:visible').click();
  await expect(page.locator('#photo [data-part=front_wheel]:visible')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('[data-action=return]')).toHaveCount(0);
  await page.locator('#photo [data-part=front_wheel]:visible').click();
  await expect(page.locator('#caption h1')).toHaveText('Переднее колесо');
  await page.locator('[data-action=return]').click();
  await expect(page.locator('#photo img')).toBeVisible();
  await page.locator('[data-action="model"]').click();
  await expect(scene).toBeVisible();
  await expect(page.locator('[data-action=camera],[data-action=photo],#feed,#xr-overlay')).toHaveCount(0);
  await expect(page.locator('#scene .focus3d:visible')).toHaveCount(4);
});

test('Blade GT II: ракурсы по фото, выбор подвески, фон и AR', async ({ page }) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./blade/#shot=tail&kit=rebound&bg=pearl');
  await expect(page.locator('#scene canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.card')).toContainText('Сменный');
  await expect(page.locator('#stage')).toHaveAttribute('data-bg', 'pearl');
  await page.locator('[data-action="kit:standard"]').click();
  await expect(page.locator('.card')).toContainText('Базовый');
  await page.locator('[data-action=views]').click();
  await page.locator('[data-action="shot:damper"]').click();
  await expect(page.locator('.card')).toContainText('Рулевой демпфер');
  await page.locator('[data-action=background]').click();
  await page.locator('[data-action="bg:sand"]').click();
  await page.reload();
  await expect(page.locator('#stage')).toHaveAttribute('data-bg', 'sand');
  await expect(page.locator('.card .heading')).toContainText('Рулевой демпфер');
  await page.locator('[data-action=ar]').click();
  await expect(page.locator('dialog .qr svg')).toBeVisible();
  await expect(page.locator('dialog a')).toHaveCount(0);
  await expect(page.locator('dialog')).toContainText('Базовая подвеска');
  const qr = await page.locator('.qr').innerHTML();
  await page.keyboard.press('Escape');
  await page.locator('[data-action="kit:rebound"]').click();
  await page.locator('[data-action=ar]').click();
  await expect(page.locator('dialog')).toContainText('REBOUND');
  expect(await page.locator('.qr').innerHTML()).not.toBe(qr);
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

test('Blade GT II: один щелчок ставит центр вращения на выбранную геометрию', async ({ page }) => {
  test.setTimeout(100000);
  await page.setViewportSize({ width: 1600, height: 940 });
  await page.goto('./blade/');
  await expect(page.locator('#scene canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#scene .focus3d:visible')).toHaveCount(0);
  await page.locator('[data-action=labels]').click();
  await page.locator('[data-action="filter:all"]').click();
  const light = page.locator('#scene [data-part=front_light]');
  await expect(light).toBeVisible({ timeout: 20000 });
  const canvas = (await page.locator('#scene canvas').boundingBox())!;
  const point = () =>
    light.evaluate((el) => {
      const dot = el.previousElementSibling!.lastElementChild!;
      return [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))].map(Math.round);
    });
  const [x, y] = await point();
  await page.mouse.click(canvas.x + x, canvas.y + y);
  await expect(light).toHaveClass(/\bon\b/);
  const center = await point();
  expect(center).toEqual([x, y]);
  const handle = page.locator('#scene [data-part=handlebar]');
  const handlePoint = () =>
    handle.evaluate((el) => el.previousElementSibling!.lastElementChild!.getAttribute('cx'));
  const before = await handlePoint();
  const row = canvas.y + canvas.height * 0.85;
  await page.mouse.move(canvas.x + canvas.width / 2, row);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width * 0.7, row, { steps: 3 });
  await page.mouse.up();
  await expect.poll(handlePoint).not.toBe(before);
  expect(await point()).toEqual(center);
  await expect(light).toHaveClass(/\bon\b/);
  const rotated = await handlePoint();
  await light.click();
  await expect(page.locator('#caption h1')).toHaveText('Фара');
  await expect(page.locator('#scene .focus3d:visible')).toHaveCount(0);
  await page.locator('[data-action=return]').click();
  await expect(light).toBeVisible();
  expect(await point()).toEqual(center);
  expect(Number(await handlePoint())).toBeCloseTo(Number(rotated), 3);
  await page.keyboard.press('r');
  await expect.poll(point).toEqual([x, y]);
});

test('Blade GT II: WebXR запрашивается одним нажатием, отказ не блокирует повтор', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', {
      value: {
        isSessionSupported: async (mode: string) => mode === 'immersive-ar',
        requestSession: async (mode: string) => {
          if (navigator.userActivation.isActive && mode === 'immersive-ar')
            document.body.dataset.ar = String(Number(document.body.dataset.ar ?? 0) + 1);
          throw new DOMException('Denied', 'NotAllowedError');
        },
      },
    });
  });
  await page.goto('./blade/#ar=1&kit=rebound');
  const ar = page.locator('button.ar-toggle');
  await expect(page.locator('#scene canvas')).toBeVisible({ timeout: 25000 });
  await expect(page.locator('dialog')).toBeHidden();
  for (const n of [1, 2]) {
    await ar.click();
    await expect(page.locator('body')).toHaveAttribute('data-ar', String(n));
    await expect(page.locator('#notice')).toContainText('разрешите доступ к камере');
    await expect(page.locator('dialog')).toBeHidden();
  }
});

for (const ios of [true, false]) {
  test.describe(ios ? 'Quick Look' : 'Scene Viewer', () => {
    test.use({ userAgent: ios ? 'iPhone Safari' : 'Android Chrome' });
    test('Blade GT II: прямая ссылка AR с выбранной подвеской', async ({ page }) => {
      await page.goto('./blade/#ar=1&view=photo&kit=rebound');
      await expect(page.locator('dialog')).toBeHidden();
      const link = page.locator('a.ar-toggle');
      if (ios) {
        await expect(link).toHaveAttribute('rel', 'ar');
        await expect(link.locator('img:first-child')).toBeVisible();
        await expect(link).toHaveAttribute('href', /blade-rebound\.usdz\?v=/);
      } else {
        await expect(link).toHaveAttribute('href', /^intent:.*blade-rebound\.glb.*mode=ar_only/);
      }
    });
  });
}

test('Blade GT II: схема сохраняет камеру и весь самокат после поворота', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./blade/#part=rear_wheel');
  const badge = page.locator('.focus3d.on');
  await expect(badge).toBeVisible({ timeout: 25000 });
  const point = () =>
    badge.evaluate((el) => {
      const dot = el.previousElementSibling!.lastElementChild!;
      return ['cx', 'cy'].map((k) => Math.round(Number(dot.getAttribute(k))));
    });
  const initial = await point();
  await page.mouse.move(170, 335);
  await page.mouse.down();
  await page.mouse.move(203, 365, { steps: 2 });
  await page.mouse.up();
  await expect.poll(point).not.toEqual(initial);
  const rotated = await point();
  await page.locator('.tab[data-action=mode1]').click();
  await expect(page.locator('#part option')).toHaveCount(21);
  await expect(page.locator('#panel')).toBeHidden();
  await page.locator('#factor').fill('0');
  await expect.poll(point).toEqual(rotated);
  await page.locator('.tab[data-action=mode0]').click();
  await expect.poll(point).toEqual(rotated);
});

test('Blade GT II: все номера, выбор, меню и память нулевого разведения', async ({ page }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./blade/');
  await expect(page.locator('#scene canvas')).toBeVisible({ timeout: 30000 });
  const marks = page.locator('#scene .focus3d:visible');
  await expect(page.locator('.rail button')).toHaveText(['Метки']);
  await expect(page.locator('#picker [data-action=views]')).toBeVisible();
  await expect(
    page.locator('[data-action=link],[data-action=more],[data-action=solo],[data-action=focus]'),
  ).toHaveCount(0);
  await page.locator('[data-action=labels]').click();
  await page.locator('[data-action="filter:all"]').click();
  await expect(marks).toHaveCount(30);
  await page.locator('[data-action=views]').click();
  await page.locator('#view-menu [data-action=side]').click();
  await page.locator('.tab[data-action=mode1]').click();
  const slider = page.locator('#factor');
  await expect(slider).toHaveValue('50');
  await slider.fill('37');
  await page.locator('[data-action=animate]').click();
  await page.locator('.tab[data-action=mode0]').click();
  await page.reload();
  await page.locator('.tab[data-action=mode1]').click();
  await expect(slider).toHaveValue('0');
  await expect(marks).toHaveCount(30, { timeout: 30000 });
  await page.locator('[data-action=animate]').click();
  await expect(slider).toHaveValue('37');
});

test('Blade GT II: фон, фильтры, границы кадра и отдельный мотор', async ({ page }) => {
  test.setTimeout(110000);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./blade/#part=front_light');
  const marks = page.locator('#scene .focus3d:visible');
  await expect(marks).toHaveText('Фара', { timeout: 30000 });
  await page.locator('#scene canvas').click({ position: { x: 140, y: 570 } });
  await expect(marks).toHaveCount(0);
  await expect(page).toHaveURL(/selected=0/);
  const filter = async (name: string) => {
    await page.locator('[data-action=labels]').click();
    await page.locator('[data-action="filter:' + name + '"]').click();
  };
  await filter('detail');
  await expect(marks).toHaveCount(8);
  await page.locator('#scene [data-part=front_wheel][data-section=motor]').click();
  await expect(page.locator('#scene [data-part=front_wheel][data-section=motor]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('[data-action=return]')).toHaveCount(0);
  await page.locator('#scene [data-part=front_wheel][data-section=motor]').click();
  await expect(page.locator('#caption h1')).toHaveText('Мотор переднего колеса');
  await expect(marks).toHaveCount(0);
  await page.locator('[data-action=return]').click();
  await filter('electric');
  await expect(marks).toHaveCount(4);
  await filter('main');
  await expect(marks).toHaveCount(4);
  await page.locator('[data-action=views]').click();
  await page.locator('[data-action="shot:damper"]').click();
  await expect.poll(() => marks.count()).toBeLessThan(4);
  await page.locator('[data-action=spin]').click();
  await expect(page.locator('[data-action=spin]')).toHaveAttribute('aria-pressed', 'true');
});

test.describe('Android AR', () => {
  test.use({ userAgent: 'Android Chrome' });
  test('Blade GT II: Scene Viewer и резервный WebXR', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'xr', {
        value: {
          isSessionSupported: async () => true,
          requestSession: async () => {
            document.body.dataset.xr = 'started';
            throw new DOMException('Denied', 'NotAllowedError');
          },
        },
      });
    });
    await page.goto('./blade/');
    await expect(page.locator('#scene canvas')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('a.ar-toggle')).toHaveAttribute('href', /^intent:.*blade\.glb/);
    await page.evaluate(() => (location.hash = 'ar=unsupported'));
    await page.locator('button.ar-toggle').click();
    await expect(page.locator('body')).toHaveAttribute('data-xr', 'started');
  });
});
