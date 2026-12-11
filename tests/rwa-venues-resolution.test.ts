import test from "node:test";
import assert from "node:assert/strict";
import {
  CURATED_SOLANA_EQUITIES,
  NON_TOKEN_CHAIN_OR_VENUE_SLUGS,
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

  assert.ok(totalWrappers >= 20, `Expected at least 20 curated wrappers, found ${totalWrappers}`);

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

test("Global RWA Venues quote token validation: bridged/chain coin_ids resolve to real token symbols (never ROBINHOOD or chain/venue names)", () => {
  const cases: Array<{ coinId: string; expected: string }> = [
    { coinId: "robinhood-bridged-usdc-robinhood", expected: "USDC" },
    { coinId: "robinhood-bridged-weth-robinhood", expected: "WETH" },
    { coinId: "robinhood-usdc", expected: "USDC" },
    { coinId: "robinhood-chain-eth", expected: "ETH" },
    { coinId: "robinhood-bridged-usd", expected: "USD" },
    { coinId: "robinhood-chain-token", expected: "USD" },
    { coinId: "l2-standard-bridged-weth-base", expected: "WETH" },
    { coinId: "arbitrum-bridged-usdc-arbitrum", expected: "USDC" },
    { coinId: "binance-bridged-usdt-bnb-smart-chain", expected: "USDT" },
    { coinId: "wormhole-bridged-usdc-solana", expected: "USDC" },
    { coinId: "usd-coin-ethereum-bridged", expected: "USDC.e" },
    { coinId: "global-dollar", expected: "USDG" },
    { coinId: "paypal-usd", expected: "PYUSD" },
  ];

  for (const c of cases) {
    const out = formatTickerSymbol("0x1111111111111111111111111111111111111111", new Map(), {
      coinId: c.coinId,
      underlyingSymbol: "NVDA",
      isBase: false,
    });
    assert.equal(out, c.expected, `coin_id "${c.coinId}" resolved to "${out}" instead of "${c.expected}"`);
    assert.equal(
      NON_TOKEN_CHAIN_OR_VENUE_SLUGS.has(out.toLowerCase()),
      false,
      `Resolved token "${out}" must never be a chain/venue/bridge name`
    );
  }
});

test(
  "Live CoinGecko RWA Venues audit: collects all base/target names across curated wrappers and checks for real tokens only (opt-in via LIVE_VENUES_AUDIT=1)",
  { skip: process.env.LIVE_VENUES_AUDIT !== "1" },
  async () => {
    const apiKey = process.env.COINGECKO_PRO_API_KEY || process.env.COINGECKO_API_KEY || "";
    const service = new StockForensicsService(apiKey);
    const leaks: string[] = [];
    const invalidNames: string[] = [];
    const collectedBases = new Set<string>();
    const collectedTargets = new Set<string>();

    for (const eq of CURATED_SOLANA_EQUITIES) {
      const ev = await service.evaluateStock(eq.symbol);
      for (const row of ev.lens3.rwaTickers || []) {
        collectedBases.add(row.base);
        collectedTargets.add(row.target);
        if (isRawContractAddress(row.base) || isRawContractAddress(row.target)) {
          leaks.push(`${eq.symbol} @ ${row.market}: ${row.base} / ${row.target}`);
        }
        const baseIsRealStockTicker = row.base.toUpperCase() === eq.symbol.toUpperCase();
        if (
          (!baseIsRealStockTicker && NON_TOKEN_CHAIN_OR_VENUE_SLUGS.has(row.base.toLowerCase())) ||
          NON_TOKEN_CHAIN_OR_VENUE_SLUGS.has(row.target.toLowerCase())
        ) {
          invalidNames.push(`${eq.symbol} @ ${row.market}: ${row.base} / ${row.target}`);
        }
      }
    }

    console.log("[LIVE_VENUES_AUDIT] Collected base symbols:", [...collectedBases].sort().join(", "));
    console.log("[LIVE_VENUES_AUDIT] Collected target symbols:", [...collectedTargets].sort().join(", "));

    assert.deepEqual(leaks, [], `Live CoinGecko RWA Venues leaked raw contracts:\n${leaks.join("\n")}`);
    assert.deepEqual(invalidNames, [], `Live CoinGecko RWA Venues emitted non-token chain/venue names:\n${invalidNames.join("\n")}`);
  }
);
