import { SUPPORTED_LP_DEXES } from "./coingecko.js";
import type {
  HoldersChartPoint,
  RwaAssetSummary,
  StockPoolSnapshot,
  StockQuotedPool,
  StockWrapperToken,
  WalletPnlSummary,
  WalletPnlTokenStat,
  WalletTradeItem,
} from "./stockTypes.js";

const PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function toNum(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface StockClientOptions {
  apiKey: string;
  minDelayMs?: number;
  maxRetries?: number;
}

export interface StockNewsItem {
  title: string;
  url: string;
  sourceName: string;
  postedAt: string;
  type: "news" | "guide";
  relatedCoinIds: string[];
}

export class CoinGeckoStocksClient {
  private readonly apiKey: string;
  private readonly minDelayMs: number;
  private readonly maxRetries: number;
  private lastRequestTs = 0;
  public requestCount = 0;

  constructor(options: StockClientOptions) {
    this.apiKey = options.apiKey;
    this.minDelayMs = options.minDelayMs ?? 180;
    this.maxRetries = options.maxRetries ?? 3;
  }

  private async requestJson<T>(
    endpointPath: string,
    params?: Record<string, string | number | boolean | undefined>
  ): Promise<T> {
    const url = new URL(`${PRO_BASE_URL}${endpointPath}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const now = Date.now();
      const waitMs = Math.max(0, this.minDelayMs - (now - this.lastRequestTs));
      if (waitMs > 0) await sleep(waitMs);
      this.lastRequestTs = Date.now();
      this.requestCount++;

      const res = await fetch(url.toString(), {
        headers: {
          "x-cg-pro-api-key": this.apiKey,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(10_000),
      });

      if (RETRYABLE_STATUS.has(res.status) && attempt < this.maxRetries) {
        const retryAfterSec = Number(res.headers.get("retry-after") ?? "0");
        const backoffMs =
          retryAfterSec > 0 ? retryAfterSec * 1000 : 1200 * Math.pow(2, attempt);
        await sleep(backoffMs);
        continue;
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        const compact = errBody.slice(0, 240).replace(/\s+/g, " ");
        throw new Error(`HTTP ${res.status} on ${endpointPath}: ${compact}`);
      }

      return (await res.json()) as T;
    }

    throw new Error(`Exceeded max retries on ${endpointPath}`);
  }

  /**
   * Lists tokenized RWAs with market data. Filters for equities/ETFs when asset_class is present.
   */
  async getRwaMarkets(perPage = 100, page = 1): Promise<RwaAssetSummary[]> {
    const payload = await this.requestJson<any>("/rwas/markets", {
      vs_currency: "usd",
      per_page: perPage,
      page,
      sparkline: true,
      price_change_percentage: "24h,7d,30d",
    });
    const rows: any[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : [];

    return rows
      .map((row) => {
        const tmd = row?.tokenized_market_data ?? row ?? {};
        const rawSpark =
          tmd?.sparkline_in_7d?.price ??
          row?.sparkline_in_7d?.price ??
          tmd?.sparkline_in_7d ??
          [];
        const sparkline7d = Array.isArray(rawSpark)
          ? rawSpark.map((v: unknown) => Number(v)).filter((n: number) => Number.isFinite(n) && n > 0)
          : [];
        // Downsample sparkline to max 28 points for compact payloads
        const compactSpark =
          sparkline7d.length > 28
            ? sparkline7d.filter((_: number, idx: number) => idx % Math.ceil(sparkline7d.length / 28) === 0)
            : sparkline7d;
        return {
          rwaId: String(row?.id ?? row?.rwa_id ?? ""),
          symbol: String(row?.symbol ?? "").toUpperCase(),
          name: String(row?.name ?? ""),
          assetClass: String(row?.asset_type ?? row?.asset_class ?? row?.category ?? "stock").toLowerCase(),
          image: typeof row?.image === "string" ? row.image : typeof row?.image?.small === "string" ? row.image.small : null,
          currentPriceUsd: toNullableNum(tmd?.current_price ?? row?.current_price ?? row?.price_usd),
          marketCapUsd: toNullableNum(tmd?.market_cap ?? row?.market_cap),
          volume24hUsd: toNullableNum(tmd?.total_volume ?? tmd?.volume_24h ?? row?.total_volume ?? row?.volume_24h),
          priceChange24hPct: toNullableNum(
            tmd?.price_change_percentage_24h ??
              tmd?.price_change_percentage_24h_in_currency ??
              row?.price_change_percentage_24h
          ),
          priceChange7dPct: toNullableNum(
            tmd?.price_change_percentage_7d_in_currency ??
              tmd?.price_change_percentage_7d ??
              row?.price_change_percentage_7d_in_currency
          ),
          priceChange30dPct: toNullableNum(
            tmd?.price_change_percentage_30d_in_currency ??
              tmd?.price_change_percentage_30d ??
              row?.price_change_percentage_30d_in_currency
          ),
          sparkline7d: compactSpark,
        };
      })
      .filter((r) => Boolean(r.rwaId && r.symbol));
  }

  /**
   * Fetches a canonical RWA by ID and extracts all Solana SPL wrappers across issuers.
   */
  async getRwaSolanaWrappers(rwaId: string): Promise<{
    underlyingSymbol: string;
    underlyingName: string;
    wrappers: StockWrapperToken[];
  }> {
    const payload = await this.requestJson<any>(`/rwas/${encodeURIComponent(rwaId)}`, {
      tokens: true,
      tokenized_market_data: true,
    });
    const root = payload?.data ?? payload ?? {};
    const underlyingSymbol = String(root?.symbol ?? rwaId).toUpperCase();
    const underlyingName = String(root?.name ?? underlyingSymbol);
    const tokens: any[] = Array.isArray(root?.tokens) ? root.tokens : [];

    const wrappers: StockWrapperToken[] = [];
    for (const tok of tokens) {
      const platforms: Record<string, string> = tok?.platforms ?? {};
      const solMint =
        platforms.solana ||
        (String(tok?.network ?? tok?.asset_platform_id ?? "").toLowerCase() === "solana"
          ? String(tok?.contract_address ?? tok?.address ?? "")
          : "");
      if (!solMint) continue;

      const tmd = tok?.tokenized_market_data ?? {};
      const rootMd = root?.tokenized_market_data ?? {};
      wrappers.push({
        rwaId,
        underlyingSymbol,
        underlyingName,
        issuer: String(
          tok?.issuer_details?.name ??
            tok?.issuer?.name ??
            tok?.issuer_name ??
            tok?.issuer ??
            "Unknown Issuer"
        ),
        tokenSymbol: String(tok?.symbol ?? underlyingSymbol).toUpperCase(),
        tokenName: String(tok?.name ?? underlyingName),
        mint: solMint,
        coinId: tok?.coin_id ? String(tok.coin_id) : tok?.id ? String(tok.id) : null,
        priceUsd: toNum(
          tmd?.current_price ??
            tok?.price_usd ??
            tok?.current_price ??
            rootMd?.current_price ??
            root?.market_data?.current_price?.usd
        ),
        volume24hUsd: toNum(tmd?.total_volume ?? tok?.volume_24h ?? tok?.total_volume),
        marketCapUsd: toNum(tmd?.market_cap ?? tok?.market_cap),
        topPools: [],
      });
    }

    return { underlyingSymbol, underlyingName, wrappers };
  }

  /**
   * Queries CEX + DEX tickers for an RWA by ID.
   */
  async getRwaTickers(rwaId: string): Promise<Array<{
    market: string;
    base: string;
    target: string;
    coinId?: string;
    targetCoinId?: string;
    lastUsd: number;
    volumeUsd: number;
    isAnomaly: boolean;
    isStale: boolean;
  }>> {
    const payload = await this.requestJson<any>(`/rwas/${encodeURIComponent(rwaId)}/tickers`);
    const rows: any[] = Array.isArray(payload?.tickers) ? payload.tickers : [];
    return rows.map((t) => ({
      market: String(t?.market?.name ?? t?.market?.identifier ?? "unknown"),
      base: String(t?.base ?? ""),
      target: String(t?.target ?? ""),
      coinId: t?.coin_id ? String(t.coin_id) : undefined,
      targetCoinId: t?.target_coin_id ? String(t.target_coin_id) : undefined,
      lastUsd: toNum(t?.converted_last?.usd ?? t?.last),
      volumeUsd: toNum(t?.converted_volume?.usd ?? t?.volume),
      isAnomaly: Boolean(t?.is_anomaly),
      isStale: Boolean(t?.is_stale),
    }));
  }

  /**
   * Fetches historical RWA price series to anchor the last 16:00 ET U.S. regular-session close.
   */
  async getRwaMarketChart(rwaId: string, days = 30): Promise<Array<[number, number]>> {
    const payload = await this.requestJson<any>(`/rwas/${encodeURIComponent(rwaId)}/market_chart`, {
      vs_currency: "usd",
      days,
    });
    const rawPrices =
      payload?.prices ??
      payload?.data?.prices ??
      payload?.data?.attributes?.prices ??
      [];
    const prices: any[] = Array.isArray(rawPrices) ? rawPrices : [];
    return prices
      .filter((p) => Array.isArray(p) && p.length >= 2)
      .map((p) => [toNum(p[0]), toNum(p[1])] as [number, number]);
  }

  /**
   * Fallback 30-day price history via CoinGecko /coins/{id}/market_chart for wrappers
   * whose /rwas/{id}/market_chart returns empty or 404 (e.g. newly indexed tickers like ASML).
   */
  async getCoinMarketChart(coinId: string, days = 30): Promise<Array<[number, number]>> {
    if (!coinId || !coinId.trim()) return [];
    const payload = await this.requestJson<any>(`/coins/${encodeURIComponent(coinId.trim())}/market_chart`, {
      vs_currency: "usd",
      days,
    });
    const rawPrices = payload?.prices ?? [];
    const prices: any[] = Array.isArray(rawPrices) ? rawPrices : [];
    return prices
      .filter((p) => Array.isArray(p) && p.length >= 2)
      .map((p) => [toNum(p[0]), toNum(p[1])] as [number, number]);
  }

  /**
   * Final onchain fallback: 30-day 4-hour OHLCV closes (180 candles) from Solana DEX pool
   * via CoinGecko /onchain/networks/solana/pools/{address}/ohlcv/hour.
   */
  async getPoolOhlcv30d(poolAddress: string): Promise<Array<[number, number]>> {
    if (!poolAddress || !poolAddress.trim()) return [];
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress.trim())}/ohlcv/hour`,
      { aggregate: 4, limit: 180 }
    );
    const list: any[] = Array.isArray(payload?.data?.attributes?.ohlcv_list)
      ? payload.data.attributes.ohlcv_list
      : [];
    return list
      .filter((row) => Array.isArray(row) && row.length >= 5)
      .map((row) => [toNum(row[0]) * 1000, toNum(row[4])] as [number, number])
      .filter(([ts, price]) => ts > 0 && price > 0)
      .sort((a, b) => a[0] - b[0]);
  }

  /**
   * Fetches ALL Solana DEX pools for a stock mint (Raydium, Orca, Meteora, PumpSwap).
   * Explicitly tags `supportsLiquidityEvents` so callers never hit 400 on Raydium/Orca.
   */
  async getTokenPoolsAllDexes(mint: string, limit = 10): Promise<StockPoolSnapshot[]> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`,
      { page: 1 }
    );
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    const pools: StockPoolSnapshot[] = [];

    for (const row of rows.slice(0, limit)) {
      const attrs = row?.attributes ?? {};
      const rels = row?.relationships ?? {};
      const dexId = String(rels?.dex?.data?.id ?? "unknown").toLowerCase();
      const name = String(attrs?.name ?? "");
      const [baseSymbol = "", quoteSymbol = ""] = name.split("/").map((s) => s.trim());
      const poolAddress = String(attrs?.address ?? "");
      if (!poolAddress) continue;

      const baseTokenId = String(rels?.base_token?.data?.id ?? "");
      const quoteTokenId = String(rels?.quote_token?.data?.id ?? "");
      const mintIsQuote = quoteTokenId.endsWith(`_${mint}`) || quoteTokenId === mint;
      const mintIsBase = baseTokenId.endsWith(`_${mint}`) || baseTokenId === mint;
      const tokenPriceUsd =
        mintIsQuote && !mintIsBase
          ? toNum(attrs?.quote_token_price_usd)
          : toNum(attrs?.base_token_price_usd);

      pools.push({
        poolAddress,
        dexId,
        name,
        baseSymbol,
        quoteSymbol,
        priceUsd: tokenPriceUsd,
        reserveUsd: toNum(attrs?.reserve_in_usd),
        volume24hUsd: toNum(attrs?.volume_usd?.h24),
        supportsLiquidityEvents: SUPPORTED_LP_DEXES.has(dexId),
        poolCreatedAt: attrs?.pool_created_at ? String(attrs.pool_created_at) : null,
      });
    }

    return pools;
  }

  /**
   * Analyst+ Wallet PnL on Solana (cached 60s upstream; cache 15m in TtlCache).
   */
  async getWalletPnl(walletAddress: string): Promise<WalletPnlSummary> {
    const payload = await this.requestJson<any>(
      `/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl`,
      { networks: "solana", per_page: 50 }
    );
    const attrs = payload?.data?.attributes ?? {};
    const realized = toNum(attrs?.total_realized_pnl_usd);
    const unrealized = toNum(attrs?.total_unrealized_pnl_usd);
    const totalTokens = toNum(attrs?.total_tokens);
    const rawStats: any[] = Array.isArray(attrs?.token_stats) ? attrs.token_stats : [];
    const summedTrades = rawStats.reduce(
      (acc, t) => acc + toNum(t?.total_buy_count) + toNum(t?.total_sell_count),
      0
    );
    const totalTrades = summedTrades > 0 ? summedTrades : toNum(attrs?.total_trades) || toNum(attrs?.total_transactions);

    let tier: WalletPnlSummary["tier"] = "NEUTRAL";
    if (realized >= 25_000) tier = "SMART_MONEY";
    else if (realized >= 2_500) tier = "PROFITABLE";
    else if (realized <= -2_500) tier = "UNPROFITABLE";

    return {
      walletAddress,
      network: "solana",
      totalRealizedPnlUsd: realized,
      totalUnrealizedPnlUsd: unrealized,
      totalTokensTraded: totalTokens,
      totalTrades,
      tier,
    };
  }

  /**
   * Discovers Solana DEX pools quoted directly against tokenized stocks (e.g., SOL/NVDAx, MEME/TSLAx).
   */
  async getRwaStockQuotedPools(limit = 100): Promise<StockQuotedPool[]> {
    const maxPages = Math.max(1, Math.min(5, Math.ceil(limit / 20)));
    const results: StockQuotedPool[] = [];
    const seen = new Set<string>();

    for (let page = 1; page <= maxPages; page++) {
      const payload = await this.requestJson<any>("/onchain/pools/megafilter", {
        networks: "solana",
        quote_token_preset: "rwa_stock",
        include: "base_token,quote_token,dex",
        sort: "h24_volume_usd_desc",
        page,
      });
      const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
      const included: any[] = Array.isArray(payload?.included) ? payload.included : [];
      const tokens = new Map<string, { address: string; symbol: string }>();
      for (const item of included) {
        if (item?.type === "token" && item?.id) {
          tokens.set(item.id, {
            address: String(item?.attributes?.address ?? ""),
            symbol: String(item?.attributes?.symbol ?? ""),
          });
        }
      }

      for (const row of rows) {
        const attrs = row?.attributes ?? {};
        const rels = row?.relationships ?? {};
        const poolAddress = String(attrs?.address ?? "");
        if (!poolAddress || seen.has(poolAddress)) continue;
        seen.add(poolAddress);

        const decodeEnt = (s: string) =>
          s.replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").trim();
        const baseTok = tokens.get(String(rels?.base_token?.data?.id ?? ""));
        const quoteTok = tokens.get(String(rels?.quote_token?.data?.id ?? ""));
        const name = decodeEnt(String(attrs?.name ?? ""));
        const [fallbackBase = "", fallbackQuote = ""] = name.split("/").map((s) => s.trim());

        results.push({
          poolAddress,
          dexId: String(rels?.dex?.data?.id ?? "unknown").toLowerCase(),
          name,
          baseSymbol: decodeEnt(baseTok?.symbol || fallbackBase),
          baseAddress: baseTok?.address || "",
          quoteSymbol: decodeEnt(quoteTok?.symbol || fallbackQuote),
          quoteAddress: quoteTok?.address || "",
          reserveUsd: toNum(attrs?.reserve_in_usd),
          volume24hUsd: toNum(attrs?.volume_usd?.h24),
          priceChange24hPct: toNum(attrs?.price_change_percentage?.h24),
        });

        if (results.length >= limit) return results;
      }

      if (rows.length < 20) break;
    }

    return results;
  }

  /**
   * Historical holder count chart for velocity tracking (Analyst+).
   */
  async getHoldersChart(mint: string, days: "7" | "30" | "max" = "7"): Promise<HoldersChartPoint[]> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/holders_chart`,
      { days }
    );
    const list: any[] = Array.isArray(payload?.data?.attributes?.token_holders_list)
      ? payload.data.attributes.token_holders_list
      : [];
    return list
      .filter((pt) => Array.isArray(pt) && pt.length >= 2)
      .map((pt) => ({
        timestamp: String(pt[0]),
        holders: toNum(pt[1]),
      }));
  }

  /**
   * Detailed Analyst+ Wallet PnL including per-token breakdown on Solana.
   */
  async getWalletPnlDetailed(
    walletAddress: string
  ): Promise<{ summary: WalletPnlSummary; tokenStats: WalletPnlTokenStat[] }> {
    const payload = await this.requestJson<any>(
      `/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl`,
      { networks: "solana", per_page: 300, sort: "total_buy_usd_desc" }
    );
    const attrs = payload?.data?.attributes ?? {};
    const realized = toNum(attrs?.total_realized_pnl_usd);
    const unrealized = toNum(attrs?.total_unrealized_pnl_usd);
    const totalTokens = toNum(attrs?.total_tokens);

    let tier: WalletPnlSummary["tier"] = "NEUTRAL";
    if (realized >= 25_000) tier = "SMART_MONEY";
    else if (realized >= 2_500) tier = "PROFITABLE";
    else if (realized <= -2_500) tier = "UNPROFITABLE";

    const rawStats: any[] = Array.isArray(attrs?.token_stats) ? attrs.token_stats : [];
    const tokenStats: WalletPnlTokenStat[] = rawStats
      .filter((t) => String(t?.network ?? "solana").toLowerCase() === "solana")
      .map((t) => ({
        address: String(t?.address ?? ""),
        symbol: String(t?.symbol ?? ""),
        name: String(t?.name ?? ""),
        realizedPnlUsd: toNum(t?.realized_pnl_usd),
        unrealizedPnlUsd: toNum(t?.unrealized_pnl_usd),
        averageBuyPriceUsd: toNum(t?.average_buy_price_usd),
        averageSellPriceUsd: toNum(t?.average_sell_price_usd),
        totalBuyCount: toNum(t?.total_buy_count),
        totalSellCount: toNum(t?.total_sell_count),
        totalBuyUsd: toNum(t?.total_buy_usd),
        totalSellUsd: toNum(t?.total_sell_usd),
      }));

    const summedTrades = tokenStats.reduce((acc, t) => acc + t.totalBuyCount + t.totalSellCount, 0);
    const totalTrades = summedTrades > 0 ? summedTrades : toNum(attrs?.total_trades) || toNum(attrs?.total_transactions);

    return {
      summary: {
        walletAddress,
        network: "solana",
        totalRealizedPnlUsd: realized,
        totalUnrealizedPnlUsd: unrealized,
        totalTokensTraded: totalTokens,
        totalTrades,
        tier,
      },
      tokenStats,
    };
  }

  /**
   * Analyst+ Trades by Wallet Address on Solana (from/to window <= 30 days, or omitted for recent 7 days).
   */
  async getWalletTrades(
    walletAddress: string,
    opts?: { token?: string; from?: string; to?: string; perPage?: number }
  ): Promise<WalletTradeItem[]> {
    const query: Record<string, string | number | boolean | undefined> = {
      per_page: opts?.perPage ?? 200,
    };
    if (opts?.token) query.token = opts.token;
    if (opts?.from && opts?.to) {
      query.from = opts.from;
      query.to = opts.to;
    }

    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/wallets/${encodeURIComponent(walletAddress)}/trades`,
      query
    );
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    return rows.map((row) => {
      const attrs = row?.attributes ?? {};
      const kind = String(attrs?.kind ?? "buy").toLowerCase() === "sell" ? "sell" : "buy";
      return {
        timestamp: String(attrs?.block_timestamp ?? ""),
        kind,
        fromTokenAddress: String(attrs?.from_token_address ?? ""),
        toTokenAddress: String(attrs?.to_token_address ?? ""),
        volumeUsd: toNum(attrs?.volume_in_usd),
        priceToUsd: toNum(attrs?.price_to_in_usd),
        priceFromUsd: toNum(attrs?.price_from_in_usd),
        dex: String(attrs?.pool_dex ?? "solana"),
        txHash: String(attrs?.tx_hash ?? ""),
      };
    });
  }

  async getRelatedNews(coinIds: string[], limit = 5): Promise<StockNewsItem[]> {
    const uniqueIds = [...new Set(coinIds.filter(Boolean))];
    const primaryId = uniqueIds[0];
    const query: Record<string, string | number | undefined> = {
      type: "news",
      per_page: 15,
      page: 1,
    };
    if (primaryId) query.coin_id = primaryId;

    const payload = await this.requestJson<any>("/news", query);
    const rows: any[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : [];
    return rows
      .map((n) => {
        const rawUrl = String(n?.url ?? "").trim();
        const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : "";
        return {
          title: String(n?.title ?? "").trim(),
          url: safeUrl,
          sourceName: String(n?.source_name ?? "CoinGecko News").trim() || "CoinGecko News",
          postedAt: String(n?.posted_at ?? "").trim(),
          type: (n?.type === "guide" ? "guide" : "news") as "news" | "guide",
          relatedCoinIds: Array.isArray(n?.related_coin_ids)
            ? n.related_coin_ids.map(String)
            : [],
        };
      })
      .filter((n) => Boolean(n.title && n.url))
      .slice(0, limit);
  }
}
