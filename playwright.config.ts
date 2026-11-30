import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: process.env.CI ? 2 : 0,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    // base из vite.config.ts учитывается и в preview
    baseURL: 'http://localhost:4173/drm3Dscooter',
    headless: true,
    actionTimeout: 15_000,
    // Софтверный WebGL (SwiftShader встроен в Chromium). На новых версиях
    // Chromium софтверный WebGL требует явного включения.
    launchOptions: {
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/drm3Dscooter',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
