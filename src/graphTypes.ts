import type { CexDepthSummary, PoolCandidate } from "./types.js";

export type GraphNodeType = "holder" | "ghost" | "both" | "wash_actor";

export interface GraphNode {
  id: string; // wallet address
  shortAddress: string;
  label: string | null;
  nodeType: GraphNodeType;
  clusterId: string | null;
  supplyPct: number;
  holdingUsd: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  avgBuyPriceUsd: number | null;
  totalTradeVolumeUsd: number;
  anomalousTxCount: number;
  anomalousVolumeUsd: number;
  anomalyRatio: number; // 0..1
  sharedLongTailCount: number;
  solscanUrl: string;
}

export type GraphEdgeType = "transfer" | "shadow_cabal" | "wash_loop";

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  edgeType: GraphEdgeType;
  weight: number;
  metadata: {
    transferCount?: number;
    symbols?: string[];
    sharedTokens?: string[];
    jaccardScore?: number;
    coOccurringAnomalousWindows?: number;
  };
}

export interface ClusterSummary {
  clusterId: string;
  memberCount: number;
  members: string[];
  hasTransferEdges: boolean;
  hasShadowEdges: boolean;
  totalSupplyPct: number;
  totalHoldingUsd: number;
  effectiveHoldingUsd: number;
  isPaperFdvInflated: boolean;
  totalRealizedPnlUsd: number;
  dumpToDepthRatio: number | null;
}

export interface TimelineBucket {
  bucketStartIso: string;
  bucketStartMs: number;
  organicVolumeUsd: number;
  anomalousVolumeUsd: number;
  tradeCount: number;
  anomalousTradeCount: number;
  lpAddUsd: number;
  lpRemoveUsd: number;
  lpAddCount: number;
  lpRemoveCount: number;
  activeWallets: string[];
}

export interface OverhangSummary {
  coinId: string;
  totalCostToMoveDownUsd: number;
  totalCostToMoveUpUsd: number;
  anomalousTickerCount: number;
  staleTickerCount: number;
  tickerCount: number;
  topClusterUsd: number;
  dumpToDepthRatio: number | null;
}

export interface GraphMetrics {
  nodeCount: number;
  holderCount: number;
  ghostCount: number;
  washActorCount: number;
  edgeCount: number;
  transferEdgeCount: number;
  shadowCabalEdgeCount: number;
  washLoopEdgeCount: number;
  clusterCount: number;
  organicVolumeUsd: number;
  anomalousVolumeUsd: number;
  anomalousVolumePct: number;
  lpEventCount: number;
  totalLpAddUsd: number;
  totalLpRemoveUsd: number;
  lpSupported: boolean;
}

export interface DeepsightGraph {
  attribution: "Data by CoinGecko API";
  mode: "snapshot" | "live";
  generatedAt: string;
  token: {
    mint: string;
    symbol: string;
    name: string;
    poolAddress: string;
    dexId: string;
    reserveUsd: number;
    volume24hUsd: number;
    coingeckoCoinId: string | null;
  };
  metrics: GraphMetrics;
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: ClusterSummary[];
  timeline: TimelineBucket[];
  overhang: OverhangSummary | null;
  warnings: string[];
}

export interface SpecimenMetadata {
  slug: string;
  title: string;
  lensHighlight: "ghost_cabal" | "wash_ring" | "lp_choreography";
  candidate: PoolCandidate;
}
