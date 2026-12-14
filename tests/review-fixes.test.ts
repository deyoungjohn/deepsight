import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildBasisHistory30d, computeChainFragmentation, computeCrossIssuerParity, computeExitSlippageTiers, computeWrapperVelocities, findLastRegularClosePrice, scoreStockLens3 } from "../src/stockScoring.js";
import { EVAL_CACHE_TTL_MS, formatTickerSymbol, isExcludedInfraWallet } from "../src/stockService.js";
import { CACHE_WARMER_INTERVAL_MS } from "../src/server.js";

test("findLastRegularClosePrice skips same-day ET ticks during active US_RTH to prevent 0 bps self-comparison", () => {
  // Wednesday Dec 9, 2026 15:30 ET (20:30 UTC) — prior day regular close
  const prevCloseTs = Date.UTC(2026, 11, 9, 20, 30, 0);
  // Thursday Dec 10, 2026 11:00 ET (16:00 UTC) — same-day active RTH tick
  const todayTickTs = Date.UTC(2026, 11, 10, 16, 0, 0);
  // Current evaluation time: Thursday Dec 10, 2026 11:15 ET (16:15 UTC)
  const nowMs = Date.UTC(2026, 11, 10, 16, 15, 0);

  const refClose = findLastRegularClosePrice(
    [
      [prevCloseTs, 140.5],
      [todayTickTs, 144.2],
    ],
    nowMs
  );
  assert.equal(refClose, 140.5, "Should anchor against previous regular-session close, not today's live tick");
});

test("isExcludedInfraWallet filters bot/MEV market makers like AgmL...zN51 ($150M PnL, 1.29M trades)", () => {
  assert.equal(
    isExcludedInfraWallet("AgmLJBMDCqWynYnNqSp4vbozN51", 150_000_000, {
      tradeCount: 1_290_000,
    }),
    true
  );
  assert.equal(
    isExcludedInfraWallet("SomeRouterBotWallet111111111111111111111111", 500_000, {
      totalTokensTraded: 900,
    }),
    true
  );
  assert.equal(
    isExcludedInfraWallet("SomeTaggedMevBot11111111111111111111111111", 100_000, {
      label: "Wintermute Market Maker",
    }),
    true
  );
  assert.equal(
    isExcludedInfraWallet("m7VmSjdSN6isudY6PVRa7GuZbG8rPBpB2X2DGHR5awz", 1_640_000, {
      totalTokensTraded: 39,
      tradeCount: 240,
    }),
    false,
    "Genuine human whale ($1.64M PnL, 39 tokens, 240 trades) should remain eligible"
  );
});

test("optimized public/deepsight.svg stays lightweight (< 32KB)", () => {
  const svgPath = path.resolve(process.cwd(), "public", "deepsight.svg");
  const stat = fs.statSync(svgPath);
  assert.ok(stat.size < 32_768, `Expected public/deepsight.svg < 32KB, got ${stat.size} bytes`);
});

test("frontend UI review invariants hold in public/app.js", () => {
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("const getTierSlice = () =>"), "getTierSlice must be defined in heatmap scope for Share PNG");
  assert.ok(appJs.includes("const getWeight = (item) =>"), "getWeight must be defined in heatmap scope for Share PNG");
  assert.ok(!appJs.includes("Basis Heatmap"), "Honest label: Basis Heatmap should be renamed to Equities Heatmap");
  assert.ok(!appJs.includes(">100 bps<"), "Landing page must not hardcode fake 100 bps");
  assert.ok(!appJs.includes(">+195 bps<"), "Landing page must not hardcode fake +195 bps");
  assert.ok(appJs.includes("deepsight:theme-change"), "Theme toggle must sync labels via deepsight:theme-change");
  assert.ok(!appJs.includes('class="public-page"'), "/embed-widget should use public-shell, not undefined public-page");
});

test("StockForensicsService preview markets include 7d sparklines and Wrapped Bento poster presets exist", async () => {
  const { StockForensicsService } = await import("../src/stockService.js");
  const svc = new StockForensicsService(null);
  const markets = await svc.listRwaStocks();
  assert.ok(markets.length >= 10, "Should return curated preview markets");
  for (const m of markets) {
    assert.ok(Array.isArray(m.sparkline7d) && m.sparkline7d.length >= 10, `${m.symbol} must include 7d sparkline points`);
  }

  const posterJs = fs.readFileSync(path.resolve(process.cwd(), "public", "wrapped-poster.js"), "utf8");
  assert.ok(posterJs.includes("1080×1920") && posterJs.includes("1080×1080") && posterJs.includes("1440×1080"), "Poster modal must offer Story, Square, and Wide presets");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("wrapped-controls-top") && appJs.includes("wrapped-controls-bottom"), "Wrapped controls must use 1/3 top + 1/2 bottom grid");
  assert.ok(appJs.includes("openWrappedSaveImageModal(data)"), "Wrapped PNG button must open Bento Save Image modal");
});

test("Wrapped v3 backend analytics and 4x5 poster templates are wired", async () => {
  const { StockForensicsService } = await import("../src/stockService.js");
  const svc = new StockForensicsService(null);
  const demo = await svc.getWalletWrapped2026("demo", { demo: true });
  assert.ok((demo.longestStreakDays ?? 0) > 0, "Demo wrapped must include longestStreakDays");
  assert.ok(Boolean(demo.peakMonthLabel), "Demo wrapped must include peakMonthLabel");
  assert.ok(Boolean(demo.peakDayOfWeek), "Demo wrapped must include peakDayOfWeek");
  assert.ok(Array.isArray(demo.topFiveStocks) && demo.topFiveStocks.length === 5, "Demo wrapped must include topFiveStocks");

  const posterJs = fs.readFileSync(path.resolve(process.cwd(), "public", "wrapped-poster.js"), "utf8");
  for (const tpl of ["bento", "ticket", "headline", "profile"]) {
    assert.ok(posterJs.includes(`id: "${tpl}"`), `Poster studio must include ${tpl} template`);
  }
  const videoJs = fs.readFileSync(path.resolve(process.cwd(), "public", "wrapped-video.js"), "utf8");
  assert.ok(videoJs.includes("Your top 5 convictions.") && videoJs.includes("Consistency is key."), "Wrapped video must include sharp kinetic storytelling copy");
  assert.ok(videoJs.includes("drawSlide5InvestingJourney") && videoJs.includes("10500"), "Wrapped video must restore full 10.5s investing journey as Frame 6");
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("Data by CoinGecko API, curated by DeepSight.") && !appJs.includes("#Solana #DeepSight"), "Share to X copy must omit hashtags and credit CoinGecko API + DeepSight");
});

test("Wallet Audit uses horizontal tabs, chevron-folded Drift/Exit Impact/Status, pagination, and Wrapped poster uses square blocks + green/red PnL line", () => {
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes('id: "wallet-audit-tabs"'), "Wallet audit must render horizontal tabs");
  assert.ok(appJs.includes('{ label: "Drift", foldAlways: true }'), "Spread/Drift must be renamed to Drift and folded into chevron");
  assert.ok(appJs.includes('{ label: "Exit Impact", foldAlways: true }'), "Exit Impact must be folded into chevron");
  assert.ok(appJs.includes('{ label: "Status", foldAlways: true }'), "Status must be folded into chevron");
  assert.ok(appJs.includes('id: "wallet-holdings-pager"'), "Audited Equity Holdings table must be paginated");

  const videoJs = fs.readFileSync(path.resolve(process.cwd(), "public", "wrapped-video.js"), "utf8");
  assert.ok(videoJs.includes("endOfSlide: true") && videoJs.includes("endOfSlide: false"), "Prev must target slide end and Next must target slide start");

  const posterJs = fs.readFileSync(path.resolve(process.cwd(), "public", "wrapped-poster.js"), "utf8");
  assert.ok(posterJs.includes("cellSize, cellSize") && posterJs.includes('isUp ? "#22C55E" : "#EF4444"'), "Poster matrix must draw square blocks and green/red gradient PnL segments");
});

test("Review #2: US_RTH suppresses offHoursDriftBps and prevents false SEVERE depeg on normal intraday moves", () => {
  const wrappers = [
    {
      rwaId: "nvidia-xstock", coinId: "nvidia-xstock",
      underlyingSymbol: "NVDA",
      underlyingName: "NVIDIA Corp",
      tokenSymbol: "NVDAX",
      tokenName: "NVIDIA xStock",
      issuer: "Backed (xStocks)",
      mint: "mintA",
      priceUsd: 136.0,
      priceChange24hPct: -3.5,
      volume24hUsd: 500_000,
      marketCapUsd: 25_000_000,
      topPools: [{ poolAddress: "p1", dexId: "raydium", name: "NVDAX/USDC", baseSymbol: "NVDAX", quoteSymbol: "USDC", reserveUsd: 2_000_000, volume24hUsd: 500_000, priceUsd: 136.0, supportsLiquidityEvents: false, poolCreatedAt: null }],
    },
    {
      rwaId: "nvidia-ondo", coinId: "nvidia-ondo",
      underlyingSymbol: "NVDA",
      underlyingName: "NVIDIA Corp",
      tokenSymbol: "NVDAON",
      tokenName: "NVIDIA Ondo",
      issuer: "Ondo Global Markets",
      mint: "mintB",
      priceUsd: 136.28,
      priceChange24hPct: -3.4,
      volume24hUsd: 400_000,
      marketCapUsd: 18_000_000,
      topPools: [{ poolAddress: "p2", dexId: "orca", name: "NVDAON/USDC", baseSymbol: "NVDAON", quoteSymbol: "USDC", reserveUsd: 1_500_000, volume24hUsd: 400_000, priceUsd: 136.28, supportsLiquidityEvents: false, poolCreatedAt: null }],
    },
  ];
  const rthParity = computeCrossIssuerParity("NVDA", wrappers, 141.5, "US_RTH");
  assert.equal(rthParity.offHoursDriftBps, null, "offHoursDriftBps must be null during US_RTH");
  assert.equal(rthParity.maxSpreadBps, 21);

  // Thursday Dec 10, 2026 11:15 ET (16:15 UTC) — active US_RTH
  const rthIso = new Date(Date.UTC(2026, 11, 10, 16, 15, 0)).toISOString();
  const lens3 = scoreStockLens3(rthParity, [], 0, null, [], rthIso);
  assert.equal(lens3.depegSeverity, "NORMAL", "21 bps spread during US_RTH must not trigger SEVERE depeg");
});

test("Review #2: 3-dots wave loader replaces all blinking dots, tabs are centered, and fabricated metrics are removed", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(css.includes("@keyframes dsDotsWave"), "styles.css must define 3-dots up-to-down wave loader");
  assert.ok(!css.includes("@keyframes ds-pulse"), "ds-pulse blinking dot animation must be removed");
  assert.ok(!css.includes("@keyframes embedLivePulse"), "embedLivePulse blinking dot animation must be removed");
  assert.ok(css.includes(".audit-tabs-bar {\n  display: flex;\n  justify-content: center;"), "Wallet audit tabs must be centered");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("ds-dots-loader"), "app.js must use ds-dots-loader");
  assert.ok(!appJs.includes("embed-live-dot") && !appJs.includes("audit-stage-dot"), "app.js must not reference old blinking dots");
  assert.ok(!appJs.includes("supplyPct: 2.5"), "Fabricated 2.5% supplyPct must be removed from graph nodes");
  assert.ok(!appJs.includes("totalUnrealizedPnlUsd * 3"), "Fabricated 3x holdingUsd must be removed from graph nodes");
  assert.ok(!appJs.includes("totalRealizedPnlUsd * 2.5"), "Fabricated 2.5x trade volume must be removed from graph nodes");
  assert.ok(appJs.includes("UNSCORED"), "Wallet Audit UI must render UNSCORED chip for unscored holdings");

  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(!stockSvc.includes("Math.sin(i * 0.95)"), "Wrapped weeklyCurve must not inject synthetic sine wave");
});

test("Session 48: Wrapped PNG title, graph line legend + Lens 2 baseline edges, and RWA venue address resolution", () => {
  const posterJs = fs.readFileSync(path.resolve(process.cwd(), "public", "wrapped-poster.js"), "utf8");
  assert.ok(posterJs.includes('"2026 Stocks Wrapped"') && !posterJs.includes('"My 2026"'), "Wrapped PNG title must be 2026 Stocks Wrapped");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("Active Wrapper Flow") && appJs.includes("Cross-Issuer Arb Link") && appJs.includes("Flagged Wash Loop"), "Graph legend must explain every line type");

  const geJs = fs.readFileSync(path.resolve(process.cwd(), "public", "graph-engine.js"), "utf8");
  assert.ok(geJs.includes("isWashBaseline"), "Lens 2 must preserve dim baseline flow edges when 0 wash loops exist");

  const mintMap = new Map<string, string>([["xsc9qvgr1efvdfglrvsmkzv3qi45ltbjeukspmx9qeh", "NVDAx"]]);
  assert.equal(
    formatTickerSymbol("0x2d1f7226bd1f780af6b9a49dcc0ae00e8df4bdee", mintMap, {
      coinId: "nvidia-ondo-tokenized-stock",
      underlyingSymbol: "NVDA",
      isBase: true,
    }),
    "NVDAon"
  );
  assert.equal(
    formatTickerSymbol("0x9999999999999999999999999999999999999999", mintMap, {
      coinId: "global-dollar",
      underlyingSymbol: "NVDA",
      isBase: false,
    }),
    "USDG"
  );
  assert.equal(
    formatTickerSymbol("0x8888888888888888888888888888888888888888", mintMap, {
      underlyingSymbol: "NVDA",
      isBase: true,
    }),
    "NVDA"
  );
});

test("Session 49: True Solana Blink v2.2 POST Memo tx, PNG word-wrap + no orange glow, Lens 2 green healthy lines, and embed paste sandbox", async () => {
  const { buildUnsignedSolanaMemoTransaction } = await import("../src/solanaBlinkTx.js");
  const txBase64 = buildUnsignedSolanaMemoTransaction(
    "4aWgsH4M111111111111111111111111111111111111",
    "11111111111111111111111111111111",
    "DeepSight Equities | NVDA $125.07"
  );
  const raw = Buffer.from(txBase64, "base64");
  assert.ok(raw.length > 100, "Must encode a valid Solana legacy Memo transaction");
  assert.equal(raw[0], 1, "Must allocate 1 signature slot");

  const shareCardJs = fs.readFileSync(path.resolve(process.cwd(), "public", "share-card.js"), "utf8");
  assert.ok(shareCardJs.includes("wrapCanvasLines") && !shareCardJs.includes("headline.length > 98"), "Stock PNG card must wrap full signal text without truncation");
  assert.ok(!shareCardJs.includes("rgba(245, 146, 51, 0.16)"), "Top-right orange glow must be removed from stock share card");

  const geJs = fs.readFileSync(path.resolve(process.cwd(), "public", "graph-engine.js"), "utf8");
  assert.ok(geJs.includes('ctx.strokeStyle = "#22c55e"'), "Lens 2 must draw green lines for healthy liquidity flow");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("/blink/stock/"), "Copy Blink URL must copy first-party Solana Blink URL");
  assert.ok(appJs.includes('id="embed-paste-input"') && appJs.includes('id="embed-paste-preview"'), "/embed-widget must include iframe paste & live preview sandbox");
  assert.ok(fs.existsSync(path.resolve(process.cwd(), "public", "blink-icon.png")), "Raster PNG blink-icon.png must exist for Solana Blink unfurlers");
});

test("Session 50: Zero button arrows, pipe-delimited page metadata, non-blank Heatmap PNG, first-party Blink route, and extended Parity Monitor", () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), "public", "index.html"), "utf8");
  const titleMatch = indexHtml.match(/<title>([^<]+)<\/title>/);
  assert.ok(titleMatch && titleMatch[1]!.includes(" | ") && !titleMatch[1]!.includes("—"), "index.html <title> must use | instead of em dashes");

  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(stockSvc.includes("DeepSight Equities | ${ev.underlyingSymbol} (${price})"), "Blink title must use | instead of em dashes");

  const serverTs = fs.readFileSync(path.resolve(process.cwd(), "src", "server.ts"), "utf8");
  assert.ok(serverTs.includes("BLINK_STOCK_ROUTE_RE") && serverTs.includes('"/blink/stock/*"'), "Server must route /blink/stock/:ticker and map it in /actions.json");

  const shareCardJs = fs.readFileSync(path.resolve(process.cwd(), "public", "share-card.js"), "utf8");
  assert.ok(
    shareCardJs.includes("r.leftPct") && shareCardJs.includes("r.widthPct") && shareCardJs.includes("r.heightPct"),
    "downloadTreemapShareCardPng must project percentage rects from computeSquarifiedTreemap to pixel coordinates"
  );

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  const buttonArrowLeaks = appJs.match(/<(?:button|a)[^>]*class="[^"]*(?:btn-|pill-btn|bubble-breadcrumb)[^"]*"[^>]*>[^<]*[↗→←↓↑↺↻]/g) || [];
  assert.deepEqual(buttonArrowLeaks, [], `Buttons must not contain arrows: ${buttonArrowLeaks.join(", ")}`);

  assert.ok(!appJs.includes("https://dial.to/"), "Dead dial.to links must be removed");
  assert.ok(appJs.includes("async function renderBlinkPage("), "First-party renderBlinkPage must exist");
  assert.ok(appJs.includes("function setPageTitle(") && !appJs.includes("— DeepSight"), "Dynamic page titles must use |");
  assert.ok(
    appJs.includes('id="btn-parity-scan-more"') &&
      appJs.includes('id: "parity-monitor-pagination"') &&
      appJs.includes("data-parity-filter") &&
      !appJs.includes("rows: stocks.slice(0, 10)"),
    "Cross-Issuer Parity Monitor must support pagination, +10 RWA scanning, and filters without a 10-row cap"
  );
});

test("UI/UX Pro Max audit: WCAG AA contrast tokens, focus-visible, mobile public drawer, and responsive polish", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(css.includes("--accent-ink: #111318;"), "Accent ink must use dark ink (#111318) for WCAG AA contrast on amber CTA buttons");
  assert.ok(!css.includes("--accent-ink: #ffffff;"), "Low-contrast white-on-amber accent ink must be removed");
  assert.ok(css.includes("scroll-padding-top:"), "html must set scroll-padding-top so sticky headers do not obscure focus");
  assert.ok(css.includes(":focus-visible {"), "Global :focus-visible outline must be defined");
  assert.ok(css.includes(".skip-link {"), "Skip-to-content link styles must be defined");
  assert.ok(css.includes(".public-menu-btn {"), "Public mobile menu trigger styles must be defined");
  assert.ok(css.includes(".parity-search-input {"), "Parity radar filter input must have dedicated pill styling");
  assert.ok(css.includes("grid-template-columns: 1fr;") && css.includes(".hero-stats"), "Hero stats strip must stack on mobile viewports");
  assert.ok(css.includes(".drawer-root {\n  position: fixed;\n  inset: 0;\n  z-index: 90;"), "Mobile drawer must stack above sticky mobile navbar");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes('data-action="open-public-menu"'), "Public nav must expose a mobile/tablet hamburger menu button");
  assert.ok(appJs.includes('class="skip-link"'), "App and public shells must render a skip-to-content link");
  assert.ok(appJs.includes('aria-current="page"'), "Active navigation links must expose aria-current=page");
  assert.ok(appJs.includes('role="tab"') && appJs.includes("aria-selected"), "Heatmap tier tablist buttons must expose role=tab and aria-selected");
  assert.ok(appJs.includes('class="parity-search-input"'), "Parity radar filter input must use styled parity-search-input class");

  const lgJs = fs.readFileSync(path.resolve(process.cwd(), "public", "liquid-glass.js"), "utf8");
  assert.ok(lgJs.includes("leftBtn.hidden = !canLeft") && lgJs.includes("rightBtn.hidden = !canRight"), "Inactive overflow tab scroll buttons must be hidden from the accessibility tree");
});

test("Unslop craft polish: zero colored glows, zero UI emojis, sentence-case labels, unified stroke, and calm motion", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(!/box-shadow:[^;]*rgba\(\s*245,\s*146,\s*51/.test(css), "Colored amber glow box-shadows must be removed");
  assert.ok(!css.includes("text-transform: uppercase;"), "Uppercase tracked labels must be converted to sentence case");
  assert.ok(!/font-weight:\s*(?:800|900)\b/.test(css), "Heavy 800/900 weights must be capped at 600");
  assert.ok(!css.includes("cubic-bezier(0.34, 1.38, 0.64, 1)"), "Bouncy overshoot spring curve must be replaced with ease-out");
  assert.ok(css.includes("--card-radius: 16px;") && css.includes("--control-radius: 10px;"), "Radii must follow nested 16px/10px scale");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(!appJs.includes("🔊") && !appJs.includes("🔇") && !appJs.includes("⚠"), "UI emojis must be replaced with inline SVG line icons");
  assert.ok(appJs.includes("volumeOn:") && appJs.includes("volumeOff:") && appJs.includes("alert:"), "ICONS must provide volumeOn, volumeOff, and alert SVGs");
  assert.ok(!appJs.includes("LIVE PUBLISHER DEMO"), "Chip labels must use sentence case");
  assert.ok(!appJs.includes("Copied!"), "Interface confirmations must not use exclamation marks");
});

test("Modern Web Guidance: color-scheme meta, native dialog, interpolate-size, native details accordion, toSorted, and replaceChildren", () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), "public", "index.html"), "utf8");
  assert.ok(indexHtml.includes('<meta name="color-scheme" content="light dark" />'), "index.html must declare meta color-scheme");

  const themeInit = fs.readFileSync(path.resolve(process.cwd(), "public", "theme-init.js"), "utf8");
  assert.ok(themeInit.includes('meta[name="color-scheme"]'), "theme-init.js must synchronize meta color-scheme before first paint");

  const themeJs = fs.readFileSync(path.resolve(process.cwd(), "public", "theme.js"), "utf8");
  assert.ok(themeJs.includes("syncColorSchemeMeta") && themeJs.includes('addEventListener("storage"'), "theme.js must sync meta color-scheme and cross-tab storage events");

  const walletJs = fs.readFileSync(path.resolve(process.cwd(), "public", "solana-wallet-adapter.js"), "utf8");
  assert.ok(walletJs.includes('createElement("dialog")') && walletJs.includes('setAttribute("closedby", "any")') && walletJs.includes("dialog.showModal()"), "Wallet selector must use native modal <dialog closedby=any>");
  assert.ok(walletJs.includes('"closedBy" in HTMLDialogElement.prototype'), "Wallet dialog must feature-detect closedBy fallback for Safari");

  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(css.includes("interpolate-size: allow-keywords;"), "styles.css must enable interpolate-size: allow-keywords");
  assert.ok(css.includes("dialog:modal {\n  overscroll-behavior: contain;"), "styles.css must contain scroll on modal dialogs");
  assert.ok(css.includes(".bouncy-row-card::details-content"), "FAQ accordion must style native ::details-content");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes("<details class=\"bouncy-row-card\"") && appJs.includes("<summary class=\"bouncy-trigger\">"), "FAQ accordion must use native <details>/<summary>");
  assert.ok(appJs.includes(".toSorted(") && !appJs.includes("[...stocks].sort(") && !appJs.includes("[...allEquities].sort("), "Array sorts must use non-mutating toSorted()");
  assert.ok(appJs.includes("pastePreview.replaceChildren()"), "DOM clears must use replaceChildren()");

  const lgJs = fs.readFileSync(path.resolve(process.cwd(), "public", "liquid-glass.js"), "utf8");
  assert.ok(!lgJs.includes('.innerHTML = ""') && lgJs.includes(".replaceChildren()"), "liquid-glass.js must use replaceChildren() instead of innerHTML = ''");
});

test("Web3 Judge Audit: canonical eval cache key, zero-liquidity turnover guard, issuer disambiguation, demo wallet, and UI polish", () => {
  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(stockSvc.includes("const cacheKey = curatedMatch ? curatedMatch.symbol.toLowerCase() : key;"), "evaluateStock must canonicalize rwaId and symbol to the same warm cache key");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes('DEMO_AUDIT_WALLET = "m7VmSjdSN6isudY6PVRa7GuZbG8rPBpB2X2DGHR5awz"'), "Wallet audit must wire the demo whale wallet");
  assert.ok(appJs.includes('id="btn-audit-demo-wallet"'), "Wallet audit empty state must expose 1-click sample whale audit button");
  assert.ok(appJs.includes('data-action="open-wallet-modal"'), "Sidebar must provide a global Connect Wallet button");
  assert.ok(appJs.includes("m?.underlyingSymbol || m?.symbol"), "Parity radar must read symbol fallback so all 98 tracked RWAs are scannable");
  assert.ok(appJs.includes('{ label: "Parity" }'), "Parity radar status column must be labeled Parity");
  assert.ok(appJs.includes("Active Trader"), "Graph legend must document cyan Active Trader nodes");
  assert.ok(appJs.includes("shortIssuerTag"), "Duplicate wrapper symbols in force graph must include issuer tag");
  assert.ok(appJs.includes("reserve > 0 && vol24h > 0"), "Zero-reserve/zero-volume wrappers must not borrow another wrapper's turnover");
  assert.ok(appJs.includes('id="landing-l1-rows"') && appJs.includes('id="landing-l2-bars"'), "Landing page Lens 1 & Lens 2 sections must render live mini visuals");
  assert.ok(appJs.includes('id="btn-demo-copy-inline"'), "Embed widget must include inline Copy <iframe> button next to code box");
  assert.ok(!appJs.includes("Preview Sample 2026 Wrapped Video ▶"), "Wrapped demo button must use SVG icon instead of Unicode triangle");

  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(css.includes(".di-basis-stats {\n  display: flex;\n  flex-wrap: wrap;"), "30d basis stat pills must wrap instead of clipping off-card");
  assert.ok(css.includes("white-space: nowrap;\n  flex-shrink: 0;"), "Mobile heatmap tier tabs must stay single-line");
});

test("Session 53: Embed card uses TradingView-style static Live pill (#42bda8 / #d3eeea) with zero beaming animation", () => {
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(
    appJs.includes('<span class="embed-tv-live-pill"><span class="embed-tv-live-dot" aria-hidden="true"></span>Live</span>'),
    "Embed card must render TradingView-style static Live pill"
  );
  const pillCount = (appJs.match(/embed-tv-live-pill/g) || []).length;
  assert.equal(pillCount, 1, "Static green dot pill must appear strictly inside the embed frame only");

  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(css.includes(".embed-tv-live-pill") && css.includes("#42bda8") && css.includes("#d3eeea"), "styles.css must match TradingView #42bda8 / #d3eeea pill colors");
  assert.ok(css.includes("animation: none;"), "Embed Live dot must be static (no beaming/pulsing animation)");
});

test("Session 54: Embed footer removes 60s timestamp clutter (Live pill + attribution only)", () => {
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(!appJs.includes("60s (${updatedTime})"), "Embed card footer must not show 60s (HH:MM:SS) timestamp");
  assert.ok(
    appJs.includes('<span class="embed-tv-live-pill"><span class="embed-tv-live-dot" aria-hidden="true"></span>Live</span><span>Data by CoinGecko API</span>'),
    "Embed card footer must show Live pill and Data by CoinGecko API cleanly"
  );
});

test("Session 55: Stock graph canvas uses full-canvas BEUI Churning square-block loader with zero text/timer", () => {
  const skJs = fs.readFileSync(path.resolve(process.cwd(), "public", "skeletons.js"), "utf8");
  assert.ok(skJs.includes("ds-churn-canvas") && skJs.includes("ds-churn-grid") && skJs.includes("ds-churn-cell"), "Canvas skeleton must use BEUI Churning square-block grid");
  assert.ok(!skJs.includes("ds-sk-scan-pill") && !skJs.includes("← Back"), "Canvas skeleton must omit text/timer pill and breadcrumb arrow");

  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  assert.ok(css.includes("@keyframes ds-churn-pulse") && css.includes("1.55s ease-in-out infinite"), "styles.css must define BEUI Churning 1.55s ease-in-out keyframes");
});

test("Session 56: CoinGecko /news route, Stock-Quoted DeFi Graph module, Related Headlines strip, and 900-cell full-canvas Churning grid", () => {
  const cgStocks = fs.readFileSync(path.resolve(process.cwd(), "src", "coingeckoStocks.ts"), "utf8");
  assert.ok(cgStocks.includes("export interface StockNewsItem") && cgStocks.includes("async getRelatedNews("), "CoinGeckoStocksClient must implement getRelatedNews");

  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(stockSvc.includes("async getTickerNews(") && stockSvc.includes("newsCache"), "StockForensicsService must cache and serve getTickerNews");

  const srv = fs.readFileSync(path.resolve(process.cwd(), "src", "server.ts"), "utf8");
  assert.ok(srv.includes("stockNewsMatch") && srv.includes("getTickerNews"), "Server must expose GET /api/stocks/:ticker/news");

  const sqChart = fs.readFileSync(path.resolve(process.cwd(), "public", "stock-quoted-chart.js"), "utf8");
  assert.ok(sqChart.includes("export function renderStockQuotedGraph(") && sqChart.includes("escapeHtml") && sqChart.includes(".toSorted("), "stock-quoted-chart.js must export renderStockQuotedGraph with XSS escaping and toSorted");

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(appJs.includes('id="ticker-news-strip"') && appJs.includes('id="parity-quoted-graph-slot"'), "app.js must wire Related Headlines strip and Stock-Quoted DeFi Graph");

  const skJs = fs.readFileSync(path.resolve(process.cwd(), "public", "skeletons.js"), "utf8");
  assert.ok(skJs.includes("Array.from({ length: 900 })"), "Churning canvas loader must render 900 cells to fill full canvas edge-to-edge");
});


test("Session 57: Derived Intelligence backend helpers (Exit Slippage, Wrapper Velocity, Multi-Chain Share, 30d Basis)", () => {
  const sampleWrappers = [
    {
      rwaId: "nvidia",
      underlyingSymbol: "NVDA",
      underlyingName: "NVIDIA Corp",
      issuer: "Backed (xStocks)",
      tokenSymbol: "NVDAx",
      tokenName: "NVIDIA xStock",
      mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      coinId: "nvidia-xstock",
      priceUsd: 143.42,
      volume24hUsd: 8_000_000,
      marketCapUsd: 40_000_000,
      topPools: [
        {
          poolAddress: "p1",
          dexId: "raydium-clmm",
          name: "NVDAx / USDC",
          baseSymbol: "NVDAx",
          quoteSymbol: "USDC",
          priceUsd: 143.42,
          reserveUsd: 4_000_000,
          volume24hUsd: 8_000_000,
          supportsLiquidityEvents: false,
          poolCreatedAt: null,
        },
      ],
    },
    {
      rwaId: "nvidia",
      underlyingSymbol: "NVDA",
      underlyingName: "NVIDIA Corp",
      issuer: "PreStocks",
      tokenSymbol: "NVDApre",
      tokenName: "NVIDIA PreStock",
      mint: "NVDApreMint11111111111111111111111111111111",
      coinId: null,
      priceUsd: 144.5,
      volume24hUsd: 50_000,
      marketCapUsd: 5_000_000,
      topPools: [
        {
          poolAddress: "p2",
          dexId: "meteora-damm-v2",
          name: "NVDApre / USDC",
          baseSymbol: "NVDApre",
          quoteSymbol: "USDC",
          priceUsd: 144.5,
          reserveUsd: 500_000,
          volume24hUsd: 50_000,
          supportsLiquidityEvents: true,
          poolCreatedAt: null,
        },
      ],
    },
  ];

  // 1. Exit Slippage Tiers ($50K / $100K / $250K)
  const tiers = computeExitSlippageTiers(sampleWrappers);
  assert.equal(tiers.length, 3);
  assert.equal(tiers[0]!.label, "$50K");
  assert.equal(tiers[1]!.label, "$100K");
  assert.equal(tiers[2]!.label, "$250K");
  // $100K / ($2,000,000 + $100,000) * 10000 = 476 bps
  assert.equal(tiers[1]!.slippageBps, 476);
  assert.equal(tiers[1]!.severity, "SEVERE");
  assert.ok(tiers[0]!.slippageBps! < tiers[1]!.slippageBps! && tiers[1]!.slippageBps! < tiers[2]!.slippageBps!);

  // 2. Wrapper Velocity / Turnover Ratio
  const vels = computeWrapperVelocities(sampleWrappers);
  assert.equal(vels.length, 2);
  assert.equal(vels[0]!.dexTurnoverRatio, 2.0);
  assert.equal(vels[0]!.mcapVelocityPct, 20.0);
  assert.equal(vels[0]!.regime, "Active arb");
  assert.equal(vels[1]!.dexTurnoverRatio, 0.1);
  assert.equal(vels[1]!.regime, "Idle / hold");

  // 3. Multi-Chain RWA Fragmentation
  const frag = computeChainFragmentation([
    { market: "Raydium CLMM", base: "NVDAx", target: "USDC", lastUsd: 143.4, volumeUsd: 6_000_000, isAnomaly: false, isStale: false },
    { market: "Orca", base: "NVDAx", target: "USDC", lastUsd: 143.5, volumeUsd: 4_000_000, isAnomaly: false, isStale: false },
    { market: "Aero Slipstream (Base)", base: "NVDA", target: "WETH", lastUsd: 143.6, volumeUsd: 5_000_000, isAnomaly: false, isStale: false },
    { market: "Bitget", base: "RNVDA", target: "USDT", lastUsd: 143.3, volumeUsd: 5_000_000, isAnomaly: false, isStale: false },
  ]);
  assert.ok(frag !== null);
  assert.equal(frag.solanaSharePct, 50.0);
  assert.equal(frag.otherChainsSharePct, 25.0);
  assert.equal(frag.cexSharePct, 25.0);
  assert.equal(frag.totalVenueCount, 4);

  // 4. 30-Day Historical Basis / Depeg Sparkline (preserves off-hours spike)
  const baseTs = Date.UTC(2026, 10, 16, 15, 0, 0);
  const series: Array<[number, number]> = [];
  for (let i = 0; i < 90; i++) {
    const ts = baseTs + i * 8 * 3600 * 1000;
    const price = i === 42 ? 146.5 : 140.0;
    series.push([ts, price]);
  }
  const basis = buildBasisHistory30d(series, 140.0);
  assert.ok(basis !== null);
  assert.equal(basis.windowDays, 30);
  assert.ok(basis.points.length <= 48 && basis.points.length >= 10);
  assert.ok(basis.maxAbsDriftBps >= 450, `Expected preserved spike >= 450 bps, got ${basis.maxAbsDriftBps}`);
});

test("Session 57: 30-day market_chart fetch + Derived Intelligence UI invariants (zero regressions)", () => {
  const stockServiceTs = fs.readFileSync(path.join(process.cwd(), "src/stockService.ts"), "utf8");
  const derivedJs = fs.readFileSync(path.join(process.cwd(), "public/derived-charts.js"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(process.cwd(), "public/styles.css"), "utf8");

  assert.ok(
    stockServiceTs.includes("getRwaMarketChart(rwaId, 30)"),
    "stockService.ts must fetch 30-day market chart (not 7-day)"
  );
  assert.ok(appJs.includes("./derived-charts.js"), "app.js must import derived-charts.js");
  assert.ok(appJs.includes('id="exit-slippage-card"'), "Stock detail must render Institutional Exit Slippage card");
  assert.ok(appJs.includes('id="basis-history-30d-card"'), "Stock detail must render 30-Day Historical Basis card");
  assert.ok(appJs.includes('id="chain-fragmentation-card"'), "Stock detail must render Multi-Chain RWA Share card");
  assert.ok(appJs.includes('label: "24h Turnover"'), "Wrapper Comparison table must include 24h Turnover column");
  assert.ok(appJs.includes('label: "$100K Exit"'), "Parity Monitor table must include $100K Exit column");
  assert.ok(appJs.includes('id="xray-basis-30d-card"'), "Session X-Ray must render 30-Day Historical Basis card");

  assert.ok(derivedJs.includes("escapeHtml"), "derived-charts.js must escape dynamic strings");
  assert.ok(!/[↗→←↓↑↺↻]/.test(derivedJs), "derived-charts.js must contain zero arrows");
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(derivedJs), "derived-charts.js must contain zero UI emojis");
  assert.ok(!/text-transform\s*:\s*uppercase/i.test(stylesCss), "styles.css must keep zero text-transform: uppercase");
});


test("Session 58: 1920x1080 media Heatmap PNG with icon proxy, 3-tier 30d basis fallback, centered lens tabs, and 3-col equal-height cards", () => {
  const shareCardJs = fs.readFileSync(path.join(process.cwd(), "public/share-card.js"), "utf8");
  const serverTs = fs.readFileSync(path.join(process.cwd(), "src/server.ts"), "utf8");
  const cgStocksTs = fs.readFileSync(path.join(process.cwd(), "src/coingeckoStocks.ts"), "utf8");
  const stockServiceTs = fs.readFileSync(path.join(process.cwd(), "src/stockService.ts"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(process.cwd(), "public/styles.css"), "utf8");

  // 1. Media-grade 1920x1080 Heatmap PNG with icons, ranks, price, mcap, legend, and allowlisted /api/img-proxy
  assert.ok(shareCardJs.includes("const W = 1920;") && shareCardJs.includes("const H = 1080;"), "Heatmap PNG must use 1920x1080 widescreen ratio");
  assert.ok(shareCardJs.includes("/api/img-proxy?url="), "Heatmap PNG must load token icons via same-origin /api/img-proxy");
  assert.ok(shareCardJs.includes("fmtTilePrice"), "Heatmap PNG tiles must render price + market cap");
  assert.ok(serverTs.includes('pathname === "/api/img-proxy"') && serverTs.includes("coin-images.coingecko.com"), "server.ts must expose strict allowlisted /api/img-proxy");

  // 2. 3-tier 30-day historical basis fallback (fixes live tickers like ASML where /rwas/:id/market_chart returns empty)
  assert.ok(cgStocksTs.includes('vs_currency: "usd"'), "getRwaMarketChart must pass vs_currency: usd");
  assert.ok(cgStocksTs.includes("async getCoinMarketChart("), "coingeckoStocks.ts must include /coins/:id/market_chart fallback");
  assert.ok(cgStocksTs.includes("async getPoolOhlcv30d("), "coingeckoStocks.ts must include 30d Solana pool OHLCV fallback");
  assert.ok(stockServiceTs.includes("getCoinMarketChart(") && stockServiceTs.includes("getPoolOhlcv30d("), "stockService.ts must wire 3-tier 30d basis fallback");

  // 3. Center-aligned Smart-Money Graph tabs
  assert.ok(appJs.includes("explorer-toolbar--centered"), "Stock detail lens tabs toolbar must use centered 3-column alignment");
  assert.ok(stylesCss.includes(".explorer-toolbar--centered"), "styles.css must define .explorer-toolbar--centered");

  // 4. 3-column equal hardcoded height .di-card row with Institutional Exit Slippage as Card 3 and zero inline scrollbars
  assert.ok(stylesCss.includes("grid-template-columns: repeat(3, minmax(0, 1fr))"), ".di-grid must be a 3-column equal row");
  assert.ok(stylesCss.includes("height: 368px;") && stylesCss.includes("overflow: hidden;"), ".di-card must hardcode equal height across all screen sizes with zero inline scrollbars");
  assert.ok(appJs.includes("const DEX_PAGE_SIZE = 5;"), "DEX Liquidity Breakdown must paginate at 5 rows/page to match graph height");
});


test("Session 59: Decouple cross-issuer depegSeverity from off-hours drift, tighten tradable wrapper filter, sync /embed-widget radio pills, and keep evalCache warm", () => {
  const weekendIso = "2026-12-12T18:00:00Z";
  const mkPool = (poolAddress: string, dexId: string, baseSymbol: string, reserveUsd: number, volume24hUsd: number, priceUsd: number) => ({
    poolAddress,
    dexId,
    name: `${baseSymbol} / USDC`,
    baseSymbol,
    quoteSymbol: "USDC",
    reserveUsd,
    volume24hUsd,
    priceUsd,
    supportsLiquidityEvents: false,
    poolCreatedAt: "2026-01-01T00:00:00Z",
  });
  const mkWrapper = (
    underlyingSymbol: string,
    mint: string,
    tokenSymbol: string,
    issuer: string,
    priceUsd: number,
    volume24hUsd: number,
    reserveUsd: number
  ) => ({
    rwaId: underlyingSymbol.toLowerCase(),
    underlyingSymbol,
    underlyingName: underlyingSymbol,
    mint,
    tokenSymbol,
    tokenName: `${tokenSymbol} Token`,
    coinId: tokenSymbol.toLowerCase(),
    issuer,
    priceUsd,
    volume24hUsd,
    marketCapUsd: 10_000_000,
    topPools: [mkPool(`Pool_${tokenSymbol}`, "raydium", tokenSymbol, reserveUsd, volume24hUsd, priceUsd)],
  });

  // 1a. Single-wrapper ticker with 0 bps spread and +201 bps weekend drift MUST be NORMAL (never SEVERE/ELEVATED)
  const singleParity = computeCrossIssuerParity(
    "COIN",
    [mkWrapper("COIN", "CoinSingleWrapper11111111111111111111111111", "COINX", "xStocks (Backed)", 204.02, 250_000, 800_000)],
    200.0,
    "WEEKEND"
  );
  assert.equal(singleParity.maxSpreadBps, 0);
  assert.ok((singleParity.offHoursDriftBps ?? 0) >= 200);
  const singleLens3 = scoreStockLens3(singleParity, [], 0, null, [], weekendIso);
  assert.equal(
    singleLens3.depegSeverity,
    "NORMAL",
    "Single-wrapper 0 bps spread with +200 bps weekend drift must stay NORMAL"
  );

  // 1b. Multi-wrapper ticker with 22 bps spread and +250 bps weekend drift MUST be NORMAL; >=50 ELEVATED; >=150 SEVERE
  const spcxParity = computeCrossIssuerParity(
    "SPCX",
    [
      mkWrapper("SPCX", "SpcxA11111111111111111111111111111111111111", "SPCXX", "xStocks", 102.5, 500_000, 500_000),
      mkWrapper("SPCX", "SpcxB11111111111111111111111111111111111111", "SPCXON", "Ondo", 102.725, 120_000, 200_000),
    ],
    100.0,
    "WEEKEND"
  );
  assert.equal(spcxParity.maxSpreadBps, 22);
  assert.equal(scoreStockLens3(spcxParity, [], 0, null, [], weekendIso).depegSeverity, "NORMAL");

  const elevatedLens3 = scoreStockLens3(
    { ...spcxParity, maxSpreadBps: 65 },
    [],
    0,
    null,
    [],
    weekendIso
  );
  assert.equal(elevatedLens3.depegSeverity, "ELEVATED");

  const severeLens3 = scoreStockLens3(
    { ...spcxParity, maxSpreadBps: 180 },
    [],
    0,
    null,
    [],
    weekendIso
  );
  assert.equal(severeLens3.depegSeverity, "SEVERE");

  // 2. Dead $1-volume wrapper (NVDAON) with lower price must be excluded from Cheapest & spread
  const nvdaParity = computeCrossIssuerParity(
    "NVDA",
    [
      mkWrapper("NVDA", "NvdaLive11111111111111111111111111111111111", "NVDA", "Backpack", 127.42, 849_000, 2_500_000),
      mkWrapper("NVDA", "NvdaDead11111111111111111111111111111111111", "NVDAON", "Ondo", 125.0, 1, 25_000),
    ],
    127.4,
    "US_RTH"
  );
  assert.equal(nvdaParity.cheapestWrapper?.symbol, "NVDA", "Dead $1-volume wrapper must not win Cheapest");
  assert.equal(nvdaParity.maxSpreadBps, 0, "Dead $1-volume wrapper must not inflate cross-issuer spread");

  // 3. /embed-widget radio pill sync uses setGlassTabsValue on GlassTabs buttons (not nonexistent input[type="radio"])
  const liquidGlassJs = fs.readFileSync(path.join(process.cwd(), "public/liquid-glass.js"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  assert.ok(liquidGlassJs.includes("export function setGlassTabsValue("), "liquid-glass.js must export setGlassTabsValue");
  assert.ok(appJs.includes('setGlassTabsValue(rootEl, "embed-demo-ticker-tabs"'), "syncWidget must sync embed-demo-ticker-tabs via setGlassTabsValue");
  assert.ok(!appJs.includes('input[type="radio"]'), "Dead input[type=radio] query in /embed-widget must be removed");

  // 4. evalCache TTL exceeds warmer interval and warmer uses parallel batches
  const stockServiceTs = fs.readFileSync(path.join(process.cwd(), "src/stockService.ts"), "utf8");
  assert.ok(
    EVAL_CACHE_TTL_MS > CACHE_WARMER_INTERVAL_MS * 2,
    "EVAL_CACHE_TTL_MS must exceed 2x CACHE_WARMER_INTERVAL_MS so heatmap stays perpetually warm"
  );
  assert.ok(stockServiceTs.includes("forceRefresh: true"), "warmTopTickersCache must refresh entries in place before expiry");
  assert.ok(!stockServiceTs.includes("Wrapper spread/drift"), "Wallet audit warning text must report cross-issuer spread, not spread/drift");
});


test("Session 60: Zero orange gradients in PNGs, non-overlapping Audit Grade pill, no More Solana Wallets, pure orange audit buttons, N/A zero-position risk grade, and clean Heatmap KPI cards", () => {
  const shareCardJs = fs.readFileSync(path.join(process.cwd(), "public/share-card.js"), "utf8");
  const wrappedPosterJs = fs.readFileSync(path.join(process.cwd(), "public/wrapped-poster.js"), "utf8");
  const walletAdapterJs = fs.readFileSync(path.join(process.cwd(), "public/solana-wallet-adapter.js"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(process.cwd(), "public/styles.css"), "utf8");
  const stockSvcTs = fs.readFileSync(path.join(process.cwd(), "src/stockService.ts"), "utf8");

  // 1. Zero orange radial/linear gradients in PNGs & dynamically measured Grade pill
  assert.ok(!shareCardJs.includes("createRadialGradient"), "share-card.js must have zero orange radial glows");
  assert.ok(!shareCardJs.includes("#e06d1b"), "share-card.js brand footer must use flat orange, not gradient");
  assert.ok(!wrappedPosterJs.includes("createRadialGradient"), "wrapped-poster.js must have zero radial glow gradients");
  assert.ok(shareCardJs.includes("ctx.measureText(gradeLabel).width") && shareCardJs.includes("ctx.measureText(scoreLabel).width"), "Wallet Audit PNG must dynamically measure Grade + score pill width to prevent overlap");

  // 2. Removed "More Solana Wallets" install section
  assert.ok(!walletAdapterJs.includes("More Solana Wallets"), "Wallet modal must not render More Solana Wallets section");
  assert.ok(!walletAdapterJs.includes("Install ↗"), "Wallet modal must not render Install arrow links");

  // 3. Pure orange Share Audit PNG & 2026 Wrapped Video buttons
  assert.ok(stylesCss.includes(".audit-callout-actions .pill-btn {") && stylesCss.includes("background: var(--accent);"), "Audit callout action buttons must be pure orange (--accent)");

  // 4. Zero-position wallets return N/A ungraded scorecard (never Grade A 100/100)
  assert.ok(stockSvcTs.includes('grade: "N/A"') && stockSvcTs.includes("score: null"), "computePortfolioRiskScorecard must return N/A / null when holdings are empty");
  assert.ok(appJs.includes("No Positions") && appJs.includes("Not Graded"), "Wallet Audit UI must display N/A / Not Graded for wallets with 0 equity positions");

  // 5. Heatmap KPI cards 1-3 have zero decorative tags while card 4 keeps 24h Breadth tag
  assert.ok(!appJs.includes('<span class="kpi-label">Indexed RWAs</span><span class="kpi-chip'), "Indexed RWAs KPI must not show CoinGecko tag");
  assert.ok(!appJs.includes('<span class="kpi-label">Tokenized Market Cap</span><span class="kpi-chip'), "Tokenized Market Cap KPI must not show Onchain tag");
  assert.ok(!appJs.includes('<span class="kpi-label">24h Tokenized Volume</span><span class="kpi-chip'), "24h Tokenized Volume KPI must not show 24/7 tag");
  assert.ok(appJs.includes('<span class="kpi-label">24h Breadth</span><span class="kpi-chip'), "24h Breadth KPI must retain live advancing/declining tag");
});


test("Session 61: True wallet disconnect keeping modal open, 5 Featured Wrapped Whale cards, and clean non-overlapping Stock-Quoted DeFi graphs", async () => {
  const walletAdapterJs = fs.readFileSync(path.join(process.cwd(), "public/solana-wallet-adapter.js"), "utf8");
  const sqChartJs = fs.readFileSync(path.join(process.cwd(), "public/stock-quoted-chart.js"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  const serverTs = fs.readFileSync(path.join(process.cwd(), "src/server.ts"), "utf8");

  // 1. True disconnect sweeps Wallet Standard + legacy providers, forces fresh prompt ({ silent: false } / { onlyIfTrusted: false }), and keeps modal open
  assert.ok(walletAdapterJs.includes("connect({ silent: false })"), "Wallet Standard connect must force fresh prompt ({ silent: false })");
  assert.ok(walletAdapterJs.includes("connect({ onlyIfTrusted: false })"), "Legacy provider connect must force fresh prompt ({ onlyIfTrusted: false })");
  assert.ok(walletAdapterJs.includes("deepsight:wallet-change"), "Wallet adapter must broadcast deepsight:wallet-change on connect/disconnect");
  const discBlock = walletAdapterJs.slice(walletAdapterJs.indexOf('querySelector("#sw-btn-disconnect")'), walletAdapterJs.indexOf('querySelector("#sw-modal-error")'));
  assert.ok(!discBlock.includes("close()"), "Disconnect button must NOT close the wallet selector modal immediately");

  // 2. 5 Featured 2026 Equity Whales endpoint & clickable cards on /app/wrapped
  assert.ok(serverTs.includes('pathname === "/api/stocks/wrapped/whales"'), "server.ts must expose /api/stocks/wrapped/whales");
  assert.ok(appJs.includes('id="wrapped-whale-cards"') && appJs.includes("Featured 2026 Solana Equity Whales"), "/app/wrapped must render Featured Whale cards visible to everyone");
  assert.ok(!appJs.includes("Watch Sample 2026 Wrapped Demo ▶"), "Empty wrapped state must not use Unicode play triangle");

  // 3. Clean Stock-Quoted DeFi Graphs: entity decoding, 2x2 isolated quadrants, Top-18 filtered scatter with gridlines & collision-free labels
  assert.ok(sqChartJs.includes("decodeEntities"), "stock-quoted-chart.js must decode HTML entities like &amp; before escaping");
  assert.ok(sqChartJs.includes("quadCoords"), "Hub & Spoke must isolate each hub in its own 2x2 quadrant to prevent spoke collisions");
  assert.ok(sqChartJs.includes("labelBoxes") && sqChartJs.includes("fmtLogTick"), "Scatter plot must filter dust pools, draw log-scale ticks, and avoid overlapping labels");
});

test("Session 62: Zero on-chain UI copy, direct Blink wallet sign, sidebar footer order, Avg Drift + hover tooltips, and decoded pool entities", () => {
  const publicDir = path.resolve(process.cwd(), "public");
  const uiFiles = fs.readdirSync(publicDir).filter((f) => f.endsWith(".js") || f.endsWith(".html"));
  for (const file of uiFiles) {
    const body = fs.readFileSync(path.join(publicDir, file), "utf8");
    assert.ok(!/on-chain/i.test(body), `UI file public/${file} must use "onchain" instead of "on-chain"`);
  }

  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(!/on-chain/i.test(stockSvc), 'src/stockService.ts must use "onchain" instead of "on-chain"');
  assert.ok(stockSvc.includes("Signal Onchain"), "Blink action label must say Signal Onchain");

  const appJs = fs.readFileSync(path.join(publicDir, "app.js"), "utf8");
  assert.ok(!appJs.includes("Use Sample Pubkey"), "Blink page must not render Use Sample Pubkey");
  assert.ok(!appJs.includes("btn-blink-connect-wallet"), "Blink page must not render separate Connect Wallet button");
  assert.ok(!appJs.includes("Copy Base64 Tx"), "Blink page must never expose raw Base64 transaction copy button");
  assert.ok(!appJs.includes("Unsigned Solana Memo Tx Built"), "Blink page must never dump raw unsigned tx data");
  assert.ok(
    appJs.includes("signAndSendSolanaTransaction") && appJs.includes("openSolanaWalletModal"),
    "Blink CTA must open wallet modal when disconnected and sign/send directly"
  );

  // Sidebar footer ordering: Data by CoinGecko API -> Dark mode toggle -> Connect Wallet docked at bottom
  const footerStart = appJs.indexOf('<div class="sidebar-footer">');
  const footerEnd = appJs.indexOf("    </div>", footerStart);
  assert.ok(footerStart > 0 && footerEnd > footerStart, "sidebar-footer block must exist");
  const footerSlice = appJs.slice(footerStart, footerEnd);
  const idxAttribution = footerSlice.indexOf("Data by CoinGecko API");
  const idxTheme = footerSlice.indexOf("themeRowHtml()");
  const idxWallet = footerSlice.indexOf('class="sidebar-wallet-btn"');
  assert.ok(idxAttribution > 0 && idxTheme > idxAttribution && idxWallet > idxTheme, "Sidebar footer must order CoinGecko attribution above theme toggle and dock Connect Wallet at the bottom");

  const derivedJs = fs.readFileSync(path.join(publicDir, "derived-charts.js"), "utf8");
  assert.ok(!derivedJs.includes("Avg |drift|"), 'Avg |drift| must be renamed to "Avg Drift"');
  assert.ok(derivedJs.includes("Avg Drift"), 'derived-charts.js must render "Avg Drift"');
  assert.ok(
    derivedJs.includes("data-basis-interactive") && derivedJs.includes("di-basis-tooltip"),
    "30-Day Historical Basis chart must support interactive hover tooltips"
  );

  const cgStocks = fs.readFileSync(path.resolve(process.cwd(), "src", "coingeckoStocks.ts"), "utf8");
  assert.ok(cgStocks.includes("decodeEnt") && cgStocks.includes("/&amp;/gi"), "getRwaStockQuotedPools must decode HTML entities like &amp;");
  assert.ok(appJs.includes('.replace(/&amp;/gi, "&")'), "renderPoolsPage must decode HTML entities like &amp;");
});

test("Session 63: Reject HFT/arb bots from Featured Wrapped Whales and rename sidebar tab to 2026 Stocks Wrapped", async () => {
  const { isExcludedInfraWallet, isVerifiedHumanEquityWhale } = await import("../src/stockService.js");

  // 2Cq2...oN9m had 559,700 equity trades (1,950/day) and $0.00 current stock worth — must be rejected
  assert.equal(
    isExcludedInfraWallet("2Cq2RNFFxxPXL7teNQAji1beA2vFbBDYW5BGPBFvoN9m", 20_800_000, { tradeCount: 559_700 }),
    true,
    "2Cq2...oN9m HFT/arb bot must be excluded"
  );
  assert.equal(
    isVerifiedHumanEquityWhale({
      walletAddress: "52XvSomeBotWallet11111111111111111111111111",
      totalRealizedPnlUsd: 20_410_000,
      totalTokensTraded: 200,
      equityTrades: 45_000,
      allTrades: 120_000,
      currentEquityWorthUsd: 0,
      activeEquityPositions: 0,
      equityPnlUsd: 20_410_000,
    }),
    false,
    "Flat-inventory HFT bot with 45K trades and $0 held must fail human whale verification"
  );
  assert.equal(
    isVerifiedHumanEquityWhale({
      walletAddress: "m7VmSjdSN6isudY6PVRa7GuZbG8rPBpB2X2DGHR5awz",
      totalRealizedPnlUsd: 509_200,
      totalTokensTraded: 45,
      equityTrades: 340,
      allTrades: 620,
      currentEquityWorthUsd: 721_300,
      activeEquityPositions: 17,
      equityPnlUsd: 509_200,
    }),
    true,
    "Verified human equity whale with $721K held across 17 stocks and 340 trades must pass"
  );

  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(
    stockSvc.includes("isVerifiedHumanEquityWhale") && stockSvc.includes("getTopHolders"),
    "getFeaturedWrappedWhales must source from real token holders and verify via isVerifiedHumanEquityWhale"
  );

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(
    appJs.includes('{ href: "/app/wrapped", label: "2026 Stocks Wrapped", icon: "wrapped" }'),
    'Sidebar tab must be renamed to "2026 Stocks Wrapped"'
  );
});

test("Session 64: Mobile hero 50/50 CTAs, visible hamburger SVG, ecosystem marquee, graph touch-cancel/clamp, 50/50 stock & DeFi buttons, Parity 20 default, and bordered mobile wallet input", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "public", "styles.css"), "utf8");
  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  const geJs = fs.readFileSync(path.resolve(process.cwd(), "public", "graph-engine.js"), "utf8");

  assert.ok(css.includes(".icon-btn svg {\n  width: 20px;\n  height: 20px;"), "icon-btn SVG must have explicit 20x20 size so mobile hamburger never collapses");
  assert.ok(css.includes("@keyframes ecosystemMarquee"), "Ecosystem 6 pills must use animated marquee");
  assert.ok(appJs.includes("ecosystem-marquee-track") && appJs.includes("feature-cta-row"), "Landing page must use ecosystem marquee and centered feature CTAs");
  assert.ok(css.includes(".stock-header-actions {\n    display: grid;\n    grid-template-columns: 1fr 1fr;"), "Stock header 4 buttons must be 50/50 grid on mobile/tablet");
  assert.ok(css.includes(".sq-toggle {\n  display: grid;\n  grid-template-columns: 1fr 1fr;"), "Hub & Spoke and Liquidity vs Volume buttons must be 50/50 width");
  assert.ok(css.includes("border: 1px solid var(--border-strong);") && css.includes(".lg-search-field:focus-within"), "Mobile wallet search input must look like a real bordered input");
  assert.ok(geJs.includes('window.addEventListener("pointercancel", this._onUp)') && geJs.includes("_activePointerId"), "Graph engine must handle pointercancel, track active pointerId, and clamp dragged nodes inside canvas");
  assert.ok(appJs.includes("currentMergedCount < 20"), "Cross-Issuer Parity Monitor must auto-load 20 RWAs by default");
});

test("Session 65: Profitable-only human equity whales (5 cards via deeper holder scan) and Parity Monitor 10/page pagination over 20 loaded", async () => {
  const { isVerifiedHumanEquityWhale } = await import("../src/stockService.js");

  // Negative PnL whale like DrAR...bCUs (-$27.6K) must be excluded from Featured Whales
  assert.equal(
    isVerifiedHumanEquityWhale({
      walletAddress: "DrARSomeNegativeWhale11111111111111111111111",
      totalRealizedPnlUsd: -27_600,
      totalTokensTraded: 20,
      equityTrades: 45,
      allTrades: 120,
      currentEquityWorthUsd: 1_960_000,
      activeEquityPositions: 3,
      equityPnlUsd: -27_600,
    }),
    false,
    "Negative equity PnL whale must not appear in Featured Wrapped Whales"
  );

  // Profitable human whale with $15K held and +$8K equity PnL must pass
  assert.equal(
    isVerifiedHumanEquityWhale({
      walletAddress: "7xKpProfitableHumanWhale22222222222222222222",
      totalRealizedPnlUsd: 8_500,
      totalTokensTraded: 30,
      equityTrades: 64,
      allTrades: 180,
      currentEquityWorthUsd: 15_200,
      activeEquityPositions: 2,
      equityPnlUsd: 8_500,
    }),
    true,
    "Profitable human equity whale must pass verification"
  );

  const stockSvc = fs.readFileSync(path.resolve(process.cwd(), "src", "stockService.ts"), "utf8");
  assert.ok(
    stockSvc.includes("const maxRank = 40;") && stockSvc.includes("slice(0, 60)"),
    "getFeaturedWrappedWhales must scan deeper top-40 holders across 60 candidates to fill all 5 profitable whale slots"
  );

  const appJs = fs.readFileSync(path.resolve(process.cwd(), "public", "app.js"), "utf8");
  assert.ok(
    appJs.includes("Math.ceil(filtered.length / TABLE_PAGE_SIZE)") && appJs.includes("currentMergedCount < 20"),
    "Parity Monitor must auto-load 20 RWAs and paginate at 10 per page so pagination controls appear immediately"
  );
});


test("Session 66: Wrapped audio from git-wrapped.mp4, landing hero & screenshots, bouncy-accordion FAQ physics, route-aware boot skeletons, and fast featured whales on Wallet Audit", () => {
  const indexHtml = fs.readFileSync(path.join(process.cwd(), "public/index.html"), "utf8");
  const themeInitJs = fs.readFileSync(path.join(process.cwd(), "public/theme-init.js"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(process.cwd(), "public/styles.css"), "utf8");
  const serverTs = fs.readFileSync(path.join(process.cwd(), "src/server.ts"), "utf8");
  const stockServiceTs = fs.readFileSync(path.join(process.cwd(), "src/stockService.ts"), "utf8");

  // 1. Extracted wrapped audio + landing showcase PNG assets exist and server serves .png
  assert.ok(fs.existsSync(path.join(process.cwd(), "public/wrapped-audio.mp3")), "public/wrapped-audio.mp3 must exist");
  assert.ok(fs.statSync(path.join(process.cwd(), "public/wrapped-audio.mp3")).size > 100_000, "public/wrapped-audio.mp3 must contain extracted audio");
  assert.ok(fs.existsSync(path.join(process.cwd(), "public/landing-wallet-audit.png")), "public/landing-wallet-audit.png must exist");
  assert.ok(fs.existsSync(path.join(process.cwd(), "public/landing-stocks-wrapped.png")), "public/landing-stocks-wrapped.png must exist");
  assert.ok(serverTs.includes('".png": "image/png"'), "server.ts STATIC_MIME must serve .png assets");

  // 2. Desktop left-aligned CTAs, mobile-only center alignment
  assert.ok(stylesCss.includes(".feature-cta-row {\n  display: flex;\n  justify-content: flex-start;"), ".feature-cta-row must be left-aligned on desktop");
  assert.ok(stylesCss.includes("@media (max-width: 768px) {\n  .feature-cta-row {\n    justify-content: center;"), ".feature-cta-row must center-align only on mobile");

  // 3. Fast & pre-warmed Featured Whales + 4 whale cards on Wallet Audit
  assert.ok(serverTs.includes("getFeaturedWrappedWhales()"), "server.ts cache warmer must pre-warm featured whales");
  assert.ok(stockServiceTs.includes("lastKnownFeaturedWhales"), "stockService.ts must retain lastKnownFeaturedWhales fallback");
  assert.ok(appJs.includes('id="audit-whale-cards"') && appJs.includes("maxCards: 4"), "Wallet Audit must render 4 featured whale cards");
  assert.ok(appJs.includes("async function fetchFeaturedWhales()"), "app.js must share cached fetchFeaturedWhales across Wrapped and Wallet Audit");

  // 4. Route-aware boot skeleton split + big content card below 4 KPI cards on AppShell skeleton
  assert.ok(themeInitJs.includes("routeKind"), "theme-init.js must stamp data-route-kind before first paint");
  assert.ok(indexHtml.includes("boot-skeleton-public") && indexHtml.includes("boot-skeleton-app"), "index.html must split public vs app boot skeletons");
  assert.ok(indexHtml.includes("min-height:360px"), "AppShell boot skeleton must include a large content div below the 4 KPI cards");
  assert.ok(stylesCss.includes('html[data-route-kind="public"] .boot-skeleton-app'), "styles.css must hide AppShell skeleton on public routes");

  // 5. Bouncy accordion FAQ group-splitting & single-open wiring
  assert.ok(appJs.includes("data-starts-group") && appJs.includes("data-ends-group") && appJs.includes("data-separated"), "Bouncy accordion must wire startsGroup/endsGroup/separatedFromPrevious");
  assert.ok(stylesCss.includes("border-top-left-radius: 28px") && stylesCss.includes("margin-top: 12px"), "styles.css must apply 28px group radii and 12px open separation");

  // 6. Hero H1 rewrite, taller hero card, Wallet Audit screenshot, 2026 Stocks Wrapped section, and scroll reveal
  assert.ok(appJs.includes("Deep Insights and Analytics for Tokenized Stocks Traders on Solana"), "Landing hero H1 must match requested headline verbatim");
  assert.ok(appJs.includes('id="landing-hero-tape"'), "Landing hero right card must include live equities tape rows");
  assert.ok(appJs.includes('src="/landing-wallet-audit.png"'), "Wallet Audit landing section must embed rounded mocked screenshot");
  assert.ok(appJs.includes('id="landing-wrapped-section"') && appJs.includes('src="/landing-stocks-wrapped.png"'), "Landing page must include 2026 Stocks Wrapped section with screenshot");
  assert.ok(appJs.includes("landing-reveal") && appJs.includes("IntersectionObserver"), "Landing sections must have smooth fade-in + translate-up scroll reveal");
});


test("Session 67: Featured Whales scanner never starves against minDelayMs or caches 1-card partial results for 60m", () => {
  const stockServiceTs = fs.readFileSync(path.join(process.cwd(), "src/stockService.ts"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");

  assert.ok(stockServiceTs.includes("PARTIAL_CACHE_TTL_MS = 15_000"), "Partial (<5) featured whale lists must expire in 15s instead of poisoning a 60m cache");
  assert.ok(stockServiceTs.includes("VERIFY_BUDGET_MS = 28_000"), "Candidate verification must have its own 28s budget separate from holder discovery");
  assert.ok(stockServiceTs.includes("i += 4") && stockServiceTs.includes("withTimeout(verifyCandidate(addr, meta), 8_000, null)"), "Candidate batches must run 4-at-a-time with 8s timeout to avoid minDelayMs starvation");
  assert.ok(appJs.includes("appState.featuredWhalesCache.length >= 4"), "Client must not permanently cache partial (<4) featured whale lists");
});


test("Session 68: Ecosystem marquee logos and theme-aware dark/light Wallet Audit landing screenshot", () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), "public/app.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(process.cwd(), "public/styles.css"), "utf8");

  for (const logo of ["coingecko.png", "xstocks.png", "ondo.png", "raydium.png", "orca.png", "meteora.png", "solana.png"]) {
    assert.ok(fs.existsSync(path.join(process.cwd(), "public/logos", logo)), `public/logos/${logo} must exist`);
    assert.ok(appJs.includes(`/logos/${logo}`), `Ecosystem marquee must render /logos/${logo}`);
  }

  assert.ok(fs.existsSync(path.join(process.cwd(), "public/landing-wallet-audit-dark.png")), "public/landing-wallet-audit-dark.png must exist");
  assert.ok(appJs.includes("landing-audit-shot-light") && appJs.includes("landing-audit-shot-dark"), "Landing Wallet Audit section must include light and dark screenshots");
  assert.ok(stylesCss.includes('html[data-theme="dark"] .landing-audit-shot-light') && stylesCss.includes('html[data-theme="light"] .landing-audit-shot-dark'), "styles.css must switch Wallet Audit screenshot by theme");
});
