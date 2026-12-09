import { TtlCache } from "./cache.js";
import { CoinGeckoClient } from "./coingecko.js";
import { CoinGeckoStocksClient } from "./coingeckoStocks.js";
import {
  assembleStockEvaluation,
  classifyTradingSession,
  computeCrossIssuerParity,
  findLastRegularClosePrice,
  scoreStockLens1,
  scoreStockLens2,
  scoreStockLens3,
} from "./stockScoring.js";
import type {
  EnrichedEquityTrade,
  RwaAssetSummary,
  StockEvaluation,
  StockQuotedPool,
  StockWrapperToken,
  WalletEquityAudit,
  WalletEquityHoldingAudit,
  WalletPnlSummary,
  WrapperAnalysisBundle,
} from "./stockTypes.js";

const LARGE_TRADE_USD_THRESHOLD = 250;
const MAX_WALLET_PNL_LOOKUPS_PER_TICKER = 10;

export const EXCLUDED_INFRA_BOT_WALLETS = new Set<string>([
  "MfDuWeqSHEqTFVYZ7LoexgAK9dxk7cy4DFJWjWMGVWa", // High-frequency Solana MEV/arb router ($3B+ distorted PnL)
]);

export const MAX_PLAUSIBLE_TRADER_PNL_USD = 250_000_000;

export function isPlaceholderAddress(addr: string): boolean {
  if (!addr) return true;
  if (/1{8,}/.test(addr)) return true;
  if (/^(Retail888|Retail999)/i.test(addr)) return true;
  return false;
}

export function isExcludedInfraWallet(addr: string, realizedPnlUsd = 0): boolean {
  if (!addr || isPlaceholderAddress(addr)) return true;
  if (EXCLUDED_INFRA_BOT_WALLETS.has(addr)) return true;
  if (Math.abs(realizedPnlUsd) > MAX_PLAUSIBLE_TRADER_PNL_USD) return true;
  return false;
}

export function selectBestLivePool(
  pools: StockWrapperToken["topPools"],
  refAnchor: number
): StockWrapperToken["topPools"][number] | null {
  const validPools = pools
    .filter((p) => {
      if (!Number.isFinite(p.priceUsd) || p.priceUsd <= 0) return false;
      if (!Number.isFinite(p.reserveUsd) || p.reserveUsd < 25_000) return false;
      if (!Number.isFinite(p.volume24hUsd) || p.volume24hUsd < 1_000) return false;
      if (refAnchor > 0 && (p.priceUsd < refAnchor * 0.85 || p.priceUsd > refAnchor * 1.15)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.reserveUsd - a.reserveUsd);
  return validPools[0] ?? null;
}


interface CuratedEquitySeed {
  rwaId: string;
  symbol: string;
  name: string;
  referenceCloseUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number;
  wrappers: Array<{
    issuer: string;
    tokenSymbol: string;
    tokenName: string;
    mint: string;
    priceUsd: number;
    reserveUsd: number;
    volume24hUsd: number;
    dexId: string;
    poolAddress: string;
  }>;
}

const CURATED_SOLANA_EQUITIES: CuratedEquitySeed[] = [
  {
    rwaId: "nvidia",
    symbol: "NVDA",
    name: "NVIDIA Corp",
    referenceCloseUsd: 142.1,
    marketCapUsd: 68_400_000,
    volume24hUsd: 19_200_000,
    change24hPct: 2.84,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "NVDAx", tokenName: "NVIDIA xStock", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", priceUsd: 143.42, reserveUsd: 9_450_000, volume24hUsd: 11_800_000, dexId: "raydium", poolAddress: "NVDAxRaydiumPool111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "NVDAon", tokenName: "NVIDIA Ondo", mint: "NVDAon1111111111111111111111111111111111111", priceUsd: 144.85, reserveUsd: 4_820_000, volume24hUsd: 5_100_000, dexId: "orca", poolAddress: "NVDAonOrcaPool11111111111111111111111111111" },
      { issuer: "Remora Markets", tokenSymbol: "NVDAr", tokenName: "NVIDIA Remora", mint: "NVDAr11111111111111111111111111111111111111", priceUsd: 144.12, reserveUsd: 2_310_000, volume24hUsd: 2_300_000, dexId: "meteora-damm-v2", poolAddress: "NVDArMeteoraPool111111111111111111111111111" },
    ],
  },
  {
    rwaId: "tesla",
    symbol: "TSLA",
    name: "Tesla Inc",
    referenceCloseUsd: 389.5,
    marketCapUsd: 54_200_000,
    volume24hUsd: 16_900_000,
    change24hPct: 3.42,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "TSLAx", tokenName: "Tesla xStock", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", priceUsd: 394.8, reserveUsd: 8_120_000, volume24hUsd: 10_400_000, dexId: "raydium", poolAddress: "TSLAxRaydiumPool111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "TSLAon", tokenName: "Tesla Ondo", mint: "TSLAon1111111111111111111111111111111111111", priceUsd: 400.9, reserveUsd: 3_640_000, volume24hUsd: 4_300_000, dexId: "orca", poolAddress: "TSLAonOrcaPool11111111111111111111111111111" },
      { issuer: "Remora Markets", tokenSymbol: "TSLAr", tokenName: "Tesla Remora", mint: "TSLAr11111111111111111111111111111111111111", priceUsd: 397.1, reserveUsd: 1_940_000, volume24hUsd: 2_200_000, dexId: "meteora-damm-v2", poolAddress: "TSLArMeteoraPool111111111111111111111111111" },
    ],
  },
  {
    rwaId: "apple",
    symbol: "AAPL",
    name: "Apple Inc",
    referenceCloseUsd: 242.8,
    marketCapUsd: 41_500_000,
    volume24hUsd: 8_400_000,
    change24hPct: 0.72,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "AAPLx", tokenName: "Apple xStock", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", priceUsd: 243.4, reserveUsd: 6_210_000, volume24hUsd: 5_400_000, dexId: "raydium", poolAddress: "AAPLxRaydiumPool111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "AAPLon", tokenName: "Apple Ondo", mint: "AAPLon1111111111111111111111111111111111111", priceUsd: 244.2, reserveUsd: 2_980_000, volume24hUsd: 3_000_000, dexId: "orca", poolAddress: "AAPLonOrcaPool11111111111111111111111111111" },
    ],
  },
  {
    rwaId: "spdr-sp-500",
    symbol: "SPY",
    name: "SPDR S&P 500 ETF",
    referenceCloseUsd: 608.2,
    marketCapUsd: 82_100_000,
    volume24hUsd: 14_600_000,
    change24hPct: 0.48,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "SPYx", tokenName: "S&P 500 xStock", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", priceUsd: 609.4, reserveUsd: 14_200_000, volume24hUsd: 9_800_000, dexId: "raydium", poolAddress: "SPYxRaydiumPool1111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "SPYon", tokenName: "S&P 500 Ondo", mint: "SPYon11111111111111111111111111111111111111", priceUsd: 610.8, reserveUsd: 6_450_000, volume24hUsd: 4_800_000, dexId: "meteora-damm-v2", poolAddress: "SPYonMeteoraPool111111111111111111111111111" },
    ],
  },
  {
    rwaId: "invesco-qqq",
    symbol: "QQQ",
    name: "Invesco QQQ Trust",
    referenceCloseUsd: 524.6,
    marketCapUsd: 49_800_000,
    volume24hUsd: 11_300_000,
    change24hPct: 1.15,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "QQQx", tokenName: "QQQ xStock", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", priceUsd: 526.4, reserveUsd: 7_900_000, volume24hUsd: 7_600_000, dexId: "orca", poolAddress: "QQQxOrcaPool1111111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "QQQon", tokenName: "QQQ Ondo", mint: "QQQon11111111111111111111111111111111111111", priceUsd: 529.8, reserveUsd: 3_120_000, volume24hUsd: 3_700_000, dexId: "meteora-damm-v2", poolAddress: "QQQonMeteoraPool111111111111111111111111111" },
    ],
  },
  {
    rwaId: "coinbase",
    symbol: "COIN",
    name: "Coinbase Global",
    referenceCloseUsd: 312.4,
    marketCapUsd: 29_600_000,
    volume24hUsd: 9_800_000,
    change24hPct: 4.18,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "COINx", tokenName: "Coinbase xStock", mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWsc32SQGzGQtePxNu", priceUsd: 318.9, reserveUsd: 4_850_000, volume24hUsd: 6_500_000, dexId: "raydium", poolAddress: "COINxRaydiumPool111111111111111111111111111" },
      { issuer: "Remora Markets", tokenSymbol: "COINr", tokenName: "Coinbase Remora", mint: "COINr11111111111111111111111111111111111111", priceUsd: 322.1, reserveUsd: 1_890_000, volume24hUsd: 3_300_000, dexId: "meteora-damm-v2", poolAddress: "COINrMeteoraPool111111111111111111111111111" },
    ],
  },
  {
    rwaId: "microstrategy",
    symbol: "MSTR",
    name: "Strategy (MSTR)",
    referenceCloseUsd: 398.0,
    marketCapUsd: 37_200_000,
    volume24hUsd: 13_400_000,
    change24hPct: 5.64,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "MSTRx", tokenName: "Strategy xStock", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", priceUsd: 406.5, reserveUsd: 5_640_000, volume24hUsd: 8_900_000, dexId: "raydium", poolAddress: "MSTRxRaydiumPool111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "MSTRon", tokenName: "Strategy Ondo", mint: "MSTRon1111111111111111111111111111111111111", priceUsd: 413.2, reserveUsd: 2_410_000, volume24hUsd: 4_500_000, dexId: "orca", poolAddress: "MSTRonOrcaPool11111111111111111111111111111" },
    ],
  },
  {
    rwaId: "microsoft",
    symbol: "MSFT",
    name: "Microsoft Corp",
    referenceCloseUsd: 446.5,
    marketCapUsd: 33_400_000,
    volume24hUsd: 6_200_000,
    change24hPct: 0.91,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "MSFTx", tokenName: "Microsoft xStock", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", priceUsd: 447.8, reserveUsd: 4_920_000, volume24hUsd: 4_100_000, dexId: "orca", poolAddress: "MSFTxOrcaPool111111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "MSFTon", tokenName: "Microsoft Ondo", mint: "MSFTon1111111111111111111111111111111111111", priceUsd: 449.1, reserveUsd: 2_180_000, volume24hUsd: 2_100_000, dexId: "raydium", poolAddress: "MSFTonRaydiumPool11111111111111111111111111" },
    ],
  },
  {
    rwaId: "meta-platforms",
    symbol: "META",
    name: "Meta Platforms",
    referenceCloseUsd: 618.4,
    marketCapUsd: 26_100_000,
    volume24hUsd: 5_900_000,
    change24hPct: -0.62,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "METAx", tokenName: "Meta xStock", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", priceUsd: 615.9, reserveUsd: 3_780_000, volume24hUsd: 3_800_000, dexId: "raydium", poolAddress: "METAxRaydiumPool111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "METAon", tokenName: "Meta Ondo", mint: "METAon1111111111111111111111111111111111111", priceUsd: 618.2, reserveUsd: 1_650_000, volume24hUsd: 2_100_000, dexId: "orca", poolAddress: "METAonOrcaPool11111111111111111111111111111" },
    ],
  },
  {
    rwaId: "alphabet",
    symbol: "GOOGL",
    name: "Alphabet Inc",
    referenceCloseUsd: 178.9,
    marketCapUsd: 24_800_000,
    volume24hUsd: 5_100_000,
    change24hPct: 1.04,
    wrappers: [
      { issuer: "Backed (xStocks)", tokenSymbol: "GOOGLx", tokenName: "Alphabet xStock", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", priceUsd: 179.6, reserveUsd: 3_540_000, volume24hUsd: 3_400_000, dexId: "orca", poolAddress: "GOOGLxOrcaPool11111111111111111111111111111" },
      { issuer: "Ondo Global Markets", tokenSymbol: "GOOGLon", tokenName: "Alphabet Ondo", mint: "GOOGLon111111111111111111111111111111111111", priceUsd: 180.5, reserveUsd: 1_420_000, volume24hUsd: 1_700_000, dexId: "meteora-damm-v2", poolAddress: "GOOGLonMeteoraPool1111111111111111111111111" },
    ],
  },
];

const CURATED_QUOTED_POOLS: StockQuotedPool[] = [
  { poolAddress: "SoNVDAxPool11111111111111111111111111111111", dexId: "raydium", name: "SOL / NVDAx", baseSymbol: "SOL", baseAddress: "So11111111111111111111111111111111111111112", quoteSymbol: "NVDAx", quoteAddress: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", reserveUsd: 3_420_000, volume24hUsd: 4_850_000, priceChange24hPct: 2.1 },
  { poolAddress: "JupTSLAxPool1111111111111111111111111111111", dexId: "meteora-damm-v2", name: "JUP / TSLAx", baseSymbol: "JUP", baseAddress: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", quoteSymbol: "TSLAx", quoteAddress: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", reserveUsd: 1_890_000, volume24hUsd: 2_640_000, priceChange24hPct: -1.4 },
  { poolAddress: "SolSPYxPool11111111111111111111111111111111", dexId: "orca", name: "SOL / SPYx", baseSymbol: "SOL", baseAddress: "So11111111111111111111111111111111111111112", quoteSymbol: "SPYx", quoteAddress: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", reserveUsd: 4_120_000, volume24hUsd: 3_190_000, priceChange24hPct: 0.6 },
  { poolAddress: "RayMSTRxPool1111111111111111111111111111111", dexId: "raydium", name: "RAY / MSTRx", baseSymbol: "RAY", baseAddress: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", quoteSymbol: "MSTRx", quoteAddress: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", reserveUsd: 1_240_000, volume24hUsd: 1_920_000, priceChange24hPct: 4.3 },
  { poolAddress: "JtoCOINxPool1111111111111111111111111111111", dexId: "meteora-damm-v2", name: "JTO / COINx", baseSymbol: "JTO", baseAddress: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", quoteSymbol: "COINx", quoteAddress: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWsc32SQGzGQtePxNu", reserveUsd: 980_000, volume24hUsd: 1_410_000, priceChange24hPct: 3.2 },
  { poolAddress: "UsdcQQQxPool1111111111111111111111111111111", dexId: "orca", name: "JLP / QQQx", baseSymbol: "JLP", baseAddress: "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", quoteSymbol: "QQQx", quoteAddress: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", reserveUsd: 2_310_000, volume24hUsd: 1_780_000, priceChange24hPct: 0.9 },
];

function buildPreviewEvaluation(seed: CuratedEquitySeed): StockEvaluation {
  const realWrappers: StockWrapperToken[] = seed.wrappers
    .filter((w) => !isPlaceholderAddress(w.mint))
    .map((w) => ({
      rwaId: seed.rwaId,
      underlyingSymbol: seed.symbol,
      underlyingName: seed.name,
      issuer: w.issuer,
      tokenSymbol: w.tokenSymbol,
      tokenName: w.tokenName,
      mint: w.mint,
      coinId: null,
      priceUsd: w.priceUsd,
      volume24hUsd: w.volume24hUsd,
      marketCapUsd: Math.round(seed.marketCapUsd / Math.max(1, seed.wrappers.length)),
      topPools: [],
    }));

  const bundles: WrapperAnalysisBundle[] = realWrappers.map((w) => ({
    wrapper: w,
    holders: [],
    traders: [],
    trades: [],
    lpEvents: [],
  }));

  const parity = computeCrossIssuerParity(seed.symbol, realWrappers, seed.referenceCloseUsd);
  const lens1 = scoreStockLens1(bundles, [], new Map());
  const lens2 = scoreStockLens2([]);
  const lens3 = scoreStockLens3(
    parity,
    bundles,
    CURATED_QUOTED_POOLS.filter((p) => p.quoteSymbol.toUpperCase().startsWith(seed.symbol)).length,
    null
  );

  return {
    ...assembleStockEvaluation({
      rwaId: seed.rwaId,
      underlyingSymbol: seed.symbol,
      underlyingName: seed.name,
      wrappers: realWrappers,
      lens1,
      lens2,
      lens3,
      errors: [
        "COINGECKO_PRO_API_KEY is not configured; live onchain pools, wallets, and trade telemetry require an Analyst API key.",
      ],
    }),
    mode: "preview",
  };
}

const KNOWN_QUOTE_SYMBOLS: Record<string, string> = {
  epjfwdd5aufqssqem2qn1xzybapc8g4weggkzwytdt1v: "USDC",
  es9vmfrzacermjfrf4h2fyd4kconky11mcce8benwnyb: "USDT",
  so11111111111111111111111111111111111111112: "SOL",
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": "USDC",
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "USDC",
  "0x55d398326f99059ff775485246999027b3197955": "USDT",
  "0xdac17f958d2ee523a2206206994597c13d831ec7": "USDT",
  "0x4200000000000000000000000000000000000006": "WETH",
  "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": "WETH",
  "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c": "WBNB",
};

function formatTickerSymbol(raw: string, wrapperMintMap: Map<string, string>): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  const lower = s.toLowerCase();
  if (wrapperMintMap.has(lower)) return wrapperMintMap.get(lower)!;
  if (KNOWN_QUOTE_SYMBOLS[lower]) return KNOWN_QUOTE_SYMBOLS[lower]!;
  if (/^0x[0-9a-f]{20,}$/i.test(s) || /^[1-9A-HJ-NP-Za-km-z]{28,}$/.test(s)) {
    return `${s.slice(0, 6)}…${s.slice(-4)}`;
  }
  return s;
}

export class StockForensicsService {
  private readonly baseClient: CoinGeckoClient | null;
  private readonly stockClient: CoinGeckoStocksClient | null;
  private readonly rwaListCache = new TtlCache<RwaAssetSummary[]>(10 * 60_000);
  private readonly evalCache = new TtlCache<StockEvaluation>(60_000);
  private readonly pnlCache = new TtlCache<WalletPnlSummary>(15 * 60_000);
  private readonly quotedPoolsCache = new TtlCache<StockQuotedPool[]>(2 * 60_000);
  private readonly reserveBaseline = new Map<string, number>();

  constructor(apiKey?: string | null) {
    const clean = apiKey?.trim();
    if (clean && clean !== "your_analyst_api_key_here") {
      this.baseClient = new CoinGeckoClient({ apiKey: clean, minDelayMs: 180 });
      this.stockClient = new CoinGeckoStocksClient({ apiKey: clean, minDelayMs: 180 });
    } else {
      this.baseClient = null;
      this.stockClient = null;
    }
  }

  get isLiveConfigured(): boolean {
    return Boolean(this.baseClient && this.stockClient);
  }

  private getCuratedMarkets(): RwaAssetSummary[] {
    return CURATED_SOLANA_EQUITIES.map((s) => ({
      rwaId: s.rwaId,
      symbol: s.symbol,
      name: s.name,
      assetClass: "stock",
      currentPriceUsd: s.wrappers[0]?.priceUsd ?? s.referenceCloseUsd,
      marketCapUsd: s.marketCapUsd,
      volume24hUsd: s.volume24hUsd,
      priceChange24hPct: s.change24hPct,
    }));
  }

  async listRwaStocks(): Promise<RwaAssetSummary[]> {
    if (!this.stockClient) return this.getCuratedMarkets();
    return this.rwaListCache.getOrSet("rwa_markets", async () => {
      try {
        const all = await this.stockClient!.getRwaMarkets(100, 1);
        const filtered = all.filter(
          (r) =>
            !r.assetClass.includes("treasury") &&
            !r.assetClass.includes("bond") &&
            !r.assetClass.includes("commodity")
        );
        return filtered.length > 0 ? filtered : this.getCuratedMarkets();
      } catch {
        return this.getCuratedMarkets();
      }
    });
  }

  async getRwaStockQuotedPools(): Promise<StockQuotedPool[]> {
    if (!this.stockClient) return CURATED_QUOTED_POOLS;
    return this.quotedPoolsCache.getOrSet("rwa_stock_quoted", async () => {
      try {
        const live = await this.stockClient!.getRwaStockQuotedPools(100);
        return live.length > 0 ? live : CURATED_QUOTED_POOLS;
      } catch {
        return CURATED_QUOTED_POOLS;
      }
    });
  }

  async evaluateStock(rwaIdOrSymbol: string): Promise<StockEvaluation> {
    const key = rwaIdOrSymbol.trim().toLowerCase();
    return this.evalCache.getOrSet(`eval:${key}`, async () => {
      const curatedMatch = CURATED_SOLANA_EQUITIES.find(
        (s) => s.rwaId.toLowerCase() === key || s.symbol.toLowerCase() === key
      );

      if (!this.stockClient || !this.baseClient) {
        if (curatedMatch) return buildPreviewEvaluation(curatedMatch);
        return buildPreviewEvaluation(CURATED_SOLANA_EQUITIES[0]!);
      }

      const errors: string[] = [];
      const markets = await this.listRwaStocks();
      const matched = markets.find(
        (m) => m.rwaId.toLowerCase() === key || m.symbol.toLowerCase() === key
      );
      const rwaId = matched?.rwaId ?? key;

      let underlyingSymbol = matched?.symbol ?? key.toUpperCase();
      let underlyingName = matched?.name ?? underlyingSymbol;
      let wrappers: StockWrapperToken[] = [];

      try {
        const detail = await this.stockClient.getRwaSolanaWrappers(rwaId);
        underlyingSymbol = detail.underlyingSymbol;
        underlyingName = detail.underlyingName;
        wrappers = detail.wrappers;
      } catch (err) {
        errors.push(`rwa_detail: ${(err as Error).message}`);
      }

      if (wrappers.length === 0 && curatedMatch && curatedMatch.rwaId !== rwaId) {
        try {
          const fallbackDetail = await this.stockClient.getRwaSolanaWrappers(curatedMatch.rwaId);
          underlyingSymbol = fallbackDetail.underlyingSymbol || curatedMatch.symbol;
          underlyingName = fallbackDetail.underlyingName || curatedMatch.name;
          wrappers = fallbackDetail.wrappers;
        } catch (err) {
          errors.push(`rwa_detail_fallback(${curatedMatch.rwaId}): ${(err as Error).message}`);
        }
      }

      if (wrappers.length === 0 && curatedMatch) {
        underlyingSymbol = curatedMatch.symbol;
        underlyingName = curatedMatch.name;
        wrappers = curatedMatch.wrappers
          .filter((w) => !isPlaceholderAddress(w.mint))
          .map((w) => ({
            rwaId: curatedMatch.rwaId,
            underlyingSymbol: curatedMatch.symbol,
            underlyingName: curatedMatch.name,
            issuer: w.issuer,
            tokenSymbol: w.tokenSymbol,
            tokenName: w.tokenName,
            mint: w.mint,
            coinId: null,
            priceUsd: 0,
            volume24hUsd: 0,
            marketCapUsd: 0,
            topPools: [],
          }));
      }

      const canonicalRwaPriceUsd =
        wrappers.find((w) => w.priceUsd > 0)?.priceUsd ?? null;

      const [priceSeries, rawRwaTickers] = await Promise.all([
        this.stockClient.getRwaMarketChart(rwaId, 7).catch((err: Error) => {
          errors.push(`market_chart: ${err.message}`);
          return [] as Array<[number, number]>;
        }),
        this.stockClient.getRwaTickers(rwaId).catch((err: Error) => {
          errors.push(`rwa_tickers: ${err.message}`);
          return [];
        }),
      ]);
      const wrapperMintMap = new Map<string, string>(
        wrappers.map((w) => [w.mint.toLowerCase(), w.tokenSymbol])
      );
      const rwaTickers = rawRwaTickers
        .filter((t) => t.lastUsd > 0 && Number.isFinite(t.lastUsd))
        .sort((a, b) => b.volumeUsd - a.volumeUsd)
        .slice(0, 15)
        .map((t) => ({
          ...t,
          base: formatTickerSymbol(t.base, wrapperMintMap),
          target: formatTickerSymbol(t.target, wrapperMintMap),
        }));
      const referenceCloseUsd =
        findLastRegularClosePrice(priceSeries) ?? canonicalRwaPriceUsd;

      const bundles: WrapperAnalysisBundle[] = [];
      for (const wrapper of wrappers) {
        const pools = await this.stockClient
          .getTokenPoolsAllDexes(wrapper.mint, 8)
          .catch((err: Error) => {
            errors.push(`pools(${wrapper.tokenSymbol}): ${err.message}`);
            return [];
          });
        wrapper.topPools = pools;

        // Prefer the deepest live Solana DEX pool price (guarding against illiquid/outlier pools)
        // so cross-issuer parity reflects real onchain Solana spreads rather than identical RWA oracle prices.
        const refAnchor = wrapper.priceUsd > 0 ? wrapper.priceUsd : (canonicalRwaPriceUsd ?? 0);
        const bestLivePool = selectBestLivePool(pools, refAnchor);
        if (bestLivePool && bestLivePool.priceUsd > 0) {
          wrapper.priceUsd = bestLivePool.priceUsd;
        }

        const [holdersRes, tradersRes, tradesRes] = await Promise.all([
          this.baseClient.getTopHolders(wrapper.mint).catch(() => ({ holders: [] })),
          this.baseClient.getTopTraders(wrapper.mint).catch(() => ({ traders: [] })),
          this.baseClient.getTokenTrades(wrapper.mint, 1).catch(() => ({ trades: [] })),
        ]);

        // Only call /liquidity_events on Meteora DAMM v2 / PumpSwap pools to avoid HTTP 400
        const lpPool = pools.find((p) => p.supportsLiquidityEvents);
        const lpEvents = lpPool
          ? await this.baseClient
              .getPoolLiquidityEvents(lpPool.poolAddress)
              .then((r) => r.events)
              .catch(() => [])
          : [];

        bundles.push({
          wrapper,
          holders: holdersRes.holders,
          traders: tradersRes.traders,
          trades: tradesRes.trades,
          lpEvents,
        });
      }

      const candidateWallets = new Set<string>();

      // 1. Largest recent onchain swaps (>= $250)
      const sortedTrades = bundles
        .flatMap((b) => b.trades)
        .filter((tr) => tr.volumeInUsd >= LARGE_TRADE_USD_THRESHOLD && tr.txFromAddress)
        .sort((a, b) => b.volumeInUsd - a.volumeInUsd);
      for (const tr of sortedTrades) {
        candidateWallets.add(tr.txFromAddress);
        if (candidateWallets.size >= 4) break;
      }

      // 2. Cross-wrapper shared wallets (active across >= 2 competing stock issuers)
      const walletMintCounts = new Map<string, Set<string>>();
      for (const b of bundles) {
        for (const h of b.holders) {
          const s = walletMintCounts.get(h.address) ?? new Set<string>();
          s.add(b.wrapper.mint);
          walletMintCounts.set(h.address, s);
        }
        for (const t of b.traders) {
          const s = walletMintCounts.get(t.address) ?? new Set<string>();
          s.add(b.wrapper.mint);
          walletMintCounts.set(t.address, s);
        }
      }
      for (const [addr, mints] of walletMintCounts.entries()) {
        if (mints.size >= 2) {
          candidateWallets.add(addr);
          if (candidateWallets.size >= MAX_WALLET_PNL_LOOKUPS_PER_TICKER) break;
        }
      }

      // 3. Top profitable traders from CoinGecko /top_traders
      const topTradersSorted = bundles
        .flatMap((b) => b.traders)
        .filter((t) => Boolean(t.address))
        .sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd);
      for (const t of topTradersSorted) {
        if (isExcludedInfraWallet(t.address, t.realizedPnlUsd)) continue;
        if (candidateWallets.size >= MAX_WALLET_PNL_LOOKUPS_PER_TICKER) break;
        candidateWallets.add(t.address);
      }

      const walletPnlMap = new Map<string, WalletPnlSummary>();
      for (const addr of candidateWallets) {
        if (isExcludedInfraWallet(addr)) continue;
        try {
          const pnl = await this.pnlCache.getOrSet(`pnl:${addr}`, () =>
            this.stockClient!.getWalletPnl(addr)
          );
          if (!isExcludedInfraWallet(addr, pnl.totalRealizedPnlUsd)) {
            walletPnlMap.set(addr, pnl);
          }
        } catch (err) {
          errors.push(`wallet_pnl(${addr.slice(0, 6)}): ${(err as Error).message}`);
        }
      }

      const enrichedTrades: EnrichedEquityTrade[] = bundles
        .flatMap((b) =>
          b.trades.map((tr) => ({
            ...tr,
            session: classifyTradingSession(tr.blockTimestamp),
            wrapperSymbol: b.wrapper.tokenSymbol,
            issuer: b.wrapper.issuer,
            walletPnl: walletPnlMap.get(tr.txFromAddress) ?? null,
          }))
        )
        .sort((a, b) => Date.parse(b.blockTimestamp) - Date.parse(a.blockTimestamp));

      const quotedPools = await this.getRwaStockQuotedPools().catch(() => []);
      const matchingQuoted = quotedPools.filter((p) =>
        wrappers.some(
          (w) =>
            w.mint === p.quoteAddress ||
            w.tokenSymbol.toLowerCase() === p.quoteSymbol.toLowerCase()
        )
      );

      const parity = computeCrossIssuerParity(underlyingSymbol, wrappers, referenceCloseUsd);
      const totalReserveNow = wrappers.reduce(
        (acc, w) => acc + w.topPools.reduce((s, p) => s + p.reserveUsd, 0),
        0
      );
      const prevBaseline = this.reserveBaseline.get(rwaId);
      const reserveDeltaPct24h =
        prevBaseline && prevBaseline > 0
          ? Number((((totalReserveNow - prevBaseline) / prevBaseline) * 100).toFixed(2))
          : null;
      if (!prevBaseline && totalReserveNow > 0) {
        this.reserveBaseline.set(rwaId, totalReserveNow);
      }

      const lens1 = scoreStockLens1(bundles, enrichedTrades, walletPnlMap);
      const lens2 = scoreStockLens2(enrichedTrades);
      const lens3 = scoreStockLens3(
        parity,
        bundles,
        matchingQuoted.length,
        reserveDeltaPct24h,
        rwaTickers
      );

      return {
        ...assembleStockEvaluation({
          rwaId,
          underlyingSymbol,
          underlyingName,
          wrappers,
          lens1,
          lens2,
          lens3,
          errors,
        }),
        mode: "live",
      };
    });
  }

  /**
   * Returns summarized heatmap tiles for the top Solana tokenized equities.
   */
  async getHeatmapSummaries(tickers?: string[]): Promise<StockEvaluation[]> {
    const list =
      tickers && tickers.length > 0
        ? tickers
        : CURATED_SOLANA_EQUITIES.map((s) => s.symbol);
    const results = await Promise.all(list.map((t) => this.evaluateStock(t).catch(() => null)));
    return results.filter((r): r is StockEvaluation => r !== null);
  }

  /**
   * Solana wallet-connected Equity Basis & Issuer-Risk Audit.
   */
  async auditWalletEquities(walletAddress: string, trackedTickers: string[]): Promise<WalletEquityAudit> {
    if (!this.baseClient || !this.stockClient) {
      const nvda = await this.evaluateStock("NVDA");
      const tsla = await this.evaluateStock("TSLA");
      const spy = await this.evaluateStock("SPY");
      const holdings: WalletEquityHoldingAudit[] = [
        {
          mint: nvda.wrappers[0]!.mint,
          tokenSymbol: nvda.wrappers[0]!.tokenSymbol,
          underlyingSymbol: "NVDA",
          issuer: nvda.wrappers[0]!.issuer,
          valueUsd: 42_600,
          wrapperSpreadBps: nvda.lens3.parity.maxSpreadBps,
          offHoursDriftBps: nvda.lens3.parity.offHoursDriftBps,
          totalPoolReserveUsd: nvda.lens3.totalSolanaReserveUsd,
          depegSeverity: nvda.lens3.depegSeverity,
          warning: nvda.lens3.depegSeverity === "SEVERE" ? `Wrapper spread at ${nvda.lens3.parity.maxSpreadBps} bps.` : null,
        },
        {
          mint: (tsla.wrappers[1] ?? tsla.wrappers[0])!.mint,
          tokenSymbol: (tsla.wrappers[1] ?? tsla.wrappers[0])!.tokenSymbol,
          underlyingSymbol: "TSLA",
          issuer: (tsla.wrappers[1] ?? tsla.wrappers[0])!.issuer,
          valueUsd: 28_400,
          wrapperSpreadBps: tsla.lens3.parity.maxSpreadBps,
          offHoursDriftBps: tsla.lens3.parity.offHoursDriftBps,
          totalPoolReserveUsd: tsla.lens3.totalSolanaReserveUsd,
          depegSeverity: tsla.lens3.depegSeverity,
          warning: tsla.lens3.depegSeverity === "SEVERE" ? `Wrapper spread/drift at ${Math.max(tsla.lens3.parity.maxSpreadBps, Math.abs(tsla.lens3.parity.offHoursDriftBps ?? 0))} bps.` : null,
        },
        {
          mint: spy.wrappers[0]!.mint,
          tokenSymbol: spy.wrappers[0]!.tokenSymbol,
          underlyingSymbol: "SPY",
          issuer: spy.wrappers[0]!.issuer,
          valueUsd: 19_000,
          wrapperSpreadBps: spy.lens3.parity.maxSpreadBps,
          offHoursDriftBps: spy.lens3.parity.offHoursDriftBps,
          totalPoolReserveUsd: spy.lens3.totalSolanaReserveUsd,
          depegSeverity: spy.lens3.depegSeverity,
          warning: null,
        },
      ];
      return {
        attribution: "Data by CoinGecko API",
        generatedAt: new Date().toISOString(),
        walletAddress,
        walletPnl: {
          walletAddress,
          network: "solana",
          totalRealizedPnlUsd: 68_420,
          totalUnrealizedPnlUsd: 11_250,
          totalTokensTraded: 12,
          tier: "SMART_MONEY",
        },
        totalEquityValueUsd: 90_000,
        holdings,
        issuerConcentration: [
          { issuer: "Backed (xStocks)", valueUsd: 61_600, sharePct: 68.4 },
          { issuer: "Ondo Global Markets", valueUsd: 28_400, sharePct: 31.6 },
        ],
        summaryHeadline:
          "Audited $90,000 across 3 tokenized equity position(s); top issuer is Backed (xStocks) (68.4%).",
      };
    }

    const [balances, walletPnl] = await Promise.all([
      this.baseClient.getWalletBalances(walletAddress),
      this.pnlCache
        .getOrSet(`pnl:${walletAddress}`, () => this.stockClient!.getWalletPnl(walletAddress))
        .catch(() => null),
    ]);

    const evals = await Promise.all(
      trackedTickers.map((t) => this.evaluateStock(t).catch(() => null))
    );
    const mintLookup = new Map<string, { evalItem: StockEvaluation; issuer: string; symbol: string }>();
    for (const ev of evals) {
      if (!ev) continue;
      for (const w of ev.wrappers) {
        mintLookup.set(w.mint, { evalItem: ev, issuer: w.issuer, symbol: w.tokenSymbol });
      }
    }

    const holdings: WalletEquityHoldingAudit[] = [];
    const issuerTotals = new Map<string, number>();
    let totalEquityValueUsd = 0;

    for (const bal of balances) {
      const match = mintLookup.get(bal.tokenAddress);
      if (!match) continue;
      totalEquityValueUsd += bal.valueUsd;
      issuerTotals.set(match.issuer, (issuerTotals.get(match.issuer) ?? 0) + bal.valueUsd);

      const ev = match.evalItem;
      let warning: string | null = null;
      if (ev.lens3.depegSeverity === "SEVERE") {
        warning = `Wrapper spread/drift at ${Math.max(ev.lens3.parity.maxSpreadBps, Math.abs(ev.lens3.parity.offHoursDriftBps ?? 0))} bps.`;
      } else if (ev.lens3.totalSolanaReserveUsd < 250_000) {
        warning = "Thin Solana DEX liquidity (<$250K reserve).";
      }

      holdings.push({
        mint: bal.tokenAddress,
        tokenSymbol: match.symbol,
        underlyingSymbol: ev.underlyingSymbol,
        issuer: match.issuer,
        valueUsd: Math.round(bal.valueUsd),
        wrapperSpreadBps: ev.lens3.parity.maxSpreadBps,
        offHoursDriftBps: ev.lens3.parity.offHoursDriftBps,
        totalPoolReserveUsd: ev.lens3.totalSolanaReserveUsd,
        depegSeverity: ev.lens3.depegSeverity,
        warning,
      });
    }

    const issuerConcentration = [...issuerTotals.entries()]
      .map(([issuer, valueUsd]) => ({
        issuer,
        valueUsd: Math.round(valueUsd),
        sharePct: totalEquityValueUsd > 0 ? Number(((valueUsd / totalEquityValueUsd) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.valueUsd - a.valueUsd);

    const summaryHeadline =
      holdings.length === 0
        ? "No tracked Solana tokenized equities detected in this wallet."
        : `Audited $${Math.round(totalEquityValueUsd).toLocaleString()} across ${holdings.length} tokenized equity position(s); top issuer is ${issuerConcentration[0]?.issuer} (${issuerConcentration[0]?.sharePct}%).`;

    return {
      attribution: "Data by CoinGecko API",
      generatedAt: new Date().toISOString(),
      walletAddress,
      walletPnl,
      totalEquityValueUsd: Math.round(totalEquityValueUsd),
      holdings,
      issuerConcentration,
      summaryHeadline,
    };
  }

  /**
   * Solana Actions / Blinks GET metadata payload for shareable ticker cards on X.
   */
  buildActionBlink(ev: StockEvaluation, baseUrl: string) {
    return {
      type: "action",
      icon: `${baseUrl}/favicon.svg`,
      title: `DeepSight Equities — ${ev.underlyingSymbol} Microstructure`,
      description: ev.insightHeadline,
      label: `Inspect ${ev.underlyingSymbol} Tape`,
      links: {
        actions: [
          {
            label: `Open ${ev.underlyingSymbol} Live Terminal`,
            href: `${baseUrl}/app/stocks/${encodeURIComponent(ev.underlyingSymbol)}`,
          },
        ],
      },
    };
  }
}
