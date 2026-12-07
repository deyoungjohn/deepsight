import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadLocalEnv } from "./env.js";
import { DeepsightAnalyzer } from "./liveAnalyzer.js";
import {
  MemeExplorerService,
  parseExplorerWindow,
  type ExplorerSort,
  type ExplorerSortDir,
  type ExplorerTab,
} from "./memeExplorer.js";

loadLocalEnv();

const PORT = Number(process.env.PORT ?? "8787");
const analyzer = new DeepsightAnalyzer();

const STATIC_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const SPA_ROUTES = new Set([
  "/",
  "/how-it-works",
  "/docs",
  "/app",
  "/app/overview",
  "/app/tokens",
  "/app/explorer",
  "/app/wash-xray",
  "/app/lp-monitor",
  "/app/specimens",
]);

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

const BUBBLE_TOKEN_ROUTE_RE = /^\/app\/bubble\/[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function tryServeStatic(res: http.ServerResponse, pathname: string, publicDir: string): boolean {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const isSpaRoute = SPA_ROUTES.has(normalized) || BUBBLE_TOKEN_ROUTE_RE.test(normalized);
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

function parseOptionalNumber(raw: string | null): number {
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function createApiServer(
  customAnalyzer = analyzer,
  publicDir = path.resolve(process.cwd(), "public")
): http.Server {
  const memeExplorer = new MemeExplorerService(customAnalyzer);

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
      if (pathname === "/api/health") {
        sendJson(res, 200, {
          status: "ok",
          attribution: "Data by CoinGecko API",
          specimensAvailable: customAnalyzer.listSpecimens().length,
          liveProxyConfigured: Boolean(
            process.env.COINGECKO_PRO_API_KEY &&
              process.env.COINGECKO_PRO_API_KEY !== "your_analyst_api_key_here"
          ),
        });
        return;
      }

      if (pathname === "/api/specimens") {
        sendJson(res, 200, {
          attribution: "Data by CoinGecko API",
          specimens: customAnalyzer.listSpecimens(),
        });
        return;
      }

      if (pathname === "/api/explorer/tokens") {
        const rawTab = url.searchParams.get("tab");
        const tab: ExplorerTab =
          rawTab === "top" || rawTab === "og_memes" || rawTab === "latest" || rawTab === "all" || rawTab === "og"
            ? rawTab
            : "top";
        const rawSort = url.searchParams.get("sort");
        const sort: ExplorerSort | undefined =
          rawSort === "mcap" ||
          rawSort === "volume" ||
          rawSort === "liquidity" ||
          rawSort === "change" ||
          rawSort === "age" ||
          rawSort === "activity"
            ? rawSort
            : undefined;
        const result = await memeExplorer.getTokens({
          tab,
          window: parseExplorerWindow(url.searchParams.get("window")),
          q: url.searchParams.get("q") ?? "",
          minMcap: parseOptionalNumber(url.searchParams.get("minMcap")),
          minLiquidity: parseOptionalNumber(url.searchParams.get("minLiquidity")),
          minVolume: parseOptionalNumber(url.searchParams.get("minVolume")),
          minAgeHours: parseOptionalNumber(url.searchParams.get("minAgeHours")),
          sort,
          sortDir: (url.searchParams.get("sortDir") === "asc" || url.searchParams.get("sortDir") === "desc"
            ? url.searchParams.get("sortDir")
            : undefined) as ExplorerSortDir | undefined,
          limit: parseOptionalNumber(url.searchParams.get("limit")) || 100,
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === "/api/explorer/traders") {
        const result = memeExplorer.getTopTraders(
          parseExplorerWindow(url.searchParams.get("window")),
          url.searchParams.get("q") ?? ""
        );
        sendJson(res, 200, result);
        return;
      }

      const specimenMatch = pathname.match(/^\/api\/graph\/specimen\/([a-z0-9-]+)$/);
      if (specimenMatch) {
        const slug = specimenMatch[1]!;
        const graph = customAnalyzer.getSpecimenGraph(slug);
        if (!graph) {
          sendJson(res, 404, { error: `Unknown specimen: ${slug}` });
          return;
        }
        sendJson(res, 200, graph);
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

if (isDirectRun) {
  const server = createApiServer();
  server.listen(PORT, () => {
    console.log(`Deepsight app listening on http://localhost:${PORT} (Data by CoinGecko API)`);
  });
}
