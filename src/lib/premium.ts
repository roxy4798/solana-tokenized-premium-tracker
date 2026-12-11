// Premium math + risk flags. Pure functions — unit-tested in premium.test.ts.
// All figures here are OUR computation, not CoinGecko fields (per Builder Kit §5).
//
// Definitions:
//   premium% = (onchain Solana price - CoinGecko reference price) / reference * 100
//   reference = CoinGecko aggregated price (/coins/markets, tokenized-stock)
//   onchain   = Solana DEX price (CoinGecko onchain via SDK, or GeckoTerminal)
// A premium is NOT an arbitrage profit: thin pools, fees, price impact and
// market-hours gaps (reference is a market-hours asset; Solana trades 24/7)
// can erase it. The risk flags exist to make that visible.
import type { OnchainQuote, ReferenceQuote } from './api';
import type { TrackedAsset } from './registry';

export interface PremiumRow {
  asset: TrackedAsset;
  reference: ReferenceQuote | null;
  onchain: OnchainQuote | null;
  premiumPct: number | null;
  spreadUsd: number | null;
  risks: string[];
}

export function computePremium(
  onchainPrice: number,
  referencePrice: number,
): number | null {
  if (!Number.isFinite(onchainPrice) || !Number.isFinite(referencePrice))
    return null;
  if (onchainPrice <= 0 || referencePrice <= 0) return null;
  return ((onchainPrice - referencePrice) / referencePrice) * 100;
}

/** Risk flags for one row. Thresholds are display rules, not trading advice. */
export function riskFlags(
  premiumPct: number | null,
  onchain: OnchainQuote | null,
  reference: ReferenceQuote | null,
  fetchedAtIso: string,
): string[] {
  const risks: string[] = [];
  if (premiumPct == null) {
    risks.push('Premium unavailable — one price leg is missing.');
    return risks;
  }
  if (Math.abs(premiumPct) >= 5)
    risks.push(
      `Extreme premium ${formatPct(premiumPct)} — likely thin liquidity or stale reference, not free profit.`,
    );
  else if (Math.abs(premiumPct) >= 2)
    risks.push(
      `Elevated premium ${formatPct(premiumPct)} — check pool depth before acting.`,
    );
  const reserve = onchain?.reserveUsd ?? null;
  if (reserve != null && reserve < 100_000)
    risks.push(
      `Thin liquidity — total pool reserves only ${formatUsd(reserve)}.`,
    );
  else if (reserve != null && reserve < 500_000)
    risks.push(`Moderate liquidity — reserves ${formatUsd(reserve)}.`);
  const vol = onchain?.volume24hUsd ?? null;
  if (vol != null && vol < 10_000)
    risks.push(
      `Very low 24h onchain volume (${formatUsd(vol)}) — price can move on small trades.`,
    );
  if (reference?.lastUpdated) {
    const ageMin =
      (Date.now() - new Date(reference.lastUpdated).getTime()) / 60_000;
    if (ageMin > 30)
      risks.push(
        `Reference price is ${Math.round(ageMin)} min old — market may be closed.`,
      );
  }
  const fetchAgeMin = (Date.now() - new Date(fetchedAtIso).getTime()) / 60_000;
  if (fetchAgeMin > 10) risks.push('Onchain data is stale — refresh the page.');
  return risks;
}

export function buildRows(
  assets: TrackedAsset[],
  refs: Map<string, ReferenceQuote>,
  chains: Map<string, OnchainQuote>,
  fetchedAtIso: string,
): PremiumRow[] {
  return assets.map((asset) => {
    const reference = refs.get(asset.coinId) ?? null;
    const onchain = chains.get(asset.solanaAddress) ?? null;
    const premiumPct =
      reference && onchain
        ? computePremium(onchain.priceUsd, reference.priceUsd)
        : null;
    const spreadUsd =
      reference && onchain ? onchain.priceUsd - reference.priceUsd : null;
    return {
      asset,
      reference,
      onchain,
      premiumPct,
      spreadUsd,
      risks: riskFlags(premiumPct, onchain, reference, fetchedAtIso),
    };
  });
}

export type AlertDirection = 'above' | 'below';
export interface AlertEvent {
  id: string;
  symbol: string;
  premiumPct: number;
  thresholdPct: number;
  direction: AlertDirection;
  atIso: string;
}

/** True when the premium just crossed a user threshold (edge-triggered by caller). */
export function thresholdBreached(
  premiumPct: number | null,
  upperPct: number,
  lowerPct: number,
): AlertDirection | null {
  if (premiumPct == null) return null;
  if (premiumPct >= upperPct) return 'above';
  if (premiumPct <= lowerPct) return 'below';
  return null;
}

export function formatUsd(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return (
    '$' +
    n.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}

export function formatPct(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

export function formatCompactUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return formatUsd(n);
}
