import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { describe, it } from "node:test";
import { DeepsightAnalyzer } from "../src/liveAnalyzer.js";
import { createApiServer } from "../src/server.js";
import { StockForensicsService } from "../src/stockService.js";

describe("DeepSight Equities Full-Stack HTTP Server & Multi-Route Terminal", () => {
  it("Serves all Equities SPA routes, static modules, stock microstructure APIs, wallet audit, and Solana Actions/Blinks", async () => {
    const analyzer = new DeepsightAnalyzer({
      snapshotDir: path.resolve(process.cwd(), "data/snapshots"),
      apiKey: null,
    });
    const stockService = new StockForensicsService(null);
    const server = createApiServer(analyzer, path.resolve(process.cwd(), "public"), stockService);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. All public, in-app, dynamic ticker, and embed SPA routes
      for (const route of [
        "/",
        "/how-it-works",
        "/docs",
        "/app/stocks",
        "/app/stocks/NVDA",
        "/app/stocks/TSLA",
        "/app/session-radar",
        "/app/parity-radar",
        "/app/wallet-audit",
        "/embed-widget",
        "/embed-demo",
        "/embed/stock/NVDA",
        "/embed/stock/taiwan-semiconductor-manufacturing",
      ]) {
        const res = await fetch(`${base}${route}`);
        assert.equal(res.status, 200, `Expected 200 on ${route}`);
        const html = await res.text();
        assert.ok(html.includes('id="root"'), `Expected SPA root on ${route}`);
        assert.ok(html.includes("/favicon.svg"), `Expected orange-boxed favicon on ${route}`);
      }

      // 2. Static JS/CSS modules & BeUI / Liquid Glass / Skeletons integrity
      for (const asset of [
        "/styles.css",
        "/app.js",
        "/theme.js",
        "/graph-engine.js",
        "/treemap.js",
        "/liquid-glass.js",
        "/beui-pagination.js",
        "/skeletons.js",
        "/favicon.svg",
      ]) {
        const res = await fetch(`${base}${asset}`);
        assert.equal(res.status, 200, `Expected 200 on ${asset}`);
      }

      const appJs = await (await fetch(`${base}/app.js`)).text();
      assert.ok(appJs.includes("Data by CoinGecko API"), "App must include CoinGecko attribution");
      assert.ok(appJs.includes("beui-theme-toggle"), "App must use BeUI ThemeToggle everywhere");
      assert.ok(!appJs.includes("<select"), "All select menus must use Liquid Glass Select");
      assert.ok(appJs.includes("TABLE_PAGE_SIZE = 10"), "Tables must paginate at max 10 rows");

      // 3. Health, Markets, Heatmap, Single Ticker, Stock-Quoted Pools
      const health = (await (await fetch(`${base}/api/health`)).json()) as any;
      assert.equal(health.status, "ok");
      assert.equal(health.attribution, "Data by CoinGecko API");

      const markets = (await (await fetch(`${base}/api/stocks/markets`)).json()) as any;
      assert.equal(markets.attribution, "Data by CoinGecko API");
      assert.ok(markets.markets.length >= 5, "Should list Solana tokenized equities");

      const heatmap = (await (await fetch(`${base}/api/stocks/heatmap`)).json()) as any;
      assert.ok(heatmap.stocks.length >= 5, "Heatmap should return evaluated stock tiles");

      const longIdRes = await fetch(`${base}/api/stocks/taiwan-semiconductor-manufacturing`);
      assert.equal(longIdRes.status, 200, "Long CoinGecko rwaId (>24 chars) must not 404");
      const nvda = (await (await fetch(`${base}/api/stocks/NVDA`)).json()) as any;
      assert.equal(nvda.underlyingSymbol, "NVDA");
      assert.equal(nvda.attribution, "Data by CoinGecko API");
      assert.ok(nvda.wrappers.length >= 1, "NVDA should include real verified Solana wrapper mints");
      const mstrText = await (await fetch(`${base}/api/stocks/MSTR`)).text();
      assert.ok(!mstrText.includes("Retail888"), "API must never emit synthetic Retail888 wallets");
      assert.ok(!mstrText.includes("111111111111"), "API must never emit fake placeholder addresses");
      assert.ok(nvda.lens3.parity.maxSpreadBps >= 0);
      assert.ok(nvda.lens3.lpDrainAlert && typeof nvda.lens3.lpDrainAlert.level === "string");
      assert.ok(Array.isArray(nvda.lens3.rwaTickers));
      assert.ok(nvda.insightHeadline.includes("NVDA"));

      const quoted = (await (await fetch(`${base}/api/stocks/rwa-quoted-pools`)).json()) as any;
      assert.ok(quoted.pools.length > 0, "Should return stock-quoted Solana DeFi pools");

      // 4. Wallet Equity Audit & Solana Actions / Blinks
      const audit = (await (
        await fetch(`${base}/api/stocks/wallet/7xKqNVDA9mV2pRt8Lw3bN5cE6dF4gH1jK2mN8pQ1111/audit`)
      ).json()) as any;
      assert.equal(audit.attribution, "Data by CoinGecko API");
      assert.ok(audit.holdings.length > 0, "Wallet audit should evaluate tokenized equity holdings");

      const actionsJson = (await (await fetch(`${base}/actions.json`)).json()) as any;
      assert.ok(Array.isArray(actionsJson.rules) && actionsJson.rules.length > 0);

      const blink = (await (await fetch(`${base}/api/actions/stock/TSLA`)).json()) as any;
      assert.equal(blink.type, "action");
      assert.ok(blink.title.includes("TSLA"));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
