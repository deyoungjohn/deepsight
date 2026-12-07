import { fmtPct, fmtUsd, GraphCanvasController } from "./graph-engine.js";
import { ensureThemeTransitionStyles, getTheme, toggleThemeRectangle } from "./theme.js";
import { bindBeuiPagination, renderBeuiPaginationHtml } from "./beui-pagination.js";
import {
  bindGlassSearch,
  bindGlassSelect,
  bindGlassTabs,
  bindGlobalGlassSearchClear,
  renderGlassSearchHtml,
  renderGlassSelectHtml,
  renderGlassTabsHtml,
  setGlassSelectDisplay,
} from "./liquid-glass.js";

ensureThemeTransitionStyles();
bindGlobalGlassSearchClear();
const TABLE_PAGE_SIZE = 10;

const rootEl = document.getElementById("root");

const SPECIMEN_BY_MINT = {
  pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn: "specimen-a-ghost-cabal",
  "8dusxw3ypZFFQ8Cv5eSY7QqrcyN3JtyEeeQKS5y3DzFv": "specimen-b-wash-ring",
  FjPKUGnF5zBpdEv18gT8FJCtxh3MKrFkoeYekgYr1win: "specimen-c-lp-choreography",
};

const MINT_BY_SPECIMEN = {
  "specimen-a-ghost-cabal": "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn",
  "specimen-b-wash-ring": "8dusxw3ypZFFQ8Cv5eSY7QqrcyN3JtyEeeQKS5y3DzFv",
  "specimen-c-lp-choreography": "FjPKUGnF5zBpdEv18gT8FJCtxh3MKrFkoeYekgYr1win",
};

function tokenBubbleUrl(mint, lens = "") {
  const base = `/app/bubble/${encodeURIComponent(mint)}`;
  return lens ? `${base}?lens=${encodeURIComponent(lens)}` : base;
}

const MAIN_NAV = [
  { href: "/app/overview", label: "Overview", icon: "overview" },
  { href: "/app/tokens", label: "Token Explorer", icon: "tokens" },
  { href: "/app/wash-xray", label: "Wash X-Ray", icon: "wash" },
  { href: "/app/lp-monitor", label: "LP Choreography", icon: "lp" },
  { href: "/app/specimens", label: "Golden Specimens", icon: "specimens" },
];

const FOOTER_NAV = [
  { href: "/how-it-works", label: "How it works", icon: "guide" },
  { href: "/docs", label: "API Docs", icon: "docs" },
];

const FAQ_ITEMS = [
  {
    id: "diff",
    title: "How is Deepsight different from Bubblemaps?",
    description:
      "Bubblemaps maps current token balances and direct transfers of one token. Deepsight adds exited high-PnL ghost bubbles, air-gapped cross-portfolio shadow cabals, CoinGecko anomalous wash-trade rings, PumpSwap and Meteora DAMM v2 LP choreography, and CEX Dump-to-Depth overhang.",
  },
  {
    id: "nokey",
    title: "Does it require an API key to explore the specimens?",
    description:
      "No. All 3 locked Golden Specimens (PUMP, ՍЅᎠТ, 1WIN) load instantaneously from verified snapshots. Live SPL mint scans run through our server-side proxy so API keys never touch the browser.",
  },
  {
    id: "dexes",
    title: "Which Solana DEXes support LP Choreography?",
    description:
      "CoinGecko's liquidity events endpoint natively indexes PumpSwap and Meteora DAMM v2 on Solana. Unsupported DEX pools gracefully display a notice while still rendering Ghost & Shadow Cabal, Anomalous X-Ray, and CEX Overhang.",
  },
  {
    id: "shadow",
    title: "How does Shadow Cabal detection link wallets with zero transfers?",
    description:
      "By comparing non-bluechip Solana SPL token balances across the top holders and top realized-PnL traders. When two air-gapped wallets share 3 or more obscure long-tail holdings, Deepsight draws a dotted Shadow Cabal arc with their Jaccard overlap score.",
  },
];

const ICONS = {
  tokens: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  overview: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  explorer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="12" r="4"/><circle cx="17" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><line x1="11.5" y1="10" x2="14.5" y2="8.5"/><line x1="11.5" y1="14" x2="14.5" y2="15.5"/></svg>`,
  wash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
  lp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>`,
  specimens: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z"/></svg>`,
  guide: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 015 0c0 2-2.5 2-2.5 4"/><circle cx="12" cy="17" r="0.6" fill="currentColor"/></svg>`,
  docs: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h11l5 5v11a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1z"/><path d="M14 4v6h6"/></svg>`,
  sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`,
  chevron: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="6 9 12 15 18 9"/></svg>`,
};

const BRAND_MARK_HTML = `<span class="brand-mark"><img src="/deepsight.svg" alt="Deepsight" class="brand-svg" /></span>`;

const appState = {
  sidebarCollapsed: document.cookie.includes("deepsight_sidebar=collapsed"),
  mobileDrawerOpen: false,
  sidebarQuery: "",
  activeFaqId: FAQ_ITEMS[0].id,
  specimensCache: new Map(),
  explorerSlug: "specimen-a-ghost-cabal",
  explorerLens: "ghost",
  explorerLiveMint: null,
  activeGraph: null,
  canvasCtrl: null,
  memeTab: "top",
  searchCatalog: [],
  memeWindow: "24h",
  memeQuery: "",
  memeMinMcap: "0",
  memeMinLiq: "0",
  memeMinVol: "0",
  memeMinAge: "0",
  memeSort: "mcap",
  memeSortDir: "desc",
  memePage: 1,
  tradersPage: 1,
  washPage: 1,
};

function isSolanaMint(v) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v.trim());
}

async function fetchSpecimen(slug) {
  if (appState.specimensCache.has(slug)) return appState.specimensCache.get(slug);
  const res = await fetch(`/api/graph/specimen/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error(`Failed to load ${slug}`);
  const data = await res.json();
  appState.specimensCache.set(slug, data);
  return data;
}

async function fetchAllSpecimens() {
  return Promise.all([
    fetchSpecimen("specimen-a-ghost-cabal"),
    fetchSpecimen("specimen-b-wash-ring"),
    fetchSpecimen("specimen-c-lp-choreography"),
  ]);
}

async function fetchLiveMint(mint) {
  const res = await fetch(`/api/graph/live/${encodeURIComponent(mint)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function ensureSearchCatalog() {
  if (appState.searchCatalog.length > 0) return appState.searchCatalog;
  try {
    const res = await fetch("/api/explorer/tokens?tab=all&limit=100").then((r) => r.json());
    appState.searchCatalog = res.tokens || [];
  } catch (_) {}
  return appState.searchCatalog;
}

function buildSearchLayers(includePages = true) {
  const tokenItems = (appState.searchCatalog || []).map((t) => ({
    value: t.mint,
    label: t.symbol,
    description: `${t.name} · ${t.dexId}`,
    keywords: [t.name, t.mint, t.dexId],
    href: tokenBubbleUrl(t.mint),
  }));
  const specimenItems = [
    { value: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", label: "PUMP", description: "Ghost & Shadow Cabal Specimen", keywords: ["ghost", "cabal", "pumpswap"], href: tokenBubbleUrl("pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", "ghost") },
    { value: "8dusxw3ypZFFQ8Cv5eSY7QqrcyN3JtyEeeQKS5y3DzFv", label: "ՍЅᎠТ", description: "Anomalous Wash-Ring Specimen", keywords: ["usdt", "wash", "meteora"], href: tokenBubbleUrl("8dusxw3ypZFFQ8Cv5eSY7QqrcyN3JtyEeeQKS5y3DzFv", "wash") },
    { value: "FjPKUGnF5zBpdEv18gT8FJCtxh3MKrFkoeYekgYr1win", label: "1WIN", description: "LP Choreography & Overhang Specimen", keywords: ["lp", "overhang", "meteora"], href: tokenBubbleUrl("FjPKUGnF5zBpdEv18gT8FJCtxh3MKrFkoeYekgYr1win", "lp") },
  ];
  const layers = [
    { value: "tokens", label: "Tokens", icon: ICONS.tokens, items: tokenItems },
    { value: "specimens", label: "Specimens", icon: ICONS.specimens, items: specimenItems },
  ];
  if (includePages) {
    layers.push({
      value: "pages",
      label: "Pages",
      icon: ICONS.overview,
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

function bindSiteGlassSearch(inputId, { includePages = true, showDroplets = true, onQueryChange = null } = {}) {
  const attach = () => {
    bindGlassSearch(rootEl, inputId, {
      layers: buildSearchLayers(includePages),
      showDroplets,
      onQueryChange,
      onSelect: (item) => {
        if (item.href) navigate(item.href);
      },
      onSubmitRaw: (val) => {
        if (isSolanaMint(val)) {
          navigate(tokenBubbleUrl(val));
          return;
        }
        const match = (appState.searchCatalog || []).find(
          (t) => t.symbol.toLowerCase() === val.toLowerCase() || t.name.toLowerCase() === val.toLowerCase()
        );
        if (match) {
          navigate(tokenBubbleUrl(match.mint));
          return;
        }
        const pageMatch = [...MAIN_NAV, ...FOOTER_NAV].find((p) =>
          p.label.toLowerCase().includes(val.toLowerCase())
        );
        if (pageMatch) navigate(pageMatch.href);
      },
    });
  };

  if (appState.searchCatalog.length > 0) {
    attach();
  } else {
    attach();
    ensureSearchCatalog().then(() => {
      // Refresh layers once catalog finishes loading if input still exists
      if (document.getElementById(inputId)) attach();
    });
  }
}

function navigate(path) {
  if (appState.canvasCtrl) {
    appState.canvasCtrl.destroy();
    appState.canvasCtrl = null;
  }
  appState.mobileDrawerOpen = false;
  if (window.location.pathname + window.location.search !== path) {
    window.history.pushState({}, "", path);
  }
  renderRoute();
}

// Exact BeUI ThemeToggle (beui.dev/components/motion/theme-toggle):
// Circular icon button with ActionSwapIcon (blur animation) wired to rectangle View Transition.
function beuiSwitchControlHtml() {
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

function themeButtonHtml() {
  const isDark = getTheme() === "dark";
  return `
    <div class="beui-theme-row">
      <span class="sidebar-text" data-theme-mode-text>${isDark ? "Dark" : "Light"} mode</span>
      ${beuiSwitchControlHtml()}
    </div>
  `;
}

function syncThemeButtonsInPlace() {
  const isDark = getTheme() === "dark";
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
   BEUI BOUNCY ACCORDION (Vanilla JS + CSS Spring Port)
   ========================================================================== */

function renderBouncyAccordionHtml() {
  return `
    <div class="bouncy-accordion" id="faq-bouncy-accordion">
      ${FAQ_ITEMS.map(
        (item) => `
        <div class="bouncy-row-wrap" data-faq-wrap="${item.id}">
          <div class="bouncy-row-card" data-faq-card="${item.id}" data-state="closed">
            <button type="button" class="bouncy-trigger" data-faq-trigger="${item.id}" aria-expanded="false">
              <span class="bouncy-title">${item.title}</span>
              <span class="bouncy-chevron" aria-hidden="true">${ICONS.chevron}</span>
            </button>
            <div class="bouncy-content" data-faq-content="${item.id}">
              <div class="bouncy-content-inner">${item.description}</div>
            </div>
          </div>
        </div>
      `
      ).join("")}
    </div>
  `;
}

function updateBouncyAccordionInPlace() {
  const activeId = appState.activeFaqId;
  const activeIndex = FAQ_ITEMS.findIndex((item) => item.id === activeId);

  FAQ_ITEMS.forEach((item, index) => {
    const open = activeId === item.id;
    const previousIsOpen = activeIndex === index - 1;
    const nextIsOpen = activeIndex === index + 1;
    const startsGroup = open || index === 0 || previousIsOpen;
    const endsGroup = open || index === FAQ_ITEMS.length - 1 || nextIsOpen;
    const separatedFromPrevious = index > 0 && (open || previousIsOpen);

    const wrap = document.querySelector(`[data-faq-wrap="${item.id}"]`);
    const card = document.querySelector(`[data-faq-card="${item.id}"]`);
    const trigger = document.querySelector(`[data-faq-trigger="${item.id}"]`);
    const content = document.querySelector(`[data-faq-content="${item.id}"]`);
    if (!wrap || !card || !trigger || !content) return;

    wrap.classList.toggle("separated", separatedFromPrevious);
    card.setAttribute("data-state", open ? "open" : "closed");
    card.style.borderTopLeftRadius = startsGroup ? "28px" : "0px";
    card.style.borderTopRightRadius = startsGroup ? "28px" : "0px";
    card.style.borderBottomLeftRadius = endsGroup ? "28px" : "0px";
    card.style.borderBottomRightRadius = endsGroup ? "28px" : "0px";

    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    const inner = content.firstElementChild;
    content.style.height = open && inner ? `${inner.offsetHeight}px` : "0px";
  });
}

/* ==========================================================================
   PUBLIC PAGES (/, /how-it-works, /docs)
   ========================================================================== */

function renderPublicNav(pathname) {
  const dark = getTheme() === "dark";
  return `
    <div class="public-nav-wrap">
      <header class="public-nav">
        <a href="/" data-link class="brand-link">
          ${BRAND_MARK_HTML}
          <span class="brand-wordmark">Deepsight</span>
        </a>
        <nav class="public-links">
          <a href="/" data-link class="${pathname === "/" ? "active" : ""}">Home</a>
          <a href="/how-it-works" data-link class="${pathname === "/how-it-works" ? "active" : ""}">How it works</a>
          <a href="/docs" data-link class="${pathname === "/docs" ? "active" : ""}">Docs</a>
          <a href="/app/tokens" data-link>Token Explorer</a>
        </nav>
        <div class="public-nav-actions">
          ${beuiSwitchControlHtml()}
          <a href="/app/overview" data-link class="btn-primary">Launch App ↗</a>
        </div>
      </header>
    </div>
  `;
}

function renderPublicFooter() {
  return `
    <footer class="public-footer">
      <div class="public-footer-inner">
        <div class="brand-link">
          ${BRAND_MARK_HTML}
          <span><strong>Deepsight</strong> · Behavioral Graph Analytics for Solana</span>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:center;">
          <a href="/how-it-works" data-link>How it works</a>
          <a href="/docs" data-link>Docs</a>
          <a href="/app/overview" data-link>App Overview</a>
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
      <main class="public-container animate-page-in">
        <section class="hero-grid">
          <div>
            <h1 class="hero-title">See What Static Holder Maps Hide on Solana.</h1>
            <p class="hero-sub">
              Deepsight maps behavioral wallet clusters on Solana—exited ghost extractors, air-gapped shadow cabals, wash-trading rings, and PumpSwap/Meteora LP drains.
            </p>
            <div class="hero-cta-row">
              <a href="/app/overview" data-link class="btn-primary">Open Deepsight App ↗</a>
              <a href="/how-it-works" data-link class="btn-secondary">How the 3 lenses work</a>
            </div>
            <div class="hero-stats">
              <div>
                <div class="hero-stat-val">25+</div>
                <div class="hero-stat-lbl">Exited Ghost Extractors Tracked per Token</div>
              </div>
              <div>
                <div class="hero-stat-val">55.6%</div>
                <div class="hero-stat-lbl">Anomalous Wash Volume Caught Live</div>
              </div>
              <div>
                <div class="hero-stat-val">1,372×</div>
                <div class="hero-stat-lbl">CEX Dump-to-Depth Overhang Exposed</div>
              </div>
            </div>
          </div>

          <div class="hero-preview-frame">
            <div class="preview-row-2">
              <div class="preview-subcard">
                <span class="kpi-label">Ghost Extraction (PUMP)</span>
                <strong style="font-size:1.35rem;color:var(--accent-text);">$89.4M+</strong>
                <span class="kpi-sub">25 exited wallets invisible on static maps</span>
              </div>
              <div class="preview-subcard">
                <span class="kpi-label">Anomalous Wash (ՍЅᎠТ)</span>
                <strong style="font-size:1.35rem;color:var(--danger);">55.59%</strong>
                <span class="kpi-sub">345 flagged swaps across 8 repeat wallets</span>
              </div>
            </div>
            <div class="preview-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="kpi-label">LP Choreography &amp; CEX Overhang (1WIN)</span>
                <span class="kpi-chip chip-amber">Meteora DAMM v2</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
                <strong style="font-size:1.25rem;">100 LP Events · 3 Aligned Drains</strong>
                <span style="color:var(--positive);font-weight:600;font-size:0.82rem;">Data by CoinGecko API</span>
              </div>
              <div class="split-track">
                <div class="split-organic" style="width:44%"></div>
                <div class="split-anomalous" style="width:56%"></div>
              </div>
            </div>
          </div>
        </section>

        <section class="ecosystem-strip">
          <p class="muted" style="font-size:0.875rem;font-weight:500;">Built natively for Solana long-tail telemetry</p>
          <div class="ecosystem-logos">
            <span class="eco-pill">CoinGecko API</span>
            <span class="eco-pill">Solana SPL</span>
            <span class="eco-pill">PumpSwap</span>
            <span class="eco-pill">Meteora DAMM v2</span>
            <span class="eco-pill">CEX Orderbook Depth</span>
          </div>
        </section>

        <section class="feature-split">
          <div>
            <h2 class="feature-title">Uncover exited ghost extractors and air-gapped shadow cabals</h2>
            <p class="feature-body">
              Traditional bubble maps vanish the moment a whale sells to zero. Deepsight pairs top realized-PnL traders with SPL transfer history and cross-portfolio balance overlap to expose wallets that never even transferred the target token to each other.
            </p>
            <a href="/app/bubble/pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn?lens=ghost" data-link class="btn-primary">Inspect PUMP Ghost Cabal ↗</a>
          </div>
          <div class="feature-visual hero-preview-frame">
            <div class="preview-subcard">
              <span class="kpi-label">Specimen A · PUMP (PumpSwap)</span>
              <strong style="font-size:1.2rem;">25 Exited Ghosts &gt;$25K · 3 Shadow Pairs</strong>
              <p class="muted" style="font-size:0.82rem;">Air-gapped wallets sharing 21 identical Solana long-tail &amp; tokenized-stock holdings.</p>
            </div>
          </div>
        </section>

        <section class="feature-split reverse">
          <div>
            <h2 class="feature-title">X-ray anomalous volume and wash-trading rings</h2>
            <p class="feature-body">
              Public DEX charts routinely hide irregular, zero-value, and abnormal price-impact swaps. Deepsight surfaces those flagged swaps to separate organic demand from coordinated wash rings.
            </p>
            <a href="/app/wash-xray" data-link class="btn-primary">Open Wash X-Ray ↗</a>
          </div>
          <div class="feature-visual hero-preview-frame">
            <div class="preview-subcard">
              <span class="kpi-label">Specimen B · ՍЅᎠТ (Meteora DAMM v2)</span>
              <strong style="font-size:1.2rem;color:var(--danger);">345 Anomalous Swaps · $951.8M Flagged</strong>
              <p class="muted" style="font-size:0.82rem;">8 repeat wallets driving 55.59% of sampled volume with 5 overlapping top accounts.</p>
            </div>
          </div>
        </section>

        <section class="feature-split">
          <div>
            <h2 class="feature-title">Correlate LP drains with swap bursts and CEX depth overhang</h2>
            <p class="feature-body">
              Scrub hourly PumpSwap and Meteora DAMM v2 liquidity add/remove events synchronized with active swap wallets, and compare top-cluster USD holdings directly against CEX -2% orderbook depth.
            </p>
            <a href="/app/lp-monitor" data-link class="btn-primary">Explore LP Choreography ↗</a>
          </div>
          <div class="feature-visual hero-preview-frame">
            <div class="preview-subcard">
              <span class="kpi-label">Specimen C · 1WIN (Meteora DAMM v2)</span>
              <strong style="font-size:1.2rem;color:var(--positive);">100 LP Events · 1,372× Dump-to-Depth</strong>
              <p class="muted" style="font-size:0.82rem;">3 aligned liquidity drain windows paired against thin $19.7K CEX -2% orderbook depth.</p>
            </div>
          </div>
        </section>

        <section class="amber-banner">
          <div>
            <h2>Real-time behavioral forensics for any Solana SPL mint.</h2>
            <p style="opacity:0.92;font-size:0.95rem;margin-top:4px;">Explore frozen Golden Specimens instantly or scan live pools via the server proxy.</p>
          </div>
          <a href="/app/overview" data-link class="btn-light">Launch Workspace ↗</a>
        </section>

        <section>
          <h2 class="feature-title" style="text-align:center;margin-bottom:24px;">Got Questions? We've Got Answers</h2>
          ${renderBouncyAccordionHtml()}
        </section>
      </main>
      ${renderPublicFooter()}
    </div>
  `;

  updateBouncyAccordionInPlace();
}

function renderHowItWorksPage() {
  rootEl.innerHTML = `
    <div class="public-shell">
      ${renderPublicNav("/how-it-works")}
      <main class="public-container animate-page-in">
        <div class="page-header-card">
          <div>
            <h1 class="page-header-title">How Deepsight Works</h1>
            <p class="page-header-desc">Three behavioral lenses powered by on-chain wallet telemetry not surfaced on public charts or static holder maps.</p>
          </div>
          <a href="/app/tokens" data-link class="btn-primary">Open Token Explorer ↗</a>
        </div>

        <div class="steps-grid">
          <div class="section-card">
            <span class="kpi-chip chip-amber" style="width:fit-content;">Lens 1</span>
            <h2 class="section-title">Ghost-Bubble &amp; Shadow Cabal</h2>
            <p class="muted" style="font-size:0.875rem;">
              Combines top holders with top realized-profit traders to retain wallets that already exited 95%+ of their position with &gt;$25K profit. Links wallets through SPL transfers and air-gapped co-held long-tail Solana tokens.
            </p>
          </div>
          <div class="section-card">
            <span class="kpi-chip chip-danger" style="width:fit-content;">Lens 2</span>
            <h2 class="section-title">Anomalous Volume X-Ray</h2>
            <p class="muted" style="font-size:0.875rem;">
              Surfaces swaps flagged for rounding errors, zero-value loops, or irregular price impact. Computes each wallet's anomaly ratio and maps wash-loop connections between co-occurring actors.
            </p>
          </div>
          <div class="section-card">
            <span class="kpi-chip chip-positive" style="width:fit-content;">Lens 3</span>
            <h2 class="section-title">LP Choreography &amp; Overhang</h2>
            <p class="muted" style="font-size:0.875rem;">
              Correlates PumpSwap and Meteora DAMM v2 liquidity add/remove events with synchronized swap windows, then compares top-cluster holdings against CEX -2% orderbook depth.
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
      <main class="public-container animate-page-in">
        <div class="page-header-card">
          <div>
            <h1 class="page-header-title">API &amp; Architecture Documentation</h1>
            <p class="page-header-desc">Server-side API endpoints and normalized graph payload contracts. Data by CoinGecko API.</p>
          </div>
          <a href="/app/overview" data-link class="btn-primary">Open App ↗</a>
        </div>

        <section class="section-card">
          <h2 class="section-title">HTTP Proxy Endpoints</h2>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Endpoint</th><th>Mode</th><th>Description</th></tr>
              </thead>
              <tbody>
                <tr><td><code>GET /api/health</code></td><td>Public</td><td>Health status, specimen count, and live proxy key status.</td></tr>
                <tr><td><code>GET /api/specimens</code></td><td>Snapshot</td><td>Lists the 3 locked Golden Specimens with pool metadata.</td></tr>
                <tr><td><code>GET /api/graph/specimen/:slug</code></td><td>Instant</td><td>Returns normalized <code>DeepsightGraph</code> for a verified Golden Specimen.</td></tr>
                <tr><td><code>GET /api/graph/live/:mint</code></td><td>Live Scan</td><td>Runs an on-demand 3-lens behavioral scan for any Solana SPL mint.</td></tr>
                <tr><td><code>GET /api/explorer/tokens</code></td><td>Explorer</td><td>Returns OG Solana tokens and latest memes with mcap, liquidity, activity, age, and timeframe filters.</td></tr>
                <tr><td><code>GET /api/explorer/traders</code></td><td>Explorer</td><td>Returns top Solana meme traders across 24h, 7d, 30d, 90d, MTD, and YTD windows.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="section-card">
          <h2 class="section-title">Normalized Graph Contract</h2>
          <pre class="code-block">{
  "attribution": "Data by CoinGecko API",
  "mode": "snapshot | live",
  "token": { "mint": "...", "symbol": "PUMP", "dexId": "pumpswap", "reserveUsd": 17568305 },
  "metrics": { "ghostCount": 25, "shadowCabalEdgeCount": 3, "anomalousVolumePct": 0, "lpEventCount": 84 },
  "nodes": [ /* GraphNode[] */ ],
  "edges": [ /* transfer | shadow_cabal | wash_loop */ ],
  "clusters": [ /* Connected components with dumpToDepthRatio */ ],
  "timeline": [ /* Synchronized hourly LP + swap buckets */ ],
  "overhang": { "dumpToDepthRatio": 108.88, "totalCostToMoveDownUsd": 8594370 }
}</pre>
        </section>
      </main>
      ${renderPublicFooter()}
    </div>
  `;
}

/* ==========================================================================
   SOLVERR FLOATING-CARD APPSHELL (/app/*) — IN-PLACE SMOOTH SIDEBAR TOGGLE
   ========================================================================== */

function renderSidebarNavList(pathname, query = "") {
  const term = query.trim().toLowerCase();
  const filtered = term
    ? [...MAIN_NAV, ...FOOTER_NAV].filter((item) => item.label.toLowerCase().includes(term))
    : MAIN_NAV;

  if (filtered.length === 0) {
    return `<p class="muted animate-fade-in" style="padding:8px 10px;font-size:0.8rem;">${isSolanaMint(query) ? "Press Enter to scan this Solana mint." : "No matching page."}</p>`;
  }

  return `<ul class="nav-list">${filtered
    .map((item, idx) => {
      const active =
        item.href === "/app/overview"
          ? pathname === "/app/overview" || pathname === "/app"
          : pathname.startsWith(item.href);
      return `
        <li class="${term ? "animate-row-in" : ""}" style="${term ? `animation-delay:${idx * 30}ms` : ""}">
          <a href="${item.href}" data-link class="nav-item ${active ? "active" : ""}" title="${item.label}">
            ${ICONS[item.icon]}
            <span class="sidebar-text">${item.label}</span>
          </a>
        </li>
      `;
    })
    .join("")}</ul>`;
}

function renderSidebarBody(pathname, isMobile = false) {
  const footerItemsHtml = FOOTER_NAV.map(
    (item) => `
      <li>
        <a href="${item.href}" data-link class="nav-item" title="${item.label}">
          ${ICONS[item.icon]}
          <span class="sidebar-text">${item.label}</span>
        </a>
      </li>
    `
  ).join("");

  return `
    <div class="sidebar-head">
      <a href="/app/overview" data-link class="brand-link">
        ${BRAND_MARK_HTML}
        <span class="sidebar-text"><span class="brand-wordmark">Deepsight</span><span class="brand-sub">Solana Forensics</span></span>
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
      value: appState.sidebarQuery,
      placeholder: "Search pages or SPL mint...",
      ariaLabel: "Search pages or Solana mint",
      formAction: "sidebar-search-form",
      compact: true,
      className: "sidebar-search-expanded",
    })}

    <div class="sidebar-scroll" data-sidebar-nav-slot="${isMobile ? "mobile" : "desktop"}">
      <div class="nav-group-label">${appState.sidebarQuery.trim() ? "Matches" : "Workspace"}</div>
      ${renderSidebarNavList(pathname, appState.sidebarQuery)}
    </div>

    <div class="sidebar-footer">
      ${themeButtonHtml()}
      <ul class="nav-list">${footerItemsHtml}</ul>
      <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" class="attribution-pill">Data by CoinGecko API</a>
    </div>
  `;
}

function renderAppShell(pathname, contentHtml) {
  const collapsed = appState.sidebarCollapsed;
  rootEl.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar-aside">
        <div class="sidebar-card ${collapsed ? "collapsed" : ""}" id="desktop-sidebar-card">
          ${renderSidebarBody(pathname, false)}
        </div>
      </aside>

      <div class="app-main-col">
        <div class="mobile-nav">
          <div class="mobile-nav-card">
            <a href="/app/overview" data-link class="brand-link">
              ${BRAND_MARK_HTML}
              <span class="brand-wordmark">Deepsight</span>
            </a>
            <div style="display:flex;gap:8px;align-items:center;">
              ${beuiSwitchControlHtml()}
              <button type="button" class="icon-btn" data-action="open-drawer" aria-label="Open menu">${ICONS.menu}</button>
            </div>
          </div>
        </div>

        <div class="app-frame animate-page-in">
          ${contentHtml}
        </div>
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
  const card = document.getElementById("desktop-sidebar-card");
  if (card) {
    card.classList.toggle("collapsed", next);
  }
  // Smoothly refit canvas after the 220ms sidebar transition completes
  if (appState.canvasCtrl) {
    setTimeout(() => appState.canvasCtrl?.fitToView(), 240);
  }
}

/* ==========================================================================
   IN-APP PAGES
   ========================================================================== */

async function renderOverviewPage() {
  renderAppShell("/app/overview", `<div class="page-header-card"><h1 class="page-header-title">Loading overview…</h1></div>`);
  const [[pump, wash, win], memeRes] = await Promise.all([
    fetchAllSpecimens(),
    fetch("/api/explorer/tokens?tab=og_memes&window=24h&limit=8").then((r) => r.json()).catch(() => ({ tokens: [] })),
  ]);
  const quickMemes = memeRes.tokens || [];

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Overview</h1>
        <p class="page-header-desc">Behavioral forensics across Solana long-tail pools. Inspect locked Golden Specimens or paste any SPL mint to run a live scan.</p>
      </div>
      <div class="page-header-actions">
        <a href="/app/tokens" data-link class="btn-primary">Open Token Explorer ↗</a>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Ghost Extractors (PUMP)</span>
          <span class="kpi-chip chip-amber">Lens 1</span>
        </div>
        <div class="kpi-value">${pump.metrics.ghostCount}</div>
        <div class="kpi-sub">${pump.metrics.shadowCabalEdgeCount} air-gapped shadow cabal links</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Anomalous Volume (ՍЅᎠТ)</span>
          <span class="kpi-chip chip-danger">Lens 2</span>
        </div>
        <div class="kpi-value">${fmtPct(wash.metrics.anomalousVolumePct)}</div>
        <div class="kpi-sub">${fmtUsd(wash.metrics.anomalousVolumeUsd)} across ${wash.metrics.washActorCount} repeat wallets</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">LP Choreography (1WIN)</span>
          <span class="kpi-chip chip-positive">Lens 3</span>
        </div>
        <div class="kpi-value">${win.metrics.lpEventCount}</div>
        <div class="kpi-sub">Total removed: ${fmtUsd(win.metrics.totalLpRemoveUsd)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Peak CEX Overhang</span>
          <span class="kpi-chip chip-shadow">Depth</span>
        </div>
        <div class="kpi-value">${win.overhang?.dumpToDepthRatio ?? "N/A"}×</div>
        <div class="kpi-sub">1WIN top cluster vs. CEX -2% depth</div>
      </div>
    </div>

    <section class="section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Live Solana Mint Scanner</h2>
          <p class="section-desc">Paste any Solana token address below, or pick a trending meme to run an instant on-demand scan.</p>
        </div>
      </div>
      ${renderGlassSearchHtml({
        id: "overview-scan-form",
        inputId: "overview-mint-input",
        placeholder: "Paste Solana mint (e.g. DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 for BONK)...",
        ariaLabel: "Scan live Solana SPL mint",
        submitLabel: "Scan Mint",
      })}
    </section>

    <section class="section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Quick-Scan Solana Tokens</h2>
          <p class="section-desc">Click any trending Solana meme to launch an immediate on-demand behavioral scan—no contract address hunting required.</p>
        </div>
        <a href="/app/tokens" data-link class="btn-secondary">Open Token Explorer →</a>
      </div>
      <div class="quick-meme-strip">
        ${quickMemes
          .map((t) => {
            const chg = t.changes?.["24h"] ?? 0;
            const href = tokenBubbleUrl(t.mint);
            return `
            <a href="${href}" data-link class="quick-meme-card">
              <div class="quick-meme-top">
                <span class="quick-meme-sym">${t.symbol}</span>
                <span class="quick-meme-chg ${chg >= 0 ? "pos" : "neg"}">${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</span>
              </div>
              <div class="quick-meme-meta">
                <span>MCap ${fmtUsd(t.marketCapUsd)}</span>
                <span style="color:var(--accent-text);font-weight:600;">Scan ↗</span>
              </div>
            </a>`;
          })
          .join("")}
      </div>
    </section>

    <section class="section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Locked Golden Specimens</h2>
          <p class="section-desc">Verified Solana reference specimens ready for instant inspection. Data by CoinGecko API.</p>
        </div>
        <a href="/app/specimens" data-link class="btn-secondary">Compare all</a>
      </div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Token</th><th>DEX</th><th>Ghosts</th><th>Shadow / Tx</th><th>Anomalous %</th><th>LP Events</th><th>CEX Overhang</th><th></th></tr>
          </thead>
          <tbody>
            ${[
              { g: pump, slug: "specimen-a-ghost-cabal", lens: "ghost" },
              { g: wash, slug: "specimen-b-wash-ring", lens: "wash" },
              { g: win, slug: "specimen-c-lp-choreography", lens: "lp" },
            ]
              .map(
                ({ g, slug, lens }) => `
              <tr>
                <td><strong>${g.token.symbol}</strong></td>
                <td>${g.token.dexId}</td>
                <td>${g.metrics.ghostCount}</td>
                <td>${g.metrics.shadowCabalEdgeCount} / ${g.metrics.transferEdgeCount}</td>
                <td style="color:${g.metrics.anomalousVolumePct > 10 ? "var(--danger)" : "inherit"};font-weight:600;">${fmtPct(g.metrics.anomalousVolumePct)}</td>
                <td>${g.metrics.lpEventCount}</td>
                <td>${g.overhang?.dumpToDepthRatio ? `${g.overhang.dumpToDepthRatio}×` : "DEX-only"}</td>
                <td><a href="${tokenBubbleUrl(g.token.mint, lens)}" data-link class="pill-btn">Inspect ↗</a></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;

  renderAppShell("/app/overview", html);

  bindSiteGlassSearch("overview-mint-input", { includePages: true, showDroplets: true });
}

async function renderTokenBubblePage(mint) {
  const cleanMint = (mint || "").trim();
  if (!isSolanaMint(cleanMint)) {
    navigate("/app/tokens");
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const specimenSlug = SPECIMEN_BY_MINT[cleanMint] || null;
  const defaultLens =
    specimenSlug === "specimen-b-wash-ring"
      ? "wash"
      : specimenSlug === "specimen-c-lp-choreography"
        ? "lp"
        : "ghost";
  const lensParam = params.get("lens") || defaultLens;

  appState.explorerLens = lensParam;
  appState.explorerLiveMint = cleanMint;

  renderAppShell(
    "/app/tokens",
    `<div class="page-header-card"><div><a href="/app/tokens" data-link class="bubble-breadcrumb">← Back to Token Explorer</a><h1 class="page-header-title">Scanning ${cleanMint.slice(0, 6)}…${cleanMint.slice(-4)}…</h1><p class="page-header-desc">Building behavioral graph, exited ghost PnL, anomalous volume split, and LP choreography…</p></div></div>`
  );

  let graph;
  try {
    graph = specimenSlug ? await fetchSpecimen(specimenSlug) : await fetchLiveMint(cleanMint);
  } catch (err) {
    renderAppShell(
      "/app/tokens",
      `<div class="page-header-card">
        <div>
          <a href="/app/tokens" data-link class="bubble-breadcrumb">← Back to Token Explorer</a>
          <h1 class="page-header-title">Could not scan token</h1>
          <p class="page-header-desc">${err.message}</p>
        </div>
        <a href="/app/tokens" data-link class="btn-primary">Return to Token Explorer</a>
      </div>`
    );
    return;
  }

  appState.activeGraph = graph;
  const shortMint = `${graph.token.mint.slice(0, 6)}…${graph.token.mint.slice(-4)}`;
  const solscanTokenUrl = `https://solscan.io/token/${encodeURIComponent(graph.token.mint)}`;

  const html = `
    <div class="page-header-card">
      <div style="min-width:0;">
        <a href="/app/tokens" data-link class="bubble-breadcrumb">← Back to Token Explorer</a>
        <h1 class="page-header-title">${graph.token.symbol} <span class="muted" style="font-weight:500;font-size:1rem;">${graph.token.name && graph.token.name !== graph.token.symbol ? graph.token.name : ""}</span></h1>
        <div class="bubble-meta-pills">
          <button type="button" class="contract-copy-pill" id="btn-copy-mint" title="Copy SPL contract address">
            <span>${shortMint}</span>
            <span id="copy-mint-status" style="color:var(--accent-text);font-weight:700;">Copy</span>
          </button>
          <a href="${solscanTokenUrl}" target="_blank" rel="noopener noreferrer" class="contract-copy-pill">Solscan ↗</a>
          <span class="kpi-chip chip-amber">${graph.token.dexId}</span>
          <span class="kpi-chip ${graph.mode === "snapshot" ? "chip-positive" : "chip-shadow"}">${graph.mode === "snapshot" ? "Verified Specimen" : "Live Scan"}</span>
          <span class="muted" style="font-size:0.78rem;">Pool Reserve ${fmtUsd(graph.token.reserveUsd)}</span>
        </div>
      </div>
      <div class="page-header-actions" style="flex:0 1 300px;width:100%;">
        ${renderGlassSearchHtml({
          id: "explorer-mint-form",
          inputId: "explorer-mint-input",
          value: "",
          placeholder: "Jump to another SPL mint...",
          ariaLabel: "Jump to another Solana SPL mint",
          submitLabel: "Scan",
          compact: true,
          className: "explorer-mint-search",
        })}
      </div>
    </div>

    <div class="bubble-kpi-strip">
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Exited Ghost Extractors</span>
        <span class="bubble-kpi-val" style="color:var(--accent-text);">${graph.metrics.ghostCount}</span>
        <span class="bubble-kpi-sub">${graph.metrics.holderCount} top holders mapped</span>
      </div>
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Cluster Connections</span>
        <span class="bubble-kpi-val">${graph.metrics.shadowCabalEdgeCount} / ${graph.metrics.transferEdgeCount}</span>
        <span class="bubble-kpi-sub">Shadow cabal / SPL transfer links</span>
      </div>
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">Anomalous Volume</span>
        <span class="bubble-kpi-val" style="color:${graph.metrics.anomalousVolumePct > 10 ? "var(--danger)" : "var(--positive)"};">${fmtPct(graph.metrics.anomalousVolumePct)}</span>
        <span class="bubble-kpi-sub">${graph.metrics.washActorCount} repeat wash wallets</span>
      </div>
      <div class="bubble-kpi-item">
        <span class="bubble-kpi-lbl">LP Events · CEX Overhang</span>
        <span class="bubble-kpi-val">${graph.metrics.lpEventCount} · ${graph.overhang?.dumpToDepthRatio ? `${graph.overhang.dumpToDepthRatio}×` : "DEX-only"}</span>
        <span class="bubble-kpi-sub">Removed ${fmtUsd(graph.metrics.totalLpRemoveUsd)}</span>
      </div>
    </div>

    <div class="explorer-toolbar">
      ${renderGlassTabsHtml({
        id: "explorer-lens-tabs",
        ariaLabel: "Behavioral Graph Lenses",
        size: "md",
        value: lensParam,
        options: [
          { value: "ghost", label: "1. Ghost & Shadow Cabal" },
          { value: "wash", label: "2. Anomalous X-Ray" },
          { value: "lp", label: "3. LP Choreography" },
        ],
      })}
      <span class="muted" style="font-size:0.78rem;">Data by CoinGecko API</span>
    </div>

    <div class="explorer-grid">
      <div class="canvas-card">
        <div class="canvas-header-bar">
          <div class="canvas-header-meta">
            <strong id="exp-lens-title"></strong>
            <span id="exp-lens-desc"></span>
          </div>
          <div class="canvas-actions ${graph.nodes.length === 0 ? "hidden" : ""}">
            <button type="button" id="btn-reset" class="pill-btn">Fit View</button>
            <button type="button" id="btn-physics" class="pill-btn">Pause</button>
          </div>
        </div>

        <div class="canvas-viewport bubble-canvas-viewport ${graph.nodes.length === 0 ? "is-empty" : ""}">
          <canvas id="graph-canvas"></canvas>
          ${
            graph.nodes.length === 0
              ? `<div class="empty-graph-card" id="empty-graph-state">
                  <div class="empty-graph-icon">${ICONS.tokens}</div>
                  <div class="empty-graph-title">No behavioral graph telemetry indexed yet for ${graph.token.symbol}</div>
                  <p class="empty-graph-desc">CoinGecko has not indexed top-holder or trader history for this Solana mint yet, or the live request was rate-limited. Try another token from the explorer or inspect a verified Golden Specimen.</p>
                  <div class="empty-graph-actions">
                    <a href="/app/tokens" data-link class="btn-secondary">Back to Token Explorer</a>
                    <a href="${tokenBubbleUrl(MINT_BY_SPECIMEN["specimen-a-ghost-cabal"], "ghost")}" data-link class="btn-primary">Inspect PUMP Specimen ↗</a>
                  </div>
                </div>`
              : ""
          }
          <div id="empty-lens-cta" class="empty-lens-cta hidden">
            <p id="empty-lens-msg"></p>
            <button type="button" id="empty-lens-btn" class="btn-primary"></button>
          </div>
          <div class="canvas-legend ${graph.nodes.length === 0 ? "hidden" : ""}" id="exp-legend"></div>
          <div id="hover-tooltip" class="tooltip hidden"></div>
        </div>

        <div class="context-strip" id="exp-context-strip"></div>
      </div>

      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">Wallet Inspector</h2>
          <div id="exp-wallet-inspector"><p class="muted" style="font-size:0.82rem;">Click any bubble to inspect realized PnL, average buy price, anomalous ratio, and shared Shadow Cabal tokens.</p></div>
        </section>

        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">Detected Clusters (${graph.clusters.length})</h2>
          <div id="exp-clusters" style="display:flex;flex-direction:column;gap:8px;"></div>
        </section>

        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">CEX Dump-to-Depth Overhang</h2>
          ${
            graph.overhang
              ? `<div class="kv-grid">
                  <div class="kv-box"><span class="kv-label">Dump-to-Depth</span><span class="kv-val" style="color:var(--accent-text);">${graph.overhang.dumpToDepthRatio ?? "N/A"}×</span></div>
                  <div class="kv-box"><span class="kv-label">CEX -2% Depth</span><span class="kv-val">${fmtUsd(graph.overhang.totalCostToMoveDownUsd)}</span></div>
                  <div class="kv-box"><span class="kv-label">Top Cluster</span><span class="kv-val">${fmtUsd(graph.overhang.topClusterUsd)}</span></div>
                  <div class="kv-box"><span class="kv-label">Anom Tickers</span><span class="kv-val" style="color:var(--danger);">${graph.overhang.anomalousTickerCount}/${graph.overhang.tickerCount}</span></div>
                </div>`
              : `<p class="muted" style="font-size:0.82rem;">DEX-only token (no centralized exchange orderbook depth).</p>`
          }
        </section>
      </div>
    </div>
  `;

  renderAppShell("/app/tokens", html);

  document.getElementById("btn-copy-mint")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(graph.token.mint);
      const st = document.getElementById("copy-mint-status");
      if (st) {
        st.textContent = "Copied!";
        setTimeout(() => {
          st.textContent = "Copy";
        }, 1400);
      }
    } catch (_) {}
  });

  const canvas = document.getElementById("graph-canvas");
  const tooltip = document.getElementById("hover-tooltip");

  const renderWalletPanel = (node) => {
    const el = document.getElementById("exp-wallet-inspector");
    if (!el) return;
    if (!node) {
      el.innerHTML = `<p class="muted" style="font-size:0.82rem;">Click any bubble to inspect realized PnL, average buy price, anomalous ratio, and shared Shadow Cabal tokens.</p>`;
      return;
    }
    const shared = new Set();
    for (const e of graph.edges) {
      if ((e.source === node.id || e.target === node.id) && e.edgeType === "shadow_cabal") {
        (e.metadata?.sharedTokens || []).forEach((t) => shared.add(t));
      }
    }
    const fdvInflated =
      graph.token.reserveUsd > 0 && node.holdingUsd > graph.token.reserveUsd * 2 && !graph.overhang;
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;">
        <a href="${node.solscanUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:700;font-size:0.86rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${node.label || node.shortAddress} ↗</a>
        <span class="kpi-chip chip-amber">${node.nodeType.replace("_", " ")}</span>
      </div>
      <div class="kv-grid">
        <div class="kv-box"><span class="kv-label">Realized PnL</span><span class="kv-val" style="color:var(--accent-text);">${fmtUsd(node.realizedPnlUsd)}</span></div>
        <div class="kv-box"><span class="kv-label">${fdvInflated ? "Supply Share" : "Holding"}</span><span class="kv-val">${fdvInflated ? `${node.supplyPct.toFixed(2)}% (FDV)` : fmtUsd(node.holdingUsd)}</span></div>
        <div class="kv-box"><span class="kv-label">Avg Buy</span><span class="kv-val">${node.avgBuyPriceUsd ? `$${node.avgBuyPriceUsd.toFixed(5)}` : "N/A"}</span></div>
        <div class="kv-box"><span class="kv-label">Anomalous</span><span class="kv-val" style="color:var(--danger);">${node.anomalousTxCount} txs</span></div>
      </div>
      ${
        shared.size > 0
          ? `<div style="margin-top:8px;"><span class="kv-label">Shared long-tail holdings:</span><div class="token-tags">${Array.from(shared).slice(0, 14).map((s) => `<span class="token-tag">${s}</span>`).join("")}</div></div>`
          : ""
      }
    `;
  };

  const ctrl = new GraphCanvasController(canvas, tooltip, {
    onSelectNode: (node) => renderWalletPanel(node),
  });
  ctrl.setGraph(graph, lensParam);
  appState.canvasCtrl = ctrl;

  const syncLensUI = (lens) => {
    appState.explorerLens = lens;
    ctrl.setLens(lens);
    const nextUrl = tokenBubbleUrl(cleanMint, lens);
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState({}, "", nextUrl);
    }

    if (lens === "lp" && ctrl.selectedBucketIdx === null && graph.metrics.lpEventCount > 0 && graph.timeline.length > 0) {
      let bestIdx = 0;
      let bestRem = -1;
      graph.timeline.forEach((b, i) => {
        if (b.lpRemoveUsd > bestRem) {
          bestRem = b.lpRemoveUsd;
          bestIdx = i;
        }
      });
      ctrl.selectedBucketIdx = bestIdx;
    } else if (lens !== "lp") {
      ctrl.selectedBucketIdx = null;
    }

    const titles = {
      ghost: ["Lens 1 · Ghost & Shadow Cabal", "Amber dashed rings = exited >$25K PnL extractors; violet dotted arcs = shared long-tail holdings."],
      wash: ["Lens 2 · Anomalous Volume X-Ray", "Crimson nodes highlight repeat wash-trading actors; organic wallets are dimmed for clarity."],
      lp: ["Lens 3 · LP Choreography & Overhang", "Central Pool Core + radial beams to wallets trading during the selected LP drain hour."],
    };
    document.getElementById("exp-lens-title").textContent = titles[lens][0];
    document.getElementById("exp-lens-desc").textContent = titles[lens][1];

    const legends = {
      ghost: `<span><i class="dot" style="background:var(--info)"></i> Holder</span><span><i class="dot" style="border:2px dashed var(--accent)"></i> Ghost</span><span><i class="dot" style="background:var(--shadow-accent)"></i> Shadow Cabal</span>`,
      wash: `<span><i class="dot" style="background:var(--danger)"></i> Wash Actor</span><span><i class="dot" style="background:var(--info);opacity:0.3"></i> Organic</span>`,
      lp: `<span><i class="dot" style="background:var(--positive)"></i> LP Add / Active</span><span><i class="dot" style="background:var(--danger)"></i> LP Drain</span>`,
    };
    document.getElementById("exp-legend").innerHTML = legends[lens];

    const ctaBox = document.getElementById("empty-lens-cta");
    if (graph.nodes.length === 0) {
      ctaBox.classList.add("hidden");
    } else if (lens === "wash" && graph.metrics.washActorCount === 0 && graph.metrics.anomalousVolumeUsd < 1) {
      document.getElementById("empty-lens-msg").textContent = `${graph.token.symbol} shows clean organic flow (0 repeat wash wallets).`;
      const btn = document.getElementById("empty-lens-btn");
      btn.textContent = "Compare Wash Specimen ↗";
      btn.onclick = () => navigate(tokenBubbleUrl(MINT_BY_SPECIMEN["specimen-b-wash-ring"], "wash"));
      ctaBox.classList.remove("hidden");
    } else if (lens === "lp" && graph.metrics.lpEventCount === 0) {
      document.getElementById("empty-lens-msg").textContent = `No PumpSwap or Meteora DAMM v2 LP events on ${graph.token.symbol}.`;
      const btn = document.getElementById("empty-lens-btn");
      btn.textContent = "Compare LP Specimen ↗";
      btn.onclick = () => navigate(tokenBubbleUrl(MINT_BY_SPECIMEN["specimen-c-lp-choreography"], "lp"));
      ctaBox.classList.remove("hidden");
    } else {
      ctaBox.classList.add("hidden");
    }

    const strip = document.getElementById("exp-context-strip");
    if (lens === "ghost") {
      const ghosts = graph.nodes.filter((n) => n.nodeType === "ghost").sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd).slice(0, 4);
      strip.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:0.86rem;">Top Exited Ghost Extractors (${graph.metrics.ghostCount})</strong>
          <span class="muted" style="font-size:0.76rem;">Click any ghost card to inspect</span>
        </div>
        <div class="strip-cards">
          ${ghosts
            .map(
              (n) => `<button type="button" class="mini-card" data-focus-node="${n.id}"><div class="mini-card-head"><span class="mini-card-addr">${n.shortAddress}</span><span class="mini-card-val" style="color:var(--accent-text);">${fmtUsd(n.realizedPnlUsd)}</span></div><div class="mini-card-sub">${n.clusterId ? `Cluster ${n.clusterId}` : "Exited 0%"}</div></button>`
            )
            .join("") || `<p class="muted">No exited ghosts.</p>`}
        </div>
      `;
      strip.querySelectorAll("[data-focus-node]").forEach((b) => {
        b.addEventListener("click", () => {
          const n = ctrl.nodeById.get(b.getAttribute("data-focus-node"));
          if (n) {
            ctrl.selectedNodeId = n.id;
            renderWalletPanel(n);
          }
        });
      });
    } else if (lens === "wash") {
      const anomPct = Math.min(100, Math.max(0, graph.metrics.anomalousVolumePct));
      const actors = graph.nodes.filter((n) => n.anomalousTxCount > 0).sort((a, b) => b.anomalousTxCount - a.anomalousTxCount).slice(0, 4);
      strip.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.82rem;">
          <strong>Organic vs. Anomalous Split</strong>
          <span class="muted">Organic ${fmtUsd(graph.metrics.organicVolumeUsd)} · Anomalous <strong style="color:var(--danger);">${fmtUsd(graph.metrics.anomalousVolumeUsd)} (${fmtPct(anomPct)})</strong></span>
        </div>
        <div class="split-track">
          <div class="split-organic" style="width:${(100 - anomPct).toFixed(2)}%"></div>
          <div class="split-anomalous" style="width:${anomPct.toFixed(2)}%"></div>
        </div>
        ${
          actors.length > 0
            ? `<div class="strip-cards">
                ${actors
                  .map(
                    (n) => `<button type="button" class="mini-card" data-focus-node="${n.id}"><div class="mini-card-head"><span class="mini-card-addr">${n.shortAddress}</span><span class="mini-card-val" style="color:var(--danger);">${n.anomalousTxCount} txs</span></div><div class="mini-card-sub">${fmtUsd(n.anomalousVolumeUsd)} (${fmtPct(n.anomalyRatio * 100)})</div></button>`
                  )
                  .join("")}
              </div>`
            : `<p class="context-empty-note">Clean flow — zero repeat wash-trading actors detected in sampled swaps.</p>`
        }
      `;
      strip.querySelectorAll("[data-focus-node]").forEach((b) => {
        b.addEventListener("click", () => {
          const n = ctrl.nodeById.get(b.getAttribute("data-focus-node"));
          if (n) {
            ctrl.selectedNodeId = n.id;
            renderWalletPanel(n);
          }
        });
      });
    } else {
      const maxAdd = Math.max(1, ...graph.timeline.map((b) => b.lpAddUsd));
      const maxRem = Math.max(1, ...graph.timeline.map((b) => b.lpRemoveUsd));
      const selB = ctrl.selectedBucketIdx !== null ? graph.timeline[ctrl.selectedBucketIdx] : null;
      strip.innerHTML =
        graph.metrics.lpEventCount === 0 || graph.timeline.length === 0
          ? `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.82rem;">
              <strong>Hourly LP Choreography Timeline</strong>
              <span class="muted" style="font-weight:600;">No LP events recorded</span>
            </div>
            <p class="context-empty-note">Liquidity add/remove choreography is currently indexed for active PumpSwap and Meteora DAMM v2 pools. No hourly LP spikes were recorded for ${graph.token.symbol}.</p>
          `
          : `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.82rem;">
              <strong>Hourly LP Choreography Timeline (${graph.timeline.length} buckets)</strong>
              <span style="color:var(--positive);font-weight:600;">${selB ? `${selB.bucketStartIso.slice(5, 16).replace("T", " ")} UTC · LP +${fmtUsd(selB.lpAddUsd)} / -${fmtUsd(selB.lpRemoveUsd)}` : `Total LP +${fmtUsd(graph.metrics.totalLpAddUsd)} / -${fmtUsd(graph.metrics.totalLpRemoveUsd)}`}</span>
            </div>
            <div class="timeline-bars">
              ${graph.timeline
                .map((b, i) => {
                  const addH = b.lpAddUsd > 0 ? Math.max(12, Math.round((b.lpAddUsd / maxAdd) * 95)) : 0;
                  const remH = b.lpRemoveUsd > 0 ? Math.max(12, Math.round((b.lpRemoveUsd / maxRem) * 95)) : 0;
                  return `<button type="button" class="t-bar ${ctrl.selectedBucketIdx === i ? "selected" : ""}" data-bidx="${i}" title="${b.bucketStartIso.slice(5, 16)} UTC | +${fmtUsd(b.lpAddUsd)} / -${fmtUsd(b.lpRemoveUsd)}"><div class="t-bar-top">${addH ? `<div class="t-fill-add" style="height:${addH}%"></div>` : ""}</div><div class="t-bar-bottom">${remH ? `<div class="t-fill-rem" style="height:${remH}%"></div>` : ""}</div></button>`;
                })
                .join("")}
            </div>
          `;
      strip.querySelectorAll("[data-bidx]").forEach((b) => {
        b.addEventListener("click", () => {
          const i = Number(b.getAttribute("data-bidx"));
          ctrl.selectedBucketIdx = ctrl.selectedBucketIdx === i ? null : i;
          syncLensUI("lp");
        });
      });
    }
  };

  const clusterBox = document.getElementById("exp-clusters");
  clusterBox.innerHTML =
    graph.clusters.length === 0
      ? `<p class="muted" style="font-size:0.82rem;">No multi-wallet clusters detected.</p>`
      : graph.clusters
          .map((c) => {
            const kind = c.hasShadowEdges ? "Shadow Cabal" : "SPL Transfer";
            const supplyText = c.totalSupplyPct > 0 ? `${c.totalSupplyPct.toFixed(1)}% supply` : "";
            const holdingText = c.isPaperFdvInflated
              ? `${supplyText} · Nominal FDV (pool ${fmtUsd(graph.token.reserveUsd)})`
              : `${supplyText ? `${supplyText} · ` : ""}Holding ${fmtUsd(c.totalHoldingUsd)}`;
            return `<button type="button" class="cluster-card-btn" data-cid="${c.clusterId}"><div class="mini-card-head"><span class="mini-card-addr">Cluster ${c.clusterId} (${c.memberCount} wallets)</span><span class="mini-card-val" style="color:var(--accent-text);">PnL ${fmtUsd(c.totalRealizedPnlUsd)}</span></div><div class="mini-card-sub">${kind} · ${holdingText}</div></button>`;
          })
          .join("");
  clusterBox.querySelectorAll("[data-cid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cid = btn.getAttribute("data-cid");
      ctrl.selectedClusterId = ctrl.selectedClusterId === cid ? null : cid;
      clusterBox.querySelectorAll("[data-cid]").forEach((el) => {
        el.classList.toggle("active", el.getAttribute("data-cid") === ctrl.selectedClusterId);
      });
    });
  });

  bindGlassTabs(rootEl, "explorer-lens-tabs", (nextLens) => syncLensUI(nextLens));
  document.getElementById("btn-reset")?.addEventListener("click", () => ctrl.resetView());
  document.getElementById("btn-physics")?.addEventListener("click", (ev) => {
    ctrl.physicsRunning = !ctrl.physicsRunning;
    ev.target.textContent = ctrl.physicsRunning ? "Pause" : "Resume";
  });
  bindSiteGlassSearch("explorer-mint-input", { includePages: false, showDroplets: false });

  syncLensUI(lensParam);
}

async function renderWashXrayPage() {
  renderAppShell("/app/wash-xray", `<div class="page-header-card"><h1 class="page-header-title">Loading Anomalous X-Ray…</h1></div>`);
  const wash = await fetchSpecimen("specimen-b-wash-ring");
  const actors = wash.nodes.filter((n) => n.anomalousTxCount > 0).sort((a, b) => b.anomalousTxCount - a.anomalousTxCount);

  renderAppShell(
    "/app/wash-xray",
    `
      <div class="page-header-card">
        <div>
          <h1 class="page-header-title">Anomalous Volume X-Ray</h1>
          <p class="page-header-desc">Separates genuine organic demand from flagged wash-trading loops hidden from public charts. Highlighted Specimen: <strong>${wash.token.symbol}</strong> (${wash.token.dexId}).</p>
        </div>
        <a href="/app/bubble/8dusxw3ypZFFQ8Cv5eSY7QqrcyN3JtyEeeQKS5y3DzFv?lens=wash" data-link class="btn-primary">View in Bubble Explorer ↗</a>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><span class="kpi-label">Anomalous Share</span><div class="kpi-value" style="color:var(--danger);">${fmtPct(wash.metrics.anomalousVolumePct)}</div><span class="kpi-sub">of sampled DEX volume</span></div>
        <div class="kpi-card"><span class="kpi-label">Flagged Volume</span><div class="kpi-value">${fmtUsd(wash.metrics.anomalousVolumeUsd)}</div><span class="kpi-sub">Organic: ${fmtUsd(wash.metrics.organicVolumeUsd)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Repeat Wash Wallets</span><div class="kpi-value">${wash.metrics.washActorCount}</div><span class="kpi-sub">5+ anomalous txs each</span></div>
        <div class="kpi-card"><span class="kpi-label">Wash Loop Edges</span><div class="kpi-value">${wash.metrics.washLoopEdgeCount}</div><span class="kpi-sub">Co-occurring 5-min windows</span></div>
      </div>

      <section class="section-card">
        <h2 class="section-title">Repeat Anomalous Wallets (${actors.length})</h2>
        <div id="wash-actors-slot"></div>
      </section>
    `
  );

  const renderWashSlice = () => {
    const slot = document.getElementById("wash-actors-slot");
    if (!slot) return;
    const totalPages = Math.max(1, Math.ceil(actors.length / TABLE_PAGE_SIZE));
    appState.washPage = Math.min(totalPages, Math.max(1, appState.washPage));
    const start = (appState.washPage - 1) * TABLE_PAGE_SIZE;
    const slice = actors.slice(start, start + TABLE_PAGE_SIZE);
    slot.innerHTML = `
      <div class="data-table-wrap">
        <table class="data-table">
          <thead><tr><th>Wallet</th><th>Role</th><th>Anomalous Txs</th><th>Anomalous Volume</th><th>Anomaly Ratio</th><th>Solscan</th></tr></thead>
          <tbody>
            ${slice
              .map(
                (a) => `<tr>
                  <td><code>${a.shortAddress}</code></td>
                  <td><span class="kpi-chip chip-danger">${a.nodeType.replace("_", " ")}</span></td>
                  <td><strong>${a.anomalousTxCount}</strong></td>
                  <td>${fmtUsd(a.anomalousVolumeUsd)}</td>
                  <td>${fmtPct(a.anomalyRatio * 100)}</td>
                  <td><a href="${a.solscanUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);">Inspect ↗</a></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
      ${renderBeuiPaginationHtml({
        id: "wash-actors-pagination",
        page: appState.washPage,
        totalPages,
        totalItems: actors.length,
        pageSize: TABLE_PAGE_SIZE,
      })}
    `;
    bindBeuiPagination(slot, "wash-actors-pagination", (nextPage) => {
      appState.washPage = nextPage;
      renderWashSlice();
    });
  };
  renderWashSlice();
}

async function renderLpMonitorPage() {
  renderAppShell("/app/lp-monitor", `<div class="page-header-card"><h1 class="page-header-title">Loading LP Choreography…</h1></div>`);
  const [pump, , win] = await fetchAllSpecimens();

  renderAppShell(
    "/app/lp-monitor",
    `
      <div class="page-header-card">
        <div>
          <h1 class="page-header-title">LP Choreography &amp; CEX Overhang</h1>
          <p class="page-header-desc">Tracks PumpSwap &amp; Meteora DAMM v2 liquidity add/remove events alongside CEX -2% orderbook manipulation depth.</p>
        </div>
        <a href="/app/bubble/FjPKUGnF5zBpdEv18gT8FJCtxh3MKrFkoeYekgYr1win?lens=lp" data-link class="btn-primary">Scrub 1WIN Timeline ↗</a>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><span class="kpi-label">1WIN LP Events</span><div class="kpi-value" style="color:var(--positive);">${win.metrics.lpEventCount}</div><span class="kpi-sub">Meteora DAMM v2</span></div>
        <div class="kpi-card"><span class="kpi-label">1WIN Dump-to-Depth</span><div class="kpi-value" style="color:var(--accent-text);">${win.overhang?.dumpToDepthRatio}×</div><span class="kpi-sub">CEX -2% depth: ${fmtUsd(win.overhang?.totalCostToMoveDownUsd || 0)}</span></div>
        <div class="kpi-card"><span class="kpi-label">PUMP LP Events</span><div class="kpi-value">${pump.metrics.lpEventCount}</div><span class="kpi-sub">Removed: ${fmtUsd(pump.metrics.totalLpRemoveUsd)}</span></div>
        <div class="kpi-card"><span class="kpi-label">PUMP Dump-to-Depth</span><div class="kpi-value" style="color:var(--accent-text);">${pump.overhang?.dumpToDepthRatio}×</div><span class="kpi-sub">CEX -2% depth: ${fmtUsd(pump.overhang?.totalCostToMoveDownUsd || 0)}</span></div>
      </div>

      <section class="section-card">
        <h2 class="section-title">CEX Orderbook Overhang Comparison</h2>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Token</th><th>DEX</th><th>LP Added</th><th>LP Removed</th><th>CEX -2% Depth</th><th>Dump-to-Depth</th><th>Action</th></tr></thead>
            <tbody>
              ${[
                { g: win, slug: "specimen-c-lp-choreography" },
                { g: pump, slug: "specimen-a-ghost-cabal" },
              ]
                .map(
                  ({ g, slug }) => `<tr>
                    <td><strong>${g.token.symbol}</strong></td>
                    <td>${g.token.dexId}</td>
                    <td style="color:var(--positive);">${fmtUsd(g.metrics.totalLpAddUsd)}</td>
                    <td style="color:var(--danger);">${fmtUsd(g.metrics.totalLpRemoveUsd)}</td>
                    <td>${fmtUsd(g.overhang?.totalCostToMoveDownUsd || 0)}</td>
                    <td><strong>${g.overhang?.dumpToDepthRatio ?? "N/A"}×</strong></td>
                    <td><a href="${tokenBubbleUrl(g.token.mint, 'lp')}" data-link class="pill-btn">Open Lens 3 ↗</a></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
    `
  );
}

async function renderSpecimensPage() {
  renderAppShell("/app/specimens", `<div class="page-header-card"><h1 class="page-header-title">Loading Golden Specimens…</h1></div>`);
  const [pump, wash, win] = await fetchAllSpecimens();

  const cards = [
    { g: pump, slug: "specimen-a-ghost-cabal", lens: "ghost", badge: "Lens 1 · Ghost & Shadow Cabal", desc: "25 exited >$25K PnL extractors with 3 air-gapped shadow-cabal pairs sharing 21 identical long-tail tokens." },
    { g: wash, slug: "specimen-b-wash-ring", lens: "wash", badge: "Lens 2 · Anomalous Wash Ring", desc: "Unicode USDT homoglyph pool on Meteora DAMM v2 with 55.59% anomalous wash volume across 8 repeat wallets." },
    { g: win, slug: "specimen-c-lp-choreography", lens: "lp", badge: "Lens 3 · LP Choreography", desc: "100 live Meteora DAMM v2 liquidity events with 3 aligned LP drain spikes and 1,372× CEX Dump-to-Depth overhang." },
  ];

  renderAppShell(
    "/app/specimens",
    `
      <div class="page-header-card">
        <div>
          <h1 class="page-header-title">Golden Specimens</h1>
          <p class="page-header-desc">Three verified Solana reference tokens showcasing Ghost Cabals, Wash Rings, and LP Choreography. Data by CoinGecko API.</p>
        </div>
      </div>

      <div class="steps-grid">
        ${cards
          .map(
            (c) => `
          <div class="section-card">
            <span class="kpi-chip chip-amber" style="width:fit-content;">${c.badge}</span>
            <h2 class="section-title">${c.g.token.symbol} (${c.g.token.dexId})</h2>
            <p class="muted" style="font-size:0.85rem;">${c.desc}</p>
            <div class="kv-grid">
              <div class="kv-box"><span class="kv-label">Reserve</span><span class="kv-val">${fmtUsd(c.g.token.reserveUsd)}</span></div>
              <div class="kv-box"><span class="kv-label">Nodes</span><span class="kv-val">${c.g.metrics.nodeCount}</span></div>
            </div>
            <a href="${tokenBubbleUrl(c.g.token.mint, c.lens)}" data-link class="btn-primary" style="margin-top:auto;">Inspect in Explorer ↗</a>
          </div>`
          )
          .join("")}
      </div>
    `
  );
}

/* ==========================================================================
   ROUTER & IN-PLACE INTERACTIVE EVENT DELEGATION
   ========================================================================== */


function fmtAge(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return "New";
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  if (days < 60) return `${Math.round(days)}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

function fmtPrice(p) {
  if (!Number.isFinite(p) || p <= 0) return "$0.00";
  if (p >= 1) return `$${p.toFixed(2)}`;
  if (p >= 0.01) return `$${p.toFixed(4)}`;
  return `$${p.toPrecision(3)}`;
}

async function renderMemeExplorerPage() {
  const WINDOWS = [
    { value: "24h", label: "24H" },
    { value: "7d", label: "7D" },
    { value: "30d", label: "30D" },
    { value: "90d", label: "90D" },
    { value: "mtd", label: "MTD" },
    { value: "ytd", label: "YTD" },
  ];

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Solana Token Explorer</h1>
        <p class="page-header-desc">Discover OG Solana tokens, DeFi protocols, latest meme launches, and top traders—then open any token's dedicated on-demand Bubble Explorer in one click.</p>
      </div>
      ${renderGlassTabsHtml({
        id: "meme-window-tabs",
        ariaLabel: "Timeframe window",
        size: "sm",
        value: appState.memeWindow,
        options: WINDOWS,
      })}
    </div>

    <div class="meme-controls-bar">
      ${renderGlassTabsHtml({
        id: "meme-main-tabs",
        ariaLabel: "Explorer category",
        size: "md",
        value: appState.memeTab,
        options: [
          { value: "top", label: "Top Tokens" },
          { value: "og_memes", label: "OG Memes" },
          { value: "latest", label: "Latest Memes" },
          { value: "traders", label: "Top Traders" },
        ],
      })}
    </div>

    <section class="section-card">
      <div class="meme-filters-row" id="meme-filters-bar">
        ${renderGlassSearchHtml({
          id: "meme-search-form",
          inputId: "meme-search-input",
          value: appState.memeQuery,
          placeholder: "Search BONK, WIF, POPCAT, or paste SPL mint...",
          ariaLabel: "Search tokens or paste SPL mint",
          compact: true,
        })}
        <div id="meme-selects-wrap" class="meme-filters-row" style="gap:8px;">
          ${renderGlassSelectHtml({
            id: "meme-min-mcap",
            ariaLabel: "Minimum market cap",
            value: appState.memeMinMcap,
            options: [
              { value: "0", label: "Min MCap: Any" },
              { value: "100000", label: "MCap ≥ $100K" },
              { value: "1000000", label: "MCap ≥ $1M" },
              { value: "10000000", label: "MCap ≥ $10M" },
              { value: "100000000", label: "MCap ≥ $100M" },
            ],
          })}
          ${renderGlassSelectHtml({
            id: "meme-min-liq",
            ariaLabel: "Minimum liquidity",
            value: appState.memeMinLiq,
            options: [
              { value: "0", label: "Min Liq: Any" },
              { value: "25000", label: "Liq ≥ $25K" },
              { value: "100000", label: "Liq ≥ $100K" },
              { value: "1000000", label: "Liq ≥ $1M" },
              { value: "10000000", label: "Liq ≥ $10M" },
            ],
          })}
          ${renderGlassSelectHtml({
            id: "meme-min-vol",
            ariaLabel: "Minimum 24h volume",
            value: appState.memeMinVol,
            options: [
              { value: "0", label: "Min Vol: Any" },
              { value: "1000000", label: "24h Vol ≥ $1M" },
              { value: "10000000", label: "24h Vol ≥ $10M" },
              { value: "50000000", label: "24h Vol ≥ $50M" },
            ],
          })}
          ${renderGlassSelectHtml({
            id: "meme-min-age",
            ariaLabel: "Minimum token age",
            value: appState.memeMinAge,
            options: [
              { value: "0", label: "Min Age: Any" },
              { value: "24", label: "Age ≥ 24h" },
              { value: "168", label: "Age ≥ 7d" },
              { value: "720", label: "Age ≥ 30d" },
              { value: "8760", label: "Age ≥ 1y" },
            ],
          })}
          ${renderGlassSelectHtml({
            id: "meme-sort",
            ariaLabel: "Sort tokens by",
            value: appState.memeSort,
            options: [
              { value: "mcap", label: "Sort: Market Cap" },
              { value: "change", label: "Sort: Window Return" },
              { value: "volume", label: "Sort: 24h Volume" },
              { value: "liquidity", label: "Sort: Liquidity" },
              { value: "activity", label: "Sort: 24h Txns" },
              { value: "age", label: "Sort: Newest" },
            ],
          })}
        </div>
      </div>
      <div id="meme-table-slot" style="margin-top:8px;">
        <p class="muted" style="font-size:0.85rem;">Loading Solana token feed…</p>
      </div>
    </section>
  `;

  renderAppShell("/app/tokens", html);

  const loadFeed = async () => {
    const slot = document.getElementById("meme-table-slot");
    if (!slot) return;
    const isTraders = appState.memeTab === "traders";

    const selectsWrap = document.getElementById("meme-selects-wrap");
    if (selectsWrap) selectsWrap.style.display = isTraders ? "none" : "flex";

    if (isTraders) {
      const qs = new URLSearchParams({
        window: appState.memeWindow,
        q: appState.memeQuery,
      });
      const res = await fetch(`/api/explorer/traders?${qs.toString()}`).then((r) => r.json());
      const traders = res.traders || [];
      if (traders.length === 0) {
        slot.innerHTML = `<p class="muted" style="font-size:0.85rem;padding:12px 0;">No matching traders found.</p>`;
        return;
      }

      const renderTradersPage = () => {
        const totalPages = Math.max(1, Math.ceil(traders.length / TABLE_PAGE_SIZE));
        appState.tradersPage = Math.min(totalPages, Math.max(1, appState.tradersPage));
        const start = (appState.tradersPage - 1) * TABLE_PAGE_SIZE;
        const pageRows = traders.slice(start, start + TABLE_PAGE_SIZE);

        slot.innerHTML = `
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Wallet</th>
                  <th>Token</th>
                  <th>Realized PnL (${appState.memeWindow.toUpperCase()})</th>
                  <th>Volume (${appState.memeWindow.toUpperCase()})</th>
                  <th>Profile</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${pageRows
                  .map((tr) => {
                    const href = tokenBubbleUrl(tr.tokenMint);
                    return `<tr>
                      <td><a href="${tr.solscanUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:600;">${tr.label || tr.shortWallet} ↗</a></td>
                      <td><strong>${tr.tokenSymbol}</strong></td>
                      <td style="color:var(--positive);font-weight:700;">${fmtUsd(tr.realizedPnlUsd)}</td>
                      <td>${fmtUsd(tr.volumeUsd)}</td>
                      <td><span class="kpi-chip ${tr.isGhost ? "chip-amber" : "chip-positive"}">${tr.isGhost ? "Ghost Extractor" : "Active Trader"}</span></td>
                      <td><a href="${href}" data-link class="pill-btn">Scan ${tr.tokenSymbol} ↗</a></td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
          ${renderBeuiPaginationHtml({
            id: "meme-traders-pagination",
            page: appState.tradersPage,
            totalPages,
            totalItems: traders.length,
            pageSize: TABLE_PAGE_SIZE,
          })}
        `;
        bindBeuiPagination(slot, "meme-traders-pagination", (nextPage) => {
          appState.tradersPage = nextPage;
          renderTradersPage();
        });
      };
      renderTradersPage();
      return;
    }

    const qs = new URLSearchParams({
      tab: appState.memeTab,
      window: appState.memeWindow,
      q: appState.memeQuery,
      minMcap: appState.memeMinMcap,
      minLiquidity: appState.memeMinLiq,
      minVolume: appState.memeMinVol,
      minAgeHours: appState.memeMinAge,
      sort: appState.memeSort,
      sortDir: appState.memeSortDir,
    });
    const res = await fetch(`/api/explorer/tokens?${qs.toString()}`).then((r) => r.json());
    const tokens = res.tokens || [];
    if (tokens.length === 0) {
      slot.innerHTML = `<p class="muted" style="font-size:0.85rem;padding:12px 0;">No tokens match these filters. Try lowering the minimum thresholds or paste any SPL mint in the search bar.</p>`;
      return;
    }

    const renderTokensPage = () => {
      const totalPages = Math.max(1, Math.ceil(tokens.length / TABLE_PAGE_SIZE));
      appState.memePage = Math.min(totalPages, Math.max(1, appState.memePage));
      const start = (appState.memePage - 1) * TABLE_PAGE_SIZE;
      const pageRows = tokens.slice(start, start + TABLE_PAGE_SIZE);

      slot.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:0.78rem;" class="muted">
          <span>${tokens.length} tokens · Window: <strong>${appState.memeWindow.toUpperCase()}</strong></span>
          <span>Data by CoinGecko API</span>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Token</th>
                <th>Price</th>
                <th>${appState.memeWindow.toUpperCase()}</th>
                <th>Market Cap</th>
                <th>Liquidity</th>
                <th>24h Activity</th>
                <th>Age</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${pageRows
                .map((t) => {
                  const chg = t.changes?.[appState.memeWindow] ?? 0;
                  const href = tokenBubbleUrl(t.mint, t.specimenSlug === "specimen-b-wash-ring" ? "wash" : t.specimenSlug === "specimen-c-lp-choreography" ? "lp" : "");
                  return `<tr>
                    <td>
                      <div class="token-cell-main">
                        <strong>${t.symbol}</strong>
                        <span class="token-cell-sub">${t.name} · ${t.dexId}</span>
                      </div>
                    </td>
                    <td>${fmtPrice(t.priceUsd)}</td>
                    <td style="color:${chg >= 0 ? "var(--positive)" : "var(--danger)"};font-weight:700;">${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</td>
                    <td>${fmtUsd(t.marketCapUsd)}</td>
                    <td>${fmtUsd(t.liquidityUsd)}</td>
                    <td>
                      <div class="token-cell-main">
                        <span>${fmtUsd(t.volume24hUsd)}</span>
                        <span class="token-cell-sub">${t.txns24h.toLocaleString()} txns</span>
                      </div>
                    </td>
                    <td>${fmtAge(t.ageHours)}</td>
                    <td><a href="${href}" data-link class="btn-primary" style="padding:6px 12px;font-size:0.78rem;">Scan</a></td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
        ${renderBeuiPaginationHtml({
          id: "meme-tokens-pagination",
          page: appState.memePage,
          totalPages,
          totalItems: tokens.length,
          pageSize: TABLE_PAGE_SIZE,
        })}
      `;
      bindBeuiPagination(slot, "meme-tokens-pagination", (nextPage) => {
        appState.memePage = nextPage;
        renderTokensPage();
      });
    };
    renderTokensPage();
  };

  bindGlassTabs(rootEl, "meme-main-tabs", (nextTab) => {
    appState.memeTab = nextTab;
    if (nextTab === "latest") {
      appState.memeSort = "age";
      appState.memeSortDir = "asc";
      setGlassSelectDisplay(rootEl, "meme-sort", formatSortDisplay("age", "asc"));
    }
    appState.memePage = 1;
    appState.tradersPage = 1;
    loadFeed();
  });

  bindGlassTabs(rootEl, "meme-window-tabs", (nextWin) => {
    appState.memeWindow = nextWin;
    appState.memePage = 1;
    appState.tradersPage = 1;
    loadFeed();
  });

  bindGlassSelect(rootEl, "meme-min-mcap", (val) => {
    appState.memeMinMcap = val;
    appState.memePage = 1;
    loadFeed();
  });
  bindGlassSelect(rootEl, "meme-min-liq", (val) => {
    appState.memeMinLiq = val;
    appState.memePage = 1;
    loadFeed();
  });
  bindGlassSelect(rootEl, "meme-min-vol", (val) => {
    appState.memeMinVol = val;
    appState.memePage = 1;
    loadFeed();
  });
  bindGlassSelect(rootEl, "meme-min-age", (val) => {
    appState.memeMinAge = val;
    appState.memePage = 1;
    loadFeed();
  });
  const formatSortDisplay = (field, dir) => {
    if (field === "age") return dir === "asc" ? "Sort: Newest ↓" : "Sort: Oldest ↑";
    const names = {
      mcap: "Market Cap",
      change: "Window Return",
      volume: "24h Volume",
      liquidity: "Liquidity",
      activity: "24h Txns",
    };
    return `Sort: ${names[field] || field} ${dir === "desc" ? "↓" : "↑"}`;
  };
  setGlassSelectDisplay(rootEl, "meme-sort", formatSortDisplay(appState.memeSort, appState.memeSortDir));

  bindGlassSelect(rootEl, "meme-sort", (val, isReselect) => {
    if (isReselect || appState.memeSort === val) {
      appState.memeSortDir = appState.memeSortDir === "desc" ? "asc" : "desc";
    } else {
      appState.memeSort = val;
      appState.memeSortDir = val === "age" ? "asc" : "desc";
    }
    setGlassSelectDisplay(rootEl, "meme-sort", formatSortDisplay(appState.memeSort, appState.memeSortDir));
    appState.memePage = 1;
    loadFeed();
  });

  let searchTimer = null;
  bindSiteGlassSearch("meme-search-input", {
    includePages: false,
    showDroplets: false,
    onQueryChange: (q) => {
      appState.memeQuery = q;
      appState.memePage = 1;
      appState.tradersPage = 1;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadFeed, 140);
    },
  });

  await loadFeed();
}

function renderRoute() {
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/") return renderLandingPage();
  if (pathname === "/how-it-works") return renderHowItWorksPage();
  if (pathname === "/docs") return renderDocsPage();
  if (pathname === "/app" || pathname === "/app/overview") return renderOverviewPage();
  if (pathname === "/app/tokens") return renderMemeExplorerPage();
  const bubbleMatch = pathname.match(/^\/app\/bubble\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
  if (bubbleMatch) return renderTokenBubblePage(bubbleMatch[1]);
  if (pathname === "/app/explorer") {
    const p = new URLSearchParams(window.location.search);
    const mint = p.get("mint") || MINT_BY_SPECIMEN[p.get("specimen") || ""];
    if (mint) return navigate(tokenBubbleUrl(mint, p.get("lens") || ""));
    return navigate("/app/tokens");
  }
  if (pathname === "/app/wash-xray") return renderWashXrayPage();
  if (pathname === "/app/lp-monitor") return renderLpMonitorPage();
  if (pathname === "/app/specimens") return renderSpecimensPage();
  return renderLandingPage();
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
    toggleThemeRectangle("bottom-up");
    syncThemeButtonsInPlace();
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
    const dr = document.querySelector(".drawer-root");
    if (dr) dr.remove();
  }
});

document.addEventListener("input", (ev) => {
  if (ev.target.id === "desktop-side-search" || ev.target.id === "mobile-side-search") {
    appState.sidebarQuery = ev.target.value;
    const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
    const slotKey = ev.target.id === "mobile-side-search" ? "mobile" : "desktop";
    const slot = document.querySelector(`[data-sidebar-nav-slot="${slotKey}"]`);
    if (slot) {
      slot.innerHTML = `<div class="nav-group-label">${appState.sidebarQuery.trim() ? "Matches" : "Workspace"}</div>${renderSidebarNavList(pathname, appState.sidebarQuery)}`;
    }
  }
});

document.addEventListener("submit", (ev) => {
  if (ev.target.getAttribute("data-action") === "sidebar-search-form") {
    ev.preventDefault();
    const q = appState.sidebarQuery.trim();
    if (!q) return;
    if (isSolanaMint(q)) {
      appState.sidebarQuery = "";
      navigate(tokenBubbleUrl(q));
      return;
    }
    const match = [...MAIN_NAV, ...FOOTER_NAV].find((item) =>
      item.label.toLowerCase().includes(q.toLowerCase())
    );
    if (match) {
      appState.sidebarQuery = "";
      navigate(match.href);
    }
  }
});

window.addEventListener("popstate", () => renderRoute());
window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && appState.mobileDrawerOpen) {
    appState.mobileDrawerOpen = false;
    document.querySelector(".drawer-root")?.remove();
  }
});

renderRoute();
