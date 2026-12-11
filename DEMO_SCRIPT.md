# Demo script — Solana Tokenized-Asset Premium Tracker (≤ 3 minutes)

Target: a judge who has never seen the app. Flow: problem → live data →
action/insight → proof in numbers. All numbers on screen are live; if an API
is slow, say so and point at the loading state — never invent a figure.

## 0:00–0:25 — The problem (show the dashboard)

> "Tokenized stocks like AAPLx trade on Solana 24/7, while the stock itself
> trades market hours. So the Solana price drifts away from the reference
> price — a premium or a discount. That gap looks like free money, and usually
> it isn't: thin pools and execution costs eat it. This tracker shows the gap
> **and** the risk, live."

- App is already open on the dashboard. Point at the table: onchain price,
  reference price, premium % — all labelled with source and fetch time.
- Point at the stats strip: how many assets are priced, how many are above /
  below the alert thresholds, median premium.

## 0:25–1:10 — Live data (click the biggest premium)

- Click the top row (sorted by |premium|). The detail panel opens.
- **Premium history chart** (Lightweight Charts): "30 days of daily premium —
  onchain pool closes vs CoinGecko reference closes. The dashed lines are my
  alert thresholds."
- **Top pools**: "These are the actual Solana pools. Reserves and 24h volume —
  this is why a 6% premium on a $40k pool is not an opportunity."
- **Risk warnings**: read one out loud, e.g. thin liquidity or extreme premium.

## 1:10–2:00 — The action: execution check + alerts

- **Jupiter quote**: "I ask Jupiter what $100 USDC actually buys right now.
  The implied price vs the onchain mid price is the execution gap — if the
  premium is smaller than this gap plus fees, there is no trade."
- **Alerts**: change the upper threshold to 1% (or lower, to force a breach on
  a live row). "No login, no account — the threshold, watchlist and alert log
  live in the browser." When a breach fires, the row gets an ALERT badge and
  the alert log records symbol, premium, threshold and time.
- (Optional) Connect Phantom: "Read-only — it just shows which tracked mints
  this wallet holds. Nothing is signed."

## 2:00–2:45 — Proof in numbers

- Pick one asset and read the three numbers: onchain price + source + time,
  reference price + source + time, premium = (onchain − reference) / reference.
- "Every number here is reproducible: the formula is in the README, both legs
  are labelled, and the chart is built from GeckoTerminal daily closes versus
  CoinGecko market_chart closes."
- Point at the footer disclaimer and the 'Data by CoinGecko' attribution.

## 2:45–3:00 — Close

> "CoinGecko is the core: reference prices, RWA metadata and Solana onchain
> data via the official SDK, with GeckoTerminal as the keyless onchain path.
> The app runs with no key at all. Code, setup and screenshots are in the
> repo README."

## If something fails live

- API slow / rate-limited: the table shows the loading state, then an honest
  error with a Retry button. Say: "Free-tier rate limit — the cache and the
  60-second refresh are there exactly for this," and refresh once.
- Jupiter has no route for a mint: the panel says so explicitly; move on to
  the pools section.
- Wallet not installed: skip the wallet step — it is optional.
