// Custom page-matched skeleton loaders for every Deepsight route,
// including dynamically generated /app/bubble/<token-contract> pages.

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
            ${sk("52px", "22px", 999)}
          </div>
          ${sk("46%", "30px", 8)}
          ${sk("78%", "12px", 6)}
        </div>`
        )
        .join("")}
    </div>
  `;
}

function paginationSkeleton() {
  return `
    <div class="beui-pagination-bar">
      ${sk("132px", "14px", 6)}
      <div style="display:flex;align-items:center;gap:6px;">
        ${Array.from({ length: 6 })
          .map(() => sk("34px", "34px", 999))
          .join("")}
      </div>
    </div>
  `;
}

/* 1. /app/overview */
export function renderOverviewSkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading Overview">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("150px", "28px", 8)}
          ${sk("92%", "14px", 6)}
        </div>
        ${sk("184px", "40px", 12)}
      </div>

      ${kpiCardsSkeleton(4)}

      <section class="section-card">
        <div class="section-head">
          <div style="display:flex;flex-direction:column;gap:8px;flex:1;">
            ${sk("210px", "18px", 7)}
            ${sk("380px", "13px", 6)}
          </div>
        </div>
        ${sk("100%", "44px", 999)}
      </section>

      <section class="section-card">
        <div class="section-head">
          <div style="display:flex;flex-direction:column;gap:8px;flex:1;">
            ${sk("220px", "18px", 7)}
            ${sk("420px", "13px", 6)}
          </div>
          ${sk("170px", "36px", 12)}
        </div>
        <div class="quick-meme-strip">
          ${Array.from({ length: 8 })
            .map(
              () => `
            <div class="quick-meme-card" style="pointer-events:none;">
              <div class="quick-meme-top">
                ${sk("56px", "16px", 6)}
                ${sk("42px", "14px", 6)}
              </div>
              <div class="quick-meme-meta">
                ${sk("72px", "12px", 5)}
                ${sk("38px", "12px", 5)}
              </div>
            </div>`
            )
            .join("")}
        </div>
      </section>

      <section class="section-card">
        <div class="section-head">
          <div style="display:flex;flex-direction:column;gap:8px;flex:1;">
            ${sk("200px", "18px", 7)}
            ${sk("320px", "13px", 6)}
          </div>
          ${sk("108px", "36px", 12)}
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Token</th><th>DEX</th><th>Ghosts</th><th>Shadow / Tx</th><th>Anomalous %</th><th>LP Events</th><th>CEX Overhang</th><th></th></tr>
            </thead>
            <tbody>
              ${Array.from({ length: 3 })
                .map(
                  () => `
                <tr>
                  <td>${sk("54px", "15px", 6)}</td>
                  <td>${sk("94px", "14px", 6)}</td>
                  <td>${sk("28px", "14px", 6)}</td>
                  <td>${sk("44px", "14px", 6)}</td>
                  <td>${sk("48px", "14px", 6)}</td>
                  <td>${sk("32px", "14px", 6)}</td>
                  <td>${sk("64px", "14px", 6)}</td>
                  <td>${sk("78px", "30px", 999)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

/* 2. /app/tokens — Token Explorer table & Top Traders table (10 rows) */
export function renderTokenTableSkeleton(isTraders = false) {
  if (isTraders) {
    return `
      <div class="ds-sk-page" aria-busy="true" aria-label="Loading Top Traders">
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Wallet</th><th>Token</th><th>Realized PnL</th><th>Volume</th><th>Profile</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${Array.from({ length: 10 })
                .map(
                  () => `
                <tr>
                  <td>${sk("112px", "15px", 6)}</td>
                  <td>${sk("54px", "15px", 6)}</td>
                  <td>${sk("74px", "15px", 6)}</td>
                  <td>${sk("78px", "14px", 6)}</td>
                  <td>${sk("104px", "22px", 999)}</td>
                  <td>${sk("88px", "30px", 999)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        ${paginationSkeleton()}
      </div>
    `;
  }

  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading Solana Tokens">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        ${sk("164px", "13px", 6)}
        ${sk("130px", "13px", 6)}
      </div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Token</th><th>Price</th><th>Change</th><th>Market Cap</th><th>Liquidity</th><th>24h Activity</th><th>Age</th><th></th></tr>
          </thead>
          <tbody>
            ${Array.from({ length: 10 })
              .map(
                () => `
              <tr>
                <td>
                  <div style="display:flex;flex-direction:column;gap:5px;">
                    ${sk("64px", "15px", 6)}
                    ${sk("120px", "11px", 5)}
                  </div>
                </td>
                <td>${sk("58px", "14px", 6)}</td>
                <td>${sk("46px", "14px", 6)}</td>
                <td>${sk("72px", "14px", 6)}</td>
                <td>${sk("66px", "14px", 6)}</td>
                <td>
                  <div style="display:flex;flex-direction:column;gap:5px;">
                    ${sk("68px", "14px", 6)}
                    ${sk("78px", "11px", 5)}
                  </div>
                </td>
                <td>${sk("36px", "14px", 6)}</td>
                <td>${sk("62px", "30px", 10)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
      ${paginationSkeleton()}
    </div>
  `;
}

/* 3. /app/bubble/<token-contract> — Dynamically generated per-token Bubble Explorer */
export function renderTokenBubbleSkeleton(mint = "") {
  const shortMint = mint && mint.length >= 12 ? `${mint.slice(0, 6)}…${mint.slice(-4)}` : "Solana token";
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Scanning ${shortMint}">
      <div class="page-header-card">
        <div style="min-width:0;display:flex;flex-direction:column;gap:8px;flex:1;">
          <a href="/app/tokens" data-link class="bubble-breadcrumb">← Back to Token Explorer</a>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            ${sk("128px", "28px", 8)}
            ${sk("160px", "18px", 6)}
          </div>
          <div class="bubble-meta-pills">
            ${sk("126px", "26px", 999)}
            ${sk("82px", "26px", 999)}
            ${sk("94px", "24px", 999)}
            ${sk("86px", "24px", 999)}
            ${sk("136px", "14px", 6)}
          </div>
        </div>
        <div class="page-header-actions" style="flex:0 1 300px;width:100%;">
          ${sk("100%", "38px", 999)}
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

      <div class="explorer-toolbar">
        <div style="display:flex;gap:8px;align-items:center;">
          ${sk("174px", "36px", 999)}
          ${sk("150px", "36px", 999)}
          ${sk("152px", "36px", 999)}
        </div>
        ${sk("134px", "14px", 6)}
      </div>

      <div class="explorer-grid">
        <div class="canvas-card">
          <div class="canvas-header-bar">
            <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
              ${sk("210px", "16px", 6)}
              ${sk("360px", "12px", 5)}
            </div>
            <div style="display:flex;gap:8px;">
              ${sk("74px", "32px", 999)}
              ${sk("64px", "32px", 999)}
            </div>
          </div>

          <div class="canvas-viewport bubble-canvas-viewport ds-sk-constellation">
            <div class="ds-sk-orbit">
              <span class="ds-sk ds-sk-bubble ds-sk-b-core"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b1"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b2"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b3"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b4"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b5"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b6"></span>
              <span class="ds-sk ds-sk-bubble ds-sk-b7"></span>
            </div>
            <div class="ds-sk-scan-pill">Scanning ${shortMint} behavioral graph…</div>
          </div>

          <div class="context-strip">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              ${sk("210px", "15px", 6)}
              ${sk("148px", "12px", 5)}
            </div>
            <div class="strip-cards">
              ${Array.from({ length: 4 })
                .map(
                  () => `
                <div class="mini-card" style="pointer-events:none;gap:8px;">
                  <div class="mini-card-head">
                    ${sk("86px", "13px", 5)}
                    ${sk("58px", "13px", 5)}
                  </div>
                  ${sk("64px", "11px", 5)}
                </div>`
                )
                .join("")}
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:14px;">
          <section class="section-card" style="padding:16px;">
            ${sk("136px", "16px", 6)}
            <div class="kv-grid">
              ${Array.from({ length: 4 })
                .map(() => `<div class="kv-box">${sk("58%", "11px", 5)}${sk("70%", "18px", 6)}</div>`)
                .join("")}
            </div>
          </section>

          <section class="section-card" style="padding:16px;">
            ${sk("152px", "16px", 6)}
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${Array.from({ length: 2 })
                .map(
                  () => `
                <div class="cluster-card-btn" style="pointer-events:none;display:flex;flex-direction:column;gap:8px;">
                  <div class="mini-card-head">${sk("132px", "13px", 5)}${sk("66px", "13px", 5)}</div>
                  ${sk("82%", "11px", 5)}
                </div>`
                )
                .join("")}
            </div>
          </section>

          <section class="section-card" style="padding:16px;">
            ${sk("188px", "16px", 6)}
            <div class="kv-grid">
              ${Array.from({ length: 4 })
                .map(() => `<div class="kv-box">${sk("62%", "11px", 5)}${sk("66%", "18px", 6)}</div>`)
                .join("")}
            </div>
          </section>
        </div>
      </div>
    </div>
  `;
}

/* 4. /app/wash-xray */
export function renderWashXraySkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading Anomalous Volume X-Ray">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("250px", "28px", 8)}
          ${sk("88%", "14px", 6)}
        </div>
        ${sk("196px", "40px", 12)}
      </div>

      ${kpiCardsSkeleton(4)}

      <section class="section-card">
        ${sk("230px", "18px", 7)}
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Wallet</th><th>Role</th><th>Anomalous Txs</th><th>Anomalous Volume</th><th>Anomaly Ratio</th><th>Solscan</th></tr>
            </thead>
            <tbody>
              ${Array.from({ length: 10 })
                .map(
                  () => `
                <tr>
                  <td>${sk("104px", "15px", 6)}</td>
                  <td>${sk("86px", "22px", 999)}</td>
                  <td>${sk("42px", "15px", 6)}</td>
                  <td>${sk("82px", "14px", 6)}</td>
                  <td>${sk("54px", "14px", 6)}</td>
                  <td>${sk("64px", "14px", 6)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        ${paginationSkeleton()}
      </section>
    </div>
  `;
}

/* 5. /app/lp-monitor */
export function renderLpMonitorSkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading LP Choreography">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("276px", "28px", 8)}
          ${sk("86%", "14px", 6)}
        </div>
        ${sk("188px", "40px", 12)}
      </div>

      ${kpiCardsSkeleton(4)}

      <section class="section-card">
        ${sk("256px", "18px", 7)}
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Token</th><th>DEX</th><th>LP Added</th><th>LP Removed</th><th>CEX -2% Depth</th><th>Dump-to-Depth</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${Array.from({ length: 2 })
                .map(
                  () => `
                <tr>
                  <td>${sk("54px", "15px", 6)}</td>
                  <td>${sk("106px", "14px", 6)}</td>
                  <td>${sk("76px", "14px", 6)}</td>
                  <td>${sk("76px", "14px", 6)}</td>
                  <td>${sk("80px", "14px", 6)}</td>
                  <td>${sk("62px", "15px", 6)}</td>
                  <td>${sk("104px", "30px", 999)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

/* 6. /app/specimens */
export function renderSpecimensSkeleton() {
  return `
    <div class="ds-sk-page" aria-busy="true" aria-label="Loading Golden Specimens">
      <div class="page-header-card">
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;max-width:560px;">
          ${sk("210px", "28px", 8)}
          ${sk("84%", "14px", 6)}
        </div>
      </div>

      <div class="steps-grid">
        ${Array.from({ length: 3 })
          .map(
            () => `
          <div class="section-card" style="gap:14px;">
            ${sk("172px", "24px", 999)}
            ${sk("64%", "20px", 7)}
            <div style="display:flex;flex-direction:column;gap:7px;">
              ${sk("100%", "13px", 5)}
              ${sk("82%", "13px", 5)}
            </div>
            <div class="kv-grid">
              <div class="kv-box">${sk("52%", "11px", 5)}${sk("68%", "18px", 6)}</div>
              <div class="kv-box">${sk("48%", "11px", 5)}${sk("54%", "18px", 6)}</div>
            </div>
            ${sk("100%", "40px", 12)}
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
}
