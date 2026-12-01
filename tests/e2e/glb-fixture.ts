import { expect, type Page } from '@playwright/test';

/** Ждём, пока дефолтная модель загрузится и появятся hotspot-ы. */
export async function waitForModel(page: Page): Promise<void> {
  await expect(page.locator('.hotspot').first()).toBeAttached();
}

/**
 * Собирает минимальный валидный GLB: одна нода с треугольником, имя меша передаётся параметром.
 * Нужен, чтобы проверять загрузку локального файла без бинарных фикстур в репозитории.
 */
export function buildGlb(meshName: string): Buffer {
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
