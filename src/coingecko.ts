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

const PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";

export const SUPPORTED_LP_DEXES = new Set(["pumpswap", "meteora-damm-v2"]);
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export interface CoinGeckoClientOptions {
  apiKey: string;
  minDelayMs?: number;
  maxRetries?: number;
}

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

export function safePathSegment(value: string, label: string): string {
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    trimmed === "." ||
    trimmed === ".."
  ) {
    throw new Error(`Invalid ${label} path segment`);
  }
  return encodeURIComponent(trimmed);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CoinGeckoClient {
  private readonly apiKey: string;
  private readonly minDelayMs: number;
  private readonly maxRetries: number;
  private lastRequestTs = 0;
  public requestCount = 0;

  constructor(options: CoinGeckoClientOptions) {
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

  private parsePoolRecords(
    payload: any,
    sourceBucket: PoolCandidate["sourceBucket"]
  ): PoolCandidate[] {
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    const included: any[] = Array.isArray(payload?.included) ? payload.included : [];
    const tokenLookup = new Map<string, { address: string; symbol: string; name: string }>();

    for (const item of included) {
      if (item?.type === "token" && item?.id) {
        tokenLookup.set(item.id, {
          address: String(item?.attributes?.address ?? ""),
          symbol: String(item?.attributes?.symbol ?? ""),
          name: String(item?.attributes?.name ?? ""),
        });
      }
    }

    const candidates: PoolCandidate[] = [];
    for (const row of rows) {
      const attrs = row?.attributes ?? {};
      const rels = row?.relationships ?? {};
      const dexId = String(rels?.dex?.data?.id ?? "").toLowerCase();
      if (!SUPPORTED_LP_DEXES.has(dexId)) continue;

      const baseTokenId = String(rels?.base_token?.data?.id ?? "");
      const includedToken = tokenLookup.get(baseTokenId);
      const fallbackAddress = baseTokenId.startsWith("solana_")
        ? baseTokenId.slice("solana_".length)
        : "";
      const tokenAddress = includedToken?.address || fallbackAddress;
      const poolAddress = String(attrs?.address ?? "");
      if (!poolAddress || !tokenAddress) continue;

      const poolName = String(attrs?.name ?? "");
      const symbolFromName = poolName.split("/")[0]?.trim() || "UNKNOWN";

      candidates.push({
        poolAddress,
        tokenAddress,
        tokenSymbol: includedToken?.symbol || symbolFromName,
        tokenName: includedToken?.name || symbolFromName,
        dexId,
        reserveUsd: toNum(attrs?.reserve_in_usd),
        volume24hUsd: toNum(attrs?.volume_usd?.h24),
        poolCreatedAt: attrs?.pool_created_at ? String(attrs.pool_created_at) : null,
        sourceBucket,
      });
    }

    return candidates;
  }

  /**
   * Multi-strategy candidate harvester using verified CoinGecko megafilter params
   * (`reserve_in_usd_min`, `h24_volume_usd_min`, `pool_created_hour_min`) so
   * short-lived rug clones do not crowd out mature Ghost-Cabal and active LP pools.
   */
  async getCandidatePools(limit = 36): Promise<PoolCandidate[]> {
    const byMint = new Map<string, PoolCandidate>();
    const addPools = (pools: PoolCandidate[], maxFromBucket: number) => {
      let added = 0;
      for (const pool of pools) {
        if (added >= maxFromBucket) break;
        if (pool.reserveUsd < 25_000) continue; // hard guard against drained $0.000002 rugs
        if (!byMint.has(pool.tokenAddress)) {
          byMint.set(pool.tokenAddress, pool);
          added++;
        }
      }
    };

    const perBucket = Math.max(6, Math.ceil(limit / 3));

    // Bucket 1 (Lens 1 — Mature Ghost Cabals): >= 7 days old, >= $200k real reserve, >= $200k 24h vol
    try {
      const mature = await this.requestJson<any>("/onchain/pools/megafilter", {
        networks: "solana",
        dexes: "pumpswap,meteora-damm-v2",
        reserve_in_usd_min: 200000,
        h24_volume_usd_min: 200000,
        pool_created_hour_min: 168,
        sort: "h24_volume_usd_desc",
        include: "base_token,dex",
        page: 1,
      });
      addPools(this.parsePoolRecords(mature, "mature_ghost"), perBucket);
    } catch {
      // continue with other buckets
    }

    // Bucket 2 (Lens 3 — High-Activity LP Choreography on Meteora DAMM v2 & deep PumpSwap)
    try {
      const meteoraActive = await this.requestJson<any>("/onchain/pools/megafilter", {
        networks: "solana",
        dexes: "meteora-damm-v2",
        reserve_in_usd_min: 100000,
        h24_volume_usd_min: 100000,
        pool_created_hour_min: 48,
        sort: "h24_tx_count_desc",
        include: "base_token,dex",
        page: 1,
      });
      addPools(this.parsePoolRecords(meteoraActive, "lp_active"), Math.ceil(perBucket * 0.7));
    } catch {
      // continue
    }

    try {
      const pumpswapDeep = await this.requestJson<any>("/onchain/pools/megafilter", {
        networks: "solana",
        dexes: "pumpswap",
        reserve_in_usd_min: 150000,
        h24_volume_usd_min: 100000,
        pool_created_hour_min: 72,
        sort: "reserve_in_usd_desc",
        include: "base_token,dex",
        page: 1,
      });
      addPools(this.parsePoolRecords(pumpswapDeep, "lp_active"), Math.ceil(perBucket * 0.5));
    } catch {
      // continue
    }

    // Bucket 3 (Lens 2 — High-Turnover Wash-Ring Hunter with real reserve floor)
    try {
      const washCandidates = await this.requestJson<any>("/onchain/pools/megafilter", {
        networks: "solana",
        dexes: "pumpswap,meteora-damm-v2",
        reserve_in_usd_min: 50000,
        h24_volume_usd_min: 500000,
        sort: "h24_volume_usd_desc",
        include: "base_token,dex",
        page: 1,
      });
      addPools(this.parsePoolRecords(washCandidates, "wash_turnover"), perBucket);
    } catch {
      // continue
    }

    // Supplement from trending pools if still under limit
    if (byMint.size < limit) {
      try {
        const trending = await this.requestJson<any>("/onchain/networks/solana/trending_pools", {
          include: "base_token,dex",
          duration: "24h",
        });
        addPools(this.parsePoolRecords(trending, "trending"), limit - byMint.size);
      } catch {
        // non-fatal
      }
    }

    return Array.from(byMint.values()).slice(0, limit);
  }

  async getTokenTopPools(mint: string): Promise<PoolCandidate[]> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/tokens/${safePathSegment(mint, "mint")}/pools`,
      { include: "base_token,dex", page: 1 }
    );
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    const included: any[] = Array.isArray(payload?.included) ? payload.included : [];
    const tokenLookup = new Map<string, { address: string; symbol: string; name: string }>();
    for (const item of included) {
      if (item?.type === "token" && item?.id) {
        tokenLookup.set(item.id, {
          address: String(item?.attributes?.address ?? ""),
          symbol: String(item?.attributes?.symbol ?? ""),
          name: String(item?.attributes?.name ?? ""),
        });
      }
    }

    const pools: PoolCandidate[] = [];
    for (const row of rows) {
      const attrs = row?.attributes ?? {};
      const rels = row?.relationships ?? {};
      const dexId = String(rels?.dex?.data?.id ?? "unknown").toLowerCase();
      const baseTokenId = String(rels?.base_token?.data?.id ?? "");
      const includedToken = tokenLookup.get(baseTokenId);
      const poolAddress = String(attrs?.address ?? "");
      if (!poolAddress) continue;
      const poolName = String(attrs?.name ?? "");
      const symbolFromName = poolName.split("/")[0]?.trim() || mint.slice(0, 6);
      pools.push({
        poolAddress,
        tokenAddress: mint,
        tokenSymbol: includedToken?.symbol || symbolFromName,
        tokenName: includedToken?.name || symbolFromName,
        dexId,
        reserveUsd: toNum(attrs?.reserve_in_usd),
        volume24hUsd: toNum(attrs?.volume_usd?.h24),
        poolCreatedAt: attrs?.pool_created_at ? String(attrs.pool_created_at) : null,
      });
    }
    return pools;
  }

  async getTokenInfo(mint: string): Promise<{ coingeckoCoinId: string | null; raw: unknown }> {
    const payload = await this.requestJson<any>(`/onchain/networks/solana/tokens/${safePathSegment(mint, "mint")}/info`);
    const coinId = payload?.data?.attributes?.coingecko_coin_id ?? null;
    return { coingeckoCoinId: coinId ? String(coinId) : null, raw: payload };
  }

  async getTopHolders(mint: string): Promise<{ holders: TopHolder[]; raw: unknown }> {
    // Verified param (F-008): holders=max returns up to 40 on Solana instead of default 10
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/tokens/${safePathSegment(mint, "mint")}/top_holders`,
      { holders: "max", include_pnl_details: true }
    );
    const rawHolders: any[] = Array.isArray(payload?.data?.attributes?.holders)
      ? payload.data.attributes.holders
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
    return { holders, raw: payload };
  }

  async getTopTraders(mint: string): Promise<{ traders: TopTrader[]; raw: unknown }> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/tokens/${safePathSegment(mint, "mint")}/top_traders`,
      {
        traders: "max",
        sort: "realized_pnl_usd_desc",
        include_address_label: true,
      }
    );
    const rawTraders: any[] = Array.isArray(payload?.data?.attributes?.traders)
      ? payload.data.attributes.traders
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
    return { traders, raw: payload };
  }

  async getWalletTransfers(walletAddress: string): Promise<WalletTransfer[]> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/wallets/${safePathSegment(walletAddress, "walletAddress")}/transfers`
    );
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    return rows.map((row) => {
      const a = row?.attributes ?? {};
      return {
        txHash: String(a.tx_hash ?? ""),
        blockTimestamp: String(a.block_timestamp ?? ""),
        direction: a.direction === "in" ? "in" : "out",
        fromAddress: String(a.from_address ?? ""),
        toAddress: String(a.to_address ?? ""),
        tokenAddress: String(a.token_address ?? ""),
        symbol: a.symbol ? String(a.symbol) : null,
        amount: toNum(a.amount),
      };
    });
  }

  async getWalletBalances(walletAddress: string): Promise<WalletBalanceItem[]> {
    const payload = await this.requestJson<any>(`/onchain/wallets/${safePathSegment(walletAddress, "walletAddress")}/balances`, {
      networks: "solana",
    });
    const rows: any[] = Array.isArray(payload?.data?.attributes?.balances)
      ? payload.data.attributes.balances
      : [];
    return rows
      .map((b) => ({
        network: String(b.network ?? "solana"),
        tokenAddress: String(b.address ?? ""),
        symbol: String(b.symbol ?? ""),
        name: String(b.name ?? ""),
        valueUsd: toNum(b.value_usd),
      }))
      .filter((b) => b.tokenAddress.length > 0);
  }

  async getTokenTrades(
    mint: string,
    maxPages = 2
  ): Promise<{ trades: TokenTrade[]; rawPages: unknown[] }> {
    const trades: TokenTrade[] = [];
    const rawPages: unknown[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < maxPages; page++) {
      const payload = await this.requestJson<any>(`/onchain/networks/solana/tokens/${safePathSegment(mint, "mint")}/trades`, {
        include_anomalous: true,
        trading_period: "7d",
        per_page: 300,
        cursor,
      });
      rawPages.push(payload);
      const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
      for (const row of rows) {
        const a = row?.attributes ?? {};
        trades.push({
          txHash: String(a.tx_hash ?? ""),
          blockTimestamp: String(a.block_timestamp ?? ""),
          kind: String(a.kind ?? ""),
          volumeInUsd: toNum(a.volume_in_usd),
          txFromAddress: String(a.tx_from_address ?? ""),
          isAnomalous: Boolean(a.is_anomalous),
        });
      }
      const nextCursor = payload?.meta?.next_cursor;
      if (!nextCursor || typeof nextCursor !== "string") break;
      cursor = nextCursor;
    }

    return { trades, rawPages };
  }

  async getPoolTradesInRange(
    poolAddress: string,
    fromSec: number | string,
    toSec: number | string
  ): Promise<{ trades: TokenTrade[]; raw: unknown }> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/pools/${safePathSegment(poolAddress, "poolAddress")}/trades/range`,
      {
        from: fromSec,
        to: toSec,
        include_anomalous: true,
        per_page: 300,
      }
    );
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    const trades: TokenTrade[] = rows.map((row) => {
      const a = row?.attributes ?? {};
      return {
        txHash: String(a.tx_hash ?? ""),
        blockTimestamp: String(a.block_timestamp ?? ""),
        kind: String(a.kind ?? ""),
        volumeInUsd: toNum(a.volume_in_usd),
        txFromAddress: String(a.tx_from_address ?? ""),
        isAnomalous: Boolean(a.is_anomalous),
      };
    });
    return { trades, raw: payload };
  }

  async getPoolLiquidityEvents(
    poolAddress: string,
    maxPages = 2
  ): Promise<{ events: LiquidityEvent[]; raw: unknown[] }> {
    const events: LiquidityEvent[] = [];
    const raw: unknown[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < maxPages; page++) {
      const payload = await this.requestJson<any>(
        `/onchain/networks/solana/pools/${safePathSegment(poolAddress, "poolAddress")}/liquidity_events`,
        { per_page: 50, cursor }
      );
      raw.push(payload);
      const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
      for (const row of rows) {
        const a = row?.attributes ?? {};
        events.push({
          txHash: String(a.tx_hash ?? ""),
          blockNumber: toNum(a.block_number),
          blockTimestamp: String(a.block_timestamp ?? ""),
          kind: a.kind === "remove" ? "remove" : "add",
          volumeInUsd: toNum(a.volume_in_usd),
          baseTokenAmount: toNum(a.base_token_amount),
          quoteTokenAmount: toNum(a.quote_token_amount),
        });
      }
      const nextCursor = payload?.meta?.next_cursor;
      if (!nextCursor || typeof nextCursor !== "string") break;
      cursor = nextCursor;
    }

    return { events, raw };
  }

  async getCoinTickersDepth(coinId: string): Promise<{ depth: CexDepthSummary; raw: unknown }> {
    const payload = await this.requestJson<any>(`/coins/${safePathSegment(coinId, "coinId")}/tickers`, {
      depth: true,
      order: "volume_desc",
    });
    const tickers: any[] = Array.isArray(payload?.tickers) ? payload.tickers : [];
    let totalDown = 0;
    let totalUp = 0;
    let anomalousCount = 0;
    let staleCount = 0;

    for (const t of tickers) {
      totalDown += toNum(t.cost_to_move_down_usd);
      totalUp += toNum(t.cost_to_move_up_usd);
      if (t.is_anomaly) anomalousCount++;
      if (t.is_stale) staleCount++;
    }

    return {
      depth: {
        coinId,
        totalCostToMoveDownUsd: totalDown,
        totalCostToMoveUpUsd: totalUp,
        anomalousTickerCount: anomalousCount,
        staleTickerCount: staleCount,
        tickerCount: tickers.length,
      },
      raw: payload,
    };
  }
}
