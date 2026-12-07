import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { describe, it } from "node:test";
import { DeepsightAnalyzer } from "../src/liveAnalyzer.js";
import { createApiServer } from "../src/server.js";

describe("Phase 3 Full-Stack HTTP Server & Multi-Route UI", () => {
  it("Serves all public and in-app SPA routes, static modules, and specimen APIs", async () => {
    const analyzer = new DeepsightAnalyzer({
      snapshotDir: path.resolve(process.cwd(), "data/snapshots"),
      apiKey: null,
    });
    const server = createApiServer(analyzer, path.resolve(process.cwd(), "public"));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Clean SPA routes
      for (const route of ["/", "/how-it-works", "/docs", "/app/overview", "/app/explorer", "/app/wash-xray", "/app/lp-monitor", "/app/specimens"]) {
        const res = await fetch(`${base}${route}`);
        assert.equal(res.status, 200, `Expected 200 on ${route}`);
        const html = await res.text();
        assert.ok(html.includes('id="root"'), `Expected SPA root on ${route}`);
      }

      // 2. Static assets & beui rectangle theme toggle
      for (const asset of ["/styles.css", "/app.js", "/theme.js", "/graph-engine.js"]) {
        const res = await fetch(`${base}${asset}`);
        assert.equal(res.status, 200, `Expected 200 on ${asset}`);
      }

      const appJs = await (await fetch(`${base}/app.js`)).text();
      assert.ok(appJs.includes("Data by CoinGecko API"), "App must include CoinGecko attribution");
      const themeJs = await (await fetch(`${base}/theme.js`)).text();
      assert.ok(themeJs.includes("beui-rect-reveal"), "Theme module must include beui rectangle VT");

      // 3. Health & Specimen Graph API
      const health = (await (await fetch(`${base}/api/health`)).json()) as any;
      assert.equal(health.status, "ok");
      assert.equal(health.specimensAvailable, 3);

      const graph = (await (await fetch(`${base}/api/graph/specimen/specimen-a-ghost-cabal`)).json()) as any;
      assert.equal(graph.token.symbol, "PUMP");
      assert.equal(graph.attribution, "Data by CoinGecko API");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
