// Screenshot script — captures the running app (preview on :4174) with LIVE data.
// Run: node scripts/screenshots.mjs  (requires: npx playwright install chromium)
import { chromium } from 'playwright';

const BASE = process.env.SHOT_BASE_URL ?? 'http://localhost:4174';
const OUT = new URL('../screenshots/', import.meta.url).pathname;

import { setupApiShim, vmProxy } from './vm-shim.mjs';

const LAUNCH_ARGS = ['--no-sandbox', '--ignore-certificate-errors'];
const browser = await chromium.launch({
  executablePath:
    '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: LAUNCH_ARGS,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    proxy: vmProxy(),
  });
  const page = await context.newPage();
  await setupApiShim(page);
  page.on('console', (m) => {
    if (m.type() === 'error')
      console.log('[console.error]', m.text().slice(0, 200));
  });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60_000 });
  // Wait for the live table to populate (free-tier APIs can be slow).
  await page
    .locator('.asset-table tbody tr')
    .first()
    .waitFor({ timeout: 90_000 });
  await page.waitForTimeout(2500);
  const rows = await page.locator('.asset-table tbody tr').count();
  console.log(`table rows: ${rows}`);
  await page.screenshot({ path: `${OUT}01-dashboard.png` });

  // Detail panel: click the first row, wait for chart + pools, scroll it into view.
  await page.locator('.asset-table tbody tr').first().click();
  await page.getByText(/Top Solana pools/i).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await page.locator('.detail').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}02-detail.png` });

  // Alerts: tighten the upper threshold so a breach logs, then screenshot.
  await page.locator('#upper').fill('0.1');
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}03-alerts.png` });

  // Mobile layout.
  const mobCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    proxy: vmProxy(),
  });
  const mob = await mobCtx.newPage();
  await setupApiShim(mob);
  await mob.goto(BASE, { waitUntil: 'networkidle', timeout: 60_000 });
  await mob
    .locator('.asset-table tbody tr')
    .first()
    .waitFor({ timeout: 90_000 });
  await mob.waitForTimeout(2000);
  await mob.screenshot({ path: `${OUT}04-mobile.png` });
  console.log('screenshots done');
} finally {
  await browser.close();
}
