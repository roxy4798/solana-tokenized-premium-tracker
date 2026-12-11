// Unit tests for the premium math (pure functions, no network).
// Run: npm test
import { describe, expect, it } from 'vitest';
import type { OnchainQuote, ReferenceQuote } from './api';
import {
  buildRows,
  computePremium,
  formatCompactUsd,
  formatPct,
  formatUsd,
  riskFlags,
  thresholdBreached,
} from './premium';
import { TRACKED_ASSETS } from './registry';

describe('computePremium', () => {
  it('computes (onchain - reference) / reference * 100', () => {
    expect(computePremium(105, 100)).toBeCloseTo(5);
    expect(computePremium(98, 100)).toBeCloseTo(-2);
    expect(computePremium(100, 100)).toBe(0);
  });
  it('returns null for invalid inputs', () => {
    expect(computePremium(0, 100)).toBeNull();
    expect(computePremium(100, 0)).toBeNull();
    expect(computePremium(NaN, 100)).toBeNull();
    expect(computePremium(100, -5)).toBeNull();
  });
});

describe('thresholdBreached', () => {
  it('flags above / below / inside', () => {
    expect(thresholdBreached(2.5, 2, -2)).toBe('above');
    expect(thresholdBreached(-2.5, 2, -2)).toBe('below');
    expect(thresholdBreached(1.5, 2, -2)).toBeNull();
    expect(thresholdBreached(null, 2, -2)).toBeNull();
  });
  it('is inclusive at the boundary', () => {
    expect(thresholdBreached(2, 2, -2)).toBe('above');
    expect(thresholdBreached(-2, 2, -2)).toBe('below');
  });
});

describe('riskFlags', () => {
  const onchain = {
    solanaAddress: 'x',
    priceUsd: 100,
    volume24hUsd: 500_000,
    reserveUsd: 1_000_000,
    fdvUsd: 10_000_000,
    topPools: [],
    fetchedAt: new Date().toISOString(),
    source: 'GeckoTerminal',
  } satisfies OnchainQuote;
  const reference = {
    coinId: 'apple-xstock',
    priceUsd: 100,
    volume24hUsd: 1_000_000,
    marketCapUsd: 10_000_000,
    change24hPct: 0.5,
    lastUpdated: new Date().toISOString(),
    source: 'CoinGecko /coins/markets',
  } satisfies ReferenceQuote;

  it('is quiet for a healthy asset', () => {
    expect(
      riskFlags(0.3, onchain, reference, new Date().toISOString()),
    ).toEqual([]);
  });
  it('flags extreme premium and thin liquidity', () => {
    const flags = riskFlags(
      7,
      { ...onchain, reserveUsd: 50_000, volume24hUsd: 5_000 },
      reference,
      new Date().toISOString(),
    );
    expect(flags.join(' ')).toMatch(/Extreme premium/);
    expect(flags.join(' ')).toMatch(/Thin liquidity/);
    expect(flags.join(' ')).toMatch(/low 24h onchain volume/);
  });
  it('flags a missing price leg', () => {
    expect(riskFlags(null, null, null, new Date().toISOString())).toEqual([
      'Premium unavailable — one price leg is missing.',
    ]);
  });
});

describe('formatters', () => {
  it('formats USD / pct / compact', () => {
    expect(formatUsd(12.3456)).toBe('$12.35');
    expect(formatUsd(null)).toBe('—');
    expect(formatPct(2.5)).toBe('+2.50%');
    expect(formatPct(-1)).toBe('-1.00%');
    expect(formatCompactUsd(2_500_000)).toBe('$2.50M');
    expect(formatCompactUsd(12_000)).toBe('$12.0K');
  });
});

describe('buildRows', () => {
  it('joins reference + onchain by id / address', () => {
    const asset = TRACKED_ASSETS[0];
    const refs = new Map([
      [
        asset.coinId,
        {
          coinId: asset.coinId,
          priceUsd: 100,
          volume24hUsd: 1,
          marketCapUsd: 1,
          change24hPct: 0,
          lastUpdated: new Date().toISOString(),
          source: 'CoinGecko /coins/markets',
        } satisfies ReferenceQuote,
      ],
    ]);
    const chains = new Map([
      [
        asset.solanaAddress,
        {
          solanaAddress: asset.solanaAddress,
          priceUsd: 103,
          volume24hUsd: 1,
          reserveUsd: 1,
          fdvUsd: 1,
          topPools: [],
          fetchedAt: new Date().toISOString(),
          source: 'GeckoTerminal',
        } satisfies OnchainQuote,
      ],
    ]);
    const rows = buildRows([asset], refs, chains, new Date().toISOString());
    expect(rows).toHaveLength(1);
    expect(rows[0].premiumPct).toBeCloseTo(3);
    expect(rows[0].spreadUsd).toBeCloseTo(3);
  });
});
