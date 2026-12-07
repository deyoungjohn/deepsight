import { fmtPct, fmtUsd, GraphCanvasController } from "./graph-engine.js";
import { ensureThemeTransitionStyles, getTheme, toggleThemeRectangle } from "./theme.js";

ensureThemeTransitionStyles();

const rootEl = document.getElementById("root");

const MAIN_NAV = [
  { href: "/app/overview", label: "Overview", icon: "overview" },
  { href: "/app/explorer", label: "Bubble Explorer", icon: "explorer" },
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
      "No. All 3 locked Golden Specimens (PUMP, ՍЅᎠТ, 1WIN) load in under 50ms from verified frozen snapshots. Live SPL mint scans run through our server-side proxy so API keys never touch the browser.",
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

function themeButtonHtml() {
  const dark = getTheme() === "dark";
  const icon = dark ? ICONS.sun : ICONS.moon;
  const label = dark ? "Light mode" : "Dark mode";
  return `
    <button type="button" class="theme-toggle-btn" data-action="toggle-theme" aria-label="Switch to ${label}" title="${label}">
      <span style="width:18px;height:18px;display:inline-grid;place-items:center;flex-shrink:0;" data-theme-icon>${icon}</span>
      <span class="sidebar-text" data-theme-label>${label}</span>
    </button>
  `;
}

function syncThemeButtonsInPlace() {
  const dark = getTheme() === "dark";
  const icon = dark ? ICONS.sun : ICONS.moon;
  const label = dark ? "Light mode" : "Dark mode";
  document.querySelectorAll("[data-theme-icon]").forEach((el) => {
    el.innerHTML = icon;
  });
  document.querySelectorAll("[data-theme-label]").forEach((el) => {
    el.textContent = label;
  });
  document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
    btn.setAttribute("aria-label", `Switch to ${label}`);
    btn.setAttribute("title", label);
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
          <a href="/app/explorer" data-link>Explorer</a>
        </nav>
        <div class="public-nav-actions">
          <button type="button" class="icon-btn" data-action="toggle-theme" aria-label="Toggle theme" title="Toggle theme">
            <span style="width:18px;height:18px;display:inline-grid;place-items:center;" data-theme-icon>${dark ? ICONS.sun : ICONS.moon}</span>
          </button>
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
              Deepsight maps behavioral wallet clusters using hidden CoinGecko Analyst+ signals—exited ghost extractors, air-gapped shadow cabals, anomalous wash rings, and PumpSwap/Meteora LP drains.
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
            <span class="eco-pill">CoinGecko Analyst+ API</span>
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
            <a href="/app/explorer?specimen=specimen-a-ghost-cabal&lens=ghost" data-link class="btn-primary">Inspect PUMP Ghost Cabal ↗</a>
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
              CoinGecko filters irregular, zero-value, and abnormal price-impact swaps out of its public UI by default. Deepsight opts in via <code>include_anomalous=true</code> to separate organic demand from coordinated wash rings.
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
            <p class="page-header-desc">Three behavioral lenses computed from CoinGecko Analyst+ endpoints not surfaced on public charts or static holder maps.</p>
          </div>
          <a href="/app/explorer" data-link class="btn-primary">Try Live Explorer ↗</a>
        </div>

        <div class="steps-grid">
          <div class="section-card">
            <span class="kpi-chip chip-amber" style="width:fit-content;">Lens 1</span>
            <h2 class="section-title">Ghost-Bubble &amp; Shadow Cabal</h2>
            <p class="muted" style="font-size:0.875rem;">
              Merges <code>/top_holders</code> and <code>/top_traders</code> to retain wallets that already sold 95%+ of their position with &gt;$25K realized PnL. Links wallets via SPL transfers (<code>/wallets/{addr}/transfers</code>) and air-gapped co-held long-tail tokens (<code>/wallets/{addr}/balances?networks=solana</code>).
            </p>
          </div>
          <div class="section-card">
            <span class="kpi-chip chip-danger" style="width:fit-content;">Lens 2</span>
            <h2 class="section-title">Anomalous Volume X-Ray</h2>
            <p class="muted" style="font-size:0.875rem;">
              Queries <code>/tokens/{mint}/trades?include_anomalous=true</code> to pull swaps flagged by CoinGecko for rounding errors, zero-value loops, or irregular price impact. Computes each wallet's Anomaly Ratio and draws wash-loop edges between co-occurring actors.
            </p>
          </div>
          <div class="section-card">
            <span class="kpi-chip chip-positive" style="width:fit-content;">Lens 3</span>
            <h2 class="section-title">LP Choreography &amp; Overhang</h2>
            <p class="muted" style="font-size:0.875rem;">
              Correlates PumpSwap and Meteora DAMM v2 <code>/liquidity_events</code> with targeted <code>/trades/range</code> swap windows, then compares top-cluster USD holdings against CEX <code>cost_to_move_down_usd</code> depth from <code>/coins/{id}/tickers?depth=true</code>.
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
            <p class="page-header-desc">Local server-side proxy endpoints, 60-second TTL caching, and normalized graph payload contracts. Data by CoinGecko API.</p>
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
                <tr><td><code>GET /api/graph/specimen/:slug</code></td><td>Snapshot (&lt;50ms)</td><td>Returns normalized <code>DeepsightGraph</code> from frozen Phase 1 data.</td></tr>
                <tr><td><code>GET /api/graph/live/:mint</code></td><td>Live Proxy (60s TTL)</td><td>Runs budgeted (&lt;=32 calls) CoinGecko Analyst+ scan for any SPL mint.</td></tr>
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

    <form class="sidebar-search sidebar-search-expanded" data-action="sidebar-search-form">
      <span style="width:16px;height:16px;display:inline-grid;place-items:center;flex-shrink:0;">${ICONS.search}</span>
      <input type="text" id="${isMobile ? "mobile-side-search" : "desktop-side-search"}" value="${appState.sidebarQuery}" placeholder="Search pages or SPL mint..." aria-label="Search pages or Solana mint" />
    </form>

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
              <button type="button" class="icon-btn" data-action="toggle-theme" aria-label="Toggle theme">
                <span style="width:18px;height:18px;display:inline-grid;place-items:center;" data-theme-icon>${getTheme() === "dark" ? ICONS.sun : ICONS.moon}</span>
              </button>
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
  const [pump, wash, win] = await fetchAllSpecimens();

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">Overview</h1>
        <p class="page-header-desc">Behavioral forensics across Solana long-tail pools. Inspect locked Golden Specimens or paste any SPL mint to run a live scan.</p>
      </div>
      <div class="page-header-actions">
        <a href="/app/explorer" data-link class="btn-primary">Open Bubble Explorer ↗</a>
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
          <p class="section-desc">Paste any SPL mint address to run a server-proxied 3-lens analysis (60s TTL cache, &lt;=32 CoinGecko Analyst+ calls).</p>
        </div>
      </div>
      <form id="overview-scan-form" style="display:flex;gap:10px;flex-wrap:wrap;">
        <input id="overview-mint-input" type="text" placeholder="e.g. pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn" style="flex:1 1 280px;height:42px;border-radius:12px;border:1px solid var(--border);background:var(--surface-2);color:var(--text);padding:0 14px;outline:none;" />
        <button type="submit" class="btn-primary">Scan Live Mint</button>
      </form>
    </section>

    <section class="section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">Locked Golden Specimens</h2>
          <p class="section-desc">Verified Phase 1 Solana snapshots ready for instant replay (&lt;50ms). Data by CoinGecko API.</p>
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
                <td><a href="/app/explorer?specimen=${slug}&lens=${lens}" data-link class="pill-btn">Inspect ↗</a></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;

  renderAppShell("/app/overview", html);

  document.getElementById("overview-scan-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const val = document.getElementById("overview-mint-input")?.value.trim();
    if (val) navigate(`/app/explorer?mint=${encodeURIComponent(val)}`);
  });
}

async function renderExplorerPage() {
  const params = new URLSearchParams(window.location.search);
  const mintParam = params.get("mint");
  const slugParam = params.get("specimen") || appState.explorerSlug;
  const lensParam =
    params.get("lens") ||
    (slugParam === "specimen-b-wash-ring"
      ? "wash"
      : slugParam === "specimen-c-lp-choreography"
        ? "lp"
        : "ghost");

  appState.explorerSlug = slugParam;
  appState.explorerLens = lensParam;
  appState.explorerLiveMint = mintParam;

  renderAppShell("/app/explorer", `<div class="page-header-card"><h1 class="page-header-title">Loading Bubble Explorer…</h1></div>`);

  let graph;
  try {
    graph = mintParam ? await fetchLiveMint(mintParam) : await fetchSpecimen(slugParam);
  } catch (err) {
    renderAppShell(
      "/app/explorer",
      `<div class="page-header-card"><div><h1 class="page-header-title">Scan failed</h1><p class="page-header-desc">${err.message}</p></div><a href="/app/explorer" data-link class="btn-primary">Load PUMP Specimen</a></div>`
    );
    return;
  }

  appState.activeGraph = graph;

  const html = `
    <div class="page-header-card">
      <div>
        <h1 class="page-header-title">${graph.token.symbol} · Behavioral Bubble Map</h1>
        <p class="page-header-desc">${graph.token.dexId} · Reserve ${fmtUsd(graph.token.reserveUsd)} · ${graph.mode === "snapshot" ? "Snapshot Replay" : "Live CoinGecko Proxy"}</p>
      </div>
      <div class="page-header-actions">
        <div class="pill-group">
          <button type="button" class="pill-btn ${!mintParam && slugParam === "specimen-a-ghost-cabal" ? "active" : ""}" data-spec="specimen-a-ghost-cabal" data-spec-lens="ghost">PUMP</button>
          <button type="button" class="pill-btn ${!mintParam && slugParam === "specimen-b-wash-ring" ? "active" : ""}" data-spec="specimen-b-wash-ring" data-spec-lens="wash">ՍЅᎠТ</button>
          <button type="button" class="pill-btn ${!mintParam && slugParam === "specimen-c-lp-choreography" ? "active" : ""}" data-spec="specimen-c-lp-choreography" data-spec-lens="lp">1WIN</button>
        </div>
      </div>
    </div>

    <div class="explorer-toolbar">
      <div class="pill-group">
        <button type="button" class="pill-btn ${lensParam === "ghost" ? "active" : ""}" data-lens-switch="ghost">1. Ghost &amp; Shadow Cabal</button>
        <button type="button" class="pill-btn ${lensParam === "wash" ? "active" : ""}" data-lens-switch="wash">2. Anomalous X-Ray</button>
        <button type="button" class="pill-btn ${lensParam === "lp" ? "active" : ""}" data-lens-switch="lp">3. LP Choreography</button>
      </div>
      <form id="explorer-mint-form" style="display:flex;gap:8px;">
        <input id="explorer-mint-input" type="text" value="${mintParam || ""}" placeholder="Scan SPL mint..." style="width:220px;height:36px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text);padding:0 10px;font-size:0.8125rem;outline:none;" />
        <button type="submit" class="btn-primary" style="padding:6px 12px;font-size:0.8125rem;">Scan</button>
      </form>
    </div>

    <div class="explorer-grid">
      <div class="canvas-card">
        <div class="canvas-header-bar">
          <div class="canvas-header-meta">
            <strong id="exp-lens-title"></strong>
            <span id="exp-lens-desc"></span>
          </div>
          <div class="canvas-actions">
            <button type="button" id="btn-reset" class="pill-btn">Fit View</button>
            <button type="button" id="btn-physics" class="pill-btn">Pause</button>
          </div>
        </div>

        <div class="canvas-viewport">
          <canvas id="graph-canvas"></canvas>
          <div id="empty-lens-cta" class="empty-lens-cta hidden">
            <p id="empty-lens-msg"></p>
            <button type="button" id="empty-lens-btn" class="btn-primary"></button>
          </div>
          <div class="canvas-legend" id="exp-legend"></div>
          <div id="hover-tooltip" class="tooltip hidden"></div>
        </div>

        <div class="context-strip" id="exp-context-strip"></div>
      </div>

      <div style="display:flex;flex-direction:column;gap:14px;">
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
              : `<p class="muted" style="font-size:0.82rem;">DEX-only token (no CoinGecko CEX depth).</p>`
          }
        </section>

        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">Wallet Inspector</h2>
          <div id="exp-wallet-inspector"><p class="muted" style="font-size:0.82rem;">Click any bubble to inspect realized PnL, average buy price, anomalous ratio, and shared Shadow Cabal tokens.</p></div>
        </section>

        <section class="section-card" style="padding:16px;">
          <h2 class="section-title">Clusters (${graph.clusters.length})</h2>
          <div id="exp-clusters" style="display:flex;flex-direction:column;gap:8px;"></div>
        </section>
      </div>
    </div>
  `;

  renderAppShell("/app/explorer", html);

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
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;">
        <a href="${node.solscanUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:700;font-size:0.86rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${node.label || node.shortAddress} ↗</a>
        <span class="kpi-chip chip-amber">${node.nodeType.replace("_", " ")}</span>
      </div>
      <div class="kv-grid">
        <div class="kv-box"><span class="kv-label">Realized PnL</span><span class="kv-val" style="color:var(--accent-text);">${fmtUsd(node.realizedPnlUsd)}</span></div>
        <div class="kv-box"><span class="kv-label">Holding</span><span class="kv-val">${fmtUsd(node.holdingUsd)}</span></div>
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

    if (lens === "lp" && ctrl.selectedBucketIdx === null && graph.timeline.length > 0) {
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

    document.querySelectorAll("[data-lens-switch]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-lens-switch") === lens);
    });

    const titles = {
      ghost: ["Lens 1 · Ghost & Shadow Cabal", "Amber dashed rings = exited >$25K PnL extractors; violet dotted arcs = shared long-tail holdings."],
      wash: ["Lens 2 · Anomalous Volume X-Ray", "Crimson nodes = repeat is_anomalous actors; organic-only wallets dimmed to 12%."],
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
    if (lens === "wash" && graph.metrics.washActorCount === 0 && graph.metrics.anomalousVolumeUsd < 1) {
      document.getElementById("empty-lens-msg").textContent = `${graph.token.symbol} has clean organic flow (0 repeat anomalous wallets). Inspect a real wash ring?`;
      const btn = document.getElementById("empty-lens-btn");
      btn.textContent = "Switch to ՍЅᎠТ Wash Ring ↗";
      btn.onclick = () => navigate("/app/explorer?specimen=specimen-b-wash-ring&lens=wash");
      ctaBox.classList.remove("hidden");
    } else if (lens === "lp" && graph.metrics.lpEventCount === 0) {
      document.getElementById("empty-lens-msg").textContent = `No PumpSwap or Meteora DAMM v2 liquidity events on ${graph.token.symbol}.`;
      const btn = document.getElementById("empty-lens-btn");
      btn.textContent = "Switch to 1WIN LP Drain ↗";
      btn.onclick = () => navigate("/app/explorer?specimen=specimen-c-lp-choreography&lens=lp");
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
        <div class="strip-cards">
          ${actors
            .map(
              (n) => `<button type="button" class="mini-card" data-focus-node="${n.id}"><div class="mini-card-head"><span class="mini-card-addr">${n.shortAddress}</span><span class="mini-card-val" style="color:var(--danger);">${n.anomalousTxCount} txs</span></div><div class="mini-card-sub">${fmtUsd(n.anomalousVolumeUsd)} (${fmtPct(n.anomalyRatio * 100)})</div></button>`
            )
            .join("") || `<p class="muted" style="font-size:0.8rem;">Zero anomalous repeat wallets.</p>`}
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
    } else {
      const maxAdd = Math.max(1, ...graph.timeline.map((b) => b.lpAddUsd));
      const maxRem = Math.max(1, ...graph.timeline.map((b) => b.lpRemoveUsd));
      const selB = ctrl.selectedBucketIdx !== null ? graph.timeline[ctrl.selectedBucketIdx] : null;
      strip.innerHTML = `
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
          .map(
            (c) => `<button type="button" class="cluster-card-btn" data-cid="${c.clusterId}"><div class="mini-card-head"><span class="mini-card-addr">Cluster ${c.clusterId} (${c.memberCount} wallets)</span><span class="mini-card-val" style="color:var(--accent-text);">${fmtUsd(c.totalRealizedPnlUsd)}</span></div><div class="mini-card-sub">${c.hasShadowEdges ? "Shadow Cabal" : "SPL Transfer"} · Holding ${fmtUsd(c.totalHoldingUsd)}</div></button>`
          )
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

  document.querySelectorAll("[data-lens-switch]").forEach((btn) => {
    btn.addEventListener("click", () => syncLensUI(btn.getAttribute("data-lens-switch")));
  });
  document.querySelectorAll("[data-spec]").forEach((btn) => {
    btn.addEventListener("click", () =>
      navigate(`/app/explorer?specimen=${btn.getAttribute("data-spec")}&lens=${btn.getAttribute("data-spec-lens")}`)
    );
  });
  document.getElementById("btn-reset")?.addEventListener("click", () => ctrl.resetView());
  document.getElementById("btn-physics")?.addEventListener("click", (ev) => {
    ctrl.physicsRunning = !ctrl.physicsRunning;
    ev.target.textContent = ctrl.physicsRunning ? "Pause" : "Resume";
  });
  document.getElementById("explorer-mint-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const val = document.getElementById("explorer-mint-input")?.value.trim();
    if (val) navigate(`/app/explorer?mint=${encodeURIComponent(val)}`);
  });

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
          <p class="page-header-desc">Exposes CoinGecko <code>is_anomalous=true</code> swaps hidden from public charts. Highlighted Specimen: <strong>${wash.token.symbol}</strong> (${wash.token.dexId}).</p>
        </div>
        <a href="/app/explorer?specimen=specimen-b-wash-ring&lens=wash" data-link class="btn-primary">View in Bubble Explorer ↗</a>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><span class="kpi-label">Anomalous Share</span><div class="kpi-value" style="color:var(--danger);">${fmtPct(wash.metrics.anomalousVolumePct)}</div><span class="kpi-sub">of sampled DEX volume</span></div>
        <div class="kpi-card"><span class="kpi-label">Flagged Volume</span><div class="kpi-value">${fmtUsd(wash.metrics.anomalousVolumeUsd)}</div><span class="kpi-sub">Organic: ${fmtUsd(wash.metrics.organicVolumeUsd)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Repeat Wash Wallets</span><div class="kpi-value">${wash.metrics.washActorCount}</div><span class="kpi-sub">5+ anomalous txs each</span></div>
        <div class="kpi-card"><span class="kpi-label">Wash Loop Edges</span><div class="kpi-value">${wash.metrics.washLoopEdgeCount}</div><span class="kpi-sub">Co-occurring 5-min windows</span></div>
      </div>

      <section class="section-card">
        <h2 class="section-title">Repeat Anomalous Wallets (${actors.length})</h2>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Wallet</th><th>Role</th><th>Anomalous Txs</th><th>Anomalous Volume</th><th>Anomaly Ratio</th><th>Solscan</th></tr></thead>
            <tbody>
              ${actors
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
      </section>
    `
  );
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
        <a href="/app/explorer?specimen=specimen-c-lp-choreography&lens=lp" data-link class="btn-primary">Scrub 1WIN Timeline ↗</a>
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
                    <td><a href="/app/explorer?specimen=${slug}&lens=lp" data-link class="pill-btn">Open Lens 3 ↗</a></td>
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
          <p class="page-header-desc">Three verified Solana tokens frozen during Phase 1 validation for zero-key instant replay. Data by CoinGecko API.</p>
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
            <a href="/app/explorer?specimen=${c.slug}&lens=${c.lens}" data-link class="btn-primary" style="margin-top:auto;">Inspect in Explorer ↗</a>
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

function renderRoute() {
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/") return renderLandingPage();
  if (pathname === "/how-it-works") return renderHowItWorksPage();
  if (pathname === "/docs") return renderDocsPage();
  if (pathname === "/app" || pathname === "/app/overview") return renderOverviewPage();
  if (pathname === "/app/explorer") return renderExplorerPage();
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
      navigate(`/app/explorer?mint=${encodeURIComponent(q)}`);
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
