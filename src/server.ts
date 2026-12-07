import http from "node:http";
import { loadLocalEnv } from "./env.js";
import { DeepsightAnalyzer } from "./liveAnalyzer.js";

loadLocalEnv();

const PORT = Number(process.env.PORT ?? "8787");
const analyzer = new DeepsightAnalyzer();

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

export function createApiServer(customAnalyzer = analyzer): http.Server {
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

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      const message = (err as Error).message || "Internal server error";
      const status = message.includes("Invalid Solana") ? 400 : 500;
      sendJson(res, status, { error: message });
    }
  });
}

// Start listening when invoked directly
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("/server.js") || process.argv[1].endsWith("\\server.js"));

if (isDirectRun) {
  const server = createApiServer();
  server.listen(PORT, () => {
    console.log(`Deepsight API listening on http://localhost:${PORT} (Data by CoinGecko API)`);
  });
}
