// Asset detail panel: premium history chart, top Solana pools, Jupiter
// execution quote, Solana mint facts, Helius metadata (optional), risk flags.
// Every section has its own loading / error / empty state — a failed section
// never blocks the others and never shows invented numbers.

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  birdeyeKey,
  fetchBirdeyePrice,
  fetchHeliusAsset,
  fetchJupiterQuote,
  fetchPoolOhlcv,
  fetchReferenceHistory,
  fetchRwaMeta,
  heliusKey,
} from '../lib/api';
import {
  computePremium,
  formatCompactUsd,
  formatPct,
  formatUsd,
  type PremiumRow,
} from '../lib/premium';
import { fetchMintInfo } from '../lib/solana';
import { PremiumChart, type PremiumPoint } from './PremiumChart';

function Section({
  title,
  source,
  children,
}: {
  title: string;
  source: string;
  children: React.ReactNode;
}) {
  return (
    <section className="detail-section">
      <h3>
        {title} <span className="source">· {source}</span>
      </h3>
      {children}
    </section>
  );
}

function Loading({ label }: { label: string }) {
  return <p className="muted">Loading {label}…</p>;
}
function Failed({ label, error }: { label: string; error: unknown }) {
  return (
    <p className="error-text">
      Could not load {label}:{' '}
      {error instanceof Error ? error.message : 'unknown error'}. Data shown
      elsewhere is unaffected.
    </p>
  );
}

export function AssetDetail({
  row,
  upperPct,
  lowerPct,
}: {
  row: PremiumRow;
  upperPct: number;
  lowerPct: number;
}) {
  const { asset, onchain, reference } = row;
  const topPool = onchain?.topPools?.[0];

  const historyQ = useQuery({
    queryKey: ['premium-history', asset.coinId, topPool?.address],
    queryFn: async (): Promise<PremiumPoint[]> => {
      if (!topPool) return [];
      const [ohlcv, refHist] = await Promise.all([
        fetchPoolOhlcv(topPool.address, 30),
        fetchReferenceHistory(asset.coinId, 30),
      ]);
      // Align: for each onchain daily close, take the latest reference price
      // at or before that day. Days without a reference point are skipped.
      const points: PremiumPoint[] = [];
      for (const c of ohlcv) {
        let ref: number | null = null;
        for (const r of refHist) {
          if (r.time <= c.time + 86400) ref = r.price;
          else break;
        }
        if (ref == null) continue;
        const p = computePremium(c.close, ref);
        if (p != null) points.push({ time: c.time, value: p });
      }
      return points;
    },
    enabled: !!topPool,
    staleTime: 600_000,
  });

  const mintQ = useQuery({
    queryKey: ['mint', asset.solanaAddress],
    queryFn: () => fetchMintInfo(asset.solanaAddress),
    staleTime: 600_000,
    retry: 1,
  });

  const jupiterQ = useQuery({
    queryKey: ['jupiter', asset.solanaAddress, mintQ.data?.decimals],
    queryFn: () =>
      fetchJupiterQuote(asset.solanaAddress, mintQ.data?.decimals ?? 6, 100),
    enabled: mintQ.data != null,
    staleTime: 60_000,
    retry: 1,
  });

  const heliusQ = useQuery({
    queryKey: ['helius', asset.solanaAddress],
    queryFn: () => fetchHeliusAsset(asset.solanaAddress),
    enabled: !!heliusKey,
    staleTime: 600_000,
    retry: 0,
  });

  const rwaQ = useQuery({
    queryKey: ['rwa', asset.rwaId],
    queryFn: () => fetchRwaMeta(asset.rwaId ?? ''),
    enabled: !!asset.rwaId,
    staleTime: 3_600_000,
    retry: 1,
  });

  const birdeyeQ = useQuery({
    queryKey: ['birdeye', asset.solanaAddress],
    queryFn: () => fetchBirdeyePrice(asset.solanaAddress),
    enabled: !!birdeyeKey,
    staleTime: 60_000,
    retry: 0,
  });

  const birdeyeDiff = useMemo(() => {
    if (!birdeyeQ.data || !onchain) return null;
    return computePremium(birdeyeQ.data.priceUsd, onchain.priceUsd);
  }, [birdeyeQ.data, onchain]);

  const jupiterDiff = useMemo(() => {
    if (!jupiterQ.data || !onchain) return null;
    return computePremium(jupiterQ.data.impliedPriceUsd, onchain.priceUsd);
  }, [jupiterQ.data, onchain]);

  return (
    <div className="detail">
      <div className="detail-head">
        <img src={asset.image} alt="" className="detail-logo" />
        <div>
          <h2>
            {asset.name} <span className="muted">({asset.symbol})</span>
          </h2>
          <p className="muted">
            {asset.issuer} tokenized asset · Solana mint{' '}
            <code>
              {asset.solanaAddress.slice(0, 8)}…{asset.solanaAddress.slice(-4)}
            </code>
            {rwaQ.data
              ? ` · RWA: ${rwaQ.data.name} (${rwaQ.data.assetType})`
              : ''}
          </p>
        </div>
        <div className="detail-premium">
          <span className="muted">Premium now</span>
          <strong
            className={
              row.premiumPct != null && Math.abs(row.premiumPct) >= 2
                ? 'warn'
                : ''
            }
          >
            {formatPct(row.premiumPct)}
          </strong>
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <Section
            title="Premium history — 30 days"
            source="GeckoTerminal pool OHLCV vs CoinGecko market_chart"
          >
            {historyQ.isPending && <Loading label="premium history" />}
            {historyQ.isError && (
              <Failed label="premium history" error={historyQ.error} />
            )}
            {historyQ.data && (
              <PremiumChart
                points={historyQ.data}
                upperPct={upperPct}
                lowerPct={lowerPct}
              />
            )}
            {historyQ.data && historyQ.data.length > 0 && (
              <p className="muted small">
                Daily premium = (top Solana pool close − CoinGecko reference
                close) ÷ reference close. Dashed lines are your alert thresholds
                ({formatPct(upperPct)} / {formatPct(lowerPct)}).
              </p>
            )}
          </Section>

          <Section title="Top Solana pools" source="GeckoTerminal top_pools">
            {onchain == null && (
              <p className="error-text">
                No onchain data for this asset right now.
              </p>
            )}
            {onchain?.topPools?.length === 0 && (
              <p className="muted">No top pools reported for this mint.</p>
            )}
            {onchain && onchain.topPools.length > 0 && (
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Pool</th>
                    <th>Reserves (USD)</th>
                    <th>Volume 24h (USD)</th>
                  </tr>
                </thead>
                <tbody>
                  {onchain.topPools.map((p) => (
                    <tr key={p.address}>
                      <td>{p.name}</td>
                      <td>{formatCompactUsd(p.reserveUsd)}</td>
                      <td>{formatCompactUsd(p.volume24hUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="muted small">
              Onchain price {onchain ? formatUsd(onchain.priceUsd, 4) : '—'} ·
              24h onchain volume {formatCompactUsd(onchain?.volume24hUsd)} ·
              total reserves {formatCompactUsd(onchain?.reserveUsd)} · FDV{' '}
              {formatCompactUsd(onchain?.fdvUsd)} · fetched{' '}
              {onchain?.fetchedAt
                ? new Date(onchain.fetchedAt).toLocaleTimeString()
                : '—'}{' '}
              · source: {onchain?.source ?? '—'}
            </p>
          </Section>

          <Section
            title="Execution check — what would you actually pay?"
            source="Jupiter Aggregator quote API"
          >
            {mintQ.isPending && (
              <Loading label="mint info (needed for the quote)" />
            )}
            {mintQ.isError && (
              <Failed label="Solana mint info" error={mintQ.error} />
            )}
            {mintQ.data && jupiterQ.isPending && (
              <Loading label="Jupiter quote" />
            )}
            {jupiterQ.isError && (
              <p className="muted">
                No Jupiter route for this mint right now (quote unavailable) —
                the token may not be swappable via Jupiter yet. This is not an
                error in the premium data above.
              </p>
            )}
            {jupiterQ.data && (
              <>
                <p>
                  Buying <strong>$100 of {asset.symbol} with USDC</strong> on
                  Jupiter quotes at{' '}
                  <strong>{formatUsd(jupiterQ.data.impliedPriceUsd, 4)}</strong>{' '}
                  per token (price impact{' '}
                  {jupiterQ.data.priceImpactPct.toFixed(3)}%).
                </p>
                <p>
                  vs onchain mid price {formatUsd(onchain?.priceUsd ?? null, 4)}{' '}
                  → execution gap <strong>{formatPct(jupiterDiff)}</strong>. A
                  premium that is smaller than the execution gap + fees is not
                  an executable opportunity.
                </p>
              </>
            )}
          </Section>
        </div>

        <div>
          <Section title="Reference price" source="CoinGecko /coins/markets">
            <p>
              Price <strong>{formatUsd(reference?.priceUsd ?? null, 4)}</strong>{' '}
              · 24h change {formatPct(reference?.change24hPct)} · 24h volume{' '}
              {formatCompactUsd(reference?.volume24hUsd)} · market cap{' '}
              {formatCompactUsd(reference?.marketCapUsd)}
            </p>
            <p className="muted small">
              Reference last updated:{' '}
              {reference?.lastUpdated
                ? new Date(reference.lastUpdated).toLocaleString()
                : '—'}
              . This is CoinGecko's aggregated price across venues — not a live
              stock quote.
            </p>
          </Section>

          <Section
            title="Solana mint facts"
            source="Solana RPC via @solana/web3.js"
          >
            {mintQ.isPending && <Loading label="mint info" />}
            {mintQ.isError && <Failed label="mint info" error={mintQ.error} />}
            {mintQ.data && (
              <ul className="facts">
                <li>Decimals: {mintQ.data.decimals}</li>
                <li>
                  Supply:{' '}
                  {mintQ.data.supplyUi != null
                    ? mintQ.data.supplyUi.toLocaleString()
                    : '—'}{' '}
                  tokens
                </li>
                <li>
                  Mint authority:{' '}
                  {mintQ.data.mintAuthority ? (
                    <code>{mintQ.data.mintAuthority.slice(0, 12)}…</code>
                  ) : (
                    'none (fixed supply)'
                  )}
                </li>
                <li>
                  Freeze authority:{' '}
                  {mintQ.data.freezeAuthority ? (
                    <code>{mintQ.data.freezeAuthority.slice(0, 12)}…</code>
                  ) : (
                    'none'
                  )}
                </li>
              </ul>
            )}
            <p className="muted small">
              A live mint authority means new tokens can still be minted; a live
              freeze authority means balances can be frozen by the issuer. Both
              matter for tokenized-asset risk.
            </p>
          </Section>

          <Section title="Token metadata" source="Helius DAS (optional)">
            {!heliusKey && (
              <p className="muted">
                Helius is not configured (no <code>VITE_HELIUS_API_KEY</code>).
                Set it in <code>.env</code> to enable DAS metadata here. The
                rest of the app works without it.
              </p>
            )}
            {heliusKey && heliusQ.isPending && (
              <Loading label="Helius metadata" />
            )}
            {heliusKey && heliusQ.isError && (
              <Failed label="Helius metadata" error={heliusQ.error} />
            )}
            {heliusKey && heliusQ.data && (
              <ul className="facts">
                <li>Interface: {heliusQ.data.interface}</li>
                <li>
                  Mutable:{' '}
                  {heliusQ.data.mutable == null
                    ? '—'
                    : String(heliusQ.data.mutable)}
                </li>
                <li>
                  Owner:{' '}
                  {heliusQ.data.owner ? (
                    <code>{heliusQ.data.owner.slice(0, 12)}…</code>
                  ) : (
                    '—'
                  )}
                </li>
              </ul>
            )}
          </Section>

          <Section
            title="Cross-check — independent price"
            source="Birdeye (optional)"
          >
            {!birdeyeKey && (
              <p className="muted">
                Birdeye is not configured (no <code>VITE_BIRDEYE_API_KEY</code>
                ). Set it in <code>.env</code> to cross-check the onchain price
                against a second Solana data source. CoinGecko/GeckoTerminal
                remain the primary source.
              </p>
            )}
            {birdeyeKey && birdeyeQ.isPending && (
              <Loading label="Birdeye price" />
            )}
            {birdeyeKey && birdeyeQ.data && (
              <p>
                Birdeye price{' '}
                <strong>{formatUsd(birdeyeQ.data.priceUsd, 4)}</strong> (updated{' '}
                {new Date(birdeyeQ.data.updatedAt).toLocaleTimeString()}) vs
                onchain {formatUsd(onchain?.priceUsd ?? null, 4)} → difference{' '}
                <strong>{formatPct(birdeyeDiff)}</strong>. Large differences
                mean one source is stale or the pool just moved — check the pool
                before trusting either number.
              </p>
            )}
            {birdeyeKey && !birdeyeQ.isPending && !birdeyeQ.data && (
              <p className="muted">
                Birdeye returned no price for this mint right now.
              </p>
            )}
          </Section>

          <Section
            title="Risk warnings"
            source="Computed by this app — not CoinGecko data"
          >
            {row.risks.length === 0 && (
              <p className="muted">No risk flags for this asset right now.</p>
            )}
            <ul className="risks">
              {row.risks.map((r) => (
                <li key={r}>⚠ {r}</li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
