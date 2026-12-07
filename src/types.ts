export interface PoolCandidate {
  poolAddress: string;
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  dexId: string;
  reserveUsd: number;
  volume24hUsd: number;
  poolCreatedAt: string | null;
  sourceBucket?: "mature_ghost" | "lp_active" | "wash_turnover" | "trending";
}

export interface TopHolder {
  rank: number;
  address: string;
  label: string | null;
  amount: number;
  percentage: number;
  valueUsd: number;
}

export interface TopTrader {
  address: string;
  name: string | null;
  label: string | null;
  type: string | null;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  averageBuyPriceUsd: number | null;
  currentBalance: number;
  totalBuyTokenAmount: number;
}

export interface WalletTransfer {
  txHash: string;
  blockTimestamp: string;
  direction: "in" | "out";
  fromAddress: string;
  toAddress: string;
  tokenAddress: string;
  symbol: string | null;
  amount: number;
}

export interface WalletBalanceItem {
  network: string;
  tokenAddress: string;
  symbol: string;
  name: string;
  valueUsd: number;
}

export interface TokenTrade {
  txHash: string;
  blockTimestamp: string;
  kind: string;
  volumeInUsd: number;
  txFromAddress: string;
  isAnomalous: boolean;
}

export interface LiquidityEvent {
  txHash: string;
  blockNumber: number;
  blockTimestamp: string;
  kind: "add" | "remove";
  volumeInUsd: number;
  baseTokenAmount: number;
  quoteTokenAmount: number;
}

export interface CexDepthSummary {
  coinId: string;
  totalCostToMoveDownUsd: number;
  totalCostToMoveUpUsd: number;
  anomalousTickerCount: number;
  staleTickerCount: number;
  tickerCount: number;
}

export interface Lens1Score {
  topHolderCount: number;
  topTraderCount: number;
  ghostWalletsTotal: number;
  ghostWalletsOver25k: number;
  topGhostAddresses: string[];
  transferClusterCount: number;
  largestTransferClusterSize: number;
  shadowCabalPairCount: number;
  topShadowPairs: Array<{ walletA: string; walletB: string; sharedTokens: string[] }>;
  walletsProbed: number;
  walletTransferCallsSucceeded: number;
  walletBalanceCallsSucceeded: number;
  passesGate: boolean;
}

export interface Lens2Score {
  totalTradeCount: number;
  anomalousTradeCount: number;
  totalVolumeUsd: number;
  anomalousVolumeUsd: number;
  anomalousVolumePct: number;
  repeatOffenderWallets: Array<{ address: string; anomalousCount: number; anomalousVolumeUsd: number }>;
  overlapWithTopWallets: number;
  passesGate: boolean;
}

export interface Lens3Score {
  eventCount: number;
  addCount: number;
  removeCount: number;
  totalAddUsd: number;
  totalRemoveUsd: number;
  maxSingleRemoveUsd: number;
  maxRemoveToReservePct: number;
  alignedSpikeCount: number;
  cexDepth: CexDepthSummary | null;
  dumpToDepthRatio: number | null;
  passesGate: boolean;
}

export interface CandidateEvaluation {
  candidate: PoolCandidate;
  coingeckoCoinId: string | null;
  stage2Probed: boolean;
  lens1: Lens1Score;
  lens2: Lens2Score;
  lens3: Lens3Score;
  compositeScore: number;
  errors: string[];
}

export type GateVerdict = "GO" | "PARTIAL_PIVOT" | "KILL";

export interface SpecimensReport {
  attribution: "Data by CoinGecko API";
  generatedAt: string;
  verdict: GateVerdict;
  verdictReason: string;
  scannedCount: number;
  stage2ProbedCount: number;
  walletEndpointHealthy: boolean;
  specimens: {
    specimenA_ghostCabal: CandidateEvaluation | null;
    specimenB_washRing: CandidateEvaluation | null;
    specimenC_lpChoreography: CandidateEvaluation | null;
  };
  allCandidates: CandidateEvaluation[];
}
