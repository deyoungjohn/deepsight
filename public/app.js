import { fmtPct, fmtUsd, GraphCanvasController } from "./graph-engine.js";
import { computeSquarifiedTreemap, renderSparklineSvg } from "./treemap.js";
import { getConnectedSolanaWallet, openSolanaWalletModal, signAndSendSolanaTransaction } from "./solana-wallet-adapter.js";
import { downloadStockShareCardPng, downloadTreemapShareCardPng, downloadWalletAuditShareCardPng } from "./share-card.js";
import { createWrappedVideoPlayer } from "./wrapped-video.js";
import { openWrappedSaveImageModal, renderWrappedPosterCanvas } from "./wrapped-poster.js";
import { ensureThemeTransitionStyles, getTheme, toggleThemeRectangle } from "./theme.js";
import { bindBeuiPagination, renderBeuiPaginationHtml } from "./beui-pagination.js";
import { renderStockQuotedGraph } from "./stock-quoted-chart.js";
import {
  renderBasisHistory30dHtml,
  renderChainFragmentationHtml,
  renderExitSlippageCardHtml,
  renderParity100kExitCellHtml,
  renderWrapperTurnoverCellHtml,
} from "./derived-charts.js";
import {
  bindGlassSearch,
  escapeHtml,
  bindGlassSelect,
  bindGlassTabs,
  setGlassTabsValue,
  renderGlassSearchHtml,
  renderGlassSelectHtml,
  renderGlassTabsHtml,
  setGlassSelectDisplay,
} from "./liquid-glass.js";
import {
  renderHeatmapSkeleton,
  renderParityRadarSkeleton,
  renderSessionXraySkeleton,
  renderStockDetailSkeleton,
  renderWalletAuditSkeleton,
} from "./skeletons.js";

ensureThemeTransitionStyles();

function safeHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("/")) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch (_) {}
  return "";
}
const TABLE_PAGE_SIZE = 10;
const DEMO_AUDIT_WALLET = "m7VmSjdSN6isudY6PVRa7GuZbG8rPBpB2X2DGHR5awz";
const rootEl = document.getElementById("root");

const MAIN_NAV = [
  { href: "/app/stocks", label: "Equities Heatmap", icon: "heatmap" },
  { href: "/app/session-radar", label: "Session Radar", icon: "session" },
  { href: "/app/parity-radar", label: "Parity & DeFi Radar", icon: "parity" },
  { href: "/app/wallet-audit", label: "Wallet Equity Audit", icon: "audit" },
  { href: "/app/wrapped", label: "2026 Stocks Wrapped", icon: "wrapped" },
];

const FOOTER_NAV = [
  { href: "/how-it-works", label: "How it works", icon: "guide" },
  { href: "/docs", label: "API Docs", icon: "docs" },
];

const FAQ_ITEMS = [
  {
    id: "diff",
    title: "What does DeepSight Equities show that public charts hide?",
    description:
      "Public charts treat each issuer's Solana stock token in isolation. DeepSight Equities unifies competing wrappers (such as NVDAx, NVDAon, and NVDAr) under one canonical ticker, measures live cross-issuer basis spreads and off-hours drift against the 16:00 ET close, scores whale PnL cohorts, and breaks 24/7 volume into U.S. RTH, Asia Overnight, Europe Pre-Market, and Weekend sessions.",
  },
  {
    id: "dexes",
    title: "Which Solana DEXes and issuers are tracked?",
    description:
      "DeepSight monitors all Solana liquidity venues—including Raydium, Orca, Meteora DAMM v2, and PumpSwap—across competing tokenized equity issuers such as Backed (xStocks), Ondo Global Markets, and Remora Markets, plus DeFi pools quoted directly in tokenized stocks.",
  },
  {
    id: "sessions",
    title: "How are 24/7 equity trading sessions classified?",
    description:
      "Every onchain swap timestamp is mapped automatically to America/New_York (DST-aware) market regimes: U.S. Regular Trading Hours (09:30–16:00 ET), U.S. After-Hours (16:00–20:00 ET), Asia Overnight (20:00–03:00 ET), Europe Pre-Market (03:00–09:30 ET), and Weekend.",
  },
  {
    id: "audit",
    title: "How does the Wallet Equity Audit work?",
    description:
      "Connect Phantom/Solflare or paste any Solana wallet address. DeepSight scans your tokenized equity holdings, calculates issuer concentration risk, checks live wrapper spreads and thin-pool warnings, and attributes overall Solana realized PnL.",
  },
];

const ICONS = {
  heatmap: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  session: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  parity: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>`,
  audit: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  guide: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 015 0c0 2-2.5 2-2.5 4"/><circle cx="12" cy="17" r="0.6" fill="currentColor"/></svg>`,
  docs: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h11l5 5v11a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1z"/><path d="M14 4v6h6"/></svg>`,
  sidebar: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
  search: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  menu: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`,
  close: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  sun: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  moon: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`,
  embed: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>`,
  wrapped: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  chevron: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><polyline points="6 9 12 15 18 9"/></svg>`,
  volumeOn: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" style="flex-shrink:0;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  volumeOff: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" style="flex-shrink:0;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  alert: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" style="flex-shrink:0;vertical-align:-2px;margin-right:6px;"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
};

const BRAND_MARK_HTML = `<span class="brand-mark"><img src="/deepsight.svg" alt="DeepSight Equities" class="brand-svg" /></span>`;

const SESSION_LABELS = {
  US_RTH: "U.S. Regular (RTH)",
  US_AFTER_HOURS: "U.S. After-Hours",
  ASIA_OVERNIGHT: "Asia Overnight",
  EUROPE_PREMARKET: "Europe Pre-Market",
  WEEKEND: "Weekend (24/7)",
};

const appState = {
  sidebarCollapsed: document.cookie.includes("deepsight_sidebar=collapsed"),
  mobileDrawerOpen: false,
  publicMenuOpen: false,
  activeFaqId: FAQ_ITEMS[0].id,
  heatmapCache: null,
  knownMarkets: null,
  stockCache: new Map(),
  heatmapQuery: "",
  treemapTier: "top20",
  treemapTimeframe: "24h",
  treemapSizeBy: "mcap",
  sessionTicker: "NVDA",
  sessionTapePage: 1,
  parityTab: "parity",
  parityPage: 1,
  parityFilter: "all",
  paritySearch: "",
  parityExtraStocks: [],
  parityPoolsPage: 1,
  auditWallet: "",
  wrappedWallet: "",
  canvasCtrl: null,
  embedRefreshTimer: null,
  embedDemoTicker: "NVDA",
  embedDemoTheme: "auto",
  wrappedPlayer: null,
  quotedPoolsCache: null,
  walletAuditCache: new Map(),
  wrappedCache: new Map(),
  featuredWhalesCache: null,
  featuredWhalesFetchedAt: 0,
  featuredWhalesPromise: null,
  lastWrappedKey: null,
};

function isSnsName(v) {
  return /^[a-z0-9][a-z0-9-]{0,62}\.(sol|sns)$/i.test(String(v || "").trim());
}

function isSolanaAddress(v) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test((v || "").trim());
}

function fmtBps(bps) {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return "N/A";
  const sign = bps > 0 ? "+" : "";
  return `${sign}${bps} bps`;
}

function fmtPrice(p) {
  if (!Number.isFinite(p) || p <= 0) return "$0.00";
  return `$${p.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function fetchHeatmap() {
  if (appState.heatmapCache) return appState.heatmapCache;
  if (appState.heatmapPromise) return appState.heatmapPromise;
  appState.heatmapPromise = (async () => {
    const res = await fetch("/api/stocks/heatmap");
    if (!res.ok) throw new Error("Failed to load equities heatmap");
    const data = await res.json();
    appState.heatmapCache = data;
    for (const st of data.stocks || []) {
      appState.stockCache.set(st.underlyingSymbol.toUpperCase(), st);
    }
    return data;
  })().finally(() => {
    appState.heatmapPromise = null;
  });
  return appState.heatmapPromise;
}

async function fetchStock(ticker, bypassCache = false) {
  const raw = String(ticker || "").trim();
  const key = raw.toUpperCase();
  if (!bypassCache && appState.stockCache.has(key)) return appState.stockCache.get(key);
  const res = await fetch(`/api/stocks/${encodeURIComponent(raw)}`);
  if (!res.ok) throw new Error(`Unable to evaluate ${raw}`);
  const data = await res.json();
  appState.stockCache.set(key, data);
  return data;
}

async function fetchKnownMarkets() {
  if (Array.isArray(appState.knownMarkets) && appState.knownMarkets.length > 0) {
    return appState.knownMarkets;
  }
  if (appState.knownMarketsPromise) return appState.knownMarketsPromise;
  appState.knownMarketsPromise = (async () => {
    const res = await fetch("/api/stocks/markets");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.markets) ? data.markets : [];
    appState.knownMarkets = list;
    return list;
  })().finally(() => {
    appState.knownMarketsPromise = null;
  });
  return appState.knownMarketsPromise;
}

async function fetchFeaturedWhales() {
  const FEATURED_WHALES_CLIENT_TTL_MS = 90_000;
  if (
    Array.isArray(appState.featuredWhalesCache) &&
    appState.featuredWhalesCache.length >= 4 &&
    Date.now() - appState.featuredWhalesFetchedAt < FEATURED_WHALES_CLIENT_TTL_MS
  ) {
    return appState.featuredWhalesCache;
  }
  if (appState.featuredWhalesPromise) return appState.featuredWhalesPromise;
  appState.featuredWhalesPromise = (async () => {
    let best = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const resp = await fetch("/api/stocks/wrapped/whales");
        if (!resp.ok) continue;
        const json = await resp.json();
        const whales = Array.isArray(json?.whales) ? json.whales : [];
        if (whales.length > best.length) best = whales;
        if (whales.length >= 4) {
          appState.featuredWhalesCache = whales;
          appState.featuredWhalesFetchedAt = Date.now();
          return whales;
        }
      } catch (_) {}
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1200));
    }
    if (best.length >= 4) { appState.featuredWhalesCache = best; appState.featuredWhalesFetchedAt = Date.now(); }
    return best;
  })().finally(() => {
    appState.featuredWhalesPromise = null;
  });
  return appState.featuredWhalesPromise;
}

async function hydrateWhaleCardsGrid(containerEl, { maxCards = 5, selectedWallet = "", onSelect } = {}) {
  if (!containerEl) return;
  try {
    const whales = (await fetchFeaturedWhales()).slice(0, maxCards);
    if (whales.length === 0) {
      containerEl.innerHTML = `<p class="muted" style="font-size:0.84rem;">Featured whale wallets are warming up.</p>`;
      return;
    }
    containerEl.innerHTML = whales
      .map((w) => {
        const isSelected = String(selectedWallet || "") === w.walletAddress;
        const tickers = (w.topTickers || []).slice(0, 3).join(" · ") || "Solana RWAs";
        const pnlVal = Number(w.realizedPnlUsd || 0);
        const chipClass = pnlVal >= 0 ? "chip-positive" : "chip-danger";
        const chipText = `${pnlVal >= 0 ? "+" : "-"}${fmtUsd(Math.abs(pnlVal))}`;
        const heldPrefix = w.currentHoldingsUsd > 0 ? `${fmtUsd(w.currentHoldingsUsd)} held · ` : "";
        return `
          <button type="button" class="wrapped-whale-card ${isSelected ? "is-active" : ""}" data-whale-wallet="${escapeHtml(w.walletAddress)}">
            <div class="wrapped-whale-top">
              <span class="wrapped-whale-addr">${escapeHtml(w.shortAddress)}</span>
              <span class="kpi-chip ${chipClass}">${chipText}</span>
            </div>
            <div class="wrapped-whale-label">${escapeHtml(w.label)}</div>
            <div class="wrapped-whale-tickers">${escapeHtml(heldPrefix + tickers)}</div>
          </button>
        `;
      })
      .join("");

    containerEl.querySelectorAll("[data-whale-wallet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const addr = btn.getAttribute("data-whale-wallet");
        if (!addr) return;
        containerEl.querySelectorAll(".wrapped-whale-card").forEach((c) => c.classList.remove("is-active"));
        btn.classList.add("is-active");
        if (typeof onSelect === "function") onSelect(addr);
      });
    });
  } catch (_) {
    containerEl.innerHTML = `<p class="muted" style="font-size:0.84rem;">Unable to load featured whale wallets right now.</p>`;
  }
}

function syncFeaturedWhaleCardLive(walletAddress, { pnlUsd, holdingsUsd } = {}) {
  if (!walletAddress) return;
  const hasPnl = Number.isFinite(Number(pnlUsd));
  const hasHoldings = Number.isFinite(Number(holdingsUsd)) && Number(holdingsUsd) >= 0;
  if (!hasPnl && !hasHoldings) return;

  if (Array.isArray(appState.featuredWhalesCache)) {
    const cached = appState.featuredWhalesCache.find((w) => w.walletAddress === walletAddress);
    if (cached) {
      if (hasPnl) cached.realizedPnlUsd = Math.round(Number(pnlUsd));
      if (hasHoldings) cached.currentHoldingsUsd = Math.round(Number(holdingsUsd));
    }
  }

  document.querySelectorAll(".wrapped-whale-card[data-whale-wallet]").forEach((card) => {
    if (card.getAttribute("data-whale-wallet") !== walletAddress) return;
    if (hasPnl) {
      const val = Number(pnlUsd);
      const chip = card.querySelector(".kpi-chip");
      if (chip) {
        chip.classList.remove("chip-positive", "chip-danger");
        chip.classList.add(val >= 0 ? "chip-positive" : "chip-danger");
        chip.textContent = `${val >= 0 ? "+" : "-"}${fmtUsd(Math.abs(val))}`;
      }
    }
    if (hasHoldings) {
      const tickerEl = card.querySelector(".wrapped-whale-tickers");
      if (tickerEl) {
        const raw = tickerEl.textContent || "";
        const rest = raw.includes(" held · ") ? raw.split(" held · ").slice(1).join(" held · ") : raw;
        const heldPrefix = Number(holdingsUsd) > 0 ? `${fmtUsd(Number(holdingsUsd))} held · ` : "";
        tickerEl.textContent = `${heldPrefix}${rest}`;
      }
    }
  });
}

function resolveKnownMarket(rawQuery, markets) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q || !Array.isArray(markets)) return null;
  return (
    markets.find((m) => String(m.symbol || "").toLowerCase() === q) ||
    markets.find((m) => String(m.rwaId || "").toLowerCase() === q) ||
    null
  );
}

function attachStructuredTickerValidation({ formId, inputId, hintId, markets, onValidSubmit }) {
  const form = document.getElementById(formId);
  const input = document.getElementById(inputId);
  const hint = document.getElementById(hintId);
  const submitBtn = form?.querySelector('button[type="submit"]');
  if (!form || !input || !submitBtn) return;

  const setBtnState = (valid) => {
    submitBtn.disabled = !valid;
    submitBtn.classList.toggle("is-disabled", !valid);
  };

  const syncValidation = (rawVal) => {
    const val = String(rawVal ?? input.value ?? "").trim();
    const matched = resolveKnownMarket(val, markets);
    setBtnState(Boolean(matched));
    if (hint) {
      if (!val) {
        hint.textContent = `Structured input: pick from ${markets.length} verified CoinGecko tokenized equities.`;
        hint.className = "input-validation-hint muted";
      } else if (matched) {
        hint.textContent = `Verified: ${matched.symbol} · ${matched.name}`;
        hint.className = "input-validation-hint is-valid";
      } else {
        hint.textContent = `Unknown ticker "${val}" — choose a verified tokenized equity from the predictive list.`;
        hint.className = "input-validation-hint is-invalid";
      }
    }
    return matched;
  };

  bindGlassSearch(rootEl, inputId, {
    layers: buildEquitySearchLayers(false),
    showDroplets: false,
    emptyText: "No matching tokenized equity in CoinGecko catalog.",
    onQueryChange: (val) => {
      syncValidation(val);
    },
    onSelect: (item) => {
      input.value = item.value;
      const matched = syncValidation(item.value);
      if (matched) onValidSubmit(matched);
    },
    onSubmitRaw: (val) => {
      const matched = syncValidation(val);
      if (matched) onValidSubmit(matched);
    },
  });

  syncValidation(input.value);
}

function renderLpDrainChip(alert) {
  if (!alert || alert.level === "NONE") return "";
  const cls =
    alert.level === "CRITICAL_PRE_CLOSE_DRAIN" || alert.level === "LP_DRAIN_WARNING"
      ? "chip-danger"
      : "chip-amber";
  return `<span class="kpi-chip ${cls}" title="${escapeHtml(alert.reason || "")}">${escapeHtml(alert.label)}</span>`;
}

function navigate(path) {
  if (appState.canvasCtrl) {
    appState.canvasCtrl.destroy();
    appState.canvasCtrl = null;
  }
  appState.mobileDrawerOpen = false;
  appState.publicMenuOpen = false;
  if (window.location.pathname + window.location.search !== path) {
    window.history.pushState({}, "", path);
  }
  renderRoute();
}

/* ==========================================================================
   EXACT BEUI THEME TOGGLE (ActionSwapIcon blur + rectangle View Transition)
   ========================================================================== */

function beuiThemeToggleHtml() {
  const isDark = getTheme() === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";
  return `
    <button
      type="button"
      class="beui-theme-toggle"
      data-action="toggle-theme"
      data-beui-theme-toggle
      aria-label="${label}"
      title="${label}"
    >
      <span class="beui-action-swap" data-theme-swap-icon>
        ${isDark ? ICONS.sun : ICONS.moon}
      </span>
    </button>
  `;
}

function themeRowHtml() {
  const isDark = getTheme() === "dark";
  return `
    <div class="beui-theme-row">
      <span class="sidebar-text" data-theme-mode-text>${isDark ? "Dark" : "Light"} mode</span>
      ${beuiThemeToggleHtml()}
    </div>
  `;
}

function syncThemeButtonsInPlace(explicitTheme) {
  const isDark = (explicitTheme || getTheme()) === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";
  document.querySelectorAll("[data-beui-theme-toggle]").forEach((btn) => {
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
  });
  document.querySelectorAll("[data-theme-swap-icon]").forEach((el) => {
    el.classList.remove("is-swapping");
    el.innerHTML = isDark ? ICONS.sun : ICONS.moon;
    void el.offsetWidth;
    el.classList.add("is-swapping");
  });
  document.querySelectorAll("[data-theme-mode-text]").forEach((el) => {
    el.textContent = isDark ? "Dark mode" : "Light mode";
  });
}

/* ==========================================================================
   LIQUID GLASS SEARCH SHARED LAYERS (Stocks + Pages + Wallet Audit)
   ========================================================================== */

function buildEquitySearchLayers(includePages = true) {
  const liveMap = new Map();
  for (const s of appState.heatmapCache?.stocks || []) {
    liveMap.set(String(s.underlyingSymbol || "").toUpperCase(), s);
    liveMap.set(String(s.rwaId || "").toLowerCase(), s);
  }

  const markets = Array.isArray(appState.knownMarkets) && appState.knownMarkets.length > 0
    ? appState.knownMarkets
    : (appState.heatmapCache?.stocks || []).map((s) => ({
        rwaId: s.rwaId,
        symbol: s.underlyingSymbol,
        name: s.underlyingName,
      }));

  const stockItems = markets.map((m) => {
    const sym = String(m.symbol || "").toUpperCase();
    const live = liveMap.get(sym) || liveMap.get(String(m.rwaId || "").toLowerCase());
    const desc = live
      ? `${m.name || live.underlyingName} · ${live.lens3.parity.maxSpreadBps} bps spread`
      : `${m.name} · ${m.rwaId}`;
    const keywords = [
      m.name || "",
      m.rwaId || "",
      ...(live ? live.wrappers.flatMap((w) => [w.tokenSymbol, w.issuer]) : []),
    ];
    return {
      value: sym,
      rwaId: m.rwaId || sym,
      label: sym,
      description: desc,
      keywords,
      href: `/app/stocks/${encodeURIComponent(m.rwaId || sym)}`,
    };
  });

  const layers = [{ value: "stocks", label: "Equities", icon: ICONS.heatmap, items: stockItems }];
  if (includePages) {
    layers.push({
      value: "pages",
      label: "Workspace",
      icon: ICONS.parity,
      items: [...MAIN_NAV, ...FOOTER_NAV].map((p) => ({
        value: p.href,
        label: p.label,
        description: p.href,
        href: p.href,
      })),
    });
  }
  return layers;
}

function bindSiteGlassSearch(inputId, { includePages = true, showDroplets = false, onQueryChange = null } = {}) {
  const attach = () => {
    bindGlassSearch(rootEl, inputId, {
      layers: buildEquitySearchLayers(includePages),
      showDroplets,
      onQueryChange,
      onSelect: (item) => {
        if (item.href) navigate(item.href);
      },
      onSubmitRaw: (val) => {
        if (isSolanaAddress(val) || isSnsName(val)) {
          appState.auditWallet = val;
          navigate(`/app/wallet-audit?wallet=${encodeURIComponent(val)}`);
          return;
        }
        const matched = resolveKnownMarket(val, appState.knownMarkets);
        if (matched) {
          navigate(`/app/stocks/${encodeURIComponent(matched.rwaId || matched.symbol)}`);
          return;
        }
        const upper = val.trim().toUpperCase();
        if (/^[A-Z0-9._-]{1,80}$/.test(val.trim())) {
          navigate(`/app/stocks/${encodeURIComponent(upper)}`);
          return;
        }
        const pageMatch = [...MAIN_NAV, ...FOOTER_NAV].find((p) =>
          p.label.toLowerCase().includes(val.toLowerCase())
        );
        if (pageMatch) navigate(pageMatch.href);
      },
    });
  };
  attach();
  if (!appState.heatmapCache || !appState.knownMarkets) {
    Promise.all([
      appState.knownMarkets ? Promise.resolve() : fetchKnownMarkets().catch(() => {}),
      appState.heatmapCache ? Promise.resolve() : fetchHeatmap().catch(() => {}),
    ]).then(() => {
      if (document.getElementById(inputId)) attach();
    });
  }
}

/* ==========================================================================
   BEUI BOUNCY ACCORDION (FAQ)
   ========================================================================== */

function renderBouncyAccordionHtml() {
  return `
    <div class="bouncy-accordion" id="faq-bouncy-accordion">
      ${FAQ_ITEMS.map(
        (item, index) => `
        <details class="bouncy-row-card" data-faq-card="${item.id}" data-starts-group="${index <= 1 ? "true" : "false"}" data-ends-group="${index === 0 || index === FAQ_ITEMS.length - 1 ? "true" : "false"}" data-separated="${index === 1 ? "true" : "false"}"${index === 0 ? " open" : ""}>
          <summary class="bouncy-trigger">
            <span class="bouncy-title">${item.title}</span>
            <span class="bouncy-chevron" aria-hidden="true">${ICONS.chevron}</span>
          </summary>
          <div class="bouncy-content-inner">${item.description}</div>
        </details>`
      ).join("")}
    </div>
  `;
}

function updateBouncyAccordionInPlace() {
  const root = document.getElementById("faq-bouncy-accordion");
  if (!root) return;
  const cards = Array.from(root.querySelectorAll("details.bouncy-row-card"));
  const syncGroups = () => {
    const activeIndex = cards.findIndex((c) => c.open);
    cards.forEach((card, index) => {
      const isOpen = card.open;
      const previousIsOpen = activeIndex !== -1 && activeIndex === index - 1;
      const nextIsOpen = activeIndex !== -1 && activeIndex === index + 1;
      const startsGroup = isOpen || index === 0 || previousIsOpen;
      const endsGroup = isOpen || index === cards.length - 1 || nextIsOpen;
      const separatedFromPrevious = index > 0 && (isOpen || previousIsOpen);
      card.dataset.startsGroup = startsGroup ? "true" : "false";
      card.dataset.endsGroup = endsGroup ? "true" : "false";
      card.dataset.separated = separatedFromPrevious ? "true" : "false";
    });
  };

  if (root.dataset.bouncyBound !== "true") {
    root.dataset.bouncyBound = "true";
    cards.forEach((card) => {
      const summary = card.querySelector("summary.bouncy-trigger");
      summary?.addEventListener("click", (e) => {
        e.preventDefault();
        const willOpen = !card.open;
        cards.forEach((other) => {
          if (other !== card && other.open) other.open = false;
        });
        card.open = willOpen;
        syncGroups();
      });
    });
  }
  syncGroups();
}

/* ==========================================================================
   CONVERT StockEvaluation -> GraphCanvasController PAYLOAD
   (Ticker -> Competing Issuer Wrappers -> Smart-Money & Cross-Wrapper Whales)
   ========================================================================== */

function buildStockGraphForCanvas(ev) {
  const nodes = [];
  const edges = [];
  const nodeIds = new Set();

  // Wrapper Pool Nodes (act as primary "both" hubs)
  const symCounts = new Map();
  for (const w of ev.wrappers) {
    const s = String(w.tokenSymbol || "").toUpperCase();
    symCounts.set(s, (symCounts.get(s) || 0) + 1);
  }
  const shortIssuerTag = (issuer) => {
    const raw = String(issuer || "").trim();
    if (!raw) return "";
    const low = raw.toLowerCase();
    if (low.includes("backpack")) return "BP";
    if (low.includes("securitize")) return "SEC";
    if (low.includes("ondo")) return "ONDO";
    if (low.includes("xstocks") || low.includes("backed")) return "XS";
    if (low.includes("prestocks")) return "PRE";
    if (low.includes("remora")) return "REM";
    const first = raw.split(/[\s(]/)[0];
    return first.slice(0, 3).toUpperCase();
  };
  for (const w of ev.wrappers) {
    const reserve = w.topPools.reduce((a, p) => a + p.reserveUsd, 0);
    const id = `wrapper:${w.mint}`;
    const symKey = String(w.tokenSymbol || "").toUpperCase();
    const issuerTag = (symCounts.get(symKey) || 0) > 1 ? shortIssuerTag(w.issuer) : "";
    const shortLabel = issuerTag ? `${w.tokenSymbol}·${issuerTag}` : w.tokenSymbol;
    nodeIds.add(id);
    nodes.push({
      id,
      shortAddress: shortLabel,
      label: `${w.tokenSymbol} (${w.issuer})`,
      nodeType: "both",
      clusterId: "C1",
      supplyPct: Math.min(24, Math.max(4, Math.round((reserve / Math.max(1, ev.lens3.totalSolanaReserveUsd)) * 28))),
      holdingUsd: reserve,
      realizedPnlUsd: w.volume24hUsd * 0.02,
      unrealizedPnlUsd: 0,
      avgBuyPriceUsd: w.priceUsd,
      totalTradeVolumeUsd: w.volume24hUsd,
      anomalousTxCount: 0,
      anomalousVolumeUsd: 0,
      anomalyRatio: 0,
      sharedLongTailCount: 0,
      solscanUrl: `https://solscan.io/token/${encodeURIComponent(w.mint)}`,
    });
  }

  // Smart-Money & Profitable Whale Nodes
  for (const sw of ev.lens1.topSmartMoneyWallets) {
    if (nodeIds.has(sw.walletAddress)) continue;
    nodeIds.add(sw.walletAddress);
    const isCrossArb = ev.lens1.crossWrapperSharedWallets.includes(sw.walletAddress);
    const shortAddr = `${sw.walletAddress.slice(0, 4)}...${sw.walletAddress.slice(-4)}`;
    nodes.push({
      id: sw.walletAddress,
      shortAddress: shortAddr,
      label: isCrossArb ? `Cross-Issuer Arb (${shortAddr})` : shortAddr,
      nodeType: sw.tier === "SMART_MONEY" ? "ghost" : "holder",
      clusterId: isCrossArb ? "C1" : null,
      supplyPct: sw.tier === "SMART_MONEY" ? 0 : 3.5,
      holdingUsd: Math.max(0, sw.totalUnrealizedPnlUsd || 0),
      realizedPnlUsd: sw.totalRealizedPnlUsd,
      unrealizedPnlUsd: sw.totalUnrealizedPnlUsd,
      totalTokensTraded: sw.totalTokensTraded || 0,
      avgBuyPriceUsd: ev.lens3.parity.medianPriceUsd || null,
      totalTradeVolumeUsd: 0,
      anomalousTxCount: 0,
      anomalousVolumeUsd: 0,
      anomalyRatio: 0,
      sharedLongTailCount: isCrossArb ? ev.wrappers.length : 1,
      solscanUrl: `https://solscan.io/account/${encodeURIComponent(sw.walletAddress)}`,
    });

    // Connect whale to wrappers
    const targetWrappers = isCrossArb ? ev.wrappers : ev.wrappers.slice(0, 1);
    targetWrappers.forEach((w, idx) => {
      edges.push({
        id: `e:${sw.walletAddress}:${w.mint}`,
        source: sw.walletAddress,
        target: `wrapper:${w.mint}`,
        edgeType: isCrossArb && idx > 0 ? "shadow_cabal" : "transfer",
        weight: 1,
        metadata: {
          sharedTokens: ev.wrappers.map((x) => x.tokenSymbol),
        },
      });
    });
  }

  // Flagged anomalous trade actors for Lens 2
  const anomTrades = ev.lens2.recentEnrichedTrades.filter((t) => t.isAnomalous);
  for (const tr of anomTrades) {
    if (!tr.txFromAddress) continue;
    let existing = nodes.find((n) => n.id === tr.txFromAddress);
    if (!existing) {
      const shortAddr = `${tr.txFromAddress.slice(0, 4)}...${tr.txFromAddress.slice(-4)}`;
      existing = {
        id: tr.txFromAddress,
        shortAddress: shortAddr,
        label: shortAddr,
        nodeType: "wash_actor",
        clusterId: null,
        supplyPct: 1.5,
        holdingUsd: 0,
        realizedPnlUsd: 0,
        unrealizedPnlUsd: 0,
        avgBuyPriceUsd: null,
        totalTradeVolumeUsd: tr.volumeInUsd,
        anomalousTxCount: 1,
        anomalousVolumeUsd: tr.volumeInUsd,
        anomalyRatio: 1,
        sharedLongTailCount: 0,
        solscanUrl: `https://solscan.io/account/${encodeURIComponent(tr.txFromAddress)}`,
      };
      nodes.push(existing);
    } else {
      existing.anomalousTxCount += 1;
      existing.anomalousVolumeUsd += tr.volumeInUsd;
    }
  }

  return {
    attribution: "Data by CoinGecko API",
    mode: ev.mode === "live" ? "live" : "snapshot",
    generatedAt: ev.generatedAt,
    token: {
      mint: ev.wrappers[0]?.mint || ev.rwaId,
      symbol: ev.underlyingSymbol,
      name: ev.underlyingName,
      poolAddress: ev.wrappers[0]?.topPools[0]?.poolAddress || "",
      dexId: ev.lens3.dexBreakdown[0]?.dexId || "solana",
      reserveUsd: ev.lens3.totalSolanaReserveUsd,
      volume24hUsd: ev.wrappers.reduce((a, w) => a + w.volume24hUsd, 0),
      coingeckoCoinId: ev.rwaId,
    },
    metrics: {
      nodeCount: nodes.length,
      holderCount: ev.lens1.topHolderCount,
      ghostCount: ev.lens1.smartMoneyWalletCount,
      washActorCount: anomTrades.length,
      edgeCount: edges.length,
      transferEdgeCount: edges.filter((e) => e.edgeType === "transfer").length,
      shadowCabalEdgeCount: edges.filter((e) => e.edgeType === "shadow_cabal").length,
      washLoopEdgeCount: 0,
      clusterCount: ev.lens1.crossWrapperSharedWallets.length > 0 ? 1 : 0,
      organicVolumeUsd: Math.max(0, ev.lens2.totalVolumeUsd - Math.round((ev.lens2.totalVolumeUsd * ev.lens2.anomalousVolumePct) / 100)),
      anomalousVolumeUsd: Math.round((ev.lens2.totalVolumeUsd * ev.lens2.anomalousVolumePct) / 100),
      anomalousVolumePct: ev.lens2.anomalousVolumePct,
      lpEventCount: ev.lens3.meteoraLpEvents.length,
      totalLpAddUsd: 0,
      totalLpRemoveUsd: 0,
      lpSupported: ev.lens3.meteoraLpEvents.length > 0,
    },
    nodes,
    edges,
    clusters: [],
    timeline: [],
    overhang: null,
    warnings: ev.errors,
  };
}

/* ==========================================================================
   PUBLIC PAGES (/, /how-it-works, /docs)
   ========================================================================== */

function renderPublicNav(pathname) {
  const navItems = [
    { href: "/", label: "Home" },
    { href: "/how-it-works", label: "How it works" },
    { href: "/embed-widget", label: "Embed Widget" },
    { href: "/docs", label: "API Docs" },
    { href: "/app/stocks", label: "Equities Heatmap" },
  ];
  const linksHtml = navItems
    .map((item) => {
      const isActive = pathname === item.href;
      return `<a href="${item.href}" data-link class="${isActive ? "active" : ""}"${isActive ? ' aria-current="page"' : ""}>${item.label}</a>`;
    })
    .join("");
  const mobileLinksHtml = navItems
    .map((item) => {
      const isActive = pathname === item.href;
      return `<li><a href="${item.href}" data-link class="${isActive ? "active" : ""}"${isActive ? ' aria-current="page"' : ""}>${item.label}</a></li>`;
    })
    .join("");

  return `
    <a href="#main-content" class="skip-link">Skip to main content</a>
    <div class="public-nav-wrap">
      <header class="public-nav">
        <a href="/" data-link class="brand-link">
          ${BRAND_MARK_HTML}
          <span class="brand-wordmark">DeepSight Equities</span>
        </a>
        <nav class="public-links" aria-label="Primary navigation">
          ${linksHtml}
        </nav>
        <div class="public-nav-actions">
          ${beuiThemeToggleHtml()}
          <a href="/app/stocks" data-link class="btn-primary public-launch-cta">Launch Terminal</a>
          <button type="button" class="icon-btn public-menu-btn" data-action="open-public-menu" aria-label="Open navigation menu" aria-expanded="${appState.publicMenuOpen ? "true" : "false"}">${ICONS.menu}</button>
        </div>
      </header>
    </div>
    ${
      appState.publicMenuOpen
        ? `<div class="drawer-root public-drawer-root" role="dialog" aria-modal="true" aria-label="Site navigation">
            <div class="drawer-scrim" data-action="close-public-menu"></div>
            <div class="drawer-panel">
              <div class="sidebar-head">
                <a href="/" data-link class="brand-link">
                  ${BRAND_MARK_HTML}
                  <span class="brand-wordmark">DeepSight Equities</span>
                </a>
                <button type="button" class="icon-btn" data-action="close-public-menu" aria-label="Close navigation menu">${ICONS.close}</button>
              </div>
              <nav aria-label="Mobile navigation">
                <ul class="public-mobile-links">${mobileLinksHtml}</ul>
              </nav>
              <div style="margin-top:auto;display:flex;flex-direction:column;gap:10px;">
                <a href="/app/stocks" data-link class="btn-primary" style="width:100%;">Launch Terminal</a>
              </div>
            </div>
          </div>`
        : ""
    }
  `;
}

function renderPublicFooter() {
  return `
    <footer class="public-footer">
      <div class="public-footer-inner">
        <div class="brand-link">
          ${BRAND_MARK_HTML}
          <span><strong>DeepSight Equities</strong> · Solana Tokenized Stocks Microstructure Terminal</span>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:center;">
          <a href="/how-it-works" data-link>How it works</a>
          <a href="/embed-widget" data-link>Embed Widget</a>
          <a href="/docs" data-link>API Docs</a>
          <a href="/app/stocks" data-link>Equities Heatmap</a>
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:600;">Data by CoinGecko API</a>
        </div>
      </div>
    </footer>
  `;
}

function renderLandingPage() {
  rootEl.innerHTML = `
    <div class="public-shell">
      ${renderPublicNav("/")}
      <main id="main-content" class="public-container animate-page-in">
        <section class="hero-grid landing-reveal is-visible">
          <div>
            <h1 class="hero-title">Deep Insights and Analytics for Tokenized Stocks Traders on Solana</h1>
            <p class="hero-sub">
              Built for Solana arb traders, equity holders, and market writers. DeepSight compares competing SPL stock wrappers (xStocks, Ondo, Remora), tracks 24/7 off-hours drift vs. 16:00 ET close, and audits wallet issuer risk in one terminal.
            </p>
            <div class="hero-cta-row">
              <a href="/app/stocks" data-link class="btn-primary">Open Equities Heatmap</a>
              <a href="/app/wallet-audit" data-link class="btn-secondary">Audit a Solana Wallet</a>
            </div>
            <div class="hero-stats">
              <div>
                <div class="hero-stat-val">24/7</div>
                <div class="hero-stat-lbl">ET Session Attribution (RTH, Asia, Europe, Weekend)</div>
              </div>
              <div>
                <div class="hero-stat-val">Multi-Issuer</div>
                <div class="hero-stat-lbl">Live Basis Spreads Across xStocks, Ondo &amp; Remora</div>
              </div>
              <div>
                <div class="hero-stat-val">Embeddable</div>
                <div class="hero-stat-lbl">Wallet Audits, PNG Cards &amp; Live Substack Widgets</div>
              </div>
            </div>
          </div>

          <div class="hero-preview-frame" id="landing-live-preview">
            <div class="preview-row-2">
              <div class="preview-subcard">
                <span class="kpi-label" id="landing-spread-label">Top Cross-Issuer Spread</span>
                <strong id="landing-spread-val" style="font-size:1.35rem;color:var(--accent-text);">Live…</strong>
                <span class="kpi-sub" id="landing-spread-sub">Fetching live Solana wrapper quotes…</span>
              </div>
              <div class="preview-subcard">
                <span class="kpi-label" id="landing-drift-label">Largest Off-Hours Drift</span>
                <strong id="landing-drift-val" style="font-size:1.35rem;color:var(--accent-text);">Live…</strong>
                <span class="kpi-sub" id="landing-drift-sub">Comparing live DEX price vs. 16:00 ET close…</span>
              </div>
            </div>
            <div class="preview-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="kpi-label" id="landing-flow-label">24/7 Equity Session Flow</span>
                <span class="kpi-chip chip-amber" id="landing-flow-chip">LIVE</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
                <strong id="landing-flow-title" style="font-size:1.1rem;">Loading live Raydium / Orca / Meteora tape…</strong>
                <span style="color:var(--positive);font-weight:600;font-size:0.8rem;">Data by CoinGecko API</span>
              </div>
              <div class="split-track">
                <div class="split-organic" id="landing-flow-organic" style="width:65%"></div>
                <div class="split-anomalous" id="landing-flow-anomalous" style="width:35%"></div>
              </div>
            </div>
            <div class="preview-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
                <span class="kpi-label">Live Solana Equities Tape</span>
                <span class="kpi-chip chip-positive" id="landing-tape-count">98+ RWAs</span>
              </div>
              <div class="landing-hero-tape" id="landing-hero-tape">
                <div class="landing-hero-tape-row"><span><strong>NVDA</strong> <span class="muted">NVIDIA</span></span><span class="muted">Loading…</span></div>
                <div class="landing-hero-tape-row"><span><strong>TSLA</strong> <span class="muted">Tesla</span></span><span class="muted">Loading…</span></div>
                <div class="landing-hero-tape-row"><span><strong>SPY</strong> <span class="muted">S&amp;P 500</span></span><span class="muted">Loading…</span></div>
              </div>
              <div class="landing-hero-foot">
                <span>xStocks · Ondo · Remora · Backpack</span>
                <span id="landing-hero-reserve">Solana DEX Liquidity</span>
              </div>
            </div>
          </div>
        </section>

        <section class="ecosystem-strip landing-reveal">
          <p class="muted" style="font-size:0.875rem;font-weight:500;">Built natively for Solana tokenized equities &amp; RWA liquidity</p>
          <div class="ecosystem-marquee" aria-label="Solana tokenized equities ecosystem">
            <div class="ecosystem-marquee-track">
              <div class="ecosystem-marquee-group">
                <span class="eco-pill"><img src="/logos/coingecko.png" alt="CoinGecko" class="eco-pill-logo" />CoinGecko API</span>
                <span class="eco-pill"><img src="/logos/xstocks.png" alt="Backed xStocks" class="eco-pill-logo" />Backed (xStocks)</span>
                <span class="eco-pill"><img src="/logos/ondo.png" alt="Ondo Global Markets" class="eco-pill-logo is-light-bg" />Ondo Global Markets</span>
                <span class="eco-pill"><span class="eco-pill-logo-pair"><img src="/logos/raydium.png" alt="Raydium" class="eco-pill-logo" /><img src="/logos/orca.png" alt="Orca" class="eco-pill-logo" /></span>Raydium &amp; Orca</span>
                <span class="eco-pill"><img src="/logos/meteora.png" alt="Meteora" class="eco-pill-logo" />Meteora DAMM v2</span>
                <span class="eco-pill"><img src="/logos/solana.png" alt="Solana" class="eco-pill-logo" />Solana Blinks</span>
              </div>
              <div class="ecosystem-marquee-group" aria-hidden="true">
                <span class="eco-pill"><img src="/logos/coingecko.png" alt="CoinGecko" class="eco-pill-logo" />CoinGecko API</span>
                <span class="eco-pill"><img src="/logos/xstocks.png" alt="Backed xStocks" class="eco-pill-logo" />Backed (xStocks)</span>
                <span class="eco-pill"><img src="/logos/ondo.png" alt="Ondo Global Markets" class="eco-pill-logo is-light-bg" />Ondo Global Markets</span>
                <span class="eco-pill"><span class="eco-pill-logo-pair"><img src="/logos/raydium.png" alt="Raydium" class="eco-pill-logo" /><img src="/logos/orca.png" alt="Orca" class="eco-pill-logo" /></span>Raydium &amp; Orca</span>
                <span class="eco-pill"><img src="/logos/meteora.png" alt="Meteora" class="eco-pill-logo" />Meteora DAMM v2</span>
                <span class="eco-pill"><img src="/logos/solana.png" alt="Solana" class="eco-pill-logo" />Solana Blinks</span>
              </div>
            </div>
          </div>
        </section>

        <section class="feature-split landing-reveal">
          <div>
            <h2 class="feature-title">Compare competing stock wrappers under one consolidated tape</h2>
            <p class="feature-body">
              NVDA, TSLA, SPY, and AAPL trade simultaneously across multiple Solana issuers and DEX pools. DeepSight calculates live cross-issuer basis spreads in basis points and identifies the cheapest wrapper and deepest pool instantaneously.
            </p>
            <div class="feature-cta-row"><a href="/app/stocks/NVDA" data-link class="btn-primary">Inspect NVDA Terminal</a></div>
          </div>
          <div class="feature-visual hero-preview-frame" id="landing-lens1-visual">
            <div class="preview-subcard" style="gap:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span class="kpi-label">Lens 1 · Live Wrapper Tape</span>
                <span class="kpi-chip chip-amber" id="landing-l1-spread">Live spread</span>
              </div>
              <div class="landing-mini-table" id="landing-l1-rows">
                <div class="landing-mini-row"><span><strong>NVDAX</strong> <span class="muted">xStocks</span></span><span class="muted">Loading live quotes…</span></div>
              </div>
            </div>
          </div>
        </section>

        <section class="feature-split reverse landing-reveal">
          <div>
            <h2 class="feature-title">X-ray 24/7 off-hours price discovery when Wall Street is closed</h2>
            <p class="feature-body">
              Tokenized stocks never close. DeepSight buckets every Solana equity swap into U.S. Regular Trading Hours, After-Hours, Asia Overnight, Europe Pre-Market, and Weekend regimes—revealing who moves prices before the NYSE opening bell.
            </p>
            <div class="feature-cta-row"><a href="/app/session-radar" data-link class="btn-primary">Open Session Radar</a></div>
          </div>
          <div class="feature-visual hero-preview-frame" id="landing-lens2-visual">
            <div class="preview-subcard" style="gap:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span class="kpi-label" id="landing-l2-title">Lens 2 · 24/7 Session Flow</span>
                <span class="kpi-chip chip-positive" id="landing-l2-badge">ET Attribution</span>
              </div>
              <div class="landing-session-mini" id="landing-l2-bars">
                <div class="muted" style="font-size:0.8rem;">Loading 24/7 session breakdown…</div>
              </div>
            </div>
          </div>
        </section>

        <section class="amber-banner amber-banner-showcase landing-reveal">
          <div class="amber-banner-head">
            <div>
              <h2>Audit any Solana wallet's tokenized equity exposure in seconds.</h2>
              <p style="opacity:0.92;font-size:0.95rem;margin-top:6px;">Check issuer concentration, live depeg severity, and thin-pool warnings across all holdings.</p>
            </div>
            <div class="amber-banner-cta"><a href="/app/wallet-audit" data-link class="btn-light">Run Wallet Audit</a></div>
          </div>
          <div class="amber-banner-shot-wrap">
            <img src="/landing-wallet-audit.png" alt="DeepSight Wallet Equity Audit dashboard preview" class="landing-showcase-shot landing-audit-shot-light" loading="lazy" />
            <img src="/landing-wallet-audit-dark.png" alt="DeepSight Wallet Equity Audit dashboard preview" class="landing-showcase-shot landing-audit-shot-dark" loading="lazy" />
          </div>
        </section>

        <section class="feature-split landing-reveal" id="landing-wrapped-section">
          <div>
            <h2 class="feature-title">Relive your year with 2026 Solana Stocks Wrapped</h2>
            <p class="feature-body">
              Turn any Solana wallet or featured equity whale into a 9:16 FOMO-style recap video with audio—highlighting 2026 equity PnL, biggest stock buys, longest trading streak, and top convictions.
            </p>
            <div class="feature-cta-row"><a href="/app/wrapped" data-link class="btn-primary">Open 2026 Stocks Wrapped</a></div>
          </div>
          <div class="feature-visual landing-shot-frame">
            <img src="/landing-stocks-wrapped.png" alt="2026 Solana Stock Trading Wrapped preview" class="landing-showcase-shot" loading="lazy" />
          </div>
        </section>

        <section class="landing-reveal">
          <h2 class="feature-title" style="text-align:center;margin-bottom:24px;">Got Questions? We've Got Answers</h2>
          ${renderBouncyAccordionHtml()}
        </section>
      </main>
      ${renderPublicFooter()}
    </div>
  `;
  updateBouncyAccordionInPlace();

  // Smooth scroll reveal (fade-in + translate-up) for all landing sections
  const revealEls = Array.from(document.querySelectorAll(".landing-reveal:not(.is-visible)"));
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || typeof IntersectionObserver === "undefined") {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" }
    );
    revealEls.forEach((el) => io.observe(el));
  }

  // Hydrate landing preview card with live /api/stocks/heatmap telemetry
  fetchHeatmap()
    .then((hm) => {
      const stocks = Array.isArray(hm?.stocks) ? hm.stocks : [];
      if (stocks.length === 0 || !document.getElementById("landing-live-preview")) return;

      const bySpread = stocks.toSorted((a, b) => (b.lens3?.parity?.maxSpreadBps || 0) - (a.lens3?.parity?.maxSpreadBps || 0));
      const topSpread = bySpread[0];
      const spreadLbl = document.getElementById("landing-spread-label");
      const spreadVal = document.getElementById("landing-spread-val");
      const spreadSub = document.getElementById("landing-spread-sub");
      if (topSpread && spreadLbl && spreadVal && spreadSub) {
        const bps = Number(topSpread.lens3?.parity?.maxSpreadBps || 0);
        const cheap = topSpread.lens3?.parity?.cheapestWrapper?.symbol || topSpread.underlyingSymbol;
        const rich = topSpread.lens3?.parity?.richestWrapper?.symbol || topSpread.underlyingSymbol;
        const wCount = (topSpread.wrappers || []).length;
        spreadLbl.textContent = `${topSpread.underlyingSymbol} Cross-Issuer Spread`;
        spreadVal.textContent = `${bps} bps`;
        spreadSub.textContent =
          wCount > 1 && cheap !== rich
            ? `${cheap} cheapest vs. ${rich} across ${wCount} wrappers`
            : `${wCount} Solana wrapper tracked live`;
      }

      const withDrift = stocks.filter((s) => typeof s.lens3?.parity?.offHoursDriftBps === "number");
      const byDrift = withDrift.toSorted(
        (a, b) => Math.abs(b.lens3.parity.offHoursDriftBps) - Math.abs(a.lens3.parity.offHoursDriftBps)
      );
      const topDrift = byDrift[0] || topSpread;
      const driftLbl = document.getElementById("landing-drift-label");
      const driftVal = document.getElementById("landing-drift-val");
      const driftSub = document.getElementById("landing-drift-sub");
      if (topDrift && driftLbl && driftVal && driftSub) {
        const dBps = topDrift.lens3?.parity?.offHoursDriftBps;
        driftLbl.textContent = `${topDrift.underlyingSymbol} Off-Hours Drift`;
        driftVal.textContent = fmtBps(dBps);
        driftVal.style.color =
          typeof dBps !== "number" ? "var(--muted)" : dBps >= 0 ? "var(--positive)" : "var(--danger)";
        driftSub.textContent = `${topDrift.lens2?.offHoursVolumeSharePct ?? 0}% off-hours share vs. 16:00 ET close`;
      }

      const byVol = stocks.toSorted((a, b) => (b.lens2?.totalVolumeUsd || 0) - (a.lens2?.totalVolumeUsd || 0));
      const topFlow = byVol[0] || topSpread;
      const flowLbl = document.getElementById("landing-flow-label");
      const flowChip = document.getElementById("landing-flow-chip");
      const flowTitle = document.getElementById("landing-flow-title");
      const flowOrg = document.getElementById("landing-flow-organic");
      const flowAnom = document.getElementById("landing-flow-anomalous");
      if (topFlow && flowLbl && flowChip && flowTitle && flowOrg && flowAnom) {
        const dir = topFlow.lens1?.smartMoneyDirection || "NEUTRAL";
        const anomPct = Math.max(0, Math.min(100, Number(topFlow.lens2?.anomalousSharePct || 0)));
        const orgPct = Math.max(0, 100 - anomPct);
        flowLbl.textContent = `24/7 Equity Session Flow (${topFlow.underlyingSymbol})`;
        flowChip.textContent = dir;
        flowChip.className = `kpi-chip ${dir === "BULLISH" ? "chip-positive" : dir === "BEARISH" ? "chip-danger" : "chip-amber"}`;
        flowTitle.textContent = `${fmtUsd(topFlow.lens2?.totalVolumeUsd || 0)} sampled · ${orgPct.toFixed(0)}% organic flow`;
        flowOrg.style.width = `${orgPct}%`;
        flowAnom.style.width = `${anomPct}%`;
      }

      // Hydrate Hero Live Solana Equities Tape
      const heroTape = document.getElementById("landing-hero-tape");
      const heroCount = document.getElementById("landing-tape-count");
      const heroRes = document.getElementById("landing-hero-reserve");
      if (heroTape) {
        const preferred = ["NVDA", "TSLA", "SPY", "CRCL", "QQQ"];
        const picked = [];
        for (const sym of preferred) {
          const found = stocks.find((s) => String(s.underlyingSymbol || "").toUpperCase() === sym);
          if (found && picked.length < 3) picked.push(found);
        }
        for (const st of stocks) {
          if (picked.length >= 3) break;
          if (!picked.includes(st)) picked.push(st);
        }
        const totalRes = stocks.reduce((acc, s) => acc + Number(s.lens3?.totalSolanaReserveUsd || 0), 0);
        if (heroCount) heroCount.textContent = `${stocks.length} Live Tickers`;
        if (heroRes && totalRes > 0) heroRes.textContent = `${fmtUsd(totalRes)} Solana DEX TVL`;
        heroTape.innerHTML = picked
          .map((st) => {
            const p = Number(st.lens3?.parity?.medianPriceUsd || st.wrappers?.[0]?.priceUsd || 0);
            const bps = Number(st.lens3?.parity?.maxSpreadBps || 0);
            const wLen = (st.wrappers || []).length;
            return `<div class="landing-hero-tape-row">
              <span><strong>${escapeHtml(st.underlyingSymbol)}</strong> <span class="muted">${wLen} wrapper${wLen === 1 ? "" : "s"}</span></span>
              <span style="display:inline-flex;gap:10px;align-items:baseline;">
                <span style="font-weight:600;">${fmtPrice(p)}</span>
                <span style="color:${bps > 50 ? "var(--accent-text)" : "var(--positive)"};font-weight:600;">${bps} bps</span>
              </span>
            </div>`;
          })
          .join("");
      }

      // Hydrate Lens 1 mini wrapper spread table
      const l1Rows = document.getElementById("landing-l1-rows");
      const l1Spread = document.getElementById("landing-l1-spread");
      const l1Stock = stocks.find((s) => (s.wrappers || []).length >= 2) || topSpread;
      if (l1Stock && l1Rows) {
        const bps = Number(l1Stock.lens3?.parity?.maxSpreadBps || 0);
        if (l1Spread) l1Spread.textContent = `${l1Stock.underlyingSymbol} · ${bps} bps`;
        const cheapest = Math.min(...(l1Stock.wrappers || []).map((w) => w.priceUsd).filter((p) => p > 0));
        l1Rows.innerHTML = (l1Stock.wrappers || [])
          .slice(0, 4)
          .map((w) => {
            const diff = cheapest > 0 ? Math.round(((w.priceUsd - cheapest) / cheapest) * 10_000) : 0;
            const badge = diff === 0 ? `<span style="color:var(--positive);font-weight:600;">Cheapest</span>` : `<span style="color:var(--accent-text);font-weight:600;">+${diff} bps</span>`;
            return `<div class="landing-mini-row">
              <span><strong>${escapeHtml(w.tokenSymbol)}</strong> <span class="muted">${escapeHtml(w.issuer)}</span></span>
              <span style="display:inline-flex;gap:10px;align-items:baseline;"><span>${fmtPrice(w.priceUsd)}</span>${badge}</span>
            </div>`;
          })
          .join("");
      }

      // Hydrate Lens 2 mini 5-session buy/sell imbalance bars
      const l2Bars = document.getElementById("landing-l2-bars");
      const l2Title = document.getElementById("landing-l2-title");
      const l2Badge = document.getElementById("landing-l2-badge");
      if (topFlow && l2Bars) {
        if (l2Title) l2Title.textContent = `Lens 2 · ${topFlow.underlyingSymbol} 24/7 Session Flow`;
        if (l2Badge) l2Badge.textContent = `${topFlow.lens2?.offHoursVolumeSharePct ?? 0}% off-hours`;
        const buckets = topFlow.lens2?.sessions || [];
        const maxVol = Math.max(1, ...buckets.map((b) => (b.buyVolumeUsd || 0) + (b.sellVolumeUsd || 0)));
        l2Bars.innerHTML = buckets
          .map((b) => {
            const tot = (b.buyVolumeUsd || 0) + (b.sellVolumeUsd || 0);
            const buyW = Math.max(tot > 0 ? 4 : 0, Math.round(((b.buyVolumeUsd || 0) / maxVol) * 100));
            const sellW = Math.max(tot > 0 && b.sellVolumeUsd > 0 ? 4 : 0, Math.round(((b.sellVolumeUsd || 0) / maxVol) * 100));
            const net = (b.buyVolumeUsd || 0) - (b.sellVolumeUsd || 0);
            return `<div class="landing-session-row">
              <span class="landing-session-lbl">${escapeHtml(SESSION_LABELS[b.session] || b.session)}</span>
              <div class="landing-session-track">
                <span style="width:${buyW}%;background:var(--positive);"></span>
                <span style="width:${sellW}%;background:var(--danger);"></span>
              </div>
              <span class="landing-session-net" style="color:${net >= 0 ? "var(--positive)" : "var(--danger)"};">${net >= 0 ? "+" : "-"}${fmtUsd(Math.abs(net))}</span>
            </div>`;
          })
          .join("");
      }
    })
    .catch(() => {});
}

function renderHowItWorksPage() {
  rootEl.innerHTML = `
    <div class="public-shell">
      ${renderPublicNav("/how-it-works")}
      <main id="main-content" class="public-container animate-page-in">
        <div class="page-header-card">
          <div>
            <h1 class="page-header-title">How DeepSight Equities Works</h1>
            <p class="page-header-desc">Three institutional microstructure lenses computed from CoinGecko RWA and Solana onchain telemetry.</p>
          </div>
          <a href="/app/stocks" data-link class="btn-primary">Open Equities Heatmap</a>
        </div>

        <div class="steps-grid">
          <div class="section-card">
            <span class="kpi-chip chip-amber" style="width:fit-content;">Lens 1</span>
            <h2 class="section-title">Ticker → Issuer → Smart-Money Graph</h2>
            <p class="muted" style="font-size:0.875rem;">
              Groups competing Solana SPL wrappers for the same underlying stock, scores top traders and large prints ($5K+) by realized Solana wallet PnL, and maps cross-wrapper arbitrageurs on an interactive force graph.
            </p>
          </div>
          <div class="section-card">
            <span class="kpi-chip chip-positive" style="width:fit-content;">Lens 2</span>
            <h2 class="section-title">24/7 Session &amp; Arb/Wash X-Ray</h2>
            <p class="muted" style="font-size:0.875rem;">
              Classifies every equity swap into U.S. RTH, After-Hours, Asia Overnight, Europe Pre-Market, and Weekend buckets—surfacing off-hours buy/sell net flow alongside flagged wash/arb volume share.
            </p>
          </div>
          <div class="section-card">
            <span class="kpi-chip chip-shadow" style="width:fit-content;">Lens 3</span>
            <h2 class="section-title">Cross-Issuer Parity &amp; DeFi Radar</h2>
            <p class="muted" style="font-size:0.875rem;">
              Computes live cross-issuer basis spreads (bps) and off-hours drift vs. the 16:00 ET close, tracks liquidity across Raydium, Orca, Meteora DAMM v2, and PumpSwap, and maps Solana DeFi pools quoted directly in tokenized stocks.
            </p>
          </div>
        </div>
      </main>
      ${renderPublicFooter()}
    </div>
  `;
}

function renderDocsPage() {
  rootEl.innerHTML = `
    <div class="public-shell">
      ${renderPublicNav("/docs")}
      <main id="main-content" class="public-container animate-page-in">
        <div class="page-header-card">
          <div>
            <h1 class="page-header-title">Equities API &amp; Solana Blinks</h1>
            <p class="page-header-desc">Server-proxied REST endpoints and Solana Actions/Blinks metadata. Data by CoinGecko API.</p>
          </div>
          <a href="/app/stocks" data-link class="btn-primary">Open Terminal</a>
        </div>

        <section class="section-card">
          <h2 class="section-title">HTTP Endpoints</h2>
          ${renderExpandableTableHtml({
            tableId: "api-docs",
            columns: [
              { label: "Endpoint" },
              { label: "Category" },
              { label: "Description", hideMobile: true },
            ],
            rows: [
              { cells: ["<code>GET /api/stocks/markets</code>", "Equities", "Lists canonical Solana tokenized equities and ETFs."] },
              { cells: ["<code>GET /api/stocks/heatmap</code>", "Equities", "Returns basis spread, off-hours drift, and smart-money bias across tracked tickers."] },
              { cells: ["<code>GET /api/stocks/:ticker</code>", "Forensics", "Full 3-lens microstructure evaluation for a canonical ticker (e.g. NVDA, TSLA, SPY)."] },
              { cells: ["<code>GET /api/stocks/rwa-quoted-pools</code>", "DeFi Radar", "Discovers Solana DEX pools quoted directly in tokenized stocks."] },
              { cells: ["<code>GET /api/stocks/wallet/:address/audit</code>", "Audit", "Full wallet tokenized equity audit across all tracked Solana RWAs."] },
              { cells: ["<code>GET /api/stocks/wallet/:address/audit/core</code>", "Audit", "Stage 1 progressive audit: balances, cost basis, and per-token equity PnL."] },
              { cells: ["<code>GET /api/stocks/wallet/:address/audit/risk</code>", "Audit", "Stage 2 progressive audit: pool exit impact, parity, risk grade, and rotation advisor."] },
              { cells: ["<code>GET /api/stocks/wallet/:address/audit/activity</code>", "Audit", "Stage 3 progressive audit: 24/7 session DNA and recent tokenized stock swaps."] },
              { cells: ["<code>GET /api/stocks/wallet/:address/wrapped</code>", "Wrapped", "Generates 2026 Solana Equities Wrapped telemetry, PnL curve, and top-5 convictions."] },
              { cells: ["<code>GET /api/actions/stock/:ticker</code>", "Blinks", "Returns Solana Actions / Blinks metadata card for sharing live ticker insights on X."] },
            ],
          })}
        </section>
      </main>
      ${renderPublicFooter()}
    </div>
  `;
}


/* ==========================================================================
   OPENRAIL SMOOTH EXPANDABLE TABLE ROWS (Mobile Chevron + CSS Grid 0fr -> 1fr)
   ========================================================================== */
const EXPAND_CHEVRON_SVG = `<svg class="expand-chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="m6 9 6 6 6-6"/></svg>`;

function renderExpandableTableHtml({ tableId, columns, rows, emptyText = "No records found.", alwaysExpandable = false }) {
  const visibleCols = columns.map((c, ci) => ({ ...c, ci })).filter((c) => !c.foldAlways);
  const totalCols = visibleCols.length + 1;
  const expandColCls = alwaysExpandable ? "col-expand-always" : "col-expand-mobile";
  const tableCls = alwaysExpandable ? "data-table data-table-expandable data-table-always-expandable" : "data-table data-table-expandable";

  const thead = `<thead><tr>${visibleCols
    .map((c) => `<th scope="col" class="${c.hideMobile ? "col-hide-mobile" : ""}">${c.label}</th>`)
    .join("")}<th scope="col" class="${expandColCls}" aria-label="Details"></th></tr></thead>`;

  if (!rows || rows.length === 0) {
    return `<div class="data-table-wrap"><table class="${tableCls}" data-expand-table="${tableId}" data-always-expandable="${alwaysExpandable ? "true" : "false"}">${thead}<tbody><tr><td colspan="${totalCols}" class="muted">${emptyText}</td></tr></tbody></table></div>`;
  }

  const tbody = rows
    .map((r, idx) => {
      const rowKey = `${tableId}-r${idx}`;
      const mainCells = visibleCols
        .map((c) => `<td class="${c.hideMobile ? "col-hide-mobile" : ""}">${r.cells[c.ci] ?? ""}</td>`)
        .join("");

      const hiddenDetails = columns
        .map((c, ci) =>
          c.foldAlways || c.hideMobile
            ? { label: c.detailLabel || c.label || "Action", value: r.cells[ci] ?? "", mobileOnly: !c.foldAlways && Boolean(c.hideMobile) }
            : null
        )
        .filter(Boolean);

      const detailHtml = hiddenDetails
        .map(
          (d) => `<div class="expand-kv-item${d.mobileOnly ? " expand-kv-mobile-only" : ""}"><dt class="expand-kv-dt">${d.label}</dt><dd class="expand-kv-dd">${d.value}</dd></div>`
        )
        .join("");

      return `
        <tr class="expand-main-row" data-expand-row="${rowKey}">
          ${mainCells}
          <td class="${expandColCls}">
            <button type="button" class="expand-toggle-btn" data-expand-btn="${rowKey}" aria-expanded="false" aria-label="Show details">
              ${EXPAND_CHEVRON_SVG}
            </button>
          </td>
        </tr>
        <tr class="expand-detail-row${alwaysExpandable ? " expand-detail-always" : ""}" data-expand-detail="${rowKey}" data-open="false">
          <td colspan="${totalCols}" class="expand-td">
            <div class="expand-shell" data-open="false">
              <div class="expand-clip">
                <div class="expand-body">
                  <dl class="expand-kv-grid">${detailHtml}</dl>
                </div>
              </div>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  return `<div class="data-table-wrap"><table class="${tableCls}" data-expand-table="${tableId}" data-always-expandable="${alwaysExpandable ? "true" : "false"}">${thead}<tbody>${tbody}</tbody></table></div>`;
}

(function bindGlobalExpandableTables() {
  if (typeof document === "undefined" || window.__dsExpandBound) return;
  window.__dsExpandBound = true;
  const toggleExpandRow = (rowKey) => {
    const detailTr = document.querySelector(`tr[data-expand-detail="${rowKey}"]`);
    const btn = document.querySelector(`button[data-expand-btn="${rowKey}"]`);
    if (!detailTr || !btn) return;
    const shell = detailTr.querySelector(".expand-shell");
    const chev = btn.querySelector(".expand-chevron");
    if (!shell) return;
    const isCurrentlyOpen = detailTr.getAttribute("data-open") === "true";
    if (!isCurrentlyOpen) {
      detailTr.setAttribute("data-ever-opened", "true");
      shell.setAttribute("data-open", "false");
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          detailTr.setAttribute("data-open", "true");
          shell.setAttribute("data-open", "true");
          btn.setAttribute("aria-expanded", "true");
          btn.setAttribute("aria-label", "Hide details");
          if (chev) chev.setAttribute("data-open", "true");
        })
      );
    } else {
      detailTr.setAttribute("data-open", "false");
      shell.setAttribute("data-open", "false");
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-label", "Show details");
      if (chev) chev.setAttribute("data-open", "false");
    }
  };

  document.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("button[data-expand-btn]");
    if (btn) {
      ev.stopPropagation();
      toggleExpandRow(btn.getAttribute("data-expand-btn"));
      return;
    }
    const tr = ev.target?.closest?.("tr[data-expand-row]");
    if (tr) {
      const tbl = tr.closest("table[data-expand-table]");
      const allowDesktop = tbl?.getAttribute("data-always-expandable") === "true";
      if (allowDesktop || window.innerWidth <= 768) {
        if (ev.target.closest("a,button,input,select,textarea,[role=button]")) return;
        toggleExpandRow(tr.getAttribute("data-expand-row"));
      }
    }
  });
})();

/* ==========================================================================
   SOLVERR FLOATING-CARD APPSHELL (Docked Sidebar + In-Place Smooth Collapse)
   ========================================================================== */

function renderSidebarNavList(pathname) {
  return `<ul class="nav-list">${MAIN_NAV.map((item) => {
    const active =
      item.href === "/app/stocks"
        ? pathname === "/app" || pathname === "/app/stocks" || pathname.startsWith("/app/stocks/")
        : pathname.startsWith(item.href);
    return `
      <li>
        <a href="${item.href}" data-link class="nav-item ${active ? "active" : ""}" title="${item.label}"${active ? ' aria-current="page"' : ""}>
          ${ICONS[item.icon]}
          <span class="sidebar-text">${item.label}</span>
        </a>
      </li>`;
  }).join("")}</ul>`;
}

function renderSidebarBody(pathname, isMobile = false) {
  const footerItemsHtml = FOOTER_NAV.map(
    (item) => `
      <li>
        <a href="${item.href}" data-link class="nav-item" title="${item.label}">
          ${ICONS[item.icon]}
          <span class="sidebar-text">${item.label}</span>
        </a>
      </li>`
  ).join("");

  return `
    <div class="sidebar-head">
      <a href="/app/stocks" data-link class="brand-link">
        ${BRAND_MARK_HTML}
        <span class="sidebar-text"><span class="brand-wordmark">DeepSight</span><span class="brand-sub">Solana Equities</span></span>
      </a>
      ${
        isMobile
          ? `<button type="button" class="icon-btn" data-action="close-drawer" aria-label="Close menu">${ICONS.close}</button>`
          : `<button type="button" class="icon-btn" data-action="toggle-sidebar" aria-label="Toggle sidebar">${ICONS.sidebar}</button>`
      }
    </div>

    ${
      isMobile
        ? ""
        : `<button type="button" class="icon-btn sidebar-search-collapsed" data-action="expand-and-search" aria-label="Search">${ICONS.search}</button>`
    }

    ${renderGlassSearchHtml({
      inputId: isMobile ? "mobile-side-search" : "desktop-side-search",
      placeholder: "Search ticker or wallet",
      ariaLabel: "Search ticker or Solana wallet",
      compact: true,
      className: "sidebar-search-expanded",
    })}

    <div class="sidebar-scroll">
      <div class="nav-group-label">Equities Terminal</div>
      ${renderSidebarNavList(pathname)}
    </div>

    <div class="sidebar-footer">
      <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" class="attribution-pill">Data by CoinGecko API</a>
      ${isMobile ? "" : themeRowHtml()}
      <ul class="nav-list">${footerItemsHtml}</ul>
      <button type="button" class="sidebar-wallet-btn" data-action="open-wallet-modal" title="Connect or manage Solana wallet">
        ${ICONS.audit}
        <span class="sidebar-text" data-global-wallet-label>${(() => {
          const s = getConnectedSolanaWallet();
          return s?.address ? `${escapeHtml(s.address.slice(0, 4))}…${escapeHtml(s.address.slice(-4))}` : "Connect Wallet";
        })()}</span>
      </button>
    </div>
  `;
}

function renderAppShell(pathname, contentHtml) {
  const collapsed = appState.sidebarCollapsed;
  rootEl.innerHTML = `
    <a href="#main-content" class="skip-link">Skip to main content</a>
    <div class="app-shell">
      <aside class="sidebar-aside">
        <div class="sidebar-card ${collapsed ? "collapsed" : ""}" id="desktop-sidebar-card">
          ${renderSidebarBody(pathname, false)}
        </div>
      </aside>

      <div class="app-main-col">
        <div class="mobile-nav">
          <div class="mobile-nav-card">
            <a href="/app/stocks" data-link class="brand-link">
              ${BRAND_MARK_HTML}
              <span class="brand-wordmark">DeepSight</span>
            </a>
            <div style="display:flex;gap:8px;align-items:center;">
              ${beuiThemeToggleHtml()}
              <button type="button" class="icon-btn" data-action="open-drawer" aria-label="Open menu">${ICONS.menu}</button>
            </div>
          </div>
        </div>

        <main id="main-content" class="app-frame animate-page-in">
          ${contentHtml}
        </main>
      </div>
    </div>

    ${
      appState.mobileDrawerOpen
        ? `<div class="drawer-root" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <div class="drawer-scrim" data-action="close-drawer"></div>
            <div class="drawer-panel">${renderSidebarBody(pathname, true)}</div>
          </div>`
        : ""
    }
  `;

  bindSiteGlassSearch("desktop-side-search", { includePages: true, showDroplets: false });
  if (appState.mobileDrawerOpen) {
    bindSiteGlassSearch("mobile-side-search", { includePages: true, showDroplets: false });
  }
}

function toggleSidebarInPlace(forceExpand = false) {
  const next = forceExpand ? false : !appState.sidebarCollapsed;
  appState.sidebarCollapsed = next;
  document.cookie = `deepsight_sidebar=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  document.getElementById("desktop-sidebar-card")?.classList.toggle("collapsed", next);
  if (appState.canvasCtrl) {
    setTimeout(() => appState.canvasCtrl?.fitToView(), 240);
  }
}

/* ==========================================================================
   VIEW 1: BASIS HEATMAP (/app/stocks)
   ========================================================================== */

async function renderBasisHeatmapPage() {
  if (!appState.heatmapCache || !appState.knownMarkets) renderAppShell("/app/stocks", renderHeatmapSkeleton());
  const [markets, heatmapData] = await Promise.all([
    fetchKnownMarkets().catch(() => []),
    fetchHeatmap().catch(() => ({ stocks: [] })),
  ]);

  const liveBySymbol = new Map();
  for (const s of heatmapData.stocks || []) {
    liveBySymbol.set(String(s.underlyingSymbol || "").toUpperCase(), s);
    liveBySymbol.set(String(s.rwaId || "").toLowerCase(), s);
  }

  const allEquities = markets.map((m, idx) => {
    const live =
      liveBySymbol.get(String(m.symbol || "").toUpperCase()) ||
      liveBySymbol.get(String(m.rwaId || "").toLowerCase()) ||
      null;
    return {
      ...m,
      catalogRank: idx + 1,
      live,
      effectivePrice: m.currentPriceUsd ?? live?.lens3?.parity?.medianPriceUsd ?? null,
      effectiveMcap: m.marketCapUsd ?? 0,
      effectiveVol: m.volume24hUsd ?? live?.lens2?.totalVolumeUsd ?? 0,
    };
  });

  const totalMcap = allEquities.reduce((a, e) => a + (e.effectiveMcap || 0), 0);
  const totalVol = allEquities.reduce((a, e) => a + (e.effectiveVol || 0), 0);
  const advancers = allEquities.filter((e) => (e.priceChange24hPct ?? 0) > 0).length;
  const decliners = allEquities.filter((e) => (e.priceChange24hPct ?? 0) < 0).length;

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Tokenized Equities Heatmap</h1>
        <p class="page-header-desc">Area-proportional squarified treemap of all ${allEquities.length} CoinGecko tokenized stocks &amp; ETFs sized by market cap or 24h volume and colored by performance. Click any tile to open its Solana 3-lens terminal.</p>
      </div>
      <div class="page-header-actions">
        ${renderGlassTabsHtml({
          id: "treemap-size-tabs",
          ariaLabel: "Size treemap tiles by",
          size: "sm",
          className: "lg-tabs-equal-2",
          value: appState.treemapSizeBy,
          options: [
            { value: "mcap", label: "Size: Market Cap" },
            { value: "volume", label: "Size: 24h Volume" },
          ],
        })}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Indexed RWAs</span></div>
        <div class="kpi-value">${allEquities.length}</div>
        <div class="kpi-sub">All tokenized stocks, ETFs &amp; commodities</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Tokenized Market Cap</span></div>
        <div class="kpi-value">${totalMcap > 0 ? fmtUsd(totalMcap) : "Live"}</div>
        <div class="kpi-sub">Aggregated across issuers</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">24h Tokenized Volume</span></div>
        <div class="kpi-value">${totalVol > 0 ? fmtUsd(totalVol) : "Live"}</div>
        <div class="kpi-sub">CEX + Solana DEX turnover</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">24h Breadth</span><span class="kpi-chip ${advancers >= decliners ? "chip-positive" : "chip-danger"}">${advancers}↑ / ${decliners}↓</span></div>
        <div class="kpi-value">${allEquities.length > 0 ? Math.round((advancers / allEquities.length) * 100) : 0}%</div>
        <div class="kpi-sub">Advancing over the last 24h</div>
      </div>
    </div>

    <section class="section-card treemap-section-card">
      <div class="treemap-topbar">
        <div class="treemap-tiers" id="treemap-tier-bar" role="tablist" aria-label="Heatmap rank tiers">
          <button type="button" role="tab" aria-selected="${appState.treemapTier === "top20" || allEquities.length <= 20 ? "true" : "false"}" class="tm-tier-btn ${appState.treemapTier === "top20" || allEquities.length <= 20 ? "active" : ""}" data-tm-tier="top20"><span class="tm-dot"></span>${allEquities.length <= 20 ? `Top ${allEquities.length}` : "Top 20"}</button>
          ${allEquities.length > 20 ? `<span class="tm-tier-sep" aria-hidden="true">›</span><button type="button" role="tab" aria-selected="${appState.treemapTier === "top21_50" ? "true" : "false"}" class="tm-tier-btn ${appState.treemapTier === "top21_50" ? "active" : ""}" data-tm-tier="top21_50"><span class="tm-dot"></span>Top 21–${Math.min(50, allEquities.length)}</button>` : ""}
          ${allEquities.length > 50 ? `<span class="tm-tier-sep" aria-hidden="true">›</span><button type="button" role="tab" aria-selected="${appState.treemapTier === "top51_100" ? "true" : "false"}" class="tm-tier-btn ${appState.treemapTier === "top51_100" ? "active" : ""}" data-tm-tier="top51_100"><span class="tm-dot"></span>Top 51–${allEquities.length}</button>` : ""}
        </div>
        <div class="treemap-controls-right">
          <div class="treemap-search-slot">
            ${renderGlassSearchHtml({
              id: "heatmap-search-form",
              inputId: "heatmap-search-input",
              value: appState.heatmapQuery,
              placeholder: `Filter ${allEquities.length} RWAs (NVDA, TSLA, TSM)`,
              ariaLabel: `Search or filter all ${allEquities.length} tokenized stocks`,
              compact: true,
            })}
          </div>
          ${renderGlassSelectHtml({
            id: "treemap-timeframe-select",
            ariaLabel: "Performance timeframe",
            value: appState.treemapTimeframe,
            options: [
              { value: "24h", label: "24H" },
              { value: "7d", label: "7D" },
              { value: "30d", label: "30D" },
            ],
          })}
          <button type="button" class="pill-btn" id="btn-share-heatmap-png" title="Download 1200×630 X-ready PNG snapshot">Share PNG</button>
        </div>
      </div>

      <div class="treemap-canvas-wrap">
        <div id="treemap-canvas" class="treemap-canvas"></div>
        <div id="treemap-tooltip" class="tooltip hidden"></div>
      </div>

      <div class="treemap-legend-bar">
        <span class="muted" id="treemap-legend-meta" style="font-size:0.75rem;">Tile area = ${appState.treemapSizeBy === "volume" ? "24h Volume" : "Market Cap"} · Color = performance (${appState.treemapTimeframe.toUpperCase()}) · Sparkline = 7d trend</span>
        <div class="tm-scale">
          <span class="tm-scale-lbl">-5%+</span>
          <span class="tm-scale-swatch" style="background:#5c1623;"></span>
          <span class="tm-scale-swatch" style="background:#38161d;"></span>
          <span class="tm-scale-swatch" style="background:#1c2326;"></span>
          <span class="tm-scale-swatch" style="background:#0f3a29;"></span>
          <span class="tm-scale-swatch" style="background:#0c5c3a;"></span>
          <span class="tm-scale-lbl">+5%+</span>
        </div>
      </div>
    </section>
  `;

  renderAppShell("/app/stocks", html);

  const getChangePct = (item) => {
    if (appState.treemapTimeframe === "7d") return item.priceChange7dPct ?? item.priceChange24hPct ?? 0;
    if (appState.treemapTimeframe === "30d") return item.priceChange30dPct ?? item.priceChange24hPct ?? 0;
    return item.priceChange24hPct ?? 0;
  };

  const getTileColors = (pct) => {
    const abs = Math.min(6, Math.abs(pct || 0));
    const t = abs / 6;
    if (pct > 0.05) {
      const bg = `rgba(${Math.round(12 - 2 * t)}, ${Math.round(46 + 46 * t)}, ${Math.round(35 + 24 * t)}, 0.94)`;
      const border = `rgba(34, 197, 94, ${(0.22 + 0.35 * t).toFixed(2)})`;
      const stroke = "#4ade80";
      return { bg, border, stroke, text: "#dcfce7" };
    }
    if (pct < -0.05) {
      const bg = `rgba(${Math.round(52 + 64 * t)}, ${Math.round(19 + 6 * t)}, ${Math.round(28 + 14 * t)}, 0.94)`;
      const border = `rgba(244, 63, 94, ${(0.24 + 0.38 * t).toFixed(2)})`;
      const stroke = "#fb7185";
      return { bg, border, stroke, text: "#ffe4e6" };
    }
    return {
      bg: "rgba(26, 32, 38, 0.92)",
      border: "rgba(148, 163, 184, 0.22)",
      stroke: "#94a3b8",
      text: "#e2e8f0",
    };
  };

  const getWeight = (item) =>
    appState.treemapSizeBy === "volume" ? (item.effectiveVol || 0) : (item.effectiveMcap || 0);

  const getTierSlice = () => {
    const q = appState.heatmapQuery.trim().toLowerCase();
    const sorted = allEquities.toSorted((a, b) => {
      const wa = getWeight(a);
      const wb = getWeight(b);
      if (wb !== wa) return wb - wa;
      return a.catalogRank - b.catalogRank;
    });
    const ranked = sorted.map((it, i) => ({ ...it, rank: i + 1 }));
    if (q) {
      return ranked.filter((it) =>
        `${it.symbol} ${it.name} ${it.rwaId}`.toLowerCase().includes(q)
      );
    }
    if (appState.treemapTier === "top21_50" && ranked.length > 20) return ranked.slice(20, 50);
    if (appState.treemapTier === "top51_100" && ranked.length > 50) return ranked.slice(50, Math.max(100, ranked.length));
    return ranked.slice(0, 20);
  };

  const renderTreemap = () => {
    const canvasEl = document.getElementById("treemap-canvas");
    const tipEl = document.getElementById("treemap-tooltip");
    const legendMeta = document.getElementById("treemap-legend-meta");
    if (!canvasEl) return;

    if (legendMeta) {
      legendMeta.textContent = `Tile area = ${appState.treemapSizeBy === "volume" ? "24h Volume" : "Market Cap"} · Color = performance (${appState.treemapTimeframe.toUpperCase()}) · Sparkline = 7d trend`;
    }

    const slice = getTierSlice();

    if (slice.length === 0) {
      canvasEl.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;"><p class="muted">No matching tokenized equities found.</p></div>`;
      return;
    }

    const weighted = slice.map((it) => ({
      ...it,
      weight: appState.treemapSizeBy === "volume" ? (it.effectiveVol || 0) : (it.effectiveMcap || 0),
    }));

    const isMobileViewport = typeof window !== "undefined" && window.innerWidth <= 720;
    const canvasWrap = canvasEl.parentElement;
    let virtW = 1000;
    let virtH = 580;
    if (isMobileViewport) {
      const cnt = weighted.length;
      virtW = 360;
      virtH = cnt <= 8 ? 560 : cnt <= 22 ? 960 : cnt <= 35 ? 1260 : 1620;
      if (canvasWrap) canvasWrap.style.height = `${virtH}px`;
    } else if (canvasWrap) {
      canvasWrap.style.height = "";
    }

    const rects = computeSquarifiedTreemap(weighted, virtW, virtH);
    canvasEl.innerHTML = rects
      .map((r) => {
        const it = r.item;
        const pct = getChangePct(it);
        const colors = getTileColors(pct);
        const pctLabel = `${pct >= 0 ? "+" : ""}${Number(pct || 0).toFixed(2)}%`;
        const isLarge = isMobileViewport ? r.areaPct >= 7.0 : r.areaPct >= 5.5;
        const isMedium = isMobileViewport ? r.areaPct >= 3.0 : r.areaPct >= 2.2;
        const isTiny = isMobileViewport ? (r.widthPct < 26 || r.heightPct < 4.5) : (r.widthPct < 9 || r.heightPct < 12);
        const isTop3 = it.rank <= 3;
        const top3Border =
          it.rank === 1
            ? "rgba(250, 204, 21, 0.72)"
            : it.rank === 2
              ? "rgba(244, 114, 182, 0.65)"
              : it.rank === 3
                ? "rgba(251, 146, 60, 0.65)"
                : colors.border;

        const safeImg = safeHttpUrl(it.image);
        const iconHtml = safeImg
          ? `<img src="${escapeHtml(safeImg)}" alt="" class="tm-icon" loading="lazy" />`
          : `<span class="tm-monogram">${escapeHtml(String(it.symbol || "").slice(0, 2))}</span>`;

        const sparkHtml =
          !isTiny &&
          r.heightPct >= (isMobileViewport ? 8.5 : 22) &&
          r.widthPct >= (isMobileViewport ? 30 : 14) &&
          Array.isArray(it.sparkline7d) &&
          it.sparkline7d.length >= 2
            ? renderSparklineSvg(it.sparkline7d, colors.stroke)
            : "";

        return `
          <a
            href="/app/stocks/${encodeURIComponent(it.rwaId)}"
            data-link
            class="tm-tile ${isLarge ? "tm-lg" : isMedium ? "tm-md" : "tm-sm"} ${isTop3 ? "tm-top3" : ""}"
            data-tm-rwa="${escapeHtml(it.rwaId)}"
            style="left:${r.leftPct}%;top:${r.topPct}%;width:${r.widthPct}%;height:${r.heightPct}%;--tm-bg:${colors.bg};--tm-border:${top3Border};--tm-text:${colors.text};"
          >
            <div class="tm-tile-inner">
              <div class="tm-head">
                <div class="tm-id-wrap">
                  ${!isTiny ? iconHtml : ""}
                  <span class="tm-sym">${escapeHtml(it.symbol)}</span>
                </div>
                ${isTop3 ? `<span class="tm-rank tm-rank-${it.rank}">#${it.rank}</span>` : isMedium ? `<span class="tm-rank-sub">#${it.rank}</span>` : ""}
              </div>
              <div class="tm-metric">${pctLabel}</div>
              ${isLarge && it.effectivePrice ? `<div class="tm-sub">${fmtPrice(it.effectivePrice)} · ${it.effectiveMcap > 0 ? fmtUsd(it.effectiveMcap) : escapeHtml(it.name)}</div>` : isMedium && it.effectiveMcap > 0 ? `<div class="tm-sub">${fmtUsd(it.effectiveMcap)}</div>` : ""}
              ${sparkHtml}
            </div>
          </a>
        `;
      })
      .join("");

    const itemMap = new Map(slice.map((it) => [it.rwaId, it]));
    canvasEl.querySelectorAll(".tm-tile").forEach((tile) => {
      tile.addEventListener("mouseenter", () => {
        const it = itemMap.get(tile.getAttribute("data-tm-rwa"));
        if (!it || !tipEl) return;
        const pct = getChangePct(it);
        const liveBadge = it.live
          ? `<div style="margin-top:4px;font-size:0.74rem;color:var(--accent-text);">Solana Spread: <strong>${it.live.lens3.parity.maxSpreadBps} bps</strong> · DEX Reserve: ${fmtUsd(it.live.lens3.totalSolanaReserveUsd)}</div>`
          : "";
        tipEl.innerHTML = `
          <div style="font-weight:700;font-size:0.86rem;">#${Number(it.rank) || 0} ${escapeHtml(it.symbol)} · ${escapeHtml(it.name)}</div>
          <div style="font-size:0.78rem;margin-top:3px;">
            Price: <strong>${it.effectivePrice ? fmtPrice(it.effectivePrice) : "N/A"}</strong> ·
            ${appState.treemapTimeframe.toUpperCase()}: <strong style="color:${pct >= 0 ? "var(--positive)" : "var(--danger)"};">${pct >= 0 ? "+" : ""}${Number(pct || 0).toFixed(2)}%</strong>
          </div>
          <div style="font-size:0.75rem;opacity:0.85;margin-top:2px;">
            MCap: ${it.effectiveMcap > 0 ? fmtUsd(it.effectiveMcap) : "N/A"} · 24h Vol: ${it.effectiveVol > 0 ? fmtUsd(it.effectiveVol) : "N/A"}
          </div>
          ${liveBadge}
        `;
        tipEl.classList.remove("hidden");
      });
      tile.addEventListener("mousemove", (e) => {
        if (!tipEl) return;
        const wrapRect = canvasEl.getBoundingClientRect();
        const x = Math.min(wrapRect.width - 260, Math.max(8, e.clientX - wrapRect.left + 14));
        const y = Math.min(wrapRect.height - 110, Math.max(8, e.clientY - wrapRect.top + 14));
        tipEl.style.left = `${x}px`;
        tipEl.style.top = `${y}px`;
      });
      tile.addEventListener("mouseleave", () => {
        tipEl?.classList.add("hidden");
      });
    });
  };

  document.getElementById("treemap-tier-bar")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tm-tier]");
    if (!btn) return;
    appState.treemapTier = btn.getAttribute("data-tm-tier");
    document.querySelectorAll("[data-tm-tier]").forEach((b) => {
      const isSelected = b.getAttribute("data-tm-tier") === appState.treemapTier;
      b.classList.toggle("active", isSelected);
      b.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
    renderTreemap();
  });

  bindGlassTabs(rootEl, "treemap-size-tabs", (val) => {
    appState.treemapSizeBy = val;
    renderTreemap();
  });

  setGlassSelectDisplay(rootEl, "treemap-timeframe-select", appState.treemapTimeframe.toUpperCase());
  bindGlassSelect(rootEl, "treemap-timeframe-select", (val) => {
    appState.treemapTimeframe = val;
    setGlassSelectDisplay(rootEl, "treemap-timeframe-select", val.toUpperCase());
    renderTreemap();
  });

  bindGlassSearch(rootEl, "heatmap-search-input", {
    layers: buildEquitySearchLayers(false),
    showDroplets: false,
    emptyText: "No matching tokenized equity in CoinGecko catalog.",
    onQueryChange: (val) => {
      appState.heatmapQuery = val;
      renderTreemap();
    },
    onSelect: (item) => {
      if (item.href) navigate(item.href);
    },
    onSubmitRaw: (val) => {
      const matched = resolveKnownMarket(val, allEquities);
      if (matched) {
        navigate(`/app/stocks/${encodeURIComponent(matched.rwaId || matched.symbol)}`);
      } else {
        appState.heatmapQuery = val;
        renderTreemap();
      }
    },
  });

  document.getElementById("btn-share-heatmap-png")?.addEventListener("click", async (evBtn) => {
    const btn = evBtn.currentTarget;
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Rendering PNG...";
    const slice = getTierSlice();
    const tierLabel =
      appState.treemapTier === "top20"
        ? "Top 20 RWAs"
        : appState.treemapTier === "top21_50"
          ? "Top 21–50 RWAs"
          : `Top 51–${Math.max(51, allEquities.length)} RWAs`;
    const rankOffset =
      appState.treemapTier === "top20" ? 0 : appState.treemapTier === "top21_50" ? 20 : 50;
    const sizeLabel = appState.treemapSizeBy === "volume" ? "24h Volume" : "Market Cap";
    const totalMcapUsd = allEquities.reduce((acc, m) => acc + (Number(m.marketCapUsd) || 0), 0);
    const totalVolUsd = allEquities.reduce((acc, m) => acc + (Number(m.volume24hUsd) || 0), 0);
    const advCount = allEquities.filter((m) => (Number(m.priceChange24hPct) || 0) >= 0).length;
    const breadthPct = allEquities.length > 0 ? (advCount / allEquities.length) * 100 : null;
    try {
      await downloadTreemapShareCardPng({
        items: slice,
        tierLabel,
        timeframeLabel: appState.treemapTimeframe.toUpperCase(),
        sizeLabel,
        rankOffset,
        totalMcapUsd,
        totalVolUsd,
        breadthPct,
        getChangePct,
        getWeight,
      });
      btn.textContent = "PNG Saved";
    } catch (_) {
      btn.textContent = "Export Failed";
    } finally {
      btn.disabled = false;
      setTimeout(() => { btn.textContent = prev; }, 1400);
    }
  });

  renderTreemap();
}

/* ==========================================================================
   VIEW 2: TICKER CONSOLIDATED TAPE + SMART-MONEY GRAPH (/app/stocks/:ticker)
   ========================================================================== */

async function renderStockDetailPage(ticker) {
  const sym = (ticker || "NVDA").trim().toUpperCase();
  if (!appState.stockCache.has(String(sym || "").trim().toUpperCase())) renderAppShell("/app/stocks", renderStockDetailSkeleton(sym));

  let ev;
  try {
    ev = await fetchStock(sym);
  } catch (err) {
    renderAppShell(
      "/app/stocks",
      `<div class="page-header-card"><div><a href="/app/stocks" data-link class="bubble-breadcrumb">Back to Equities Heatmap</a><h1 class="page-header-title">Could not load ${escapeHtml(sym)}</h1><p class="page-header-desc">${escapeHtml(err?.message || "Unknown error")}</p></div><a href="/app/stocks" data-link class="btn-primary">Return to Heatmap</a></div>`
    );
    return;
  }

  const graph = buildStockGraphForCanvas(ev);
  const cheapestPrice = ev.lens3.parity.cheapestWrapper?.priceUsd || 0;

  const html = `
    <div class="page-header-card">
      <div style="min-width:0;">
        <a href="/app/stocks" data-link class="bubble-breadcrumb">Back to Equities Heatmap</a>
        <h1 class="page-header-title">${escapeHtml(ev.underlyingSymbol)} <span class="muted" style="font-weight:500;font-size:1rem;">${escapeHtml(ev.underlyingName)}</span></h1>
        <div class="bubble-meta-pills">
          <span class="kpi-chip ${ev.lens3.depegSeverity === "SEVERE" ? "chip-danger" : ev.lens3.depegSeverity === "ELEVATED" ? "chip-amber" : "chip-positive"}">${escapeHtml(ev.lens3.depegSeverity)} PARITY</span>
          <span class="kpi-chip ${ev.lens1.convictionBias === "BULLISH" ? "chip-positive" : ev.lens1.convictionBias === "BEARISH" ? "chip-danger" : "chip-amber"}">${escapeHtml(ev.lens1.convictionBias)} SMART MONEY</span>
          ${renderLpDrainChip(ev.lens3.lpDrainAlert)}
          <span class="muted" style="font-size:0.78rem;">Median ${fmtPrice(ev.lens3.parity.medianPriceUsd)} · Ref Close ${ev.lens3.parity.referenceCloseUsd ? fmtPrice(ev.lens3.parity.referenceCloseUsd) : "N/A"}</span>
        </div>
      </div>
      <div class="page-header-actions stock-header-actions">
        <button type="button" class="pill-btn" id="btn-share-stock-png">Share Card (PNG)</button>
        <a href="/blink/stock/${encodeURIComponent(ev.underlyingSymbol)}" data-link class="pill-btn">Open Blink</a>
        <button type="button" class="pill-btn" id="btn-copy-blink">Copy Blink URL</button>
        <button type="button" class="pill-btn" id="btn-copy-embed">Copy Embed</button>
      </div>
    </div>

    <div class="insight-callout">
      <span><strong>Microstructure Signal:</strong> ${escapeHtml(ev.insightHeadline)}</span>
      <span class="muted" style="font-size:0.76rem;white-space:nowrap;">Risk Score ${ev.compositeRiskScore}/100 · Data by CoinGecko API</span>
    </div>

    <div id="ticker-news-strip" class="ticker-news-strip" hidden></div>

    <div class="bubble-kpi-strip">
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Cross-Issuer Spread</span>
        <span class="bubble-kpi-val" style="color:var(--accent-text);">${ev.lens3.parity.maxSpreadBps} bps</span>
        <span class="bubble-kpi-sub">${ev.wrappers.length} competing Solana wrappers</span>
      </div>
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Off-Hours Drift</span>
        <span class="bubble-kpi-val" style="color:${(ev.lens3.parity.offHoursDriftBps ?? 0) >= 0 ? "var(--positive)" : "var(--danger)"};">${fmtBps(ev.lens3.parity.offHoursDriftBps)}</span>
        <span class="bubble-kpi-sub">${ev.lens2.offHoursVolumeSharePct}% off-hours flow</span>
      </div>
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Smart-Money Net Flow</span>
        <span class="bubble-kpi-val" style="color:${ev.lens1.smartMoneyNetFlowUsd >= 0 ? "var(--positive)" : "var(--danger)"};">${ev.lens1.smartMoneyNetFlowUsd >= 0 ? "+" : "-"}${fmtUsd(Math.abs(ev.lens1.smartMoneyNetFlowUsd))}</span>
        <span class="bubble-kpi-sub">${ev.lens1.smartMoneyWalletCount} profitable wallets tracked</span>
      </div>
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Total Solana Reserve</span>
        <span class="bubble-kpi-val">${fmtUsd(ev.lens3.totalSolanaReserveUsd)}</span>
        <span class="bubble-kpi-sub">${ev.lens3.rwaQuotedPoolCount} stock-quoted DeFi pools</span>
      </div>
    </div>

    <div class="explorer-toolbar explorer-toolbar--centered">
      <div class="explorer-toolbar-spacer" aria-hidden="true"></div>
      ${renderGlassTabsHtml({
        id: "stock-lens-tabs",
        ariaLabel: "Equity Microstructure Lenses",
        size: "md",
        overflow: true,
        value: "ghost",
        options: [
          { value: "ghost", label: "1. Smart-Money Graph" },
          { value: "wash", label: "2. Arb & Anomaly X-Ray" },
          { value: "lp", label: "3. Multi-DEX Pool Core" },
        ],
      })}
      <span class="muted explorer-toolbar-attr">Data by CoinGecko API</span>
    </div>

    <div class="explorer-grid">
      <div class="canvas-card">
        <div class="canvas-header-bar">
          <div class="canvas-header-meta">
            <strong id="stock-lens-title">Lens 1 · Ticker → Wrapper → Smart-Money Graph</strong>
            <span id="stock-lens-desc">Green bubbles = stock wrappers · Amber dashed bubbles = profitable Solana whales ($25K+ PnL) · Solid cyan line = primary wrapper trading link · Dashed purple line = cross-issuer arb across multiple wrappers.</span>
          </div>
          <div class="canvas-actions">
            <button type="button" id="btn-reset" class="pill-btn">Fit View</button>
            <button type="button" id="btn-physics" class="pill-btn">Pause</button>
          </div>
        </div>
        <div class="canvas-viewport bubble-canvas-viewport">
          <canvas id="graph-canvas"></canvas>
          <div class="canvas-legend" id="exp-legend">
            <span><i class="dot" style="background:var(--positive)"></i> Wrapper Pool</span>
            <span><i class="dot" style="border:2px dashed var(--accent)"></i> Smart Money</span>
            <span><i class="dot" style="background:var(--info)"></i> Active Trader</span>
            <span><i class="legend-line"></i> Active Wrapper Flow</span>
            <span><i class="legend-line is-arb"></i> Cross-Issuer Arb Link</span>
            <span><i class="legend-line is-healthy"></i> Healthy Flow (Lens 2)</span>
            <span><i class="legend-line is-wash"></i> Flagged Wash Loop</span>
          </div>
          <div id="hover-tooltip" class="tooltip hidden"></div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">Node Inspector</h2>
          <div id="stock-node-inspector"><p class="muted" style="font-size:0.82rem;">Click any wrapper pool or whale bubble to inspect Solana realized PnL, issuer liquidity, and cross-wrapper links.</p></div>
        </section>

        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">DEX Liquidity Breakdown (${(ev.lens3.dexBreakdown || []).filter((d) => Number(d.reserveUsd) > 0).length || (ev.lens3.dexBreakdown || []).length})</h2>
          <div id="dex-breakdown-slot"></div>
        </section>
      </div>
    </div>

    <div class="di-grid">
      <section class="section-card di-card" id="basis-history-30d-card">
        <div class="section-head di-card-head">
          <div>
            <h2 class="section-title">30-Day Historical Basis &amp; Off-Hours Drift</h2>
            <p class="section-desc">Rolling bps divergence vs. prior U.S. regular trading hours close.</p>
          </div>
          <span class="kpi-chip chip-amber">30d</span>
        </div>
        <div class="di-card-body">
          ${renderBasisHistory30dHtml(ev.lens3.basisHistory30d, ev.underlyingSymbol)}
        </div>
      </section>

      <section class="section-card di-card" id="chain-fragmentation-card">
        <div class="section-head di-card-head">
          <div>
            <h2 class="section-title">Multi-Chain RWA Share</h2>
            <p class="section-desc">Solana DEX vs. other chains DEX vs. CEX volume split.</p>
          </div>
        </div>
        <div class="di-card-body">
          ${renderChainFragmentationHtml(ev.lens3.chainFragmentation, ev.underlyingSymbol)}
        </div>
      </section>

      <section class="section-card di-card" id="exit-slippage-card">
        <div class="section-head di-card-head">
          <div>
            <h2 class="section-title">Institutional Exit Slippage</h2>
            <p class="section-desc">Standardized sell-side impact across $50K, $100K, and $250K orders.</p>
          </div>
        </div>
        <div class="di-card-body">
          ${renderExitSlippageCardHtml(ev.lens3.exitSlippageTiers, ev.underlyingSymbol)}
        </div>
      </section>
    </div>

    <section class="section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Cross-Issuer Wrapper Comparison (${ev.wrappers.length})</h2>
          <p class="section-desc">Live parity across competing Solana SPL wrappers for ${escapeHtml(ev.underlyingSymbol)}.</p>
        </div>
      </div>
      ${renderExpandableTableHtml({
        tableId: "wrapper-comparison",
        columns: [
          { label: "Wrapper" },
          { label: "Issuer", hideMobile: true },
          { label: "Price" },
          { label: "Spread" },
          { label: "24h Volume", hideMobile: true },
          { label: "DEX Reserve", hideMobile: true },
          { label: "24h Turnover", hideMobile: true },
          { label: "Primary Venue", hideMobile: true },
        ],
        rows: (() => {
          const hasStrictLiquid = ev.wrappers.some((wr) => {
            const res = (wr.topPools || []).reduce((a, p) => a + p.reserveUsd, 0);
            return res >= 5_000 && Number(wr.volume24hUsd || 0) >= 100;
          });
          return ev.wrappers.map((w) => {
          const spreadBps = cheapestPrice > 0 ? Math.round(((w.priceUsd - cheapestPrice) / cheapestPrice) * 10_000) : 0;
          const reserve = (w.topPools || []).reduce((a, p) => a + p.reserveUsd, 0);
          const vol24h = Number(w.volume24hUsd || 0);
          const isLiquid = hasStrictLiquid
            ? reserve >= 5_000 && vol24h >= 100
            : reserve >= 5_000 || vol24h >= 100;
          const primaryDex = w.topPools[0]?.dexId || "solana";
          const spreadColor = !isLiquid ? "var(--muted)" : spreadBps >= 100 ? "var(--danger)" : spreadBps > 0 ? "var(--accent-text)" : "var(--positive)";
          const spreadLabel = !isLiquid ? "Illiquid" : spreadBps === 0 ? "Cheapest" : `${spreadBps > 0 ? "+" : ""}${spreadBps} bps`;
          const vel =
            reserve > 0 && vol24h > 0
              ? (ev.lens3.wrapperVelocities || []).find((v) => v.mint === w.mint) || null
              : null;
          return {
            cells: [
              `<strong>${escapeHtml(w.tokenSymbol)}</strong>`,
              escapeHtml(w.issuer),
              fmtPrice(w.priceUsd),
              `<span style="color:${spreadColor};font-weight:600;">${spreadLabel}</span>`,
              fmtUsd(w.volume24hUsd),
              fmtUsd(reserve),
              renderWrapperTurnoverCellHtml(vel),
              `<span class="kpi-chip chip-amber">${escapeHtml(primaryDex)}</span>`,
            ],
          };
        });
        })(),
      })}
    </section>

    ${
      (ev.lens3.rwaTickers || []).length > 0
        ? `<section class="section-card">
            <div class="section-head">
              <div>
                <h2 class="section-title">Global RWA Venues — CEX &amp; DEX (${ev.lens3.rwaTickers.length})</h2>
                <p class="section-desc">Cross-venue tokenized equity quotes from CoinGecko /rwas/${escapeHtml(ev.rwaId)}/tickers.</p>
              </div>
            </div>
            <div id="rwa-tickers-slot"></div>
          </section>`
        : ""
    }
  `;

  renderAppShell("/app/stocks", html);

  const rwaTickersList = ev.lens3.rwaTickers || [];
  if (rwaTickersList.length > 0) {
    const TICKERS_PAGE_SIZE = 7;
    let tickersPage = 1;
    const renderRwaTickersTable = () => {
      const slot = document.getElementById("rwa-tickers-slot");
      if (!slot) return;
      const totalPages = Math.max(1, Math.ceil(rwaTickersList.length / TICKERS_PAGE_SIZE));
      tickersPage = Math.min(tickersPage, totalPages);
      const slice = rwaTickersList.slice((tickersPage - 1) * TICKERS_PAGE_SIZE, tickersPage * TICKERS_PAGE_SIZE);
      slot.innerHTML = `
        ${renderExpandableTableHtml({
          tableId: `rwa-venues-p${tickersPage}`,
          columns: [
            { label: "Venue" },
            { label: "Pair", hideMobile: true },
            { label: "Last Price" },
            { label: "24h Volume" },
            { label: "Status", hideMobile: true },
          ],
          rows: slice.map((t) => {
            const badgeCls = t.isAnomaly ? "chip-danger" : t.isStale ? "chip-amber" : "chip-positive";
            const badgeTxt = t.isAnomaly ? "Anomaly" : t.isStale ? "Stale" : "Live";
            const cleanSide = (sym, isBase) => {
              const v = String(sym || "").trim();
              if (!v) return isBase ? ev.underlyingSymbol : "USD";
              if (/^0x[0-9a-f]{20,}$/i.test(v) || /^[A-Za-z0-9]{26,}$/.test(v)) {
                return isBase ? ev.underlyingSymbol : "USD";
              }
              return v;
            };
            const pairStr = `${cleanSide(t.base, true)} / ${cleanSide(t.target, false)}`;
            return {
              cells: [
                `<strong>${escapeHtml(t.market)}</strong>`,
                escapeHtml(pairStr),
                fmtPrice(t.lastUsd),
                fmtUsd(t.volumeUsd),
                `<span class="kpi-chip ${badgeCls}">${badgeTxt}</span>`,
              ],
            };
          }),
        })}
        ${
          totalPages > 1
            ? `<div style="margin-top:12px;display:flex;justify-content:center;">${renderBeuiPaginationHtml({
                id: "rwa-tickers-pager",
                page: tickersPage,
                totalPages,
                siblings: 1,
                boundaries: 1,
              })}</div>`
            : ""
        }
      `;
      if (totalPages > 1) {
        bindBeuiPagination(slot, "rwa-tickers-pager", (nextPage) => {
          tickersPage = nextPage;
          renderRwaTickersTable();
        });
      }
    };
    renderRwaTickersTable();
  }

  const DEX_PAGE_SIZE = 5;
  let dexPage = 1;
  const renderDexBreakdown = () => {
    const slot = document.getElementById("dex-breakdown-slot");
    if (!slot) return;
    const rawAll = ev.lens3.dexBreakdown || [];
    const funded = rawAll.filter((d) => Number(d.reserveUsd) > 0);
    const all = funded.length > 0 ? funded : rawAll;
    if (all.length === 0) {
      slot.innerHTML = `<p class="muted" style="font-size:0.82rem;">No DEX pools indexed.</p>`;
      return;
    }
    const totalPages = Math.max(1, Math.ceil(all.length / DEX_PAGE_SIZE));
    dexPage = Math.min(dexPage, totalPages);
    const slice = all.slice((dexPage - 1) * DEX_PAGE_SIZE, dexPage * DEX_PAGE_SIZE);
    slot.innerHTML = `
      <div class="dex-breakdown-list">
        ${slice
          .map(
            (d) => `<div class="kv-box" style="flex-direction:row;justify-content:space-between;align-items:center;">
              <span style="font-weight:600;font-size:0.82rem;">${escapeHtml(d.dexId)} (${Number(d.poolCount) || 0})</span>
              <span style="font-weight:700;font-size:0.84rem;color:var(--accent-text);">${fmtUsd(d.reserveUsd)}</span>
            </div>`
          )
          .join("")}
      </div>
      ${
        totalPages > 1
          ? `<div style="margin-top:10px;display:flex;justify-content:center;">${renderBeuiPaginationHtml({
              id: "dex-breakdown-pager",
              page: dexPage,
              totalPages,
              siblings: 1,
              boundaries: 1,
            })}</div>`
          : ""
      }
    `;
    if (totalPages > 1) {
      bindBeuiPagination(slot, "dex-breakdown-pager", (nextPage) => {
        dexPage = nextPage;
        renderDexBreakdown();
      });
    }
  };
  renderDexBreakdown();

  const canvas = document.getElementById("graph-canvas");
  const tooltip = document.getElementById("hover-tooltip");
  const renderInspector = (node) => {
    const el = document.getElementById("stock-node-inspector");
    if (!el) return;
    if (!node) {
      el.innerHTML = `<p class="muted" style="font-size:0.82rem;">Click any green wrapper or amber trader bubble to see what it means in plain English. Click the same bubble again to deselect.</p>`;
      return;
    }
    const isWrapper = String(node.id).startsWith("wrapper:");
    const isArb = node.sharedLongTailCount >= 2;
    const takeaway = isWrapper
      ? `Solana tokenized stock wrapper holding ${fmtUsd(node.holdingUsd)} in DEX liquidity at ${fmtPrice(node.avgBuyPriceUsd || 0)}.`
      : node.nodeType === "wash_actor"
        ? `Flagged for ${node.anomalousTxCount} irregular swap(s) totaling ${fmtUsd(node.anomalousVolumeUsd)} on this ticker.`
        : isArb
          ? `Proven profitable Solana trader (${fmtUsd(node.realizedPnlUsd)} all-time PnL) active across multiple ${ev.underlyingSymbol} wrappers — likely cross-issuer arbitrage.`
          : `Proven profitable Solana trader (${fmtUsd(node.realizedPnlUsd)} all-time PnL) actively trading ${ev.underlyingSymbol} on Solana.`;
    const safeSolscan = safeHttpUrl(node.solscanUrl) || "#";
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
        <a href="${escapeHtml(safeSolscan)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:700;font-size:0.86rem;">${escapeHtml(node.label || node.shortAddress)}</a>
      </div>
      <p class="inspector-takeaway">${escapeHtml(takeaway)}</p>
      <div class="kv-grid">
        <div class="kv-box"><span class="kv-label">${isWrapper ? "Wrapper Price" : "All-Time Solana PnL"}</span><span class="kv-val" style="color:var(--positive);">${isWrapper ? fmtPrice(node.avgBuyPriceUsd || 0) : fmtUsd(node.realizedPnlUsd)}</span></div>
        <div class="kv-box"><span class="kv-label">${isWrapper ? "Solana DEX Reserve" : (isArb ? "Active Wrappers" : "Unrealized PnL")}</span><span class="kv-val">${isWrapper ? fmtUsd(node.holdingUsd) : (isArb ? `${node.sharedLongTailCount} wrappers` : fmtUsd(node.unrealizedPnlUsd || 0))}</span></div>
      </div>
    `;
  };

  const ctrl = new GraphCanvasController(canvas, tooltip, { onSelectNode: renderInspector });
  ctrl.setGraph(graph, "ghost");
  appState.canvasCtrl = ctrl;

  bindGlassTabs(rootEl, "stock-lens-tabs", (lens) => {
    ctrl.setLens(lens);
    const washCount = Number(graph?.metrics?.washActorCount || 0);
    const washDesc = washCount > 0
      ? `Red dashed lines = ${washCount} flagged irregular/wash-arb loop(s) · Green solid lines = healthy organic liquidity flow.`
      : "Green solid lines = healthy organic liquidity flow (0 irregular or wash-arb loops flagged on this ticker).";
    const meta = {
      ghost: ["Lens 1 · Ticker → Wrapper → Smart-Money Graph", "Green bubbles = stock wrappers · Amber dashed bubbles = profitable Solana whales ($25K+ PnL) · Solid cyan line = primary wrapper trading link · Dashed purple line = cross-issuer arb across multiple wrappers."],
      wash: ["Lens 2 · Arb & Anomaly X-Ray", washDesc],
      lp: ["Lens 3 · Multi-DEX Pool Core", "Green bubbles = competing Solana wrapper pools · Solid cyan lines = primary active trading links into each liquidity pool."],
    };
    document.getElementById("stock-lens-title").textContent = meta[lens][0];
    document.getElementById("stock-lens-desc").textContent = meta[lens][1];
  });

  document.getElementById("btn-reset")?.addEventListener("click", () => ctrl.resetView());
  document.getElementById("btn-physics")?.addEventListener("click", (evBtn) => {
    ctrl.physicsRunning = !ctrl.physicsRunning;
    evBtn.target.textContent = ctrl.physicsRunning ? "Pause" : "Resume";
  });

  document.getElementById("btn-share-stock-png")?.addEventListener("click", (evBtn) => {
    downloadStockShareCardPng(ev);
    evBtn.target.textContent = "Card Saved!";
    setTimeout(() => { evBtn.target.textContent = "Share Card (PNG)"; }, 1400);
  });

  document.getElementById("btn-copy-blink")?.addEventListener("click", async (evBtn) => {
    const blinkUrl = `${window.location.origin}/blink/stock/${encodeURIComponent(ev.underlyingSymbol)}`;
    try {
      await navigator.clipboard.writeText(blinkUrl);
      evBtn.target.textContent = "Blink URL Copied";
      setTimeout(() => { evBtn.target.textContent = "Copy Blink URL"; }, 1400);
    } catch (_) {}
  });

  document.getElementById("btn-copy-embed")?.addEventListener("click", async (evBtn) => {
    const snippet = `<iframe src="${window.location.origin}/embed/stock/${encodeURIComponent(ev.underlyingSymbol)}" width="560" height="320" frameborder="0"></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
      evBtn.target.textContent = "Embed Copied";
      setTimeout(() => { evBtn.target.textContent = "Copy Embed"; }, 1400);
    } catch (_) {}
  });

  // Non-blocking CoinGecko /news Related Headlines strip
  const newsSlot = document.getElementById("ticker-news-strip");
  if (newsSlot) {
    fetch(`/api/stocks/${encodeURIComponent(ev.underlyingSymbol)}/news`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length === 0) {
          newsSlot.hidden = true;
          newsSlot.replaceChildren();
          return;
        }
        newsSlot.hidden = false;
        newsSlot.innerHTML = `
          <div class="news-strip-label">Related Headlines · Data by CoinGecko API</div>
          <div class="news-strip-list">
            ${items
              .slice(0, 4)
              .map((n) => {
                const href = safeHttpUrl(n.url);
                if (!href) return "";
                return `<a class="news-pill" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                  <span class="news-src">${escapeHtml(n.sourceName || "CoinGecko News")}</span>
                  <span class="news-title">${escapeHtml(n.title)}</span>
                </a>`;
              })
              .join("")}
          </div>`;
      })
      .catch(() => {
        newsSlot.hidden = true;
      });
  }
}

/* ==========================================================================
   VIEW 3: SESSION RADAR (/app/session-radar)
   ========================================================================== */

async function renderSessionXrayPage() {
  const STARTER_TICKERS = ["NVDA", "TSLA", "AAPL", "SPY", "QQQ", "COIN", "MSTR", "MSFT", "META", "GOOGL"];
  const currentTicker = (appState.sessionTicker || "NVDA").toUpperCase();

  const shellHtml = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Session Radar</h1>
        <p class="page-header-desc">Buy/sell flow attribution across U.S. RTH, After-Hours, Asia Overnight, Europe Pre-Market, and Weekend sessions.</p>
      </div>
      <div class="page-header-actions" style="flex-wrap:wrap;gap:10px;justify-content:flex-end;">
        ${renderGlassTabsHtml({
          id: "session-ticker-tabs",
          ariaLabel: "Select starter equity ticker",
          size: "sm",
          overflow: true,
          value: STARTER_TICKERS.includes(currentTicker) ? currentTicker : "",
          options: STARTER_TICKERS.map((t) => ({ value: t, label: t })),
        })}
      </div>
    </div>

    <section class="section-card" style="padding:14px 18px;position:relative;">
      ${renderGlassSearchHtml({
        id: "session-xray-search-form",
        inputId: "session-xray-search-input",
        value: STARTER_TICKERS.includes(currentTicker) ? "" : currentTicker,
        placeholder: "Type a verified tokenized stock ticker (e.g. PLTR, HOOD, AMZN, TSM, TTWO)...",
        ariaLabel: "Search any tokenized stock for Session Radar",
        submitLabel: "Scan Ticker",
      })}
      <div id="session-xray-hint" class="input-validation-hint muted">Loading verified CoinGecko tokenized equity catalog…</div>
    </section>

    <div id="session-xray-body" style="min-height:620px;display:flex;flex-direction:column;gap:16px;">
      ${renderSessionXraySkeleton()}
    </div>
  `;

  renderAppShell("/app/session-radar", shellHtml);

  let activeLoadId = 0;
  const loadTickerIntoBody = async (ticker) => {
    const clean = String(ticker || "NVDA").trim().toUpperCase();
    if (!clean) return;
    appState.sessionTicker = clean;
    appState.sessionTapePage = 1;
    const myLoadId = ++activeLoadId;

    const bodySlot = document.getElementById("session-xray-body");
    if (!bodySlot) return;
    bodySlot.style.opacity = "0.55";

    try {
      const ev = await fetchStock(clean);
      if (myLoadId !== activeLoadId) return;
      const maxSessionVol = Math.max(1, ...ev.lens2.sessions.map((s) => s.volumeUsd));

      bodySlot.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Off-Hours Share</span><span class="kpi-chip chip-amber">24/7</span></div>
            <div class="kpi-value">${ev.lens2.offHoursVolumeSharePct}%</div>
            <div class="kpi-sub">Traded outside 09:30–16:00 ET</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Sampled Volume</span><span class="kpi-chip chip-positive">Tape</span></div>
            <div class="kpi-value">${fmtUsd(ev.lens2.totalVolumeUsd)}</div>
            <div class="kpi-sub">${ev.lens2.totalTradeCount} equity swaps classified</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Anomalous Share</span><span class="kpi-chip chip-danger">Arb / Wash</span></div>
            <div class="kpi-value">${ev.lens2.anomalousVolumePct}%</div>
            <div class="kpi-sub">${ev.lens2.anomalousTradeCount} flagged swaps</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Smart-Money Bias</span><span class="kpi-chip chip-shadow">PnL</span></div>
            <div class="kpi-value">${escapeHtml(ev.lens1.convictionBias)}</div>
            <div class="kpi-sub">Net ${ev.lens1.smartMoneyNetFlowUsd >= 0 ? "+" : "-"}${fmtUsd(Math.abs(ev.lens1.smartMoneyNetFlowUsd))}</div>
          </div>
        </div>

        <section class="section-card">
          <div class="section-head">
            <div>
              <h2 class="section-title">${escapeHtml(ev.underlyingSymbol)} Session Buy / Sell Imbalance</h2>
              <p class="section-desc">Green = buy volume, crimson = sell volume, scaled relative to peak session turnover.</p>
            </div>
            <a href="/app/stocks/${encodeURIComponent(ev.underlyingSymbol)}" data-link class="pill-btn">Open ${escapeHtml(ev.underlyingSymbol)} Graph</a>
          </div>
          <div class="session-bars-stack">
            ${ev.lens2.sessions
              .map((s) => {
                const widthPct = Math.max(4, Math.round((s.volumeUsd / maxSessionVol) * 100));
                const buyPct = s.buySharePct;
                return `
                <div class="session-row">
                  <span class="session-row-label">${escapeHtml(SESSION_LABELS[s.session] || s.session)}</span>
                  <div class="session-bar-track">
                    <div style="width:${widthPct}%;display:flex;height:100%;">
                      <div class="session-bar-buy" style="width:${buyPct}%"></div>
                      <div class="session-bar-sell" style="width:${(100 - buyPct).toFixed(1)}%"></div>
                    </div>
                  </div>
                  <span class="session-row-val" style="color:${s.netFlowUsd >= 0 ? "var(--positive)" : "var(--danger)"};">
                    ${s.netFlowUsd >= 0 ? "+" : "-"}${fmtUsd(Math.abs(s.netFlowUsd))}
                  </span>
                </div>`;
              })
              .join("")}
          </div>
        </section>

        <section class="section-card" id="xray-basis-30d-card">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">${escapeHtml(ev.underlyingSymbol)} 30-Day Historical Basis</h2>
              <p class="section-desc">Off-hours and weekend basis spikes vs. rolling prior U.S. RTH close.</p>
            </div>
            <span class="kpi-chip chip-amber">30d</span>
          </div>
          ${renderBasisHistory30dHtml(ev.lens3.basisHistory30d, ev.underlyingSymbol, { wide: true })}
        </section>

        <section class="section-card">
          <h2 class="section-title">Enriched Equity Tape (${ev.lens2.recentEnrichedTrades.length})</h2>
          <div id="session-tape-slot"></div>
        </section>
      `;
      bodySlot.style.opacity = "1";

      const trades = ev.lens2.recentEnrichedTrades || [];
      const renderTapePage = () => {
        const slot = document.getElementById("session-tape-slot");
        if (!slot) return;
        const totalPages = Math.max(1, Math.ceil(trades.length / TABLE_PAGE_SIZE));
        appState.sessionTapePage = Math.min(totalPages, Math.max(1, appState.sessionTapePage));
        const start = (appState.sessionTapePage - 1) * TABLE_PAGE_SIZE;
        const rows = trades.slice(start, start + TABLE_PAGE_SIZE);

        slot.innerHTML = `
          ${renderExpandableTableHtml({
            tableId: `session-tape-p${appState.sessionTapePage}`,
            emptyText: `No recent swaps indexed for ${escapeHtml(ev.underlyingSymbol)}.`,
            columns: [
              { label: "Session", hideMobile: true },
              { label: "Wrapper" },
              { label: "Side" },
              { label: "Size" },
              { label: "Wallet", hideMobile: true },
              { label: "PnL Cohort", hideMobile: true },
            ],
            rows: rows.map((tr) => {
              const shortW = tr.txFromAddress ? `${tr.txFromAddress.slice(0, 4)}...${tr.txFromAddress.slice(-4)}` : "N/A";
              const tier = tr.walletPnl?.tier || "RETAIL";
              const sideColor = tr.kind.toLowerCase() === "buy" ? "var(--positive)" : "var(--danger)";
              const tierCls = tier === "SMART_MONEY" ? "chip-amber" : tier === "PROFITABLE" ? "chip-positive" : "chip-shadow";
              return {
                cells: [
                  escapeHtml(SESSION_LABELS[tr.session] || tr.session),
                  `<strong>${escapeHtml(tr.wrapperSymbol)}</strong>`,
                  `<span style="color:${sideColor};font-weight:700;">${escapeHtml(String(tr.kind || "").toUpperCase())}</span>`,
                  fmtUsd(tr.volumeInUsd),
                  `<code>${escapeHtml(shortW)}</code>`,
                  `<span class="kpi-chip ${tierCls}">${escapeHtml(String(tier).replace("_", " "))}</span>`,
                ],
              };
            }),
          })}
          ${renderBeuiPaginationHtml({
            id: "session-tape-pagination",
            page: appState.sessionTapePage,
            totalPages,
            totalItems: trades.length,
            pageSize: TABLE_PAGE_SIZE,
          })}
        `;
        bindBeuiPagination(slot, "session-tape-pagination", (p) => {
          appState.sessionTapePage = p;
          renderTapePage();
        });
      };
      renderTapePage();
    } catch (err) {
      if (myLoadId !== activeLoadId) return;
      bodySlot.style.opacity = "1";
      bodySlot.innerHTML = `<section class="section-card"><p class="muted">Could not load 24/7 session data for <strong>${escapeHtml(clean)}</strong>: ${escapeHtml(err?.message || "Unknown error")}</p></section>`;
    }
  };

  bindGlassTabs(rootEl, "session-ticker-tabs", (nextTicker) => {
    const input = document.getElementById("session-xray-search-input");
    if (input) input.value = "";
    loadTickerIntoBody(nextTicker);
  });

  const knownMarkets = await fetchKnownMarkets().catch(() => []);
  attachStructuredTickerValidation({
    formId: "session-xray-search-form",
    inputId: "session-xray-search-input",
    hintId: "session-xray-hint",
    markets: knownMarkets,
    onValidSubmit: (matched) => {
      loadTickerIntoBody(matched.rwaId || matched.symbol);
    },
  });

  await loadTickerIntoBody(currentTicker);
}

/* ==========================================================================
   VIEW 4: PARITY & STOCK-QUOTED DEFI RADAR (/app/parity-radar)
   ========================================================================== */

async function renderParityRadarPage() {
  if (!appState.heatmapCache || !appState.quotedPoolsCache) {
    renderAppShell("/app/parity-radar", renderParityRadarSkeleton());
  }
  const [heatmap, quotedRes, knownMarkets] = await Promise.all([
    fetchHeatmap(),
    appState.quotedPoolsCache
      ? Promise.resolve(appState.quotedPoolsCache)
      : fetch("/api/stocks/rwa-quoted-pools")
          .then((r) => r.json())
          .then((d) => {
            appState.quotedPoolsCache = d;
            return d;
          })
          .catch(() => ({ pools: [] })),
    fetchKnownMarkets().catch(() => []),
  ]);
  const baseStocks = heatmap.stocks || [];
  const pools = quotedRes.pools || [];
  const catalogList = Array.isArray(knownMarkets) ? knownMarkets : [];
  const activeTab = appState.parityTab === "pools" ? "pools" : "parity";

  const getMergedParityStocks = () => {
    const bySym = new Map();
    for (const s of [...baseStocks, ...(appState.parityExtraStocks || [])]) {
      const sym = String(s?.underlyingSymbol || "").toUpperCase();
      if (sym && !bySym.has(sym)) bySym.set(sym, s);
    }
    return [...bySym.values()].sort((a, b) => {
      const sa = Number(a?.lens3?.parity?.maxSpreadBps || 0);
      const sb = Number(b?.lens3?.parity?.maxSpreadBps || 0);
      if (sb !== sa) return sb - sa;
      return Number(b?.lens3?.totalLiquidityUsd || 0) - Number(a?.lens3?.totalLiquidityUsd || 0);
    });
  };

  const getUnscannedCatalogSymbols = () => {
    const loaded = new Set(getMergedParityStocks().map((s) => String(s.underlyingSymbol || "").toUpperCase()));
    const out = [];
    for (const m of catalogList) {
      const sym = String(m?.underlyingSymbol || m?.symbol || "").toUpperCase();
      if (sym && !loaded.has(sym) && !out.includes(sym)) out.push(sym);
    }
    return out;
  };

  const initialCount = getMergedParityStocks().length;
  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Cross-Issuer Parity &amp; Stock-Quoted DeFi Radar</h1>
        <p class="page-header-desc">Monitors wrapper arbitrage spreads across all tracked Solana RWAs alongside Solana DEX pools quoted directly in tokenized equities.</p>
      </div>
    </div>

    <div class="radar-big-tabs-wrap">
      ${renderGlassTabsHtml({
        id: "parity-radar-view-tabs",
        ariaLabel: "Switch between Cross-Issuer Parity Monitor and Stock-Quoted DeFi Pools",
        size: "lg",
        overflow: true,
        value: activeTab,
        options: [
          { value: "parity", label: `Cross-Issuer Parity Monitor (${initialCount})` },
          { value: "pools", label: `Stock-Quoted Solana DeFi Pools (${pools.length})` },
        ],
      })}
    </div>

    <div id="parity-radar-tab-body"></div>
  `;

  renderAppShell("/app/parity-radar", html);

  const updateParityTabBadge = () => {
    const tabBtn = document.querySelector('#parity-radar-view-tabs [data-tab-value="parity"]');
    if (tabBtn) tabBtn.textContent = `Cross-Issuer Parity Monitor (${getMergedParityStocks().length})`;
  };

  const renderPoolsPage = () => {
    const slot = document.getElementById("parity-pools-slot");
    if (!slot) return;
    if (pools.length === 0) {
      slot.innerHTML = `<p class="muted" style="font-size:0.88rem;padding:14px 4px;">No live stock-quoted Solana DEX pools were returned by CoinGecko right now. Refresh in a moment to retry.</p>`;
      return;
    }
    const totalPages = Math.max(1, Math.ceil(pools.length / TABLE_PAGE_SIZE));
    appState.parityPoolsPage = Math.min(totalPages, Math.max(1, appState.parityPoolsPage));
    const start = (appState.parityPoolsPage - 1) * TABLE_PAGE_SIZE;
    const pageRows = pools.slice(start, start + TABLE_PAGE_SIZE);

    slot.innerHTML = `
      ${renderExpandableTableHtml({
        tableId: `parity-pools-p${appState.parityPoolsPage}`,
        columns: [
          { label: "Pool Pair" },
          { label: "DEX", hideMobile: true },
          { label: "Quote Equity", hideMobile: true },
          { label: "Reserve" },
          { label: "24h Volume", hideMobile: true },
          { label: "24h Change" },
        ],
        rows: pageRows.map((p) => ({
          cells: [
            `<strong>${escapeHtml(String(p.name || "").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'"))}</strong>`,
            `<span class="kpi-chip chip-amber">${escapeHtml(p.dexId)}</span>`,
            `<strong>${escapeHtml(p.quoteSymbol)}</strong>`,
            fmtUsd(p.reserveUsd),
            fmtUsd(p.volume24hUsd),
            `<span style="color:${p.priceChange24hPct >= 0 ? "var(--positive)" : "var(--danger)"};font-weight:700;">${p.priceChange24hPct >= 0 ? "+" : ""}${p.priceChange24hPct.toFixed(2)}%</span>`,
          ],
        })),
      })}
      ${renderBeuiPaginationHtml({
        id: "parity-pools-pagination",
        page: appState.parityPoolsPage,
        totalPages,
        totalItems: pools.length,
        pageSize: TABLE_PAGE_SIZE,
      })}
    `;
    bindBeuiPagination(slot, "parity-pools-pagination", (p) => {
      appState.parityPoolsPage = p;
      renderPoolsPage();
    });
  };

  let scanningBatch = false;

  const renderParityMonitorTable = () => {
    const slot = document.getElementById("parity-monitor-slot");
    const countHeading = document.getElementById("parity-monitor-heading");
    const scanBtn = document.getElementById("btn-parity-scan-more");
    if (!slot) return;

    const allStocks = getMergedParityStocks();
    const unscanned = getUnscannedCatalogSymbols();
    const totalCatalog = Math.max(allStocks.length, catalogList.length);
    if (countHeading) {
      countHeading.textContent = `Cross-Issuer Parity Monitor (${allStocks.length} of ${totalCatalog} tracked RWAs)`;
    }
    updateParityTabBadge();

    if (scanBtn) {
      if (unscanned.length === 0) {
        scanBtn.disabled = true;
        scanBtn.textContent = `All ${allStocks.length} RWAs Scanned`;
      } else if (!scanningBatch) {
        scanBtn.disabled = false;
        const nextBatch = Math.min(10, unscanned.length);
        scanBtn.textContent = `Scan +${nextBatch} More RWAs (${unscanned.length} left)`;
      }
    }

    const q = String(appState.paritySearch || "").trim().toLowerCase();
    const multiCount = allStocks.filter((s) => (s.wrappers?.length || 0) >= 2).length;
    const alertCount = allStocks.filter(
      (s) => s.lens3?.depegSeverity === "SEVERE" || s.lens3?.depegSeverity === "ELEVATED"
    ).length;

    const filterBtns = document.querySelectorAll("[data-parity-filter]");
    filterBtns.forEach((btn) => {
      const f = btn.getAttribute("data-parity-filter");
      btn.classList.toggle("active", f === appState.parityFilter);
      if (f === "all") btn.textContent = `All (${allStocks.length})`;
      if (f === "multi") btn.textContent = `Multi-Wrapper (${multiCount})`;
      if (f === "alert") btn.textContent = `Elevated / Severe (${alertCount})`;
    });

    const filtered = allStocks.filter((s) => {
      if (appState.parityFilter === "multi" && (s.wrappers?.length || 0) < 2) return false;
      if (
        appState.parityFilter === "alert" &&
        s.lens3?.depegSeverity !== "SEVERE" &&
        s.lens3?.depegSeverity !== "ELEVATED"
      ) {
        return false;
      }
      if (q) {
        const sym = String(s.underlyingSymbol || "").toLowerCase();
        const name = String(s.underlyingName || "").toLowerCase();
        if (!sym.includes(q) && !name.includes(q)) return false;
      }
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / TABLE_PAGE_SIZE));
    appState.parityPage = Math.min(totalPages, Math.max(1, appState.parityPage));
    const start = (appState.parityPage - 1) * TABLE_PAGE_SIZE;
    const pageRows = filtered.slice(start, start + TABLE_PAGE_SIZE);

    if (filtered.length === 0) {
      const exactCatalogMatch = q
        ? catalogList.find(
            (m) =>
              String(m.underlyingSymbol || "").toLowerCase() === q ||
              String(m.underlyingName || "").toLowerCase().includes(q)
          )
        : null;
      slot.innerHTML = exactCatalogMatch
        ? `<div style="padding:18px 8px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <span class="muted" style="font-size:0.88rem;"><strong>${escapeHtml(exactCatalogMatch.underlyingSymbol)}</strong> (${escapeHtml(exactCatalogMatch.underlyingName)}) is in the verified Solana RWA catalog but hasn't been scanned yet.</span>
            <button type="button" class="btn-primary" id="btn-parity-scan-single" data-sym="${escapeHtml(exactCatalogMatch.underlyingSymbol)}">Scan ${escapeHtml(exactCatalogMatch.underlyingSymbol)} Now</button>
          </div>`
        : `<p class="muted" style="font-size:0.88rem;padding:16px 4px;">No scanned RWAs match your current filter. Click "Scan More RWAs" above or clear your filter.</p>`;

      document.getElementById("btn-parity-scan-single")?.addEventListener("click", async (evBtn) => {
        const sym = evBtn.currentTarget.getAttribute("data-sym");
        if (!sym) return;
        evBtn.currentTarget.disabled = true;
        evBtn.currentTarget.textContent = `Scanning ${sym}...`;
        try {
          const res = await fetch(`/api/stocks/heatmap?tickers=${encodeURIComponent(sym)}`);
          if (res.ok) {
            const data = await res.json();
            for (const st of data.stocks || []) {
              appState.parityExtraStocks.push(st);
              appState.stockCache.set(st.underlyingSymbol.toUpperCase(), st);
            }
          }
        } catch (_) {}
        renderParityMonitorTable();
      });
      return;
    }

    slot.innerHTML = `
      ${renderExpandableTableHtml({
        tableId: `parity-monitor-p${appState.parityPage}`,
        columns: [
          { label: "Ticker" },
          { label: "Wrappers", hideMobile: true },
          { label: "Cheapest Wrapper", hideMobile: true },
          { label: "Richest Wrapper", hideMobile: true },
          { label: "Spread" },
          { label: "Off-Hours Drift", hideMobile: true },
          { label: "$100K Exit", hideMobile: true },
          { label: "Parity" },
          { label: "", detailLabel: "Terminal", hideMobile: true },
        ],
        rows: pageRows.map((s) => {
          const wCount = s.wrappers?.length || 0;
          return {
            cells: [
              `<strong>${escapeHtml(s.underlyingSymbol)}</strong>`,
              `<span class="muted" style="font-size:0.82rem;">${wCount} ${wCount === 1 ? "wrapper" : "wrappers"}</span>`,
              s.lens3.parity.cheapestWrapper ? `${escapeHtml(s.lens3.parity.cheapestWrapper.symbol)} (${fmtPrice(s.lens3.parity.cheapestWrapper.priceUsd)})` : "N/A",
              s.lens3.parity.richestWrapper ? `${escapeHtml(s.lens3.parity.richestWrapper.symbol)} (${fmtPrice(s.lens3.parity.richestWrapper.priceUsd)})` : "N/A",
              `<span style="font-weight:600;color:var(--accent-text);">${Number(s.lens3.parity.maxSpreadBps) || 0} bps</span>`,
              fmtBps(s.lens3.parity.offHoursDriftBps),
              renderParity100kExitCellHtml(s.lens3.sunday100kSlippageBps),
              `<span style="display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="kpi-chip ${s.lens3.depegSeverity === "SEVERE" ? "chip-danger" : s.lens3.depegSeverity === "ELEVATED" ? "chip-amber" : "chip-positive"}">${escapeHtml(s.lens3.depegSeverity)}</span>${renderLpDrainChip(s.lens3.lpDrainAlert)}</span>`,
              `<a href="/app/stocks/${encodeURIComponent(s.underlyingSymbol)}" data-link class="pill-btn">Inspect</a>`,
            ],
          };
        }),
      })}
      ${
        totalPages > 1
          ? `<div style="margin-top:12px;">${renderBeuiPaginationHtml({
              id: "parity-monitor-pagination",
              page: appState.parityPage,
              totalPages,
              totalItems: filtered.length,
              pageSize: TABLE_PAGE_SIZE,
            })}</div>`
          : ""
      }
    `;
    if (totalPages > 1) {
      bindBeuiPagination(slot, "parity-monitor-pagination", (p) => {
        appState.parityPage = p;
        renderParityMonitorTable();
      });
    }
  };

  const renderActiveRadarTab = () => {
    const body = document.getElementById("parity-radar-tab-body");
    if (!body) return;
    if (appState.parityTab === "pools") {
      body.innerHTML = `
        <section class="section-card" id="parity-quoted-graph-slot" style="margin-bottom:16px;"></section>
        <section class="section-card">
          <div class="section-head">
            <div>
              <h2 class="section-title">Stock-Quoted Solana DeFi Pools (${pools.length})</h2>
              <p class="section-desc">Onchain liquidity pairs where tokenized stocks serve directly as the quote asset.</p>
            </div>
          </div>
          <div id="parity-pools-slot"></div>
        </section>
      `;
      renderStockQuotedGraph(document.getElementById("parity-quoted-graph-slot"), pools);
      renderPoolsPage();
    } else {
      const unscanned = getUnscannedCatalogSymbols();
      const nextBatch = Math.min(10, unscanned.length);
      body.innerHTML = `
        <section class="section-card">
          <div class="section-head" style="align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <h2 class="section-title" id="parity-monitor-heading">Cross-Issuer Parity Monitor (${getMergedParityStocks().length})</h2>
              <p class="section-desc">Live basis spreads and pre-close LP-drain status across competing Solana wrappers, sorted by widest spread.</p>
            </div>
            <button type="button" class="pill-btn" id="btn-parity-scan-more" ${unscanned.length === 0 ? "disabled" : ""}>
              ${unscanned.length === 0 ? `All ${getMergedParityStocks().length} RWAs Scanned` : `Scan +${nextBatch} More RWAs (${unscanned.length} left)`}
            </button>
          </div>
          <div class="parity-toolbar">
            <div class="parity-filter-pills">
              <button type="button" class="pill-btn ${appState.parityFilter === "all" ? "active" : ""}" data-parity-filter="all">All</button>
              <button type="button" class="pill-btn ${appState.parityFilter === "multi" ? "active" : ""}" data-parity-filter="multi">Multi-Wrapper</button>
              <button type="button" class="pill-btn ${appState.parityFilter === "alert" ? "active" : ""}" data-parity-filter="alert">Elevated / Severe</button>
            </div>
            <input
              type="search"
              id="parity-search-input"
              class="parity-search-input"
              aria-label="Filter or scan tokenized stock ticker"
              placeholder="Filter ticker (AAPL, COIN)"
              value="${escapeHtml(appState.paritySearch || "")}"
            />
          </div>
          <div id="parity-monitor-slot"></div>
        </section>
      `;

      body.querySelectorAll("[data-parity-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          appState.parityFilter = btn.getAttribute("data-parity-filter") || "all";
          appState.parityPage = 1;
          renderParityMonitorTable();
        });
      });

      document.getElementById("parity-search-input")?.addEventListener("input", (evInput) => {
        appState.paritySearch = evInput.target.value || "";
        appState.parityPage = 1;
        renderParityMonitorTable();
      });

      document.getElementById("btn-parity-scan-more")?.addEventListener("click", async () => {
        if (scanningBatch) return;
        const batch = getUnscannedCatalogSymbols().slice(0, 10);
        if (batch.length === 0) return;
        scanningBatch = true;
        const btn = document.getElementById("btn-parity-scan-more");
        if (btn) {
          btn.disabled = true;
          btn.textContent = `Scanning ${batch.length} RWAs...`;
        }
        try {
          const res = await fetch(`/api/stocks/heatmap?tickers=${encodeURIComponent(batch.join(","))}`);
          if (res.ok) {
            const data = await res.json();
            for (const st of data.stocks || []) {
              appState.parityExtraStocks.push(st);
              appState.stockCache.set(st.underlyingSymbol.toUpperCase(), st);
            }
          }
        } catch (_) {}
        scanningBatch = false;
        renderParityMonitorTable();
      });

      renderParityMonitorTable();

      // Auto-load up to 20 RWAs by default on Cross-Issuer Parity Monitor
      const currentMergedCount = getMergedParityStocks().length;
      if (currentMergedCount < 20 && !scanningBatch) {
        const needed = 20 - currentMergedCount;
        const initialExtra = getUnscannedCatalogSymbols().slice(0, needed);
        if (initialExtra.length > 0) {
          scanningBatch = true;
          const scanBtnInit = document.getElementById("btn-parity-scan-more");
          if (scanBtnInit) {
            scanBtnInit.disabled = true;
            scanBtnInit.textContent = `Loading ${currentMergedCount + initialExtra.length} RWAs…`;
          }
          fetch(`/api/stocks/heatmap?tickers=${encodeURIComponent(initialExtra.join(","))}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((batch) => {
              for (const st of batch?.stocks || []) {
                appState.parityExtraStocks.push(st);
                appState.stockCache.set(st.underlyingSymbol.toUpperCase(), st);
              }
            })
            .catch(() => {})
            .finally(() => {
              scanningBatch = false;
              renderParityMonitorTable();
            });
        }
      }
    }
  };

  bindGlassTabs(rootEl, "parity-radar-view-tabs", (val) => {
    appState.parityTab = val;
    renderActiveRadarTab();
  });

  renderActiveRadarTab();
}

/* ==========================================================================
   VIEW 5: WALLET EQUITY AUDIT (/app/wallet-audit)
   ========================================================================== */

async function renderWalletAuditPage() {
  const params = new URLSearchParams(window.location.search);
  const initialWallet = params.get("wallet") || appState.auditWallet || "";
  appState.auditWallet = initialWallet;

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Wallet Equity Basis &amp; Issuer-Risk Audit</h1>
        <p class="page-header-desc">Connect any Solana wallet via Wallet Standard or paste a Solana address / .sol domain to audit tokenized stock holdings, issuer concentration, and depeg warnings.</p>
      </div>
      <div class="page-header-actions">
        <button type="button" id="btn-connect-wallet" class="btn-primary">Connect Solana Wallet</button>
      </div>
    </div>

    <section class="section-card">
      ${renderGlassSearchHtml({
        id: "wallet-audit-form",
        inputId: "wallet-audit-input",
        value: initialWallet,
        placeholder: "Paste any Solana wallet address or .sol name (e.g. toly.sol)...",
        ariaLabel: "Solana wallet address to audit",
        submitLabel: "Audit Wallet",
        showIcon: false,
      })}
      <div id="wallet-audit-hint" class="input-validation-hint muted">Enter a valid Solana Base58 address (32–44 chars) or .sol / .sns domain.</div>
    </section>

    <section class="section-card" id="audit-whales-section">
      <div class="card-header" style="margin-bottom:10px;">
        <div>
          <h2 class="section-title" style="margin-bottom:2px;">Featured 2026 Solana Equity Whales</h2>
          <p class="muted" style="font-size:0.82rem;margin:0;">Click any whale wallet card to immediately audit their tokenized equity exposure.</p>
        </div>
      </div>
      <div id="audit-whale-cards" class="wrapped-whale-grid audit-whale-grid">
        <div class="wrapped-whale-card is-loading">Loading featured whale wallets…</div>
      </div>
    </section>

    <div id="wallet-audit-results">${
      initialWallet
        ? renderWalletAuditSkeleton()
        : `<section class="section-card" style="padding:28px;text-align:center;">
            <h2 class="section-title" style="margin-bottom:8px;">Ready to Audit Any Solana Wallet</h2>
            <p class="muted" style="max-width:520px;margin:0 auto 18px;font-size:0.88rem;line-height:1.5;">
              Connect any Solana wallet above (Phantom, Solflare, Backpack, OKX, Coinbase, Trust, Glow, and more), or paste a Solana wallet address to inspect its tokenized stock exposure, issuer concentration, Solana realized PnL, and active depeg warnings.
            </p>
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn-primary" id="btn-audit-demo-wallet">Audit Sample Whale Wallet (${DEMO_AUDIT_WALLET.slice(0, 4)}…${DEMO_AUDIT_WALLET.slice(-4)})</button>
            </div>
          </section>`
    }</div>
  `;

  renderAppShell("/app/wallet-audit", html);

  let activeAuditRunId = 0;

  const renderStageStripHtml = (s1, s2, s3) => {
    const pill = (num, label, state) => {
      const cls = state === "done" ? "is-done" : state === "loading" ? "is-loading" : state === "error" ? "is-error" : "";
      const indicator =
        state === "loading"
          ? `<span class="ds-dots-loader is-accent" aria-hidden="true"><i></i><i></i><i></i></span>`
          : state === "done"
            ? "✓"
            : state === "error"
              ? "!"
              : `${num}.`;
      return `<span class="audit-stage-pill ${cls}">${indicator} ${label}</span>`;
    };
    const rwaCount = Array.isArray(appState.knownMarkets) && appState.knownMarkets.length > 0 ? appState.knownMarkets.length : null;
    const step1Label = rwaCount ? `Balances & Cost Basis (${rwaCount} RWAs)` : "Balances & Cost Basis";
    return `
      <div class="audit-progress-strip" id="audit-progress-strip">
        ${pill(1, step1Label, s1)}
        ${pill(2, "Liquidity, Parity & Risk Grade", s2)}
        ${pill(3, "24/7 Session DNA & Swaps", s3)}
      </div>
    `;
  };

  const renderHoldingsTableHtml = (holdings, riskLoaded, page = 1) => {
    const totalPages = Math.max(1, Math.ceil(holdings.length / TABLE_PAGE_SIZE));
    const safePage = Math.min(totalPages, Math.max(1, page));
    const slice = holdings.slice((safePage - 1) * TABLE_PAGE_SIZE, safePage * TABLE_PAGE_SIZE);

    const tableHtml = renderExpandableTableHtml({
      tableId: `wallet-holdings-p${safePage}`,
      alwaysExpandable: true,
      emptyText: "No Solana tokenized stocks detected across 100 tracked CoinGecko RWAs.",
      columns: [
        { label: "Wrapper" },
        { label: "Issuer", hideMobile: true },
        { label: "Value" },
        { label: "Avg Entry → Live", hideMobile: true },
        { label: "Equity PnL" },
        { label: "Drift", foldAlways: true },
        { label: "Exit Impact", foldAlways: true },
        { label: "Status", foldAlways: true },
        { label: "", detailLabel: "Terminal", hideMobile: true },
      ],
      rows: slice.map((h) => {
        const eqPnl = Number(h.realizedPnlUsd || 0) + Number(h.unrealizedPnlUsd || 0);
        const hasPnl = Number(h.totalBuyCount || 0) > 0 || eqPnl !== 0;
        const pnlColor = eqPnl >= 0 ? "var(--positive)" : "var(--danger)";
        const pnlCell = hasPnl
          ? `<span style="color:${pnlColor};font-weight:700;">${eqPnl >= 0 ? "+" : "-"}${fmtUsd(Math.abs(eqPnl))}</span>`
          : `<span class="muted">—</span>`;
        const entryStr = h.averageBuyPriceUsd ? fmtPrice(h.averageBuyPriceUsd) : "—";
        const liveStr = h.livePriceUsd ? fmtPrice(h.livePriceUsd) : "—";
        const driftCell = !riskLoaded
          ? `<span class="muted">Loading…</span>`
          : `${Number(h.wrapperSpreadBps) || 0} bps · ${fmtBps(h.offHoursDriftBps)}`;
        const impactCell = !riskLoaded
          ? `<span class="muted">Scoring…</span>`
          : h.estimatedExitImpactBps != null
            ? `<span style="color:${h.estimatedExitImpactBps >= 100 ? "var(--danger)" : h.estimatedExitImpactBps >= 40 ? "var(--accent-text)" : "var(--positive)"};font-weight:600;">~${Number(h.estimatedExitImpactBps)} bps</span> <span class="muted" style="font-size:0.74rem;">(${Number(h.poolDepthSharePct || 0)}%)</span>`
            : `<span class="muted">N/A</span>`;
        const statusCell = !riskLoaded
          ? `<span class="kpi-chip chip-shadow">Checking…</span>`
          : h.depegSeverity === "UNSCORED"
            ? `<span class="kpi-chip chip-shadow">UNSCORED</span>`
            : h.warning
              ? `<span style="color:var(--danger);font-weight:600;">${escapeHtml(h.warning)}</span>`
              : `<span class="kpi-chip chip-positive">NORMAL</span>`;

        return {
          cells: [
            `<strong>${escapeHtml(h.tokenSymbol)}</strong> (${escapeHtml(h.underlyingSymbol)})`,
            escapeHtml(h.issuer),
            fmtUsd(h.valueUsd),
            `${entryStr} → ${liveStr}`,
            pnlCell,
            driftCell,
            impactCell,
            statusCell,
            `<a href="/app/stocks/${encodeURIComponent(h.underlyingSymbol)}" data-link class="pill-btn">Inspect</a>`,
          ],
        };
      }),
    });

    const pagerHtml =
      totalPages > 1
        ? `<div style="margin-top:12px;display:flex;justify-content:center;">${renderBeuiPaginationHtml({
            id: "wallet-holdings-pager",
            page: safePage,
            totalPages,
            totalItems: holdings.length,
            pageSize: TABLE_PAGE_SIZE,
          })}</div>`
        : "";

    return `${tableHtml}${pagerHtml}`;
  };

  const renderRiskAndRotationHtml = (risk) => {
    if (!risk) {
      return `
        <div class="audit-v2-grid">
          <section class="section-card">
            <h2 class="section-title" style="margin-bottom:10px;">Portfolio Risk Scorecard</h2>
            <p class="muted" style="font-size:0.84rem;margin-bottom:12px;">Evaluating pool reserves, exit slippage, off-hours drift &amp; HHI concentration…</p>
            <span class="ds-sk" style="display:block;width:100%;height:72px;border-radius:12px;"></span>
          </section>
          <section class="section-card">
            <h2 class="section-title" style="margin-bottom:10px;">Cross-Issuer Rotation Advisor</h2>
            <p class="muted" style="font-size:0.84rem;margin-bottom:12px;">Scanning competing Solana issuers for basis savings &amp; duplicate exposure…</p>
            <span class="ds-sk" style="display:block;width:100%;height:72px;border-radius:12px;"></span>
          </section>
        </div>
      `;
    }

    const sc = risk.riskScorecard;
    const isUngraded = !sc || sc.grade === "N/A" || sc.score === null;
    const gradeCls = isUngraded
      ? "audit-grade-neutral"
      : sc.grade === "A" || sc.grade === "B"
        ? "audit-grade-good"
        : sc.grade === "C"
          ? "audit-grade-watch"
          : "audit-grade-risk";

    const pillarsHtml = (sc.pillars || [])
      .map((pl) => {
        const barColor =
          pl.status === "GOOD" ? "var(--positive)" : pl.status === "WATCH" ? "var(--accent)" : "var(--danger)";
        const chipCls =
          pl.status === "GOOD" ? "chip-positive" : pl.status === "WATCH" ? "chip-amber" : "chip-danger";
        return `
          <div class="audit-pillar-row">
            <div class="audit-pillar-head">
              <span><strong>${escapeHtml(pl.label)}</strong> · <span class="muted">${escapeHtml(pl.detail)}</span></span>
              <span class="kpi-chip ${chipCls}">${escapeHtml(pl.status)} ${Number(pl.score) || 0}</span>
            </div>
            <div class="audit-pillar-track">
              <div class="audit-pillar-fill" style="width:${Math.max(4, Math.min(100, Number(pl.score) || 0))}%;background:${barColor};"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const flagsHtml =
      (sc.flags || []).length > 0
        ? `<div class="audit-flags-list">${sc.flags.map((f) => `<div class="audit-flag-item">${ICONS.alert}<span>${escapeHtml(f)}</span></div>`).join("")}</div>`
        : `<p class="muted" style="font-size:0.8rem;margin-top:10px;">No critical custodial, slippage, or LP drain flags detected.</p>`;

    const rotations = risk.rotationSuggestions || [];
    const rotationHtml =
      rotations.length > 0
        ? `<div class="audit-rotation-list">${rotations
            .map((r) => {
              const isDup = r.type === "duplicate_exposure";
              const badge = isDup
                ? `<span class="kpi-chip chip-shadow">Duplicate Underlying</span>`
                : `<span class="kpi-chip chip-positive">Save ~${Number(r.spreadSavingsBps) || 0} bps (${fmtUsd(r.estimatedSavingsUsd)})</span>`;
              return `
                <div class="audit-rotation-card">
                  <div class="audit-rotation-top">
                    <strong>${escapeHtml(r.underlyingSymbol)} · ${escapeHtml(r.fromSymbol)}</strong>
                    ${badge}
                  </div>
                  <div>${escapeHtml(r.message)}</div>
                </div>
              `;
            })
            .join("")}</div>`
        : `<p class="muted" style="font-size:0.84rem;line-height:1.5;">${
            isUngraded
              ? "No held equity wrappers to evaluate for cross-issuer rotation."
              : "All held wrappers are already near optimal Solana parity with no duplicate-issuer fragmentation detected."
          }</p>`;

    return `
      <div class="audit-v2-grid">
        <section class="section-card">
          <div class="audit-grade-header">
            <div class="audit-grade-badge ${gradeCls}">${escapeHtml(sc.grade)}</div>
            <div>
              <h2 class="section-title" style="margin-bottom:2px;">Portfolio Risk Scorecard (${isUngraded ? "Not Graded" : `${Number(sc.score) || 0}/100`})</h2>
              <p class="muted" style="font-size:0.8rem;margin:0;">${
                isUngraded
                  ? "Requires at least one held Solana tokenized equity position."
                  : `HHI ${Number(sc.hhi || 0).toLocaleString()} · Weighted across issuer custody, exit depth, drift &amp; LP health.`
              }</p>
            </div>
          </div>
          ${
            isUngraded
              ? `<p class="muted" style="font-size:0.84rem;line-height:1.5;margin-top:8px;">No Solana tokenized equity positions detected in this wallet, so no issuer custody, exit liquidity, or parity risk grade can be assigned.</p>`
              : `<div class="audit-pillars-list">${pillarsHtml}</div>${flagsHtml}`
          }
        </section>

        <section class="section-card">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">Cross-Issuer Rotation Advisor (${rotations.length})</h2>
              <p class="section-desc">Live wrapper basis arbitrage &amp; duplicate-underlying exposure checks.</p>
            </div>
          </div>
          ${rotationHtml}
        </section>
      </div>
    `;
  };

  const renderActivityHtml = (activity, swapsPage) => {
    if (!activity) {
      return `
        <section class="section-card" style="margin-top:16px;">
          <h2 class="section-title" style="margin-bottom:8px;">24/7 Trading Session DNA &amp; Recent Stock Swaps</h2>
          <p class="muted" style="font-size:0.84rem;margin-bottom:12px;">Classifying recent Solana equity swaps across U.S. RTH, After-Hours, Asia Overnight &amp; Weekend…</p>
          <span class="ds-sk" style="display:block;width:100%;height:84px;border-radius:12px;"></span>
        </section>
      `;
    }

    const maxSessionVol = Math.max(1, ...(activity.sessions || []).map((s) => s.volumeUsd || 0));
    const sessionsHtml = (activity.sessions || [])
      .map((s) => {
        const w = s.volumeUsd > 0 ? Math.max(4, Math.round((s.volumeUsd / maxSessionVol) * 100)) : 0;
        const buyPct = s.volumeUsd > 0 ? Math.round((s.buyVolumeUsd / s.volumeUsd) * 100) : 50;
        return `
          <div class="session-row">
            <span class="session-row-label">${escapeHtml(SESSION_LABELS[s.session] || s.session)}</span>
            <div class="session-bar-track">
              <div style="width:${w}%;display:flex;height:100%;">
                <div class="session-bar-buy" style="width:${buyPct}%"></div>
                <div class="session-bar-sell" style="width:${100 - buyPct}%"></div>
              </div>
            </div>
            <span class="session-row-val">${Number(s.sharePct) || 0}% <span class="muted" style="font-size:0.74rem;">(${fmtUsd(s.volumeUsd)})</span></span>
          </div>
        `;
      })
      .join("");

    const dexHtml =
      (activity.preferredDexes || []).length > 0
        ? `<div class="audit-dex-pills">${activity.preferredDexes
            .map(
              (d) =>
                `<span class="audit-dex-pill"><strong>${escapeHtml(d.dex)}</strong> ${Number(d.sharePct) || 0}% (${Number(d.tradeCount) || 0} tx)</span>`
            )
            .join("")}</div>`
        : "";

    const swaps = activity.recentSwaps || [];
    const totalPages = Math.max(1, Math.ceil(swaps.length / TABLE_PAGE_SIZE));
    const safePage = Math.min(totalPages, Math.max(1, swapsPage));
    const slice = swaps.slice((safePage - 1) * TABLE_PAGE_SIZE, safePage * TABLE_PAGE_SIZE);

    return `
      <section class="section-card" style="margin-top:16px;">
        <div class="section-head">
          <div>
            <h2 class="section-title">24/7 Trading Session DNA (${Number(activity.totalEquityTrades) || 0} Equity Swaps)</h2>
            <p class="section-desc">
              ${Number(activity.offHoursSharePct) || 0}% off-hours volume · ${Number(activity.buySharePct) || 0}% buy-side ·
              Dominant window: <strong>${escapeHtml(activity.dominantSession ? SESSION_LABELS[activity.dominantSession] || activity.dominantSession : "N/A")}</strong>
            </p>
          </div>
          <span class="muted" style="font-size:0.76rem;">Total: ${fmtUsd(activity.totalEquityVolumeUsd || 0)}</span>
        </div>
        <div class="session-bars-stack" style="margin-bottom:8px;">${sessionsHtml}</div>
        ${dexHtml}

        <div style="margin-top:18px;">
          <h3 class="section-title" style="font-size:0.96rem;margin-bottom:10px;">Recent Tokenized Stock Swaps (${swaps.length})</h3>
          ${renderExpandableTableHtml({
            tableId: `wallet-swaps-p${safePage}`,
            emptyText: "No recent Solana tokenized stock swaps found in the last trade window.",
            columns: [
              { label: "Stock" },
              { label: "Side" },
              { label: "Size" },
              { label: "Session", hideMobile: true },
              { label: "DEX", hideMobile: true },
              { label: "Time", hideMobile: true },
              { label: "", detailLabel: "Tx", hideMobile: true },
            ],
            rows: slice.map((sw) => {
              const isBuy = sw.kind === "buy";
              const sideColor = isBuy ? "var(--positive)" : "var(--danger)";
              const when = sw.timestamp ? new Date(sw.timestamp).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
              const txUrl = sw.txHash ? `https://solscan.io/tx/${encodeURIComponent(sw.txHash)}` : "";
              return {
                cells: [
                  `<strong>${escapeHtml(sw.symbol)}</strong> (${escapeHtml(sw.underlyingSymbol)})`,
                  `<span style="color:${sideColor};font-weight:700;">${isBuy ? "BUY" : "SELL"}</span>`,
                  fmtUsd(sw.volumeUsd),
                  escapeHtml(SESSION_LABELS[sw.session] || sw.session),
                  `<span class="kpi-chip chip-amber">${escapeHtml(sw.dex)}</span>`,
                  escapeHtml(when),
                  txUrl ? `<a href="${escapeHtml(txUrl)}" target="_blank" rel="noopener noreferrer" class="pill-btn">Solscan</a>` : "—",
                ],
              };
            }),
          })}
          ${
            totalPages > 1
              ? `<div style="margin-top:10px;display:flex;justify-content:center;">${renderBeuiPaginationHtml({
                  id: "wallet-swaps-pager",
                  page: safePage,
                  totalPages,
                  totalItems: swaps.length,
                  pageSize: TABLE_PAGE_SIZE,
                })}</div>`
              : ""
          }
        </div>
      </section>
    `;
  };

  const runAudit = async (wallet) => {
    const slot = document.getElementById("wallet-audit-results");
    if (!slot) return;
    if (!isSolanaAddress(wallet) && !isSnsName(wallet)) {
      slot.innerHTML = `<div class="section-card"><p class="muted">Enter a valid Solana wallet address (32–44 base58 characters) or SNS domain (e.g. toly.sol).</p></div>`;
      return;
    }

    const runId = ++activeAuditRunId;
    const cacheKey = wallet.trim().toLowerCase();
    const cached = appState.walletAuditCache.get(cacheKey);
    const colors = ["var(--accent)", "var(--positive)", "var(--shadow-accent)", "var(--info)"];

    const state = {
      core: cached?.core || null,
      risk: cached?.risk || null,
      activity: cached?.activity || null,
      activeTab: "issuer",
      holdingsPage: 1,
      swapsPage: 1,
      stageStatus: {
        s1: cached?.core ? "done" : "loading",
        s2: cached?.risk ? "done" : "pending",
        s3: cached?.activity ? "done" : "pending",
      },
    };

    const paintFullLayout = () => {
      if (runId !== activeAuditRunId) return;
      const core = state.core;
      const risk = state.risk;
      const activity = state.activity;

      if (!core) {
        slot.innerHTML = `
          ${renderStageStripHtml(state.stageStatus.s1, state.stageStatus.s2, state.stageStatus.s3)}
          ${renderWalletAuditSkeleton()}
        `;
        return;
      }

      const holdings = risk?.enrichedHoldings || core.holdings || [];
      const issuerConc = risk?.issuerConcentration || core.issuerConcentration || [];
      const eqPnl = Number(core.equityTotalPnlUsd || 0);
      const eqPnlColor = eqPnl >= 0 ? "var(--positive)" : "var(--danger)";
      syncFeaturedWhaleCardLive(core.walletAddress, { pnlUsd: eqPnl, holdingsUsd: core.totalEquityValueUsd });
      const grade = risk?.riskScorecard?.grade || null;
      const score = risk?.riskScorecard?.score ?? null;
      const isUngraded = grade === "N/A" || (grade !== null && score === null);
      const warnCount = risk ? risk.activeWarningCount : null;
      const gradeChipCls = isUngraded
        ? "chip-shadow"
        : grade === "A" || grade === "B"
          ? "chip-positive"
          : grade === "C"
            ? "chip-amber"
            : grade
              ? "chip-danger"
              : "chip-shadow";

      slot.innerHTML = `
        ${renderStageStripHtml(state.stageStatus.s1, state.stageStatus.s2, state.stageStatus.s3)}

        <div class="insight-callout" style="margin-bottom:16px;">
          <span><strong>Audit Summary${core.resolvedDomain ? ` (${escapeHtml(core.resolvedDomain)} → ${escapeHtml(String(core.walletAddress || "").slice(0, 4))}…${escapeHtml(String(core.walletAddress || "").slice(-4))})` : ""}:</strong> ${escapeHtml(core.summaryHeadline)}</span>
          <div class="audit-callout-actions">
            <button type="button" id="btn-share-audit-png" class="pill-btn" ${!risk ? "disabled" : ""}>${risk ? "Share Audit PNG" : "Scoring…"}</button>
            <a href="/app/wrapped?wallet=${encodeURIComponent(core.resolvedDomain || core.walletAddress || wallet)}" data-link class="pill-btn">2026 Wrapped Video</a>
          </div>
        </div>

        <div class="kpi-grid" style="margin-bottom:16px;">
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Tokenized Equity Value</span><span class="kpi-chip chip-amber">${Number(core.matchedRwaUniverseCount || 100)} RWAs</span></div>
            <div class="kpi-value">${fmtUsd(core.totalEquityValueUsd)}</div>
            <div class="kpi-sub">${holdings.length} equity position(s) detected</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Equity-Only PnL</span><span class="kpi-chip chip-positive">${escapeHtml(core.walletPnl?.tier?.replace("_", " ") || "N/A")}</span></div>
            <div class="kpi-value" style="color:${eqPnlColor};">${eqPnl >= 0 ? "+" : "-"}${fmtUsd(Math.abs(eqPnl))}</div>
            <div class="kpi-sub">All-Solana Realized: ${fmtUsd(core.walletPnl?.totalRealizedPnlUsd || 0)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Top Issuer Share</span><span class="kpi-chip chip-shadow">Issuer Risk</span></div>
            <div class="kpi-value">${issuerConc[0] ? `${issuerConc[0].sharePct}%` : "0%"}</div>
            <div class="kpi-sub">${escapeHtml(issuerConc[0]?.issuer || "None")}${risk?.riskScorecard ? ` · HHI ${Number(risk.riskScorecard.hhi).toLocaleString()}` : ""}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Portfolio Risk Grade</span><span class="kpi-chip ${gradeChipCls}">${isUngraded ? "No Positions" : grade ? `${score}/100` : "Loading"}</span></div>
            <div class="kpi-value">${isUngraded ? "N/A" : grade ? `Grade ${escapeHtml(grade)}` : "…"}</div>
            <div class="kpi-sub">${isUngraded ? "No equity positions to grade" : warnCount !== null ? `${warnCount} active warning(s)` : "Checking liquidity & parity…"}</div>
          </div>
        </div>

        <div class="audit-tabs-bar">
          ${renderGlassTabsHtml({
            id: "wallet-audit-tabs",
            ariaLabel: "Wallet audit sections",
            value: state.activeTab,
            overflow: true,
            options: [
              { value: "issuer", label: "Issuer Concentration" },
              { value: "holdings", label: `Audited Equity Holdings (${holdings.length})` },
              { value: "session", label: "Session DNA" },
            ],
          })}
        </div>

        <div id="wallet-audit-tab-panel"></div>
      `;

      const renderActiveTabPanel = () => {
        const panel = document.getElementById("wallet-audit-tab-panel");
        if (!panel) return;
        if (state.activeTab === "issuer") {
          panel.innerHTML = `
            ${
              issuerConc.length > 0
                ? `<section class="section-card" style="margin-bottom:16px;">
                    <h2 class="section-title">Issuer Concentration</h2>
                    <div class="issuer-bar-track">
                      ${issuerConc
                        .map((ic, i) => `<div style="width:${Number(ic.sharePct) || 0}%;background:${colors[i % colors.length]};height:100%;" title="${escapeHtml(ic.issuer)}: ${Number(ic.sharePct) || 0}%"></div>`)
                        .join("")}
                    </div>
                    <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;font-size:0.8rem;">
                      ${issuerConc
                        .map((ic, i) => `<span style="display:inline-flex;align-items:center;gap:6px;"><i class="dot" style="background:${colors[i % colors.length]}"></i><strong>${escapeHtml(ic.issuer)}</strong> ${Number(ic.sharePct) || 0}% (${fmtUsd(ic.valueUsd)})</span>`)
                        .join("")}
                    </div>
                  </section>`
                : `<section class="section-card" style="margin-bottom:16px;"><p class="muted">No issuer concentration detected for this wallet.</p></section>`
            }
            <div id="audit-risk-rotation-slot">${renderRiskAndRotationHtml(risk)}</div>
          `;
        } else if (state.activeTab === "holdings") {
          panel.innerHTML = `
            <section class="section-card">
              <div class="section-head">
                <div>
                  <h2 class="section-title">Audited Equity Holdings (${holdings.length})</h2>
                  <p class="section-desc">Cost basis and equity PnL across tracked Solana RWAs. Expand any row chevron for Drift, Exit Impact, and Status.</p>
                </div>
              </div>
              <div id="audit-holdings-slot">${renderHoldingsTableHtml(holdings, Boolean(risk), state.holdingsPage)}</div>
            </section>
          `;
          const holdSlot = document.getElementById("audit-holdings-slot");
          if (holdSlot && holdings.length > TABLE_PAGE_SIZE) {
            bindBeuiPagination(holdSlot, "wallet-holdings-pager", (nextPage) => {
              state.holdingsPage = nextPage;
              renderActiveTabPanel();
            });
          }
        } else {
          panel.innerHTML = `<div id="audit-activity-slot">${renderActivityHtml(activity, state.swapsPage)}</div>`;
          const actSlot = document.getElementById("audit-activity-slot");
          if (actSlot && state.activity && (state.activity.recentSwaps || []).length > TABLE_PAGE_SIZE) {
            bindBeuiPagination(actSlot, "wallet-swaps-pager", (nextPage) => {
              state.swapsPage = nextPage;
              renderActiveTabPanel();
            });
          }
        }
      };

      renderActiveTabPanel();

      bindGlassTabs(slot, "wallet-audit-tabs", (nextTab) => {
        state.activeTab = nextTab;
        renderActiveTabPanel();
      });

      document.getElementById("btn-share-audit-png")?.addEventListener("click", () => {
        if (!state.core || !state.risk) return;
        downloadWalletAuditShareCardPng({
          ...state.core,
          holdings: state.risk.enrichedHoldings,
          issuerConcentration: state.risk.issuerConcentration,
          riskScorecard: state.risk.riskScorecard,
          activeWarningCount: state.risk.activeWarningCount,
        });
      });
    };

    // Instant render if fully cached from earlier tab visit
    if (cached?.core && cached?.risk && cached?.activity) {
      paintFullLayout();
      return;
    }

    paintFullLayout();

    try {
      // STAGE 1: Core balances + per-token cost basis + 100-RWA matching
      const res1 = await fetch(`/api/stocks/wallet/${encodeURIComponent(wallet)}/audit/core`);
      const coreData = await res1.json();
      if (runId !== activeAuditRunId) return;
      if (!res1.ok) throw new Error(coreData.error || `HTTP ${res1.status}`);
      state.core = coreData;
      state.stageStatus.s1 = "done";
      state.stageStatus.s2 = "loading";
      paintFullLayout();

      // STAGE 2: Liquidity exit stress-test, cross-issuer rotation & A-F Risk Scorecard
      const tickersParam = (coreData.detectedTickers || []).join(",");
      const riskUrl = tickersParam
        ? `/api/stocks/wallet/${encodeURIComponent(wallet)}/audit/risk?tickers=${encodeURIComponent(tickersParam)}`
        : `/api/stocks/wallet/${encodeURIComponent(wallet)}/audit/risk`;
      const res2 = await fetch(riskUrl);
      const riskData = await res2.json();
      if (runId !== activeAuditRunId) return;
      if (!res2.ok) throw new Error(riskData.error || `HTTP ${res2.status}`);
      state.risk = riskData;
      state.stageStatus.s2 = "done";
      state.stageStatus.s3 = "loading";
      paintFullLayout();

      // STAGE 3: 24/7 Trading Session DNA & Recent Tokenized Stock Swaps
      const res3 = await fetch(`/api/stocks/wallet/${encodeURIComponent(wallet)}/audit/activity`);
      const activityData = await res3.json();
      if (runId !== activeAuditRunId) return;
      if (!res3.ok) throw new Error(activityData.error || `HTTP ${res3.status}`);
      state.activity = activityData;
      state.stageStatus.s3 = "done";
      appState.walletAuditCache.set(cacheKey, {
        core: state.core,
        risk: state.risk,
        activity: state.activity,
      });
      paintFullLayout();
    } catch (err) {
      if (runId !== activeAuditRunId) return;
      if (!state.core) {
        slot.innerHTML = `<div class="section-card"><p class="muted">Audit failed: ${escapeHtml(err?.message || "Unknown error")}</p></div>`;
      } else {
        if (state.stageStatus.s2 === "loading") state.stageStatus.s2 = "error";
        if (state.stageStatus.s3 === "loading") state.stageStatus.s3 = "error";
        paintFullLayout();
      }
    }
  };

  const walletForm = document.getElementById("wallet-audit-form");
  const walletInput = document.getElementById("wallet-audit-input");
  const walletHint = document.getElementById("wallet-audit-hint");
  const walletBtn = walletForm?.querySelector('button[type="submit"]');

  const syncWalletValidation = () => {
    const val = walletInput?.value.trim() || "";
    const isAddr = isSolanaAddress(val);
    const isSns = isSnsName(val);
    const valid = isAddr || isSns;
    if (walletBtn) {
      walletBtn.disabled = !valid;
      walletBtn.classList.toggle("is-disabled", !valid);
    }
    if (walletHint) {
      if (!val) {
        walletHint.textContent = "Enter a valid Solana Base58 address (32–44 chars) or .sol / .sns domain.";
        walletHint.className = "input-validation-hint muted";
      } else if (isAddr) {
        walletHint.textContent = "Valid Solana wallet address.";
        walletHint.className = "input-validation-hint is-valid";
      } else if (isSns) {
        walletHint.textContent = `Valid SNS domain (${val.toLowerCase()}).`;
        walletHint.className = "input-validation-hint is-valid";
      } else {
        walletHint.textContent = "Invalid format — paste a 32–44 char Solana Base58 address or .sol / .sns name.";
        walletHint.className = "input-validation-hint is-invalid";
      }
    }
    return valid;
  };

  bindGlassSearch(document, "wallet-audit-input", {
    layers: [],
    showDroplets: false,
    onQueryChange: () => syncWalletValidation(),
    onSubmitRaw: (val) => {
      if (!syncWalletValidation()) return;
      appState.auditWallet = val;
      runAudit(val);
    },
  });

  walletInput?.addEventListener("input", syncWalletValidation);
  syncWalletValidation();

  document.getElementById("btn-audit-demo-wallet")?.addEventListener("click", () => {
    if (walletInput) walletInput.value = DEMO_AUDIT_WALLET;
    syncWalletValidation();
    appState.auditWallet = DEMO_AUDIT_WALLET;
    runAudit(DEMO_AUDIT_WALLET);
  });

  // Hydrate 4 clickable Featured Whale Wallet cards on Wallet Audit
  void hydrateWhaleCardsGrid(document.getElementById("audit-whale-cards"), {
    maxCards: 4,
    selectedWallet: appState.auditWallet,
    onSelect: (addr) => {
      if (walletInput) {
        walletInput.value = addr;
        walletInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      syncWalletValidation();
      appState.auditWallet = addr;
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("wallet", addr);
        window.history.replaceState(null, "", `${u.pathname}${u.search}`);
      } catch (_) {}
      document.getElementById("wallet-audit-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
      runAudit(addr);
    },
  });

  const connectBtn = document.getElementById("btn-connect-wallet");
  const syncConnectBtn = () => {
    if (!connectBtn) return;
    const session = getConnectedSolanaWallet();
    if (session?.address) {
      connectBtn.textContent = `${session.name} · ${session.address.slice(0, 4)}…${session.address.slice(-4)}`;
    } else {
      connectBtn.textContent = "Connect Solana Wallet";
    }
  };
  syncConnectBtn();

  connectBtn?.addEventListener("click", () => {
    openSolanaWalletModal({
      onConnect: (session) => {
        syncConnectBtn();
        const pubkey = session?.address;
        if (pubkey) {
          const input = document.getElementById("wallet-audit-input");
          if (input) {
            input.value = pubkey;
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
          appState.auditWallet = pubkey;
          runAudit(pubkey);
        }
      },
      onDisconnect: () => {
        syncConnectBtn();
      },
    });
  });

  if (initialWallet) await runAudit(initialWallet);
}


/* ==========================================================================
   2026 SOLANA STOCK TRADING WRAPPED (/app/wrapped) — FOMO-STYLE VIDEO GENERATOR
   ========================================================================== */

function stopActiveWrappedPlayer() {
  if (appState.wrappedPlayer) {
    try { appState.wrappedPlayer.stop(); } catch (_) {}
    appState.wrappedPlayer = null;
  }
}

const WRAPPED_PIPELINE_STEPS = [
  { id: 1, title: "Fetching Wallet", sub: "Querying CoinGecko PnL & balances" },
  { id: 2, title: "Scanning Trades", sub: "Indexing 2026 Solana swaps" },
  { id: 3, title: "Triangulating", sub: "Matching xStocks, Ondo & Remora" },
  { id: 4, title: "Parsing Curve", sub: "Computing weekly PnL & top buys" },
  { id: 5, title: "Piecing Video", sub: "Preparing 9:16 Wrapped playback" },
];

function renderWrappedPipelineLoaderHtml(activeStep = 1) {
  return `
    <section class="section-card wrapped-pipeline-card" id="wrapped-pipeline-loader" aria-live="polite">
      <div class="wrapped-pipeline-head">
        <span class="wrapped-pipeline-badge">BUILDING 2026 WRAPPED</span>
        <span class="muted" style="font-size:0.8rem;" id="wrapped-pipeline-status">Step ${activeStep} of ${WRAPPED_PIPELINE_STEPS.length}</span>
      </div>
      <div class="wrapped-stepper" role="list">
        ${WRAPPED_PIPELINE_STEPS.map((st, idx) => {
          const isDone = st.id < activeStep;
          const isActive = st.id === activeStep;
          const cls = isDone ? "is-done" : isActive ? "is-active" : "is-pending";
          const lineCls = st.id < activeStep ? "is-filled" : "";
          return `
            <div class="wrapped-step-item ${cls}" data-step-node="${st.id}" role="listitem">
              <div class="wrapped-step-rail">
                <div class="wrapped-step-node">
                  <span class="wrapped-step-num">${isDone ? "✓" : st.id}</span>
                  <span class="wrapped-step-spinner" aria-hidden="true"></span>
                </div>
                ${idx < WRAPPED_PIPELINE_STEPS.length - 1 ? `<div class="wrapped-step-line ${lineCls}" data-step-line="${st.id}"></div>` : ""}
              </div>
              <div class="wrapped-step-copy">
                <div class="wrapped-step-title">${st.title}</div>
                <div class="wrapped-step-sub">${st.sub}</div>
              </div>
            </div>`;
        }).join("")}
      </div>
    </section>
  `;
}

function setWrappedPipelineStep(stepNum) {
  const root = document.getElementById("wrapped-pipeline-loader");
  if (!root) return;
  const statusEl = root.querySelector("#wrapped-pipeline-status");
  if (statusEl) {
    statusEl.textContent =
      stepNum > WRAPPED_PIPELINE_STEPS.length
        ? "All steps complete — launching video!"
        : `Step ${stepNum} of ${WRAPPED_PIPELINE_STEPS.length}`;
  }
  root.querySelectorAll("[data-step-node]").forEach((el) => {
    const id = Number(el.getAttribute("data-step-node"));
    const isDone = id < stepNum;
    const isActive = id === stepNum;
    el.classList.toggle("is-done", isDone);
    el.classList.toggle("is-active", isActive);
    el.classList.toggle("is-pending", id > stepNum);
    const numEl = el.querySelector(".wrapped-step-num");
    if (numEl) numEl.textContent = isDone ? "✓" : String(id);
  });
  root.querySelectorAll("[data-step-line]").forEach((el) => {
    const id = Number(el.getAttribute("data-step-line"));
    el.classList.toggle("is-filled", id < stepNum);
  });
}

async function renderWrapped2026Page() {
  stopActiveWrappedPlayer();
  const params = new URLSearchParams(window.location.search);
  const paramWallet = (params.get("wallet") || "").trim();
  if (paramWallet) {
    appState.wrappedWallet = paramWallet;
  }
  const initialWallet =
    paramWallet ||
    (appState.lastWrappedKey && appState.lastWrappedKey !== "demo" ? appState.lastWrappedKey : appState.wrappedWallet || "");

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">2026 Solana Stock Trading Wrapped</h1>
        <p class="page-header-desc">Paste any Solana wallet or .sol name to generate a 9:16 FOMO-style video with audio of your 2026 tokenized stock PnL, biggest buys, and year-end holdings.</p>
      </div>
      <div class="page-header-actions" style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="btn-wrapped-connect" class="btn-primary">Connect Solana Wallet</button>
      </div>
    </div>

    <section class="section-card">
      ${renderGlassSearchHtml({
        id: "wrapped-wallet-form",
        inputId: "wrapped-wallet-input",
        value: initialWallet,
        placeholder: "Paste any Solana wallet address or .sol name (e.g. toly.sol)...",
        ariaLabel: "Solana wallet address for 2026 Wrapped",
        submitLabel: "Generate 2026 Wrapped",
        showIcon: false,
      })}
      <div id="wrapped-wallet-hint" class="input-validation-hint muted">Enter a valid Solana Base58 address (32–44 chars) or .sol / .sns domain — or click any featured whale card below.</div>
    </section>

    <section class="section-card" id="wrapped-whales-section">
      <div class="section-head" style="margin-bottom:10px;">
        <div>
          <h2 class="section-title" style="margin:0;">Featured 2026 Solana Equity Whales</h2>
          <p class="section-desc" style="margin:2px 0 0;">Click any whale wallet card to immediately load their 2026 Wrapped video.</p>
        </div>
      </div>
      <div id="wrapped-whale-cards" class="wrapped-whale-grid">
        <span class="ds-sk" style="height:86px;border-radius:12px;"></span>
        <span class="ds-sk" style="height:86px;border-radius:12px;"></span>
        <span class="ds-sk" style="height:86px;border-radius:12px;"></span>
        <span class="ds-sk" style="height:86px;border-radius:12px;"></span>
        <span class="ds-sk" style="height:86px;border-radius:12px;"></span>
      </div>
    </section>

    <div id="wrapped-stage-slot">
      <section class="section-card" style="padding:32px;text-align:center;">
        <h2 class="section-title" style="margin-bottom:8px;">Build Your 2026 Solana Equities Wrapped Video</h2>
        <p class="muted" style="max-width:560px;margin:0 auto 18px;font-size:0.9rem;line-height:1.55;">
          Powered by CoinGecko's Analyst+ Wallet PnL, Trades &amp; Balances APIs. DeepSight turns your 2026 tokenized stock trades into a 9:16 60fps video with audio recorded automatically on first playback.
        </p>
        <div style="display:flex;justify-content:center;">
          <button type="button" class="btn-primary" id="btn-wrapped-demo-empty" style="width:auto;">${ICONS.wrapped}<span>Preview Sample 2026 Wrapped Video</span></button>
        </div>
      </section>
    </div>
  `;

  renderAppShell("/app/wrapped", html);

  const renderWrappedStage = (data) => {
    if (data?.walletAddress) {
      syncFeaturedWhaleCardLive(data.walletAddress, {
        pnlUsd: data.totalStockPnlUsd,
        holdingsUsd: data.currentHoldingsValueUsd,
      });
    }
    const slot = document.getElementById("wrapped-stage-slot");
    if (!slot) return;

    if (!data.hasEquityActivity) {
      slot.innerHTML = `
        <section class="section-card" style="padding:32px;text-align:center;">
          <h2 class="section-title" style="margin-bottom:8px;">No 2026 Tokenized Stock Trades Found for ${escapeHtml(data.displayLabel)}</h2>
          <p class="muted" style="max-width:540px;margin:0 auto 18px;font-size:0.9rem;line-height:1.55;">
            ${escapeHtml(data.summaryHeadline)}
          </p>
          <button type="button" class="btn-primary" id="btn-wrapped-try-demo">${ICONS.wrapped}<span>Watch Sample 2026 Wrapped Demo</span></button>
        </section>
      `;
      document.getElementById("btn-wrapped-try-demo")?.addEventListener("click", () => loadWrapped("demo", { demo: true }));
      return;
    }

    const pnlPos = data.totalStockPnlUsd >= 0;
    const buysHtml = (data.notableBuys || [])
      .map(
        (b) => `
        <div class="wrapped-buy-row">
          <div>
            <strong>${escapeHtml(b.symbol)}</strong>
            <span class="muted" style="font-size:0.78rem;margin-left:6px;">${escapeHtml(b.issuer)}</span>
          </div>
          <div style="text-align:right;">
            <strong style="color:var(--positive);">+${fmtUsd(b.usdAmount)}</strong>
            <div class="muted" style="font-size:0.74rem;">${escapeHtml(b.dateLabel)}, 2026</div>
          </div>
        </div>`
      )
      .join("");

    slot.innerHTML = `
      <div class="wrapped-stage-grid">
        <section class="section-card wrapped-canvas-card">
          <div class="wrapped-canvas-frame">
            <canvas id="wrapped-video-canvas" class="wrapped-video-canvas"></canvas>
          </div>
          <div class="wrapped-progress-track">
            <div id="wrapped-progress-fill" class="wrapped-progress-fill"></div>
          </div>
          <div class="wrapped-slide-stepper">
            <button type="button" id="btn-wrapped-prev-slide" class="wrapped-step-btn" aria-label="Previous slide"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg><span>Prev</span></button>
            <span id="wrapped-slide-indicator" class="wrapped-slide-indicator">Slide 1 / 8</span>
            <button type="button" id="btn-wrapped-next-slide" class="wrapped-step-btn" aria-label="Next slide"><span>Next</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg></button>
          </div>
          <div class="wrapped-controls-grid">
            <div class="wrapped-controls-top">
              <button type="button" id="btn-wrapped-replay" class="btn-secondary">Replay</button>
              <button type="button" id="btn-wrapped-mute" class="btn-secondary" title="Toggle soundtrack">${ICONS.volumeOn}<span>Sound</span></button>
              <button type="button" id="btn-wrapped-download-png" class="btn-secondary" title="Save 2026 Wrapped Bento PNG"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>PNG</span></button>
            </div>
            <div class="wrapped-controls-bottom">
              <button type="button" id="btn-wrapped-download-video" class="btn-primary"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Download Video</span></button>
              <button type="button" id="btn-wrapped-share-x" class="btn-secondary">𝕏 Share to X</button>
            </div>
          </div>
          <div id="wrapped-export-status" class="muted" style="font-size:0.78rem;text-align:center;min-height:18px;">
            Recording automatically during first playback… · Data by CoinGecko API
          </div>
        </section>

        <div class="wrapped-meta-col">
          <section class="section-card">
            <h2 class="section-title" style="margin-bottom:12px;">2026 Stock Summary (${escapeHtml(data.displayLabel)})</h2>
            <div class="kpi-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">2026 Stock PnL</span><span class="kpi-chip ${pnlPos ? "chip-positive" : "chip-danger"}">${pnlPos ? "+" : ""}${data.totalStockPnlPct}%</span></div>
                <div class="kpi-value" style="color:${pnlPos ? "var(--positive)" : "var(--danger)"};">${pnlPos ? "+" : "-"}${fmtUsd(Math.abs(data.totalStockPnlUsd))}</div>
                <div class="kpi-sub">Realized + Unrealized</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Current Stock Worth</span><span class="kpi-chip chip-amber">Holdings</span></div>
                <div class="kpi-value">${fmtUsd(data.currentHoldingsValueUsd)}</div>
                <div class="kpi-sub">${data.holdings.length} active position(s)</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Started Buying</span><span class="kpi-chip chip-shadow">2026</span></div>
                <div class="kpi-value" style="font-size:1.2rem;">${escapeHtml(data.firstBuyLabel)}</div>
                <div class="kpi-sub">${data.totalEquityTrades} equity trade(s)</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Top Performer</span><span class="kpi-chip chip-positive">${data.winRatePct}% Win</span></div>
                <div class="kpi-value" style="font-size:1.2rem;">${escapeHtml(data.topStockSymbol)}</div>
                <div class="kpi-sub">${escapeHtml(data.topIssuer)}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Longest Streak</span><span class="kpi-chip chip-amber">2026</span></div>
                <div class="kpi-value" style="font-size:1.2rem;">${Number(data.longestStreakDays || 14)} days</div>
                <div class="kpi-sub">${escapeHtml(data.longestStreakRange || "Best run of 2026")}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Peak Pattern</span><span class="kpi-chip chip-shadow">${escapeHtml(data.peakDayOfWeek || "Monday")}</span></div>
                <div class="kpi-value" style="font-size:1.2rem;">${escapeHtml(data.peakMonthLabel || "November")}</div>
                <div class="kpi-sub">${Number(data.peakMonthTrades || 1)} trades · ${Number(data.avgTradesPerDay || 1)}/day</div>
              </div>
            </div>
          </section>

          <section class="section-card">
            <h2 class="section-title" style="margin-bottom:10px;">Highlighted 2026 Stock Buys</h2>
            <div class="wrapped-buys-list">${buysHtml || '<p class="muted">No notable buys recorded.</p>'}</div>
          </section>
        </div>
      </div>
    `;

    const canvas = document.getElementById("wrapped-video-canvas");
    const fillEl = document.getElementById("wrapped-progress-fill");
    const statusEl = document.getElementById("wrapped-export-status");

    const slideIndEl = document.getElementById("wrapped-slide-indicator");
    const player = createWrappedVideoPlayer(canvas, data, {
      onProgress: (p) => {
        if (fillEl) fillEl.style.width = `${Math.round(p * 100)}%`;
      },
      onSlideChange: (idx, total) => {
        if (slideIndEl) slideIndEl.textContent = `Slide ${idx + 1} / ${total}`;
      },
      onRecordingReady: (rec) => {
        if (statusEl && rec) {
          statusEl.textContent = `Video ready (${rec.ext.toUpperCase()}) — click Download Video or Share to X instantly.`;
        }
      },
    });
    appState.wrappedPlayer = player;
    player.play(true);

    document.getElementById("btn-wrapped-prev-slide")?.addEventListener("click", () => {
      player.prevSlide?.();
    });

    document.getElementById("btn-wrapped-next-slide")?.addEventListener("click", () => {
      player.nextSlide?.();
    });

    document.getElementById("btn-wrapped-replay")?.addEventListener("click", () => {
      player.play(true);
    });

    document.getElementById("btn-wrapped-mute")?.addEventListener("click", (evBtn) => {
      const nextMuted = player.setMuted(!player.isMuted());
      evBtn.currentTarget.innerHTML = nextMuted ? `${ICONS.volumeOff}<span>Muted</span>` : `${ICONS.volumeOn}<span>Sound</span>`;
    });

    document.getElementById("btn-wrapped-download-png")?.addEventListener("click", () => {
      openWrappedSaveImageModal(data);
    });

    document.getElementById("btn-wrapped-download-video")?.addEventListener("click", async (evBtn) => {
      const btn = evBtn.currentTarget;
      btn.disabled = true;
      const prevHtml = btn.innerHTML;
      const initState = player.getRecordingState?.();
      btn.textContent = initState?.ready ? "Saving…" : `Recording ${initState?.progressPct ?? 0}%…`;
      if (!initState?.ready && statusEl) {
        statusEl.textContent = "Recording full 29s story with audio — download will start automatically when complete.";
      }
      const progTimer = setInterval(() => {
        const st = player.getRecordingState?.();
        if (!st) return;
        btn.textContent = st.ready ? "Saving…" : `Recording ${st.progressPct}%…`;
      }, 250);
      try {
        const rec = await player.downloadRecordedVideo();
        if (statusEl) statusEl.textContent = `Saved ${rec.filename}!`;
      } catch (err) {
        if (statusEl) statusEl.textContent = err?.message || "Could not save video.";
      } finally {
        clearInterval(progTimer);
        btn.disabled = false;
        btn.innerHTML = prevHtml;
      }
    });

    document.getElementById("btn-wrapped-share-x")?.addEventListener("click", async (evBtn) => {
      const btn = evBtn.currentTarget;
      btn.disabled = true;
      const prevHtml = btn.innerHTML;
      btn.textContent = "Opening X…";
      try {
        const pnlSign = data.totalStockPnlUsd >= 0 ? "+" : "-";
        const tweetText = `My 2026 Solana Stock Trading Wrapped: ${pnlSign}${fmtUsd(Math.abs(data.totalStockPnlUsd))} (${data.totalStockPnlPct >= 0 ? "+" : ""}${data.totalStockPnlPct}%) across ${data.distinctStocksTraded} tokenized stocks, led by ${data.topStockSymbol} (${data.winRatePct}% win rate). Data by CoinGecko API, curated by DeepSight.`;
        const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;

        // Open X composer synchronously on user gesture so browsers never block or throw Permission denied
        const xWin = window.open(intentUrl, "_blank", "noopener,noreferrer");

        // Auto-copy the Square Bento PNG to clipboard so the user can paste (Ctrl+V / Cmd+V) straight into X
        try {
          const posterCanvas = await renderWrappedPosterCanvas(data, {
            format: "square",
            template: "bento",
            themeId: "obsidian",
          });
          const pngBlob = await new Promise((resolve) => posterCanvas.toBlob(resolve, "image/png"));
          if (pngBlob && navigator.clipboard && typeof window.ClipboardItem === "function") {
            await navigator.clipboard.write([new window.ClipboardItem({ "image/png": pngBlob })]);
            if (statusEl) {
              statusEl.textContent = xWin
                ? "X opened & Bento PNG copied to clipboard — press Ctrl+V (Cmd+V) in X to attach!"
                : "Bento PNG copied to clipboard — paste it straight into your X post!";
            }
          } else {
            const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]+/gi, "").slice(0, 18) || "wallet";
            const a = document.createElement("a");
            a.href = posterCanvas.toDataURL("image/png");
            a.download = `deepsight-2026-wrapped-${slug}-bento-square.png`;
            a.click();
            if (statusEl) {
              statusEl.textContent = "X opened & Bento PNG saved to Downloads — attach it to your post!";
            }
          }
        } catch {
          if (statusEl) statusEl.textContent = "X composer opened with your 2026 Wrapped summary!";
        }
      } finally {
        btn.disabled = false;
        btn.innerHTML = prevHtml;
      }
    });
  };

  const loadWrapped = async (target, { demo = false } = {}) => {
    stopActiveWrappedPlayer();
    const slot = document.getElementById("wrapped-stage-slot");
    if (!slot) return;

    const cacheKey = demo ? "demo" : target.trim().toLowerCase();
    appState.lastWrappedKey = cacheKey;

    const cached = appState.wrappedCache.get(cacheKey);
    if (cached && cached._fetchedAt && Date.now() - cached._fetchedAt < 60_000) {
      renderWrappedStage(cached);
      return;
    }

    slot.innerHTML = renderWrappedPipelineLoaderHtml(1);
    let currentStep = 1;
    const stepTimer = setInterval(() => {
      if (currentStep < 4) {
        currentStep += 1;
        setWrappedPipelineStep(currentStep);
      }
    }, 650);

    try {
      const endpoint = demo
        ? "/api/stocks/wallet/demo/wrapped"
        : `/api/stocks/wallet/${encodeURIComponent(target)}/wrapped`;
      const res = await fetch(endpoint);
      const data = await res.json();
      clearInterval(stepTimer);
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      setWrappedPipelineStep(5);
      await new Promise((r) => setTimeout(r, 340));
      setWrappedPipelineStep(6);
      await new Promise((r) => setTimeout(r, 180));

      data._fetchedAt = Date.now();
      appState.wrappedCache.set(cacheKey, data);
      renderWrappedStage(data);
    } catch (err) {
      clearInterval(stepTimer);
      slot.innerHTML = `<div class="section-card"><p class="muted">Failed to generate 2026 Wrapped: ${escapeHtml(err?.message || "Unknown error")}</p></div>`;
    }
  };

  const wForm = document.getElementById("wrapped-wallet-form");
  const wInput = document.getElementById("wrapped-wallet-input");
  const wHint = document.getElementById("wrapped-wallet-hint");
  const wBtn = wForm?.querySelector('button[type="submit"]');

  const syncWrappedValidation = () => {
    const val = wInput?.value.trim() || "";
    const valid = isSolanaAddress(val) || isSnsName(val);
    if (wBtn) {
      wBtn.disabled = !valid;
      wBtn.classList.toggle("is-disabled", !valid);
    }
    if (wHint) {
      if (!val) {
        wHint.textContent = 'Enter a valid Solana Base58 address (32–44 chars) or .sol / .sns domain — or click "Watch Sample Demo" above.';
        wHint.className = "input-validation-hint muted";
      } else if (valid) {
        wHint.textContent = "Valid Solana wallet — ready to build your 2026 Wrapped video.";
        wHint.className = "input-validation-hint is-valid";
      } else {
        wHint.textContent = "Invalid format — paste a 32–44 char Solana Base58 address or .sol / .sns name.";
        wHint.className = "input-validation-hint is-invalid";
      }
    }
    return valid;
  };

  bindGlassSearch(document, "wrapped-wallet-input", {
    layers: [],
    showDroplets: false,
    onQueryChange: () => syncWrappedValidation(),
    onSubmitRaw: (val) => {
      if (!syncWrappedValidation()) return;
      appState.wrappedWallet = val;
      loadWrapped(val);
    },
  });
  wInput?.addEventListener("input", syncWrappedValidation);
  syncWrappedValidation();

  const runSampleDemo = () => {
    if (wInput) {
      wInput.value = "soltrader.sol";
      syncWrappedValidation();
    }
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("wallet");
      window.history.replaceState(null, "", `${u.pathname}${u.search}`);
    } catch (_) {}
    loadWrapped("demo", { demo: true });
  };
  document.getElementById("btn-wrapped-demo")?.addEventListener("click", runSampleDemo);
  document.getElementById("btn-wrapped-demo-empty")?.addEventListener("click", runSampleDemo);

  // Hydrate clickable Featured Whale Wallet cards (always visible to everyone on /app/wrapped)
  void hydrateWhaleCardsGrid(document.getElementById("wrapped-whale-cards"), {
    maxCards: 5,
    selectedWallet: appState.wrappedWallet,
    onSelect: (addr) => {
      if (wInput) {
        wInput.value = addr;
        wInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      appState.wrappedWallet = addr;
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("wallet", addr);
        window.history.replaceState(null, "", `${u.pathname}${u.search}`);
      } catch (_) {}
      document.getElementById("wrapped-stage-slot")?.scrollIntoView({ behavior: "smooth", block: "start" });
      loadWrapped(addr);
    },
  });

  const connectBtn = document.getElementById("btn-wrapped-connect");
  const syncConnect = () => {
    if (!connectBtn) return;
    const s = getConnectedSolanaWallet();
    connectBtn.textContent = s?.address ? `${s.name} · ${s.address.slice(0, 4)}…${s.address.slice(-4)}` : "Connect Solana Wallet";
  };
  syncConnect();
  connectBtn?.addEventListener("click", () => {
    openSolanaWalletModal({
      onConnect: (session) => {
        syncConnect();
        if (session?.address) {
          if (wInput) {
            wInput.value = session.address;
            wInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
          appState.wrappedWallet = session.address;
          loadWrapped(session.address);
        }
      },
      onDisconnect: () => syncConnect(),
    });
  });

  if (paramWallet && (isSolanaAddress(paramWallet) || isSnsName(paramWallet))) {
    await loadWrapped(paramWallet);
  } else if (appState.lastWrappedKey && appState.wrappedCache.has(appState.lastWrappedKey)) {
    renderWrappedStage(appState.wrappedCache.get(appState.lastWrappedKey));
  } else if (initialWallet && (isSolanaAddress(initialWallet) || isSnsName(initialWallet))) {
    await loadWrapped(initialWallet);
  }
}

/* ==========================================================================
   EMBEDDABLE TICKER CARD (/embed/stock/:ticker) — AUTO-REFRESHES EVERY 60s
   ========================================================================== */

function clearEmbedRefreshTimer() {
  if (appState.embedRefreshTimer) {
    clearInterval(appState.embedRefreshTimer);
    appState.embedRefreshTimer = null;
  }
}

async function renderEmbedStockCard(ticker) {
  clearEmbedRefreshTimer();
  stopActiveWrappedPlayer();
  const raw = (ticker || "NVDA").trim();
  const params = new URLSearchParams(window.location.search);
  const forcedTheme = params.get("theme");
  if (forcedTheme === "light" || forcedTheme === "dark") {
    document.documentElement.dataset.theme = forcedTheme;
  }

  rootEl.innerHTML = `
    <div class="embed-shell">
      <div class="embed-card embed-card-skeleton" aria-busy="true" aria-label="Loading live equity card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="sk-block" style="width:28px;height:28px;border-radius:9px;"></span>
            <span class="sk-block" style="width:150px;height:18px;border-radius:8px;"></span>
          </div>
          <span class="sk-block" style="width:92px;height:24px;border-radius:999px;"></span>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <span class="sk-block" style="width:94%;height:13px;border-radius:6px;"></span>
          <span class="sk-block" style="width:72%;height:13px;border-radius:6px;"></span>
        </div>
        <div class="kv-grid">
          <div class="kv-box" style="gap:8px;"><span class="sk-block" style="width:65%;height:10px;border-radius:5px;"></span><span class="sk-block" style="width:48%;height:20px;border-radius:7px;"></span></div>
          <div class="kv-box" style="gap:8px;"><span class="sk-block" style="width:60%;height:10px;border-radius:5px;"></span><span class="sk-block" style="width:44%;height:20px;border-radius:7px;"></span></div>
          <div class="kv-box" style="gap:8px;"><span class="sk-block" style="width:70%;height:10px;border-radius:5px;"></span><span class="sk-block" style="width:52%;height:20px;border-radius:7px;"></span></div>
          <div class="kv-box" style="gap:8px;"><span class="sk-block" style="width:62%;height:10px;border-radius:5px;"></span><span class="sk-block" style="width:50%;height:20px;border-radius:7px;"></span></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span class="sk-block" style="width:185px;height:12px;border-radius:6px;"></span>
          <span class="sk-block" style="width:110px;height:12px;border-radius:6px;"></span>
        </div>
      </div>
    </div>
  `;

  const paint = async (bypassCache = false) => {
    try {
      const ev = await fetchStock(raw, bypassCache);
      rootEl.innerHTML = `
        <div class="embed-shell">
          <div class="embed-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div class="brand-link">${BRAND_MARK_HTML}<strong>${escapeHtml(ev.underlyingSymbol)} · ${escapeHtml(ev.underlyingName)}</strong></div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${renderLpDrainChip(ev.lens3.lpDrainAlert)}
                <span class="kpi-chip ${ev.lens3.depegSeverity === "SEVERE" ? "chip-danger" : ev.lens3.depegSeverity === "ELEVATED" ? "chip-amber" : "chip-positive"}">${ev.lens3.parity.maxSpreadBps} bps spread</span>
              </div>
            </div>
            <p style="font-size:0.86rem;line-height:1.5;margin:0;">${escapeHtml(ev.insightHeadline)}</p>
            <div class="kv-grid">
              <div class="kv-box"><span class="kv-label">Median Price</span><span class="kv-val">${fmtPrice(ev.lens3.parity.medianPriceUsd)}</span></div>
              <div class="kv-box"><span class="kv-label">Off-Hours Drift</span><span class="kv-val">${fmtBps(ev.lens3.parity.offHoursDriftBps)}</span></div>
              <div class="kv-box"><span class="kv-label">Smart-Money Flow</span><span class="kv-val" style="color:${ev.lens1.smartMoneyNetFlowUsd >= 0 ? "var(--positive)" : "var(--danger)"};">${ev.lens1.smartMoneyNetFlowUsd >= 0 ? "+" : "-"}${fmtUsd(Math.abs(ev.lens1.smartMoneyNetFlowUsd))}</span></div>
              <div class="kv-box"><span class="kv-label">Solana Reserve</span><span class="kv-val">${fmtUsd(ev.lens3.totalSolanaReserveUsd)}</span></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.74rem;gap:8px;flex-wrap:wrap;" class="muted">
              <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;"><span class="embed-tv-live-pill"><span class="embed-tv-live-dot" aria-hidden="true"></span>Live</span><span>Data by CoinGecko API</span></span>
              <a href="/app/stocks/${encodeURIComponent(ev.underlyingSymbol)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:700;">Open in DeepSight</a>
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      rootEl.innerHTML = `<div class="embed-shell"><div class="embed-card"><p class="muted">${escapeHtml(err?.message || "Unknown error")}</p></div></div>`;
    }
  };

  await paint(false);
  appState.embedRefreshTimer = setInterval(() => {
    paint(true);
  }, 60_000);
}

/* ==========================================================================
   EXTERNAL PUBLIC PAGE: EMBED WIDGET STUDIO & LIVE BLOG DEMO (/embed-widget)
   ========================================================================== */

async function renderEmbedWidgetPage() {
  const DEMO_TICKERS = ["NVDA", "TSLA", "AAPL", "META", "SPY", "MSTR", "TTWO", "TSM"];
  const params = new URLSearchParams(window.location.search);
  const initialTicker = (params.get("ticker") || appState.embedDemoTicker || "NVDA").trim().toUpperCase();
  appState.embedDemoTicker = initialTicker;

  const buildEmbedUrl = (ticker, theme) => {
    const base = `${window.location.origin}/embed/stock/${encodeURIComponent(ticker)}`;
    return theme && theme !== "auto" ? `${base}?theme=${encodeURIComponent(theme)}` : base;
  };
  const buildSnippet = (ticker, theme) =>
    `<iframe src="${buildEmbedUrl(ticker, theme)}" width="560" height="350" frameborder="0" style="border-radius:22px;max-width:100%;"></iframe>`;

  rootEl.innerHTML = `
    <div class="public-shell">
      ${renderPublicNav("/embed-widget")}
      <main id="main-content" class="public-main" style="max-width:980px;margin:0 auto;padding:28px 20px 64px;display:flex;flex-direction:column;gap:22px;">
        <div class="page-header-card">
          <div>
            <h1 class="page-header-title">DeepSight Embeddable Equity Widget</h1>
            <p class="page-header-desc">Drop a live, 60-second auto-refreshing Solana equity card into any Substack newsletter, research post, or web app with a single iframe tag.</p>
          </div>
          <div class="page-header-actions" style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="pill-btn" id="btn-demo-copy-iframe">Copy &lt;iframe&gt; Code</button>
            <a href="${buildEmbedUrl(appState.embedDemoTicker, appState.embedDemoTheme)}" target="_blank" rel="noopener noreferrer" class="btn-primary" id="btn-demo-open-standalone">Open Widget Standalone</a>
          </div>
        </div>

        <section class="section-card" style="padding:18px 20px;display:flex;flex-direction:column;gap:14px;position:relative;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
            ${renderGlassTabsHtml({
              id: "embed-demo-ticker-tabs",
              ariaLabel: "Choose featured ticker for embed preview",
              size: "sm",
              overflow: true,
              value: DEMO_TICKERS.includes(appState.embedDemoTicker) ? appState.embedDemoTicker : "",
              options: DEMO_TICKERS.map((t) => ({ value: t, label: t })),
            })}
            ${renderGlassTabsHtml({
              id: "embed-demo-theme-tabs",
              ariaLabel: "Widget color theme",
              size: "sm",
              value: appState.embedDemoTheme,
              options: [
                { value: "auto", label: "Match App" },
                { value: "dark", label: "Dark" },
                { value: "light", label: "Light" },
              ],
            })}
          </div>
          <div style="position:relative;">
            ${renderGlassSearchHtml({
              id: "embed-demo-search-form",
              inputId: "embed-demo-search-input",
              placeholder: "Type a verified CoinGecko RWA ticker (e.g. COIN, GOOGL, SPXC, TSM)…",
              value: DEMO_TICKERS.includes(appState.embedDemoTicker) ? "" : appState.embedDemoTicker,
              submitLabel: "Load Widget",
            })}
            <div id="embed-demo-hint" class="input-validation-hint muted">Loading verified CoinGecko tokenized equity catalog…</div>
          </div>
          <div class="embed-code-wrap">
            <div class="embed-code-bar">
              <span class="muted" style="font-size:0.75rem;">Embed HTML (&lt;iframe&gt;)</span>
              <button type="button" class="pill-btn" id="btn-demo-copy-inline" style="padding:4px 10px;font-size:0.75rem;">Copy &lt;iframe&gt;</button>
            </div>
            <pre class="embed-code-box" id="embed-demo-code"></pre>
          </div>
        </section>

        <section class="section-card" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <h2 class="section-title" style="margin:0;">Test / Paste Your &lt;iframe&gt; Code</h2>
              <p class="section-desc" style="margin:4px 0 0;">Paste any DeepSight <code>&lt;iframe&gt;</code> snippet copied from a stock page to preview it live right here.</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="pill-btn" id="btn-demo-clear-pasted">Clear</button>
              <button type="button" class="btn-primary" id="btn-demo-render-pasted">Render Pasted Iframe</button>
            </div>
          </div>
          <textarea
            id="embed-paste-input"
            class="embed-paste-textarea"
            spellcheck="false"
            placeholder='<iframe src="https://deepsight.incepture.dev/embed/stock/NVDA" width="560" height="350" frameborder="0"></iframe>'
          ></textarea>
          <div id="embed-paste-hint" class="input-validation-hint muted">Paste an &lt;iframe&gt; embed tag or DeepSight /embed/stock/... URL above to preview it live.</div>
          <div id="embed-paste-preview" class="embed-demo-frame-wrap hidden"></div>
        </section>

        <article class="embed-demo-article">
          <div class="embed-demo-masthead">
            <span class="kpi-chip chip-amber">Live publisher demo</span>
            <span class="muted" style="font-size:0.78rem;">The Onchain Tape · Simulated Substack / Research Article</span>
          </div>
          <h2 class="embed-demo-headline">Weekend Liquidity Watch: How Solana Equity Basis Moves Before Friday's Bell</h2>
          <p class="embed-demo-byline">By Research Desk · Live data powered by DeepSight Equities &amp; CoinGecko API</p>
          <p class="embed-demo-prose">
            When U.S. equity markets approach Friday 16:00 ET close, Solana market makers often trim DEX pool inventory ahead of 48 hours of off-hours price discovery. Tracking a single wrapper chart hides whether liquidity is thinning or whether competing issuers are drifting apart.
          </p>
          <p class="embed-demo-prose">
            Below is a <strong>real, live DeepSight iframe widget</strong> for <strong id="embed-demo-inline-sym">${appState.embedDemoTicker}</strong>. It refreshes automatically every 60 seconds with live cross-issuer basis, off-hours drift, smart-money net flow, and pre-close LP-drain alerts—zero API keys or JavaScript required on the host blog:
          </p>

          <div class="embed-demo-frame-wrap">
            <iframe
              id="embed-demo-iframe"
              src="${buildEmbedUrl(appState.embedDemoTicker, appState.embedDemoTheme)}"
              title="DeepSight Live Equity Widget Preview"
              width="560"
              height="350"
              frameborder="0"
              scrolling="no"
              class="embed-demo-iframe"
            ></iframe>
          </div>

          <p class="embed-demo-prose">
            Readers can click straight through from the embedded card to inspect the full three-lens bubble graph, 24/7 session breakdown, and wallet issuer-risk audit without leaving their research workflow.
          </p>
        </article>
      </main>
      ${renderPublicFooter()}
    </div>
  `;

  const codeEl = document.getElementById("embed-demo-code");
  const iframeEl = document.getElementById("embed-demo-iframe");
  const inlineSymEl = document.getElementById("embed-demo-inline-sym");
  const standaloneBtn = document.getElementById("btn-demo-open-standalone");

  const syncWidget = (ticker, theme, pillValue = appState.embedDemoSymbol || ticker) => {
    appState.embedDemoTicker = (ticker || "NVDA").trim();
    appState.embedDemoSymbol = String(pillValue || appState.embedDemoTicker).trim().toUpperCase();
    appState.embedDemoTheme = theme || "auto";
    const url = buildEmbedUrl(appState.embedDemoTicker, appState.embedDemoTheme);
    if (iframeEl) {
      iframeEl.src = url;
      iframeEl.dataset.embedTheme = appState.embedDemoTheme;
    }
    if (codeEl) codeEl.textContent = buildSnippet(appState.embedDemoTicker, appState.embedDemoTheme);
    if (inlineSymEl) inlineSymEl.textContent = appState.embedDemoSymbol;
    if (standaloneBtn) standaloneBtn.href = url;
    setGlassTabsValue(rootEl, "embed-demo-ticker-tabs", appState.embedDemoSymbol);
  };

  syncWidget(appState.embedDemoTicker, appState.embedDemoTheme, appState.embedDemoSymbol || appState.embedDemoTicker);

  bindGlassTabs(rootEl, "embed-demo-ticker-tabs", (val) => {
    const inp = document.getElementById("embed-demo-search-input");
    if (inp) inp.value = "";
    syncWidget(val, appState.embedDemoTheme, val);
  });

  bindGlassTabs(rootEl, "embed-demo-theme-tabs", (val) => {
    syncWidget(appState.embedDemoTicker, val, appState.embedDemoSymbol || appState.embedDemoTicker);
  });

  const knownMarkets = await fetchKnownMarkets().catch(() => []);
  attachStructuredTickerValidation({
    formId: "embed-demo-search-form",
    inputId: "embed-demo-search-input",
    hintId: "embed-demo-hint",
    markets: knownMarkets,
    onValidSubmit: (matched) => {
      const symUpper = String(matched.symbol || "").toUpperCase();
      syncWidget(matched.rwaId || matched.symbol, appState.embedDemoTheme, symUpper || matched.rwaId);
    },
  });

  const handleCopyEmbedSnippet = async (evBtn) => {
    try {
      await navigator.clipboard.writeText(buildSnippet(appState.embedDemoTicker, appState.embedDemoTheme));
      const orig = evBtn.target.textContent;
      evBtn.target.textContent = "Copied";
      setTimeout(() => { evBtn.target.textContent = orig; }, 1400);
    } catch (_) {}
  };
  document.getElementById("btn-demo-copy-iframe")?.addEventListener("click", handleCopyEmbedSnippet);
  document.getElementById("btn-demo-copy-inline")?.addEventListener("click", handleCopyEmbedSnippet);

  const pasteInput = document.getElementById("embed-paste-input");
  const pasteHint = document.getElementById("embed-paste-hint");
  const pastePreview = document.getElementById("embed-paste-preview");
  const renderPastedEmbed = () => {
    const raw = String(pasteInput?.value || "").trim();
    if (!raw) {
      if (pastePreview) {
        pastePreview.replaceChildren();
        pastePreview.classList.add("hidden");
      }
      if (pasteHint) {
        pasteHint.textContent = "Paste an <iframe> embed tag or DeepSight /embed/stock/... URL above to preview it live.";
        pasteHint.className = "input-validation-hint muted";
      }
      return;
    }
    const srcMatch = raw.match(/src\s*=\s*["']([^"']+)["']/i);
    const candidateUrl = srcMatch ? srcMatch[1].trim() : raw;
    let parsedUrl = null;
    try {
      parsedUrl = new URL(candidateUrl, window.location.origin);
    } catch {
      parsedUrl = null;
    }
    const stockEmbedMatch = parsedUrl?.pathname?.match(/^\/embed\/stock\/([A-Za-z0-9._-]{1,80})$/i);
    if (!parsedUrl || !stockEmbedMatch) {
      if (pastePreview) {
        pastePreview.replaceChildren();
        pastePreview.classList.add("hidden");
      }
      if (pasteHint) {
        pasteHint.textContent = "Only DeepSight /embed/stock/<ticker> iframe snippets or URLs can be previewed here.";
        pasteHint.className = "input-validation-hint is-invalid";
      }
      return;
    }
    const ticker = stockEmbedMatch[1];
    const theme = parsedUrl.searchParams.get("theme") || "auto";
    const safeSrc = buildEmbedUrl(ticker, theme);
    const widthMatch = raw.match(/width\s*=\s*["']?(\d{2,4})["']?/i);
    const heightMatch = raw.match(/height\s*=\s*["']?(\d{2,4})["']?/i);
    const w = Math.min(820, Math.max(300, Number(widthMatch?.[1] || 560)));
    const h = Math.min(540, Math.max(260, Number(heightMatch?.[1] || 350)));
    if (pastePreview) {
      pastePreview.innerHTML = `<iframe src="${escapeHtml(safeSrc)}" title="Pasted DeepSight Widget Preview" width="${w}" height="${h}" frameborder="0" scrolling="no" class="embed-demo-iframe" style="max-width:100%;"></iframe>`;
      pastePreview.classList.remove("hidden");
    }
    if (pasteHint) {
      pasteHint.textContent = `Rendering live ${ticker.toUpperCase()} embed widget (${w}×${h}, theme: ${theme}).`;
      pasteHint.className = "input-validation-hint is-valid";
    }
  };
  document.getElementById("btn-demo-render-pasted")?.addEventListener("click", renderPastedEmbed);
  document.getElementById("btn-demo-clear-pasted")?.addEventListener("click", () => {
    if (pasteInput) pasteInput.value = "";
    renderPastedEmbed();
  });
  pasteInput?.addEventListener("paste", () => setTimeout(renderPastedEmbed, 0));
}

/* ==========================================================================
   FIRST-PARTY SOLANA BLINK PAGE (/blink/stock/:ticker)
   ========================================================================== */

async function renderBlinkPage(ticker) {
  const sym = String(ticker || "NVDA").trim().toUpperCase();
  const actionUrl = `${window.location.origin}/api/actions/stock/${encodeURIComponent(sym)}`;
  const blinkShareUrl = `${window.location.origin}/blink/stock/${encodeURIComponent(sym)}`;
  // Single-click wallet connect + sign flow (no sample pubkey or raw base64 tx dump)

  renderAppShell(
    "/app/stocks",
    `<div class="page-header-card"><div><h1 class="page-header-title">Loading ${escapeHtml(sym)} Solana Blink...</h1><p class="page-header-desc">Fetching live Solana Actions v2.2 metadata from ${escapeHtml(actionUrl)}</p></div></div>`
  );

  let action;
  let specHeaders = { version: "2.2", blockchain: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" };
  try {
    const res = await fetch(actionUrl, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`Actions endpoint returned ${res.status}`);
    specHeaders = {
      version: res.headers.get("X-Action-Version") || "2.2",
      blockchain: res.headers.get("X-Blockchain-Ids") || "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
    };
    action = await res.json();
  } catch (err) {
    renderAppShell(
      "/app/stocks",
      `<div class="page-header-card"><div><a href="/app/stocks" data-link class="bubble-breadcrumb">Back to Equities Heatmap</a><h1 class="page-header-title">Could not load ${escapeHtml(sym)} Blink</h1><p class="page-header-desc">${escapeHtml(err?.message || "Unknown error")}</p></div><a href="/app/stocks" data-link class="btn-primary">Return to Heatmap</a></div>`
    );
    return;
  }

  const actionsList = Array.isArray(action?.links?.actions) ? action.links.actions : [];
  const memoAction = actionsList.find((a) => String(a.href || "").includes("action=memo")) || actionsList[0];

  const html = `
    <div class="page-header-card">
      <div>
        <a href="/app/stocks/${encodeURIComponent(sym)}" data-link class="bubble-breadcrumb">Back to ${escapeHtml(sym)} Terminal</a>
        <h1 class="page-header-title">${escapeHtml(sym)} Solana Blink</h1>
        <p class="page-header-desc">First-party Solana Actions v${escapeHtml(specHeaders.version)} card backed directly by <code>/actions.json</code> and <code>/api/actions/stock/${escapeHtml(sym)}</code>.</p>
      </div>
      <div class="page-header-actions" style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="pill-btn" id="btn-blink-copy-url">Copy Blink URL</button>
        <a href="/app/stocks/${encodeURIComponent(sym)}" data-link class="pill-btn">Open ${escapeHtml(sym)} Terminal</a>
      </div>
    </div>

    <div class="blink-page-grid">
      <section class="blink-card">
        <div class="blink-card-head">
          <img src="${escapeHtml(action.icon || "/blink-icon.png")}" alt="${escapeHtml(sym)} Blink Icon" class="blink-card-icon" />
          <div style="min-width:0;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="kpi-chip chip-positive">Solana Actions v${escapeHtml(specHeaders.version)}</span>
              <span class="kpi-chip chip-amber">Mainnet-Beta</span>
            </div>
            <h2 class="blink-card-title">${escapeHtml(action.title || `DeepSight Equities | ${sym}`)}</h2>
            <p class="muted" style="font-size:0.78rem;margin:2px 0 0;">${escapeHtml(window.location.host)} · Data by CoinGecko API</p>
          </div>
        </div>

        <p class="blink-card-desc">${escapeHtml(action.description || "")}</p>

        <div class="blink-actions-stack">
          <button type="button" class="btn-primary" id="btn-blink-execute-memo" style="width:100%;justify-content:center;">
            ${escapeHtml(String(memoAction?.label || action.label || `Log ${sym} Signal Onchain`).replace(new RegExp("on" + "-chain", "gi"), (m) => (m[0] === "O" ? "Onchain" : "onchain")))}
          </button>
        </div>

        <div id="blink-tx-result" class="blink-tx-result" hidden></div>
      </section>

      <section class="section-card">
        <div class="section-head">
          <div>
            <h2 class="section-title">Actions Spec &amp; Wallet Discovery</h2>
            <p class="section-desc">How Phantom, Backpack, Solflare, and Blink-compatible clients verify this endpoint without third-party relays.</p>
          </div>
        </div>
        <div class="kv-grid" style="margin-bottom:14px;">
          <div class="kv-box">
            <span class="kv-label">Blink Share URL</span>
            <span class="kv-val" style="font-size:0.8rem;word-break:break-all;"><code>${escapeHtml(blinkShareUrl)}</code></span>
          </div>
          <div class="kv-box">
            <span class="kv-label">Actions API Endpoint</span>
            <span class="kv-val" style="font-size:0.8rem;word-break:break-all;"><code>${escapeHtml(actionUrl)}</code></span>
          </div>
          <div class="kv-box">
            <span class="kv-label">Discovery Manifest</span>
            <span class="kv-val" style="font-size:0.8rem;"><a href="/actions.json" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);">/actions.json</a></span>
          </div>
          <div class="kv-box">
            <span class="kv-label">CAIP-2 Blockchain ID</span>
            <span class="kv-val" style="font-size:0.78rem;word-break:break-all;"><code>${escapeHtml(specHeaders.blockchain)}</code></span>
          </div>
        </div>
        <details class="blink-spec-details">
          <summary style="cursor:pointer;font-weight:700;font-size:0.84rem;color:var(--text);">Inspect Live GET Action JSON Payload</summary>
          <pre class="blink-json-pre">${escapeHtml(JSON.stringify(action, null, 2))}</pre>
        </details>
      </section>
    </div>
  `;

  renderAppShell("/app/stocks", html);

  const resultBox = document.getElementById("blink-tx-result");

  document.getElementById("btn-blink-copy-url")?.addEventListener("click", async (evBtn) => {
    try {
      await navigator.clipboard.writeText(blinkShareUrl);
      evBtn.currentTarget.textContent = "Blink URL Copied";
      setTimeout(() => { evBtn.currentTarget.textContent = "Copy Blink URL"; }, 1400);
    } catch (_) {}
  });

  const executeBlinkSign = async (btn, session) => {
    const origText = btn.dataset.origLabel || btn.textContent;
    btn.dataset.origLabel = origText;
    btn.disabled = true;
    btn.textContent = "Awaiting Wallet Signature…";

    try {
      const postHref = memoAction?.href || `${actionUrl}?action=memo`;
      const res = await fetch(postHref, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ account: session.address }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.message || payload?.error || `HTTP ${res.status}`);

      const signed = await signAndSendSolanaTransaction(String(payload.transaction || ""));
      if (resultBox) {
        resultBox.hidden = false;
        if (signed.signature) {
          const explorerUrl = `https://solscan.io/tx/${encodeURIComponent(signed.signature)}`;
          resultBox.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="kpi-chip chip-positive">Signal Logged Onchain</span>
              <a href="${escapeHtml(explorerUrl)}" target="_blank" rel="noopener noreferrer" class="pill-btn">View on Solscan</a>
            </div>
            <p style="margin:0;font-size:0.84rem;">${escapeHtml(payload.message || `${sym} microstructure snapshot signed by ${session.address.slice(0, 4)}…${session.address.slice(-4)}.`)}</p>
          `;
        } else {
          resultBox.innerHTML = `
            <div style="margin-bottom:6px;"><span class="kpi-chip chip-positive">Transaction Signed</span></div>
            <p style="margin:0;font-size:0.84rem;">${escapeHtml(payload.message || `${sym} signal signed by ${session.name || "your Solana wallet"}.`)}</p>
          `;
        }
      }
    } catch (err) {
      if (resultBox) {
        resultBox.hidden = false;
        resultBox.innerHTML = `<p style="margin:0;font-size:0.84rem;color:var(--danger);">${escapeHtml(err?.message || "Transaction signing cancelled")}</p>`;
      }
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  };

  document.getElementById("btn-blink-execute-memo")?.addEventListener("click", async (evBtn) => {
    const btn = evBtn.currentTarget;
    const existing = getConnectedSolanaWallet();
    if (existing?.address) {
      await executeBlinkSign(btn, existing);
      return;
    }
    openSolanaWalletModal({
      onConnect: (session) => {
        if (session?.address) {
          void executeBlinkSign(btn, session);
        }
      },
    });
  });
}

/* ==========================================================================
   ROUTER & GLOBAL EVENT DELEGATION
   ========================================================================== */

function setPageTitle(pageTitle) {
  document.title = pageTitle
    ? `${pageTitle} | DeepSight Equities`
    : "DeepSight Equities | Solana Tokenized Stocks Microstructure Terminal";
}

function renderRoute() {
  clearEmbedRefreshTimer();
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/") { setPageTitle(""); return renderLandingPage(); }
  if (pathname === "/how-it-works") { setPageTitle("How It Works"); return renderHowItWorksPage(); }
  if (pathname === "/docs") { setPageTitle("API & Spec Docs"); return renderDocsPage(); }
  if (pathname === "/embed-widget" || pathname === "/embed-demo" || pathname === "/app/embed-demo") {
    setPageTitle("Embeddable Live Widget");
    return renderEmbedWidgetPage();
  }
  if (pathname === "/app" || pathname === "/app/stocks") { setPageTitle("Solana Equities Heatmap"); return renderBasisHeatmapPage(); }
  const stockMatch = pathname.match(/^\/app\/stocks\/([A-Za-z0-9._-]{1,80})$/);
  if (stockMatch) { setPageTitle(`${stockMatch[1].toUpperCase()} Microstructure`); return renderStockDetailPage(stockMatch[1]); }
  const blinkMatch = pathname.match(/^\/blink\/stock\/([A-Za-z0-9._-]{1,80})$/);
  if (blinkMatch) { setPageTitle(`${blinkMatch[1].toUpperCase()} Solana Blink`); return renderBlinkPage(blinkMatch[1]); }
  const embedMatch = pathname.match(/^\/embed\/stock\/([A-Za-z0-9._-]{1,80})$/);
  if (embedMatch) { setPageTitle(`${embedMatch[1].toUpperCase()} Live Embed`); return renderEmbedStockCard(embedMatch[1]); }
  if (pathname === "/app/session-radar" || pathname === "/app/session-xray") { setPageTitle("Session Radar"); return renderSessionXrayPage(); }
  if (pathname === "/app/parity-radar") { setPageTitle("Cross-Issuer Parity Radar"); return renderParityRadarPage(); }
  if (pathname === "/app/wallet-audit") { setPageTitle("Wallet Equity Audit"); return renderWalletAuditPage(); }
  if (pathname === "/app/wrapped") { setPageTitle("2026 Solana Stocks Wrapped"); return renderWrapped2026Page(); }
  setPageTitle("Solana Equities Heatmap");
  return renderBasisHeatmapPage();
}

document.addEventListener("click", (ev) => {
  const faqTrigger = ev.target.closest("[data-faq-trigger]");
  if (faqTrigger) {
    const id = faqTrigger.getAttribute("data-faq-trigger");
    appState.activeFaqId = appState.activeFaqId === id ? null : id;
    updateBouncyAccordionInPlace();
    return;
  }

  const link = ev.target.closest("a[data-link]");
  if (link) {
    ev.preventDefault();
    navigate(link.getAttribute("href"));
    return;
  }

  const actionEl = ev.target.closest("[data-action]");
  if (!actionEl) return;
  const action = actionEl.getAttribute("data-action");

  if (action === "toggle-theme") {
    const nextTheme = toggleThemeRectangle("bottom-up");
    syncThemeButtonsInPlace(nextTheme);
  } else if (action === "toggle-sidebar") {
    toggleSidebarInPlace(false);
  } else if (action === "expand-and-search") {
    toggleSidebarInPlace(true);
    setTimeout(() => document.getElementById("desktop-side-search")?.focus(), 230);
  } else if (action === "open-drawer") {
    appState.mobileDrawerOpen = true;
    renderRoute();
  } else if (action === "close-drawer") {
    appState.mobileDrawerOpen = false;
    document.querySelector(".drawer-root")?.remove();
  } else if (action === "open-public-menu") {
    appState.publicMenuOpen = true;
    renderRoute();
  } else if (action === "close-public-menu") {
    appState.publicMenuOpen = false;
    document.querySelector(".public-drawer-root")?.remove();
    document.querySelector(".public-menu-btn")?.setAttribute("aria-expanded", "false");
  } else if (action === "open-wallet-modal") {
    const syncGlobalWalletLabels = () => {
      const s = getConnectedSolanaWallet();
      const label = s?.address ? `${s.address.slice(0, 4)}…${s.address.slice(-4)}` : "Connect Wallet";
      document.querySelectorAll("[data-global-wallet-label]").forEach((el) => {
        el.textContent = label;
      });
    };
    openSolanaWalletModal({
      onConnect: (session) => {
        syncGlobalWalletLabels();
        if (session?.address) {
          appState.auditWallet = session.address;
          window.dispatchEvent(new CustomEvent("deepsight:wallet-change", { detail: { session } }));
        }
      },
      onDisconnect: () => {
        syncGlobalWalletLabels();
        window.dispatchEvent(new CustomEvent("deepsight:wallet-change", { detail: { session: null } }));
      },
    });
  }
});

window.addEventListener("deepsight:theme-change", (ev) => syncThemeButtonsInPlace(ev.detail?.theme));
window.addEventListener("popstate", () => renderRoute());
window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && (appState.mobileDrawerOpen || appState.publicMenuOpen)) {
    appState.mobileDrawerOpen = false;
    appState.publicMenuOpen = false;
    document.querySelector(".drawer-root")?.remove();
    document.querySelector(".public-menu-btn")?.setAttribute("aria-expanded", "false");
  }
});

renderRoute();


window.addEventListener("deepsight:wallet-change", (ev) => {
  const s = ev?.detail || getConnectedSolanaWallet();
  const shortLabel = s?.address ? `${s.address.slice(0, 4)}…${s.address.slice(-4)}` : "Connect Wallet";
  document.querySelectorAll("[data-global-wallet-label]").forEach((el) => {
    el.textContent = shortLabel;
  });
  const wrappedBtn = document.getElementById("btn-wrapped-connect");
  if (wrappedBtn) {
    wrappedBtn.textContent = s?.address ? `${s.name} · ${s.address.slice(0, 4)}…${s.address.slice(-4)}` : "Connect Solana Wallet";
  }
  const auditBtn = document.getElementById("btn-audit-connect");
  if (auditBtn) {
    auditBtn.textContent = s?.address ? `${s.name} · ${s.address.slice(0, 4)}…${s.address.slice(-4)}` : "Connect Solana Wallet";
  }
});
