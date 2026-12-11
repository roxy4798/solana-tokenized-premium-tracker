// VM-only network shim for Playwright scripts/tests.
// The VM's egress proxy blocks Chromium's CONNECT tunnels, so the browser
// cannot reach api.coingecko.com / api.geckoterminal.com directly. Node CAN
// (env proxy + CA bundle), so this fulfills the app's API calls from Node.
// The data is LIVE from the real APIs at runtime; the app code is unchanged
// and production browsers fetch directly. This file is dev tooling only —
// it is never imported by the app bundle.
export function vmProxy() {
  const raw = process.env.HTTPS_PROXY || process.env.https_proxy || '';
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return {
      server: `${u.protocol}//${u.host}`,
      username: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      bypass: 'localhost,127.0.0.1,::1',
    };
  } catch {
    return undefined;
  }
}

const API_HOSTS = [
  'api.coingecko.com',
  'api.geckoterminal.com',
  'quote-api.jup.ag',
  'api.mainnet-beta.solana.com',
  'mainnet.helius-rpc.com',
  'public-api.birdeye.so',
];

// Token logos (binary images).
const IMAGE_HOSTS = ['coin-images.coingecko.com'];

export async function setupApiShim(page) {
  for (const host of IMAGE_HOSTS) {
    await page.route(`https://${host}/**`, async (route) => {
      try {
        const res = await fetch(route.request().url());
        const buf = Buffer.from(await res.arrayBuffer());
        await route.fulfill({
          status: res.status,
          contentType: res.headers.get('content-type') ?? 'image/png',
          body: buf,
        });
      } catch {
        await route.abort();
      }
    });
  }
  for (const host of API_HOSTS) {
    await page.route(`https://${host}/**`, async (route) => {
      const req = route.request();
      try {
        const res = await fetch(req.url(), {
          method: req.method(),
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: req.method() === 'POST' ? req.postData() : undefined,
        });
        const body = await res.text();
        await route.fulfill({
          status: res.status,
          contentType: 'application/json',
          body,
        });
      } catch {
        await route.abort();
      }
    });
  }
  // Wallet-adapter font: non-critical, never block the page on it.
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());
}
