// Records REAL footage of the running app for the demo video.
// Playwright video capture (1920x1080) while performing the demo flow.
// Run after Chromium is installed: node scripts/record-demo.mjs
// Output: video/raw/demo-capture.webm (single take, trimmed in ffmpeg step).

import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.SHOT_BASE_URL ?? 'http://localhost:4174';
const RAW = new URL('../video/raw/', import.meta.url).pathname;
mkdirSync(RAW, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

import { setupApiShim, vmProxy } from './vm-shim.mjs';

const LAUNCH_ARGS = ['--no-sandbox', '--ignore-certificate-errors'];
const browser = await chromium.launch({
  executablePath:
    '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: LAUNCH_ARGS,
});

const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  proxy: vmProxy(),
  recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } },
});
const page = await context.newPage();
await setupApiShim(page);
try {
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60_000 });
  await page
    .locator('.asset-table tbody tr')
    .first()
    .waitFor({ timeout: 90_000 });
  await sleep(6000); // dashboard establishing shot

  // Slow scroll through the table.
  await page.evaluate(() => window.scrollTo({ top: 350, behavior: 'smooth' }));
  await sleep(5000);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(3000);

  // Hover the top rows, then open the biggest premium.
  const rows = page.locator('.asset-table tbody tr');
  await rows.nth(0).hover();
  await sleep(2500);
  await rows.nth(0).click();
  await page.getByText(/Top Solana pools/i).waitFor({ timeout: 90_000 });
  await sleep(6000); // chart + pools shot

  // Scroll through the detail panel.
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'smooth' }));
  await sleep(6000);
  await page.evaluate(() => window.scrollTo({ top: 1600, behavior: 'smooth' }));
  await sleep(6000);

  // Back to top, trigger an alert by tightening the threshold.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(2000);
  await page.locator('#upper').fill('0.1');
  await sleep(5000); // alert log appears
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(4000);

  // Footer: attribution + disclaimer.
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
  );
  await sleep(5000);
  console.log('recording done');
} finally {
  await context.close();
  await browser.close();
}
