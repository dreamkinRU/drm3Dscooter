/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// base соответствует пути GitHub Pages: https://dreamkinru.github.io/drm3Dscooter/
export default defineConfig({
  base: '/drm3Dscooter/',
  build: {
    sourcemap: true,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
