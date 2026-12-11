// Custom page-matched skeleton loaders for every DeepSight Equities route,
// including dynamically generated /app/stocks/:ticker pages.

function sk(w, h, radius = 8, extra = "") {
  return `<span class="ds-sk ${extra}" style="width:${w};height:${h};border-radius:${radius}px;" aria-hidden="true"></span>`;
}

function kpiCardsSkeleton(count = 4) {
  return `
    <div class="kpi-grid">
      ${Array.from({ length: count })
        .map(
          () => `
        <div class="kpi-card">
          <div class="kpi-top">
            ${sk("54%", "13px", 6)}
            ${sk("56px", "22px", 999)}
          </div>
          ${sk("48%", "30px", 8)}
          ${sk("78%", "12px", 6)}
        </div>`
        )
        .join("")}
    </div>
  `;
}

/* 1. /app/stocks — Basis Heatmap */
export function renderHeatmapSkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading Basis Heatmap">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("240px", "28px", 8)}
          ${sk("88%", "14px", 6)}
        </div>
        ${sk("220px", "38px", 999)}
      </div>

      ${kpiCardsSkeleton(4)}

      <section class="section-card">
        <div class="meme-filters-row" style="margin-bottom:10px;">
          ${sk("280px", "38px", 999)}
          ${sk("164px", "38px", 999)}
          ${sk("156px", "38px", 999)}
        </div>
        <div class="heatmap-grid">
          ${Array.from({ length: 10 })
            .map(
              () => `
            <div class="heatmap-tile" style="pointer-events:none;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                ${sk("58px", "20px", 6)}
                ${sk("56px", "22px", 999)}
              </div>
              ${sk("72%", "13px", 5)}
              ${sk("48%", "24px", 7)}
              <div style="display:flex;justify-content:space-between;">
                ${sk("42%", "12px", 5)}
                ${sk("36%", "12px", 5)}
              </div>
            </div>`
            )
            .join("")}
        </div>
      </section>
    </div>
  `;
}

/* 2. /app/stocks/:ticker — Dynamic Ticker Tape & Smart-Money Graph */
export function renderStockDetailSkeleton(ticker = "") {
  const sym = (ticker || "EQUITY").toUpperCase();
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading ${sym} Microstructure">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:8px;flex:1;">
          <a href="/app/stocks" data-link class="bubble-breadcrumb">Back to Equities Heatmap</a>
          <div style="display:flex;align-items:center;gap:10px;">
            ${sk("96px", "28px", 8)}
            ${sk("180px", "18px", 6)}
          </div>
          ${sk("76%", "15px", 6)}
        </div>
        <div style="display:flex;gap:8px;">
          ${sk("112px", "36px", 999)}
          ${sk("112px", "36px", 999)}
        </div>
      </div>

      <div class="bubble-kpi-strip">
        ${Array.from({ length: 4 })
          .map(
            () => `
          <div class="bubble-kpi-item">
            ${sk("62%", "12px", 5)}
            ${sk("48%", "22px", 7)}
            ${sk("74%", "11px", 5)}
          </div>`
          )
          .join("")}
      </div>

      <div class="explorer-grid">
        <div class="canvas-card">
          <div class="canvas-header-bar">
            <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
              ${sk("220px", "16px", 6)}
              ${sk("340px", "12px", 5)}
            </div>
            <div style="display:flex;gap:8px;">
              ${sk("74px", "32px", 999)}
              ${sk("64px", "32px", 999)}
            </div>
          </div>
          <div class="canvas-viewport bubble-canvas-viewport ds-churn-canvas" role="status" aria-label="Loading ${sym} graph">
            <div class="ds-churn-grid" aria-hidden="true">
              ${Array.from({ length: 240 })
                .map((_, idx) => {
                  const col = idx % 20;
                  const row = Math.floor(idx / 20);
                  const delay = (((col * 7 + row * 13 + ((col ^ row) % 5) * 3) % 19) * 0.082).toFixed(3);
                  return `<span class="ds-churn-cell" style="animation-delay:-${delay}s;"></span>`;
                })
                .join("")}
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px;">
          <section class="section-card" style="padding:16px;">
            ${sk("150px", "16px", 6)}
            <div class="kv-grid">
              ${Array.from({ length: 4 })
                .map(() => `<div class="kv-box">${sk("58%", "11px", 5)}${sk("70%", "18px", 6)}</div>`)
                .join("")}
            </div>
          </section>
          <section class="section-card" style="padding:16px;">
            ${sk("164px", "16px", 6)}
            ${sk("100%", "54px", 12)}
            ${sk("100%", "54px", 12)}
          </section>
        </div>
      </div>
    </div>
  `;
}

/* 3. /app/session-xray */
export function renderSessionXraySkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading 24/7 Session X-Ray">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("260px", "28px", 8)}
          ${sk("86%", "14px", 6)}
        </div>
      </div>
      ${kpiCardsSkeleton(4)}
      <section class="section-card">
        ${sk("240px", "18px", 7)}
        ${Array.from({ length: 5 })
          .map(() => `<div style="display:flex;gap:12px;align-items:center;">${sk("136px", "16px", 6)}${sk("100%", "24px", 999)}</div>`)
          .join("")}
      </section>
      <section class="section-card" style="flex:1;">
        ${sk("210px", "18px", 7)}
        ${Array.from({ length: 8 })
          .map(() => sk("100%", "38px", 10))
          .join("")}
      </section>
    </div>
  `;
}

/* 4. /app/parity-radar */
export function renderParityRadarSkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading Parity & DeFi Radar">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("280px", "28px", 8)}
          ${sk("84%", "14px", 6)}
        </div>
      </div>
      <section class="section-card">
        ${sk("220px", "18px", 7)}
        ${Array.from({ length: 8 })
          .map(() => sk("100%", "38px", 10))
          .join("")}
      </section>
      <section class="section-card" style="flex:1;">
        ${sk("250px", "18px", 7)}
        ${Array.from({ length: 6 })
          .map(() => sk("100%", "38px", 10))
          .join("")}
      </section>
    </div>
  `;
}

/* 5. /app/wallet-audit */
export function renderWalletAuditSkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Auditing Wallet Equities">
      ${kpiCardsSkeleton(4)}
      <section class="section-card" style="flex:1;">
        ${sk("210px", "18px", 7)}
        ${Array.from({ length: 9 })
          .map(() => sk("100%", "40px", 10))
          .join("")}
      </section>
    </div>
  `;
}
