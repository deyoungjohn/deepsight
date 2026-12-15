# DeepSight Equities — Solana Tokenized Stocks Microstructure Terminal

**Live Terminal:** [https://deepsight.incepture.dev](https://deepsight.incepture.dev)  
**Data Attribution:** [Powered by CoinGecko API](https://www.coingecko.com/en/api)

DeepSight Equities is the Bloomberg for tokenized stocks on Solana—an institutional-grade microstructure terminal for **Solana tokenized stocks, ETFs, and RWAs**. When Wall Street closes, tokenized equities keep trading 24/7 across competing SPL wrappers (Backed xStocks, Backpack Securities, Ondo Global Markets, Securitize) and fragmented Solana DEX pools. DeepSight turns raw CoinGecko market and onchain DEX data into derived intelligence you won't find elsewhere: cross-issuer parity spreads, 30-day off-hours basis drift, institutional exit slippage, multi-chain RWA venue share, smart-money graphs, stock-quoted DeFi topology, and full Solana wallet equity risk audits.

---

## Quickstart & Setup

### Prerequisites
- Node.js 18+ (20+ recommended)
- A CoinGecko Pro / Analyst API key

### 1. Install & Configure
```bash
git clone https://github.com/deyoungjohn/deepsight.git
cd deepsight
npm install
cp .env.example .env
```

Edit `.env` and set your `COINGECKO_PRO_API_KEY` (see `.env.example` for all optional server, RPC, and rate-limit variables—never commit real keys):
```env
COINGECKO_PRO_API_KEY=your_coingecko_pro_api_key_here
PORT=8787
```

### 2. Build & Run Locally
```bash
npm run build
npm run start:api
```
Open [http://localhost:8787](http://localhost:8787) in your browser.

### 3. Run Typecheck & Test Suite
```bash
npm run typecheck
npm test
```

### Scripts
| Command | Description |
| --- | --- |
| `npm run build` | Compile TypeScript sources to `dist/` |
| `npm run typecheck` | Run strict TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit, scoring, security, invariant, and HTTP server tests |
| `npm run start:api` | Start the HTTP API + SPA server (default `http://127.0.0.1:8787`) |

---

## How CoinGecko API Is Used

All market, historical, and onchain DEX data in DeepSight is fetched server-side via CoinGecko's Analyst/Pro API (`src/coingecko.ts`, `src/coingeckoStocks.ts`, `src/stockService.ts`) with in-memory caching, request coalescing, and zero client-side key exposure:

- **Tokenized Equities Catalog (`/rwas/markets` & `/rwas/{id}`):** Indexes 98+ tokenized stocks, ETFs, and commodities with live prices, market cap, 24h volume, 7-day sparklines, issuer details, and multi-wrapper mapping by underlying ticker.
- **30-Day Historical Basis & Off-Hours Drift (`/rwas/{id}/market_chart`):** Computes rolling basis divergence (in bps) relative to the prior U.S. regular trading hours close, identifying peak weekend/overnight dislocations and average drift.
- **Cross-Issuer Wrapper Parity & Multi-Chain Share (`/rwas/{id}/tickers` & `/onchain/networks/solana/tokens/{address}/pools`):** Compares competing SPL wrappers (xStocks, Backpack Securities, Ondo Finance, Securitize) by live price, spread in bps, 24h volume, DEX reserve depth, and Solana DEX vs. other-chain DEX vs. CEX volume share.
- **Onchain Microstructure, Slippage, News & Session Attribution (`/onchain/networks/solana/pools/{pool}/trades`, `/onchain/pools/megafilter`, `/news`):** Classifies individual Solana equity swaps into 5 global trading sessions, flags potential wash-trading/anomalous loops, models standardized $50K / $100K / $250K sell-side exit slippage from live pool reserves, surfaces ticker-matched CoinGecko news headlines, and discovers stock-quoted Solana DeFi pools across Raydium CLMM, Orca, Meteora, PumpSwap, and Byreal.
- **Wallet Equity Audit & Smart-Money Profiling (`/onchain/networks/solana/wallets/{address}/pnl`, `/trades`, `/balances`):** Cross-references SPL tokenized equity balances and swap history against CoinGecko's live wrapper prices and pool reserves to compute equity-only PnL, HHI issuer concentration, cross-issuer rotation recommendations, and 2026 Solana Stocks Wrapped.

---

## How Solana Is Used

- **Solana SPL Tokenized Equity Wrappers:** Resolves and reconciles competing SPL mints per underlying equity ticker across Raydium CLMM, Orca, Meteora DAMM v2, and other Solana DEX venues.
- **Wallet Standard Integration & `.sol` SNS Resolution:** Users can connect Phantom, Solflare, Backpack, or any Wallet Standard wallet—or paste any Solana pubkey or Bonfida `.sol` domain (`src/snsResolver.ts`)—to run a full tokenized equity portfolio and issuer-risk audit.
- **Solana Actions & Blinks (`src/solanaBlinkTx.ts`):** Every stock terminal exposes a live Solana Actions/Blinks endpoint (`/api/actions/stock/:ticker`) and shareable Blink URL (`/blink/stock/:ticker`) that builds unsigned Solana transactions for onchain inspection and execution.
- **Onchain Swap & Whale Graph Intelligence:** Maps profitable Solana equity traders, cross-issuer arbitrageurs, and pool liquidity cores directly from Solana DEX telemetry.

---

## Screenshots

### 1. Tokenized Equities Heatmap
Area-proportional squarified treemap of 98 indexed CoinGecko tokenized stocks, ETFs, and commodities sized by market cap or 24h volume, with 7-day sparklines, 24h market breadth, and PNG export.

![Tokenized Equities Heatmap](docs/screenshots/equities-heatmap.png)

### 2. Stock 3-Lens Microstructure Terminal & Derived Intelligence
Interactive force-directed graph (Smart-Money Graph, Arb & Anomaly X-Ray, Multi-DEX Pool Core) paired with 30-day off-hours basis drift, multi-chain RWA venue share (Solana DEX vs. other chains vs. CEX), institutional exit slippage ($50K / $100K / $250K), cross-issuer wrapper comparison, and one-click Solana Blinks.

![Stock 3-Lens Microstructure Terminal](docs/screenshots/stock-terminal.png)

### 3. Session Radar (`/app/session-radar`)
24/7 equity buy/sell flow attribution segmented across U.S. Regular Trading Hours (RTH), U.S. After-Hours, Asia Overnight, Europe Pre-Market, and Weekend sessions, alongside 30-day rolling historical basis drift.

![Session Radar](docs/screenshots/session-radar.png)

### 4. Cross-Issuer Parity & Stock-Quoted DeFi Radar
Live arbitrage spread monitor across competing SPL wrappers alongside an interactive Hub & Spoke graph of Solana DEX pools quoted directly in tokenized equities (`SPYx`, `GLDx`, `NVDAx`, `SPCXx`).

![Parity & DeFi Radar](docs/screenshots/parity-defi-radar.png)

### 5. Wallet Equity Basis & Issuer-Risk Audit
Connect any Solana wallet via Wallet Standard or enter any Solana address / `.sol` domain to compute tokenized equity holdings, equity-only realized PnL, issuer custody concentration (HHI), exit liquidity depth, portfolio risk grade (`A`–`F`), and cross-issuer rotation savings.

![Wallet Equity Basis & Issuer-Risk Audit](docs/screenshots/wallet-equity-audit.png)

### 6. 2026 Solana Stocks Wrapped
Personalized shareable 9:16 video and bento card summarizing a Solana wallet's 2026 tokenized equity PnL, favorite tickers, session DNA, and issuer mix.

![2026 Solana Stocks Wrapped](docs/screenshots/stocks-wrapped-2026.png)

---

## Attribution

Market, historical, and onchain DEX data displayed in DeepSight is [Powered by CoinGecko API](https://www.coingecko.com/en/api).
