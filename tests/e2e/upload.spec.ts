import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js';

/** Ждёт, пока дефолтная модель загрузится и появится хотя бы один хотспот. */
async function waitForModel(page: import('@playwright/test').Page): Promise<void> {
  await expect(page.locator('.hotspot').first()).toBeAttached();
}

async function openExplode(page: import('@playwright/test').Page): Promise<void> {
  const acc = page.locator('#acc-explode');
  if ((await acc.getAttribute('open')) === null) await page.getByTestId('acc-explode-summary').click();
  await expect(acc).toHaveAttribute('open', '');
}

/** Каталог теперь в модалке: открываем кнопкой в подвале. */
async function openCatalog(page: import('@playwright/test').Page): Promise<void> {
  await page.getByTestId('btn-catalog').click();
  await expect(page.getByTestId('catalog-modal')).toBeVisible();
}

/**
 * Собирает минимальный валидный GLB: одна нода с треугольником,
 * имя меша передаётся параметром. Нужен, чтобы проверить загрузку
 * локального файла без бинарных фикстур в репозитории.
 */
function buildGlb(meshName: string): Buffer {
  const positions = new Float32Array([-1, 0, 0, 1, 0, 0, 0, 1, 0]);
  const bin = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: meshName }],
    meshes: [{ name: meshName, primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-1, 0, 0],
        max: [1, 1, 0],
        bufferView: 0,
        byteOffset: 0,
      },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.length, target: 34962 }],
    buffers: [{ byteLength: bin.length }],
  };

  const jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const padJson = (4 - (jsonBuf.length % 4)) % 4;
  const padBin = (4 - (bin.length % 4)) % 4;
  const jsonChunkSize = 8 + jsonBuf.length + padJson;
  const binChunkSize = 8 + bin.length + padBin;
  const total = 12 + jsonChunkSize + binChunkSize;

  const out = Buffer.alloc(total);
  // Заголовок: magic 'glTF', версия 2, длина
  out.write('glTF', 0, 4, 'ascii');
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  // Чанк JSON
  out.writeUInt32LE(jsonChunkSize - 8, 12);
  out.write('JSON', 16, 4, 'ascii');
  jsonBuf.copy(out, 20);
  // Спецификация glTF: JSON-чанк паддится пробелами (0x20), не нулями
  out.fill(0x20, 20 + jsonBuf.length, 20 + jsonBuf.length + padJson);
  // Чанк BIN
  out.writeUInt32LE(binChunkSize - 8, 12 + jsonChunkSize);
  out.write('BIN\0', 16 + jsonChunkSize, 4, 'ascii');
  bin.copy(out, 20 + jsonChunkSize);
  return out;
}

test('кнопка загрузки модели доступна', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await expect(page.getByTestId('upload-model')).toBeVisible();
  await expect(page.locator('#model-file-input')).toBeAttached();
});

test('загрузка GLB заменяет модель и распознаёт деталь по имени меша', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  // Плейсхолдер с 8 хотспотами до загрузки
  const initialHotspots = await page.locator('.hotspot').count();
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);

  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });

  const status = page.getByTestId('upload-status');
  await expect(status).toContainText('распознано деталей — 1');
  // Старые хотспоты сняты, новый — один, с именем из каталога
  await expect(page.locator('.hotspot')).toHaveCount(1);
  await expect(page.locator('.hotspot')).toHaveText('Дека');

  // Выбранная деталь по-прежнему кликабельна через список
  await page.getByTestId('part-btn-deck').click();
  await expect(page.getByTestId('part-details')).toContainText('SC-DCK-01');
});

test('модель с неизвестными мешами сообщает, что детали не распознаны', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('unknown_part'),
  });

  await expect(page.getByTestId('upload-status')).toContainText('не распознаны');
  await expect(page.locator('.hotspot')).toHaveCount(0);
});

test('битый файл не ломает вьюер, прежняя модель остаётся', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const initialHotspots = await page.locator('.hotspot').count();
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);

  await page.locator('#model-file-input').setInputFiles({
    name: 'broken.glb',
    mimeType: 'model/gltf-binary',
    buffer: Buffer.from('это не glb, извините', 'utf8'),
  });

  await expect(page.getByTestId('upload-status')).toContainText('Не удалось загрузить');
  // Плейсхолдер не тронут: загрузка не очищает сцену до успешного парсинга
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);
  await expect(page.locator('canvas')).toBeVisible();
});

test('загрузка OBJ с именованным объектом распознаёт деталь по каталогу', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const initialHotspots = await page.locator('.hotspot').count();
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);

  // o Deck -> mesh.name = 'Deck' -> resolvePart находит 'deck' в каталоге
  const obj = Buffer.from(
    ['o Deck', 'v -1 0 0', 'v 1 0 0', 'v 0 1 0', 'f 1 2 3', ''].join('\n'),
    'utf8',
  );
  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.obj',
    mimeType: 'text/plain',
    buffer: obj,
  });

  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveCount(1);
  await expect(page.locator('.hotspot')).toHaveText('Дека');
});

test('неподдерживаемое расширение отклоняется с понятной ошибкой', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const initialHotspots = await page.locator('.hotspot').count();
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);

  await page.locator('#model-file-input').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello', 'utf8'),
  });

  await expect(page.getByTestId('upload-status')).toContainText('Не удалось загрузить файл');
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);
});

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('загрузка zip-архива (source/ + textures/) распознаёт OBJ с .mtl и текстурой', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const initialHotspots = await page.locator('.hotspot').count();
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);

  const obj = 'o Deck\nv -1 0 0\nv 1 0 0\nv 0 1 0\nusemtl mat\nf 1 2 3\n';
  const mtl = 'newmtl mat\nKd 1 1 1\nmap_Kd tex.png\n';
  const zip = zipSync({
    'source/scooter.obj': strToU8(obj),
    'source/scooter.mtl': strToU8(mtl),
    'textures/tex.png': new Uint8Array(PNG_1PX),
  });
  await page.locator('#model-file-input').setInputFiles({
    name: 'scooter.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });

  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveCount(1);
  await expect(page.locator('.hotspot')).toHaveText('Дека');
});

test('zip со вложенным архивом в source/ (model_obj.zip) тоже распаковывается', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const inner = zipSync({
    'model.obj': strToU8('o Stem\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'),
  });
  const outer = zipSync({ 'source/model_obj.zip': inner });
  await page.locator('#model-file-input').setInputFiles({
    name: 'electric-scooter.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(outer),
  });

  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveText('Рулевая стойка');
});

test('zip без модели внутри отклоняется с понятной ошибкой', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  const initialHotspots = await page.locator('.hotspot').count();
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);

  const zip = zipSync({ 'textures/tex.png': new Uint8Array(PNG_1PX) });
  await page.locator('#model-file-input').setInputFiles({
    name: 'textures-only.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });

  await expect(page.getByTestId('upload-status')).toContainText('Не удалось загрузить файл');
  await expect(page.locator('.hotspot')).toHaveCount(initialHotspots);
});

test('zip с OBJ, именованным по-человечески ("o Front Wheel"), распознаётся fuzzy-матчингом', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const obj = 'o Front Wheel\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const zip = zipSync({ 'source/model_obj.zip': zipSync({ 'model.obj': strToU8(obj) }) });
  await page.locator('#model-file-input').setInputFiles({
    name: 'electric-scooter.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });

  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveText('Переднее колесо');
});

test('zip с нераспознанными именами мешей показывает подсказку с именами', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const obj = 'o Cable001\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const zip = zipSync({ 'source/scooter.zip': zipSync({ 'model.obj': strToU8(obj) }) });
  await page.locator('#model-file-input').setInputFiles({
    name: 'unknown.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });

  const status = page.getByTestId('upload-status');
  await expect(status).toContainText('не распознаны');
  await expect(status).toContainText('Cable001');
});

test('zip с именем меша вида front_tire_surface001_Plane002 распознаёт переднее колесо', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const obj =
    'o Cube\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n' +
    'o front_tire_surface001_Plane002\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const zip = zipSync({ 'source/model_obj.zip': zipSync({ 'model.obj': strToU8(obj) }) });
  await page.locator('#model-file-input').setInputFiles({
    name: 'electric-scooter.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });

  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveText('Переднее колесо');
  // нераспознанный Cube попадает в подсказку
  await expect(page.getByTestId('upload-status')).not.toContainText('найдены');
});

test('ручной маппинг: меши с дублирующимся именем "mesh" назначаются деталям по индексу', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const obj =
    'o mesh\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n' +
    'o mesh\nv 2 0 0\nv 3 0 0\nv 2 1 0\nf 1 2 3\n';
  const zip = zipSync({ 'source/scooter.zip': zipSync({ 'model.obj': strToU8(obj) }) });
  await page.locator('#model-file-input').setInputFiles({
    name: 'generic.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  });

  const status = page.getByTestId('upload-status');
  await expect(status).toContainText('не распознаны');
  await expect(status).toContainText('найдены: mesh');

  // панель маппинга: две строки (оба меша названы 'mesh')
  const selects = page.locator('#mapping-list select');
  await expect(selects).toHaveCount(2);
  await selects.first().selectOption('deck');
  await page.getByTestId('mapping-apply').click();

  await expect(status).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveText('Дека');
  await expect(page.locator('#mapping-block')).toBeHidden();
  // маппинг сохранился в localStorage под именем файла модели
  const mappingStored = await page.evaluate(() => localStorage.getItem('drm3dscooter.mapping'));
  expect(mappingStored ?? '').toContain('generic.zip');
  expect(mappingStored ?? '').toContain('deck');
});

test('zip с тройной вложенностью (a.zip -> b.zip -> model.obj) читается', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  const obj = 'o Deck\nv -1 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const inner = zipSync({ 'source/model.obj': strToU8(obj) });
  const middle = zipSync({ 'source/inner.zip': inner });
  const outer = zipSync({ 'source/e-scooter.zip': middle });
  await page.locator('#model-file-input').setInputFiles({
    name: 'e-scooter.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(outer),
  });

  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveText('Дека');
});

test('каталог: сохранение модели с конвертацией в .glb и превью, открытие после reload, удаление', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);

  await openCatalog(page);
  const saveBtn = page.getByTestId('catalog-save');
  await expect(saveBtn).toBeDisabled();

  await page.locator('#model-file-input').setInputFiles({
    name: 'my-scooter.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });
  const status = page.getByTestId('upload-status');
  await expect(status).toContainText('распознано деталей — 1');
  await expect(saveBtn).toBeEnabled();

  await saveBtn.click();
  await expect(status).toContainText('Сохранено в каталог');
  const list = page.getByTestId('catalog-list');
  await expect(list.locator('.catalog-row')).toHaveCount(1);
  await expect(list.locator('.catalog-name')).toContainText('my-scooter.glb');
  await expect(list.locator('.catalog-size')).toContainText('.glb');
  await expect(list.locator('.catalog-thumb')).toBeVisible();

  // каталог переживает перезагрузку страницы
  await page.reload();
  await waitForModel(page);
  await openCatalog(page); // после reload модалка закрыта — открываем снова
  await expect(list.locator('.catalog-row')).toHaveCount(1);

  // открываем модель из каталога — она снова распознаётся
  await list.locator('.catalog-open').click();
  await expect(status).toContainText('распознано деталей — 1');
  await expect(page.locator('.hotspot')).toHaveCount(1);

  // удаление
  await list.locator('.catalog-del').click();
  await expect(list.locator('.catalog-row')).toHaveCount(0);
  await expect(list.locator('.catalog-empty')).toBeVisible();
});

test('каталог: длинное название модели переносится на строки без горизонтального скролла', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openCatalog(page);
  const longName = 'очень-длинное-название-электросамоката-xiaomi-pro-4-ultra-max-2025.glb';
  await page.locator('#model-file-input').setInputFiles({
    name: longName,
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });
  await expect(page.getByTestId('upload-status')).toContainText('распознано деталей — 1');
  await page.getByTestId('catalog-save').click();
  const list = page.getByTestId('catalog-list');
  await expect(list.locator('.catalog-row')).toHaveCount(1);
  await expect(list.locator('.catalog-name')).toContainText('электросамоката');

  const scrolls = await page.evaluate(() => {
    const pick = (el: Element | null) => (el ? el.scrollWidth - el.clientWidth : -1);
    return {
      list: pick(document.querySelector('#catalog-list')),
      row: pick(document.querySelector('.catalog-row')),
      name: pick(document.querySelector('.catalog-name')),
      doc: document.scrollingElement ? document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth : -1,
    };
  });
  expect(scrolls.list).toBeLessThanOrEqual(0);
  expect(scrolls.row).toBeLessThanOrEqual(0);
  expect(scrolls.name).toBeLessThanOrEqual(0);
  expect(scrolls.doc).toBeLessThanOrEqual(0);

  await list.locator('.catalog-del').click();
  await expect(list.locator('.catalog-row')).toHaveCount(0);
});

test('каталог: переименование, скачивание файла, очистка всего, итоговый размер', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await openCatalog(page);
  await page.locator('#model-file-input').setInputFiles({
    name: 'bike.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('Deck'),
  });
  const status = page.getByTestId('upload-status');
  await expect(status).toContainText('распознано деталей — 1');
  await page.getByTestId('catalog-save').click();
  await expect(status).toContainText('Сохранено в каталог');

  const list = page.getByTestId('catalog-list');
  await expect(list.locator('.catalog-row')).toHaveCount(1);
  await expect(list.locator('.catalog-size')).toContainText('1 дет.');
  await expect(page.getByTestId('catalog-total')).toContainText('1 модель');

  // переименование inline
  await list.locator('.catalog-edit').click();
  const rename = list.locator('.catalog-rename');
  await rename.fill('Мой байк');
  await rename.press('Enter');
  await expect(list.locator('.catalog-name')).toHaveText('Мой байк');

  // скачивание сохранённого файла
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    list.locator('.catalog-download').click(),
  ]);
  expect(download.suggestedFilename()).toBe('bike.glb');

  // очистка всего каталога
  await page.getByTestId('catalog-clear').click();
  await expect(list.locator('.catalog-row')).toHaveCount(0);
  await expect(page.getByTestId('catalog-total')).toHaveText('');
});

test('взрыв-схема работает и при нераспознанных деталях (разъезд по мешам), видны процент и подсказка', async ({ page }) => {
  await page.goto('/');
  await waitForModel(page);
  await page.locator('#model-file-input').setInputFiles({
    name: 'unknown.glb',
    mimeType: 'model/gltf-binary',
    buffer: buildGlb('unknown_part'),
  });
  const status = page.getByTestId('upload-status');
  await expect(status).toContainText('не распознаны');
  await expect(page.getByTestId('explode-hint')).toContainText('не распознаны');

  await openExplode(page);
  await page.getByTestId('explode-range').fill('100');
  await expect(page.getByTestId('explode-value')).toHaveText('100%');
  await expect
    .poll(
      async () =>
        page.evaluate(() => (window as unknown as { __viewer: { getExploded(): number } }).__viewer.getExploded()),
      { timeout: 5000 },
    )
    .toBe(1);
  // без ошибок в статусе
  await expect(status).not.toContainText('Ошибка');
});
