import { escapeHtml } from "./liquid-glass.js";

/**
 * Two-mode zero-dependency SVG chart for GET /api/stocks/rwa-quoted-pools:
 * - "hub": Hub & Spoke (tokenized equities as hubs sized by reserveUsd, paired Solana tokens as orbiting spokes colored by 24h change)
 * - "scatter": Liquidity vs. Volume log-scale scatter plot (X = reserveUsd, Y = volume24hUsd, radius = turnover)
 */
export function renderStockQuotedGraph(container, pools) {
  if (!container) return;
  if (!Array.isArray(pools) || pools.length === 0) {
    container.innerHTML = `<div class="muted" style="font-size:0.86rem;padding:12px 4px;">No active stock-quoted Solana pools returned.</div>`;
    return;
  }

  let mode = "hub";
  let selectedPool = pools[0];

  const fmtUsd = (n) => {
    const v = Number(n || 0);
    return v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`;
  };

  function draw() {
    const hubsMap = new Map();
    for (const p of pools) {
      const key = p.quoteSymbol || "RWA";
      const prev = hubsMap.get(key) ?? { symbol: key, reserve: 0, volume: 0, pools: [] };
      prev.reserve += Number(p.reserveUsd || 0);
      prev.volume += Number(p.volume24hUsd || 0);
      prev.pools.push(p);
      hubsMap.set(key, prev);
    }
    const hubs = [...hubsMap.values()].toSorted((a, b) => b.reserve - a.reserve).slice(0, 4);

    const W = 860;
    const H = 440;
    let svgBody = "";

    if (mode === "hub") {
      const cxBase = W / (hubs.length + 1);
      hubs.forEach((hub, hi) => {
        const hx = cxBase * (hi + 1);
        const hy = H / 2 + (hi % 2 === 0 ? -22 : 26);
        const hubR = Math.max(28, Math.min(46, 22 + Math.sqrt(hub.reserve / 1e5) * 4));
        const spokes = hub.pools.slice(0, 6);

        spokes.forEach((pool, si) => {
          const angle = (Math.PI * 2 * si) / Math.max(spokes.length, 1) - Math.PI / 2;
          const dist = 122 + (si % 2) * 24;
          const sx = hx + Math.cos(angle) * dist;
          const sy = hy + Math.sin(angle) * dist;
          const isSel = selectedPool?.poolAddress === pool.poolAddress;
          const chg = Number(pool.priceChange24hPct || 0);
          const stroke = isSel ? "var(--accent)" : "var(--border-strong)";
          const width = Math.max(1.5, Math.min(6, Math.sqrt(Number(pool.reserveUsd || 0) / 5e4)));
          const dotColor = chg > 0.2 ? "var(--positive)" : chg < -0.2 ? "var(--danger)" : "#38bdf8";
          const safeAddr = escapeHtml(pool.poolAddress || "");
          const safeBase = escapeHtml(String(pool.baseSymbol || "TOKEN").slice(0, 8));

          svgBody += `
            <line x1="${hx}" y1="${hy}" x2="${sx}" y2="${sy}" stroke="${stroke}" stroke-width="${width}"
              class="sq-edge" data-pool="${safeAddr}" style="cursor:pointer" />
            <g class="sq-spoke" data-pool="${safeAddr}" style="cursor:pointer">
              <circle cx="${sx}" cy="${sy}" r="19" fill="var(--surface-2)" stroke="${isSel ? "var(--accent)" : dotColor}" stroke-width="2" />
              <text x="${sx}" y="${sy - 2}" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="600">${safeBase}</text>
              <text x="${sx}" y="${sy + 10}" text-anchor="middle" fill="${dotColor}" font-size="9">${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</text>
            </g>`;
        });

        svgBody += `
          <circle cx="${hx}" cy="${hy}" r="${hubR + 6}" fill="none" stroke="rgba(56,189,248,0.28)" stroke-width="2" />
          <circle cx="${hx}" cy="${hy}" r="${hubR}" fill="var(--surface)" stroke="#38bdf8" stroke-width="2.5" />
          <text x="${hx}" y="${hy - 2}" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="600">${escapeHtml(hub.symbol)}</text>
          <text x="${hx}" y="${hy + 14}" text-anchor="middle" fill="var(--muted)" font-size="10">${escapeHtml(fmtUsd(hub.reserve))}</text>`;
      });
    } else {
      const pad = 54;
      const logsX = pools.map((p) => Math.log10(Math.max(1000, Number(p.reserveUsd || 0))));
      const logsY = pools.map((p) => Math.log10(Math.max(1000, Number(p.volume24hUsd || 0))));
      const minX = Math.min(...logsX);
      const maxX = Math.max(...logsX, minX + 1);
      const minY = Math.min(...logsY);
      const maxY = Math.max(...logsY, minY + 1);

      svgBody += `
        <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--border-strong)" />
        <line x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}" stroke="var(--border-strong)" />
        <text x="${W / 2}" y="${H - 16}" text-anchor="middle" fill="var(--muted)" font-size="11">Reserve Depth (log USD)</text>
        <text x="16" y="${H / 2}" transform="rotate(-90 16 ${H / 2})" text-anchor="middle" fill="var(--muted)" font-size="11">24h Volume (log USD)</text>`;

      pools.forEach((p, idx) => {
        const x = pad + ((logsX[idx] - minX) / (maxX - minX)) * (W - pad * 2);
        const y = H - pad - ((logsY[idx] - minY) / (maxY - minY)) * (H - pad * 2);
        const resUsd = Number(p.reserveUsd || 0);
        const volUsd = Number(p.volume24hUsd || 0);
        const turnover = resUsd > 0 ? volUsd / resUsd : 0;
        const r = Math.max(7, Math.min(22, 7 + turnover * 8));
        const isSel = selectedPool?.poolAddress === p.poolAddress;
        const safeAddr = escapeHtml(p.poolAddress || "");
        const safeLabel = escapeHtml(`${p.baseSymbol || ""}/${p.quoteSymbol || ""}`);
        svgBody += `
          <g class="sq-spoke" data-pool="${safeAddr}" style="cursor:pointer">
            <circle cx="${x}" cy="${y}" r="${r}" fill="rgba(56,189,248,0.22)" stroke="${isSel ? "var(--accent)" : "#38bdf8"}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <text x="${x}" y="${y - r - 4}" text-anchor="middle" fill="var(--text)" font-size="10">${safeLabel}</text>
          </g>`;
      });
    }

    const selRes = Number(selectedPool?.reserveUsd || 0);
    const selVol = Number(selectedPool?.volume24hUsd || 0);
    const turnover = selRes > 0 ? (selVol / selRes).toFixed(2) : "0.00";

    container.innerHTML = `
      <div class="sq-header">
        <div>
          <h3 class="section-title" style="margin:0;font-size:1rem;">Stock-Quoted DeFi Graph (Solana)</h3>
          <p class="section-desc" style="margin:2px 0 0;">Pools quoted directly in tokenized equities · Click any spoke or bubble to inspect · Data by CoinGecko API</p>
        </div>
        <div class="sq-toggle" role="tablist" aria-label="Stock-quoted graph view mode">
          <button type="button" role="tab" aria-selected="${mode === "hub" ? "true" : "false"}" data-sq-mode="hub" class="pill-btn ${mode === "hub" ? "active" : ""}">Hub &amp; Spoke</button>
          <button type="button" role="tab" aria-selected="${mode === "scatter" ? "true" : "false"}" data-sq-mode="scatter" class="pill-btn ${mode === "scatter" ? "active" : ""}">Liquidity vs Volume</button>
        </div>
      </div>
      <div class="sq-stage">
        <svg viewBox="0 0 ${W} ${H}" class="sq-svg" role="img" aria-label="Stock-quoted Solana DeFi liquidity graph">${svgBody}</svg>
        ${
          selectedPool
            ? `<aside class="sq-inspector">
                <div class="sq-insp-title">${escapeHtml(selectedPool.name || `${selectedPool.baseSymbol}/${selectedPool.quoteSymbol}`)}</div>
                <span class="kpi-chip chip-amber" style="align-self:flex-start;">${escapeHtml(selectedPool.dexId || "solana")}</span>
                <div class="sq-row"><span>Reserve Depth</span><strong>${escapeHtml(fmtUsd(selRes))}</strong></div>
                <div class="sq-row"><span>24h Volume</span><strong>${escapeHtml(fmtUsd(selVol))}</strong></div>
                <div class="sq-row"><span>24h Turnover</span><strong>${escapeHtml(turnover)}x</strong></div>
                <div class="sq-foot">Data by CoinGecko API</div>
              </aside>`
            : ""
        }
      </div>`;

    container.querySelectorAll("[data-sq-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.getAttribute("data-sq-mode") || "hub";
        draw();
      });
    });
    container.querySelectorAll("[data-pool]").forEach((el) => {
      el.addEventListener("click", () => {
        const addr = el.getAttribute("data-pool");
        selectedPool = pools.find((p) => p.poolAddress === addr) ?? selectedPool;
        draw();
      });
    });
  }

  draw();
}
