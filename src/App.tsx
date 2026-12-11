// Solana Tokenized-Asset Premium Tracker
// Main view: live premium table + alert controls + detail panel + alert log.
// No login required. Alerts are in-app (banner + sound + log, persisted in
// localStorage); browser notifications are opt-in.

import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AssetDetail } from './components/AssetDetail';
import {
  cgAuthMode,
  fetchOnchainQuotes,
  fetchReferenceQuotes,
  heliusKey,
} from './lib/api';
import {
  type AlertEvent,
  buildRows,
  formatCompactUsd,
  formatPct,
  formatUsd,
  type PremiumRow,
  thresholdBreached,
} from './lib/premium';
import { TRACKED_ASSETS } from './lib/registry';
import { fetchWalletTrackedBalances } from './lib/solana';

const LS_UPPER = 'premium-tracker:upperPct';
const LS_LOWER = 'premium-tracker:lowerPct';
const LS_SOUND = 'premium-tracker:sound';
const LS_WATCH = 'premium-tracker:watchlist';
const LS_ALERTS = 'premium-tracker:alerts';

function readNum(key: string, fallback: number): number {
  const raw = localStorage.getItem(key);
  if (raw == null || raw === '') return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}
function readSet(key: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
function readAlerts(): AlertEvent[] {
  try {
    return JSON.parse(localStorage.getItem(LS_ALERTS) ?? '[]') as AlertEvent[];
  } catch {
    return [];
  }
}

function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    setTimeout(() => ctx.close(), 400);
  } catch {
    /* audio unavailable — visual alert still shows */
  }
}

type SortKey = 'premium' | 'symbol' | 'reserve' | 'volume';

export default function App() {
  const queryClient = useQueryClient();
  const [upperPct, setUpperPct] = useState(() => readNum(LS_UPPER, 2));
  const [lowerPct, setLowerPct] = useState(() => readNum(LS_LOWER, -2));
  const [soundOn, setSoundOn] = useState(
    () => localStorage.getItem(LS_SOUND) === '1',
  );
  const [watchlist, setWatchlist] = useState<Set<string>>(() =>
    readSet(LS_WATCH),
  );
  const [alerts, setAlerts] = useState<AlertEvent[]>(() => readAlerts());
  const [selected, setSelected] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('premium');
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const [onlyBreaches, setOnlyBreaches] = useState(false);
  const [query, setQuery] = useState('');
  const prevBreach = useRef<Map<string, boolean>>(new Map());
  const { publicKey } = useWallet();
  const { connection } = useConnection();

  useEffect(() => localStorage.setItem(LS_UPPER, String(upperPct)), [upperPct]);
  useEffect(() => localStorage.setItem(LS_LOWER, String(lowerPct)), [lowerPct]);
  useEffect(
    () => localStorage.setItem(LS_SOUND, soundOn ? '1' : '0'),
    [soundOn],
  );
  useEffect(
    () => localStorage.setItem(LS_WATCH, JSON.stringify([...watchlist])),
    [watchlist],
  );
  useEffect(
    () => localStorage.setItem(LS_ALERTS, JSON.stringify(alerts.slice(0, 50))),
    [alerts],
  );

  const rowsQ = useQuery({
    queryKey: ['premium-rows'],
    queryFn: async () => {
      const [ref, chain] = await Promise.all([
        fetchReferenceQuotes(),
        fetchOnchainQuotes(),
      ]);
      return {
        rows: buildRows(
          TRACKED_ASSETS,
          ref.quotes,
          chain.quotes,
          chain.fetchedAt,
        ),
        fetchedAt: chain.fetchedAt,
        refFetchedAt: ref.fetchedAt,
      };
    },
    staleTime: 45_000,
    refetchInterval: 60_000,
    retry: 1,
  });

  const rows = rowsQ.data?.rows ?? [];

  // Edge-triggered alerts: fire once when a symbol newly breaches a threshold.
  useEffect(() => {
    if (!rowsQ.data) return;
    const fresh: AlertEvent[] = [];
    for (const row of rowsQ.data.rows) {
      const dir = thresholdBreached(row.premiumPct, upperPct, lowerPct);
      const was = prevBreach.current.get(row.asset.symbol) ?? false;
      prevBreach.current.set(row.asset.symbol, dir != null);
      if (dir && !was && row.premiumPct != null) {
        fresh.push({
          id: `${row.asset.symbol}-${Date.now()}`,
          symbol: row.asset.symbol,
          premiumPct: row.premiumPct,
          thresholdPct: dir === 'above' ? upperPct : lowerPct,
          direction: dir,
          atIso: new Date().toISOString(),
        });
      }
    }
    if (fresh.length > 0) {
      setAlerts((prev) => [...fresh, ...prev].slice(0, 50));
      if (soundOn) beep();
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        for (const a of fresh) {
          new Notification(
            `Premium alert: ${a.symbol} ${formatPct(a.premiumPct)}`,
            {
              body: `${a.direction === 'above' ? 'Above' : 'Below'} your ${formatPct(a.thresholdPct)} threshold.`,
            },
          );
        }
      }
    }
  }, [rowsQ.data, upperPct, lowerPct, soundOn]);

  const walletQ = useQuery({
    queryKey: ['wallet-balances', publicKey?.toBase58()],
    queryFn: () =>
      fetchWalletTrackedBalances(
        publicKey?.toBase58() ?? '',
        TRACKED_ASSETS.map((a) => a.solanaAddress),
      ),
    enabled: !!publicKey,
    staleTime: 60_000,
  });

  const toggleWatch = useCallback((symbol: string) => {
    setWatchlist((prev) => {
      const next = new Set(prev);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return next;
    });
  }, []);

  const visible = useMemo(() => {
    let list = rows;
    if (onlyWatchlist) list = list.filter((r) => watchlist.has(r.asset.symbol));
    if (onlyBreaches)
      list = list.filter(
        (r) => thresholdBreached(r.premiumPct, upperPct, lowerPct) != null,
      );
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.asset.symbol.toLowerCase().includes(q) ||
          r.asset.name.toLowerCase().includes(q),
      );
    }
    const sorted = [...list];
    if (sortKey === 'premium')
      sorted.sort(
        (a, b) => Math.abs(b.premiumPct ?? 0) - Math.abs(a.premiumPct ?? 0),
      );
    else if (sortKey === 'symbol')
      sorted.sort((a, b) => a.asset.symbol.localeCompare(b.asset.symbol));
    else if (sortKey === 'reserve')
      sorted.sort(
        (a, b) => (b.onchain?.reserveUsd ?? 0) - (a.onchain?.reserveUsd ?? 0),
      );
    else
      sorted.sort(
        (a, b) =>
          (b.onchain?.volume24hUsd ?? 0) - (a.onchain?.volume24hUsd ?? 0),
      );
    return sorted;
  }, [
    rows,
    onlyWatchlist,
    onlyBreaches,
    query,
    sortKey,
    watchlist,
    upperPct,
    lowerPct,
  ]);

  const stats = useMemo(() => {
    const withPremium = rows.filter((r) => r.premiumPct != null);
    const above = withPremium.filter(
      (r) => (r.premiumPct ?? 0) >= upperPct,
    ).length;
    const below = withPremium.filter(
      (r) => (r.premiumPct ?? 0) <= lowerPct,
    ).length;
    const sorted = withPremium
      .map((r) => r.premiumPct as number)
      .sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
    return {
      total: rows.length,
      priced: withPremium.length,
      above,
      below,
      median,
    };
  }, [rows, upperPct, lowerPct]);

  const selectedRow: PremiumRow | null =
    rows.find((r) => r.asset.symbol === selected) ?? null;

  const enableNotifications = () => {
    if ('Notification' in window) void Notification.requestPermission();
  };

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Solana Tokenized-Asset Premium Tracker</h1>
          <p className="subtitle">
            Live premium / discount of tokenized stocks &amp; RWA on Solana vs
            their CoinGecko reference price. A premium is a{' '}
            <em>signal to investigate</em> — not a profit.
          </p>
        </div>
        <div className="header-actions">
          <WalletMultiButton />
          <button
            type="button"
            className="btn"
            onClick={() =>
              queryClient.invalidateQueries({ queryKey: ['premium-rows'] })
            }
            disabled={rowsQ.isFetching}
          >
            {rowsQ.isFetching ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      </header>

      <div className="attribution">
        Data by{' '}
        <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">
          CoinGecko
        </a>{' '}
        (reference prices, RWA metadata) and{' '}
        <a
          href="https://www.geckoterminal.com/"
          target="_blank"
          rel="noreferrer"
        >
          GeckoTerminal
        </a>{' '}
        (Solana onchain prices &amp; pools — CoinGecko onchain data). Execution
        quotes by{' '}
        <a href="https://jup.ag/" target="_blank" rel="noreferrer">
          Jupiter
        </a>
        . Auth mode: <strong>{cgAuthMode}</strong>
        {heliusKey
          ? ' · Helius DAS enabled'
          : ' · Helius not configured (optional)'}{' '}
        ·{' '}
        {rowsQ.data ? (
          <>
            Last fetch {new Date(rowsQ.data.fetchedAt).toLocaleTimeString()} ·
            auto-refresh every 60s · cached to respect free-tier rate limits.
          </>
        ) : (
          'Fetching live data…'
        )}
      </div>

      {publicKey && (
        <div className="wallet-panel">
          <strong>Wallet {publicKey.toBase58().slice(0, 8)}…</strong>{' '}
          {walletQ.isPending && (
            <span className="muted">checking tracked balances…</span>
          )}
          {walletQ.data && walletQ.data.length === 0 && (
            <span className="muted">
              holds none of the {TRACKED_ASSETS.length} tracked mints.
            </span>
          )}
          {walletQ.data && walletQ.data.length > 0 && (
            <span>
              holds:{' '}
              {walletQ.data
                .map((b) => {
                  const a = TRACKED_ASSETS.find(
                    (x) => x.solanaAddress === b.mint,
                  );
                  return `${a?.symbol ?? b.mint.slice(0, 6)}: ${b.uiAmount.toLocaleString()}`;
                })
                .join(' · ')}
            </span>
          )}
          <span className="muted small">
            {' '}
            · read-only, via @solana/web3.js ({connection.rpcEndpoint})
          </span>
        </div>
      )}

      <section className="controls">
        <div className="control">
          <label htmlFor="upper">Alert when premium ≥</label>
          <div className="input-row">
            <input
              id="upper"
              type="number"
              step="0.5"
              value={upperPct}
              onChange={(e) => setUpperPct(Number(e.target.value))}
            />
            <span>%</span>
          </div>
        </div>
        <div className="control">
          <label htmlFor="lower">Alert when premium ≤</label>
          <div className="input-row">
            <input
              id="lower"
              type="number"
              step="0.5"
              value={lowerPct}
              onChange={(e) => setLowerPct(Number(e.target.value))}
            />
            <span>%</span>
          </div>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={soundOn}
            onChange={(e) => setSoundOn(e.target.checked)}
          />{' '}
          Sound on alert
        </label>
        <button type="button" className="btn" onClick={enableNotifications}>
          Enable browser notifications
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={onlyWatchlist}
            onChange={(e) => setOnlyWatchlist(e.target.checked)}
          />{' '}
          Watchlist only
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={onlyBreaches}
            onChange={(e) => setOnlyBreaches(e.target.checked)}
          />{' '}
          Breaches only
        </label>
        <input
          className="search"
          placeholder="Search symbol or name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
        >
          <option value="premium">Sort: |premium| desc</option>
          <option value="symbol">Sort: symbol A–Z</option>
          <option value="reserve">Sort: reserves desc</option>
          <option value="volume">Sort: 24h volume desc</option>
        </select>
      </section>

      <section className="stats">
        <div>
          <strong>
            {stats.priced}/{stats.total}
          </strong>
          <span>assets priced</span>
        </div>
        <div>
          <strong>{stats.above}</strong>
          <span>above +{upperPct}%</span>
        </div>
        <div>
          <strong>{stats.below}</strong>
          <span>below {lowerPct}%</span>
        </div>
        <div>
          <strong>{formatPct(stats.median)}</strong>
          <span>median premium</span>
        </div>
      </section>

      {alerts.length > 0 && (
        <section className="alerts">
          <h2>
            Alert log{' '}
            <button
              type="button"
              className="btn small"
              onClick={() => setAlerts([])}
            >
              Clear
            </button>
          </h2>
          <ul>
            {alerts.slice(0, 8).map((a) => (
              <li
                key={a.id}
                className={
                  a.direction === 'above' ? 'alert-above' : 'alert-below'
                }
              >
                <strong>{a.symbol}</strong> premium {formatPct(a.premiumPct)} —{' '}
                {a.direction === 'above' ? 'above' : 'below'}{' '}
                {formatPct(a.thresholdPct)} ·{' '}
                {new Date(a.atIso).toLocaleString()}
              </li>
            ))}
          </ul>
        </section>
      )}

      {rowsQ.isPending && (
        <div className="panel-empty">
          Loading live prices from CoinGecko &amp; GeckoTerminal…
        </div>
      )}
      {rowsQ.isError && (
        <div className="panel-error">
          <strong>Could not load live prices.</strong>
          <p>
            {rowsQ.error instanceof Error
              ? rowsQ.error.message
              : 'Unknown error.'}{' '}
            No numbers on this page are estimated — please check your connection
            and press Refresh. The app retries automatically every 60 seconds.
          </p>
          <button type="button" className="btn" onClick={() => rowsQ.refetch()}>
            Retry now
          </button>
        </div>
      )}
      {rowsQ.data && (
        <main>
          <table className="asset-table">
            <thead>
              <tr>
                <th>★</th>
                <th>Asset</th>
                <th>Onchain (Solana)</th>
                <th>Reference (CoinGecko)</th>
                <th>Premium / discount</th>
                <th>24h vol (onchain)</th>
                <th>Reserves</th>
                <th>Risk</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const breach = thresholdBreached(
                  row.premiumPct,
                  upperPct,
                  lowerPct,
                );
                return (
                  <tr
                    key={row.asset.symbol}
                    className={`${selected === row.asset.symbol ? 'selected' : ''} ${breach ? 'breach' : ''}`}
                    onClick={() => setSelected(row.asset.symbol)}
                  >
                    <td>
                      <button
                        type="button"
                        className="star"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleWatch(row.asset.symbol);
                        }}
                        aria-label={`Watch ${row.asset.symbol}`}
                      >
                        {watchlist.has(row.asset.symbol) ? '★' : '☆'}
                      </button>
                    </td>
                    <td>
                      <span className="asset-cell">
                        <img src={row.asset.image} alt="" className="logo" />
                        <span>
                          <strong>{row.asset.symbol}</strong>
                          <span className="muted small"> {row.asset.name}</span>
                        </span>
                      </span>
                    </td>
                    <td>
                      {row.onchain ? formatUsd(row.onchain.priceUsd, 4) : '—'}
                    </td>
                    <td>
                      {row.reference
                        ? formatUsd(row.reference.priceUsd, 4)
                        : '—'}
                    </td>
                    <td>
                      <span
                        className={`premium ${row.premiumPct != null && row.premiumPct >= 0 ? 'pos' : 'neg'}`}
                      >
                        {formatPct(row.premiumPct)}
                      </span>
                      {breach && <span className="badge">ALERT</span>}
                    </td>
                    <td>{formatCompactUsd(row.onchain?.volume24hUsd)}</td>
                    <td>{formatCompactUsd(row.onchain?.reserveUsd)}</td>
                    <td className="risk-cell">
                      {row.risks.length > 0 ? `⚠ ${row.risks.length}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visible.length === 0 && (
            <p className="muted">No assets match the current filters.</p>
          )}
          <p className="muted small">
            Click a row for history, pools, execution check and risk details.
            Onchain price source: {rows[0]?.onchain?.source ?? '—'} · reference
            source: CoinGecko /coins/markets (category tokenized-stock) ·
            fetched{' '}
            {rowsQ.data
              ? new Date(rowsQ.data.fetchedAt).toLocaleTimeString()
              : '—'}
            .
          </p>

          {selectedRow && (
            <AssetDetail
              row={selectedRow}
              upperPct={upperPct}
              lowerPct={lowerPct}
            />
          )}
        </main>
      )}

      <footer>
        <p>
          <strong>Disclaimer:</strong> This tool shows live market data and our
          own computed premium figures. It is not investment advice. Tokenized
          stocks carry issuer, custody, market-hours and liquidity risks; a
          premium does not mean risk-free profit. Always verify prices at the
          source before any trade. No real-money trading happens in this app.
        </p>
        <p className="muted small">
          Built for the CoinGecko Long Tail hackathon (Superteam Earn, Trading
          &amp; Financial Markets track), Dec 2026. Data by{' '}
          <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">
            CoinGecko
          </a>{' '}
          ·{' '}
          <a
            href="https://www.geckoterminal.com/"
            target="_blank"
            rel="noreferrer"
          >
            GeckoTerminal
          </a>{' '}
          ·{' '}
          <a href="https://jup.ag/" target="_blank" rel="noreferrer">
            Jupiter
          </a>{' '}
          ·{' '}
          <a href="https://docs.helius.dev/" target="_blank" rel="noreferrer">
            Helius
          </a>{' '}
          (optional). Premiums, risk flags and execution gaps are computed by
          this app, not CoinGecko fields.
        </p>
      </footer>
    </div>
  );
}
