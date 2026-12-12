import type {
  BasisHistory30d,
  BasisHistoryPoint,
  ChainFragmentationBucket,
  ChainFragmentationSummary,
  CrossIssuerParity,
  EnrichedEquityTrade,
  ExitSlippageTier,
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
  WrapperVelocityMetric,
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
  const strictTradable = wrappers.filter((w) => {
    if (w.priceUsd <= 0) return false;
    const totalRes = w.topPools.reduce((acc, p) => acc + p.reserveUsd, 0);
    return totalRes >= 5_000 && w.volume24hUsd >= 100;
  });
  const looseTradable = wrappers.filter((w) => {
    if (w.priceUsd <= 0) return false;
    const totalRes = w.topPools.reduce((acc, p) => acc + p.reserveUsd, 0);
    return totalRes >= 5_000 || w.volume24hUsd >= 100;
  });
  const tradable = strictTradable.length > 0 ? strictTradable : looseTradable;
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


const EXIT_SLIPPAGE_ORDER_SIZES: Array<{ size: number; label: string }> = [
  { size: 50_000, label: "$50K" },
  { size: 100_000, label: "$100K" },
  { size: 250_000, label: "$250K" },
];

/**
 * Computes standardized constant-product (x * y = k) sell-side exit slippage across
 * $50K, $100K, and $250K order sizes against the deepest tradable Solana DEX pool.
 */
export function computeExitSlippageTiers(wrappers: StockWrapperToken[]): ExitSlippageTier[] {
  let deepestPool: { name: string; dexId: string; reserveUsd: number } | null = null;
  for (const w of wrappers) {
    for (const p of w.topPools) {
      if (p.reserveUsd > 0 && (!deepestPool || p.reserveUsd > deepestPool.reserveUsd)) {
        deepestPool = { name: p.name, dexId: p.dexId, reserveUsd: p.reserveUsd };
      }
    }
  }

  return EXIT_SLIPPAGE_ORDER_SIZES.map(({ size, label }) => {
    if (!deepestPool || deepestPool.reserveUsd <= 0) {
      return {
        orderSizeUsd: size,
        label,
        slippageBps: null,
        severity: "NO_LIQUIDITY",
        poolName: null,
        poolDexId: null,
        poolReserveUsd: 0,
      };
    }
    const oneSideDepth = deepestPool.reserveUsd / 2;
    const slippageBps = Math.round((size / (oneSideDepth + size)) * 10_000);
    const severity: ExitSlippageTier["severity"] =
      slippageBps >= 400
        ? "SEVERE"
        : slippageBps >= 150
          ? "HIGH"
          : slippageBps >= 50
            ? "MODERATE"
            : "LOW";
    return {
      orderSizeUsd: size,
      label,
      slippageBps,
      severity,
      poolName: deepestPool.name,
      poolDexId: deepestPool.dexId,
      poolReserveUsd: Math.round(deepestPool.reserveUsd),
    };
  });
}

/**
 * Computes per-wrapper Secondary Velocity / Turnover ratios (24h DEX Turnover = volume / reserve,
 * Market Cap Velocity = volume / marketCap) to separate actively arbitraged wrappers from idle ones.
 */
export function computeWrapperVelocities(wrappers: StockWrapperToken[]): WrapperVelocityMetric[] {
  return wrappers.map((w) => {
    const reserveUsd = Math.round(w.topPools.reduce((acc, p) => acc + (p.reserveUsd || 0), 0));
    const volume24hUsd = Math.round(Math.max(0, w.volume24hUsd || 0));
    const marketCapUsd = Math.round(Math.max(0, w.marketCapUsd || 0));
    const dexTurnoverRatio =
      reserveUsd > 0 ? Number((volume24hUsd / reserveUsd).toFixed(2)) : null;
    const mcapVelocityPct =
      marketCapUsd > 0 ? Number(((volume24hUsd / marketCapUsd) * 100).toFixed(1)) : null;

    let regime: WrapperVelocityMetric["regime"] = "Idle / hold";
    if (
      (dexTurnoverRatio !== null && dexTurnoverRatio >= 1.0) ||
      (mcapVelocityPct !== null && mcapVelocityPct >= 15)
    ) {
      regime = "Active arb";
    } else if (
      (dexTurnoverRatio !== null && dexTurnoverRatio >= 0.25) ||
      (mcapVelocityPct !== null && mcapVelocityPct >= 3)
    ) {
      regime = "Moderate";
    }

    return {
      mint: w.mint,
      tokenSymbol: w.tokenSymbol,
      issuer: w.issuer,
      volume24hUsd,
      reserveUsd,
      marketCapUsd,
      dexTurnoverRatio,
      mcapVelocityPct,
      regime,
    };
  });
}

const SOLANA_DEX_RE =
  /raydium|orca|meteora|jupiter|lifinity|phoenix|openbook|pumpswap|manifest|solfi|humidifi|saros|aldrin|byreal|stabble|solana/i;
const OTHER_CHAIN_DEX_RE =
  /uniswap|aerodrome|aero|pancakeswap|sushiswap|sushi|curve|balancer|camelot|velodrome|quickswap|kyberswap|trader joe|hyperliquid|base\)|ethereum\)|arbitrum\)|bsc\)|polygon\)|optimism\)|avalanche\)|robinhood\)|dex/i;

/**
 * Aggregates Global RWA Venues (rwaTickers) into Solana DEX vs. Other Chains DEX vs. CEX
 * with zero additional CoinGecko API calls.
 */
export function computeChainFragmentation(
  rwaTickers: RwaVenueTicker[]
): ChainFragmentationSummary | null {
  if (!rwaTickers || rwaTickers.length === 0) return null;

  const acc: Record<
    "solana_dex" | "other_dex" | "cex",
    { label: string; volume: number; venues: Map<string, number> }
  > = {
    solana_dex: { label: "Solana DEX", volume: 0, venues: new Map() },
    other_dex: { label: "Other Chains DEX", volume: 0, venues: new Map() },
    cex: { label: "Centralized (CEX)", volume: 0, venues: new Map() },
  };

  let totalVolume = 0;
  for (const t of rwaTickers) {
    const market = String(t.market || "").trim();
    if (!market) continue;
    const vol = Math.max(0, Number(t.volumeUsd || 0));
    totalVolume += vol;
    let bucketKey: "solana_dex" | "other_dex" | "cex" = "cex";
    if (SOLANA_DEX_RE.test(market)) {
      bucketKey = "solana_dex";
    } else if (OTHER_CHAIN_DEX_RE.test(market)) {
      bucketKey = "other_dex";
    }
    const b = acc[bucketKey];
    b.volume += vol;
    b.venues.set(market, (b.venues.get(market) ?? 0) + vol);
  }

  const totalVenueCount =
    acc.solana_dex.venues.size + acc.other_dex.venues.size + acc.cex.venues.size;
  if (totalVenueCount === 0) return null;

  const keys: Array<"solana_dex" | "other_dex" | "cex"> = ["solana_dex", "other_dex", "cex"];
  const buckets: ChainFragmentationBucket[] = keys.map((id) => {
    const b = acc[id];
    const sharePct =
      totalVolume > 0
        ? Number(((b.volume / totalVolume) * 100).toFixed(1))
        : Number(((b.venues.size / totalVenueCount) * 100).toFixed(1));
    const topVenues = [...b.venues.entries()]
      .sort((a, c) => c[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);
    return {
      id,
      label: b.label,
      volume24hUsd: Math.round(b.volume),
      sharePct,
      venueCount: b.venues.size,
      topVenues,
    };
  });

  return {
    totalVolume24hUsd: Math.round(totalVolume),
    totalVenueCount,
    solanaSharePct: buckets[0]!.sharePct,
    otherChainsSharePct: buckets[1]!.sharePct,
    cexSharePct: buckets[2]!.sharePct,
    buckets,
  };
}

const SHORT_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
});

/**
 * Builds a 30-day historical basis/drift series from CoinGecko /rwas/:id/market_chart?days=30,
 * tracking each tick's bps drift vs. the most recent prior U.S. Regular Trading Hours close.
 * Preserves peak absolute drift points when downsampling so off-hours spikes are never smoothed away.
 */
export function buildBasisHistory30d(
  priceSeries: Array<[number, number]>,
  fallbackReferenceUsd: number | null = null
): BasisHistory30d | null {
  const valid = priceSeries
    .filter(([ts, price]) => Number.isFinite(ts) && Number.isFinite(price) && price > 0)
    .sort((a, b) => a[0] - b[0]);
  if (valid.length < 2) return null;

  let rollingRthClose: number | null = null;
  let lastRthDateKey: string | null = null;
  let prevDayRthClose: number | null = null;
  const rawPoints: BasisHistoryPoint[] = [];

  for (const [tsMs, priceUsd] of valid) {
    const iso = new Date(tsMs).toISOString();
    const session = classifyTradingSession(iso);
    const isOffHours = session !== "US_RTH";
    const dateKey = getEtDateKey(tsMs);

    if (!isOffHours) {
      if (lastRthDateKey !== null && dateKey !== lastRthDateKey && rollingRthClose !== null) {
        prevDayRthClose = rollingRthClose;
      }
      const refForRth = prevDayRthClose ?? rollingRthClose ?? fallbackReferenceUsd ?? priceUsd;
      const driftBps = refForRth > 0 ? Math.round(((priceUsd - refForRth) / refForRth) * 10_000) : 0;
      rawPoints.push({
        tsMs,
        dateLabel: SHORT_DATE_FMT.format(new Date(tsMs)),
        priceUsd,
        referenceUsd: refForRth,
        driftBps,
        isOffHours: false,
      });
      rollingRthClose = priceUsd;
      lastRthDateKey = dateKey;
    } else {
      const refUsd = rollingRthClose ?? fallbackReferenceUsd ?? valid[0]![1];
      const driftBps = refUsd > 0 ? Math.round(((priceUsd - refUsd) / refUsd) * 10_000) : 0;
      rawPoints.push({
        tsMs,
        dateLabel: SHORT_DATE_FMT.format(new Date(tsMs)),
        priceUsd,
        referenceUsd: refUsd,
        driftBps,
        isOffHours: true,
      });
    }
  }

  if (rawPoints.length < 2) return null;

  // Downsample to <= 48 points while preserving the peak |driftBps| in every bucket
  const MAX_POINTS = 48;
  let points: BasisHistoryPoint[];
  if (rawPoints.length <= MAX_POINTS) {
    points = rawPoints;
  } else {
    const step = rawPoints.length / MAX_POINTS;
    points = [];
    for (let i = 0; i < MAX_POINTS; i++) {
      const start = Math.floor(i * step);
      const end = Math.min(rawPoints.length, Math.floor((i + 1) * step));
      let chosen = rawPoints[start]!;
      for (let j = start + 1; j < end; j++) {
        const cand = rawPoints[j]!;
        if (Math.abs(cand.driftBps) > Math.abs(chosen.driftBps)) {
          chosen = cand;
        }
      }
      points.push(chosen);
    }
    const lastRaw = rawPoints[rawPoints.length - 1]!;
    if (points[points.length - 1]!.tsMs !== lastRaw.tsMs) {
      points[points.length - 1] = lastRaw;
    }
  }

  let peakPoint = points[0]!;
  let absSum = 0;
  for (const p of points) {
    absSum += Math.abs(p.driftBps);
    if (Math.abs(p.driftBps) > Math.abs(peakPoint.driftBps)) {
      peakPoint = p;
    }
  }

  return {
    windowDays: 30,
    points,
    latestDriftBps: points[points.length - 1]?.driftBps ?? null,
    maxAbsDriftBps: Math.abs(peakPoint.driftBps),
    peakDriftBps: peakPoint.driftBps,
    peakDriftDate: peakPoint.dateLabel,
    avgAbsDriftBps: Math.round(absSum / points.length),
  };
}

export function scoreStockLens3(
  parity: CrossIssuerParity,
  bundles: WrapperAnalysisBundle[],
  rwaQuotedPoolCount: number,
  reserveDeltaPct24h: number | null = null,
  rwaTickers: RwaVenueTicker[] = [],
  nowIso = new Date().toISOString(),
  priceSeries30d: Array<[number, number]> = []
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

  // Cross-issuer depeg severity strictly reflects live spread across competing wrappers.
  // Off-hours drift vs. prior U.S. RTH close is reported separately so single-wrapper
  // (0 bps spread) or tight-parity tickers are never badged as cross-issuer depegs.
  const effectiveSpreadBps = parity.wrapperCount >= 2 ? parity.maxSpreadBps : 0;
  const depegSeverity: StockLens3Score["depegSeverity"] =
    effectiveSpreadBps >= 150 ? "SEVERE" : effectiveSpreadBps >= 50 ? "ELEVATED" : "NORMAL";

  const wrappersList = bundles.map((b) => b.wrapper);
  const exitSlippageTiers = computeExitSlippageTiers(wrappersList);
  const tier100k = exitSlippageTiers.find((t) => t.orderSizeUsd === 100_000);
  const wrapperVelocities = computeWrapperVelocities(wrappersList);
  const chainFragmentation = computeChainFragmentation(rwaTickers);
  const basisHistory30d = buildBasisHistory30d(priceSeries30d, parity.referenceCloseUsd);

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
    exitSlippageTiers,
    sunday100kSlippageBps: tier100k?.slippageBps ?? null,
    wrapperVelocities,
    chainFragmentation,
    basisHistory30d,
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
