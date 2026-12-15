import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadLocalEnv } from "./env.js";
import { DeepsightAnalyzer } from "./liveAnalyzer.js";
import { isSnsDomain, resolveSnsDomain } from "./snsResolver.js";
import { buildUnsignedSolanaMemoTransaction, fetchSolanaRecentBlockhash } from "./solanaBlinkTx.js";
import { StockForensicsService } from "./stockService.js";

loadLocalEnv();

const PORT = Number(process.env.PORT ?? "8787");
const PUBLIC_ORIGIN = (process.env.PUBLIC_ORIGIN ?? "https://deepsight.incepture.dev").replace(/\/+$/, "");
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS ?? "https://deepsight.incepture.dev,http://localhost:8787,http://127.0.0.1:8787")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
);

const MAX_TICKERS_PER_REQUEST = 15;
const TICKER_RE = /^[A-Za-z0-9._-]{1,32}$/;

const analyzer = new DeepsightAnalyzer();

const STATIC_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".mp3": "audio/mpeg",
};

const SPA_ROUTES = new Set([
  "/",
  "/how-it-works",
  "/docs",
  "/app",
  "/app/stocks",
  "/app/session-radar",
  "/app/parity-radar",
  "/app/wallet-audit",
  "/app/wrapped",
  "/embed-widget",
  "/embed-demo",
  "/app/embed-demo",
]);

const STOCK_DETAIL_ROUTE_RE = /^\/app\/stocks\/[A-Za-z0-9._-]{1,80}$/;
const EMBED_STOCK_ROUTE_RE = /^\/embed\/stock\/[A-Za-z0-9._-]{1,80}$/;
const BLINK_STOCK_ROUTE_RE = /^\/blink\/stock\/[A-Za-z0-9._-]{1,80}$/;

export function parseTickersParam(raw: string | null): string[] | undefined {
  if (!raw) return undefined;
  const unique = new Set<string>();
  for (const part of raw.split(",")) {
    const cleaned = part.trim().toUpperCase();
    if (cleaned && TICKER_RE.test(cleaned)) {
      unique.add(cleaned);
      if (unique.size >= MAX_TICKERS_PER_REQUEST) break;
    }
  }
  return unique.size > 0 ? [...unique] : undefined;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxTrackedKeys: number;

  constructor(maxRequests: number, windowMs = 60_000, maxTrackedKeys = 2_000) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(1_000, windowMs);
    this.maxTrackedKeys = Math.max(10, maxTrackedKeys);
  }

  check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.delete(key);
      this.buckets.set(key, recent);
      return { allowed: false, retryAfterSec };
    }

    recent.push(now);
    if (this.buckets.has(key)) {
      this.buckets.delete(key);
    } else if (this.buckets.size >= this.maxTrackedKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }
    this.buckets.set(key, recent);
    return { allowed: true, retryAfterSec: 0 };
  }
}

const ALLOWED_PROXY_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const BASE_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function getClientIp(req: http.IncomingMessage): string {
  if (process.env.TRUST_PROXY !== "0") {
    const xff = req.headers["x-forwarded-for"];
    const raw = Array.isArray(xff) ? xff[xff.length - 1] : xff;
    if (raw) {
      // Use the rightmost entry appended by the trusted reverse proxy (e.g. Caddy)
      // rather than the attacker-controllable leftmost entry.
      const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
      const proxyAppended = parts[parts.length - 1];
      if (proxyAppended && proxyAppended.length <= 64) return proxyAppended;
    }
  }
  return req.socket?.remoteAddress || "unknown";
}

function isPublicBlinkPath(pathname: string): boolean {
  return pathname === "/actions.json" || pathname.startsWith("/api/actions/stock/");
}

function isHeavyApiPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/graph/live/") ||
    /^\/api\/stocks\/wallet\/[^/]+\/(?:wrapped|audit(?:\/risk)?)$/i.test(pathname)
  );
}

function corsHeadersFor(
  req: http.IncomingMessage,
  allowPublicBlink = false,
  allowedOrigins: Set<string> = ALLOWED_ORIGINS
): Record<string, string> {
  if (allowPublicBlink) {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
      "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
      "X-Action-Version": "2.2.1",
      "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
    };
  }
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      Vary: "Origin",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
  }
  return {};
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
  req: http.IncomingMessage,
  opts?: {
    allowPublicBlink?: boolean;
    cacheControl?: string;
    extraHeaders?: Record<string, string>;
    allowedOrigins?: Set<string>;
  }
): void {
  const cacheControl =
    opts?.cacheControl ?? (status >= 200 && status < 300 ? "public, max-age=30" : "no-store");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...BASE_SECURITY_HEADERS,
    ...corsHeadersFor(req, opts?.allowPublicBlink ?? false, opts?.allowedOrigins),
    "Cache-Control": cacheControl,
    ...(opts?.extraHeaders ?? {}),
  });
  res.end(JSON.stringify(body));
}

function tryServeStatic(res: http.ServerResponse, pathname: string, publicDir: string): boolean {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const isSpaRoute =
    SPA_ROUTES.has(normalized) ||
    STOCK_DETAIL_ROUTE_RE.test(normalized) ||
    EMBED_STOCK_ROUTE_RE.test(normalized) ||
    BLINK_STOCK_ROUTE_RE.test(normalized);
  const targetRel = isSpaRoute ? "index.html" : pathname.replace(/^\/+/, "");
  if (!targetRel || targetRel.includes("..") || targetRel.includes("\0")) return false;

  let resolvedPublic: string;
  let realTarget: string;
  try {
    resolvedPublic = fs.realpathSync(publicDir);
    const candidate = path.resolve(resolvedPublic, targetRel);
    if (!candidate.startsWith(resolvedPublic + path.sep) || !fs.existsSync(candidate)) {
      return false;
    }
    realTarget = fs.realpathSync(candidate);
    if (!realTarget.startsWith(resolvedPublic + path.sep) || fs.statSync(realTarget).isDirectory()) {
      return false;
    }
  } catch {
    return false;
  }

  const ext = path.extname(realTarget).toLowerCase();
  const mime = STATIC_MIME[ext] ?? "application/octet-stream";
  const isEmbedRoute = EMBED_STOCK_ROUTE_RE.test(normalized);
  res.writeHead(200, {
    "Content-Type": mime,
    ...BASE_SECURITY_HEADERS,
    ...(ext === ".html" && !isEmbedRoute ? { "X-Frame-Options": "SAMEORIGIN" } : {}),
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=60",
  });
  res.end(fs.readFileSync(realTarget));
  return true;
}

export interface ApiServerOptions {
  apiRateLimitPerMin?: number;
  heavyRateLimitPerMin?: number;
  allowedOrigins?: string[];
  publicOrigin?: string;
}

export function createApiServer(
  customAnalyzer = analyzer,
  publicDir = path.resolve(process.cwd(), "public"),
  customStockService?: StockForensicsService,
  options?: ApiServerOptions
): http.Server {
  const stockService =
    customStockService ?? new StockForensicsService(process.env.COINGECKO_PRO_API_KEY);
  const apiLimit = options?.apiRateLimitPerMin ?? Number(process.env.RATE_LIMIT_API_PER_MIN ?? "60");
  const heavyLimit = options?.heavyRateLimitPerMin ?? Number(process.env.RATE_LIMIT_HEAVY_PER_MIN ?? "15");
  const allowedOrigins = options?.allowedOrigins
    ? new Set(options.allowedOrigins)
    : ALLOWED_ORIGINS;
  const publicOrigin = (options?.publicOrigin ?? PUBLIC_ORIGIN).replace(/\/+$/, "");

  const apiLimiter = new SlidingWindowRateLimiter(apiLimit, 60_000);
  const heavyLimiter = new SlidingWindowRateLimiter(heavyLimit, 60_000);

  return http.createServer(async (req, res) => {
    let url: URL;
    try {
      // Parse against a fixed internal base so untrusted Host headers cannot crash URL parsing
      url = new URL(req.url ?? "/", "http://deepsight.internal");
    } catch {
      sendJson(res, 400, { error: "Invalid request URL" }, req, { allowedOrigins });
      return;
    }
    const pathname = url.pathname;
    const allowPublicBlink = isPublicBlinkPath(pathname);

    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeadersFor(req, allowPublicBlink, allowedOrigins));
      res.end();
      return;
    }

    const isBlinkPost = req.method === "POST" && pathname.startsWith("/api/actions/stock/");
    if ((req.method !== "GET" && !isBlinkPost) || !req.url) {
      sendJson(res, 405, { error: "Method not allowed" }, req, { allowPublicBlink, allowedOrigins });
      return;
    }

    // Per-IP sliding-window rate limiting on paid-API proxy endpoints
    if (pathname.startsWith("/api/") && pathname !== "/api/health") {
      const clientIp = getClientIp(req);
      const generalCheck = apiLimiter.check(clientIp);
      if (!generalCheck.allowed) {
        sendJson(
          res,
          429,
          { error: "Too many requests. Please try again shortly." },
          req,
          {
            allowPublicBlink,
            allowedOrigins,
            extraHeaders: { "Retry-After": String(generalCheck.retryAfterSec) },
          }
        );
        return;
      }
      if (isHeavyApiPath(pathname)) {
        const heavyCheck = heavyLimiter.check(clientIp);
        if (!heavyCheck.allowed) {
          sendJson(
            res,
            429,
            { error: "Too many requests for this analysis endpoint. Please try again shortly." },
            req,
            {
              allowPublicBlink,
              allowedOrigins,
              extraHeaders: { "Retry-After": String(heavyCheck.retryAfterSec) },
            }
          );
          return;
        }
      }
    }

    try {
      if (pathname === "/actions.json") {
        sendJson(
          res,
          200,
          { rules: [
            { pathPattern: "/blink/stock/*", apiPath: "/api/actions/stock/*" },
            { pathPattern: "/app/stocks/*", apiPath: "/api/actions/stock/*" },
          ] },
          req,
          { allowPublicBlink: true, allowedOrigins }
        );
        return;
      }

      if (pathname === "/api/health") {
        sendJson(
          res,
          200,
          {
            status: "ok",
            product: "DeepSight Equities",
            attribution: "Data by CoinGecko API",
            liveProxyConfigured: stockService.isLiveConfigured,
          },
          req,
          { allowedOrigins }
        );
        return;
      }

      if (pathname === "/api/img-proxy") {
        const rawUrl = url.searchParams.get("url") || "";
        let parsedImg: URL;
        try {
          parsedImg = new URL(rawUrl);
        } catch {
          sendJson(res, 400, { error: "Invalid image URL" }, req, { allowedOrigins });
          return;
        }
        const allowedHosts = new Set(["coin-images.coingecko.com", "assets.coingecko.com"]);
        if (parsedImg.protocol !== "https:" || !allowedHosts.has(parsedImg.hostname.toLowerCase())) {
          sendJson(res, 403, { error: "Image host not allowlisted" }, req, { allowedOrigins });
          return;
        }
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 4000);
          const upstream = await fetch(parsedImg.toString(), {
            signal: ctrl.signal,
            redirect: "error",
            headers: { Accept: "image/png,image/jpeg,image/webp,image/gif,image/avif" },
          });
          clearTimeout(timer);
          if (!upstream.ok) {
            res.writeHead(404, BASE_SECURITY_HEADERS);
            res.end();
            return;
          }
          const rawCt = (upstream.headers.get("content-type") || "").split(";")[0]?.trim().toLowerCase() || "";
          if (!ALLOWED_PROXY_IMAGE_MIMES.has(rawCt)) {
            res.writeHead(415, BASE_SECURITY_HEADERS);
            res.end();
            return;
          }
          const buf = Buffer.from(await upstream.arrayBuffer());
          if (buf.length > 512 * 1024) {
            res.writeHead(413, BASE_SECURITY_HEADERS);
            res.end();
            return;
          }
          res.writeHead(200, {
            "Content-Type": rawCt,
            "Cache-Control": "public, max-age=86400",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            ...BASE_SECURITY_HEADERS,
          });
          res.end(buf);
        } catch {
          res.writeHead(502);
          res.end();
        }
        return;
      }

      if (pathname === "/api/stocks/markets") {
        const markets = await stockService.listRwaStocks();
        sendJson(res, 200, { attribution: "Data by CoinGecko API", markets }, req, { allowedOrigins });
        return;
      }

      if (pathname === "/api/stocks/heatmap") {
        const tickers = parseTickersParam(url.searchParams.get("tickers"));
        const stocks = await stockService.getHeatmapSummaries(tickers);
        sendJson(
          res,
          200,
          {
            attribution: "Data by CoinGecko API",
            liveConfigured: stockService.isLiveConfigured,
            stocks,
          },
          req,
          { allowedOrigins }
        );
        return;
      }

      const stockNewsMatch = pathname.match(/^\/api\/stocks\/([A-Za-z0-9._-]{1,24})\/news$/);
      if (stockNewsMatch) {
        const items = await stockService.getTickerNews(stockNewsMatch[1]!);
        sendJson(res, 200, { attribution: "Data by CoinGecko API", items }, req, { allowedOrigins });
        return;
      }

      if (pathname === "/api/stocks/rwa-quoted-pools") {
        const pools = await stockService.getRwaStockQuotedPools();
        sendJson(res, 200, { attribution: "Data by CoinGecko API", pools }, req, { allowedOrigins });
        return;
      }

      const snsMatch = pathname.match(/^\/api\/sns\/resolve\/([A-Za-z0-9-]+\.(?:sol|sns))$/i);
      if (snsMatch) {
        const domain = snsMatch[1]!.toLowerCase();
        const address = await resolveSnsDomain(domain);
        if (!address) {
          sendJson(
            res,
            404,
            { error: `SNS domain '${domain}' could not be resolved on Solana mainnet.` },
            req,
            { allowedOrigins }
          );
          return;
        }
        sendJson(res, 200, { domain, address }, req, { allowedOrigins });
        return;
      }

      if (pathname === "/api/stocks/wrapped/whales") {
        const whales = await stockService.getFeaturedWrappedWhales();
        sendJson(
          res,
          200,
          { attribution: "Data by CoinGecko API", whales },
          req,
          { allowedOrigins }
        );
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
            sendJson(res, 404, { error: `Could not resolve SNS domain '${rawTarget}'.` }, req, { allowedOrigins });
            return;
          }
          resolvedAddress = owner;
          resolvedDomain = rawTarget.toLowerCase();
        }
        const wrapped = await stockService.getWalletWrapped2026(resolvedAddress, {
          resolvedDomain,
          demo: isDemo,
        });
        sendJson(res, 200, wrapped, req, { allowedOrigins });
        return;
      }

      const walletAuditStageMatch = pathname.match(
        /^\/api\/stocks\/wallet\/([1-9A-HJ-NP-Za-km-z]{32,44}|[A-Za-z0-9-]+\.(?:sol|sns))\/audit\/(core|risk|activity)$/i
      );
      if (walletAuditStageMatch) {
        const rawTarget = walletAuditStageMatch[1]!;
        const stage = walletAuditStageMatch[2]!.toLowerCase();
        let resolvedAddress = rawTarget;
        let resolvedDomain: string | null = null;
        if (isSnsDomain(rawTarget)) {
          const owner = await resolveSnsDomain(rawTarget);
          if (!owner) {
            sendJson(res, 404, { error: `Could not resolve SNS domain '${rawTarget}'.` }, req, { allowedOrigins });
            return;
          }
          resolvedAddress = owner;
          resolvedDomain = rawTarget.toLowerCase();
        }
        if (stage === "core") {
          const core = await stockService.auditWalletCore(resolvedAddress, resolvedDomain);
          sendJson(res, 200, core, req, { allowedOrigins });
          return;
        }
        if (stage === "risk") {
          const tickers = parseTickersParam(url.searchParams.get("tickers"));
          const risk = await stockService.auditWalletRisk(resolvedAddress, tickers);
          sendJson(res, 200, risk, req, { allowedOrigins });
          return;
        }
        const activity = await stockService.auditWalletActivity(resolvedAddress);
        sendJson(res, 200, activity, req, { allowedOrigins });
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
            sendJson(res, 404, { error: `Could not resolve SNS domain '${rawTarget}'.` }, req, { allowedOrigins });
            return;
          }
          resolvedAddress = owner;
          resolvedDomain = rawTarget.toLowerCase();
        }
        const tickers =
          parseTickersParam(url.searchParams.get("tickers")) ?? [
            "NVDA",
            "TSLA",
            "AAPL",
            "SPY",
            "QQQ",
            "COIN",
            "MSTR",
            "MSFT",
            "META",
            "GOOGL",
          ];
        const audit = await stockService.auditWalletEquities(resolvedAddress, tickers);
        sendJson(res, 200, resolvedDomain ? { ...audit, resolvedDomain } : audit, req, { allowedOrigins });
        return;
      }

      const blinkMatch = pathname.match(/^\/api\/actions\/stock\/([A-Za-z0-9._-]{1,80})$/);
      if (blinkMatch) {
        const evaluation = await stockService.evaluateStock(blinkMatch[1]!);
        if (req.method === "POST") {
          const actionMode = url.searchParams.get("action") || "memo";
          if (actionMode === "open") {
            sendJson(
              res,
              200,
              {
                type: "external-link",
                externalLink: `${publicOrigin}/app/stocks/${encodeURIComponent(evaluation.underlyingSymbol)}`,
              },
              req,
              { allowPublicBlink: true, allowedOrigins, cacheControl: "no-store" }
            );
            return;
          }
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          for await (const chunk of req) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.length;
            if (totalBytes > 16_384) {
              sendJson(res, 413, { message: "Request body too large" }, req, {
                allowPublicBlink: true,
                allowedOrigins,
                cacheControl: "no-store",
              });
              return;
            }
            chunks.push(buf);
          }
          let account = "";
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { account?: unknown };
            account = typeof parsed.account === "string" ? parsed.account.trim() : "";
          } catch {
            account = "";
          }
          if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(account)) {
            sendJson(
              res,
              400,
              { message: "Invalid or missing Solana wallet 'account' in Blink POST body." },
              req,
              { allowPublicBlink: true, allowedOrigins, cacheControl: "no-store" }
            );
            return;
          }
          const blockhash = await fetchSolanaRecentBlockhash().catch(
            () => "11111111111111111111111111111111"
          );
          const priceStr =
            evaluation.lens3.parity.medianPriceUsd > 0
              ? `$${evaluation.lens3.parity.medianPriceUsd.toFixed(2)}`
              : "N/A";
          const memo = `DeepSight Equities | ${evaluation.underlyingSymbol} ${priceStr} | Spread ${evaluation.lens3.parity.maxSpreadBps}bps | Reserve $${Math.round(evaluation.lens3.totalSolanaReserveUsd)} | Data by CoinGecko API`;
          const transaction = buildUnsignedSolanaMemoTransaction(account, blockhash, memo);
          sendJson(
            res,
            200,
            {
              type: "transaction",
              transaction,
              message: `Verified ${evaluation.underlyingSymbol} microstructure snapshot (${priceStr}, ${evaluation.lens3.parity.maxSpreadBps} bps spread) ready to sign on Solana.`,
            },
            req,
            { allowPublicBlink: true, allowedOrigins, cacheControl: "no-store" }
          );
          return;
        }
        sendJson(res, 200, stockService.buildActionBlink(evaluation, publicOrigin), req, {
          allowPublicBlink: true,
          allowedOrigins,
        });
        return;
      }

      const stockMatch = pathname.match(/^\/api\/stocks\/([A-Za-z0-9._-]{1,80})$/);
      if (stockMatch) {
        const evaluation = await stockService.evaluateStock(stockMatch[1]!);
        sendJson(res, 200, evaluation, req, { allowedOrigins });
        return;
      }

      // Keep /api/specimens & /api/graph/live/:mint available for underlying SPL deep inspection
      if (pathname === "/api/specimens") {
        sendJson(
          res,
          200,
          {
            attribution: "Data by CoinGecko API",
            specimens: customAnalyzer.listSpecimens(),
          },
          req,
          { allowedOrigins }
        );
        return;
      }

      const liveMatch = pathname.match(/^\/api\/graph\/live\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
      if (liveMatch) {
        const mint = liveMatch[1]!;
        const graph = await customAnalyzer.analyzeLiveMint(mint);
        sendJson(res, 200, graph, req, { allowedOrigins });
        return;
      }

      if (tryServeStatic(res, pathname, publicDir)) {
        return;
      }

      sendJson(res, 404, { error: "Not found" }, req, { allowedOrigins });
    } catch (err) {
      const message = (err as Error).message || "Internal server error";
      const isBadInput = message.includes("Invalid Solana") || message.includes("Invalid ");
      console.error("[DeepSight API Error]", err);
      sendJson(
        res,
        isBadInput ? 400 : 500,
        {
          error: isBadInput
            ? "Invalid request parameter"
            : "Upstream market data temporarily unavailable",
        },
        req,
        { allowedOrigins }
      );
    }
  });
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("/server.js") || process.argv[1].endsWith("\\server.js"));

const HOST = process.env.HOST ?? "127.0.0.1";
export const CACHE_WARMER_INTERVAL_MS = 4 * 60_000;

if (isDirectRun) {
  const liveStockService = new StockForensicsService(process.env.COINGECKO_PRO_API_KEY);
  const server = createApiServer(analyzer, path.resolve(process.cwd(), "public"), liveStockService);
  server.listen(PORT, HOST, () => {
    console.log(
      `DeepSight Equities listening on http://${HOST}:${PORT} (Data by CoinGecko API)`
    );
    if (liveStockService.isLiveConfigured) {
      setTimeout(() => {
        void liveStockService
          .warmTopTickersCache()
          .then(() => liveStockService.getFeaturedWrappedWhales().catch(() => {}));
      }, 500).unref();
      setInterval(() => {
        void liveStockService
          .warmTopTickersCache()
          .then(() => liveStockService.getFeaturedWrappedWhales().catch(() => {}));
      }, CACHE_WARMER_INTERVAL_MS).unref();
    }
  });
}
