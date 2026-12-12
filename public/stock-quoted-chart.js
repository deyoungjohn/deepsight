import { escapeHtml } from "./liquid-glass.js";

function decodeEntities(raw) {
  return String(raw ?? "")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

function cleanSymbol(raw, maxLen = 7) {
  const s = decodeEntities(raw || "TOKEN").replace(/\s+/g, "");
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1)}…`;
}

function fmtUsd(n) {
  const v = Number(n || 0);
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${Math.round(v)}`;
}

function fmtLogTick(exp) {
  const v = Math.pow(10, exp);
  if (v >= 1e6) return `$${Math.round(v / 1e6)}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3)}K`;
  return `$${Math.round(v)}`;
}

const QUOTE_PALETTE = ["#38bdf8", "#f59233", "#22c55e", "#a78bfa", "#f472b6", "#eab308"];

/**
 * Two-mode zero-dependency SVG chart for GET /api/stocks/rwa-quoted-pools:
 * - "hub": Isolated 2x2 Quadrant Hub & Spoke (zero cross-hub collisions, clean circle-fitted labels)
 * - "scatter": Filtered Top-18 Log-Scale Liquidity vs. Volume scatter with gridlines, axis ticks,
 *   quote-equity color coding, and bounding-box collision-free labels.
 */
export function renderStockQuotedGraph(container, pools) {
  if (!container) return;
  if (!Array.isArray(pools) || pools.length === 0) {
    container.innerHTML = `<div class="muted" style="font-size:0.86rem;padding:12px 4px;">No active stock-quoted Solana pools returned.</div>`;
    return;
  }

  let mode = "hub";
  let selectedPool = pools[0];

  function draw() {
    const hubsMap = new Map();
    for (const p of pools) {
      const key = decodeEntities(p.quoteSymbol || "RWA");
      const prev = hubsMap.get(key) ?? { symbol: key, reserve: 0, volume: 0, pools: [] };
      prev.reserve += Number(p.reserveUsd || 0);
      prev.volume += Number(p.volume24hUsd || 0);
      prev.pools.push(p);
      hubsMap.set(key, prev);
    }
    const hubs = [...hubsMap.values()]
      .toSorted((a, b) => b.reserve - a.reserve)
      .slice(0, 4);

    const quoteColorMap = new Map();
    hubs.forEach((h, idx) => {
      quoteColorMap.set(h.symbol, QUOTE_PALETTE[idx % QUOTE_PALETTE.length]);
    });

    const W = 880;
    const H = 520;
    let svgBody = "";

    if (mode === "hub") {
      // Dedicated 2x2 quadrants so hubs and spokes never collide across clusters
      const quadW = 418;
      const quadH = 242;
      const quadCoords = [
        { x: 14, y: 12 },
        { x: 448, y: 12 },
        { x: 14, y: 266 },
        { x: 448, y: 266 },
      ];

      hubs.forEach((hub, hi) => {
        const q = quadCoords[hi] || quadCoords[0];
        const hx = q.x + quadW / 2;
        const hy = q.y + quadH / 2 + 10;
        const hubR = 36;
        const hubColor = quoteColorMap.get(hub.symbol) || "#38bdf8";

        // Quadrant container frame
        svgBody += `
          <rect x="${q.x}" y="${q.y}" width="${quadW}" height="${quadH}" rx="12"
            fill="rgba(255,255,255,0.015)" stroke="var(--border)" stroke-width="1" />
          <text x="${q.x + 14}" y="${q.y + 20}" fill="var(--muted)" font-size="11" font-weight="600">
            ${escapeHtml(hub.symbol)} Quoted · ${hub.pools.length} pool${hub.pools.length === 1 ? "" : "s"} · ${escapeHtml(fmtUsd(hub.reserve))}
          </text>`;

        // Top 5 highest-liquidity spokes in this quadrant (well-spaced pentagon)
        const spokes = hub.pools
          .toSorted((a, b) => Number(b.reserveUsd || 0) + Number(b.volume24hUsd || 0) - (Number(a.reserveUsd || 0) + Number(a.volume24hUsd || 0)))
          .slice(0, 5);

        spokes.forEach((pool, si) => {
          const angle = (Math.PI * 2 * si) / Math.max(spokes.length, 1) - Math.PI / 2;
          const rxDist = 132;
          const ryDist = 76;
          const sx = hx + Math.cos(angle) * rxDist;
          const sy = hy + Math.sin(angle) * ryDist;
          const isSel = selectedPool?.poolAddress === pool.poolAddress;
          const chg = Number(pool.priceChange24hPct || 0);
          const stroke = isSel ? "var(--accent)" : "var(--border-strong)";
          const width = isSel ? 2.6 : Math.max(1.4, Math.min(4, Math.sqrt(Number(pool.reserveUsd || 0) / 8e4)));
          const dotColor = chg > 0.2 ? "var(--positive)" : chg < -0.2 ? "var(--danger)" : hubColor;
          const safeAddr = escapeHtml(pool.poolAddress || "");
          const safeBase = escapeHtml(cleanSymbol(pool.baseSymbol, 6));
          const fullTitle = escapeHtml(`${decodeEntities(pool.baseSymbol || "TOKEN")}/${hub.symbol} · Res ${fmtUsd(pool.reserveUsd)} · Vol ${fmtUsd(pool.volume24hUsd)}`);

          svgBody += `
            <line x1="${hx}" y1="${hy}" x2="${sx}" y2="${sy}" stroke="${stroke}" stroke-width="${width}"
              stroke-opacity="${isSel ? "1" : "0.7"}" class="sq-edge" data-pool="${safeAddr}" style="cursor:pointer" />
            <g class="sq-spoke" data-pool="${safeAddr}" style="cursor:pointer">
              <title>${fullTitle}</title>
              <rect x="${sx - 34}" y="${sy - 18}" width="68" height="36" rx="10"
                fill="var(--surface-2)" stroke="${isSel ? "var(--accent)" : dotColor}" stroke-width="${isSel ? 2.4 : 1.5}" />
              <text x="${sx}" y="${sy - 2}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="600">${safeBase}</text>
              <text x="${sx}" y="${sy + 11}" text-anchor="middle" fill="${dotColor}" font-size="9.5" font-weight="500">${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</text>
            </g>`;
        });

        svgBody += `
          <circle cx="${hx}" cy="${hy}" r="${hubR + 5}" fill="none" stroke="${hubColor}" stroke-opacity="0.22" stroke-width="2" />
          <circle cx="${hx}" cy="${hy}" r="${hubR}" fill="var(--surface)" stroke="${hubColor}" stroke-width="2.2" />
          <text x="${hx}" y="${hy - 2}" text-anchor="middle" fill="var(--text)" font-size="12.5" font-weight="600">${escapeHtml(cleanSymbol(hub.symbol, 7))}</text>
          <text x="${hx}" y="${hy + 13}" text-anchor="middle" fill="var(--muted)" font-size="10">${escapeHtml(fmtUsd(hub.reserve))}</text>`;
      });
    } else {
      // Filtered Top-18 Liquidity vs. Volume log-scale scatter (eliminates bottom-left dust pileup)
      const ranked = pools
        .filter((p) => Number(p.reserveUsd || 0) >= 2_500 || Number(p.volume24hUsd || 0) >= 5_000)
        .toSorted((a, b) => (Number(b.reserveUsd || 0) + Number(b.volume24hUsd || 0)) - (Number(a.reserveUsd || 0) + Number(a.volume24hUsd || 0)));
      const scatterPools = (ranked.length >= 4 ? ranked : pools).slice(0, 18);
      if (selectedPool && !scatterPools.some((p) => p.poolAddress === selectedPool.poolAddress)) {
        scatterPools.pop();
        scatterPools.unshift(selectedPool);
      }

      const padL = 68;
      const padR = 32;
      const padT = 44;
      const padB = 56;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const logsX = scatterPools.map((p) => Math.log10(Math.max(1_000, Number(p.reserveUsd || 0))));
      const logsY = scatterPools.map((p) => Math.log10(Math.max(1_000, Number(p.volume24hUsd || 0))));
      const minX = Math.floor(Math.min(...logsX));
      const maxX = Math.max(minX + 1, Math.ceil(Math.max(...logsX)));
      const minY = Math.floor(Math.min(...logsY));
      const maxY = Math.max(minY + 1, Math.ceil(Math.max(...logsY)));

      // Crisp log-scale gridlines & ticks
      for (let ex = minX; ex <= maxX; ex += 1) {
        const gx = padL + ((ex - minX) / (maxX - minX)) * plotW;
        svgBody += `
          <line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" stroke="var(--border)" stroke-dasharray="3 4" />
          <text x="${gx}" y="${H - padB + 18}" text-anchor="middle" fill="var(--muted)" font-size="10.5">${fmtLogTick(ex)}</text>`;
      }
      for (let ey = minY; ey <= maxY; ey += 1) {
        const gy = H - padB - ((ey - minY) / (maxY - minY)) * plotH;
        svgBody += `
          <line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="var(--border)" stroke-dasharray="3 4" />
          <text x="${padL - 10}" y="${gy + 4}" text-anchor="end" fill="var(--muted)" font-size="10.5">${fmtLogTick(ey)}</text>`;
      }

      // Axes & axis titles
      svgBody += `
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--border-strong)" stroke-width="1.2" />
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="var(--border-strong)" stroke-width="1.2" />
        <text x="${padL + plotW / 2}" y="${H - 14}" text-anchor="middle" fill="var(--muted)" font-size="11.5" font-weight="600">Reserve Depth (log USD · Top ${scatterPools.length} active pools)</text>
        <text x="18" y="${padT + plotH / 2}" transform="rotate(-90 18 ${padT + plotH / 2})" text-anchor="middle" fill="var(--muted)" font-size="11.5" font-weight="600">24h Volume (log USD)</text>`;

      // Compact quote-equity legend at top
      let legX = padL;
      hubs.forEach((h) => {
        const col = quoteColorMap.get(h.symbol) || "#38bdf8";
        svgBody += `
          <circle cx="${legX + 5}" cy="20" r="4.5" fill="${col}" />
          <text x="${legX + 14}" y="24" fill="var(--muted)" font-size="11" font-weight="600">${escapeHtml(h.symbol)}</text>`;
        legX += 26 + h.symbol.length * 7.2;
      });

      // Compute bubble coordinates
      const plotted = scatterPools.map((p, idx) => {
        const x = padL + ((logsX[idx] - minX) / (maxX - minX)) * plotW;
        const y = H - padB - ((logsY[idx] - minY) / (maxY - minY)) * plotH;
        const resUsd = Number(p.reserveUsd || 0);
        const volUsd = Number(p.volume24hUsd || 0);
        const turnover = resUsd > 0 ? volUsd / resUsd : 0;
        const r = Math.max(8, Math.min(20, 8 + Math.log10(1 + turnover) * 7.5));
        const qSym = decodeEntities(p.quoteSymbol || "RWA");
        const bSym = cleanSymbol(p.baseSymbol, 7);
        const color = quoteColorMap.get(qSym) || "#38bdf8";
        const isSel = selectedPool?.poolAddress === p.poolAddress;
        return { p, x, y, r, color, isSel, label: `${bSym}/${qSym}`, score: resUsd + volUsd };
      });

      // Render bubbles first (unselected underneath, selected on top)
      const orderedBubbles = plotted.toSorted((a, b) => Number(a.isSel) - Number(b.isSel));
      orderedBubbles.forEach((b) => {
        const safeAddr = escapeHtml(b.p.poolAddress || "");
        const titleTxt = escapeHtml(`${decodeEntities(b.p.baseSymbol || "")}/${decodeEntities(b.p.quoteSymbol || "")} · Res ${fmtUsd(b.p.reserveUsd)} · Vol ${fmtUsd(b.p.volume24hUsd)}`);
        svgBody += `
          <g class="sq-spoke" data-pool="${safeAddr}" style="cursor:pointer">
            <title>${titleTxt}</title>
            <circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="${b.color}" fill-opacity="${b.isSel ? "0.34" : "0.18"}"
              stroke="${b.isSel ? "var(--accent)" : b.color}" stroke-width="${b.isSel ? 2.8 : 1.6}" />
          </g>`;
      });

      // Collision-free labels: always prioritize selected bubble, then largest volume+reserve pools
      const labelBoxes = [];
      const overlaps = (box) =>
        labelBoxes.some(
          (o) => !(box.x2 < o.x1 || box.x1 > o.x2 || box.y2 < o.y1 || box.y1 > o.y2)
        );
      const labelPriority = plotted.toSorted((a, b) => {
        if (a.isSel !== b.isSel) return a.isSel ? -1 : 1;
        return b.score - a.score;
      });

      let placedCount = 0;
      for (const b of labelPriority) {
        if (!b.isSel && placedCount >= 9) break;
        const estW = b.label.length * 6.4 + 10;
        const estH = 15;
        const candidates = [
          { lx: b.x, ly: b.y - b.r - 6, anchor: "middle" },
          { lx: b.x, ly: b.y + b.r + 14, anchor: "middle" },
          { lx: b.x + b.r + 6, ly: b.y + 4, anchor: "start" },
          { lx: b.x - b.r - 6, ly: b.y + 4, anchor: "end" },
        ];
        for (const c of candidates) {
          const x1 = c.anchor === "middle" ? c.lx - estW / 2 : c.anchor === "start" ? c.lx : c.lx - estW;
          const x2 = x1 + estW;
          const y1 = c.ly - estH + 2;
          const y2 = c.ly + 2;
          if (x1 < padL - 4 || x2 > W - padR + 4 || y1 < padT - 4 || y2 > H - padB + 4) continue;
          const box = { x1: x1 - 3, x2: x2 + 3, y1: y1 - 2, y2: y2 + 2 };
          if (overlaps(box)) continue;
          labelBoxes.push(box);
          placedCount += 1;
          const safeAddr = escapeHtml(b.p.poolAddress || "");
          svgBody += `
            <text x="${c.lx}" y="${c.ly}" text-anchor="${c.anchor}" fill="${b.isSel ? "var(--accent-text)" : "var(--text)"}"
              font-size="${b.isSel ? "11" : "10"}" font-weight="${b.isSel ? "600" : "500"}"
              class="sq-spoke" data-pool="${safeAddr}" style="cursor:pointer;pointer-events:auto;">${escapeHtml(b.label)}</text>`;
          break;
        }
      }
    }

    const selRes = Number(selectedPool?.reserveUsd || 0);
    const selVol = Number(selectedPool?.volume24hUsd || 0);
    const turnover = selRes > 0 ? (selVol / selRes).toFixed(2) : "0.00";
    const selTitle = decodeEntities(selectedPool?.name || `${selectedPool?.baseSymbol || ""}/${selectedPool?.quoteSymbol || ""}`);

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
                <div class="sq-insp-title">${escapeHtml(selTitle)}</div>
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
