import { expect, test } from '@playwright/test';

/** Ждёт, пока дефолтная модель загрузится и появятся хотспоты. */
async function waitForModel(page: import('@playwright/test').Page): Promise<void> {
  await expect(page.locator('.hotspot').first()).toBeAttached();
}

interface GlbNode {
  name: string;
  translation: [number, number, number];
  positions: number[];
}

/**
 * Минимальный валидный GLB с несколькими узлами: у каждого своя трансляция и треугольник.
 * Нужен локально (без fflate), т.к. нужны node translations.
 */
function buildMultiGlb(nodes: GlbNode[]): Buffer {
  const binParts: Buffer[] = [];
  const bufferViews: unknown[] = [];
  const accessors: unknown[] = [];
  const meshes: unknown[] = [];
  const sceneNodes: number[] = [];
  let byteOffset = 0;
  nodes.forEach((node, i) => {
    const positions = new Float32Array(node.positions);
    const bin = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
    bufferViews.push({ buffer: 0, byteOffset, byteLength: bin.length, target: 34962 });
    binParts.push(bin);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < positions.length; v += 3) {
      for (let c = 0; c < 3; c += 1) {
        min[c] = Math.min(min[c], positions[v + c]);
        max[c] = Math.max(max[c], positions[v + c]);
      }
    }
    accessors.push({
      componentType: 5126,
      count: positions.length / 3,
      type: 'VEC3',
      min,
      max,
      bufferView: i,
      byteOffset: 0,
    });
    meshes.push({ name: node.name, primitives: [{ attributes: { POSITION: i } }] });
    sceneNodes.push(i);
    byteOffset += bin.length;
  });
  const bin = Buffer.concat(binParts);
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: sceneNodes }],
    nodes: nodes.map((node, i) => ({ mesh: i, name: node.name, translation: node.translation })),
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };

  const jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const padJson = (4 - (jsonBuf.length % 4)) % 4;
  const padBin = (4 - (bin.length % 4)) % 4;
  const jsonChunkSize = 8 + jsonBuf.length + padJson;
  const binChunkSize = 8 + bin.length + padBin;
  const total = 12 + jsonChunkSize + binChunkSize;

  const out = Buffer.alloc(total);
  out.write('glTF', 0, 4, 'ascii');
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonChunkSize - 8, 12);
  out.write('JSON', 16, 4, 'ascii');
  jsonBuf.copy(out, 20);
  out.fill(0x20, 20 + jsonBuf.length, 20 + jsonBuf.length + padJson);
  out.writeUInt32LE(binChunkSize - 8, 12 + jsonChunkSize);
  out.write('BIN\0', 16 + jsonChunkSize, 4, 'ascii');
  bin.copy(out, 20 + jsonChunkSize);
  return out;
}

/** Малый треугольник вокруг локального нуля. */
const SMALL_TRI = [-0.05, 0, 0, 0.05, 0, 0, 0, 0.1, 0];
/** Большой треугольник на весь низ модели (позиционно не классифицируется). */
const BIG_TRI = [-1, 0, 0, 1, 0, 0, 0, 1, 0];

/**
 * Модель из 4 мешей с родовыми именами «mesh»: три маленьких в характерных позициях
 * (верх -> handlebar, перед-низ -> front_wheel, зад-низ -> rear_wheel) и один большой.
 */
function buildGenericMeshGlb(): Buffer {
  return buildMultiGlb([
    { name: 'mesh', translation: [0, 0.95, 0], positions: SMALL_TRI },
    { name: 'mesh', translation: [0, 0.05, 0.45], positions: SMALL_TRI },
    { name: 'mesh', translation: [0, 0.05, -0.45], positions: SMALL_TRI },
    { name: 'mesh_big', translation: [0, 0, 0], positions: BIG_TRI },
  ]);
}

test('авто-предложения: панель открывается, бейджи ~%, accept-auto назначает, undo отменяет, фильтр работает', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.locator('#model-file-input').setInputFiles({
    name: 'generic-mesh.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGenericMeshGlb(),
  });

  const status = page.getByTestId('upload-status');
  // три меша распознаны позиционно, один остался — панель редактора открыта автоматически
  await expect(status).toContainText('распознано деталей — 3');
  await expect(page.locator('#mapping-block')).toBeVisible();

  // бейджи авто-предложений: три позиционных (~70%) и один «—»
  await expect(page.getByTestId('mapping-suggest-0')).toContainText('авто ~');
  await expect(page.getByTestId('mapping-suggest-1')).toContainText('авто ~');
  await expect(page.getByTestId('mapping-suggest-2')).toContainText('авто ~');
  await expect(page.getByTestId('mapping-suggest-3')).toHaveText('—');
  // select предзаполнены suggestion
  await expect(page.locator('#mapping-list select').first()).toHaveValue('handlebar');
  await expect(page.getByTestId('mapping-counter')).toHaveText('3 из 4 назначено');

  // accept-auto: снимок -> все авто >= 60% выставлены (уже были), undo возвращает пустые
  await page.getByTestId('mapping-accept-auto').click();
  await expect(page.getByTestId('mapping-counter')).toHaveText('3 из 4 назначено');
  await expect(page.getByTestId('mapping-undo')).toBeEnabled();
  await page.getByTestId('mapping-undo').click();
  await expect(page.getByTestId('mapping-counter')).toHaveText('0 из 4 назначено');
  await expect(page.getByTestId('mapping-undo')).toBeDisabled();

  // фильтр по имени меша скрывает строки
  await page.getByTestId('mapping-filter').fill('big');
  await expect(page.locator('#mapping-list .mapping-row:visible')).toHaveCount(1);
  await page.getByTestId('mapping-filter').fill('');
  await expect(page.locator('#mapping-list .mapping-row:visible')).toHaveCount(4);

  // accept-auto -> apply
  await page.getByTestId('mapping-accept-auto').click();
  await page.getByTestId('mapping-apply').click();
  await expect(status).toContainText('распознано деталей — 3');
  await expect(page.locator('.hotspot')).toHaveCount(3);
  await expect(page.locator('#mapping-block')).toBeHidden();

  // mapping и nameStats сохранены в state
  const mappingStored = await page.evaluate(() => localStorage.getItem('drm3dscooter.mapping'));
  expect(mappingStored ?? '').toContain('generic-mesh.glb');
  expect(mappingStored ?? '').toContain('handlebar');
  const nameStats = await page.evaluate(() => localStorage.getItem('drm3dscooter.nameStats'));
  expect(nameStats ?? '').toContain('mesh');
});

test('после reload сохранённый mapping применяется автоматически', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const file = {
    name: 'generic-mesh.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGenericMeshGlb(),
  };
  await page.locator('#model-file-input').setInputFiles(file);
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 3');
  await page.getByTestId('mapping-accept-auto').click();
  await page.getByTestId('mapping-apply').click();
  await expect(page.locator('.hotspot')).toHaveCount(3);

  await page.reload();
  await waitForModel(page);
  await page.locator('#model-file-input').setInputFiles(file);
  // хотспоты появились без ручного маппинга — mapping подхвачен из localStorage
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 3');
  await expect(page.locator('.hotspot')).toHaveCount(3);
});

test('клик по мешу в 3D подсвечивает строку в редакторе деталей (click-to-identify)', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.locator('#model-file-input').setInputFiles({
    name: 'generic-mesh.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGenericMeshGlb(),
  });
  await expect(page.locator('#mapping-block')).toBeVisible();

  // клик по центру канваса — попадаем в меш (mesh_big в центре модели)
  const box = await page.getByTestId('viewer').boundingBox();
  expect(box).not.toBeNull();
  const b = box as { x: number; y: number; width: number; height: number };
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('#mapping-list .mapping-row.picked')).toHaveCount(1);
  const pickedIndex = await page.evaluate(
    () => document.querySelector('#mapping-list .mapping-row.picked select')?.getAttribute('data-mesh-index') ?? null,
  );
  expect(pickedIndex).toBe('3');
  // индикатор выбранной в 3D детали
  await expect(page.getByTestId('mapping-selected')).toContainText('#3');

  // обратная связь: кнопка «Показать в 3D» у строки подсвечивает её (и mesh) — выбираем другую строку
  await page.getByTestId('mapping-locate-1').click();
  await expect(page.locator('#mapping-list .mapping-row.picked')).toHaveCount(1);
  const relocatedIndex = await page.evaluate(
    () => document.querySelector('#mapping-list .mapping-row.picked select')?.getAttribute('data-mesh-index') ?? null,
  );
  expect(relocatedIndex).toBe('1');
  await expect(page.getByTestId('mapping-selected')).toContainText('#1');

  // после apply/закрытия панели подсветка снимается
  await page.getByTestId('mapping-accept-auto').click();
  await page.getByTestId('mapping-apply').click();
  await expect(page.locator('#mapping-block')).toBeHidden();
  await expect(page.locator('#mapping-list .mapping-row.picked')).toHaveCount(0);
  await expect(page.getByTestId('mapping-selected')).toBeHidden();
});

test('split: mesh из двух несвязных частей делится на 2 строки, подписи появляются при назначении до «Применить»', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  // один mesh «wheel_fender» = два несвязных треугольника (крыло сзади + колесо спереди)
  const twoTris = [
    -0.5, 0, 0.3, 0.5, 0, 0.3, 0, 0.4, 0.3,
    -0.5, 0, -0.3, 0.5, 0, -0.3, 0, 0.4, -0.3,
  ];
  await page.locator('#model-file-input').setInputFiles({
    name: 'merged.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildMultiGlb([{ name: 'wheel_fender', translation: [0, 0.05, 0], positions: twoTris }]),
  });

  await page.getByTestId('acc-parts-summary').click();
  await page.getByTestId('mapping-open').click();
  await expect(page.locator('#mapping-block')).toBeVisible();
  await expect(page.locator('#mapping-list .mapping-row')).toHaveCount(1);

  await page.getByTestId('mapping-split-0').click();
  await expect(page.locator('#mapping-list .mapping-row')).toHaveCount(2);
  await expect(page.locator('#mapping-list .mapping-row').first()).toContainText('_part');

  // назначаем разные детали двум частям — hotspot-подписи появляются сразу, до apply
  await page.locator('#mapping-list select').nth(0).selectOption('rear_wheel');
  await expect(page.locator('.hotspot', { hasText: 'Заднее колесо' })).toHaveCount(1);
  await page.locator('#mapping-list select').nth(1).selectOption('rear_fender');
  await expect(page.locator('.hotspot', { hasText: 'Заднее крыло' })).toHaveCount(1);

  await page.getByTestId('mapping-apply').click();
  await expect(page.locator('#mapping-block')).toBeHidden();
  await expect(page.locator('.hotspot')).toHaveCount(2);
});

test('кнопка режима редактирования: вход/выход из редактора деталей', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await expect(page.locator('#mapping-block')).toBeHidden();
  await page.getByTestId('btn-edit-parts').click();
  await expect(page.locator('#mapping-block')).toBeVisible();
  await expect(page.getByTestId('btn-edit-parts')).toHaveClass(/active/);
  await page.getByTestId('btn-edit-parts').click();
  await expect(page.locator('#mapping-block')).toBeHidden();
  await expect(page.getByTestId('btn-edit-parts')).not.toHaveClass(/active/);
});

test('merge: отмеченные чекбоксами объекты объединяются в один mesh', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const twoTris = [
    -0.5, 0, 0.3, 0.5, 0, 0.3, 0, 0.4, 0.3,
    -0.5, 0, -0.3, 0.5, 0, -0.3, 0, 0.4, -0.3,
  ];
  await page.locator('#model-file-input').setInputFiles({
    name: 'merged.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildMultiGlb([{ name: 'wheel_fender', translation: [0, 0.05, 0], positions: twoTris }]),
  });

  await page.getByTestId('acc-parts-summary').click();
  await page.getByTestId('mapping-open').click();
  await expect(page.locator('#mapping-block')).toBeVisible();
  await expect(page.locator('#mapping-list .mapping-row')).toHaveCount(1);

  // split -> 2 строки, затем объединяем обратно
  await page.getByTestId('mapping-split-0').click();
  await expect(page.locator('#mapping-list .mapping-row')).toHaveCount(2);
  await expect(page.getByTestId('mapping-merge')).toBeDisabled();
  await page.getByTestId('mapping-check-0').check();
  await expect(page.getByTestId('mapping-merge')).toBeDisabled();
  await page.getByTestId('mapping-check-1').check();
  await expect(page.getByTestId('mapping-merge')).toBeEnabled();
  await page.getByTestId('mapping-merge').click();
  await expect(page.locator('#mapping-list .mapping-row')).toHaveCount(1);
});

test('контекстное меню по строке редактора: ПКМ -> «Показать в 3D» подсвечивает строку', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await page.getByTestId('acc-parts-summary').click();
  await page.getByTestId('mapping-open').click();
  await expect(page.locator('#mapping-block')).toBeVisible();

  const row = page.locator('#mapping-list .mapping-row').nth(1);
  await row.click({ button: 'right' });
  await expect(page.locator('.ctx-menu')).toBeVisible();
  await page.locator('.ctx-menu button', { hasText: 'Показать в 3D' }).click();
  await expect(page.locator('#mapping-list .mapping-row.picked')).toHaveCount(1);
  await expect(page.locator('.ctx-menu')).toBeHidden();
});
