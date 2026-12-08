import { CoinGeckoClient } from "./coingecko.js";
import { CoinGeckoStocksClient } from "./coingeckoStocks.js";
import { requireCoinGeckoApiKey } from "./env.js";

/**
 * Phase 1 Stock-Feasibility Smoke Test.
 * Run: npm run smoke:stocks
 */
async function main(): Promise<void> {
  const apiKey = requireCoinGeckoApiKey();
  const baseClient = new CoinGeckoClient({ apiKey, minDelayMs: 250 });
  const stockClient = new CoinGeckoStocksClient({ apiKey, minDelayMs: 250 });

  console.log("=== DeepSight Equities Phase 1 Smoke Test (Data by CoinGecko API) ===\n");

  const rwas = await stockClient.getRwaMarkets(50, 1);
  console.log(`[PASS] 1. /rwas/markets -> ${rwas.length} RWAs returned`);
  if (rwas.length === 0) {
    throw new Error("No RWAs returned by /rwas/markets.");
  }

  let sampleMint = "";
  let sampleRwaId = "";
  let sampleWrapperCount = 0;

  const equityRwas = rwas.filter(
    (r) => !r.assetClass.includes("commodity") && !r.assetClass.includes("treasury") && r.rwaId !== "gold" && r.rwaId !== "silver"
  );
  const scanList = equityRwas.length > 0 ? equityRwas : rwas;

  for (const rwa of scanList.slice(0, 25)) {
    try {
      const detail = await stockClient.getRwaSolanaWrappers(rwa.rwaId);
      if (detail.wrappers.length > 0) {
        sampleRwaId = rwa.rwaId;
        sampleMint = detail.wrappers[0]!.mint;
        sampleWrapperCount = detail.wrappers.length;
        console.log(
          `[PASS] 2. /rwas/${rwa.rwaId} -> ${detail.underlyingSymbol}: ${detail.wrappers.length} Solana wrapper(s) ` +
            `(${detail.wrappers.map((w) => `${w.tokenSymbol}[${w.issuer}]`).join(", ")})`
        );
        if (detail.wrappers.length >= 2) break;
      }
    } catch (err) {
      console.warn(`[WARN] /rwas/${rwa.rwaId}: ${(err as Error).message}`);
    }
  }

  if (!sampleMint) {
    throw new Error("Could not locate a Solana SPL mint inside top 15 /rwas/{id} entries.");
  }

  const tickers = await stockClient.getRwaTickers(sampleRwaId);
  console.log(`[PASS] 3. /rwas/${sampleRwaId}/tickers -> ${tickers.length} CEX/DEX tickers`);

  const pools = await stockClient.getTokenPoolsAllDexes(sampleMint, 10);
  const dexList = [...new Set(pools.map((p) => p.dexId))].join(", ");
  const lpSupported = pools.filter((p) => p.supportsLiquidityEvents);
  console.log(
    `[PASS] 4. /tokens/{mint}/pools (all DEXes) -> ${pools.length} pools [${dexList}] ` +
      `(${lpSupported.length} support /liquidity_events)`
  );

  const quotedPools = await stockClient.getRwaStockQuotedPools(10);
  console.log(
    `[PASS] 5. /pools/megafilter?quote_token_preset=rwa_stock -> ${quotedPools.length} stock-quoted pools ` +
      `(top: ${quotedPools[0]?.name ?? "none"})`
  );

  const { traders } = await baseClient.getTopTraders(sampleMint);
  console.log(`[PASS] 6. /tokens/{mint}/top_traders -> ${traders.length} traders`);

  const sampleWallet = traders[0]?.address;
  if (sampleWallet) {
    const pnl = await stockClient.getWalletPnl(sampleWallet);
    console.log(
      `[PASS] 7. /wallets/{addr}/pnl?networks=solana -> realized=$${pnl.totalRealizedPnlUsd.toFixed(0)} ` +
        `unrealized=$${pnl.totalUnrealizedPnlUsd.toFixed(0)} tier=${pnl.tier}`
    );
  } else {
    console.warn("[SKIP] 7. /wallets/{addr}/pnl skipped (no top trader address).");
  }

  if (lpSupported[0]) {
    const { events } = await baseClient.getPoolLiquidityEvents(lpSupported[0].poolAddress);
    console.log(
      `[PASS] 8. /pools/{meteora_pool}/liquidity_events -> ${events.length} events on ${lpSupported[0].dexId}`
    );
  } else {
    console.log(
      `[INFO] 8. No PumpSwap/Meteora DAMM v2 pool for ${sampleRwaId} (${sampleWrapperCount} wrappers); ` +
        `multi-DEX reserve delta fallback will handle Raydium/Orca safely without 400s.`
    );
  }

  console.log(
    `\nSmoke test complete (${baseClient.requestCount + stockClient.requestCount} API calls). Data by CoinGecko API.`
  );
}

main().catch((err) => {
  console.error("Stock smoke test failed:", (err as Error).message);
  process.exit(1);
});
