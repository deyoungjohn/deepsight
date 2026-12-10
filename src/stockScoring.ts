import type {
  CrossIssuerParity,
  EnrichedEquityTrade,
  LpDrainAlert,
  RwaVenueTicker,
  SessionStats,
  StockEvaluation,
  StockLens1Score,
  StockLens2Score,
  StockLens3Score,
  StockWrapperToken,
  TradingSession,
  WalletPnlSummary,
  WrapperAnalysisBundle,
} from "./stockTypes.js";
import type { LiquidityEvent } from "./types.js";

const ET_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Classifies an ISO UTC timestamp into U.S. Eastern trading-session regimes.
 * Handles DST automatically via America/New_York Intl timezone rules.
 */
export function classifyTradingSession(isoTimestamp: string): TradingSession {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return "US_RTH";

  const parts = ET_FORMATTER.formatToParts(d);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "12") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const minsOfDay = hour * 60 + minute;

  if (weekday === "Sat" || (weekday === "Sun" && minsOfDay < 20 * 60)) {
    return "WEEKEND";
  }
  if (weekday === "Fri" && minsOfDay >= 20 * 60) {
    return "WEEKEND";
  }
  if (minsOfDay >= 9 * 60 + 30 && minsOfDay < 16 * 60) {
    return "US_RTH";
  }
  if (minsOfDay >= 16 * 60 && minsOfDay < 20 * 60) {
    return "US_AFTER_HOURS";
  }
  if (minsOfDay >= 20 * 60 || minsOfDay < 3 * 60) {
    return "ASIA_OVERNIGHT";
  }
  return "EUROPE_PREMARKET";
}

/**
 * Finds the most recent price point inside U.S. Regular Trading Hours (09:30-16:00 ET)
 * from a CoinGecko market_chart series to anchor off-hours divergence.
 */
function getEtDateKey(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

export function findLastRegularClosePrice(
  priceSeries: Array<[number, number]>,
  nowMs = Date.now()
): number | null {
  if (priceSeries.length === 0) return null;
  const nowInRth = classifyTradingSession(new Date(nowMs).toISOString()) === "US_RTH";
  const todayEt = getEtDateKey(nowMs);

  for (let i = priceSeries.length - 1; i >= 0; i--) {
    const [tsMs, price] = priceSeries[i]!;
    if (price <= 0) continue;
    if (classifyTradingSession(new Date(tsMs).toISOString()) !== "US_RTH") continue;
    // During active U.S. RTH, skip same-day points so we anchor against the previous 16:00 ET close
    // rather than comparing the live token price against itself (0 bps artifact).
    if (nowInRth && getEtDateKey(tsMs) === todayEt) continue;
    return price;
  }

  // Fallback for daily/coarse series: use the prior completed candle, never the current live tick
  if (priceSeries.length >= 2) {
    const prev = priceSeries[priceSeries.length - 2]![1];
    if (prev > 0) return prev;
  }
  return null;
}

export function computeCrossIssuerParity(
  underlyingSymbol: string,
  wrappers: StockWrapperToken[],
  referenceCloseUsd: number | null,
  session?: TradingSession
): CrossIssuerParity {
  const tradable = wrappers.filter((w) => {
    if (w.priceUsd <= 0) return false;
    const totalRes = w.topPools.reduce((acc, p) => acc + p.reserveUsd, 0);
    return totalRes >= 5_000 || w.volume24hUsd > 0;
  });
  const poolForSpread = tradable.length >= 2 ? tradable : tradable.length === 1 ? tradable : wrappers;
  const priced = poolForSpread.filter((w) => w.priceUsd > 0).sort((a, b) => a.priceUsd - b.priceUsd);
  if (priced.length === 0) {
    return {
      underlyingSymbol,
      wrapperCount: wrappers.length,
      referenceCloseUsd,
      cheapestWrapper: null,
      richestWrapper: null,
      maxSpreadBps: 0,
      medianPriceUsd: 0,
      offHoursDriftBps: null,
    };
  }

  const cheapest = priced[0]!;
  const richest = priced[priced.length - 1]!;
  const mid = Math.floor(priced.length / 2);
  const medianPriceUsd =
    priced.length % 2 === 1
      ? priced[mid]!.priceUsd
      : (priced[mid - 1]!.priceUsd + priced[mid]!.priceUsd) / 2;

  const maxSpreadBps =
    cheapest.priceUsd > 0
      ? Math.round(((richest.priceUsd - cheapest.priceUsd) / cheapest.priceUsd) * 10_000)
      : 0;

  const isRth = session === "US_RTH";
  const offHoursDriftBps =
    !isRth && referenceCloseUsd && referenceCloseUsd > 0
      ? Math.round(((medianPriceUsd - referenceCloseUsd) / referenceCloseUsd) * 10_000)
      : null;

  return {
    underlyingSymbol,
    wrapperCount: wrappers.length,
    referenceCloseUsd,
    cheapestWrapper: {
      symbol: cheapest.tokenSymbol,
      issuer: cheapest.issuer,
      mint: cheapest.mint,
      priceUsd: cheapest.priceUsd,
    },
    richestWrapper: {
      symbol: richest.tokenSymbol,
      issuer: richest.issuer,
      mint: richest.mint,
      priceUsd: richest.priceUsd,
    },
    maxSpreadBps,
    medianPriceUsd,
    offHoursDriftBps,
  };
}

export function scoreStockLens1(
  bundles: WrapperAnalysisBundle[],
  enrichedTrades: EnrichedEquityTrade[],
  walletPnlMap: Map<string, WalletPnlSummary>
): StockLens1Score {
  const walletToWrappers = new Map<string, Set<string>>();
  let topHolderCount = 0;
  let topTraderCount = 0;

  for (const b of bundles) {
    topHolderCount += b.holders.length;
    topTraderCount += b.traders.length;
    for (const h of b.holders) {
      const set = walletToWrappers.get(h.address) ?? new Set<string>();
      set.add(b.wrapper.mint);
      walletToWrappers.set(h.address, set);
    }
    for (const t of b.traders) {
      const set = walletToWrappers.get(t.address) ?? new Set<string>();
      set.add(b.wrapper.mint);
      walletToWrappers.set(t.address, set);
    }
  }

  const crossWrapperSharedWallets = [...walletToWrappers.entries()]
    .filter(([, mints]) => mints.size >= 2)
    .map(([addr]) => addr);

  let smartMoneyNetFlowUsd = 0;
  let retailNetFlowUsd = 0;

  for (const tr of enrichedTrades) {
    const sign = tr.kind.toLowerCase() === "buy" ? 1 : -1;
    if (tr.walletPnl && (tr.walletPnl.tier === "SMART_MONEY" || tr.walletPnl.tier === "PROFITABLE")) {
      smartMoneyNetFlowUsd += sign * tr.volumeInUsd;
    } else {
      retailNetFlowUsd += sign * tr.volumeInUsd;
    }
  }

  const topSmartMoneyWallets = [...walletPnlMap.values()]
    .filter((w) => w.tier === "SMART_MONEY" || w.tier === "PROFITABLE")
    .sort((a, b) => b.totalRealizedPnlUsd - a.totalRealizedPnlUsd)
    .slice(0, 10);

  const convictionBias: StockLens1Score["convictionBias"] =
    smartMoneyNetFlowUsd > 1_000
      ? "BULLISH"
      : smartMoneyNetFlowUsd < -1_000
        ? "BEARISH"
        : "NEUTRAL";

  return {
    topHolderCount,
    topTraderCount,
    smartMoneyWalletCount: topSmartMoneyWallets.length,
    smartMoneyNetFlowUsd: Math.round(smartMoneyNetFlowUsd),
    retailNetFlowUsd: Math.round(retailNetFlowUsd),
    crossWrapperSharedWallets: crossWrapperSharedWallets.slice(0, 20),
    topSmartMoneyWallets,
    convictionBias,
  };
}

export function scoreStockLens2(enrichedTrades: EnrichedEquityTrade[]): StockLens2Score {
  const order: TradingSession[] = [
    "US_RTH",
    "US_AFTER_HOURS",
    "ASIA_OVERNIGHT",
    "EUROPE_PREMARKET",
    "WEEKEND",
  ];
  const buckets = new Map<
    TradingSession,
    { count: number; vol: number; buy: number; sell: number; anomVol: number }
  >();
  for (const s of order) {
    buckets.set(s, { count: 0, vol: 0, buy: 0, sell: 0, anomVol: 0 });
  }

  let totalVolumeUsd = 0;
  let offHoursVolumeUsd = 0;
  let anomalousTradeCount = 0;
  let anomalousVolumeUsd = 0;

  for (const tr of enrichedTrades) {
    const b = buckets.get(tr.session)!;
    b.count++;
    b.vol += tr.volumeInUsd;
    totalVolumeUsd += tr.volumeInUsd;
    if (tr.session !== "US_RTH") offHoursVolumeUsd += tr.volumeInUsd;
    if (tr.kind.toLowerCase() === "buy") b.buy += tr.volumeInUsd;
    else b.sell += tr.volumeInUsd;
    if (tr.isAnomalous) {
      anomalousTradeCount++;
      anomalousVolumeUsd += tr.volumeInUsd;
      b.anomVol += tr.volumeInUsd;
    }
  }

  const sessions: SessionStats[] = order.map((session) => {
    const b = buckets.get(session)!;
    return {
      session,
      tradeCount: b.count,
      volumeUsd: Math.round(b.vol),
      buyVolumeUsd: Math.round(b.buy),
      sellVolumeUsd: Math.round(b.sell),
      netFlowUsd: Math.round(b.buy - b.sell),
      buySharePct: b.vol > 0 ? Number(((b.buy / b.vol) * 100).toFixed(1)) : 0,
      anomalousVolumePct: b.vol > 0 ? Number(((b.anomVol / b.vol) * 100).toFixed(1)) : 0,
    };
  });

  return {
    totalTradeCount: enrichedTrades.length,
    totalVolumeUsd: Math.round(totalVolumeUsd),
    offHoursVolumeSharePct:
      totalVolumeUsd > 0 ? Number(((offHoursVolumeUsd / totalVolumeUsd) * 100).toFixed(1)) : 0,
    anomalousTradeCount,
    anomalousVolumePct:
      totalVolumeUsd > 0 ? Number(((anomalousVolumeUsd / totalVolumeUsd) * 100).toFixed(1)) : 0,
    sessions,
    recentEnrichedTrades: enrichedTrades.slice(0, 50),
  };
}

/**
 * Detects whether an ISO timestamp falls inside the Friday 13:00-16:00 ET pre-close
 * liquidity-pull window ahead of the weekend U.S. equity close.
 */
export function isFridayPreCloseWindow(isoTimestamp = new Date().toISOString()): boolean {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return false;
  const parts = ET_FORMATTER.formatToParts(d);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "12") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const minsOfDay = hour * 60 + minute;
  return weekday === "Fri" && minsOfDay >= 13 * 60 && minsOfDay < 16 * 60;
}

/**
 * Evaluates pre-depeg LP drain early warnings (>15% reserve drop or heavy LP removals,
 * amplified during the Friday 13:00-16:00 ET pre-close window).
 */
export function computeLpDrainAlert(
  lpEvents: LiquidityEvent[],
  reserveDeltaPct24h: number | null,
  nowIso = new Date().toISOString()
): LpDrainAlert {
  const isPreCloseWindow = isFridayPreCloseWindow(nowIso);
  let removeUsd = 0;
  let totalEventUsd = 0;
  for (const ev of lpEvents) {
    const usd = Math.max(0, Number(ev.volumeInUsd ?? 0));
    totalEventUsd += usd;
    if (ev.kind === "remove") {
      removeUsd += usd;
    }
  }
  const lpRemovalSharePct =
    totalEventUsd > 0 ? Number(((removeUsd / totalEventUsd) * 100).toFixed(1)) : 0;
  const reserveDropPct =
    reserveDeltaPct24h !== null && reserveDeltaPct24h < 0
      ? Number(Math.abs(reserveDeltaPct24h).toFixed(1))
      : null;

  const heavyDrain =
    (reserveDropPct !== null && reserveDropPct >= 15) ||
    (lpRemovalSharePct >= 70 && removeUsd >= 25_000);

  if (heavyDrain && isPreCloseWindow) {
    return {
      level: "CRITICAL_PRE_CLOSE_DRAIN",
      isPreCloseWindow: true,
      lpRemovalSharePct,
      reserveDropPct,
      label: reserveDropPct !== null ? `PRE-CLOSE LP DRAIN -${reserveDropPct}%` : "PRE-CLOSE LP DRAIN",
      reason: `Market makers are pulling Solana pool liquidity ahead of Friday 16:00 ET close (${
        reserveDropPct !== null ? `-${reserveDropPct}% reserve drop` : `${lpRemovalSharePct}% LP removals`
      }).`,
    };
  }
  if (heavyDrain) {
    return {
      level: "LP_DRAIN_WARNING",
      isPreCloseWindow,
      lpRemovalSharePct,
      reserveDropPct,
      label: reserveDropPct !== null ? `LP DRAIN -${reserveDropPct}%` : `LP DRAIN ${lpRemovalSharePct}%`,
      reason: `Pool liquidity is draining rapidly (${
        reserveDropPct !== null ? `-${reserveDropPct}% reserve change` : `${lpRemovalSharePct}% removal flow`
      }), raising pre-depeg slippage risk.`,
    };
  }
  if (isPreCloseWindow) {
    return {
      level: "PRE_CLOSE_WATCH",
      isPreCloseWindow: true,
      lpRemovalSharePct,
      reserveDropPct,
      label: "FRI PRE-CLOSE WATCH",
      reason: "Inside the Friday 13:00-16:00 ET window when Solana stock market makers typically thin weekend liquidity.",
    };
  }
  return {
    level: "NONE",
    isPreCloseWindow: false,
    lpRemovalSharePct,
    reserveDropPct,
    label: "LP STABLE",
    reason: "No material pre-depeg liquidity drain detected.",
  };
}

export function scoreStockLens3(
  parity: CrossIssuerParity,
  bundles: WrapperAnalysisBundle[],
  rwaQuotedPoolCount: number,
  reserveDeltaPct24h: number | null = null,
  rwaTickers: RwaVenueTicker[] = [],
  nowIso = new Date().toISOString()
): StockLens3Score {
  const dexMap = new Map<string, { poolCount: number; reserveUsd: number; volume24hUsd: number }>();
  const meteoraLpEvents = bundles.flatMap((b) => b.lpEvents);
  let totalSolanaReserveUsd = 0;

  for (const b of bundles) {
    for (const p of b.wrapper.topPools) {
      totalSolanaReserveUsd += p.reserveUsd;
      const prev = dexMap.get(p.dexId) ?? { poolCount: 0, reserveUsd: 0, volume24hUsd: 0 };
      prev.poolCount += 1;
      prev.reserveUsd += p.reserveUsd;
      prev.volume24hUsd += p.volume24hUsd;
      dexMap.set(p.dexId, prev);
    }
  }

  const isRth = classifyTradingSession(nowIso) === "US_RTH";
  const absDrift = isRth ? 0 : Math.abs(parity.offHoursDriftBps ?? 0);
  const worstBps = Math.max(parity.maxSpreadBps, absDrift);
  const depegSeverity: StockLens3Score["depegSeverity"] =
    worstBps >= 150 ? "SEVERE" : worstBps >= 50 ? "ELEVATED" : "NORMAL";

  return {
    parity,
    totalSolanaReserveUsd: Math.round(totalSolanaReserveUsd),
    dexBreakdown: [...dexMap.entries()]
      .map(([dexId, stats]) => ({
        dexId,
        poolCount: stats.poolCount,
        reserveUsd: Math.round(stats.reserveUsd),
        volume24hUsd: Math.round(stats.volume24hUsd),
      }))
      .sort((a, b) => b.reserveUsd - a.reserveUsd),
    meteoraLpEvents: meteoraLpEvents.slice(0, 40),
    reserveDeltaPct24h,
    rwaQuotedPoolCount,
    depegSeverity,
    lpDrainAlert: computeLpDrainAlert(meteoraLpEvents, reserveDeltaPct24h, nowIso),
    rwaTickers: rwaTickers.slice(0, 15),
  };
}

export function buildPlainEnglishInsight(
  symbol: string,
  lens1: StockLens1Score,
  lens2: StockLens2Score,
  lens3: StockLens3Score
): string {
  const parts: string[] = [];
  if (lens3.parity.wrapperCount >= 2 && lens3.parity.maxSpreadBps > 0) {
    parts.push(
      `${symbol} wrappers span ${lens3.parity.maxSpreadBps} bps (${lens3.parity.cheapestWrapper?.symbol} cheapest vs ${lens3.parity.richestWrapper?.symbol})`
    );
  } else if (lens3.parity.offHoursDriftBps !== null) {
    const dir = lens3.parity.offHoursDriftBps >= 0 ? "+" : "";
    parts.push(`${symbol} trades ${dir}${lens3.parity.offHoursDriftBps} bps vs last U.S. regular close`);
  } else {
    parts.push(`${symbol} holds $${lens3.totalSolanaReserveUsd.toLocaleString()} in Solana DEX reserves`);
  }

  if (lens1.smartMoneyNetFlowUsd !== 0) {
    const action = lens1.smartMoneyNetFlowUsd > 0 ? "net buying" : "net selling";
    parts.push(
      `profitable wallets show $${Math.abs(lens1.smartMoneyNetFlowUsd).toLocaleString()} ${action}`
    );
  }

  if (lens2.offHoursVolumeSharePct >= 50) {
    parts.push(`${lens2.offHoursVolumeSharePct}% of sampled flow occurred outside U.S. RTH`);
  }

  return `${parts.join("; ")}.`;
}

export function computeCompositeStockRisk(
  lens2: StockLens2Score,
  lens3: StockLens3Score
): number {
  let score = 0;
  score += Math.min(40, Math.round(lens3.parity.maxSpreadBps / 5));
  score += Math.min(25, Math.round(Math.abs(lens3.parity.offHoursDriftBps ?? 0) / 10));
  score += Math.min(20, Math.round(lens2.anomalousVolumePct / 2));
  if (lens3.totalSolanaReserveUsd < 250_000) score += 15;
  return Math.min(100, score);
}

export function assembleStockEvaluation(params: {
  rwaId: string;
  underlyingSymbol: string;
  underlyingName: string;
  wrappers: StockWrapperToken[];
  lens1: StockLens1Score;
  lens2: StockLens2Score;
  lens3: StockLens3Score;
  errors: string[];
}): StockEvaluation {
  return {
    attribution: "Data by CoinGecko API",
    generatedAt: new Date().toISOString(),
    rwaId: params.rwaId,
    underlyingSymbol: params.underlyingSymbol,
    underlyingName: params.underlyingName,
    wrappers: params.wrappers,
    lens1: params.lens1,
    lens2: params.lens2,
    lens3: params.lens3,
    compositeRiskScore: computeCompositeStockRisk(params.lens2, params.lens3),
    insightHeadline: buildPlainEnglishInsight(
      params.underlyingSymbol,
      params.lens1,
      params.lens2,
      params.lens3
    ),
    errors: params.errors,
  };
}
