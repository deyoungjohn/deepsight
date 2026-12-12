import type { LiquidityEvent, TokenTrade, TopHolder, TopTrader } from "./types.js";

export type TradingSession =
  | "US_RTH"
  | "ASIA_OVERNIGHT"
  | "EUROPE_PREMARKET"
  | "US_AFTER_HOURS"
  | "WEEKEND";

export interface RwaAssetSummary {
  rwaId: string;
  symbol: string;
  name: string;
  assetClass: string;
  image?: string | null;
  currentPriceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  priceChange7dPct?: number | null;
  priceChange30dPct?: number | null;
  sparkline7d?: number[];
}

export interface StockWrapperToken {
  rwaId: string;
  underlyingSymbol: string;
  underlyingName: string;
  issuer: string;
  tokenSymbol: string;
  tokenName: string;
  mint: string;
  coinId: string | null;
  priceUsd: number;
  volume24hUsd: number;
  marketCapUsd: number;
  topPools: StockPoolSnapshot[];
}

export interface StockPoolSnapshot {
  poolAddress: string;
  dexId: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  supportsLiquidityEvents: boolean;
  poolCreatedAt: string | null;
}

export interface WalletPnlSummary {
  walletAddress: string;
  network: "solana";
  totalRealizedPnlUsd: number;
  totalUnrealizedPnlUsd: number;
  totalTokensTraded: number;
  totalTrades?: number;
  tier: "SMART_MONEY" | "PROFITABLE" | "NEUTRAL" | "UNPROFITABLE";
}

export interface EnrichedEquityTrade extends TokenTrade {
  session: TradingSession;
  wrapperSymbol: string;
  issuer: string;
  walletPnl: WalletPnlSummary | null;
}

export interface SessionStats {
  session: TradingSession;
  tradeCount: number;
  volumeUsd: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  netFlowUsd: number;
  buySharePct: number;
  anomalousVolumePct: number;
}

export interface CrossIssuerParity {
  underlyingSymbol: string;
  wrapperCount: number;
  referenceCloseUsd: number | null;
  cheapestWrapper: { symbol: string; issuer: string; mint: string; priceUsd: number } | null;
  richestWrapper: { symbol: string; issuer: string; mint: string; priceUsd: number } | null;
  maxSpreadBps: number;
  medianPriceUsd: number;
  offHoursDriftBps: number | null;
}

export interface StockLens1Score {
  topHolderCount: number;
  topTraderCount: number;
  smartMoneyWalletCount: number;
  smartMoneyNetFlowUsd: number;
  retailNetFlowUsd: number;
  crossWrapperSharedWallets: string[];
  topSmartMoneyWallets: WalletPnlSummary[];
  convictionBias: "BULLISH" | "BEARISH" | "NEUTRAL";
}

export interface StockLens2Score {
  totalTradeCount: number;
  totalVolumeUsd: number;
  offHoursVolumeSharePct: number;
  anomalousTradeCount: number;
  anomalousVolumePct: number;
  sessions: SessionStats[];
  recentEnrichedTrades: EnrichedEquityTrade[];
}

export interface RwaVenueTicker {
  market: string;
  base: string;
  target: string;
  lastUsd: number;
  volumeUsd: number;
  isAnomaly: boolean;
  isStale: boolean;
}

export interface LpDrainAlert {
  level: "NONE" | "PRE_CLOSE_WATCH" | "LP_DRAIN_WARNING" | "CRITICAL_PRE_CLOSE_DRAIN";
  isPreCloseWindow: boolean;
  lpRemovalSharePct: number;
  reserveDropPct: number | null;
  label: string;
  reason: string;
}

export interface ExitSlippageTier {
  orderSizeUsd: number;
  label: string;
  slippageBps: number | null;
  severity: "LOW" | "MODERATE" | "HIGH" | "SEVERE" | "NO_LIQUIDITY";
  poolName: string | null;
  poolDexId: string | null;
  poolReserveUsd: number;
}

export interface WrapperVelocityMetric {
  mint: string;
  tokenSymbol: string;
  issuer: string;
  volume24hUsd: number;
  reserveUsd: number;
  marketCapUsd: number;
  dexTurnoverRatio: number | null;
  mcapVelocityPct: number | null;
  regime: "Active arb" | "Moderate" | "Idle / hold";
}

export interface ChainFragmentationBucket {
  id: "solana_dex" | "other_dex" | "cex";
  label: string;
  volume24hUsd: number;
  sharePct: number;
  venueCount: number;
  topVenues: string[];
}

export interface ChainFragmentationSummary {
  totalVolume24hUsd: number;
  totalVenueCount: number;
  solanaSharePct: number;
  otherChainsSharePct: number;
  cexSharePct: number;
  buckets: ChainFragmentationBucket[];
}

export interface BasisHistoryPoint {
  tsMs: number;
  dateLabel: string;
  priceUsd: number;
  referenceUsd: number;
  driftBps: number;
  isOffHours: boolean;
}

export interface BasisHistory30d {
  windowDays: 30;
  points: BasisHistoryPoint[];
  latestDriftBps: number | null;
  maxAbsDriftBps: number;
  peakDriftBps: number;
  peakDriftDate: string | null;
  avgAbsDriftBps: number;
}

export interface StockLens3Score {
  parity: CrossIssuerParity;
  totalSolanaReserveUsd: number;
  dexBreakdown: Array<{ dexId: string; poolCount: number; reserveUsd: number; volume24hUsd: number }>;
  meteoraLpEvents: LiquidityEvent[];
  reserveDeltaPct24h: number | null;
  rwaQuotedPoolCount: number;
  depegSeverity: "NORMAL" | "ELEVATED" | "SEVERE";
  lpDrainAlert?: LpDrainAlert;
  rwaTickers?: RwaVenueTicker[];
  exitSlippageTiers?: ExitSlippageTier[];
  sunday100kSlippageBps?: number | null;
  wrapperVelocities?: WrapperVelocityMetric[];
  chainFragmentation?: ChainFragmentationSummary | null;
  basisHistory30d?: BasisHistory30d | null;
}

export interface StockEvaluation {
  attribution: "Data by CoinGecko API";
  mode?: "live" | "preview";
  generatedAt: string;
  rwaId: string;
  underlyingSymbol: string;
  underlyingName: string;
  wrappers: StockWrapperToken[];
  lens1: StockLens1Score;
  lens2: StockLens2Score;
  lens3: StockLens3Score;
  compositeRiskScore: number;
  insightHeadline: string;
  errors: string[];
}

export interface StockQuotedPool {
  poolAddress: string;
  dexId: string;
  name: string;
  baseSymbol: string;
  baseAddress: string;
  quoteSymbol: string;
  quoteAddress: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
}

export interface WalletEquityHoldingAudit {
  mint: string;
  tokenSymbol: string;
  underlyingSymbol: string;
  issuer: string;
  valueUsd: number;
  wrapperSpreadBps: number;
  offHoursDriftBps: number | null;
  totalPoolReserveUsd: number;
  depegSeverity: "NORMAL" | "ELEVATED" | "SEVERE" | "UNSCORED";
  warning: string | null;
  livePriceUsd?: number | null;
  averageBuyPriceUsd?: number | null;
  realizedPnlUsd?: number;
  unrealizedPnlUsd?: number;
  totalBuyCount?: number;
  totalSellCount?: number;
  primaryPoolReserveUsd?: number;
  poolDepthSharePct?: number | null;
  estimatedExitImpactBps?: number | null;
}

export interface WalletRotationSuggestion {
  underlyingSymbol: string;
  type: "cheaper_wrapper" | "duplicate_exposure";
  fromSymbol: string;
  fromIssuer: string;
  toSymbol?: string;
  toIssuer?: string;
  positionValueUsd: number;
  spreadSavingsBps: number;
  estimatedSavingsUsd: number;
  concentrationBeforePct?: number;
  concentrationAfterPct?: number;
  message: string;
}

export interface WalletRiskPillar {
  id: string;
  label: string;
  score: number;
  status: "GOOD" | "WATCH" | "RISK";
  detail: string;
}

export interface WalletRiskScorecard {
  grade: "A" | "B" | "C" | "D" | "F" | "N/A";
  score: number | null;
  hhi: number;
  pillars: WalletRiskPillar[];
  flags: string[];
}

export interface WalletSessionDnaBucket {
  session: TradingSession;
  tradeCount: number;
  volumeUsd: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  sharePct: number;
}

export interface WalletRecentEquitySwap {
  timestamp: string;
  session: TradingSession;
  kind: "buy" | "sell";
  symbol: string;
  underlyingSymbol: string;
  volumeUsd: number;
  dex: string;
  txHash: string;
}

export interface WalletAuditCoreStage {
  attribution: "Data by CoinGecko API";
  stage: "core";
  generatedAt: string;
  walletAddress: string;
  resolvedDomain?: string | null;
  walletPnl: WalletPnlSummary | null;
  equityRealizedPnlUsd: number;
  equityUnrealizedPnlUsd: number;
  equityTotalPnlUsd: number;
  totalEquityValueUsd: number;
  matchedRwaUniverseCount: number;
  detectedTickers: string[];
  holdings: WalletEquityHoldingAudit[];
  issuerConcentration: Array<{ issuer: string; sharePct: number; valueUsd: number }>;
  summaryHeadline: string;
}

export interface WalletAuditRiskStage {
  attribution: "Data by CoinGecko API";
  stage: "risk";
  generatedAt: string;
  walletAddress: string;
  enrichedHoldings: WalletEquityHoldingAudit[];
  issuerConcentration: Array<{ issuer: string; sharePct: number; valueUsd: number }>;
  riskScorecard: WalletRiskScorecard;
  rotationSuggestions: WalletRotationSuggestion[];
  activeWarningCount: number;
}

export interface WalletAuditActivityStage {
  attribution: "Data by CoinGecko API";
  stage: "activity";
  generatedAt: string;
  walletAddress: string;
  totalEquityTrades: number;
  totalEquityVolumeUsd: number;
  buySharePct: number;
  offHoursSharePct: number;
  dominantSession: TradingSession | null;
  sessions: WalletSessionDnaBucket[];
  preferredDexes: Array<{ dex: string; tradeCount: number; volumeUsd: number; sharePct: number }>;
  recentSwaps: WalletRecentEquitySwap[];
}

export interface WalletEquityAudit {
  attribution: "Data by CoinGecko API";
  generatedAt: string;
  walletAddress: string;
  walletPnl: WalletPnlSummary | null;
  totalEquityValueUsd: number;
  holdings: WalletEquityHoldingAudit[];
  issuerConcentration: Array<{ issuer: string; sharePct: number; valueUsd: number }>;
  summaryHeadline: string;
}

export interface HoldersChartPoint {
  timestamp: string;
  holders: number;
}

export interface WrapperAnalysisBundle {
  wrapper: StockWrapperToken;
  holders: TopHolder[];
  traders: TopTrader[];
  trades: TokenTrade[];
  lpEvents: LiquidityEvent[];
}

export interface WalletPnlTokenStat {
  address: string;
  symbol: string;
  name: string;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  averageBuyPriceUsd: number;
  averageSellPriceUsd: number;
  totalBuyCount: number;
  totalSellCount: number;
  totalBuyUsd: number;
  totalSellUsd: number;
}

export interface WalletTradeItem {
  timestamp: string;
  kind: "buy" | "sell";
  fromTokenAddress: string;
  toTokenAddress: string;
  volumeUsd: number;
  priceToUsd: number;
  priceFromUsd: number;
  dex: string;
  txHash: string;
}

export interface WrappedWeeklyPoint {
  weekIndex: number;
  dateIso: string;
  label: string;
  cumulativePnlUsd: number;
  portfolioValueUsd: number;
  pctReturn: number;
}

export interface WrappedNotableBuy {
  id: string;
  weekIndex: number;
  dateIso: string;
  dateLabel: string;
  symbol: string;
  underlyingSymbol: string;
  issuer: string;
  usdAmount: number;
  priceUsd: number;
}

export interface WalletWrapped2026 {
  attribution: "Data by CoinGecko API";
  generatedAt: string;
  year: 2026;
  isDemo: boolean;
  hasEquityActivity: boolean;
  walletAddress: string;
  displayLabel: string;
  resolvedDomain: string | null;
  firstBuyDateIso: string | null;
  firstBuyLabel: string;
  totalStockPnlUsd: number;
  totalStockPnlPct: number;
  totalInvestedUsd: number;
  currentHoldingsValueUsd: number;
  topStockSymbol: string;
  topStockPnlUsd: number;
  topIssuer: string;
  totalEquityTrades: number;
  distinctStocksTraded: number;
  winRatePct: number;
  weeklyCurve: WrappedWeeklyPoint[];
  notableBuys: WrappedNotableBuy[];
  holdings: Array<{
    symbol: string;
    underlyingSymbol: string;
    issuer: string;
    valueUsd: number;
    pnlUsd: number;
  }>;
  longestStreakDays?: number;
  longestStreakRange?: string;
  avgTradesPerDay?: number;
  monthlyTradeCounts?: number[];
  peakMonthLabel?: string;
  peakMonthTrades?: number;
  peakDayOfWeek?: string;
  peakDayTrades?: number;
  topFiveStocks?: Array<{
    symbol: string;
    sharePct: number;
    valueUsd: number;
  }>;
  summaryHeadline: string;
}
