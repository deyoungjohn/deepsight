import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { createApiServer } from "../src/server.js";
import { StockForensicsService } from "../src/stockService.js";
import type {
  WalletAuditActivityStage,
  WalletAuditCoreStage,
  WalletAuditRiskStage,
} from "../src/stockTypes.js";

function listenTempServer(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") throw new Error("Failed to bind server");
      resolve(addr.port);
    });
  });
}

describe("Wallet Audit v2 Progressive 3-Stage Endpoints", () => {
  it("serves Stage 1 (/audit/core), Stage 2 (/audit/risk), and Stage 3 (/audit/activity) sequentially with full v2 metrics", async () => {
    const service = new StockForensicsService(null);
    const server = createApiServer(undefined, undefined, service);
    const port = await listenTempServer(server);
    const wallet = "m7VmSjdSN6isudY6PVRa7GuZbG8rPBpB2X2DGHR5awz";

    try {
      // Stage 1: Core balances, cost basis, equity-only PnL & 100-RWA matching
      const r1 = await fetch(`http://127.0.0.1:${port}/api/stocks/wallet/${wallet}/audit/core`);
      assert.equal(r1.status, 200);
      const core = (await r1.json()) as WalletAuditCoreStage;
      assert.equal(core.stage, "core");
      assert.equal(core.attribution, "Data by CoinGecko API");
      assert.ok(core.holdings.length >= 3);
      assert.ok(core.equityTotalPnlUsd !== 0);
      assert.ok(core.detectedTickers.includes("NVDA"));
      assert.ok(core.holdings.every((h) => typeof h.averageBuyPriceUsd === "number"));

      // Stage 2: Liquidity exit stress-test, cross-issuer rotation & A-F Risk Scorecard
      const tickers = core.detectedTickers.join(",");
      const r2 = await fetch(
        `http://127.0.0.1:${port}/api/stocks/wallet/${wallet}/audit/risk?tickers=${encodeURIComponent(tickers)}`
      );
      assert.equal(r2.status, 200);
      const risk = (await r2.json()) as WalletAuditRiskStage;
      assert.equal(risk.stage, "risk");
      assert.ok(["A", "B", "C", "D", "F"].includes(risk.riskScorecard.grade));
      assert.ok(risk.riskScorecard.score !== null && risk.riskScorecard.score >= 0 && risk.riskScorecard.score <= 100);
      assert.equal(risk.riskScorecard.pillars.length, 4);
      assert.ok(risk.riskScorecard.hhi > 0);
      assert.ok(risk.enrichedHoldings.some((h) => typeof h.estimatedExitImpactBps === "number"));
      assert.ok(risk.rotationSuggestions.some((s) => s.type === "duplicate_exposure"));

      // Stage 3: 24/7 Trading Session DNA & Recent Stock Swaps
      const r3 = await fetch(`http://127.0.0.1:${port}/api/stocks/wallet/${wallet}/audit/activity`);
      assert.equal(r3.status, 200);
      const activity = (await r3.json()) as WalletAuditActivityStage;
      assert.equal(activity.stage, "activity");
      assert.equal(activity.sessions.length, 5);
      assert.ok(activity.totalEquityTrades >= 1);
      assert.ok(activity.preferredDexes.length >= 1);
      assert.ok(activity.recentSwaps.length >= 1);
    } finally {
      server.close();
    }
  });
});
