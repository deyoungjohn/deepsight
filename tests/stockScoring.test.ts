import assert from "node:assert/strict";
import test from "node:test";
import { SUPPORTED_LP_DEXES } from "../src/coingecko.js";
import {
  buildPlainEnglishInsight,
  classifyTradingSession,
  computeCrossIssuerParity,
  computeLpDrainAlert,
  isFridayPreCloseWindow,
  scoreStockLens1,
  scoreStockLens2,
  scoreStockLens3,
} from "../src/stockScoring.js";
import type { EnrichedEquityTrade, StockWrapperToken, WalletPnlSummary } from "../src/stockTypes.js";

test("classifyTradingSession maps ET market hours, Asia overnight, and weekends accurately", () => {
  // Wed Dec 9 2026 15:00 UTC = 10:00 AM ET -> US_RTH
  assert.equal(classifyTradingSession("2026-12-09T15:00:00Z"), "US_RTH");
  // Thu Dec 10 2026 02:30 UTC = 9:30 PM ET Wed -> ASIA_OVERNIGHT
  assert.equal(classifyTradingSession("2026-12-10T02:30:00Z"), "ASIA_OVERNIGHT");
  // Sat Dec 12 2026 14:00 UTC -> WEEKEND
  assert.equal(classifyTradingSession("2026-12-12T14:00:00Z"), "WEEKEND");
});

test("computeCrossIssuerParity calculates multi-issuer bps spread and off-hours drift", () => {
  const wrappers: StockWrapperToken[] = [
    {
      rwaId: "tesla",
      underlyingSymbol: "TSLA",
      underlyingName: "Tesla",
      issuer: "Backed (xStocks)",
      tokenSymbol: "TSLAx",
      tokenName: "Tesla xStock",
      mint: "MintX",
      coinId: null,
      priceUsd: 400,
      volume24hUsd: 2_000_000,
      marketCapUsd: 20_000_000,
      topPools: [],
    },
    {
      rwaId: "tesla",
      underlyingSymbol: "TSLA",
      underlyingName: "Tesla",
      issuer: "Ondo",
      tokenSymbol: "TSLAon",
      tokenName: "Tesla Ondo",
      mint: "MintOn",
      coinId: null,
      priceUsd: 406,
      volume24hUsd: 1_500_000,
      marketCapUsd: 15_000_000,
      topPools: [],
    },
  ];

  const parity = computeCrossIssuerParity("TSLA", wrappers, 395);
  assert.equal(parity.maxSpreadBps, 150);
  assert.equal(parity.cheapestWrapper?.symbol, "TSLAx");
  assert.equal(parity.richestWrapper?.symbol, "TSLAon");
  assert.equal(parity.medianPriceUsd, 403);
  assert.equal(parity.offHoursDriftBps, 203);
});

test("Lens 1 + Lens 2 + Lens 3 produce smart-money flow, session split, and headline", () => {
  const smartWallet: WalletPnlSummary = {
    walletAddress: "Whale111",
    network: "solana",
    totalRealizedPnlUsd: 120_000,
    totalUnrealizedPnlUsd: 15_000,
    totalTokensTraded: 14,
    tier: "SMART_MONEY",
  };
  const pnlMap = new Map([[smartWallet.walletAddress, smartWallet]]);

  const trades: EnrichedEquityTrade[] = [
    {
      txHash: "tx1",
      blockTimestamp: "2026-12-10T02:30:00Z",
      kind: "buy",
      volumeInUsd: 50_000,
      txFromAddress: "Whale111",
      isAnomalous: false,
      session: "ASIA_OVERNIGHT",
      wrapperSymbol: "NVDAx",
      issuer: "Backed",
      walletPnl: smartWallet,
    },
    {
      txHash: "tx2",
      blockTimestamp: "2026-12-09T15:00:00Z",
      kind: "sell",
      volumeInUsd: 10_000,
      txFromAddress: "Retail222",
      isAnomalous: true,
      session: "US_RTH",
      wrapperSymbol: "NVDAx",
      issuer: "Backed",
      walletPnl: null,
    },
  ];

  const lens1 = scoreStockLens1([], trades, pnlMap);
  assert.equal(lens1.convictionBias, "BULLISH");
  assert.equal(lens1.smartMoneyNetFlowUsd, 50_000);

  const lens2 = scoreStockLens2(trades);
  assert.equal(lens2.offHoursVolumeSharePct, 83.3);
  assert.equal(lens2.anomalousTradeCount, 1);

  const parity = computeCrossIssuerParity("NVDA", [], 140);
  const lens3 = scoreStockLens3(parity, [], 3, null);
  const headline = buildPlainEnglishInsight("NVDA", lens1, lens2, lens3);
  assert.ok(headline.includes("NVDA"));
  assert.ok(headline.includes("50,000"));
});

test("Hard CoinGecko DEX guard restricts /liquidity_events strictly to pumpswap and meteora-damm-v2", () => {
  assert.equal(SUPPORTED_LP_DEXES.has("pumpswap"), true);
  assert.equal(SUPPORTED_LP_DEXES.has("meteora-damm-v2"), true);
  assert.equal(SUPPORTED_LP_DEXES.has("raydium"), false);
  assert.equal(SUPPORTED_LP_DEXES.has("orca"), false);
});
test("isFridayPreCloseWindow and computeLpDrainAlert flag Friday 13:00-16:00 ET pre-close and >15% LP drains", () => {
  // Fri Dec 11 2026 19:30 UTC = 14:30 ET (inside Friday 13:00-16:00 ET pre-close window)
  const friPreClose = "2026-12-11T19:30:00Z";
  // Fri Dec 11 2026 21:05 UTC = 16:05 ET (after close)
  const friAfterClose = "2026-12-11T21:05:00Z";
  // Wed Dec 9 2026 19:30 UTC = 14:30 ET (not Friday)
  const wedMidday = "2026-12-09T19:30:00Z";

  assert.equal(isFridayPreCloseWindow(friPreClose), true);
  assert.equal(isFridayPreCloseWindow(friAfterClose), false);
  assert.equal(isFridayPreCloseWindow(wedMidday), false);

  const critical = computeLpDrainAlert([], -21.5, friPreClose);
  assert.equal(critical.level, "CRITICAL_PRE_CLOSE_DRAIN");
  assert.equal(critical.isPreCloseWindow, true);
  assert.equal(critical.reserveDropPct, 21.5);

  const drain = computeLpDrainAlert([], -18.0, wedMidday);
  assert.equal(drain.level, "LP_DRAIN_WARNING");
  assert.equal(drain.isPreCloseWindow, false);

  const watch = computeLpDrainAlert([], -2.0, friPreClose);
  assert.equal(watch.level, "PRE_CLOSE_WATCH");

  const none = computeLpDrainAlert([], 3.5, wedMidday);
  assert.equal(none.level, "NONE");
});
