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
    this.minDelayMs = options.minDelayMs ?? 200;
    this.maxRetries = options.maxRetries ?? 3;
  }

  private async requestJson<T>(endpointPath: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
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
      });

      if (res.status === 429 && attempt < this.maxRetries) {
        const retryAfterSec = Number(res.headers.get("retry-after") ?? "0");
        const backoffMs = retryAfterSec > 0 ? retryAfterSec * 1000 : 1500 * Math.pow(2, attempt);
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

  private parsePoolRecords(payload: any): PoolCandidate[] {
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
      const fallbackAddress = baseTokenId.startsWith("solana_") ? baseTokenId.slice("solana_".length) : "";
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
      });
    }

    return candidates;
  }

  async getCandidatePools(limit = 25): Promise<PoolCandidate[]> {
    const byMint = new Map<string, PoolCandidate>();

    // 1. Megafilter specifically targeting PumpSwap and Meteora DAMM v2 on Solana
    const megafilter = await this.requestJson<any>("/onchain/pools/megafilter", {
      networks: "solana",
      dexes: "pumpswap,meteora-damm-v2",
      reserve_usd_min: 25000,
      volume_24h_usd_min: 100000,
      sort: "h24_volume_usd_desc",
      include: "base_token,dex",
      page: 1,
    });
    for (const pool of this.parsePoolRecords(megafilter)) {
      if (!byMint.has(pool.tokenAddress)) {
        byMint.set(pool.tokenAddress, pool);
      }
    }

    // 2. Supplement with trending Solana pools filtered to supported LP DEXes
    try {
      const trending = await this.requestJson<any>("/onchain/networks/solana/trending_pools", {
        include: "base_token,dex",
        duration: "24h",
      });
      for (const pool of this.parsePoolRecords(trending)) {
        if (!byMint.has(pool.tokenAddress)) {
          byMint.set(pool.tokenAddress, pool);
        }
      }
    } catch {
      // Non-fatal if trending_pools fails while megafilter succeeded
    }

    return Array.from(byMint.values()).slice(0, limit);
  }

  async getTokenInfo(mint: string): Promise<{ coingeckoCoinId: string | null; raw: unknown }> {
    const payload = await this.requestJson<any>(`/onchain/networks/solana/tokens/${mint}/info`);
    const coinId = payload?.data?.attributes?.coingecko_coin_id ?? null;
    return { coingeckoCoinId: coinId ? String(coinId) : null, raw: payload };
  }

  async getTopHolders(mint: string): Promise<{ holders: TopHolder[]; raw: unknown }> {
    const payload = await this.requestJson<any>(`/onchain/networks/solana/tokens/${mint}/top_holders`);
    const rawHolders: any[] = Array.isArray(payload?.data?.attributes?.holders)
      ? payload.data.attributes.holders
      : [];
    const holders: TopHolder[] = rawHolders.map((h) => ({
      rank: toNum(h.rank),
      address: String(h.address ?? ""),
      label: h.label ? String(h.label) : null,
      amount: toNum(h.amount),
      percentage: toNum(h.percentage),
      valueUsd: toNum(h.value),
    })).filter((h) => h.address.length > 0);
    return { holders, raw: payload };
  }

  async getTopTraders(mint: string): Promise<{ traders: TopTrader[]; raw: unknown }> {
    const payload = await this.requestJson<any>(`/onchain/networks/solana/tokens/${mint}/top_traders`, {
      traders: 50,
      sort: "realized_pnl_usd_desc",
    });
    const rawTraders: any[] = Array.isArray(payload?.data?.attributes?.traders)
      ? payload.data.attributes.traders
      : [];
    const traders: TopTrader[] = rawTraders.map((t) => ({
      address: String(t.address ?? ""),
      name: t.name ? String(t.name) : null,
      label: t.label ? String(t.label) : null,
      type: t.type ? String(t.type) : null,
      realizedPnlUsd: toNum(t.realized_pnl_usd),
      unrealizedPnlUsd: toNum(t.unrealized_pnl_usd),
      averageBuyPriceUsd: toNullableNum(t.average_buy_price_usd),
      currentBalance: toNum(t.token_balance ?? t.current_balance ?? t.balance),
    })).filter((t) => t.address.length > 0);
    return { traders, raw: payload };
  }

  async getWalletTransfers(walletAddress: string): Promise<WalletTransfer[]> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/wallets/${walletAddress}/transfers`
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
    // Single-VM rule (F-003): MUST pass networks=solana only
    const payload = await this.requestJson<any>(`/onchain/wallets/${walletAddress}/balances`, {
      networks: "solana",
    });
    const rows: any[] = Array.isArray(payload?.data?.attributes?.balances)
      ? payload.data.attributes.balances
      : [];
    return rows.map((b) => ({
      network: String(b.network ?? "solana"),
      tokenAddress: String(b.address ?? ""),
      symbol: String(b.symbol ?? ""),
      name: String(b.name ?? ""),
      valueUsd: toNum(b.value_usd),
    })).filter((b) => b.tokenAddress.length > 0);
  }

  async getTokenTrades(mint: string, maxPages = 2): Promise<{ trades: TokenTrade[]; rawPages: unknown[] }> {
    const trades: TokenTrade[] = [];
    const rawPages: unknown[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < maxPages; page++) {
      const payload = await this.requestJson<any>(`/onchain/networks/solana/tokens/${mint}/trades`, {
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

  async getPoolLiquidityEvents(poolAddress: string): Promise<{ events: LiquidityEvent[]; raw: unknown }> {
    const payload = await this.requestJson<any>(
      `/onchain/networks/solana/pools/${poolAddress}/liquidity_events`,
      { per_page: 50 }
    );
    const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
    const events: LiquidityEvent[] = rows.map((row) => {
      const a = row?.attributes ?? {};
      return {
        txHash: String(a.tx_hash ?? ""),
        blockNumber: toNum(a.block_number),
        blockTimestamp: String(a.block_timestamp ?? ""),
        kind: a.kind === "remove" ? "remove" : "add",
        volumeInUsd: toNum(a.volume_in_usd),
        baseTokenAmount: toNum(a.base_token_amount),
        quoteTokenAmount: toNum(a.quote_token_amount),
      };
    });
    return { events, raw: payload };
  }

  async getCoinTickersDepth(coinId: string): Promise<{ depth: CexDepthSummary; raw: unknown }> {
    const payload = await this.requestJson<any>(`/coins/${coinId}/tickers`, {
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
