// E2E tests — Playwright. Run: npx playwright test
// The app fetches LIVE CoinGecko/GeckoTerminal data, so assertions are about
// structure and honest states, never about specific prices.
import { expect, test } from '@playwright/test';
import { setupApiShim } from '../scripts/vm-shim.mjs';

test.beforeEach(async ({ page }) => {
  await setupApiShim(page);
  await page.goto('/');
});

test('loads the tracker and shows the live premium table', async ({ page }) => {
  await expect(
    page.getByRole('heading', { name: /Premium Tracker/i }),
  ).toBeVisible();
  await expect(page.getByText(/Data by CoinGecko/i).first()).toBeVisible();
  // Table appears once live data arrives (generous timeout: free-tier APIs).
  await expect(page.locator('.asset-table tbody tr').first()).toBeVisible({
    timeout: 60_000,
  });
  const rows = await page.locator('.asset-table tbody tr').count();
  expect(rows).toBeGreaterThanOrEqual(10);
});

test('alert controls and search filter work', async ({ page }) => {
  await expect(page.locator('.asset-table tbody tr').first()).toBeVisible({
    timeout: 60_000,
  });
  const upper = page.locator('#upper');
  await expect(upper).toBeVisible();
  await upper.fill('5');
  await expect(upper).toHaveValue('5');
  const search = page.getByPlaceholder(/Search symbol or name/i);
  await search.fill('AAPLX');
  await expect(page.locator('.asset-table tbody tr')).toHaveCount(1);
  await expect(page.locator('.asset-table tbody tr').first()).toContainText(
    'AAPLX',
  );
});

test('clicking a row opens the detail panel with chart and risk sections', async ({
  page,
}) => {
  await expect(page.locator('.asset-table tbody tr').first()).toBeVisible({
    timeout: 60_000,
  });
  await page.locator('.asset-table tbody tr').first().click();
  await expect(
    page.getByRole('heading', { name: /Premium history/i }),
  ).toBeVisible();
  await expect(page.getByText(/Top Solana pools/i)).toBeVisible();
  await expect(page.getByText(/Risk warnings/i)).toBeVisible();
  await expect(page.getByText(/not investment advice/i)).toBeVisible();
});

test('disclaimer and attribution are always visible', async ({ page }) => {
  await expect(page.getByText(/not investment advice/i)).toBeVisible();
  await expect(
    page.locator('footer a[href*="coingecko.com"]').first(),
  ).toBeVisible();
});
