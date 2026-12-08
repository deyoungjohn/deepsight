import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { describe, it } from "node:test";
import { DeepsightAnalyzer } from "../src/liveAnalyzer.js";
import { isExcludedExplorerToken } from "../src/memeExplorer.js";
import { createApiServer } from "../src/server.js";

describe("Phase 3 Full-Stack HTTP Server & Multi-Route UI", () => {
  it("Serves all public and in-app SPA routes, static modules, meme explorer, and specimen APIs", async () => {
    const analyzer = new DeepsightAnalyzer({
      snapshotDir: path.resolve(process.cwd(), "data/snapshots"),
      apiKey: null,
    });
    const server = createApiServer(analyzer, path.resolve(process.cwd(), "public"));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Clean SPA routes including Meme Explorer (/app/tokens)
      for (const route of [
        "/",
        "/how-it-works",
        "/docs",
        "/app/overview",
        "/app/tokens",
        "/app/bubble/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
        "/app/bubble/pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn",
        "/app/wash-xray",
        "/app/lp-monitor",
        "/app/specimens",
      ]) {
        const res = await fetch(`${base}${route}`);
        assert.equal(res.status, 200, `Expected 200 on ${route}`);
        const html = await res.text();
        assert.ok(html.includes('id="root"'), `Expected SPA root on ${route}`);
        assert.ok(html.includes("/favicon.svg"), `Expected orange-boxed favicon.svg on ${route}`);
      }

      // 2. Static assets, orange-boxed favicon, and BeUI spring theme switch
      for (const asset of ["/styles.css", "/app.js", "/theme.js", "/graph-engine.js", "/liquid-glass.js", "/beui-pagination.js", "/skeletons.js", "/favicon.svg"]) {
        const res = await fetch(`${base}${asset}`);
        assert.equal(res.status, 200, `Expected 200 on ${asset}`);
      }

      const favicon = await (await fetch(`${base}/favicon.svg`)).text();
      assert.ok(favicon.includes("#f59233"), "Favicon SVG must include orange rounded-corner background");

      const appJs = await (await fetch(`${base}/app.js`)).text();
      assert.ok(appJs.includes("Data by CoinGecko API"), "App must include CoinGecko attribution");
      assert.ok(appJs.includes("beui-theme-toggle"), "Site must use BeUI ThemeToggle with ActionSwapIcon everywhere");
      assert.ok(!appJs.includes("<select"), "All select menus must use Liquid Glass Select");
      assert.ok(!appJs.includes("cat-badge"), "Redundant OG/Latest category badges must be removed");
      assert.ok(appJs.includes("TABLE_PAGE_SIZE = 10"), "Tables must paginate at max 10 rows per page");
      assert.ok(appJs.includes("renderTokenBubbleSkeleton"), "Dynamic /app/bubble/:mint must use custom skeleton loader");
      assert.ok(!appJs.includes("Loading overview…"), "Bare loading text must be replaced by page skeletons");
      const themeJs = await (await fetch(`${base}/theme.js`)).text();
      assert.ok(themeJs.includes("beui-rect-reveal"), "Theme module must include beui rectangle VT");

      // 3. Health & Specimen Graph APIs + Paper FDV inflation guard on Specimen B
      const health = (await (await fetch(`${base}/api/health`)).json()) as any;
      assert.equal(health.status, "ok");
      assert.equal(health.specimensAvailable, 3);

      const pumpGraph = (await (await fetch(`${base}/api/graph/specimen/specimen-a-ghost-cabal`)).json()) as any;
      assert.equal(pumpGraph.token.symbol, "PUMP");
      assert.equal(pumpGraph.attribution, "Data by CoinGecko API");

      const washGraph = (await (await fetch(`${base}/api/graph/specimen/specimen-b-wash-ring`)).json()) as any;
      assert.ok(washGraph.clusters.length >= 1, "Specimen B should have cluster C1");
      assert.equal(
        washGraph.clusters[0].isPaperFdvInflated,
        true,
        "Specimen B nominal $73.97B FDV must be flagged as paper-FDV inflated"
      );

      // 4. Solana Mini Meme Explorer endpoints (OG tokens, latest memes, filters, windows, traders)
      const ogRes = (await (await fetch(`${base}/api/explorer/tokens?tab=og&window=mtd`)).json()) as any;
      assert.equal(ogRes.attribution, "Data by CoinGecko API");
      assert.equal(ogRes.window, "mtd");
      const symbols = ogRes.tokens.map((t: any) => t.symbol);
      assert.ok(symbols.includes("BONK") && symbols.includes("WIF"), "OG explorer must include BONK and WIF");

      const latestFiltered = (await (
        await fetch(`${base}/api/explorer/tokens?tab=latest&window=ytd`)
      ).json()) as any;
      assert.equal(latestFiltered.window, "ytd");
      for (const tok of latestFiltered.tokens) {
        assert.ok(tok.ageHours <= 720, `Latest Memes must never include tokens >30d old (got ${tok.symbol}: ${tok.ageHours}h)`);
      }

      // Invertible sort verification (mcap desc vs asc, age asc vs desc)
      const mcapDesc = (await (await fetch(`${base}/api/explorer/tokens?tab=top&sort=mcap&sortDir=desc`)).json()) as any;
      const mcapAsc = (await (await fetch(`${base}/api/explorer/tokens?tab=top&sort=mcap&sortDir=asc`)).json()) as any;
      assert.ok(mcapDesc.tokens[0].marketCapUsd >= mcapDesc.tokens[mcapDesc.tokens.length - 1].marketCapUsd);
      assert.ok(mcapAsc.tokens[0].marketCapUsd <= mcapAsc.tokens[mcapAsc.tokens.length - 1].marketCapUsd);
      assert.notEqual(mcapDesc.tokens[0].mint, mcapAsc.tokens[0].mint, "Inverting sortDir must flip table order");

      const tradersRes = (await (await fetch(`${base}/api/explorer/traders?window=30d`)).json()) as any;
      assert.equal(tradersRes.window, "30d");
      assert.ok(tradersRes.traders.length > 0, "Top traders endpoint must return real Solana traders");
      // 5. Sidebar no longer has standalone Bubble Explorer; SOL and stock tokens strictly excluded
      assert.ok(!appJs.includes('label: "Bubble Explorer"'), "Bubble Explorer must be removed from sidebar nav");
      assert.equal(isExcludedExplorerToken({ mint: "So11111111111111111111111111111111111111112", symbol: "SOL" }), true);
      assert.equal(isExcludedExplorerToken({ symbol: "TSLAx", name: "Tesla xStock" }), true);
      assert.equal(isExcludedExplorerToken({ symbol: "NVDAx", name: "NVIDIA Tokenized Stock" }), true);
      const allTokens = (await (await fetch(`${base}/api/explorer/tokens?tab=all`)).json()) as any;
      for (const tok of allTokens.tokens) {
        assert.equal(isExcludedExplorerToken(tok), false, `Excluded token leaked: ${tok.symbol}`);
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
