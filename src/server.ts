import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadLocalEnv } from "./env.js";
import { DeepsightAnalyzer } from "./liveAnalyzer.js";
import { isSnsDomain, resolveSnsDomain } from "./snsResolver.js";
import { StockForensicsService } from "./stockService.js";

loadLocalEnv();

const PORT = Number(process.env.PORT ?? "8787");
const analyzer = new DeepsightAnalyzer();

const STATIC_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
};

const SPA_ROUTES = new Set([
  "/",
  "/how-it-works",
  "/docs",
  "/app",
  "/app/stocks",
  "/app/session-xray",
  "/app/parity-radar",
  "/app/wallet-audit",
  "/app/wrapped",
  "/embed-widget",
  "/embed-demo",
  "/app/embed-demo",
]);

const STOCK_DETAIL_ROUTE_RE = /^\/app\/stocks\/[A-Za-z0-9._-]{1,80}$/;
const EMBED_STOCK_ROUTE_RE = /^\/embed\/stock\/[A-Za-z0-9._-]{1,80}$/;

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "public, max-age=30",
  });
  res.end(JSON.stringify(body));
}

function tryServeStatic(res: http.ServerResponse, pathname: string, publicDir: string): boolean {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const isSpaRoute =
    SPA_ROUTES.has(normalized) ||
    STOCK_DETAIL_ROUTE_RE.test(normalized) ||
    EMBED_STOCK_ROUTE_RE.test(normalized);
  const targetRel = isSpaRoute ? "index.html" : pathname.replace(/^\/+/, "");
  if (targetRel.includes("..")) return false;
  const fullPath = path.join(publicDir, targetRel);
  if (!fullPath.startsWith(publicDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mime = STATIC_MIME[ext] ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": mime,
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=60",
  });
  res.end(fs.readFileSync(fullPath));
  return true;
}

export function createApiServer(
  customAnalyzer = analyzer,
  publicDir = path.resolve(process.cwd(), "public"),
  customStockService?: StockForensicsService
): http.Server {
  const stockService =
    customStockService ?? new StockForensicsService(process.env.COINGECKO_PRO_API_KEY);

  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }

    if (req.method !== "GET" || !req.url) {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
    const pathname = url.pathname;

    try {
      if (pathname === "/actions.json") {
        sendJson(res, 200, {
          rules: [{ pathPattern: "/app/stocks/*", apiPath: "/api/actions/stock/*" }],
        });
        return;
      }

      if (pathname === "/api/health") {
        sendJson(res, 200, {
          status: "ok",
          product: "DeepSight Equities",
          attribution: "Data by CoinGecko API",
          liveProxyConfigured: stockService.isLiveConfigured,
        });
        return;
      }

      if (pathname === "/api/stocks/markets") {
        const markets = await stockService.listRwaStocks();
        sendJson(res, 200, { attribution: "Data by CoinGecko API", markets });
        return;
      }

      if (pathname === "/api/stocks/heatmap") {
        const rawTickers = url.searchParams.get("tickers");
        const tickers = rawTickers
          ? rawTickers.split(",").map((s) => s.trim()).filter(Boolean)
          : undefined;
        const stocks = await stockService.getHeatmapSummaries(tickers);
        sendJson(res, 200, {
          attribution: "Data by CoinGecko API",
          liveConfigured: stockService.isLiveConfigured,
          stocks,
        });
        return;
      }

      if (pathname === "/api/stocks/rwa-quoted-pools") {
        const pools = await stockService.getRwaStockQuotedPools();
        sendJson(res, 200, { attribution: "Data by CoinGecko API", pools });
        return;
      }

      const snsMatch = pathname.match(/^\/api\/sns\/resolve\/([A-Za-z0-9-]+\.(?:sol|sns))$/i);
      if (snsMatch) {
        const domain = snsMatch[1]!.toLowerCase();
        const address = await resolveSnsDomain(domain);
        if (!address) {
          sendJson(res, 404, { error: `SNS domain '${domain}' could not be resolved on Solana mainnet.` });
          return;
        }
        sendJson(res, 200, { domain, address });
        return;
      }

      const walletWrappedMatch = pathname.match(
        /^\/api\/stocks\/wallet\/(demo|[1-9A-HJ-NP-Za-km-z]{32,44}|[A-Za-z0-9-]+\.(?:sol|sns))\/wrapped$/i
      );
      if (walletWrappedMatch) {
        const rawTarget = walletWrappedMatch[1]!;
        const isDemo = rawTarget.toLowerCase() === "demo" || url.searchParams.get("demo") === "1";
        let resolvedAddress = isDemo ? "DemoSolanaEquityTrader2026111111111111111111" : rawTarget;
        let resolvedDomain: string | null = null;
        if (!isDemo && isSnsDomain(rawTarget)) {
          const owner = await resolveSnsDomain(rawTarget);
          if (!owner) {
            sendJson(res, 404, { error: `Could not resolve SNS domain '${rawTarget}'.` });
            return;
          }
          resolvedAddress = owner;
          resolvedDomain = rawTarget.toLowerCase();
        }
        const wrapped = await stockService.getWalletWrapped2026(resolvedAddress, {
          resolvedDomain,
          demo: isDemo,
        });
        sendJson(res, 200, wrapped);
        return;
      }

      const walletAuditMatch = pathname.match(
        /^\/api\/stocks\/wallet\/([1-9A-HJ-NP-Za-km-z]{32,44}|[A-Za-z0-9-]+\.(?:sol|sns))\/audit$/i
      );
      if (walletAuditMatch) {
        const rawTarget = walletAuditMatch[1]!;
        let resolvedAddress = rawTarget;
        let resolvedDomain: string | null = null;
        if (isSnsDomain(rawTarget)) {
          const owner = await resolveSnsDomain(rawTarget);
          if (!owner) {
            sendJson(res, 404, { error: `Could not resolve SNS domain '${rawTarget}'.` });
            return;
          }
          resolvedAddress = owner;
          resolvedDomain = rawTarget.toLowerCase();
        }
        const tickers = (
          url.searchParams.get("tickers") ?? "NVDA,TSLA,AAPL,SPY,QQQ,COIN,MSTR,MSFT,META,GOOGL"
        )
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const audit = await stockService.auditWalletEquities(resolvedAddress, tickers);
        sendJson(res, 200, resolvedDomain ? { ...audit, resolvedDomain } : audit);
        return;
      }

      const blinkMatch = pathname.match(/^\/api\/actions\/stock\/([A-Za-z0-9._-]{1,80})$/);
      if (blinkMatch) {
        const evaluation = await stockService.evaluateStock(blinkMatch[1]!);
        const rawProto = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0]?.trim();
        const proto = rawProto === "https" || rawProto === "http" ? `${rawProto}:` : url.protocol;
        const origin = `${proto}//${url.host}`;
        sendJson(res, 200, stockService.buildActionBlink(evaluation, origin));
        return;
      }

      const stockMatch = pathname.match(/^\/api\/stocks\/([A-Za-z0-9._-]{1,80})$/);
      if (stockMatch) {
        const evaluation = await stockService.evaluateStock(stockMatch[1]!);
        sendJson(res, 200, evaluation);
        return;
      }

      // Keep /api/specimens & /api/graph/live/:mint available for underlying SPL deep inspection
      if (pathname === "/api/specimens") {
        sendJson(res, 200, {
          attribution: "Data by CoinGecko API",
          specimens: customAnalyzer.listSpecimens(),
        });
        return;
      }

      const liveMatch = pathname.match(/^\/api\/graph\/live\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
      if (liveMatch) {
        const mint = liveMatch[1]!;
        const graph = await customAnalyzer.analyzeLiveMint(mint);
        sendJson(res, 200, graph);
        return;
      }

      if (tryServeStatic(res, pathname, publicDir)) {
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      const message = (err as Error).message || "Internal server error";
      const status = message.includes("Invalid Solana") ? 400 : 500;
      sendJson(res, status, { error: message });
    }
  });
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("/server.js") || process.argv[1].endsWith("\\server.js"));

const HOST = process.env.HOST ?? "0.0.0.0";

if (isDirectRun) {
  const server = createApiServer();
  server.listen(PORT, HOST, () => {
    console.log(
      `DeepSight Equities listening on http://${HOST}:${PORT} (Data by CoinGecko API)`
    );
  });
}
