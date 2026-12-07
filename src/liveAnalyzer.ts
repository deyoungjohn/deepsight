import fs from "node:fs";
import path from "node:path";
import { TtlCache } from "./cache.js";
import { CoinGeckoClient, SUPPORTED_LP_DEXES } from "./coingecko.js";
import { buildDeepsightGraph, buildGraphFromSnapshotFile } from "./graphBuilder.js";
import type { DeepsightGraph, SpecimenMetadata } from "./graphTypes.js";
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

const SPECIMEN_CONFIG: Array<{
  slug: string;
  file: string;
  title: string;
  lensHighlight: SpecimenMetadata["lensHighlight"];
}> = [
  {
    slug: "specimen-a-ghost-cabal",
    file: "specimen-a-ghost-cabal.json",
    title: "PUMP — Ghost-Bubble & Shadow Cabal",
    lensHighlight: "ghost_cabal",
  },
  {
    slug: "specimen-b-wash-ring",
    file: "specimen-b-wash-ring.json",
    title: "ՍЅᎠТ — Anomalous Wash-Trade Ring",
    lensHighlight: "wash_ring",
  },
  {
    slug: "specimen-c-lp-choreography",
    file: "specimen-c-lp-choreography.json",
    title: "1WIN — Meteora LP Choreography & CEX Overhang",
    lensHighlight: "lp_choreography",
  },
];

export class DeepsightAnalyzer {
  private readonly snapshotDir: string;
  private readonly graphCache = new TtlCache<DeepsightGraph>(60_000);
  private readonly snapshotGraphCache = new Map<string, DeepsightGraph>();
  private readonly apiKey: string | null;

  constructor(options?: { snapshotDir?: string; apiKey?: string | null }) {
    this.snapshotDir = options?.snapshotDir ?? path.resolve(process.cwd(), "data/snapshots");
    this.apiKey = options?.apiKey ?? process.env.COINGECKO_PRO_API_KEY?.trim() ?? null;
  }

  listSpecimens(): SpecimenMetadata[] {
    const items: SpecimenMetadata[] = [];
    for (const cfg of SPECIMEN_CONFIG) {
      const fullPath = path.join(this.snapshotDir, cfg.file);
      if (!fs.existsSync(fullPath)) continue;
      const raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (raw?.candidate) {
        items.push({
          slug: cfg.slug,
          title: cfg.title,
          lensHighlight: cfg.lensHighlight,
          candidate: raw.candidate as PoolCandidate,
        });
      }
    }
    return items;
  }

  getSpecimenGraph(slug: string): DeepsightGraph | null {
    const cached = this.snapshotGraphCache.get(slug);
    if (cached) return cached;

    const cfg = SPECIMEN_CONFIG.find((c) => c.slug === slug);
    if (!cfg) return null;
    const fullPath = path.join(this.snapshotDir, cfg.file);
    if (!fs.existsSync(fullPath)) return null;

    const graph = buildGraphFromSnapshotFile(fullPath);
    this.snapshotGraphCache.set(slug, graph);
    return graph;
  }

  /**
   * Live token analyzer capped at <= 32 CoinGecko Analyst API requests per fresh mint,
   * protected by a 60s TTL cache and in-flight deduplication.
   */
  async analyzeLiveMint(mint: string): Promise<DeepsightGraph> {
    const trimmed = mint.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
      throw new Error("Invalid Solana SPL mint address.");
    }

    return this.graphCache.getOrSet(`live:${trimmed}`, async () => {
      if (!this.apiKey || this.apiKey === "your_analyst_api_key_here") {
        throw new Error(
          "Live analysis requires server-side COINGECKO_PRO_API_KEY. Use /api/graph/specimen/:slug for zero-key snapshot replay."
        );
      }

      const client = new CoinGeckoClient({ apiKey: this.apiKey, minDelayMs: 120 });
      const warnings: string[] = [];

      // 1. Token info & top pools (prefer PumpSwap / Meteora DAMM v2 if present)
      const [infoRes, pools] = await Promise.all([
        client.getTokenInfo(trimmed).catch((e: Error) => {
          warnings.push(`tokenInfo unavailable: ${e.message}`);
          return { coingeckoCoinId: null, raw: null };
        }),
        client.getTokenTopPools(trimmed).catch((e: Error) => {
          warnings.push(`tokenPools unavailable: ${e.message}`);
          return [] as PoolCandidate[];
        }),
      ]);

      const primaryPool =
        pools.find((p) => SUPPORTED_LP_DEXES.has(p.dexId.toLowerCase())) ?? pools[0];

      const candidate: PoolCandidate = primaryPool ?? {
        poolAddress: "",
        tokenAddress: trimmed,
        tokenSymbol: trimmed.slice(0, 6),
        tokenName: trimmed,
        dexId: "unknown",
        reserveUsd: 0,
        volume24hUsd: 0,
        poolCreatedAt: null,
      };

      // 2. Parallel core lens reads (4-5 calls)
      const [holdersRes, tradersRes, tradesRes, lpRes, cexRes] = await Promise.all([
        client.getTopHolders(trimmed).catch((e: Error) => {
          warnings.push(`top_holders: ${e.message}`);
          return { holders: [] as TopHolder[], raw: null };
        }),
        client.getTopTraders(trimmed).catch((e: Error) => {
          warnings.push(`top_traders: ${e.message}`);
          return { traders: [] as TopTrader[], raw: null };
        }),
        client.getTokenTrades(trimmed, 2).catch((e: Error) => {
          warnings.push(`trades: ${e.message}`);
          return { trades: [] as TokenTrade[], rawPages: [] };
        }),
        candidate.poolAddress && SUPPORTED_LP_DEXES.has(candidate.dexId.toLowerCase())
          ? client.getPoolLiquidityEvents(candidate.poolAddress, 2).catch((e: Error) => {
              warnings.push(`liquidity_events: ${e.message}`);
              return { events: [] as LiquidityEvent[], raw: [] };
            })
          : Promise.resolve({ events: [] as LiquidityEvent[], raw: [] }),
        infoRes.coingeckoCoinId
          ? client.getCoinTickersDepth(infoRes.coingeckoCoinId).catch((e: Error) => {
              warnings.push(`cex_depth: ${e.message}`);
              return { depth: null as CexDepthSummary | null, raw: null };
            })
          : Promise.resolve({ depth: null as CexDepthSummary | null, raw: null }),
      ]);

      // 3. Optional LP-spike trade range correlation (1 call)
      let allTrades = [...tradesRes.trades];
      if (lpRes.events.length >= 10 && candidate.poolAddress) {
        const topRemove = [...lpRes.events]
          .filter((ev) => ev.kind === "remove" && ev.volumeInUsd >= 1_000)
          .sort((a, b) => b.volumeInUsd - a.volumeInUsd)[0];
        if (topRemove) {
          const centerMs = Date.parse(topRemove.blockTimestamp);
          if (Number.isFinite(centerMs)) {
            const fromSec = Math.floor((centerMs - 30 * 60 * 1000) / 1000);
            const toSec = Math.floor((centerMs + 30 * 60 * 1000) / 1000);
            try {
              const win = await client.getPoolTradesInRange(
                candidate.poolAddress,
                fromSec,
                toSec
              );
              allTrades = [...allTrades, ...win.trades];
            } catch (err) {
              warnings.push(`lp_trades_range: ${(err as Error).message}`);
            }
          }
        }
      }

      // 4. Budgeted wallet transfers + balances for top 10 union wallets (20 calls max, concurrency 4)
      const unionWallets: string[] = [];
      const seen = new Set<string>();
      for (const t of tradersRes.traders.slice(0, 6)) {
        if (!seen.has(t.address)) {
          seen.add(t.address);
          unionWallets.push(t.address);
        }
      }
      for (const h of holdersRes.holders.slice(0, 6)) {
        if (!seen.has(h.address)) {
          seen.add(h.address);
          unionWallets.push(h.address);
        }
      }
      const probeList = unionWallets.slice(0, 10);

      const walletTransfers = new Map<string, WalletTransfer[]>();
      const walletBalances = new Map<string, WalletBalanceItem[]>();

      const CONCURRENCY = 4;
      for (let i = 0; i < probeList.length; i += CONCURRENCY) {
        const batch = probeList.slice(i, i + CONCURRENCY);
        await Promise.all(
          batch.map(async (wallet) => {
            try {
              walletTransfers.set(wallet, await client.getWalletTransfers(wallet));
            } catch {
              // skip single wallet failure
            }
            try {
              walletBalances.set(wallet, await client.getWalletBalances(wallet));
            } catch {
              // skip single wallet failure
            }
          })
        );
      }

      return buildDeepsightGraph({
        mode: "live",
        candidate,
        coingeckoCoinId: infoRes.coingeckoCoinId,
        holders: holdersRes.holders,
        traders: tradersRes.traders,
        walletTransfers,
        walletBalances,
        trades: allTrades,
        liquidityEvents: lpRes.events,
        cexDepth: cexRes.depth,
        warnings,
      });
    });
  }
}
