import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { findLastRegularClosePrice } from "../src/stockScoring.js";
import { isExcludedInfraWallet } from "../src/stockService.js";

test("findLastRegularClosePrice skips same-day ET ticks during active US_RTH to prevent 0 bps self-comparison", () => {
  // Wednesday Dec 9, 2026 15:30 ET (20:30 UTC) — prior day regular close
  const prevCloseTs = Date.UTC(2026, 11, 9, 20, 30, 0);
  // Thursday Dec 10, 2026 11:00 ET (16:00 UTC) — same-day active RTH tick
  const todayTickTs = Date.UTC(2026, 11, 10, 16, 0, 0);
  // Current evaluation time: Thursday Dec 10, 2026 11:15 ET (16:15 UTC)
  const nowMs = Date.UTC(2026, 11, 10, 16, 15, 0);

  const refClose = findLastRegularClosePrice(
    [
      [prevCloseTs, 140.5],
      [todayTickTs, 144.2],
    ],
    nowMs
  );
  assert.equal(refClose, 140.5, "Should anchor against previous regular-session close, not today's live tick");
});

test("isExcludedInfraWallet filters bot/MEV market makers like AgmL...zN51 ($150M PnL, 1.29M trades)", () => {
  assert.equal(
    isExcludedInfraWallet("AgmLJBMDCqWynYnNqSp4vbozN51", 150_000_000, {
      tradeCount: 1_290_000,
    }),
    true
  );
  assert.equal(
    isExcludedInfraWallet("SomeRouterBotWallet111111111111111111111111", 500_000, {
      totalTokensTraded: 900,
    }),
    true
  );
  assert.equal(
    isExcludedInfraWallet("SomeTaggedMevBot11111111111111111111111111", 100_000, {
      label: "Wintermute Market Maker",
    }),
    true
  );
  assert.equal(
    isExcludedInfraWallet("m7VmSjdSN6isudY6PVRa7GuZbG8rPBpB2X2DGHR5awz", 1_640_000, {
      totalTokensTraded: 39,
      tradeCount: 240,
    }),
    false,
    "Genuine human whale ($1.64M PnL, 39 tokens, 240 trades) should remain eligible"
  );
});

test("optimized public/deepsight.svg stays lightweight (< 32KB)", () => {
  const svgPath = path.resolve(process.cwd(), "public", "deepsight.svg");
  const stat = fs.statSync(svgPath);
  assert.ok(stat.size < 32_768, `Expected public/deepsight.svg < 32KB, got ${stat.size} bytes`);
});

test("frontend UI review invariants hold in public/app.js", () => {
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("const getTierSlice = () =>"), "getTierSlice must be defined in heatmap scope for Share PNG");
  assert.ok(appJs.includes("const getWeight = (item) =>"), "getWeight must be defined in heatmap scope for Share PNG");
  assert.ok(!appJs.includes("Basis Heatmap"), "Honest label: Basis Heatmap should be renamed to Equities Heatmap");
  assert.ok(!appJs.includes(">100 bps<"), "Landing page must not hardcode fake 100 bps");
  assert.ok(!appJs.includes(">+195 bps<"), "Landing page must not hardcode fake +195 bps");
  assert.ok(appJs.includes("deepsight:theme-change"), "Theme toggle must sync labels via deepsight:theme-change");
  assert.ok(!appJs.includes('class="public-page"'), "/embed-widget should use public-shell, not undefined public-page");
});
