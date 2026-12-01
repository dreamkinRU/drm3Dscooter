import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // ретраи в CI — только как страховка от единичных SwiftShader-флейков (основные причины убраны в самих тестах)
  retries: process.env.CI ? 1 : 0,
  // В CI — 4 шарда по 1 воркеру (4 раннера × 4 vCPU, SwiftShader CPU-bound: лишние браузеры только тормозят)
  workers: process.env.CI ? 1 : undefined,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    // base из vite.config.ts учитывается и в preview.
    // 127.0.0.1 вместо localhost: детерминированный IPv4, без IPv6-мисматча.
    baseURL: 'http://127.0.0.1:4173/drm3Dscooter/',
    headless: true,
    actionTimeout: 15_000,
    // артефакты для CI-отчётов: скриншот/видео/трейс пишутся только при падении теста
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    // Софтверный WebGL (SwiftShader встроен в Chromium). На новых версиях
    // Chromium софтверный WebGL требует явного включения.
    launchOptions: {
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    // --host 127.0.0.1: vite preview иногда слушает только ::1 (IPv6),
    // из-за чего проверка готовности вечно ждёт ответа.
    command: 'npm run preview -- --port 4173 --strictPort --host 127.0.0.1',
    // Слэш на конце: без него vite preview отвечает 301-редиректом,
    // а Playwright ждёт успешный (2xx) ответ.
    url: 'http://127.0.0.1:4173/drm3Dscooter/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
