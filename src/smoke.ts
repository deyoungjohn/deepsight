import { CoinGeckoClient } from "./coingecko.js";
import { requireCoinGeckoApiKey } from "./env.js";

/**
 * Fast 6-endpoint Solana smoke test before running the full Phase 1 discovery scan.
 * Validates API key, Analyst+ access, and live Solana responses across all 3 lenses.
 */
async function main(): Promise<void> {
  const apiKey = requireCoinGeckoApiKey();
  const client = new CoinGeckoClient({ apiKey, minDelayMs: 250 });

  console.log("=== Deepsight Phase 1 Smoke Test (Data by CoinGecko API) ===\n");

  const pools = await client.getCandidatePools(3);
  if (pools.length === 0) {
    throw new Error("Megafilter/trending returned 0 PumpSwap or Meteora DAMM v2 pools on Solana.");
  }

  const sample = pools[0]!;
  console.log(
    `[OK] Candidate pool: ${sample.tokenSymbol} (${sample.dexId}) | mint=${sample.tokenAddress} | pool=${sample.poolAddress}`
  );

  const checks: Array<{ name: string; run: () => Promise<string> }> = [
    {
      name: "1. /tokens/{mint}/top_holders",
      run: async () => {
        const { holders } = await client.getTopHolders(sample.tokenAddress);
        return `${holders.length} holders (top1=${holders[0]?.address ?? "none"})`;
      },
    },
    {
      name: "2. /tokens/{mint}/top_traders",
      run: async () => {
        const { traders } = await client.getTopTraders(sample.tokenAddress);
        return `${traders.length} traders (top1 realizedPnL=$${(traders[0]?.realizedPnlUsd ?? 0).toFixed(0)})`;
      },
    },
    {
      name: "3. /tokens/{mint}/trades?include_anomalous=true",
      run: async () => {
        const { trades } = await client.getTokenTrades(sample.tokenAddress, 1);
        const anom = trades.filter((t) => t.isAnomalous).length;
        return `${trades.length} trades (${anom} anomalous)`;
      },
    },
    {
      name: "4. /pools/{pool}/liquidity_events",
      run: async () => {
        const { events } = await client.getPoolLiquidityEvents(sample.poolAddress);
        return `${events.length} liquidity events`;
      },
    },
  ];

  let sampleWallet = "";
  for (const c of checks) {
    try {
      const summary = await c.run();
      console.log(`[PASS] ${c.name} -> ${summary}`);
      if (c.name.includes("top_holders")) {
        const match = summary.match(/top1=([A-Za-z0-9]+)/);
        if (match && match[1] && match[1] !== "none") sampleWallet = match[1];
      }
    } catch (err) {
      console.error(`[FAIL] ${c.name} -> ${(err as Error).message}`);
    }
  }

  if (sampleWallet) {
    try {
      const transfers = await client.getWalletTransfers(sampleWallet);
      console.log(`[PASS] 5. /wallets/{addr}/transfers -> ${transfers.length} SPL transfers`);
    } catch (err) {
      console.error(`[FAIL] 5. /wallets/{addr}/transfers -> ${(err as Error).message}`);
    }

    try {
      const balances = await client.getWalletBalances(sampleWallet);
      console.log(`[PASS] 6. /wallets/{addr}/balances?networks=solana -> ${balances.length} SPL holdings`);
    } catch (err) {
      console.error(`[FAIL] 6. /wallets/{addr}/balances?networks=solana -> ${(err as Error).message}`);
    }
  } else {
    console.warn("[SKIP] Wallet checks skipped because no top holder address was returned.");
  }

  console.log(`\nSmoke test finished (${client.requestCount} API calls). Data by CoinGecko API.`);
}

main().catch((err) => {
  console.error("Smoke test failed:", (err as Error).message);
  process.exit(1);
});
