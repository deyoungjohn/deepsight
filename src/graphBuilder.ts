import fs from "node:fs";
import { SUPPORTED_LP_DEXES } from "./coingecko.js";
import type {
  ClusterSummary,
  DeepsightGraph,
  GraphEdge,
  GraphNode,
  GraphNodeType,
  OverhangSummary,
  TimelineBucket,
} from "./graphTypes.js";
import {
  EXCLUDED_BLUECHIP_MINTS,
  EXCLUDED_BLUECHIP_SYMBOLS,
  isGhostTrader,
} from "./scoring.js";
import type {
  CexDepthSummary,
  LiquidityEvent,
  PoolCandidate,
  TokenTrade,
  TopHolder,
  TopTrader,
  WalletBalanceItem,
  WalletTransfer,
} from "./types.js";

function toNum(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function shortAddr(addr: string): string {
  if (addr.length <= 10) return addr;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export interface GraphBuildInput {
  mode: "snapshot" | "live";
  generatedAt?: string;
  candidate: PoolCandidate;
  coingeckoCoinId: string | null;
  holders: TopHolder[];
  traders: TopTrader[];
  walletTransfers: Map<string, WalletTransfer[]>;
  walletBalances: Map<string, WalletBalanceItem[]>;
  trades: TokenTrade[];
  liquidityEvents: LiquidityEvent[];
  cexDepth: CexDepthSummary | null;
  warnings?: string[];
}

export function buildDeepsightGraph(input: GraphBuildInput): DeepsightGraph {
  const warnings = [...(input.warnings ?? [])];
  const holderByAddr = new Map(input.holders.map((h) => [h.address, h]));
  const traderByAddr = new Map(input.traders.map((t) => [t.address, t]));

  // Aggregate trade telemetry per wallet & overall organic/anomalous split
  let organicVolumeUsd = 0;
  let anomalousVolumeUsd = 0;
  const walletTradeStats = new Map<
    string,
    { totalVol: number; anomCount: number; anomVol: number; anomWindows: Set<number> }
  >();

  const WINDOW_5M_MS = 5 * 60 * 1000;
  for (const t of input.trades) {
    if (t.isAnomalous) anomalousVolumeUsd += t.volumeInUsd;
    else organicVolumeUsd += t.volumeInUsd;

    if (!t.txFromAddress) continue;
    let stat = walletTradeStats.get(t.txFromAddress);
    if (!stat) {
      stat = { totalVol: 0, anomCount: 0, anomVol: 0, anomWindows: new Set<number>() };
      walletTradeStats.set(t.txFromAddress, stat);
    }
    stat.totalVol += t.volumeInUsd;
    if (t.isAnomalous) {
      stat.anomCount++;
      stat.anomVol += t.volumeInUsd;
      const ms = Date.parse(t.blockTimestamp);
      if (Number.isFinite(ms)) {
        stat.anomWindows.add(Math.floor(ms / WINDOW_5M_MS));
      }
    }
  }

  // Select top repeat anomalous wallets to include as wash_actor nodes even if not top holders/traders
  const topWashActors = Array.from(walletTradeStats.entries())
    .filter(([, s]) => s.anomCount >= 5)
    .sort((a, b) => b[1].anomCount - a[1].anomCount)
    .slice(0, 15)
    .map(([addr]) => addr);

  // Build deduplicated node address set: all top holders + top 30 traders + top wash actors
  const nodeAddresses = new Set<string>();
  for (const h of input.holders) nodeAddresses.add(h.address);
  for (const t of input.traders.slice(0, 30)) nodeAddresses.add(t.address);
  for (const w of topWashActors) nodeAddresses.add(w);

  // Build nodes map
  const nodeMap = new Map<string, GraphNode>();
  for (const addr of nodeAddresses) {
    const h = holderByAddr.get(addr);
    const t = traderByAddr.get(addr);
    const ts = walletTradeStats.get(addr);

    const ghost = t ? isGhostTrader(t, h) : false;
    let nodeType: GraphNodeType;
    if (h && t && !ghost) {
      nodeType = "both";
    } else if (h) {
      nodeType = "holder";
    } else if (t && ghost) {
      nodeType = "ghost";
    } else if (t) {
      nodeType = "both";
    } else {
      nodeType = "wash_actor";
    }

    const totalTradeVol = ts?.totalVol ?? 0;
    const anomVol = ts?.anomVol ?? 0;
    const anomCount = ts?.anomCount ?? 0;
    const anomalyRatio =
      totalTradeVol > 0
        ? Number(Math.min(1, anomVol / totalTradeVol).toFixed(4))
        : anomCount > 0
          ? 1
          : 0;

    nodeMap.set(addr, {
      id: addr,
      shortAddress: shortAddr(addr),
      label: h?.label ?? t?.label ?? t?.name ?? null,
      nodeType,
      clusterId: null,
      supplyPct: Number((h?.percentage ?? 0).toFixed(4)),
      holdingUsd: Number((h?.valueUsd ?? 0).toFixed(2)),
      realizedPnlUsd: Number((t?.realizedPnlUsd ?? 0).toFixed(2)),
      unrealizedPnlUsd: Number((t?.unrealizedPnlUsd ?? 0).toFixed(2)),
      avgBuyPriceUsd: t?.averageBuyPriceUsd ?? null,
      totalTradeVolumeUsd: Number(totalTradeVol.toFixed(2)),
      anomalousTxCount: anomCount,
      anomalousVolumeUsd: Number(anomVol.toFixed(2)),
      anomalyRatio,
      sharedLongTailCount: 0,
      solscanUrl: `https://solscan.io/account/${addr}`,
    });
  }

  const edges: GraphEdge[] = [];
  const directTransferPairKeys = new Set<string>();

  // 1. Direct SPL transfer edges between nodes
  const transferAgg = new Map<string, { source: string; target: string; count: number; symbols: Set<string> }>();
  for (const [wallet, transfers] of input.walletTransfers.entries()) {
    if (!nodeMap.has(wallet)) continue;
    for (const tx of transfers) {
      const counterparty = tx.direction === "in" ? tx.fromAddress : tx.toAddress;
      if (!counterparty || counterparty === wallet || !nodeMap.has(counterparty)) continue;
      const [a, b] = wallet < counterparty ? [wallet, counterparty] : [counterparty, wallet];
      const key = `${a}|${b}`;
      directTransferPairKeys.add(key);
      let entry = transferAgg.get(key);
      if (!entry) {
        entry = { source: a, target: b, count: 0, symbols: new Set<string>() };
        transferAgg.set(key, entry);
      }
      entry.count++;
      if (tx.symbol) entry.symbols.add(tx.symbol);
    }
  }

  let edgeIdx = 1;
  for (const entry of transferAgg.values()) {
    edges.push({
      id: `e-tx-${edgeIdx++}`,
      source: entry.source,
      target: entry.target,
      edgeType: "transfer",
      weight: entry.count,
      metadata: {
        transferCount: entry.count,
        symbols: Array.from(entry.symbols).slice(0, 8),
      },
    });
  }

  // 2. Shadow Cabal edges (air-gapped pairs with zero direct transfers sharing >= 3 non-bluechip SPL tokens)
  const longTailByWallet = new Map<string, Map<string, string>>();
  for (const [wallet, balances] of input.walletBalances.entries()) {
    if (!nodeMap.has(wallet)) continue;
    const map = new Map<string, string>();
    for (const b of balances) {
      if (b.tokenAddress === input.candidate.tokenAddress) continue;
      if (EXCLUDED_BLUECHIP_MINTS.has(b.tokenAddress)) continue;
      if (EXCLUDED_BLUECHIP_SYMBOLS.has(b.symbol.toUpperCase())) continue;
      if (b.valueUsd < 10) continue;
      map.set(b.tokenAddress, b.symbol || shortAddr(b.tokenAddress));
    }
    longTailByWallet.set(wallet, map);
  }

  const balanceWallets = Array.from(longTailByWallet.keys());
  for (let i = 0; i < balanceWallets.length; i++) {
    for (let j = i + 1; j < balanceWallets.length; j++) {
      const a = balanceWallets[i]!;
      const b = balanceWallets[j]!;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (directTransferPairKeys.has(key)) continue;

      const mapA = longTailByWallet.get(a)!;
      const mapB = longTailByWallet.get(b)!;
      const shared: string[] = [];
      for (const [mint, sym] of mapA.entries()) {
        if (mapB.has(mint)) shared.push(sym);
      }
      if (shared.length >= 3) {
        const unionSize = new Set([...mapA.keys(), ...mapB.keys()]).size;
        const jaccard = unionSize > 0 ? Number((shared.length / unionSize).toFixed(3)) : 0;
        edges.push({
          id: `e-sc-${edgeIdx++}`,
          source: a,
          target: b,
          edgeType: "shadow_cabal",
          weight: shared.length,
          metadata: {
            sharedTokens: shared.slice(0, 15),
            jaccardScore: jaccard,
          },
        });
        const nodeA = nodeMap.get(a)!;
        const nodeB = nodeMap.get(b)!;
        nodeA.sharedLongTailCount = Math.max(nodeA.sharedLongTailCount, shared.length);
        nodeB.sharedLongTailCount = Math.max(nodeB.sharedLongTailCount, shared.length);
      }
    }
  }

  // 3. Wash-loop edges (co-occurring anomalous wallets within >= 2 shared 5-minute windows)
  const washList = topWashActors.filter((w) => nodeMap.has(w));
  for (let i = 0; i < washList.length; i++) {
    for (let j = i + 1; j < washList.length; j++) {
      const a = washList[i]!;
      const b = washList[j]!;
      const winA = walletTradeStats.get(a)?.anomWindows;
      const winB = walletTradeStats.get(b)?.anomWindows;
      if (!winA || !winB) continue;
      let sharedWindows = 0;
      for (const w of winA) {
        if (winB.has(w)) sharedWindows++;
      }
      if (sharedWindows >= 2) {
        edges.push({
          id: `e-wl-${edgeIdx++}`,
          source: a,
          target: b,
          edgeType: "wash_loop",
          weight: sharedWindows,
          metadata: {
            coOccurringAnomalousWindows: sharedWindows,
          },
        });
      }
    }
  }

  // 4. Connected-component clustering across transfer + shadow_cabal edges
  const adj = new Map<string, Array<{ to: string; type: GraphEdge["edgeType"] }>>();
  for (const e of edges) {
    if (e.edgeType !== "transfer" && e.edgeType !== "shadow_cabal") continue;
    if (!adj.has(e.source)) adj.set(e.source, []);
    if (!adj.has(e.target)) adj.set(e.target, []);
    adj.get(e.source)!.push({ to: e.target, type: e.edgeType });
    adj.get(e.target)!.push({ to: e.source, type: e.edgeType });
  }

  const visited = new Set<string>();
  const clusters: ClusterSummary[] = [];
  let clusterNum = 1;

  for (const start of adj.keys()) {
    if (visited.has(start)) continue;
    const members: string[] = [];
    let hasTransfer = false;
    let hasShadow = false;
    const queue = [start];
    visited.add(start);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      members.push(cur);
      for (const next of adj.get(cur) ?? []) {
        if (next.type === "transfer") hasTransfer = true;
        if (next.type === "shadow_cabal") hasShadow = true;
        if (!visited.has(next.to)) {
          visited.add(next.to);
          queue.push(next.to);
        }
      }
    }

    if (members.length >= 2) {
      const clusterId = `C${clusterNum++}`;
      let totalSupplyPct = 0;
      let totalHoldingUsd = 0;
      let totalRealizedPnlUsd = 0;

      for (const m of members) {
        const node = nodeMap.get(m)!;
        node.clusterId = clusterId;
        totalSupplyPct += node.supplyPct;
        totalHoldingUsd += node.holdingUsd;
        totalRealizedPnlUsd += node.realizedPnlUsd;
      }

      const cexDown = input.cexDepth?.totalCostToMoveDownUsd ?? 0;
      const poolReserve = input.candidate.reserveUsd;
      const isPaperFdvInflated =
        poolReserve > 0 && totalHoldingUsd > poolReserve * 2 && cexDown <= 0;
      const effectiveHoldingUsd = isPaperFdvInflated
        ? Number((poolReserve * Math.min(1, totalSupplyPct / 100)).toFixed(2))
        : Number(totalHoldingUsd.toFixed(2));
      clusters.push({
        clusterId,
        memberCount: members.length,
        members,
        hasTransferEdges: hasTransfer,
        hasShadowEdges: hasShadow,
        totalSupplyPct: Number(totalSupplyPct.toFixed(4)),
        totalHoldingUsd: Number(totalHoldingUsd.toFixed(2)),
        effectiveHoldingUsd,
        isPaperFdvInflated,
        totalRealizedPnlUsd: Number(totalRealizedPnlUsd.toFixed(2)),
        dumpToDepthRatio:
          cexDown > 0 && totalHoldingUsd > 0
            ? Number((totalHoldingUsd / cexDown).toFixed(2))
            : null,
      });
    }
  }

  clusters.sort((a, b) => b.totalHoldingUsd + b.totalRealizedPnlUsd - (a.totalHoldingUsd + a.totalRealizedPnlUsd));

  // 5. Synchronized 1-hour Timeline Buckets (trades + LP events + active wallets)
  const BUCKET_MS = 60 * 60 * 1000;
  const bucketMap = new Map<
    number,
    {
      organicVolumeUsd: number;
      anomalousVolumeUsd: number;
      tradeCount: number;
      anomalousTradeCount: number;
      lpAddUsd: number;
      lpRemoveUsd: number;
      lpAddCount: number;
      lpRemoveCount: number;
      activeWallets: Set<string>;
    }
  >();

  const getBucket = (ms: number) => {
    const startMs = Math.floor(ms / BUCKET_MS) * BUCKET_MS;
    let b = bucketMap.get(startMs);
    if (!b) {
      b = {
        organicVolumeUsd: 0,
        anomalousVolumeUsd: 0,
        tradeCount: 0,
        anomalousTradeCount: 0,
        lpAddUsd: 0,
        lpRemoveUsd: 0,
        lpAddCount: 0,
        lpRemoveCount: 0,
        activeWallets: new Set<string>(),
      };
      bucketMap.set(startMs, b);
    }
    return b;
  };

  for (const t of input.trades) {
    const ms = Date.parse(t.blockTimestamp);
    if (!Number.isFinite(ms)) continue;
    const b = getBucket(ms);
    b.tradeCount++;
    if (t.isAnomalous) {
      b.anomalousTradeCount++;
      b.anomalousVolumeUsd += t.volumeInUsd;
    } else {
      b.organicVolumeUsd += t.volumeInUsd;
    }
    if (t.txFromAddress && nodeMap.has(t.txFromAddress)) {
      b.activeWallets.add(t.txFromAddress);
    }
  }

  let totalLpAddUsd = 0;
  let totalLpRemoveUsd = 0;
  for (const ev of input.liquidityEvents) {
    if (ev.kind === "add") totalLpAddUsd += ev.volumeInUsd;
    else totalLpRemoveUsd += ev.volumeInUsd;

    const ms = Date.parse(ev.blockTimestamp);
    if (!Number.isFinite(ms)) continue;
    const b = getBucket(ms);
    if (ev.kind === "add") {
      b.lpAddCount++;
      b.lpAddUsd += ev.volumeInUsd;
    } else {
      b.lpRemoveCount++;
      b.lpRemoveUsd += ev.volumeInUsd;
    }
  }

  const timeline: TimelineBucket[] = Array.from(bucketMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([startMs, b]) => ({
      bucketStartIso: new Date(startMs).toISOString(),
      bucketStartMs: startMs,
      organicVolumeUsd: Number(b.organicVolumeUsd.toFixed(2)),
      anomalousVolumeUsd: Number(b.anomalousVolumeUsd.toFixed(2)),
      tradeCount: b.tradeCount,
      anomalousTradeCount: b.anomalousTradeCount,
      lpAddUsd: Number(b.lpAddUsd.toFixed(2)),
      lpRemoveUsd: Number(b.lpRemoveUsd.toFixed(2)),
      lpAddCount: b.lpAddCount,
      lpRemoveCount: b.lpRemoveCount,
      activeWallets: Array.from(b.activeWallets),
    }));

  // 6. CEX Overhang Summary
  const top5HolderUsd = input.holders.slice(0, 5).reduce((sum, h) => sum + h.valueUsd, 0);
  const largestClusterUsd = clusters[0]?.totalHoldingUsd ?? 0;
  const topClusterUsd = Math.max(largestClusterUsd, top5HolderUsd);

  const overhang: OverhangSummary | null = input.cexDepth
    ? {
        ...input.cexDepth,
        topClusterUsd: Number(topClusterUsd.toFixed(2)),
        dumpToDepthRatio:
          input.cexDepth.totalCostToMoveDownUsd > 0 && topClusterUsd > 0
            ? Number((topClusterUsd / input.cexDepth.totalCostToMoveDownUsd).toFixed(2))
            : null,
      }
    : null;

  const nodes = Array.from(nodeMap.values());
  const totalVol = organicVolumeUsd + anomalousVolumeUsd;
  const lpSupported = SUPPORTED_LP_DEXES.has(input.candidate.dexId.toLowerCase());
  if (!lpSupported) {
    warnings.push(
      `LP Choreography currently supports PumpSwap and Meteora DAMM v2 (pool DEX is ${input.candidate.dexId}).`
    );
  }

  return {
    attribution: "Data by CoinGecko API",
    mode: input.mode,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    token: {
      mint: input.candidate.tokenAddress,
      symbol: input.candidate.tokenSymbol,
      name: input.candidate.tokenName,
      poolAddress: input.candidate.poolAddress,
      dexId: input.candidate.dexId,
      reserveUsd: Number(input.candidate.reserveUsd.toFixed(2)),
      volume24hUsd: Number(input.candidate.volume24hUsd.toFixed(2)),
      coingeckoCoinId: input.coingeckoCoinId,
    },
    metrics: {
      nodeCount: nodes.length,
      holderCount: nodes.filter((n) => n.nodeType === "holder" || n.nodeType === "both").length,
      ghostCount: nodes.filter((n) => n.nodeType === "ghost").length,
      washActorCount: nodes.filter((n) => n.nodeType === "wash_actor" || n.anomalousTxCount >= 5).length,
      edgeCount: edges.length,
      transferEdgeCount: edges.filter((e) => e.edgeType === "transfer").length,
      shadowCabalEdgeCount: edges.filter((e) => e.edgeType === "shadow_cabal").length,
      washLoopEdgeCount: edges.filter((e) => e.edgeType === "wash_loop").length,
      clusterCount: clusters.length,
      organicVolumeUsd: Number(organicVolumeUsd.toFixed(2)),
      anomalousVolumeUsd: Number(anomalousVolumeUsd.toFixed(2)),
      anomalousVolumePct:
        totalVol > 0 ? Number(((anomalousVolumeUsd / totalVol) * 100).toFixed(2)) : 0,
      lpEventCount: input.liquidityEvents.length,
      totalLpAddUsd: Number(totalLpAddUsd.toFixed(2)),
      totalLpRemoveUsd: Number(totalLpRemoveUsd.toFixed(2)),
      lpSupported,
    },
    nodes,
    edges,
    clusters,
    timeline,
    overhang,
    warnings,
  };
}

/**
 * Parses a frozen Phase 1 snapshot JSON file (`data/snapshots/*.json`) directly
 * into a normalized `DeepsightGraph` with zero API calls.
 */
export function buildGraphFromRawSnapshot(raw: any): DeepsightGraph {
  const candidate: PoolCandidate = raw.candidate;
  const coingeckoCoinId: string | null =
    raw?.tokenInfo?.data?.attributes?.coingecko_coin_id ?? null;

  const rawHolders: any[] = Array.isArray(raw?.topHolders?.data?.attributes?.holders)
    ? raw.topHolders.data.attributes.holders
    : [];
  const holders: TopHolder[] = rawHolders
    .map((h) => ({
      rank: toNum(h.rank),
      address: String(h.address ?? ""),
      label: h.label ? String(h.label) : null,
      amount: toNum(h.amount),
      percentage: toNum(h.percentage),
      valueUsd: toNum(h.value),
    }))
    .filter((h) => h.address.length > 0);

  const rawTraders: any[] = Array.isArray(raw?.topTraders?.data?.attributes?.traders)
    ? raw.topTraders.data.attributes.traders
    : [];
  const traders: TopTrader[] = rawTraders
    .map((t) => ({
      address: String(t.address ?? ""),
      name: t.name ? String(t.name) : null,
      label: t.label ? String(t.label) : null,
      type: t.type ? String(t.type) : null,
      realizedPnlUsd: toNum(t.realized_pnl_usd),
      unrealizedPnlUsd: toNum(t.unrealized_pnl_usd),
      averageBuyPriceUsd: toNullableNum(t.average_buy_price_usd),
      currentBalance: toNum(t.token_balance ?? t.current_balance ?? t.balance),
      totalBuyTokenAmount: toNum(t.total_buy_token_amount),
    }))
    .filter((t) => t.address.length > 0);

  // Merge tradesPages + lpWindowTrades (deduplicating by tx_hash + block_timestamp)
  const trades: TokenTrade[] = [];
  const seenTx = new Set<string>();
  const pushTradeRows = (rows: any[]) => {
    for (const row of rows) {
      const a = row?.attributes ?? {};
      const txHash = String(a.tx_hash ?? "");
      const ts = String(a.block_timestamp ?? "");
      const dedupeKey = `${txHash}|${ts}|${a.volume_in_usd ?? ""}`;
      if (txHash && seenTx.has(dedupeKey)) continue;
      if (txHash) seenTx.add(dedupeKey);
      trades.push({
        txHash,
        blockTimestamp: ts,
        kind: String(a.kind ?? ""),
        volumeInUsd: toNum(a.volume_in_usd),
        txFromAddress: String(a.tx_from_address ?? ""),
        isAnomalous: Boolean(a.is_anomalous),
      });
    }
  };

  if (Array.isArray(raw?.tradesPages)) {
    for (const page of raw.tradesPages) {
      if (Array.isArray(page?.data)) pushTradeRows(page.data);
    }
  }
  if (Array.isArray(raw?.lpWindowTrades?.data)) {
    pushTradeRows(raw.lpWindowTrades.data);
  }

  // Liquidity events (may be array of pages or single response)
  const liquidityEvents: LiquidityEvent[] = [];
  const lpPages = Array.isArray(raw?.liquidityEvents)
    ? raw.liquidityEvents
    : raw?.liquidityEvents
      ? [raw.liquidityEvents]
      : [];
  for (const page of lpPages) {
    const rows: any[] = Array.isArray(page?.data) ? page.data : [];
    for (const row of rows) {
      const a = row?.attributes ?? {};
      liquidityEvents.push({
        txHash: String(a.tx_hash ?? ""),
        blockNumber: toNum(a.block_number),
        blockTimestamp: String(a.block_timestamp ?? ""),
        kind: a.kind === "remove" ? "remove" : "add",
        volumeInUsd: toNum(a.volume_in_usd),
        baseTokenAmount: toNum(a.base_token_amount),
        quoteTokenAmount: toNum(a.quote_token_amount),
      });
    }
  }

  // Wallet transfers & balances (already normalized objects in snapshot)
  const walletTransfers = new Map<string, WalletTransfer[]>();
  if (raw?.walletTransfers && typeof raw.walletTransfers === "object") {
    for (const [wallet, list] of Object.entries(raw.walletTransfers)) {
      if (Array.isArray(list)) walletTransfers.set(wallet, list as WalletTransfer[]);
    }
  }

  const walletBalances = new Map<string, WalletBalanceItem[]>();
  if (raw?.walletBalances && typeof raw.walletBalances === "object") {
    for (const [wallet, list] of Object.entries(raw.walletBalances)) {
      if (Array.isArray(list)) walletBalances.set(wallet, list as WalletBalanceItem[]);
    }
  }

  // CEX Tickers Depth
  let cexDepth: CexDepthSummary | null = null;
  if (coingeckoCoinId && Array.isArray(raw?.cexTickers?.tickers)) {
    let totalDown = 0;
    let totalUp = 0;
    let anomCount = 0;
    let staleCount = 0;
    for (const t of raw.cexTickers.tickers) {
      totalDown += toNum(t.cost_to_move_down_usd);
      totalUp += toNum(t.cost_to_move_up_usd);
      if (t.is_anomaly) anomCount++;
      if (t.is_stale) staleCount++;
    }
    cexDepth = {
      coinId: coingeckoCoinId,
      totalCostToMoveDownUsd: totalDown,
      totalCostToMoveUpUsd: totalUp,
      anomalousTickerCount: anomCount,
      staleTickerCount: staleCount,
      tickerCount: raw.cexTickers.tickers.length,
    };
  }

  return buildDeepsightGraph({
    mode: "snapshot",
    generatedAt: raw.capturedAt,
    candidate,
    coingeckoCoinId,
    holders,
    traders,
    walletTransfers,
    walletBalances,
    trades,
    liquidityEvents,
    cexDepth,
  });
}

export function buildGraphFromSnapshotFile(filePath: string): DeepsightGraph {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return buildGraphFromRawSnapshot(raw);
}
