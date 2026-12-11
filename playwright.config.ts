import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:4175',
    trace: 'on-first-retry',
    // System Chromium (/opt/meta-chromium) cannot start in this VM
    // ("Hatch WebGL domain policy is required") — use Playwright's Chromium.
    launchOptions: {
      executablePath:
        '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
      args: ['--no-sandbox'],
    },
  },
  // Set PLAYWRIGHT_NO_SERVER=1 to reuse an already-running preview
  // (e.g. http://localhost:4174) instead of starting one on :4175.
  webServer: process.env.PLAYWRIGHT_NO_SERVER
    ? undefined
    : {
        command: 'npm run preview -- --port 4175 --strictPort',
        url: 'http://localhost:4175',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
