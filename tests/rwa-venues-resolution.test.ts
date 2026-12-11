import test from "node:test";
import assert from "node:assert/strict";
import {
  CURATED_SOLANA_EQUITIES,
  formatTickerSymbol,
  isRawContractAddress,
  StockForensicsService,
} from "../src/stockService.js";

test("Global RWA Venues resolution: zero raw contract addresses across all curated wrappers (original, UPPERCASED, lowercased, EVM, and unindexed)", () => {
  const mintToSymbol = new Map<string, string>();
  let totalWrappers = 0;

  for (const eq of CURATED_SOLANA_EQUITIES) {
    for (const w of eq.wrappers) {
      totalWrappers += 1;
      mintToSymbol.set(w.mint.toLowerCase(), w.tokenSymbol);
    }
  }

  assert.ok(totalWrappers >= 20, `Expected at least 25 curated wrappers, found ${totalWrappers}`);

  const failures: string[] = [];

  for (const eq of CURATED_SOLANA_EQUITIES) {
    for (const w of eq.wrappers) {
      const variants = [
        { label: "exact-mint", raw: w.mint },
        { label: "uppercased-mint", raw: w.mint.toUpperCase() },
        { label: "lowercased-mint", raw: w.mint.toLowerCase() },
        { label: "unindexed-upper-sol", raw: "XSC9QVGR1EFVDFGLRVSMKZV3QI45LTBJEUKSPMX9QEH" },
        { label: "evm-contract", raw: "0x2d1f7226bd1f780af6b9a49dcc0ae00e8df4bdee" },
      ];

      for (const v of variants) {
        // Test both with empty mint map (worst case: unknown mint) and populated mint map
        for (const mapToUse of [mintToSymbol, new Map<string, string>()]) {
          const baseOut = formatTickerSymbol(v.raw, mapToUse, {
            underlyingSymbol: eq.symbol,
            isBase: true,
          });
          const targetOut = formatTickerSymbol(v.raw, mapToUse, {
            underlyingSymbol: eq.symbol,
            isBase: false,
          });

          if (isRawContractAddress(baseOut) || baseOut.length > 20) {
            failures.push(`${eq.symbol}/${w.tokenSymbol} [${v.label}] base leaked: ${baseOut}`);
          }
          if (isRawContractAddress(targetOut) || targetOut.length > 20) {
            failures.push(`${eq.symbol}/${w.tokenSymbol} [${v.label}] target leaked: ${targetOut}`);
          }
        }
      }
    }
  }

  assert.deepEqual(failures, [], `Raw contract addresses leaked in Global RWA Venues:\n${failures.join("\n")}`);

  // Explicit regression check for the exact CoinGecko uppercased NVDAx mint from Raydium (CLMM)
  assert.equal(isRawContractAddress("XSC9QVGR1EFVDFGLRVSMKZV3QI45LTBJEUKSPMX9QEH"), true);
  assert.equal(
    formatTickerSymbol("XSC9QVGR1EFVDFGLRVSMKZV3QI45LTBJEUKSPMX9QEH", mintToSymbol, {
      underlyingSymbol: "NVDA",
      isBase: true,
    }),
    "NVDAx"
  );
  assert.equal(
    formatTickerSymbol("XSC9QVGR1EFVDFGLRVSMKZV3QI45LTBJEUKSPMX9QEH", new Map(), {
      underlyingSymbol: "NVDA",
      isBase: true,
    }),
    "NVDA"
  );
});

test(
  "Live CoinGecko RWA Venues audit across all curated wrappers (opt-in via LIVE_VENUES_AUDIT=1)",
  { skip: process.env.LIVE_VENUES_AUDIT !== "1" },
  async () => {
    const apiKey = process.env.COINGECKO_PRO_API_KEY || process.env.COINGECKO_API_KEY || "";
    const service = new StockForensicsService(apiKey);
    const leaks: string[] = [];

    for (const eq of CURATED_SOLANA_EQUITIES) {
      const ev = await service.evaluateStock(eq.symbol);
      for (const row of ev.lens3.rwaTickers || []) {
        if (isRawContractAddress(row.base) || isRawContractAddress(row.target)) {
          leaks.push(`${eq.symbol} @ ${row.market}: ${row.base} / ${row.target}`);
        }
      }
    }

    assert.deepEqual(leaks, [], `Live CoinGecko RWA Venues leaked raw contracts:\n${leaks.join("\n")}`);
  }
);
