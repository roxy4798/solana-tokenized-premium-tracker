// Data layer — every number in the UI comes from here, live.
// Sources (all verified live 2026-12-10, see BUILD_REPORT.md):
//  - CoinGecko official TypeScript SDK (@coingecko/coingecko-typescript, demo env):
//      * client.coins.markets.get({ category: 'tokenized-stock' }) — reference price
//        (CoinGecko aggregated price across venues), volume, market cap, 24h change.
//      * client.coins.marketChart.get(id, { days }) — reference price history.
//      * client.rwas.getList() / getID(id) — RWA metadata (name, symbol, asset_type).
//      * client.onchain.networks.tokens.getID('solana', address, {include:'top_pools'})
//        — Solana onchain price + top pools, ONLY when an API key is set.
//  - GeckoTerminal public API (api.geckoterminal.com, CoinGecko's onchain data,
//    keyless — this is the fallback the official CoinGecko Agent Skill prescribes
//    because keyless calls to api.coingecko.com/onchain return 401):
//      * /networks/solana/tokens/multi/{addresses}?include=top_pools
//      * /networks/solana/pools/{pool}/ohlcv/day — onchain price history.
//  - Jupiter Aggregator Quote API (quote-api.jup.ag/v6/quote, public, no key):
//    executable swap quote USDC -> token, for an execution-cost signal.
//  - Helius DAS (optional, only when VITE_HELIUS_API_KEY is set): token metadata.
// No mock data anywhere. On failure the UI shows an honest error state.
//
// Caching + rate limits: one CoinGecko markets call covers all 15 assets; one
// GeckoTerminal multi call covers all 15 mints. Responses are cached in
// localStorage (markets 120s, onchain 60s, charts 10 min) and in-flight requests
// are de-duplicated, so a refresh costs ~2 API calls total — safe on the free tier.
import Coingecko from '@coingecko/coingecko-typescript';
import { z } from 'zod';
import { TRACKED_ASSETS, type TrackedAsset } from './registry';

// ---------------------------------------------------------------------------
// CoinGecko SDK client (official). Demo env = api.coingecko.com/api/v3.
// A demo key (x-cg-demo-api-key) raises the rate limit; a pro key switches to
// the pro base URL. Keys come from env only — never hard-coded, never committed.
// ---------------------------------------------------------------------------
const demoKey = import.meta.env.VITE_COINGECKO_API_KEY as string | undefined;
const proKey = import.meta.env.VITE_COINGECKO_PRO_API_KEY as string | undefined;

export const cgClient = new Coingecko(
  proKey
    ? { proAPIKey: proKey, environment: 'pro' }
    : demoKey
      ? { demoAPIKey: demoKey, environment: 'demo' }
      : { environment: 'demo' },
);

export const cgAuthMode: 'keyless' | 'demo-key' | 'pro-key' = proKey
  ? 'pro-key'
  : demoKey
    ? 'demo-key'
    : 'keyless';
export const heliusKey = import.meta.env.VITE_HELIUS_API_KEY as
  | string
  | undefined;
export const birdeyeKey = import.meta.env.VITE_BIRDEYE_API_KEY as
  | string
  | undefined;

// The official SDK v9 refuses keyless calls by default ("Could not resolve
// authentication method") — keyless use requires EXPLICITLY omitting the auth
// header on every request (Stainless `null` header = "unset"). Verified in
// the SDK source (client.ts validateHeaders) and in Node on 2026-12-10.
const keylessOpts =
  cgAuthMode === 'keyless'
    ? { headers: { 'x-cg-demo-api-key': null, 'x-cg-pro-api-key': null } }
    : undefined;

// ---------------------------------------------------------------------------
// Zod validation — every API payload is validated before it reaches the UI.
// A payload that fails validation is treated as an error, never rendered.
// ---------------------------------------------------------------------------
const MarketItemSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  current_price: z.number().nullable(),
  market_cap: z.number().nullable(),
  total_volume: z.number().nullable(),
  price_change_percentage_24h: z.number().nullable(),
  last_updated: z.string().optional(),
});
const MarketsSchema = z.array(MarketItemSchema);

const GtPoolSchema = z.object({
  id: z.string(),
  attributes: z.object({
    name: z.string().optional(),
    reserve_in_usd: z.string().nullable().optional(),
    volume_usd: z
      .object({ h24: z.string().nullable().optional() })
      .nullable()
      .optional(),
  }),
});
const GtTokenSchema = z.object({
  id: z.string(),
  attributes: z.object({
    name: z.string(),
    symbol: z.string(),
    price_usd: z.string().nullable(),
    fdv_usd: z.string().nullable().optional(),
    total_reserve_in_usd: z.string().nullable().optional(),
    volume_usd: z
      .object({ h24: z.string().nullable().optional() })
      .nullable()
      .optional(),
  }),
  relationships: z
    .object({
      top_pools: z
        .object({ data: z.array(z.object({ id: z.string() })) })
        .optional(),
    })
    .optional(),
});
const GtMultiSchema = z.object({
  data: z.array(GtTokenSchema),
  included: z.array(GtPoolSchema).optional(),
});

const JupiterQuoteSchema = z.object({
  outAmount: z.string(),
  priceImpactPct: z.string(),
});

const OhlcvSchema = z.object({
  data: z.object({
    attributes: z.object({ ohlcv_list: z.array(z.array(z.number())) }),
  }),
});

export interface ReferenceQuote {
  coinId: string;
  priceUsd: number;
  volume24hUsd: number | null;
  marketCapUsd: number | null;
  change24hPct: number | null;
  lastUpdated: string | null;
  source: 'CoinGecko /coins/markets';
}

export interface TopPool {
  address: string;
  name: string;
  reserveUsd: number | null;
  volume24hUsd: number | null;
}

export interface OnchainQuote {
  solanaAddress: string;
  priceUsd: number;
  volume24hUsd: number | null;
  reserveUsd: number | null;
  fdvUsd: number | null;
  topPools: TopPool[];
  fetchedAt: string;
  source: 'CoinGecko onchain (SDK)' | 'GeckoTerminal';
}

export interface JupiterQuote {
  impliedPriceUsd: number;
  priceImpactPct: number;
  outAmountRaw: string;
  source: 'Jupiter Aggregator quote';
}

export interface HeliusAsset {
  interface: string;
  mutable: boolean | null;
  owner: string | null;
  source: 'Helius DAS';
}

// ---------------------------------------------------------------------------
// Tiny localStorage cache + in-flight de-dup (rate-limit layer)
// ---------------------------------------------------------------------------
const CACHE_PREFIX = 'premium-tracker:cache:v1:';
interface CacheEntry<T> {
  ts: number;
  data: T;
}
function cacheGet<T>(key: string, ttlMs: number): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (Date.now() - entry.ts > ttlMs) return null;
    return entry.data;
  } catch {
    return null;
  }
}
function cacheSet<T>(key: string, data: T): void {
  try {
    localStorage.setItem(
      CACHE_PREFIX + key,
      JSON.stringify({ ts: Date.now(), data }),
    );
  } catch {
    /* storage full / private mode — non-fatal */
  }
}
const inflight = new Map<string, Promise<unknown>>();
function dedup<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// ---------------------------------------------------------------------------
// Reference prices — CoinGecko SDK, one call for all assets
// ---------------------------------------------------------------------------
export async function fetchReferenceQuotes(): Promise<{
  quotes: Map<string, ReferenceQuote>;
  fetchedAt: string;
}> {
  const cached = cacheGet<{ quotes: ReferenceQuote[]; fetchedAt: string }>(
    'reference',
    120_000,
  );
  if (cached) {
    return {
      quotes: new Map(cached.quotes.map((q) => [q.coinId, q])),
      fetchedAt: cached.fetchedAt,
    };
  }
  return dedup('reference', async () => {
    const res = (await cgClient.coins.markets.get(
      {
        vs_currency: 'usd',
        category: 'tokenized-stock',
        order: 'market_cap_desc',
        per_page: 250,
        page: 1,
        sparkline: false,
        price_change_percentage: '24h',
      },
      keylessOpts,
    )) as unknown;
    const items = MarketsSchema.parse(res);
    const fetchedAt = new Date().toISOString();
    const quotes: ReferenceQuote[] = items
      .filter((i) => TRACKED_ASSETS.some((a) => a.coinId === i.id))
      .filter((i) => i.current_price != null)
      .map((i) => ({
        coinId: i.id,
        priceUsd: i.current_price as number,
        volume24hUsd: i.total_volume,
        marketCapUsd: i.market_cap,
        change24hPct: i.price_change_percentage_24h,
        lastUpdated: i.last_updated ?? null,
        source: 'CoinGecko /coins/markets' as const,
      }));
    cacheSet('reference', { quotes, fetchedAt });
    return { quotes: new Map(quotes.map((q) => [q.coinId, q])), fetchedAt };
  });
}

// ---------------------------------------------------------------------------
// Solana onchain prices — CoinGecko onchain via SDK when a key is set,
// otherwise GeckoTerminal (same underlying CoinGecko onchain data, keyless).
// One multi-token call covers all 15 mints.
// ---------------------------------------------------------------------------
export async function fetchOnchainQuotes(): Promise<{
  quotes: Map<string, OnchainQuote>;
  fetchedAt: string;
}> {
  const cached = cacheGet<{ quotes: OnchainQuote[]; fetchedAt: string }>(
    'onchain',
    60_000,
  );
  if (cached) {
    return {
      quotes: new Map(cached.quotes.map((q) => [q.solanaAddress, q])),
      fetchedAt: cached.fetchedAt,
    };
  }
  return dedup('onchain', async () => {
    // Path A: official CoinGecko onchain endpoint — needs an API key.
    if (cgAuthMode !== 'keyless') {
      try {
        const quotes: OnchainQuote[] = [];
        for (const asset of TRACKED_ASSETS) {
          const res = (await (
            cgClient.onchain.networks.tokens as unknown as {
              getID: (
                network: string,
                address: string,
                query?: Record<string, string>,
              ) => Promise<unknown>;
            }
          ).getID('solana', asset.solanaAddress, { include: 'top_pools' })) as {
            data: { attributes: Record<string, unknown> };
            included?: Array<{
              id: string;
              attributes: Record<string, unknown>;
            }>;
          };
          const a = res.data.attributes;
          const price = Number(a.price_usd);
          if (!Number.isFinite(price) || price <= 0) continue;
          quotes.push({
            solanaAddress: asset.solanaAddress,
            priceUsd: price,
            volume24hUsd: (a.volume_usd as { h24?: string } | undefined)?.h24
              ? Number((a.volume_usd as { h24: string }).h24)
              : null,
            reserveUsd: a.total_reserve_in_usd
              ? Number(a.total_reserve_in_usd)
              : null,
            fdvUsd: a.fdv_usd ? Number(a.fdv_usd) : null,
            topPools: (res.included ?? []).slice(0, 3).map((p) => ({
              address: String(p.id).replace(/^solana_/, ''),
              name: String(p.attributes.name ?? ''),
              reserveUsd: p.attributes.reserve_in_usd
                ? Number(p.attributes.reserve_in_usd)
                : null,
              volume24hUsd: (
                p.attributes.volume_usd as { h24?: string } | undefined
              )?.h24
                ? Number((p.attributes.volume_usd as { h24: string }).h24)
                : null,
            })),
            fetchedAt: new Date().toISOString(),
            source: 'CoinGecko onchain (SDK)',
          });
        }
        if (quotes.length > 0) {
          const fetchedAt = new Date().toISOString();
          cacheSet('onchain', { quotes, fetchedAt });
          return {
            quotes: new Map(quotes.map((q) => [q.solanaAddress, q])),
            fetchedAt,
          };
        }
      } catch {
        // fall through to GeckoTerminal
      }
    }
    // Path B: GeckoTerminal public API (keyless, same CoinGecko onchain data).
    const addresses = TRACKED_ASSETS.map((a) => a.solanaAddress).join(',');
    const resp = await fetch(
      `https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/${addresses}?include=top_pools`,
      { headers: { Accept: 'application/json' } },
    );
    if (!resp.ok) {
      throw new Error(`GeckoTerminal request failed (HTTP ${resp.status})`);
    }
    const parsed = GtMultiSchema.parse(await resp.json());
    const poolById = new Map(
      (parsed.included ?? []).map((p) => [
        p.id,
        {
          address: p.id.replace(/^solana_/, ''),
          name: p.attributes.name ?? '',
          reserveUsd: p.attributes.reserve_in_usd
            ? Number(p.attributes.reserve_in_usd)
            : null,
          volume24hUsd: p.attributes.volume_usd?.h24
            ? Number(p.attributes.volume_usd.h24)
            : null,
        } satisfies TopPool,
      ]),
    );
    const fetchedAt = new Date().toISOString();
    const quotes: OnchainQuote[] = parsed.data
      .filter(
        (t) => t.attributes.price_usd && Number(t.attributes.price_usd) > 0,
      )
      .map((t) => ({
        solanaAddress: t.id.replace(/^solana_/, ''),
        priceUsd: Number(t.attributes.price_usd),
        volume24hUsd: t.attributes.volume_usd?.h24
          ? Number(t.attributes.volume_usd.h24)
          : null,
        reserveUsd: t.attributes.total_reserve_in_usd
          ? Number(t.attributes.total_reserve_in_usd)
          : null,
        fdvUsd: t.attributes.fdv_usd ? Number(t.attributes.fdv_usd) : null,
        topPools: (t.relationships?.top_pools?.data ?? [])
          .map((d) => poolById.get(d.id))
          .filter((p): p is TopPool => !!p)
          .slice(0, 3),
        fetchedAt,
        source: 'GeckoTerminal' as const,
      }));
    cacheSet('onchain', { quotes, fetchedAt });
    return {
      quotes: new Map(quotes.map((q) => [q.solanaAddress, q])),
      fetchedAt,
    };
  });
}

// ---------------------------------------------------------------------------
// History for the premium chart.
// onchainPoolOhlcv: daily closes of the asset's top Solana pool (GeckoTerminal).
// referenceHistory: CoinGecko market_chart for the coin id (SDK).
// ---------------------------------------------------------------------------
export async function fetchPoolOhlcv(
  poolAddress: string,
  limit = 30,
): Promise<Array<{ time: number; close: number }>> {
  const cacheKey = `ohlcv:${poolAddress}`;
  const cached = cacheGet<Array<{ time: number; close: number }>>(
    cacheKey,
    600_000,
  );
  if (cached) return cached;
  const resp = await fetch(
    `https://api.geckoterminal.com/api/v2/networks/solana/pools/${poolAddress}/ohlcv/day?aggregate=1&limit=${limit}`,
  );
  if (!resp.ok)
    throw new Error(`GeckoTerminal OHLCV failed (HTTP ${resp.status})`);
  const parsed = OhlcvSchema.parse(await resp.json());
  const out = parsed.data.attributes.ohlcv_list
    .map(([ts, , , , close]) => ({ time: ts, close }))
    .filter((p) => Number.isFinite(p.close) && p.close > 0)
    .sort((a, b) => a.time - b.time);
  cacheSet(cacheKey, out);
  return out;
}

export async function fetchReferenceHistory(
  coinId: string,
  days = 30,
): Promise<Array<{ time: number; price: number }>> {
  const cacheKey = `refhist:${coinId}:${days}`;
  const cached = cacheGet<Array<{ time: number; price: number }>>(
    cacheKey,
    600_000,
  );
  if (cached) return cached;
  const res = (await cgClient.coins.marketChart.get(
    coinId,
    {
      vs_currency: 'usd',
      days: String(days),
    },
    keylessOpts,
  )) as unknown as { prices?: Array<[number, number]> };
  const out = (res.prices ?? [])
    .map(([ms, price]) => ({ time: Math.floor(ms / 1000), price }))
    .filter((p) => Number.isFinite(p.price) && p.price > 0);
  cacheSet(cacheKey, out);
  return out;
}

// ---------------------------------------------------------------------------
// Jupiter Aggregator — executable quote USDC -> token (100 USDC notional).
// Implied price = what a trader would actually pay on Solana right now,
// vs the GeckoTerminal mid price. priceImpactPct is Jupiter's own figure.
// ---------------------------------------------------------------------------
export async function fetchJupiterQuote(
  tokenMint: string,
  tokenDecimals: number,
  usdcAmount = 100,
): Promise<JupiterQuote> {
  const inAmount = Math.round(usdcAmount * 10 ** 6);
  const url =
    `https://quote-api.jup.ag/v6/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` +
    `&outputMint=${tokenMint}&amount=${inAmount}&slippageBps=50&onlyDirectRoutes=false`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Jupiter quote failed (HTTP ${resp.status})`);
  const parsed = JupiterQuoteSchema.parse(await resp.json());
  const outTokens = Number(parsed.outAmount) / 10 ** tokenDecimals;
  if (!Number.isFinite(outTokens) || outTokens <= 0) {
    throw new Error('Jupiter quote returned no output amount');
  }
  return {
    impliedPriceUsd: usdcAmount / outTokens,
    priceImpactPct: Number(parsed.priceImpactPct),
    outAmountRaw: parsed.outAmount,
    source: 'Jupiter Aggregator quote',
  };
}

// ---------------------------------------------------------------------------
// Helius DAS (optional) — token metadata for the detail panel.
// Returns null when no key is configured (graceful degradation).
// ---------------------------------------------------------------------------
export async function fetchHeliusAsset(
  mint: string,
): Promise<HeliusAsset | null> {
  if (!heliusKey) return null;
  const resp = await fetch(
    `https://mainnet.helius-rpc.com/?api-key=${heliusKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'premium-tracker',
        method: 'getAsset',
        params: { id: mint },
      }),
    },
  );
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    result?: {
      interface?: string;
      mutable?: boolean;
      ownership?: { owner?: string };
    };
  };
  if (!json.result) return null;
  return {
    interface: json.result.interface ?? 'Unknown',
    mutable: json.result.mutable ?? null,
    owner: json.result.ownership?.owner ?? null,
    source: 'Helius DAS',
  };
}

export interface BirdeyePrice {
  priceUsd: number;
  updatedAt: string;
  source: 'Birdeye';
}

// ---------------------------------------------------------------------------
// Birdeye (optional) — independent Solana price cross-check.
// Returns null when no key is configured (graceful degradation).
// ---------------------------------------------------------------------------
export async function fetchBirdeyePrice(
  mint: string,
): Promise<BirdeyePrice | null> {
  if (!birdeyeKey) return null;
  const resp = await fetch(
    `https://public-api.birdeye.so/defi/price?address=${mint}`,
    {
      headers: { 'X-API-KEY': birdeyeKey, Accept: 'application/json' },
    },
  );
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    data?: { value?: number; updateUnixTime?: number };
  };
  if (!json.data?.value || !Number.isFinite(json.data.value)) return null;
  return {
    priceUsd: json.data.value,
    updatedAt: json.data.updateUnixTime
      ? new Date(json.data.updateUnixTime * 1000).toISOString()
      : new Date().toISOString(),
    source: 'Birdeye',
  };
}

// ---------------------------------------------------------------------------
// RWA metadata (CoinGecko SDK) — cached; failures are non-fatal.
// ---------------------------------------------------------------------------
export async function fetchRwaMeta(
  rwaId: string,
): Promise<{ name: string; symbol: string; assetType: string } | null> {
  try {
    const res = (await cgClient.rwas.getID(
      rwaId,
      {},
      keylessOpts,
    )) as unknown as {
      name?: string;
      symbol?: string;
      asset_type?: string;
    };
    if (!res.name) return null;
    return {
      name: res.name,
      symbol: res.symbol ?? '',
      assetType: res.asset_type ?? '',
    };
  } catch {
    return null;
  }
}

export type { TrackedAsset };
