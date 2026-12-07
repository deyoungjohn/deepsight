import type {
  CandidateEvaluation,
  CexDepthSummary,
  GateVerdict,
  Lens1Score,
  Lens2Score,
  Lens3Score,
  LiquidityEvent,
  SpecimensReport,
  TokenTrade,
  TopHolder,
  TopTrader,
  WalletBalanceItem,
  WalletTransfer,
} from "./types.js";

/**
 * Bluechip & stablecoin SPL tokens excluded from Shadow Cabal co-holding detection
 * so wallets aren't falsely linked merely for holding SOL, USDC, or JitoSOL.
 */
export const EXCLUDED_BLUECHIP_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // wSOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // mSOL
  "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", // bSOL
  "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", // JLP
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
]);

export const EXCLUDED_BLUECHIP_SYMBOLS = new Set([
  "SOL",
  "WSOL",
  "USDC",
  "USDT",
  "JITOSOL",
  "MSOL",
  "BSOL",
  "JLP",
  "PYUSD",
  "USDS",
]);

function countConnectedComponents(nodes: string[], edges: Array<[string, string]>): {
  multiNodeClusterCount: number;
  largestClusterSize: number;
} {
  const adj = new Map<string, Set<string>>();
  for (const n of nodes) adj.set(n, new Set());
  for (const [a, b] of edges) {
    if (a === b) continue;
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  }

  const visited = new Set<string>();
  let multiNodeClusterCount = 0;
  let largestClusterSize = 0;

  for (const node of adj.keys()) {
    if (visited.has(node)) continue;
    const queue = [node];
    visited.add(node);
    let size = 0;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      size++;
      for (const next of adj.get(cur) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    if (size >= 2) {
      multiNodeClusterCount++;
      if (size > largestClusterSize) largestClusterSize = size;
    }
  }

  return { multiNodeClusterCount, largestClusterSize };
}

export function isGhostTrader(trader: TopTrader, holder?: TopHolder): boolean {
  if (trader.realizedPnlUsd <= 0) return false;
  if (holder && holder.percentage >= 0.05) return false;
  if (trader.currentBalance <= 0) return true;
  // Dust-aware exit check: sold >= 95% of total bought token amount
  if (
    trader.totalBuyTokenAmount > 0 &&
    trader.currentBalance <= trader.totalBuyTokenAmount * 0.05
  ) {
    return true;
  }
  return false;
}

export function scoreLens1(params: {
  targetMint: string;
  holders: TopHolder[];
  traders: TopTrader[];
  walletTransfers: Map<string, WalletTransfer[]>;
  walletBalances: Map<string, WalletBalanceItem[]>;
  walletsProbed: number;
  walletTransferCallsSucceeded: number;
  walletBalanceCallsSucceeded: number;
}): Lens1Score {
  const holderSet = new Set(params.holders.map((h) => h.address));
  const holderByAddr = new Map(params.holders.map((h) => [h.address, h]));

  const top25Traders = [...params.traders]
    .sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd)
    .slice(0, 25);

  const ghosts = top25Traders.filter((t) => isGhostTrader(t, holderByAddr.get(t.address)));
  const ghostsOver25k = ghosts.filter((g) => g.realizedPnlUsd > 25_000);

  const unionWallets = new Set<string>([
    ...holderSet,
    ...params.traders.map((t) => t.address),
  ]);

  const directEdgeKeys = new Set<string>();
  const directEdges: Array<[string, string]> = [];
  for (const [wallet, transfers] of params.walletTransfers.entries()) {
    for (const tx of transfers) {
      const counterparty = tx.direction === "in" ? tx.fromAddress : tx.toAddress;
      if (!counterparty || counterparty === wallet || !unionWallets.has(counterparty)) {
        continue;
      }
      const key =
        wallet < counterparty ? `${wallet}|${counterparty}` : `${counterparty}|${wallet}`;
      if (!directEdgeKeys.has(key)) {
        directEdgeKeys.add(key);
        directEdges.push([wallet, counterparty]);
      }
    }
  }

  const { multiNodeClusterCount, largestClusterSize } = countConnectedComponents(
    Array.from(unionWallets),
    directEdges
  );

  // Shadow cabal pairs: zero direct transfers, sharing >= 3 non-bluechip SPL tokens
  const longTailTokensByWallet = new Map<string, Map<string, string>>();
  for (const [wallet, balances] of params.walletBalances.entries()) {
    const tokenMap = new Map<string, string>();
    for (const item of balances) {
      if (item.tokenAddress === params.targetMint) continue;
      if (EXCLUDED_BLUECHIP_MINTS.has(item.tokenAddress)) continue;
      if (EXCLUDED_BLUECHIP_SYMBOLS.has(item.symbol.toUpperCase())) continue;
      if (item.valueUsd < 10) continue;
      tokenMap.set(item.tokenAddress, item.symbol || item.tokenAddress.slice(0, 6));
    }
    longTailTokensByWallet.set(wallet, tokenMap);
  }

  const shadowPairs: Array<{ walletA: string; walletB: string; sharedTokens: string[] }> = [];
  const balanceWallets = Array.from(longTailTokensByWallet.keys());
  for (let i = 0; i < balanceWallets.length; i++) {
    for (let j = i + 1; j < balanceWallets.length; j++) {
      const a = balanceWallets[i]!;
      const b = balanceWallets[j]!;
      const edgeKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (directEdgeKeys.has(edgeKey)) continue;

      const mapA = longTailTokensByWallet.get(a)!;
      const mapB = longTailTokensByWallet.get(b)!;
      const shared: string[] = [];
      for (const [mint, sym] of mapA.entries()) {
        if (mapB.has(mint)) shared.push(sym);
      }
      if (shared.length >= 3) {
        shadowPairs.push({ walletA: a, walletB: b, sharedTokens: shared });
      }
    }
  }

  shadowPairs.sort((a, b) => b.sharedTokens.length - a.sharedTokens.length);

  const passesGate =
    ghostsOver25k.length >= 3 && (multiNodeClusterCount >= 1 || shadowPairs.length >= 1);

  return {
    topHolderCount: params.holders.length,
    topTraderCount: params.traders.length,
    ghostWalletsTotal: ghosts.length,
    ghostWalletsOver25k: ghostsOver25k.length,
    topGhostAddresses: ghostsOver25k.slice(0, 5).map((g) => g.address),
    transferClusterCount: multiNodeClusterCount,
    largestTransferClusterSize: largestClusterSize,
    shadowCabalPairCount: shadowPairs.length,
    topShadowPairs: shadowPairs.slice(0, 5),
    walletsProbed: params.walletsProbed,
    walletTransferCallsSucceeded: params.walletTransferCallsSucceeded,
    walletBalanceCallsSucceeded: params.walletBalanceCallsSucceeded,
    passesGate,
  };
}

export function scoreLens2(params: {
  trades: TokenTrade[];
  topWalletAddresses: Set<string>;
}): Lens2Score {
  let totalVolumeUsd = 0;
  let anomalousVolumeUsd = 0;
  let anomalousTradeCount = 0;

  const byWallet = new Map<string, { count: number; volumeUsd: number }>();

  for (const t of params.trades) {
    totalVolumeUsd += t.volumeInUsd;
    if (t.isAnomalous) {
      anomalousTradeCount++;
      anomalousVolumeUsd += t.volumeInUsd;
      if (t.txFromAddress) {
        const cur = byWallet.get(t.txFromAddress) ?? { count: 0, volumeUsd: 0 };
        cur.count++;
        cur.volumeUsd += t.volumeInUsd;
        byWallet.set(t.txFromAddress, cur);
      }
    }
  }

  const repeatOffenderWallets = Array.from(byWallet.entries())
    .filter(([, stats]) => stats.count >= 5)
    .map(([address, stats]) => ({
      address,
      anomalousCount: stats.count,
      anomalousVolumeUsd: Number(stats.volumeUsd.toFixed(2)),
    }))
    .sort((a, b) => b.anomalousCount - a.anomalousCount);

  const overlapWithTopWallets = repeatOffenderWallets.filter((w) =>
    params.topWalletAddresses.has(w.address)
  ).length;

  const anomalousVolumePct =
    totalVolumeUsd > 0 ? Number(((anomalousVolumeUsd / totalVolumeUsd) * 100).toFixed(2)) : 0;

  const passesGate =
    anomalousTradeCount >= 15 &&
    (anomalousVolumePct >= 10 || repeatOffenderWallets.length >= 3);

  return {
    totalTradeCount: params.trades.length,
    anomalousTradeCount,
    totalVolumeUsd: Number(totalVolumeUsd.toFixed(2)),
    anomalousVolumeUsd: Number(anomalousVolumeUsd.toFixed(2)),
    anomalousVolumePct,
    repeatOffenderWallets: repeatOffenderWallets.slice(0, 10),
    overlapWithTopWallets,
    passesGate,
  };
}

export function scoreLens3(params: {
  events: LiquidityEvent[];
  trades: TokenTrade[];
  reserveUsd: number;
  topClusterUsd: number;
  cexDepth: CexDepthSummary | null;
}): Lens3Score {
  let addCount = 0;
  let removeCount = 0;
  let totalAddUsd = 0;
  let totalRemoveUsd = 0;
  let maxSingleRemoveUsd = 0;

  const heavyTradeTimestampsMs = params.trades
    .filter((t) => t.isAnomalous || t.volumeInUsd >= 5_000)
    .map((t) => Date.parse(t.blockTimestamp))
    .filter((ms) => Number.isFinite(ms));

  let alignedSpikeCount = 0;
  const WINDOW_MS = 30 * 60 * 1000;

  for (const ev of params.events) {
    if (ev.kind === "add") {
      addCount++;
      totalAddUsd += ev.volumeInUsd;
    } else {
      removeCount++;
      totalRemoveUsd += ev.volumeInUsd;
      if (ev.volumeInUsd > maxSingleRemoveUsd) {
        maxSingleRemoveUsd = ev.volumeInUsd;
      }

      const evMs = Date.parse(ev.blockTimestamp);
      if (Number.isFinite(evMs) && ev.volumeInUsd >= 1_000) {
        const hasAlignedTrade = heavyTradeTimestampsMs.some(
          (tMs) => Math.abs(tMs - evMs) <= WINDOW_MS
        );
        if (hasAlignedTrade) alignedSpikeCount++;
      }
    }
  }

  const maxRemoveToReservePct =
    params.reserveUsd > 0
      ? Number(((maxSingleRemoveUsd / params.reserveUsd) * 100).toFixed(2))
      : 0;

  const dumpToDepthRatio =
    params.cexDepth && params.cexDepth.totalCostToMoveDownUsd > 0 && params.topClusterUsd > 0
      ? Number((params.topClusterUsd / params.cexDepth.totalCostToMoveDownUsd).toFixed(2))
      : null;

  const passesGate = params.events.length >= 20 && alignedSpikeCount >= 1;

  return {
    eventCount: params.events.length,
    addCount,
    removeCount,
    totalAddUsd: Number(totalAddUsd.toFixed(2)),
    totalRemoveUsd: Number(totalRemoveUsd.toFixed(2)),
    maxSingleRemoveUsd: Number(maxSingleRemoveUsd.toFixed(2)),
    maxRemoveToReservePct,
    alignedSpikeCount,
    cexDepth: params.cexDepth,
    dumpToDepthRatio,
    passesGate,
  };
}

export function evaluatePhase1Gate(evaluations: CandidateEvaluation[]): SpecimensReport {
  const totalWalletTransferSuccess = evaluations.reduce(
    (sum, e) => sum + e.lens1.walletTransferCallsSucceeded,
    0
  );
  const totalWalletBalanceSuccess = evaluations.reduce(
    (sum, e) => sum + e.lens1.walletBalanceCallsSucceeded,
    0
  );
  const stage2ProbedCount = evaluations.filter((e) => e.stage2Probed).length;
  const walletEndpointHealthy =
    stage2ProbedCount === 0
      ? false
      : totalWalletTransferSuccess > 0 || totalWalletBalanceSuccess > 0;

  const specimenA =
    [...evaluations]
      .filter((e) => e.lens1.passesGate)
      .sort(
        (a, b) =>
          b.lens1.ghostWalletsOver25k * 10 +
          b.lens1.shadowCabalPairCount * 5 +
          b.lens1.transferClusterCount * 5 -
          (a.lens1.ghostWalletsOver25k * 10 +
            a.lens1.shadowCabalPairCount * 5 +
            a.lens1.transferClusterCount * 5)
      )[0] ?? null;

  const specimenB =
    [...evaluations]
      .filter((e) => e.lens2.passesGate)
      .sort(
        (a, b) =>
          b.lens2.anomalousTradeCount +
          b.lens2.anomalousVolumePct * 3 -
          (a.lens2.anomalousTradeCount + a.lens2.anomalousVolumePct * 3)
      )[0] ?? null;

  const specimenC =
    [...evaluations]
      .filter((e) => e.lens3.passesGate)
      .sort(
        (a, b) =>
          b.lens3.alignedSpikeCount * 20 +
          b.lens3.eventCount -
          (a.lens3.alignedSpikeCount * 20 + a.lens3.eventCount)
      )[0] ?? null;

  let verdict: GateVerdict;
  let verdictReason: string;

  if (!walletEndpointHealthy) {
    verdict = "KILL";
    verdictReason =
      "Solana wallet endpoints (/transfers and /balances) returned zero successful payloads across Stage-2 probed candidates. Kill the Bubblemaps graph concept per ADR-003.";
  } else if (specimenA && specimenB && specimenC) {
    verdict = "GO";
    verdictReason =
      "All 3 Golden Specimens cleared ADR-003 thresholds. Freeze snapshots and proceed to Phase 2.";
  } else if (specimenA && specimenC && !specimenB) {
    verdict = "PARTIAL_PIVOT";
    verdictReason =
      "Lens 1 (Ghost Cabal) and Lens 3 (LP Choreography) passed, but Lens 2 (is_anomalous trades) was sparse across scanned Solana pools. Pivot Lens 2 to Synchronized Entry-Band Clustering per ADR-003.";
  } else {
    verdict = "KILL";
    verdictReason = `Insufficient passing specimens (Lens 1: ${specimenA ? "PASS" : "FAIL"}, Lens 2: ${specimenB ? "PASS" : "FAIL"}, Lens 3: ${specimenC ? "PASS" : "FAIL"}). Expand scan limit or pivot concept before writing Phase 2 code.`;
  }

  return {
    attribution: "Data by CoinGecko API",
    generatedAt: new Date().toISOString(),
    verdict,
    verdictReason,
    scannedCount: evaluations.length,
    stage2ProbedCount,
    walletEndpointHealthy,
    specimens: {
      specimenA_ghostCabal: specimenA,
      specimenB_washRing: specimenB,
      specimenC_lpChoreography: specimenC,
    },
    allCandidates: evaluations,
  };
}
