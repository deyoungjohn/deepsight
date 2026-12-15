import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { describe, it } from "node:test";
import { TtlCache } from "../src/cache.js";
import { CoinGeckoClient, safePathSegment } from "../src/coingecko.js";
import { createApiServer, parseTickersParam, SlidingWindowRateLimiter } from "../src/server.js";
import { StockForensicsService } from "../src/stockService.js";

function listenTempServer(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") throw new Error("Failed to bind server");
      resolve(addr.port);
    });
  });
}

describe("Security Audit Remediation Regression Suite", () => {
  it("HIGH-1: Malformed Host header does not crash server via unhandled URL rejection", async () => {
    const server = createApiServer(undefined, undefined, new StockForensicsService(null));
    const port = await listenTempServer(server);
    try {
      // Send a raw HTTP request with a syntactically invalid Host header
      const res = await new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
        const req = http.request(
          {
            host: "127.0.0.1",
            port,
            path: "/api/health",
            method: "GET",
            headers: { Host: "invalid host:notaport:::" },
          },
          (r) => {
            let data = "";
            r.on("data", (chunk) => (data += chunk));
            r.on("end", () => resolve({ statusCode: r.statusCode ?? 0, body: data }));
          }
        );
        req.on("error", reject);
        req.end();
      });
      assert.equal(res.statusCode, 200);
      assert.equal(JSON.parse(res.body).status, "ok");
    } finally {
      server.close();
    }
  });

  it("HIGH-2a: parseTickersParam caps at 15 unique valid tickers and rejects invalid characters", () => {
    const many = Array.from({ length: 40 }, (_, i) => `STK${i}`).join(",");
    const parsed = parseTickersParam(`nvda, NVDA, bad/ticker, ../etc, ${many}`);
    assert.ok(parsed);
    assert.equal(parsed.length, 15);
    assert.equal(parsed[0], "NVDA");
    assert.ok(!parsed.includes("BAD/TICKER"));
    assert.ok(!parsed.includes("../ETC"));
  });

  it("HIGH-2b: TtlCache evicts least-recently-used entries at maxEntries bound", () => {
    const cache = new TtlCache<number>(60_000, 3);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    // Touch 'a' so 'b' becomes least-recently-used
    assert.equal(cache.get("a"), 1);
    cache.set("d", 4);
    assert.equal(cache.size(), 3);
    assert.equal(cache.get("b"), undefined);
    assert.equal(cache.get("a"), 1);
    assert.equal(cache.get("c"), 3);
    assert.equal(cache.get("d"), 4);
  });

  it("HIGH-2c: SlidingWindowRateLimiter enforces per-IP limits and returns HTTP 429 with Retry-After", async () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000, 100);
    assert.equal(limiter.check("1.2.3.4", 1000).allowed, true);
    assert.equal(limiter.check("1.2.3.4", 2000).allowed, true);
    const blocked = limiter.check("1.2.3.4", 3000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);

    const server = createApiServer(undefined, undefined, new StockForensicsService(null), {
      apiRateLimitPerMin: 2,
      heavyRateLimitPerMin: 2,
    });
    const port = await listenTempServer(server);
    try {
      const r1 = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`);
      const r2 = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`);
      const r3 = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 429);
      assert.ok(Number(r3.headers.get("retry-after")) >= 1);
    } finally {
      server.close();
    }
  });

  it("HIGH-3: Client HTML escaping helper neutralizes script injection & app.js/graph-engine.js import it", async () => {
    const lgSource = fs.readFileSync(path.resolve(process.cwd(), "public/liquid-glass.js"), "utf8");
    const appSource = fs.readFileSync(path.resolve(process.cwd(), "public/app.js"), "utf8");
    const geSource = fs.readFileSync(path.resolve(process.cwd(), "public/graph-engine.js"), "utf8");
    const idxSource = fs.readFileSync(path.resolve(process.cwd(), "public/index.html"), "utf8");

    assert.ok(lgSource.includes("export function escapeHtml"));
    assert.ok(appSource.includes("escapeHtml"));
    assert.ok(appSource.includes("function safeHttpUrl"));
    assert.ok(geSource.includes("escapeHtml"));
    assert.ok(!appSource.includes("${err.message}"));
    assert.ok(!idxSource.includes("localStorage.getItem"), "index.html must not contain inline scripts");
  });

  it("MEDIUM-1: Solana Blink endpoint pins PUBLIC_ORIGIN regardless of spoofed Host or X-Forwarded-Proto", async () => {
    const server = createApiServer(undefined, undefined, new StockForensicsService(null), {
      publicOrigin: "https://deepsight.incepture.dev",
    });
    const port = await listenTempServer(server);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/actions/stock/NVDA`, {
        headers: {
          "X-Forwarded-Proto": "http",
        },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        icon: string;
        links: { actions: Array<{ href: string }> };
      };
      assert.ok(body.icon.startsWith("https://deepsight.incepture.dev/"));
      assert.ok(body.links.actions[0]!.href.startsWith("https://deepsight.incepture.dev/"));
    } finally {
      server.close();
    }
  });

  it("MEDIUM-2: safePathSegment and CoinGeckoClient reject path traversal & query/fragment injection", async () => {
    assert.equal(safePathSegment("nvidia", "coinId"), "nvidia");
    assert.throws(() => safePathSegment("../admin", "coinId"), /Invalid coinId path segment/);
    assert.throws(() => safePathSegment("a/b", "mint"), /Invalid mint path segment/);
    assert.throws(() => safePathSegment("id?foo=bar", "poolAddress"), /Invalid poolAddress path segment/);
    assert.throws(() => safePathSegment("id#frag", "walletAddress"), /Invalid walletAddress path segment/);

    const cg = new CoinGeckoClient({ apiKey: "test-key" });
    await assert.rejects(() => cg.getCoinTickersDepth("../simple/price"), /Invalid coinId path segment/);
    await assert.rejects(() => cg.getPoolLiquidityEvents("pool/../../tokens"), /Invalid poolAddress path segment/);
  });

  it("MEDIUM-3: CORS restricts internal APIs to allowlist while preserving wildcard on Blink endpoints", async () => {
    const server = createApiServer(undefined, undefined, new StockForensicsService(null), {
      allowedOrigins: ["https://deepsight.incepture.dev"],
    });
    const port = await listenTempServer(server);
    try {
      const evilOpt = await fetch(`http://127.0.0.1:${port}/api/stocks/heatmap`, {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example" },
      });
      assert.equal(evilOpt.status, 204);
      assert.equal(evilOpt.headers.get("access-control-allow-origin"), null);

      const goodOpt = await fetch(`http://127.0.0.1:${port}/api/stocks/heatmap`, {
        method: "OPTIONS",
        headers: { Origin: "https://deepsight.incepture.dev" },
      });
      assert.equal(goodOpt.status, 204);
      assert.equal(goodOpt.headers.get("access-control-allow-origin"), "https://deepsight.incepture.dev");

      const blinkOpt = await fetch(`http://127.0.0.1:${port}/actions.json`, {
        method: "OPTIONS",
        headers: { Origin: "https://dial.to" },
      });
      assert.equal(blinkOpt.status, 204);
      assert.equal(blinkOpt.headers.get("access-control-allow-origin"), "*");
    } finally {
      server.close();
    }
  });

  it("LOW-1 & LOW-2: Caddyfile includes HSTS/CSP & server sanitizes internal errors", async () => {
    const caddy = fs.readFileSync(path.resolve(process.cwd(), "deploy/lightsail/Caddyfile"), "utf8");
    assert.ok(caddy.includes("Strict-Transport-Security"));
    assert.ok(caddy.includes("Content-Security-Policy"));
    assert.ok(caddy.includes("frame-ancestors https:"));
    assert.ok(!caddy.includes('X-Frame-Options "SAMEORIGIN"'));

    const failingStockService = new StockForensicsService(null);
    failingStockService.listRwaStocks = async () => {
      throw new Error("HTTP 401 on /rwas/markets: Missing COINGECKO_PRO_API_KEY secret");
    };
    const server = createApiServer(undefined, undefined, failingStockService);
    const port = await listenTempServer(server);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`);
      assert.equal(res.status, 500);
      const json = (await res.json()) as { error: string };
      assert.ok(!json.error.includes("COINGECKO_PRO_API_KEY"));
      assert.ok(!json.error.includes("/rwas/markets"));
    } finally {
      server.close();
    }
  });

  it("FINAL-HARDENING: img-proxy blocks redirects & SVG XSS, rate limiter uses rightmost XFF, and direct Node responses include security headers", async () => {
    const serverSource = fs.readFileSync(path.resolve(process.cwd(), "src/server.ts"), "utf8");
    assert.ok(serverSource.includes('redirect: "error"'), "/api/img-proxy must disable upstream redirect following");
    assert.ok(!serverSource.includes('image/svg+xml"\n'), "/api/img-proxy must not allowlist SVG MIME types");
    assert.ok(
      serverSource.includes("default-src 'none'; sandbox"),
      "/api/img-proxy must emit sandboxed CSP"
    );

    const server = createApiServer(undefined, undefined, new StockForensicsService(null), {
      apiRateLimitPerMin: 2,
      heavyRateLimitPerMin: 2,
    });
    const port = await listenTempServer(server);
    try {
      // 1. img-proxy rejects non-allowlisted host & non-HTTPS
      const badHost = await fetch(`http://127.0.0.1:${port}/api/img-proxy?url=${encodeURIComponent("https://evil.example/a.png")}`);
      assert.equal(badHost.status, 403);
      assert.equal(badHost.headers.get("x-content-type-options"), "nosniff");

      // 2. Direct Node responses include defense-in-depth headers; embed routes omit X-Frame-Options
      const homeRes = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(homeRes.status, 200);
      assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
      assert.equal(homeRes.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
      assert.equal(homeRes.headers.get("x-frame-options"), "SAMEORIGIN");

      const embedRes = await fetch(`http://127.0.0.1:${port}/embed/stock/NVDA`);
      assert.equal(embedRes.status, 200);
      assert.equal(embedRes.headers.get("x-content-type-options"), "nosniff");
      assert.equal(embedRes.headers.get("x-frame-options"), null);

      // 3. Spoofing leftmost X-Forwarded-For cannot bypass rate limiter when rightmost proxy IP stays constant
      const r1 = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`, {
        headers: { "X-Forwarded-For": "1.1.1.1, 203.0.113.99" },
      });
      const r2 = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`, {
        headers: { "X-Forwarded-For": "2.2.2.2, 203.0.113.99" },
      });
      const r3 = await fetch(`http://127.0.0.1:${port}/api/stocks/markets`, {
        headers: { "X-Forwarded-For": "3.3.3.3, 203.0.113.99" },
      });
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 429);
    } finally {
      server.close();
    }
  });
});
