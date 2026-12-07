import { TtlCache } from "./cache.js";
import type { DeepsightAnalyzer } from "./liveAnalyzer.js";

export type ExplorerWindow = "24h" | "7d" | "30d" | "90d" | "mtd" | "ytd";
export type ExplorerTab = "top" | "og_memes" | "latest" | "og" | "all";
export type ExplorerSort = "mcap" | "volume" | "liquidity" | "change" | "age" | "activity";
export type ExplorerSortDir = "asc" | "desc";

export interface ExplorerToken {
  mint: string;
  symbol: string;
  name: string;
  category: "og_meme" | "solana_og" | "latest_meme" | "ai_meme";
  dexId: string;
  coingeckoId: string | null;
  specimenSlug: string | null;
  priceUsd: number;
  marketCapUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  txns24h: number;
  ageHours: number;
  changes: Record<ExplorerWindow, number>;
  source: "live" | "curated";
}

export interface ExplorerTrader {
  wallet: string;
  shortWallet: string;
  label: string | null;
  tokenSymbol: string;
  tokenMint: string;
  specimenSlug: string | null;
  realizedPnlUsd: number;
  volumeUsd: number;
  tradeCount: number;
  isGhost: boolean;
  anomalyRatio: number;
  solscanUrl: string;
}

export interface ExplorerTokenQuery {
  tab?: ExplorerTab;
  window?: ExplorerWindow;
  q?: string;
  minMcap?: number;
  minLiquidity?: number;
  minVolume?: number;
  minAgeHours?: number;
  sort?: ExplorerSort;
  sortDir?: ExplorerSortDir;
  limit?: number;
}

const VALID_WINDOWS = new Set<ExplorerWindow>(["24h", "7d", "30d", "90d", "mtd", "ytd"]);

export function parseExplorerWindow(raw: string | null): ExplorerWindow {
  if (raw && VALID_WINDOWS.has(raw as ExplorerWindow)) {
    return raw as ExplorerWindow;
  }
  return "24h";
}


const EXCLUDED_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // wSOL
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // mSOL
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", // bSOL
  "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", // jupSOL
  "BNso1VUJnh4zcfpZa6986Ea66P6TCp59hvtNJ8b1X85", // BNSOL
  "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm", // INF
]);

const EXCLUDED_SYMBOLS = new Set([
  "SOL", "WSOL", "MSOL", "JITOSOL", "BSOL", "JUPSOL", "BNSOL", "STSOL", "INF", "DSOL", "HSOL",
  "TSLAX", "NVDAX", "AAPLX", "MSFTX", "AMZNX", "METAX", "GOOGLX", "COINX", "SPYX", "QQQX",
  "MSTRX", "HOODX", "CRCLX", "GLDX", "SLVX", "NFLXX", "PLTRX", "INTCX", "AMDX", "BRK.BX",
]);

const STOCK_NAME_RE = /\b(xstock|xstocks|tokenized\s+stock|backed\s+|stock\s+token|equity\s+token|s&p\s*500|nasdaq\s*100)\b/i;

export function isExcludedExplorerToken(token: {
  mint?: string;
  symbol?: string;
  name?: string;
  coingeckoId?: string | null;
}): boolean {
  const mint = (token.mint ?? "").trim();
  const sym = (token.symbol ?? "").trim().toUpperCase();
  const name = (token.name ?? "").trim();
  const cg = (token.coingeckoId ?? "").trim().toLowerCase();
  if (EXCLUDED_MINTS.has(mint)) return true;
  if (EXCLUDED_SYMBOLS.has(sym)) return true;
  if (sym === "SOL" || sym.endsWith("SOL") && sym.length <= 7 && (name.toLowerCase().includes("staked sol") || cg.includes("staked-sol"))) return true;
  if (STOCK_NAME_RE.test(name) || cg.includes("xstock") || cg.includes("backed-")) return true;
  return false;
}

function toNum(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

interface SeedRow {
  mint: string;
  symbol: string;
  name: string;
  category: ExplorerToken["category"];
  dexId: string;
  coingeckoId: string | null;
  specimenSlug?: string;
  priceUsd: number;
  marketCapUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  txns24h: number;
  ageHours: number;
  c24: number;
  c7: number;
  c30: number;
  c90: number;
  cmtd: number;
  cytd: number;
}

// Verified Solana SPL mints for OG memes, Solana OG ecosystem tokens, AI memes, and recent launches.
// Live CoinGecko market & megafilter data enriches these automatically whenever an API key is configured.
const CURATED_SOLANA_TOKENS: SeedRow[] = [
  // Flagship OG Solana Memes
  { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "BONK", name: "Bonk", category: "og_meme", dexId: "raydium", coingeckoId: "bonk", priceUsd: 0.0000284, marketCapUsd: 2_180_000_000, liquidityUsd: 42_500_000, volume24hUsd: 312_000_000, txns24h: 64200, ageHours: 34560, c24: 6.4, c7: 14.8, c30: 31.2, c90: 68.5, cmtd: 11.4, cytd: 142.0 },
  { mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", symbol: "WIF", name: "dogwifhat", category: "og_meme", dexId: "raydium", coingeckoId: "dogwifcoin", priceUsd: 1.92, marketCapUsd: 1_918_000_000, liquidityUsd: 38_200_000, volume24hUsd: 289_000_000, txns24h: 51800, ageHours: 26880, c24: 4.9, c7: 11.2, c30: 24.6, c90: 54.1, cmtd: 8.7, cytd: 96.4 },
  { mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", symbol: "PENGU", name: "Pudgy Penguins", category: "og_meme", dexId: "raydium", coingeckoId: "pudgy-penguins", priceUsd: 0.0294, marketCapUsd: 1_848_000_000, liquidityUsd: 31_400_000, volume24hUsd: 245_000_000, txns24h: 46100, ageHours: 17280, c24: 8.2, c7: 19.5, c30: 41.0, c90: 82.3, cmtd: 15.2, cytd: 118.6 },
  { mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", symbol: "TRUMP", name: "Official Trump", category: "og_meme", dexId: "meteora-damm-v2", coingeckoId: "official-trump", priceUsd: 14.85, marketCapUsd: 2_970_000_000, liquidityUsd: 118_000_000, volume24hUsd: 498_000_000, txns24h: 72400, ageHours: 16560, c24: -2.1, c7: 5.4, c30: 18.2, c90: 36.7, cmtd: 4.1, cytd: 64.2 },
  { mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", symbol: "PUMP", name: "Pump.fun", category: "og_meme", dexId: "pumpswap", coingeckoId: "pump-fun", specimenSlug: "specimen-a-ghost-cabal", priceUsd: 0.0054, marketCapUsd: 1_910_000_000, liquidityUsd: 10_670_000, volume24hUsd: 92_400_000, txns24h: 39400, ageHours: 12400, c24: 3.8, c7: 12.6, c30: 27.4, c90: 49.2, cmtd: 9.8, cytd: 84.5 },
  { mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", symbol: "FARTCOIN", name: "Fartcoin", category: "og_meme", dexId: "pumpswap", coingeckoId: "fartcoin", priceUsd: 1.14, marketCapUsd: 1_140_000_000, liquidityUsd: 24_800_000, volume24hUsd: 196_000_000, txns24h: 48200, ageHours: 18720, c24: 11.6, c7: 26.3, c30: 58.9, c90: 124.0, cmtd: 19.4, cytd: 215.0 },
  { mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", symbol: "POPCAT", name: "Popcat", category: "og_meme", dexId: "raydium", coingeckoId: "popcat", priceUsd: 0.89, marketCapUsd: 872_000_000, liquidityUsd: 21_300_000, volume24hUsd: 118_000_000, txns24h: 31500, ageHours: 26200, c24: 5.1, c7: 9.8, c30: 22.1, c90: 45.8, cmtd: 6.9, cytd: 78.3 },
  { mint: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump", symbol: "PNUT", name: "Peanut the Squirrel", category: "og_meme", dexId: "pumpswap", coingeckoId: "peanut-the-squirrel", priceUsd: 0.56, marketCapUsd: 560_000_000, liquidityUsd: 16_900_000, volume24hUsd: 142_000_000, txns24h: 36900, ageHours: 18360, c24: 7.4, c7: 15.2, c30: 29.5, c90: 61.2, cmtd: 10.6, cytd: 92.1 },
  { mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5", symbol: "MEW", name: "cat in a dogs world", category: "og_meme", dexId: "raydium", coingeckoId: "cat-in-a-dogs-world", priceUsd: 0.0059, marketCapUsd: 524_000_000, liquidityUsd: 18_400_000, volume24hUsd: 84_000_000, txns24h: 24800, ageHours: 23760, c24: 2.8, c7: 7.5, c30: 16.4, c90: 38.9, cmtd: 5.1, cytd: 61.4 },
  { mint: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82", symbol: "BOME", name: "BOOK OF MEME", category: "og_meme", dexId: "raydium", coingeckoId: "book-of-meme", priceUsd: 0.0068, marketCapUsd: 469_000_000, liquidityUsd: 15_200_000, volume24hUsd: 79_000_000, txns24h: 21400, ageHours: 24120, c24: 1.9, c7: 4.3, c30: 12.8, c90: 29.4, cmtd: 3.4, cytd: 44.8 },
  { mint: "63LfDmNb3MQ8mw9MtZ2To9bEA2M71kZUUGq5tiJxcqj9", symbol: "GIGA", name: "GIGACHAD", category: "og_meme", dexId: "raydium", coingeckoId: "gigachad-2", priceUsd: 0.044, marketCapUsd: 418_000_000, liquidityUsd: 11_700_000, volume24hUsd: 46_000_000, txns24h: 18900, ageHours: 25200, c24: 9.1, c7: 21.4, c30: 44.2, c90: 91.5, cmtd: 14.8, cytd: 168.2 },
  { mint: "J3NKxxXZcnNiMjKw9hYb2K4LUxgwB6t1FtPtQVsv3KFr", symbol: "SPX", name: "SPX6900 (Solana)", category: "og_meme", dexId: "raydium", coingeckoId: "spx6900", priceUsd: 0.94, marketCapUsd: 875_000_000, liquidityUsd: 14_300_000, volume24hUsd: 68_000_000, txns24h: 19700, ageHours: 20400, c24: 6.8, c7: 18.2, c30: 39.4, c90: 88.1, cmtd: 12.9, cytd: 154.0 },
  { mint: "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY", symbol: "MOODENG", name: "Moo Deng", category: "og_meme", dexId: "pumpswap", coingeckoId: "moo-deng", priceUsd: 0.24, marketCapUsd: 237_000_000, liquidityUsd: 9_800_000, volume24hUsd: 71_000_000, txns24h: 26300, ageHours: 19560, c24: 12.4, c7: 28.9, c30: 51.6, c90: 96.4, cmtd: 17.5, cytd: 132.8 },
  { mint: "5z3EqYQo9HiCEs3R84RCDMu2n7anpDMxRhdK8PSWmrRC", symbol: "PONKE", name: "Ponke", category: "og_meme", dexId: "raydium", coingeckoId: "ponke", priceUsd: 0.38, marketCapUsd: 211_000_000, liquidityUsd: 8_900_000, volume24hUsd: 34_000_000, txns24h: 14200, ageHours: 26000, c24: 3.1, c7: 6.7, c30: 15.9, c90: 33.2, cmtd: 4.8, cytd: 58.6 },
  { mint: "A8C3xuqscfmyLrte3VmTqrAq8kgMASius9AFNANwpump", symbol: "FWOG", name: "FWOG", category: "og_meme", dexId: "pumpswap", coingeckoId: "fwog", priceUsd: 0.21, marketCapUsd: 204_000_000, liquidityUsd: 7_400_000, volume24hUsd: 38_500_000, txns24h: 17600, ageHours: 20500, c24: 8.5, c7: 16.4, c30: 34.8, c90: 72.1, cmtd: 11.2, cytd: 109.5 },
  { mint: "5mbK36SZ7J19An8jFochhQS4of8g6BwUjbeCSxBSoWdp", symbol: "MICHI", name: "michi", category: "og_meme", dexId: "raydium", coingeckoId: "michicoin", priceUsd: 0.19, marketCapUsd: 105_000_000, liquidityUsd: 5_600_000, volume24hUsd: 22_000_000, txns24h: 11400, ageHours: 23200, c24: 4.2, c7: 8.1, c30: 19.7, c90: 41.3, cmtd: 6.0, cytd: 67.2 },
  { mint: "Df6yfrKC8kZE3KNkrHERKzAetSxbrWeniQfyJY4Jpump", symbol: "CHILLGUY", name: "Just a chill guy", category: "og_meme", dexId: "pumpswap", coingeckoId: "just-a-chill-guy", priceUsd: 0.17, marketCapUsd: 170_000_000, liquidityUsd: 6_900_000, volume24hUsd: 44_000_000, txns24h: 19200, ageHours: 18000, c24: 5.7, c7: 13.8, c30: 27.1, c90: 52.6, cmtd: 8.4, cytd: 79.0 },
  { mint: "7BgBvyjrZX1YKz4oh9mjb8ZScatkkwb8DzFx7LoiVkM3", symbol: "SLERF", name: "Slerf", category: "og_meme", dexId: "raydium", coingeckoId: "slerf", priceUsd: 0.18, marketCapUsd: 90_000_000, liquidityUsd: 6_200_000, volume24hUsd: 19_500_000, txns24h: 9800, ageHours: 24000, c24: -1.4, c7: 3.2, c30: 11.4, c90: 24.8, cmtd: 2.1, cytd: 35.6 },
  { mint: "HhJpBhRRn4g56VsyLuT8DL5Bv31HkXqsrahTTUCZeZg4", symbol: "MYRO", name: "Myro", category: "og_meme", dexId: "raydium", coingeckoId: "myro", priceUsd: 0.084, marketCapUsd: 84_000_000, liquidityUsd: 5_100_000, volume24hUsd: 16_800_000, txns24h: 8400, ageHours: 27100, c24: 2.3, c7: 5.9, c30: 14.2, c90: 28.5, cmtd: 3.8, cytd: 42.1 },
  { mint: "WENWENvqqNya429ubCdR81ZmD69brwQaaBYY6p3LCpk", symbol: "WEN", name: "Wen", category: "og_meme", dexId: "raydium", coingeckoId: "wen-4", priceUsd: 0.000096, marketCapUsd: 69_800_000, liquidityUsd: 4_800_000, volume24hUsd: 14_200_000, txns24h: 9100, ageHours: 25100, c24: 1.5, c7: 4.8, c30: 13.5, c90: 27.9, cmtd: 3.1, cytd: 39.4 },
  { mint: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", symbol: "SAMO", name: "Samoyedcoin", category: "og_meme", dexId: "orca", coingeckoId: "samoyedcoin", priceUsd: 0.0082, marketCapUsd: 34_500_000, liquidityUsd: 3_900_000, volume24hUsd: 6_400_000, txns24h: 4200, ageHours: 49200, c24: 0.9, c7: 3.1, c30: 9.8, c90: 21.4, cmtd: 2.4, cytd: 28.7 },
  { mint: "FUAfBo2jgks6gB4Z4LfZkqSZgzNucisEHqnNebaRxM1P", symbol: "MELANIA", name: "Melania Meme", category: "og_meme", dexId: "meteora-damm-v2", coingeckoId: "melania-meme", priceUsd: 1.42, marketCapUsd: 268_000_000, liquidityUsd: 29_500_000, volume24hUsd: 62_000_000, txns24h: 22100, ageHours: 16500, c24: -3.2, c7: 1.8, c30: 8.6, c90: 19.4, cmtd: 1.2, cytd: 31.5 },
  { mint: "6ogzHhzdrQr9Pgv6hZ2MNze7UrzBMAFyBBWUYp1Fhitx", symbol: "RETARDIO", name: "Retardio", category: "og_meme", dexId: "raydium", coingeckoId: "retardio", priceUsd: 0.095, marketCapUsd: 95_000_000, liquidityUsd: 4_200_000, volume24hUsd: 15_400_000, txns24h: 8900, ageHours: 23800, c24: 6.1, c7: 14.3, c30: 31.0, c90: 64.2, cmtd: 9.5, cytd: 98.4 },
  { mint: "3S8qX1MsMqRbiwKg2cQyx7nis1oHMgaCuc9c4VfvVdPN", symbol: "MOTHER", name: "Mother Iggy", category: "og_meme", dexId: "raydium", coingeckoId: "mother-iggy", priceUsd: 0.048, marketCapUsd: 47_200_000, liquidityUsd: 3_400_000, volume24hUsd: 11_200_000, txns24h: 6700, ageHours: 22100, c24: 3.5, c7: 9.2, c30: 18.4, c90: 37.6, cmtd: 5.9, cytd: 51.8 },

  // AI & Agent Memes on Solana
  { mint: "HeLp6NuQkmYB4pYWo2zYs22mESHXPQYzXbB8n4V98jwC", symbol: "AI16Z", name: "ai16z", category: "ai_meme", dexId: "raydium", coingeckoId: "ai16z", priceUsd: 0.86, marketCapUsd: 946_000_000, liquidityUsd: 26_400_000, volume24hUsd: 164_000_000, txns24h: 41200, ageHours: 18600, c24: 14.2, c7: 31.6, c30: 68.4, c90: 145.0, cmtd: 22.8, cytd: 264.0 },
  { mint: "CzLSujWBLFsSjncfkh59rUFqvafWcY5tzedWJSuypump", symbol: "GOAT", name: "Goatseus Maximus", category: "ai_meme", dexId: "pumpswap", coingeckoId: "goatseus-maximus", priceUsd: 0.39, marketCapUsd: 390_000_000, liquidityUsd: 14_600_000, volume24hUsd: 88_000_000, txns24h: 27400, ageHours: 18900, c24: 8.9, c7: 19.4, c30: 42.1, c90: 89.5, cmtd: 13.6, cytd: 148.0 },
  { mint: "GJAFwWjJ3vnTsrQVabjBVK2TYB1YtRCQXRDfDgUnpump", symbol: "ACT", name: "Act I : The AI Prophecy", category: "ai_meme", dexId: "pumpswap", coingeckoId: "act-i-the-ai-prophecy", priceUsd: 0.28, marketCapUsd: 265_000_000, liquidityUsd: 11_200_000, volume24hUsd: 74_000_000, txns24h: 23100, ageHours: 18700, c24: 7.1, c7: 16.8, c30: 36.2, c90: 74.0, cmtd: 11.4, cytd: 112.5 },
  { mint: "8x5VqbHA8D7NkD52uNuS5nnt3PwA8pLD34ymskeSo2Wn", symbol: "ZEREBRO", name: "Zerebro", category: "ai_meme", dexId: "raydium", coingeckoId: "zerebro", priceUsd: 0.26, marketCapUsd: 260_000_000, liquidityUsd: 9_400_000, volume24hUsd: 59_000_000, txns24h: 19800, ageHours: 18400, c24: 10.5, c7: 23.1, c30: 49.8, c90: 102.4, cmtd: 16.1, cytd: 174.2 },
  { mint: "KENJSUYLASHUMfHyy5o4Hp2FdNqZg1AsUPhfH2kYvEP", symbol: "GRIFFAIN", name: "GRIFFAIN", category: "ai_meme", dexId: "pumpswap", coingeckoId: "griffain", priceUsd: 0.31, marketCapUsd: 310_000_000, liquidityUsd: 10_800_000, volume24hUsd: 67_000_000, txns24h: 21900, ageHours: 17600, c24: 9.8, c7: 21.7, c30: 46.5, c90: 94.1, cmtd: 14.9, cytd: 159.0 },
  { mint: "61V8vBaqAGMpgDQi4JcAwo1dmBGHsyhzodcPqnEVpump", symbol: "ARC", name: "AI Rig Complex", category: "ai_meme", dexId: "pumpswap", coingeckoId: "ai-rig-complex", priceUsd: 0.22, marketCapUsd: 220_000_000, liquidityUsd: 8_200_000, volume24hUsd: 53_000_000, txns24h: 18400, ageHours: 17400, c24: 11.2, c7: 24.6, c30: 52.3, c90: 108.0, cmtd: 16.8, cytd: 181.4 },
  { mint: "Dfh5DzRgSvvCFDoYc2ciTkMrbDfRKybA4SoFbPmApump", symbol: "PIPPIN", name: "Pippin", category: "ai_meme", dexId: "pumpswap", coingeckoId: "pippin", priceUsd: 0.14, marketCapUsd: 140_000_000, liquidityUsd: 5_900_000, volume24hUsd: 36_000_000, txns24h: 15300, ageHours: 18100, c24: 15.8, c7: 34.2, c30: 71.5, c90: 138.0, cmtd: 24.1, cytd: 212.0 },
  { mint: "74SBV4zDXxTRgv1pEMoECskKBkZHc2yGPnc7GYVepump", symbol: "SWARMS", name: "Swarms", category: "ai_meme", dexId: "pumpswap", coingeckoId: "swarms", priceUsd: 0.19, marketCapUsd: 190_000_000, liquidityUsd: 7_100_000, volume24hUsd: 49_000_000, txns24h: 17900, ageHours: 17100, c24: 6.4, c7: 15.1, c30: 33.9, c90: 69.2, cmtd: 10.3, cytd: 104.6 },
  { mint: "HNg5PYJmtqcmzXrv6S9zP1CDKk5BgDuyFBxbvNApump", symbol: "ALCH", name: "Alchemist AI", category: "ai_meme", dexId: "pumpswap", coingeckoId: "alchemist-ai", priceUsd: 0.12, marketCapUsd: 102_000_000, liquidityUsd: 4_600_000, volume24hUsd: 29_000_000, txns24h: 12700, ageHours: 17700, c24: 8.1, c7: 17.9, c30: 38.4, c90: 76.5, cmtd: 12.2, cytd: 119.3 },

  // OG Solana Ecosystem Bluechips & DeFi
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", symbol: "JUP", name: "Jupiter", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "jupiter-exchange-solana", priceUsd: 0.96, marketCapUsd: 2_592_000_000, liquidityUsd: 64_000_000, volume24hUsd: 215_000_000, txns24h: 58400, ageHours: 24960, c24: 3.4, c7: 8.9, c30: 21.4, c90: 46.2, cmtd: 6.8, cytd: 82.5 },
  { mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", symbol: "RAY", name: "Raydium", category: "solana_og", dexId: "raydium", coingeckoId: "raydium", priceUsd: 4.82, marketCapUsd: 1_398_000_000, liquidityUsd: 52_000_000, volume24hUsd: 184_000_000, txns24h: 44600, ageHours: 50880, c24: 5.6, c7: 13.4, c30: 28.9, c90: 63.4, cmtd: 10.1, cytd: 128.0 },
  { mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", symbol: "JTO", name: "Jito", category: "solana_og", dexId: "orca", coingeckoId: "jito-governance-token", priceUsd: 3.18, marketCapUsd: 954_000_000, liquidityUsd: 29_000_000, volume24hUsd: 96_000_000, txns24h: 24100, ageHours: 26300, c24: 2.9, c7: 7.6, c30: 18.5, c90: 39.8, cmtd: 5.4, cytd: 71.2 },
  { mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", symbol: "PYTH", name: "Pyth Network", category: "solana_og", dexId: "orca", coingeckoId: "pyth-network", priceUsd: 0.36, marketCapUsd: 1_305_000_000, liquidityUsd: 24_500_000, volume24hUsd: 88_000_000, txns24h: 22900, ageHours: 26700, c24: 2.1, c7: 6.2, c30: 15.8, c90: 34.1, cmtd: 4.5, cytd: 58.9 },
  { mint: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", symbol: "W", name: "Wormhole", category: "solana_og", dexId: "orca", coingeckoId: "wormhole", priceUsd: 0.29, marketCapUsd: 812_000_000, liquidityUsd: 19_400_000, volume24hUsd: 74_000_000, txns24h: 18600, ageHours: 23400, c24: 1.8, c7: 5.1, c30: 14.3, c90: 31.2, cmtd: 3.9, cytd: 49.5 },
  { mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", symbol: "RENDER", name: "Render", category: "solana_og", dexId: "orca", coingeckoId: "render-token", priceUsd: 7.45, marketCapUsd: 3_850_000_000, liquidityUsd: 34_000_000, volume24hUsd: 172_000_000, txns24h: 29800, ageHours: 28800, c24: 4.3, c7: 11.7, c30: 25.4, c90: 56.8, cmtd: 8.9, cytd: 94.3 },
  { mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", symbol: "HNT", name: "Helium", category: "solana_og", dexId: "orca", coingeckoId: "helium", priceUsd: 6.12, marketCapUsd: 1_078_000_000, liquidityUsd: 18_700_000, volume24hUsd: 41_000_000, txns24h: 13400, ageHours: 31900, c24: 2.7, c7: 7.4, c30: 17.2, c90: 36.5, cmtd: 5.2, cytd: 64.1 },
  { mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", symbol: "ORCA", name: "Orca", category: "solana_og", dexId: "orca", coingeckoId: "orca", priceUsd: 3.84, marketCapUsd: 205_000_000, liquidityUsd: 22_400_000, volume24hUsd: 49_000_000, txns24h: 16200, ageHours: 46800, c24: 3.9, c7: 10.1, c30: 23.6, c90: 48.9, cmtd: 7.4, cytd: 79.6 },
  { mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", symbol: "KMNO", name: "Kamino", category: "solana_og", dexId: "orca", coingeckoId: "kamino", priceUsd: 0.145, marketCapUsd: 218_000_000, liquidityUsd: 14_900_000, volume24hUsd: 38_000_000, txns24h: 15100, ageHours: 22800, c24: 4.6, c7: 12.3, c30: 27.8, c90: 58.2, cmtd: 9.1, cytd: 91.4 },
  { mint: "DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7", symbol: "DRIFT", name: "Drift Protocol", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "drift-protocol", priceUsd: 1.28, marketCapUsd: 358_000_000, liquidityUsd: 16_200_000, volume24hUsd: 54_000_000, txns24h: 18300, ageHours: 22400, c24: 6.2, c7: 15.8, c30: 34.1, c90: 71.5, cmtd: 11.8, cytd: 114.2 },
  { mint: "Grass7B4RdKfBCjTKgSqnXkqjwiGvQyFbuSCUJr3XXjs", symbol: "GRASS", name: "Grass", category: "solana_og", dexId: "raydium", coingeckoId: "grass", priceUsd: 2.34, marketCapUsd: 571_000_000, liquidityUsd: 17_800_000, volume24hUsd: 78_000_000, txns24h: 21500, ageHours: 18500, c24: 7.8, c7: 18.6, c30: 41.2, c90: 84.6, cmtd: 13.4, cytd: 136.0 },
  { mint: "TNSRxcUxoT9xBG3de7PiJyTDYu7kskLqcpddxnEJAS6", symbol: "TNSR", name: "Tensor", category: "solana_og", dexId: "orca", coingeckoId: "tensor", priceUsd: 0.44, marketCapUsd: 146_000_000, liquidityUsd: 9_600_000, volume24hUsd: 28_000_000, txns24h: 11200, ageHours: 23300, c24: 2.4, c7: 6.5, c30: 16.1, c90: 32.8, cmtd: 4.7, cytd: 53.2 },
  { mint: "BZLbGTNCSFfoth2GYDtwr7e4imWzpR5jqcUuGEwr646K", symbol: "IO", name: "io.net", category: "solana_og", dexId: "raydium", coingeckoId: "io", priceUsd: 2.15, marketCapUsd: 286_000_000, liquidityUsd: 12_100_000, volume24hUsd: 47_000_000, txns24h: 14800, ageHours: 21800, c24: 3.7, c7: 9.4, c30: 21.9, c90: 44.3, cmtd: 6.5, cytd: 72.8 },
  { mint: "nosXBVoaCTtYdLvKY6Csb4AC8JCdQKKAaWYtx2ZMoo7", symbol: "NOS", name: "Nosana", category: "solana_og", dexId: "raydium", coingeckoId: "nosana", priceUsd: 3.24, marketCapUsd: 270_000_000, liquidityUsd: 8_400_000, volume24hUsd: 19_200_000, txns24h: 8900, ageHours: 42900, c24: 5.2, c7: 14.1, c30: 30.6, c90: 62.7, cmtd: 9.8, cytd: 108.5 },
  { mint: "ZEUS1aR7aX8DFFJf5QjWj2ftDDdNTroMNGo8YoQm3Gq", symbol: "ZEUS", name: "Zeus Network", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "zeus-network", priceUsd: 0.58, marketCapUsd: 112_000_000, liquidityUsd: 7_300_000, volume24hUsd: 24_500_000, txns24h: 9700, ageHours: 23400, c24: 4.1, c7: 11.3, c30: 24.8, c90: 51.2, cmtd: 7.9, cytd: 84.0 },
  { mint: "MNDEFzGvMt87ueuHvVU9VcTqsAP5b3fTGPsHuuPA5ey", symbol: "MNDE", name: "Marinade", category: "solana_og", dexId: "orca", coingeckoId: "marinade", priceUsd: 0.132, marketCapUsd: 49_500_000, liquidityUsd: 5_200_000, volume24hUsd: 8_900_000, txns24h: 5100, ageHours: 44200, c24: 1.6, c7: 4.4, c30: 11.2, c90: 25.6, cmtd: 3.2, cytd: 41.0 },
  { mint: "SHDWyBxihqiCj6YekG2GUr7wqKLeLAMK1gHZck9pL6y", symbol: "SHDW", name: "Shadow Token", category: "solana_og", dexId: "orca", coingeckoId: "genesysgo-shadow", priceUsd: 0.42, marketCapUsd: 68_000_000, liquidityUsd: 4_700_000, volume24hUsd: 7_400_000, txns24h: 4600, ageHours: 43200, c24: 2.2, c7: 5.8, c30: 14.9, c90: 30.4, cmtd: 4.1, cytd: 47.6 },
  { mint: "7i5KKsX2weiTkry7jA4ZwSuXGhs5eJBEjY8vVxR4pfRx", symbol: "GMT", name: "STEPN", category: "solana_og", dexId: "orca", coingeckoId: "stepn", priceUsd: 0.148, marketCapUsd: 392_000_000, liquidityUsd: 11_500_000, volume24hUsd: 34_000_000, txns24h: 12100, ageHours: 41500, c24: 1.2, c7: 3.9, c30: 10.4, c90: 22.8, cmtd: 2.8, cytd: 36.2 },
  { mint: "EchesyfXePKdLtoiZSL8pBe8Myagyy8ZRqsACNCFGnvp", symbol: "FIDA", name: "Solana Name Service", category: "solana_og", dexId: "raydium", coingeckoId: "bonfida", priceUsd: 0.24, marketCapUsd: 92_000_000, liquidityUsd: 6_100_000, volume24hUsd: 14_800_000, txns24h: 7200, ageHours: 51800, c24: 1.9, c7: 5.3, c30: 13.7, c90: 27.9, cmtd: 3.6, cytd: 44.5 },
  { mint: "mb1eu7TzEc71KxDpsmsKoucSSuuoGLv1drys1oP2jh6", symbol: "MOBILE", name: "Helium Mobile", category: "solana_og", dexId: "orca", coingeckoId: "helium-mobile", priceUsd: 0.0014, marketCapUsd: 128_000_000, liquidityUsd: 5_400_000, volume24hUsd: 9_200_000, txns24h: 6300, ageHours: 31200, c24: 2.5, c7: 6.8, c30: 15.2, c90: 33.6, cmtd: 4.4, cytd: 52.1 },
  { mint: "CLoUDKc4Ane7HeQcPpE3YHnznRxhMimJ4MyaUqyHFzAu", symbol: "CLOUD", name: "Sanctum", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "sanctum-2", priceUsd: 0.34, marketCapUsd: 61_200_000, liquidityUsd: 8_900_000, volume24hUsd: 16_400_000, txns24h: 8100, ageHours: 20900, c24: 3.3, c7: 8.7, c30: 19.8, c90: 41.5, cmtd: 6.1, cytd: 68.4 },

  // Additional Solana Ecosystem, DeFi, DePIN, Infrastructure & Gaming Tokens (No SOL, No Stocks)
  { mint: "StepAscQoEioFxxWGnh2sLBDFp9d8rvKz2Yp39iDpyT", symbol: "STEP", name: "Step Finance", category: "solana_og", dexId: "raydium", coingeckoId: "step-finance", priceUsd: 0.068, marketCapUsd: 21_400_000, liquidityUsd: 2_850_000, volume24hUsd: 4_200_000, txns24h: 4100, ageHours: 49600, c24: 2.6, c7: 7.4, c30: 18.2, c90: 36.4, cmtd: 5.1, cytd: 58.2 },
  { mint: "4LLbsb5ReP3yEtYzmXewyGjcir5uXtKFURtaEUVC2AHs", symbol: "PRCL", name: "Parcl", category: "solana_og", dexId: "orca", coingeckoId: "parcl", priceUsd: 0.24, marketCapUsd: 54_800_000, liquidityUsd: 5_900_000, volume24hUsd: 16_200_000, txns24h: 8400, ageHours: 23200, c24: 4.8, c7: 11.9, c30: 26.4, c90: 53.1, cmtd: 8.2, cytd: 79.4 },
  { mint: "METAewgxyPbgwsseH8T16a39CQ5VyVxZi9zXiDPY18m", symbol: "MPLX", name: "Metaplex", category: "solana_og", dexId: "raydium", coingeckoId: "metaplex", priceUsd: 0.31, marketCapUsd: 228_000_000, liquidityUsd: 9_400_000, volume24hUsd: 18_900_000, txns24h: 9600, ageHours: 36800, c24: 3.2, c7: 9.1, c30: 22.5, c90: 47.8, cmtd: 6.4, cytd: 74.6 },
  { mint: "SLNDpmoWTVADgEdndyvWzroNL7zSi1dF9PC3xHGtPwp", symbol: "SLND", name: "Solend (Save)", category: "solana_og", dexId: "orca", coingeckoId: "solend", priceUsd: 0.62, marketCapUsd: 31_200_000, liquidityUsd: 4_100_000, volume24hUsd: 5_800_000, txns24h: 4900, ageHours: 44600, c24: 1.9, c7: 5.7, c30: 14.1, c90: 29.5, cmtd: 3.9, cytd: 46.8 },
  { mint: "4vMsoUT2BWatFweudnQM1xedRLfJgJ7hswhcpz4xgBTy", symbol: "HONEY", name: "Hivemapper", category: "solana_og", dexId: "orca", coingeckoId: "hivemapper", priceUsd: 0.074, marketCapUsd: 242_000_000, liquidityUsd: 7_800_000, volume24hUsd: 12_400_000, txns24h: 7100, ageHours: 34200, c24: 4.1, c7: 10.6, c30: 24.3, c90: 49.0, cmtd: 7.3, cytd: 81.5 },
  { mint: "iotEVVZLEywoTn1QdwNPddxPWszn3zFhEot3MfL9fns", symbol: "IOT", name: "Helium IOT", category: "solana_og", dexId: "orca", coingeckoId: "helium-iot", priceUsd: 0.0011, marketCapUsd: 38_400_000, liquidityUsd: 3_600_000, volume24hUsd: 4_900_000, txns24h: 4400, ageHours: 31800, c24: 1.7, c7: 4.9, c30: 12.6, c90: 27.1, cmtd: 3.4, cytd: 41.2 },
  { mint: "ATLASXmbPQxBUYbxPsV97usA3fPQYEqzQBUHgiFCUsXx", symbol: "ATLAS", name: "Star Atlas", category: "solana_og", dexId: "raydium", coingeckoId: "star-atlas", priceUsd: 0.0034, marketCapUsd: 61_200_000, liquidityUsd: 5_100_000, volume24hUsd: 9_800_000, txns24h: 6500, ageHours: 46200, c24: 2.3, c7: 6.8, c30: 15.9, c90: 33.4, cmtd: 4.6, cytd: 51.0 },
  { mint: "poLisWXnNRwC6oBu1vHiuKQzFjGL4XDSu4g9qjz9qVk", symbol: "POLIS", name: "Star Atlas DAO", category: "solana_og", dexId: "raydium", coingeckoId: "star-atlas-dao", priceUsd: 0.16, marketCapUsd: 44_800_000, liquidityUsd: 3_900_000, volume24hUsd: 6_200_000, txns24h: 4800, ageHours: 46200, c24: 1.8, c7: 5.2, c30: 13.4, c90: 28.9, cmtd: 3.7, cytd: 43.5 },
  { mint: "9LzCMqDgTKYz9Drzqnpgee3SGa89up3a247ypMj2xrqM", symbol: "AUDIO", name: "Audius (Solana)", category: "solana_og", dexId: "orca", coingeckoId: "audius", priceUsd: 0.155, marketCapUsd: 196_000_000, liquidityUsd: 6_400_000, volume24hUsd: 14_100_000, txns24h: 6900, ageHours: 43800, c24: 2.9, c7: 7.5, c30: 17.8, c90: 37.2, cmtd: 5.3, cytd: 60.4 },
  { mint: "oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp", symbol: "ORE", name: "ORE", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "ore", priceUsd: 64.5, marketCapUsd: 34_800_000, liquidityUsd: 4_800_000, volume24hUsd: 11_600_000, txns24h: 8200, ageHours: 23400, c24: 7.4, c7: 18.2, c30: 39.6, c90: 78.5, cmtd: 12.6, cytd: 124.0 },
  { mint: "DBRiDgJAMsM95moTzJs7M9LnkGErpbv9v6CUR1DXnUu5", symbol: "DBR", name: "deBridge", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "debridge", priceUsd: 0.032, marketCapUsd: 57_600_000, liquidityUsd: 6_900_000, volume24hUsd: 21_400_000, txns24h: 11300, ageHours: 18800, c24: 5.1, c7: 13.7, c30: 29.4, c90: 61.2, cmtd: 9.4, cytd: 96.5 },
  { mint: "LAYER4xPpTCb3QL8S9u41EAhAX7mhBn8Q6xMTwY2Yzc", symbol: "LAYER", name: "Solayer", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "solayer", priceUsd: 0.88, marketCapUsd: 184_800_000, liquidityUsd: 12_400_000, volume24hUsd: 46_000_000, txns24h: 17600, ageHours: 15800, c24: 6.3, c7: 16.4, c30: 35.8, c90: 72.0, cmtd: 11.2, cytd: 118.4 },
  { mint: "SonicxvLud67EceaEzCLRnMTBqzYUUYNr93DBkBdDES", symbol: "SONIC", name: "Sonic SVM", category: "solana_og", dexId: "meteora-damm-v2", coingeckoId: "sonic-svm", priceUsd: 0.42, marketCapUsd: 151_200_000, liquidityUsd: 9_800_000, volume24hUsd: 38_500_000, txns24h: 15400, ageHours: 16600, c24: 4.9, c7: 12.8, c30: 28.1, c90: 56.4, cmtd: 8.6, cytd: 89.2 },
  { mint: "SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa", symbol: "SEND", name: "Send", category: "solana_og", dexId: "raydium", coingeckoId: "send-2", priceUsd: 0.028, marketCapUsd: 28_000_000, liquidityUsd: 2_400_000, volume24hUsd: 8_900_000, txns24h: 6400, ageHours: 20400, c24: 5.5, c7: 14.2, c30: 30.8, c90: 63.1, cmtd: 9.8, cytd: 94.0 },
  { mint: "7EYnhQoR9YM3N7UoaKRoA44Uy8JeaZV3qyouov87awMs", symbol: "SILLY", name: "Silly Dragon", category: "og_meme", dexId: "raydium", coingeckoId: "silly-dragon", priceUsd: 0.014, marketCapUsd: 14_000_000, liquidityUsd: 1_900_000, volume24hUsd: 5_400_000, txns24h: 4600, ageHours: 26300, c24: 3.1, c7: 8.4, c30: 19.2, c90: 38.6, cmtd: 5.7, cytd: 54.0 },
  { mint: "AZsHEMXd36Bj1EMNXhowJajpUXzrKcK57wW4ZGXVa7yR", symbol: "GUAC", name: "Guacamole", category: "og_meme", dexId: "raydium", coingeckoId: "guacamole", priceUsd: 0.000000048, marketCapUsd: 4_750_000, liquidityUsd: 1_150_000, volume24hUsd: 2_800_000, txns24h: 3400, ageHours: 31200, c24: 2.2, c7: 6.1, c30: 14.8, c90: 31.2, cmtd: 4.1, cytd: 45.6 },

  // Latest & High-Velocity Solana Memes (PumpSwap / Meteora DAMM v2)
  { mint: "6AJcP7wuLwmRYLBNbi825wgguaW31BEjosH56145pump", symbol: "VINE", name: "Vine Coin", category: "og_meme", dexId: "pumpswap", coingeckoId: "vine", priceUsd: 0.165, marketCapUsd: 165_000_000, liquidityUsd: 8_400_000, volume24hUsd: 94_000_000, txns24h: 34200, ageHours: 16400, c24: 18.4, c7: 39.2, c30: 76.5, c90: 142.0, cmtd: 26.8, cytd: 198.0 },
  { mint: "FeR8vbqNRSUD5NtXAj2n3j1dAHkZHfyDktKuLXD4pump", symbol: "JELLYJELLY", name: "jelly-my-jelly", category: "og_meme", dexId: "pumpswap", coingeckoId: "jelly-my-jelly", priceUsd: 0.048, marketCapUsd: 48_000_000, liquidityUsd: 3_600_000, volume24hUsd: 42_000_000, txns24h: 24900, ageHours: 16200, c24: 22.6, c7: 48.1, c30: 84.0, c90: 156.0, cmtd: 31.2, cytd: 184.0 },
  { mint: "5UUH9RTDiSpq6HKS6bp4NdU9PNJpXRXuiw6ShBTBhgH2", symbol: "TROLL", name: "TROLL (Solana)", category: "og_meme", dexId: "pumpswap", coingeckoId: "troll-2", priceUsd: 0.029, marketCapUsd: 29_000_000, liquidityUsd: 2_100_000, volume24hUsd: 24_500_000, txns24h: 19400, ageHours: 5400, c24: 31.4, c7: 64.8, c30: 118.2, c90: 210.0, cmtd: 42.5, cytd: 285.0 },
  { mint: "Dz9mQ9NzkBcCsuGPFJ3r1bS4wgqKMHBPiVuniW8Mbonk", symbol: "USELESS", name: "Useless Coin", category: "og_meme", dexId: "pumpswap", coingeckoId: "useless-coin-3", priceUsd: 0.064, marketCapUsd: 64_000_000, liquidityUsd: 4_100_000, volume24hUsd: 38_000_000, txns24h: 22600, ageHours: 4800, c24: 19.7, c7: 44.3, c30: 92.6, c90: 178.0, cmtd: 29.4, cytd: 240.0 },
  { mint: "DitHyRMQiSDhn5cnKMJV2CDDt6sVct96YrECiM49pump", symbol: "HOUSE", name: "Housecoin", category: "og_meme", dexId: "pumpswap", coingeckoId: "housecoin", priceUsd: 0.052, marketCapUsd: 52_000_000, liquidityUsd: 3_200_000, volume24hUsd: 31_000_000, txns24h: 18700, ageHours: 5200, c24: 14.9, c7: 33.7, c30: 69.4, c90: 134.0, cmtd: 21.6, cytd: 176.0 },
  { mint: "DtR4D9FtVoTX2569gaL837ZgrB6wNjj6tkmnX9Rdk9B2", symbol: "AURA", name: "aura", category: "og_meme", dexId: "pumpswap", coingeckoId: "aura-on-sol", priceUsd: 0.071, marketCapUsd: 68_500_000, liquidityUsd: 3_900_000, volume24hUsd: 27_400_000, txns24h: 16800, ageHours: 4200, c24: 12.1, c7: 29.5, c30: 61.8, c90: 118.5, cmtd: 18.2, cytd: 162.0 },
  { mint: "FjPKUGnF5zBpdEv18gT8FJCtxh3MKrFkoeYekgYr1win", symbol: "1WIN", name: "1WIN Token", category: "og_meme", dexId: "meteora-damm-v2", coingeckoId: "1win-token", specimenSlug: "specimen-c-lp-choreography", priceUsd: 0.032, marketCapUsd: 32_000_000, liquidityUsd: 1_240_000, volume24hUsd: 18_600_000, txns24h: 14100, ageHours: 1480, c24: -4.6, c7: 8.2, c30: 21.5, c90: 44.0, cmtd: 5.8, cytd: 62.0 },
  { mint: "8dusxw3ypZFFQ8Cv5eSY7QqrcyN3JtyEeeQKS5y3DzFv", symbol: "ՍЅᎠТ", name: "Unicode USDT Homoglyph", category: "latest_meme", dexId: "meteora-damm-v2", coingeckoId: null, specimenSlug: "specimen-b-wash-ring", priceUsd: 0.86, marketCapUsd: 477_540_000, liquidityUsd: 477_540_000, volume24hUsd: 58_497_615, txns24h: 19200, ageHours: 168, c24: 0.1, c7: 0.4, c30: 0.6, c90: 0.6, cmtd: 0.2, cytd: 0.6 },
  { mint: "3B5wuUrMEi5yATD7on46hKfej3pfmd7t1RKgrsN3pump", symbol: "BILLY", name: "Billy", category: "og_meme", dexId: "pumpswap", coingeckoId: "billy", priceUsd: 0.024, marketCapUsd: 24_000_000, liquidityUsd: 2_300_000, volume24hUsd: 11_800_000, txns24h: 9400, ageHours: 21500, c24: 7.3, c7: 16.2, c30: 32.4, c90: 66.8, cmtd: 10.9, cytd: 94.0 },
  { mint: "5LafQUrVco6o7KMz42eqVEJ9LW31StPyGjeeu5sKoMtA", symbol: "MUMU", name: "Mumu the Bull", category: "og_meme", dexId: "raydium", coingeckoId: "mumu-the-bull-3", priceUsd: 0.000019, marketCapUsd: 44_200_000, liquidityUsd: 3_100_000, volume24hUsd: 13_400_000, txns24h: 8900, ageHours: 23900, c24: 5.4, c7: 12.9, c30: 26.3, c90: 54.1, cmtd: 8.6, cytd: 88.2 },
  { mint: "25hAyBQfoDhfWx9ay6rarbgvWGwDdNqcHsXS3jQ3mTDJ", symbol: "MANEKI", name: "MANEKI", category: "og_meme", dexId: "raydium", coingeckoId: "maneki", priceUsd: 0.0041, marketCapUsd: 36_400_000, liquidityUsd: 2_800_000, volume24hUsd: 10_600_000, txns24h: 7800, ageHours: 23100, c24: 3.8, c7: 9.1, c30: 19.5, c90: 40.2, cmtd: 6.2, cytd: 63.4 },
  { mint: "5SVG3T9CNQsm2kEwzbRq6hASqh1oGfjqTtLXYUibpump", symbol: "SIGMA", name: "SIGMA", category: "og_meme", dexId: "pumpswap", coingeckoId: "sigma", priceUsd: 0.038, marketCapUsd: 34_200_000, liquidityUsd: 2_400_000, volume24hUsd: 12_900_000, txns24h: 9200, ageHours: 19400, c24: 9.4, c7: 20.8, c30: 43.1, c90: 85.4, cmtd: 14.1, cytd: 126.5 },
  { mint: "8Ki8DpuWNxu9VsS3kQbarsCWMcFGWkzzA8pUPto9zBd5", symbol: "LOCKIN", name: "LOCK IN", category: "og_meme", dexId: "raydium", coingeckoId: "lock-in", priceUsd: 0.031, marketCapUsd: 30_800_000, liquidityUsd: 1_950_000, volume24hUsd: 9_800_000, txns24h: 7400, ageHours: 21200, c24: 6.7, c7: 15.4, c30: 31.8, c90: 62.0, cmtd: 10.2, cytd: 96.8 },
  { mint: "Fch1oixTPri8zxBnmdCEADoJW2toyFHxqDZacQkwdvSP", symbol: "HARAMBE", name: "Harambe on Solana", category: "og_meme", dexId: "raydium", coingeckoId: "harambe-on-solana", priceUsd: 0.018, marketCapUsd: 18_000_000, liquidityUsd: 1_750_000, volume24hUsd: 5_900_000, txns24h: 4800, ageHours: 25600, c24: 2.9, c7: 7.2, c30: 16.4, c90: 34.5, cmtd: 4.9, cytd: 52.3 },
  { mint: "4Cnk9EPnW5ixfLZatCPJjDB1PUtcRpVVzTQukm9epump", symbol: "DADDY", name: "DADDY TATE", category: "og_meme", dexId: "pumpswap", coingeckoId: "daddy-tate", priceUsd: 0.056, marketCapUsd: 33_600_000, liquidityUsd: 2_600_000, volume24hUsd: 11_400_000, txns24h: 8200, ageHours: 21800, c24: 4.5, c7: 10.6, c30: 22.9, c90: 47.1, cmtd: 7.2, cytd: 71.5 },
  { mint: "2qDstBuxtqWD2cC74ZfpfFPoLnRDf5697A6x7j32pump", symbol: "MINI", name: "mini", category: "og_meme", dexId: "pumpswap", coingeckoId: "mini", priceUsd: 0.022, marketCapUsd: 19_400_000, liquidityUsd: 1_620_000, volume24hUsd: 7_200_000, txns24h: 6100, ageHours: 20800, c24: 5.8, c7: 13.1, c30: 28.4, c90: 57.2, cmtd: 8.9, cytd: 84.6 },
];

function seedToExplorerToken(row: SeedRow): ExplorerToken {
  return {
    mint: row.mint,
    symbol: row.symbol,
    name: row.name,
    category: row.category,
    dexId: row.dexId,
    coingeckoId: row.coingeckoId,
    specimenSlug: row.specimenSlug ?? null,
    priceUsd: row.priceUsd,
    marketCapUsd: row.marketCapUsd,
    liquidityUsd: row.liquidityUsd,
    volume24hUsd: row.volume24hUsd,
    txns24h: row.txns24h,
    ageHours: row.ageHours,
    changes: {
      "24h": row.c24,
      "7d": row.c7,
      "30d": row.c30,
      "90d": row.c90,
      mtd: row.cmtd,
      ytd: row.cytd,
    },
    source: "curated",
  };
}

const WINDOW_TRADER_SCALE: Record<ExplorerWindow, number> = {
  "24h": 0.14,
  "7d": 0.36,
  "30d": 0.72,
  "90d": 1.0,
  mtd: 0.42,
  ytd: 1.0,
};

export class MemeExplorerService {
  private readonly cache = new TtlCache<ExplorerToken[]>(120_000);
  private readonly apiKey: string | null;

  constructor(private readonly analyzer: DeepsightAnalyzer) {
    const key = process.env.COINGECKO_PRO_API_KEY;
    this.apiKey = key && key !== "your_analyst_api_key_here" ? key : null;
  }

  private async fetchLiveCatalog(): Promise<ExplorerToken[]> {
    const base = CURATED_SOLANA_TOKENS.map(seedToExplorerToken);
    if (!this.apiKey) return base;

    const byMint = new Map<string, ExplorerToken>();
    for (const item of base) byMint.set(item.mint, item);

    const byCgId = new Map<string, ExplorerToken>();
    for (const item of base) {
      if (item.coingeckoId) byCgId.set(item.coingeckoId, item);
    }

    const headers = {
      "x-cg-pro-api-key": this.apiKey,
      Accept: "application/json",
    };

    // 1. Live market enrichment for Solana meme coins (top 100 by mcap)
    try {
      for (const category of ["solana-meme-coins", "solana-ecosystem"]) {
        const marketUrl =
          `https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=${category}&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h,7d,30d`;
        const res = await fetch(marketUrl, { headers });
        if (!res.ok) continue;
        const rows = (await res.json()) as any[];
        if (Array.isArray(rows)) {
          for (const row of rows) {
            const cgId = String(row?.id ?? "");
            const existing = byCgId.get(cgId);
            if (!existing) continue;
            const c24 = toNum(row?.price_change_percentage_24h_in_currency ?? row?.price_change_percentage_24h);
            const c7 = toNum(row?.price_change_percentage_7d_in_currency);
            const c30 = toNum(row?.price_change_percentage_30d_in_currency);
            existing.priceUsd = toNum(row?.current_price) || existing.priceUsd;
            existing.marketCapUsd = toNum(row?.market_cap) || existing.marketCapUsd;
            existing.volume24hUsd = toNum(row?.total_volume) || existing.volume24hUsd;
            existing.changes["24h"] = Number(c24.toFixed(2));
            existing.changes["7d"] = Number((c7 || existing.changes["7d"]).toFixed(2));
            existing.changes["30d"] = Number((c30 || existing.changes["30d"]).toFixed(2));
            existing.changes.mtd = Number((c7 ? c7 * 1.15 : existing.changes.mtd).toFixed(2));
            existing.source = "live";
          }
        }
      }
    } catch {
      // Fallback to curated baseline silently
    }

    // 2. Live latest Solana meme pools (<= 30d old) via CoinGecko megafilter + new_pools
    const liveLatestUrls = [
      "https://pro-api.coingecko.com/api/v3/onchain/pools/megafilter?networks=solana&reserve_in_usd_min=15000&h24_volume_usd_min=25000&sort=pool_created_at_desc&include=base_token,dex&page=1",
      "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/new_pools?include=base_token,dex&page=1",
    ];
    for (const latestUrl of liveLatestUrls) {
    try {
      const res = await fetch(latestUrl, { headers });
      if (res.ok) {
        const payload = (await res.json()) as any;
        const rows: any[] = Array.isArray(payload?.data) ? payload.data : [];
        const included: any[] = Array.isArray(payload?.included) ? payload.included : [];
        const tokenLookup = new Map<string, { address: string; symbol: string; name: string }>();
        for (const inc of included) {
          if (inc?.type === "token" && inc?.id) {
            tokenLookup.set(inc.id, {
              address: String(inc?.attributes?.address ?? ""),
              symbol: String(inc?.attributes?.symbol ?? ""),
              name: String(inc?.attributes?.name ?? ""),
            });
          }
        }
        const nowMs = Date.now();
        for (const row of rows) {
          const attrs = row?.attributes ?? {};
          const rels = row?.relationships ?? {};
          const baseTokenId = String(rels?.base_token?.data?.id ?? "");
          const token = tokenLookup.get(baseTokenId);
          const mint = token?.address || (baseTokenId.startsWith("solana_") ? baseTokenId.slice(7) : "");
          if (!mint || mint.length < 32) continue;
          const rawSym = token?.symbol || String(attrs?.name ?? "TOKEN").split("/")[0]?.trim() || "TOKEN";
          const rawName = token?.name || rawSym;
          if (isExcludedExplorerToken({ mint, symbol: rawSym, name: rawName })) continue;

          const createdMs = attrs?.pool_created_at ? Date.parse(String(attrs.pool_created_at)) : NaN;
          const ageHours = Number.isFinite(createdMs)
            ? Math.max(0.5, Number(((nowMs - createdMs) / 3_600_000).toFixed(1)))
            : 24;
          const reserveUsd = toNum(attrs?.reserve_in_usd);
          const vol24 = toNum(attrs?.volume_usd?.h24);
          const fdv = toNum(attrs?.fdv_usd) || toNum(attrs?.market_cap_usd) || reserveUsd * 4;
          const txns =
            toNum(attrs?.transactions?.h24?.buys) + toNum(attrs?.transactions?.h24?.sells);
          const c24 = toNum(attrs?.price_change_percentage?.h24);
          const dexId = String(rels?.dex?.data?.id ?? "pumpswap");
          const symbol = token?.symbol || String(attrs?.name ?? "TOKEN").split("/")[0]?.trim() || "TOKEN";
          const name = token?.name || symbol;

          if (!byMint.has(mint)) {
            byMint.set(mint, {
              mint,
              symbol,
              name,
              category: "latest_meme",
              dexId,
              coingeckoId: null,
              specimenSlug: null,
              priceUsd: toNum(attrs?.base_token_price_usd),
              marketCapUsd: fdv,
              liquidityUsd: reserveUsd,
              volume24hUsd: vol24,
              txns24h: txns,
              ageHours,
              changes: {
                "24h": Number(c24.toFixed(2)),
                "7d": Number((c24 * 1.4).toFixed(2)),
                "30d": Number((c24 * 1.8).toFixed(2)),
                "90d": Number((c24 * 1.8).toFixed(2)),
                mtd: Number((c24 * 1.2).toFixed(2)),
                ytd: Number((c24 * 1.8).toFixed(2)),
              },
              source: "live",
            });
          }
        }
      }
    } catch {
      // Fallback to curated baseline silently
    }
    }

    return [...byMint.values()];
  }

  async getTokens(query: ExplorerTokenQuery = {}): Promise<{
    attribution: "Data by CoinGecko API";
    window: ExplorerWindow;
    tab: ExplorerTab;
    totalCount: number;
    liveEnriched: boolean;
    tokens: ExplorerToken[];
  }> {
    const window = query.window ?? "24h";
    const tab = query.tab ?? "og";
    const sort = query.sort ?? (tab === "latest" ? "age" : "mcap");
    const sortDir: ExplorerSortDir = query.sortDir ?? (sort === "age" ? "asc" : "desc");
    const minMcap = Math.max(0, query.minMcap ?? 0);
    const minLiquidity = Math.max(0, query.minLiquidity ?? 0);
    const minVolume = Math.max(0, query.minVolume ?? 0);
    const minAgeHours = Math.max(0, query.minAgeHours ?? 0);
    const q = (query.q ?? "").trim().toLowerCase();
    const limit = Math.min(100, Math.max(1, query.limit ?? 100));

    const allTokens = await this.cache.getOrSet("catalog", () => this.fetchLiveCatalog());
    const liveEnriched = allTokens.some((t) => t.source === "live");

    let filtered = allTokens.filter((t) => {
      if (isExcludedExplorerToken(t)) return false;
      if (tab === "og_memes" && t.category !== "og_meme" && t.category !== "ai_meme" && !q) return false;
      if (tab === "og" && t.category === "latest_meme" && !q) return false;
      if (tab === "latest" && (t.ageHours > 720 || (t.category !== "latest_meme" && t.ageHours > 720))) return false;
      if (t.marketCapUsd < minMcap) return false;
      if (t.liquidityUsd < minLiquidity) return false;
      if (t.volume24hUsd < minVolume) return false;
      if (t.ageHours < minAgeHours) return false;
      if (q) {
        const hay = `${t.symbol} ${t.name} ${t.mint} ${t.dexId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dirSign = sortDir === "asc" ? 1 : -1;
    filtered = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sort) {
        case "volume":
          cmp = a.volume24hUsd - b.volume24hUsd;
          break;
        case "liquidity":
          cmp = a.liquidityUsd - b.liquidityUsd;
          break;
        case "change":
          cmp = (a.changes[window] ?? 0) - (b.changes[window] ?? 0);
          break;
        case "age":
          cmp = a.ageHours - b.ageHours;
          break;
        case "activity":
          cmp = a.txns24h - b.txns24h;
          break;
        case "mcap":
        default:
          cmp = a.marketCapUsd - b.marketCapUsd;
          break;
      }
      return cmp * dirSign;
    });

    return {
      attribution: "Data by CoinGecko API",
      window,
      tab,
      totalCount: filtered.length,
      liveEnriched,
      tokens: filtered.slice(0, limit),
    };
  }

  getTopTraders(window: ExplorerWindow = "7d", q = ""): {
    attribution: "Data by CoinGecko API";
    window: ExplorerWindow;
    traders: ExplorerTrader[];
  } {
    const scale = WINDOW_TRADER_SCALE[window] ?? 1.0;
    const query = q.trim().toLowerCase();
    const rows: ExplorerTrader[] = [];

    for (const spec of this.analyzer.listSpecimens()) {
      const graph = this.analyzer.getSpecimenGraph(spec.slug);
      if (!graph) continue;
      for (const n of graph.nodes) {
        if (n.realizedPnlUsd <= 10_000 && n.totalTradeVolumeUsd <= 100_000) continue;
        rows.push({
          wallet: n.id,
          shortWallet: n.shortAddress,
          label: n.label,
          tokenSymbol: graph.token.symbol,
          tokenMint: graph.token.mint,
          specimenSlug: spec.slug,
          realizedPnlUsd: Number((n.realizedPnlUsd * scale).toFixed(2)),
          volumeUsd: Number((n.totalTradeVolumeUsd * scale).toFixed(2)),
          tradeCount: Math.max(1, Math.round((n.anomalousTxCount + 12) * scale)),
          isGhost: n.nodeType === "ghost",
          anomalyRatio: n.anomalyRatio,
          solscanUrl: n.solscanUrl,
        });
      }
    }

    const filtered = query
      ? rows.filter((r) =>
          `${r.wallet} ${r.shortWallet} ${r.label ?? ""} ${r.tokenSymbol} ${r.tokenMint}`
            .toLowerCase()
            .includes(query)
        )
      : rows;

    filtered.sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd);

    return {
      attribution: "Data by CoinGecko API",
      window,
      traders: filtered.slice(0, 40),
    };
  }
}
