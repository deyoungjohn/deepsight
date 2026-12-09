import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyTradingSession,
  computeCrossIssuerParity,
  scoreStockLens2,
  scoreStockLens3,
} from "../src/stockScoring.js";
import {
  EXCLUDED_INFRA_BOT_WALLETS,
  MAX_PLAUSIBLE_TRADER_PNL_USD,
  isExcludedInfraWallet,
  isPlaceholderAddress,
  selectBestLivePool,
} from "../src/stockService.js";
import type { EnrichedEquityTrade, StockPoolSnapshot, StockWrapperToken } from "../src/stockTypes.js";

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Property-Based Invariants: Pool Selection, Parity Spreads, Router Filtering & Sessions", () => {
  it("Property 1 (200 trials): selectBestLivePool NEVER picks dead $0-volume, <$25K dust, or >15% outlier pools", () => {
    const rand = createRng(20261208);

    for (let trial = 0; trial < 200; trial++) {
      const refAnchor = 20 + rand() * 800;
      const poolCount = 3 + Math.floor(rand() * 12);
      const pools: StockPoolSnapshot[] = [];

      for (let i = 0; i < poolCount; i++) {
        const mode = Math.floor(rand() * 5);
        let priceUsd = refAnchor * (0.97 + rand() * 0.06);
        let reserveUsd = 30_000 + rand() * 2_000_000;
        let volume24hUsd = 2_000 + rand() * 500_000;

        if (mode === 0) {
          volume24hUsd = rand() * 999;
          reserveUsd = 1_500_000 + rand() * 5_000_000;
          priceUsd = refAnchor * (1.08 + rand() * 0.4);
        } else if (mode === 1) {
          reserveUsd = rand() * 24_999;
          priceUsd = refAnchor * (0.6 + rand() * 0.2);
        } else if (mode === 2) {
          priceUsd = rand() < 0.5 ? refAnchor * (0.2 + rand() * 0.6) : refAnchor * (1.16 + rand() * 2.5);
        }

        pools.push({
          poolAddress: `Pool${trial}_${i}`,
          dexId: ["raydium-clmm", "orca", "meteora", "byreal"][i % 4]!,
          name: "STOCK / USDC",
          baseSymbol: "STOCK",
          quoteSymbol: "USDC",
          priceUsd,
          reserveUsd,
          volume24hUsd,
          supportsLiquidityEvents: false,
          poolCreatedAt: null,
        });
      }

      const picked = selectBestLivePool(pools, refAnchor);
      if (picked !== null) {
        assert.ok(picked.reserveUsd >= 25_000, `Trial ${trial}: picked dust pool reserve=${picked.reserveUsd}`);
        assert.ok(picked.volume24hUsd >= 1_000, `Trial ${trial}: picked dead pool vol=${picked.volume24hUsd}`);
        assert.ok(
          picked.priceUsd >= refAnchor * 0.85 && picked.priceUsd <= refAnchor * 1.15,
          `Trial ${trial}: picked outlier price=${picked.priceUsd} vs anchor=${refAnchor}`
        );

        const qualifying = pools.filter(
          (p) =>
            p.priceUsd > 0 &&
            p.reserveUsd >= 25_000 &&
            p.volume24hUsd >= 1_000 &&
            p.priceUsd >= refAnchor * 0.85 &&
            p.priceUsd <= refAnchor * 1.15
        );
        const maxQualVol = Math.max(...qualifying.map((p) => p.volume24hUsd));
        assert.equal(picked.volume24hUsd, maxQualVol, `Trial ${trial}: did not pick highest-volume valid pool`);
      }
    }
  });

  it("Property 2 (100 trials): Guarded multi-wrapper parity NEVER emits NaN, Infinity, or negative spreads", () => {
    const rand = createRng(991234);

    for (let trial = 0; trial < 100; trial++) {
      const refPrice = 50 + rand() * 600;
      const wrapperCount = 1 + Math.floor(rand() * 4);
      const wrappers: StockWrapperToken[] = [];

      for (let w = 0; w < wrapperCount; w++) {
        const pools: StockPoolSnapshot[] = [
          {
            poolAddress: `dead_${w}`,
            dexId: "orca",
            name: "SYM / USDC",
            baseSymbol: "SYM",
            quoteSymbol: "USDC",
            priceUsd: refPrice * 1.35,
            reserveUsd: 5_000_000,
            volume24hUsd: 0,
            supportsLiquidityEvents: false,
            poolCreatedAt: null,
          },
          {
            poolAddress: `live_${w}`,
            dexId: "raydium-clmm",
            name: "SYM / USDC",
            baseSymbol: "SYM",
            quoteSymbol: "USDC",
            priceUsd: refPrice * (0.985 + rand() * 0.03),
            reserveUsd: 100_000 + rand() * 900_000,
            volume24hUsd: 10_000 + rand() * 200_000,
            supportsLiquidityEvents: false,
            poolCreatedAt: null,
          },
        ];
        const best = selectBestLivePool(pools, refPrice);
        wrappers.push({
          rwaId: "test",
          underlyingSymbol: "TEST",
          underlyingName: "Test Corp",
          issuer: `Issuer${w}`,
          tokenSymbol: `TEST${w}`,
          tokenName: `Test ${w}`,
          mint: `Mint${trial}_${w}`,
          coinId: null,
          priceUsd: best ? best.priceUsd : refPrice,
          volume24hUsd: 100_000,
          marketCapUsd: 1_000_000,
          topPools: pools,
        });
      }

      const parity = computeCrossIssuerParity("TEST", wrappers, refPrice);
      assert.ok(Number.isFinite(parity.maxSpreadBps) && parity.maxSpreadBps >= 0);
      assert.ok(parity.maxSpreadBps <= 350, `Trial ${trial}: unexpected spread ${parity.maxSpreadBps} bps`);
      assert.ok(Number.isFinite(parity.medianPriceUsd) && parity.medianPriceUsd > 0);
      assert.ok(parity.offHoursDriftBps !== null && Number.isFinite(parity.offHoursDriftBps));

      const lens3 = scoreStockLens3(
        parity,
        wrappers.map((w) => ({ wrapper: w, holders: [], traders: [], trades: [], lpEvents: [] })),
        0,
        null
      );
      assert.ok(Number.isFinite(lens3.totalSolanaReserveUsd) && lens3.totalSolanaReserveUsd >= 0);
    }
  });

  it("Property 3: Infra/MEV routers ($250M+ PnL like MfDuWeqS...) and synthetic placeholders are always excluded", () => {
    for (const addr of EXCLUDED_INFRA_BOT_WALLETS) {
      assert.equal(isExcludedInfraWallet(addr, 100_000), true);
    }
    assert.equal(isExcludedInfraWallet("RealTrader111222333444555666777888999abc", MAX_PLAUSIBLE_TRADER_PNL_USD + 1), true);
    assert.equal(isExcludedInfraWallet("RealTrader111222333444555666777888999abc", 500_000), false);
    assert.equal(isPlaceholderAddress("Retail8881111111111111111111111111111111111"), true);
    assert.equal(isPlaceholderAddress("NVDAon1111111111111111111111111111111111111"), true);
  });

  it("Property 4 (100 trials): Session classification & Lens 2 percentages always stay within [0, 100]", () => {
    const rand = createRng(777333);
    const validSessions = new Set(["US_RTH", "US_AFTER_HOURS", "ASIA_OVERNIGHT", "EUROPE_PREMARKET", "WEEKEND"]);

    for (let trial = 0; trial < 100; trial++) {
      const trades: EnrichedEquityTrade[] = [];
      const count = 1 + Math.floor(rand() * 25);
      for (let i = 0; i < count; i++) {
        const tsMs = Date.UTC(2026, Math.floor(rand() * 12), 1 + Math.floor(rand() * 28), Math.floor(rand() * 24), Math.floor(rand() * 60));
        const iso = new Date(tsMs).toISOString();
        const session = classifyTradingSession(iso);
        assert.ok(validSessions.has(session));
        trades.push({
          txHash: `tx_${trial}_${i}`,
          blockTimestamp: iso,
          kind: rand() < 0.5 ? "buy" : "sell",
          volumeInUsd: 10 + rand() * 50_000,
          txFromAddress: `Wallet_${i}`,
          isAnomalous: rand() < 0.15,
          session,
          wrapperSymbol: "NVDAX",
          issuer: "xStocks",
          walletPnl: null,
        });
      }
      const l2 = scoreStockLens2(trades);
      assert.ok(l2.offHoursVolumeSharePct >= 0 && l2.offHoursVolumeSharePct <= 100);
      assert.ok(l2.anomalousVolumePct >= 0 && l2.anomalousVolumePct <= 100);
    }
  });

  it("Property 5: Untradable $0-liquidity wrappers cannot create fake cross-issuer arb spreads (STRC 1100 bps regression)", () => {
    const wrappers: StockWrapperToken[] = [
      {
        rwaId: "strategy-pp-variable",
        underlyingSymbol: "STRC",
        underlyingName: "Strategy Preferred",
        issuer: "xStocks",
        tokenSymbol: "STRCX",
        tokenName: "STRC xStock",
        mint: "MintSTRCX",
        coinId: null,
        priceUsd: 100.52,
        volume24hUsd: 64_120,
        marketCapUsd: 1_000_000,
        topPools: [
          {
            poolAddress: "PoolSTRCX",
            dexId: "raydium-clmm",
            name: "STRCx / USDC",
            baseSymbol: "STRCx",
            quoteSymbol: "USDC",
            priceUsd: 100.52,
            reserveUsd: 214_764,
            volume24hUsd: 64_120,
            supportsLiquidityEvents: false,
            poolCreatedAt: null,
          },
        ],
      },
      {
        rwaId: "strategy-pp-variable",
        underlyingSymbol: "STRC",
        underlyingName: "Strategy Preferred",
        issuer: "Ondo Finance",
        tokenSymbol: "STRCON",
        tokenName: "STRC Ondo",
        mint: "MintSTRCON",
        coinId: null,
        priceUsd: 90.51,
        volume24hUsd: 0,
        marketCapUsd: 0,
        topPools: [],
      },
    ];
    const parity = computeCrossIssuerParity("STRC", wrappers, 100.5);
    assert.equal(parity.maxSpreadBps, 0, "Untradable $0-reserve wrapper must not inflate tradable Solana spread");
  });
});
