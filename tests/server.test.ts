import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { describe, it } from "node:test";
import { DeepsightAnalyzer } from "../src/liveAnalyzer.js";
import { createApiServer } from "../src/server.js";

describe("Phase 3 Full-Stack HTTP Server & UI Routes", () => {
  it("Serves interactive HTML UI, static assets, and specimen graph endpoints with CoinGecko attribution", async () => {
    const analyzer = new DeepsightAnalyzer({
      snapshotDir: path.resolve(process.cwd(), "data/snapshots"),
      apiKey: null,
    });
    const server = createApiServer(analyzer, path.resolve(process.cwd(), "public"));

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. UI HTML
      const htmlRes = await fetch(`${base}/`);
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.ok(html.includes("Data by CoinGecko API"), "UI must display CoinGecko attribution");
      assert.ok(html.includes("graph-canvas"), "UI must contain interactive canvas");

      // 2. Static CSS & JS
      const cssRes = await fetch(`${base}/styles.css`);
      assert.equal(cssRes.status, 200);
      const jsRes = await fetch(`${base}/app.js`);
      assert.equal(jsRes.status, 200);

      // 3. Health & Specimens API
      const healthRes = await fetch(`${base}/api/health`);
      assert.equal(healthRes.status, 200);
      const health = (await healthRes.json()) as any;
      assert.equal(health.status, "ok");
      assert.equal(health.specimensAvailable, 3);

      // 4. Specimen Graph API
      const graphRes = await fetch(`${base}/api/graph/specimen/specimen-a-ghost-cabal`);
      assert.equal(graphRes.status, 200);
      const graph = (await graphRes.json()) as any;
      assert.equal(graph.token.symbol, "PUMP");
      assert.equal(graph.attribution, "Data by CoinGecko API");
      assert.ok(graph.nodes.length >= 25);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
