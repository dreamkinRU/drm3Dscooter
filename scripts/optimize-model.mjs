#!/usr/bin/env node
/**
 * Единая точка оптимизации GLB для веба (обёртка над gltf-transform).
 *
 * Использование:
 *   npm run optimize:model -- models/scooter.glb
 *   npm run optimize:model -- input.glb public/models/scooter.glb
 *
 * Что делает (порядок как в отчёте по конвейеру ассетов):
 *   - meshopt-сжатие геометрии (быстрое декодирование ~1 GB/s);
 *   - текстуры -> WebP до 2048px (для страйфов можно заменить на ktx2);
 *   - квантизация вершинных атрибутов.
 *
 * Требует установленный gltf-transform:
 *   npm install -g @gltf-transform/cli
 */
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const useKtx2 = argv.includes('--ktx2');
const positional = argv.filter((arg) => arg !== '--ktx2');
if (positional.length === 0) {
  console.error(
    'Использование: node scripts/optimize-model.mjs [--ktx2] <input.glb> [output.glb]\n' +
      '(если output не указан, файл оптимизируется на месте; --ktx2 — KTX2-текстуры вместо WebP)',
  );
  process.exit(1);
}

const input = positional[0];
const output = positional[1] ?? input;

const gltfArgs = [
  'optimize',
  input,
  output,
  '--compress', 'meshopt',
  '--texture-compress', useKtx2 ? 'ktx2' : 'webp',
  '--texture-size', '2048',
];

const result = spawnSync('gltf-transform', gltfArgs, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  console.error(
    'gltf-transform не найден. Установите: npm install -g @gltf-transform/cli',
  );
  process.exit(1);
}

process.exit(result.status ?? 1);
