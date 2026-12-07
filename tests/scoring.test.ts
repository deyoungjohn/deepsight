import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluatePhase1Gate, scoreLens1, scoreLens2, scoreLens3 } from "../src/scoring.js";
import type {
  CandidateEvaluation,
  LiquidityEvent,
  TokenTrade,
  TopHolder,
  TopTrader,
  WalletBalanceItem,
  WalletTransfer,
} from "../src/types.js";

const TARGET_MINT = "MintTarget111111111111111111111111111111111";

describe("Phase 1 Scoring & Go/Pivot/Kill Gate", () => {
  it("Lens 1 detects dust-exited ghost wallets >$25k, SPL transfer clusters, and air-gapped shadow cabals", () => {
    const holders: TopHolder[] = [
      { rank: 1, address: "W_HOLD_1", label: null, amount: 1_000_000, percentage: 12, valueUsd: 200_000 },
      { rank: 2, address: "W_HOLD_2", label: null, amount: 500_000, percentage: 6, valueUsd: 100_000 },
    ];

    const traders: TopTrader[] = [
      { address: "W_GHOST_1", name: null, label: null, type: null, realizedPnlUsd: 90_000, unrealizedPnlUsd: 0, averageBuyPriceUsd: 0.01, currentBalance: 0, totalBuyTokenAmount: 1_000_000 },
      // Dust remaining (1% of bought amount) — still counts as exited ghost!
      { address: "W_GHOST_2", name: null, label: null, type: null, realizedPnlUsd: 45_000, unrealizedPnlUsd: 10, averageBuyPriceUsd: 0.012, currentBalance: 5_000, totalBuyTokenAmount: 500_000 },
      { address: "W_GHOST_3", name: null, label: null, type: null, realizedPnlUsd: 30_000, unrealizedPnlUsd: 0, averageBuyPriceUsd: 0.015, currentBalance: 0, totalBuyTokenAmount: 200_000 },
      { address: "W_HOLD_1", name: null, label: null, type: null, realizedPnlUsd: 5_000, unrealizedPnlUsd: 80_000, averageBuyPriceUsd: 0.02, currentBalance: 1_000_000, totalBuyTokenAmount: 1_000_000 },
    ];

    const walletTransfers = new Map<string, WalletTransfer[]>([
      [
        "W_GHOST_1",
        [
          {
            txHash: "tx1",
            blockTimestamp: "2026-12-06T12:00:00Z",
            direction: "out",
            fromAddress: "W_GHOST_1",
            toAddress: "W_HOLD_1",
            tokenAddress: TARGET_MINT,
            symbol: "TARG",
            amount: 50_000,
          },
        ],
      ],
    ]);

    const sharedHoldings: WalletBalanceItem[] = [
      { network: "solana", tokenAddress: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", name: "USD Coin", valueUsd: 5000 },
      { network: "solana", tokenAddress: "LongTailA", symbol: "LTA", name: "LongTail A", valueUsd: 500 },
      { network: "solana", tokenAddress: "LongTailB", symbol: "LTB", name: "LongTail B", valueUsd: 400 },
      { network: "solana", tokenAddress: "LongTailC", symbol: "LTC", name: "LongTail C", valueUsd: 300 },
    ];

    const walletBalances = new Map<string, WalletBalanceItem[]>([
      ["W_GHOST_2", sharedHoldings],
      ["W_HOLD_2", sharedHoldings],
    ]);

    const res = scoreLens1({
      targetMint: TARGET_MINT,
      holders,
      traders,
      walletTransfers,
      walletBalances,
      walletsProbed: 4,
      walletTransferCallsSucceeded: 4,
      walletBalanceCallsSucceeded: 4,
    });

    assert.equal(res.ghostWalletsOver25k, 3);
    assert.equal(res.transferClusterCount, 1);
    assert.equal(res.shadowCabalPairCount, 1);
    assert.equal(res.passesGate, true);
  });

  it("Lens 2 scores anomalous wash trades and repeat offending wallets", () => {
    const trades: TokenTrade[] = [];
    for (let i = 0; i < 18; i++) {
      trades.push({
        txHash: `anom-${i}`,
        blockTimestamp: "2026-12-06T14:00:00Z",
        kind: "buy",
        volumeInUsd: 2_000,
        txFromAddress: `WASH_${i % 3}`,
        isAnomalous: true,
      });
    }
    for (let i = 0; i < 20; i++) {
      trades.push({
        txHash: `org-${i}`,
        blockTimestamp: "2026-12-06T14:05:00Z",
        kind: "buy",
        volumeInUsd: 1_000,
        txFromAddress: `ORG_${i}`,
        isAnomalous: false,
      });
    }

    const res = scoreLens2({
      trades,
      topWalletAddresses: new Set(["WASH_0"]),
    });

    assert.equal(res.anomalousTradeCount, 18);
    assert.equal(res.repeatOffenderWallets.length, 3);
    assert.equal(res.overlapWithTopWallets, 1);
    assert.ok(res.anomalousVolumePct > 60);
    assert.equal(res.passesGate, true);
  });

  it("Lens 3 detects aligned LP remove spikes and computes CEX Dump-to-Depth ratio", () => {
    const events: LiquidityEvent[] = [];
    for (let i = 0; i < 19; i++) {
      events.push({
        txHash: `add-${i}`,
        blockNumber: 100 + i,
        blockTimestamp: "2026-12-06T10:00:00Z",
        kind: "add",
        volumeInUsd: 5_000,
        baseTokenAmount: 1000,
        quoteTokenAmount: 25,
      });
    }
    events.push({
      txHash: "rem-spike",
      blockNumber: 200,
      blockTimestamp: "2026-12-06T15:00:00Z",
      kind: "remove",
      volumeInUsd: 40_000,
      baseTokenAmount: 8000,
      quoteTokenAmount: 200,
    });

    const trades: TokenTrade[] = [
      {
        txHash: "heavy-sell",
        blockTimestamp: "2026-12-06T15:10:00Z",
        kind: "sell",
        volumeInUsd: 12_000,
        txFromAddress: "W_WHALE",
        isAnomalous: false,
      },
    ];

    const res = scoreLens3({
      events,
      trades,
      reserveUsd: 200_000,
      topClusterUsd: 300_000,
      cexDepth: {
        coinId: "sample-coin",
        totalCostToMoveDownUsd: 50_000,
        totalCostToMoveUpUsd: 60_000,
        anomalousTickerCount: 1,
        staleTickerCount: 0,
        tickerCount: 4,
      },
    });

    assert.equal(res.eventCount, 20);
    assert.equal(res.alignedSpikeCount, 1);
    assert.equal(res.dumpToDepthRatio, 6);
    assert.equal(res.passesGate, true);
  });

  it("evaluatePhase1Gate emits GO, PARTIAL_PIVOT, and KILL accurately", () => {
    const makeEval = (l1: boolean, l2: boolean, l3: boolean, walletOk = true): CandidateEvaluation => ({
      candidate: {
        poolAddress: "Pool1",
        tokenAddress: "Mint1",
        tokenSymbol: "TEST",
        tokenName: "Test",
        dexId: "pumpswap",
        reserveUsd: 100_000,
        volume24hUsd: 250_000,
        poolCreatedAt: "2026-11-01T00:00:00Z",
      },
      coingeckoCoinId: null,
      stage2Probed: true,
      lens1: {
        topHolderCount: 40,
        topTraderCount: 50,
        ghostWalletsTotal: 5,
        ghostWalletsOver25k: l1 ? 4 : 0,
        topGhostAddresses: [],
        transferClusterCount: l1 ? 1 : 0,
        largestTransferClusterSize: l1 ? 3 : 0,
        shadowCabalPairCount: 0,
        topShadowPairs: [],
        walletsProbed: 10,
        walletTransferCallsSucceeded: walletOk ? 10 : 0,
        walletBalanceCallsSucceeded: walletOk ? 10 : 0,
        passesGate: l1,
      },
      lens2: {
        totalTradeCount: 300,
        anomalousTradeCount: l2 ? 25 : 0,
        totalVolumeUsd: 100_000,
        anomalousVolumeUsd: l2 ? 20_000 : 0,
        anomalousVolumePct: l2 ? 20 : 0,
        repeatOffenderWallets: [],
        overlapWithTopWallets: 0,
        passesGate: l2,
      },
      lens3: {
        eventCount: l3 ? 25 : 2,
        addCount: 15,
        removeCount: 10,
        totalAddUsd: 50_000,
        totalRemoveUsd: 40_000,
        maxSingleRemoveUsd: 15_000,
        maxRemoveToReservePct: 15,
        alignedSpikeCount: l3 ? 2 : 0,
        cexDepth: null,
        dumpToDepthRatio: null,
        passesGate: l3,
      },
      compositeScore: 80,
      errors: [],
    });

    assert.equal(evaluatePhase1Gate([makeEval(true, true, true)]).verdict, "GO");
    assert.equal(evaluatePhase1Gate([makeEval(true, false, true)]).verdict, "PARTIAL_PIVOT");
    assert.equal(evaluatePhase1Gate([makeEval(true, true, true, false)]).verdict, "KILL");
  });
});
