# Deepsight

**Data by CoinGecko API**

Deepsight is a Bubblemaps-style behavioral analytics tool for Solana built for the **Superteam × CoinGecko Long Tail Hackathon** (*Analytics, Data & Media* track). It surfaces CoinGecko `Analyst+` API signals that are absent from CoinGecko's and GeckoTerminal's UIs and unmapped by existing Solana tools:

1. **Lens 1 — Ghost-Bubble PnL & Shadow Cabal:** Exited high-PnL "ghost" wallets combined with SPL transfer clusters and cross-portfolio long-tail token overlap.
2. **Lens 2 — Anomalous Volume & Wash-Ring X-Ray:** Hidden `is_anomalous: true` trades (`include_anomalous=true`) mapped to repeat offending wallets.
3. **Lens 3 — PumpSwap & Meteora DAMM v2 LP Choreography + CEX Overhang:** Live pool `add`/`remove` liquidity events correlated with swap windows and CEX `-2%` depth (`cost_to_move_down_usd`).

---

## Phase 1: Data Validation & Golden Specimen Discovery

Before building the web backend or UI, Phase 1 validates live Solana coverage across all required CoinGecko `Analyst+` endpoints and screens active PumpSwap and Meteora DAMM v2 pools to lock 3 Golden Specimens (`data/specimens.json`).

### Quickstart

```bash
npm install
cp .env.example .env
# Add your CoinGecko Analyst API key to .env (never commit .env)
```

1. **Run the 6-endpoint Solana smoke test:**
   ```bash
   COINGECKO_PRO_API_KEY="your-key" npm run smoke
   ```
2. **Run the Phase 1 Golden Specimen discovery scan (default: 20 pools):**
   ```bash
   COINGECKO_PRO_API_KEY="your-key" npm run discover -- --limit=20 --save-snapshots
   ```
3. **Inspect outputs:**
   - `data/specimens.json` — machine-readable candidates, scores, and `GO` / `PARTIAL_PIVOT` / `KILL` gate verdict.
   - `data/phase1-report.md` — concise human-readable report of the 3 locked Golden Specimens.
   - `data/snapshots/*.json` — frozen raw API payloads for deterministic Phase 2/3 demo playback.

### Local Quality Gate

```bash
npm run clean && npm run build && npm run typecheck && npm test
```

---

*Market & Onchain Data by CoinGecko API.*
