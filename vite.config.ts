/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// base соответствует пути GitHub Pages: https://dreamkinru.github.io/drm3Dscooter/
export default defineConfig({
  base: '/drm3Dscooter/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      input: { viewer: 'index.html', blade: 'blade/index.html' },
      output: {
        // three + bvh — отдельным вендорным чанком; AR-модуль и так грузится лениво из viewer/ar.ts
        manualChunks: {
          three: ['three', 'three-mesh-bvh'],
        },
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      // модули, для которых держим покрытие (цель — >=80% строк по каждому)
      include: [
        'src/state.ts',
        'src/mapping-suggest.ts',
        'src/exploded-view.ts',
        'src/clipping.ts',
        'src/archive-model.ts',
      ],
      thresholds: {
        perFile: true,
        statements: 80,
        lines: 80,
        functions: 80,
      },
    },
  },
});
