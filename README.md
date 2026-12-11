# Solana Tokenized-Asset Premium Tracker

Live premium / discount of tokenized stocks & RWA on Solana versus their
CoinGecko reference price — with user-set alerts, a 30-day premium chart, pool
liquidity, an execution-cost check, and risk warnings. Built for the
**CoinGecko Long Tail hackathon** (Superteam Earn, **Trading & Financial
Markets** track), Dec 2026.

> **A premium is a signal to investigate — not a profit.** Thin pools, fees,
> price impact and market-hours gaps can erase it. This app makes the risk
> visible instead of hiding it. Showing a profit is not the point; showing
> correct numbers and visible risk is.

![Dashboard](screenshots/01-dashboard.png)
![Asset detail](screenshots/02-detail.png)

## What it does

1. **Live premium table** — 15 tokenized stocks / RWA on Solana (xStocks and
   Ondo: AAPL, NVDA, TSLA, GOOGL, MSTR, CRCL, SPACEX, ANTHROPIC, INTC, …).
   Each row shows the Solana onchain price, the CoinGecko reference price, the
   premium/discount %, 24h onchain volume, pool reserves, and risk flags.
2. **Asset detail** — 30-day premium history chart (TradingView Lightweight
   Charts), top Solana pools, a Jupiter execution quote for $100 USDC
   (what you would _actually_ pay, incl. price impact), Solana mint facts
   (decimals, supply, mint/freeze authority), an optional Birdeye price
   cross-check, optional Helius DAS metadata, and risk warnings.
3. **Alerts, no login** — set your own premium thresholds (default ≥ +2% /
   ≤ −2%). Breaches are logged in-app, can play a sound, and can send a
   browser notification (opt-in). Thresholds, watchlist and alert log persist
   in `localStorage`.
4. **Wallet (optional, read-only)** — connect Phantom / Solflare to see which
   tracked mints the wallet holds. No transaction is ever created or signed.

Every number shows its **source, unit (USD / %) and update time**. If an API
fails, the panel shows an honest error — never an invented number. There is
**no mock data** anywhere in the production path.

## Quick start

```bash
npm ci
npm run dev        # http://localhost:5173
```

Production build:

```bash
npm run build      # outputs dist/
npm run preview    # serves dist/ on http://localhost:4173
```

Tests:

```bash
npm test           # Vitest unit tests (premium math, risk flags)
npm run test:e2e   # Playwright E2E (needs: npx playwright install chromium)
npm run lint       # Biome check
```

## Setup

No setup is required — the app works fully **without any API key**.

Optional (copy `.env.example` to `.env`):

```bash
cp .env.example .env
```

| Variable                     | What it unlocks                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `VITE_COINGECKO_API_KEY`     | CoinGecko Demo key — higher rate limit + CoinGecko onchain endpoint (otherwise GeckoTerminal is used for Solana prices). |
| `VITE_COINGECKO_PRO_API_KEY` | Paid Pro key — uses `pro-api.coingecko.com`. Takes precedence.                                                           |
| `VITE_HELIUS_API_KEY`        | Helius DAS token-metadata panel.                                                                                         |
| `VITE_BIRDEYE_API_KEY`       | Birdeye price cross-check panel.                                                                                         |
| `VITE_SENTRY_DSN`            | Sentry error tracking (optional; app runs identically without it).                                                       |
| `VITE_SOLANA_RPC_URL`        | Solana RPC endpoint (default: public mainnet-beta).                                                                      |

**Never commit a real key.** `.env` is git-ignored; CI greps the source for
key patterns on every push.

## How CoinGecko API is used

CoinGecko is the core data source. Client: the **official TypeScript SDK**
`@coingecko/coingecko-typescript` (v9), initialised in demo mode
(`api.coingecko.com/api/v3`, header `x-cg-demo-api-key` when a key is set;
pro mode switches to `pro-api.coingecko.com`).

| Endpoint (SDK method)                                                                               | Used for                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /coins/markets?category=tokenized-stock` (`coins.markets.get`)                                 | Reference price (CoinGecko aggregated price), 24h volume, market cap, 24h change — **one call for all 15 assets**.                                                                                  |
| `GET /coins/{id}/market_chart` (`coins.marketChart.get`)                                            | Reference price history for the 30-day premium chart.                                                                                                                                               |
| `GET /rwas/list`, `GET /rwas/{id}` (`rwas.getList/getID`)                                           | RWA metadata (name, symbol, asset type) for AAPL / TSLA / NVDA.                                                                                                                                     |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` (`onchain.networks.tokens.getID`) | Solana onchain price + top pools — **only when an API key is set**.                                                                                                                                 |
| GeckoTerminal `GET /networks/solana/tokens/multi/{addresses}?include=top_pools`                     | Same CoinGecko onchain data, keyless. Keyless calls to `api.coingecko.com/onchain` return 401, so this is the fallback the official CoinGecko Agent Skill prescribes. One call covers all 15 mints. |
| GeckoTerminal `GET /networks/solana/pools/{pool}/ohlcv/day`                                         | Daily closes of the top Solana pool for the premium-history chart.                                                                                                                                  |

Premium, risk flags and the execution gap are **computed by this app, not
CoinGecko fields** (per the Builder Kit rules).

**Rate limits & caching:** a refresh costs ~2 API calls total (1 markets +
1 onchain multi). Responses are cached in `localStorage` (markets 120s,
onchain 60s, charts 10 min), in-flight requests are de-duplicated, and
TanStack Query adds stale-while-revalidate with a 60s auto-refresh. All
payloads are validated at runtime with Zod before rendering.

Verified live on 2026-12-10 (see `BUILD_REPORT.md`): `/ping` OK;
`/rwas/{id}` for apple/tesla/nvidia/microsoft/amazon/meta OK;
`/coins/markets?category=tokenized-stock` OK; `/onchain` without key → 401
(expected); GeckoTerminal token/multi/OHLCV OK; `/coins/{id}/market_chart` OK.
`/rwas/{id}/tickers` and `/rwas/{id}/market_chart` are **paid-only (401)** and
are deliberately not used.

## How Solana is used

- **Onchain data:** network id `solana` on every CoinGecko onchain /
  GeckoTerminal call; all 15 tracked assets are SPL mints on Solana
  (registry in `src/lib/registry.ts`, each address verified live via
  `/coins/{id}` `platforms.solana`).
- **Direct RPC reads** (`@solana/web3.js`): mint decimals + supply
  (`getTokenSupply`), mint/freeze authority (`getParsedAccountInfo`), and
  wallet token accounts (`getParsedTokenAccountsByOwner`) — used for the mint
  facts panel, the Jupiter quote sizing, and the optional wallet watchlist.
- **Wallet connect** (`@solana/wallet-adapter-react` + Phantom / Solflare):
  read-only balance display; the app never creates, signs or sends a
  transaction. No real-money trading, demo/paper only.
- **Execution check:** Jupiter Aggregator Quote API (`quote-api.jup.ag/v6/quote`,
  public, no key) — a $100 USDC → token quote whose implied price is compared
  with the onchain mid price.
- **Optional:** Helius DAS (`getAsset`) for token metadata; Birdeye
  (`/defi/price`) as a second Solana price source. Both are key-gated with
  graceful degradation — the app is complete without them.

**What is deliberately NOT used (and why):** no agent framework
(Mastra / LangGraph / ElizaOS) — this is a deterministic data pipeline with no
agent loop, so an agent framework would add weight and failure modes without
changing any number. No Yellowstone gRPC streaming — it needs paid provider
credentials; REST polling + caching is the demo path and is fast enough for a
60s refresh. No onchain program — the product is a read-only tracker, so
Anchor/Trident do not apply. No Raydium / Meteora SDK — pool liquidity and
volume already come live from GeckoTerminal top pools (which aggregate
Raydium, Meteora, Orca, …); re-deriving them from pool accounts would
duplicate the same numbers with extra RPC load. No shadcn-ui — the UI is
hand-rolled semantic HTML/CSS (accessible table, labels, buttons) to keep the
build small and the deadline safe.

## Skills & libraries used

| Skill / library                                                                                   | What it improved                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CoinGecko Agent Skill** (`npx skills add coingecko/skills -g -y`, `~/.agents/skills/coingecko`) | Live-docs-first rule; confirmed the keyless-`/onchain`-401 → GeckoTerminal fallback pattern and the plan table used above.                                                    |
| **CoinGecko MCP servers** (pro-api + docs MCP)                                                    | Attempted — no MCP client host (`claude` CLI) exists in this VM, so the SDK + live docs were used instead. Recorded in `BUILD_REPORT.md`.                                     |
| **Official CoinGecko SDK** `@coingecko/coingecko-typescript` v9.1.0                               | Typed client for all CoinGecko calls (markets, market_chart, rwas, onchain).                                                                                                  |
| **Solana Agent Kit** (sendaifun, evaluated)                                                       | Reference patterns for Solana integration; the tracker needs read-only RPC reads only, so `@solana/web3.js` is used directly instead of the full agent kit + LangChain stack. |
| **solana-agent-kit / solana-mcp** (evaluated)                                                     | Not installed — no MCP host in this VM; read-only needs are covered by web3.js.                                                                                               |
| **TradingView Lightweight Charts** v5.4.0                                                         | Professional premium-history chart with threshold lines (replaces any hand-rolled chart).                                                                                     |
| **Jupiter Aggregator Quote API**                                                                  | Executable-price signal: implied price + price impact for $100 USDC.                                                                                                          |
| **Helius DAS** (optional)                                                                         | Token metadata panel when a key is set.                                                                                                                                       |
| **Birdeye API** (optional)                                                                        | Independent Solana price cross-check panel when a key is set.                                                                                                                 |
| **TanStack Query** v5                                                                             | All CoinGecko fetching: stale-while-revalidate, dedupe, retry, 60s refetch.                                                                                                   |
| **Zod**                                                                                           | Runtime validation of every API payload before it reaches the UI.                                                                                                             |
| **@solana/web3.js** v3 + **@solana/wallet-adapter**                                               | Direct Solana RPC reads + read-only Phantom/Solflare connect.                                                                                                                 |
| **Vitest** + **Playwright**                                                                       | Unit tests (premium math) + E2E tests (live table, filters, detail panel).                                                                                                    |
| **Biome**                                                                                         | Lint + format (replaces ESLint/Prettier).                                                                                                                                     |
| **Sentry** (`@sentry/react`, optional DSN)                                                        | Error tracking; app runs identically without a DSN.                                                                                                                           |
| **GitHub Actions** (`.github/workflows/ci.yml`)                                                   | Lint + unit tests + build + secret grep on every push.                                                                                                                        |

Reference only (not shipped as product code): `teraus111/web3-agent-kit-solana-trading`
(trading-agent patterns), `foreztgump/apify-crypto-skill` (market-data
patterns), `solanabr/ai-kit` (Solana builder security guidance).

## Screenshots

Taken from the running app with live data (see `screenshots/`):

1. `01-dashboard.png` — live premium table with alerts and stats.
2. `02-detail.png` — asset detail: premium history chart, pools, Jupiter quote.
3. `03-alerts.png` — alert log after a threshold breach.
4. `04-mobile.png` — mobile layout.

## Demo video

`video/demo.mp4` — 1920×1080, 82.8 s, H.264 + AAC, voiceover + burned-in
subtitles. All footage is the real app running with live data (Playwright
screen capture, 2026-12-10). Narration: `video/narration.txt`; subtitles:
`video/voiceover.srt`; shot list: `video/SHOT_LIST.md`; assembly:
`scripts/assemble-video.sh` (ffmpeg). See `DEMO_SCRIPT.md` for the 3-minute
narration script the video follows.

## Project structure

```
src/
  lib/
    registry.ts    # 15 tracked assets (ids + Solana mints, verified live)
    api.ts         # CoinGecko SDK + GeckoTerminal + Jupiter + Helius + Birdeye,
                   #   localStorage cache, Zod validation
    premium.ts     # premium math + risk flags (unit-tested)
    solana.ts      # @solana/web3.js reads (mint info, wallet balances)
  components/
    PremiumChart.tsx   # Lightweight Charts premium history
    AssetDetail.tsx    # detail panel (pools, Jupiter, mint, cross-checks)
  App.tsx          # table, alerts, watchlist, stats
  main.tsx         # QueryClient + wallet providers + Sentry (optional)
tests/e2e.spec.ts  # Playwright E2E
```

## Reproducibility

Every figure on screen can be reproduced from live data: the premium is
`(onchain − reference) / reference × 100` with both legs labelled with source
and fetch time; the chart is built from GeckoTerminal daily pool closes vs
CoinGecko `market_chart` closes; the Jupiter gap is `(jupiter implied price −
onchain price) / onchain price × 100` for a $100 USDC quote. No figure is
hard-coded.

## Disclaimer

Not investment advice. Tokenized stocks carry issuer, custody, market-hours
and liquidity risks; a premium does not mean risk-free profit. Verify prices
at the source before any trade. No real-money trading happens in this app.

Data by [CoinGecko](https://www.coingecko.com/) and
[GeckoTerminal](https://www.geckoterminal.com/) (CoinGecko onchain data).
Premiums, risk flags and execution gaps are computed by this app, not
CoinGecko fields.
