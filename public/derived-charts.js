import { escapeHtml } from "./liquid-glass.js";

function fmtCompactUsd(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

function fmtSignedBps(bps) {
  if (bps === null || bps === undefined || !Number.isFinite(Number(bps))) return "N/A";
  const n = Math.round(Number(bps));
  return `${n > 0 ? "+" : ""}${n} bps`;
}

export function renderExitSlippageCardHtml(tiers, underlyingSymbol) {
  const list = Array.isArray(tiers) ? tiers : [];
  const hasLiquidity = list.some((t) => t.slippageBps !== null && t.poolReserveUsd > 0);
  const firstPool = list.find((t) => t.poolName);

  if (!hasLiquidity) {
    return `
      <div class="di-empty-state">
        No active Solana DEX pool reserves indexed for ${escapeHtml(underlyingSymbol || "this ticker")}. Standardized $50K / $100K / $250K exit impact appears once pool liquidity is live.
      </div>
    `;
  }

  const severityMeta = {
    LOW: { label: "Low", cls: "chip-positive", bar: "var(--positive)" },
    MODERATE: { label: "Moderate", cls: "chip-amber", bar: "var(--accent)" },
    HIGH: { label: "High", cls: "chip-danger", bar: "var(--danger)" },
    SEVERE: { label: "Severe", cls: "chip-danger", bar: "var(--danger)" },
    NO_LIQUIDITY: { label: "No pool", cls: "chip-neutral", bar: "var(--muted)" },
  };

  const rowsHtml = list
    .map((t) => {
      const meta = severityMeta[t.severity] || severityMeta.NO_LIQUIDITY;
      const bps = t.slippageBps;
      const fillPct = bps === null ? 0 : Math.min(100, Math.max(6, Math.round((bps / 500) * 100)));
      const bpsText = bps === null ? "N/A" : `-${bps} bps`;
      return `
        <div class="di-slip-row">
          <div class="di-slip-top">
            <span class="di-slip-size">${escapeHtml(t.label)} sell</span>
            <span class="di-slip-right">
              <span class="di-slip-bps">${escapeHtml(bpsText)}</span>
              <span class="kpi-chip ${meta.cls}">${meta.label}</span>
            </span>
          </div>
          <div class="di-slip-track" aria-hidden="true">
            <div class="di-slip-fill" style="width:${fillPct}%;background:${meta.bar};"></div>
          </div>
        </div>
      `;
    })
    .join("");

  const poolFoot = firstPool
    ? `Deepest pool: ${escapeHtml(firstPool.poolName)} (${escapeHtml(firstPool.poolDexId || "Solana")}) · ${fmtCompactUsd(firstPool.poolReserveUsd)} reserve · x·y=k model`
    : "Constant-product (x·y=k) single-pool sell impact";

  return `
    <div class="di-slip-list">${rowsHtml}</div>
    <p class="di-footnote">${poolFoot}</p>
  `;
}

export function renderBasisHistory30dHtml(basisHistory30d, underlyingSymbol, opts = {}) {
  const sym = escapeHtml(underlyingSymbol || "RWA");
  if (!basisHistory30d || !Array.isArray(basisHistory30d.points) || basisHistory30d.points.length < 2) {
    return `
      <div class="di-empty-state">
        30-day historical basis curve requires live CoinGecko market history for ${sym}.
      </div>
    `;
  }

  const pts = basisHistory30d.points;
  const W = opts && opts.wide ? 900 : 560;
  const H = opts && opts.wide ? 176 : 168;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const drifts = pts.map((p) => Number(p.driftBps || 0));
  const rawMin = Math.min(0, ...drifts);
  const rawMax = Math.max(0, ...drifts);
  const span = Math.max(40, rawMax - rawMin);
  const minY = rawMin - span * 0.12;
  const maxY = rawMax + span * 0.12;

  const xOf = (idx) => padL + (pts.length <= 1 ? 0 : (idx / (pts.length - 1)) * plotW);
  const yOf = (v) => padT + ((maxY - v) / Math.max(1, maxY - minY)) * plotH;
  const zeroY = yOf(0);

  const lineCoords = pts.map((p, idx) => `${xOf(idx).toFixed(1)},${yOf(p.driftBps).toFixed(1)}`).join(" ");
  const areaCoords = [
    `${xOf(0).toFixed(1)},${zeroY.toFixed(1)}`,
    ...pts.map((p, idx) => `${xOf(idx).toFixed(1)},${yOf(p.driftBps).toFixed(1)}`),
    `${xOf(pts.length - 1).toFixed(1)},${zeroY.toFixed(1)}`,
  ].join(" ");

  // Peak point marker
  let peakIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (Math.abs(pts[i].driftBps) > Math.abs(pts[peakIdx].driftBps)) peakIdx = i;
  }
  const peakPt = pts[peakIdx];
  const peakX = xOf(peakIdx);
  const peakY = yOf(peakPt.driftBps);
  const peakColor = peakPt.driftBps >= 0 ? "var(--positive)" : "var(--danger)";

  const firstLabel = escapeHtml(pts[0].dateLabel || "");
  const midLabel = escapeHtml(pts[Math.floor(pts.length / 2)].dateLabel || "");
  const lastLabel = escapeHtml(pts[pts.length - 1].dateLabel || "");

  const topTick = `${Math.round(maxY) > 0 ? "+" : ""}${Math.round(maxY)}`;
  const botTick = `${Math.round(minY) > 0 ? "+" : ""}${Math.round(minY)}`;

  const latestBps = basisHistory30d.latestDriftBps;
  const latestColor =
    latestBps === null ? "var(--muted)" : Math.abs(latestBps) >= 150 ? "var(--danger)" : Math.abs(latestBps) >= 50 ? "var(--accent-text)" : "var(--positive)";

  return `
    <div class="di-basis-stats">
      <div class="di-stat-pill">
        <span class="di-stat-k">Peak</span>
        <strong class="di-stat-v" style="color:${peakColor};">${escapeHtml(fmtSignedBps(basisHistory30d.peakDriftBps))}</strong>
        ${basisHistory30d.peakDriftDate ? `<span class="di-stat-sub">${escapeHtml(basisHistory30d.peakDriftDate)}</span>` : ""}
      </div>
      <div class="di-stat-pill">
        <span class="di-stat-k">Avg Drift</span>
        <strong class="di-stat-v">${Math.round(basisHistory30d.avgAbsDriftBps || 0)} bps</strong>
      </div>
      <div class="di-stat-pill">
        <span class="di-stat-k">Latest</span>
        <strong class="di-stat-v" style="color:${latestColor};">${escapeHtml(fmtSignedBps(latestBps))}</strong>
      </div>
    </div>

    <div class="di-basis-svg-wrap" data-basis-interactive="1" data-vb-w="${W}" data-vb-h="${H}" data-pad-t="${padT}" data-pad-b="${H - padB}" data-points="${escapeHtml(JSON.stringify(pts.map((p, idx) => ({
      x: Number(xOf(idx).toFixed(1)),
      y: Number(yOf(p.driftBps).toFixed(1)),
      d: p.dateLabel || "",
      b: Math.round(Number(p.driftBps || 0)),
      p: Number(p.priceUsd || 0) > 0 ? Number(p.priceUsd).toFixed(2) : "",
    }))))}">
      <svg viewBox="0 0 ${W} ${H}" class="di-basis-svg" role="img" aria-label="30-day historical basis drift chart for ${sym}">
        <defs>
          <linearGradient id="diBasisFill-${sym}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f59233" stop-opacity="0.24" />
            <stop offset="100%" stop-color="#f59233" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 3" />
        <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--muted)" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="4 3" />
        <line x1="${padL}" y1="${(H - padB).toFixed(1)}" x2="${W - padR}" y2="${(H - padB).toFixed(1)}" stroke="var(--border)" stroke-width="1" />

        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" class="di-svg-axis">${escapeHtml(topTick)}</text>
        <text x="${padL - 6}" y="${(zeroY + 4).toFixed(1)}" text-anchor="end" class="di-svg-axis">0</text>
        <text x="${padL - 6}" y="${H - padB + 4}" text-anchor="end" class="di-svg-axis">${escapeHtml(botTick)}</text>

        <polygon points="${areaCoords}" fill="url(#diBasisFill-${sym})" />
        <polyline points="${lineCoords}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />

        <line class="di-basis-crosshair" x1="0" y1="${padT}" x2="0" y2="${(H - padB).toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="3 3" style="display:none;pointer-events:none;" />
        <circle cx="${peakX.toFixed(1)}" cy="${peakY.toFixed(1)}" r="4" fill="${peakColor}" stroke="var(--surface)" stroke-width="1.5">
          <title>Peak drift: ${escapeHtml(fmtSignedBps(peakPt.driftBps))} on ${escapeHtml(peakPt.dateLabel)} ($${Number(peakPt.priceUsd).toFixed(2)})</title>
        </circle>
        <circle class="di-basis-hover-dot" cx="0" cy="0" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2" style="display:none;pointer-events:none;" />

        <text x="${padL}" y="${H - 6}" text-anchor="start" class="di-svg-axis">${firstLabel}</text>
        <text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="di-svg-axis">${midLabel}</text>
        <text x="${W - padR}" y="${H - 6}" text-anchor="end" class="di-svg-axis">${lastLabel}</text>
      </svg>
      <div class="di-basis-tooltip" hidden></div>
    </div>
    <p class="di-footnote">Basis drift in bps vs. rolling prior U.S. RTH close (CoinGecko 30d market chart).</p>
  `;
}

export function renderChainFragmentationHtml(frag, underlyingSymbol) {
  const sym = escapeHtml(underlyingSymbol || "RWA");
  if (!frag || !Array.isArray(frag.buckets) || frag.totalVenueCount === 0) {
    return `
      <div class="di-empty-state">
        Multi-chain venue split populates from CoinGecko global RWA tickers once live markets are indexed for ${sym}.
      </div>
    `;
  }

  const colorMap = {
    solana_dex: "var(--accent)",
    other_dex: "#6366f1",
    cex: "#64748b",
  };

  const segmentsHtml = frag.buckets
    .filter((b) => b.sharePct > 0)
    .map((b) => {
      const col = colorMap[b.id] || "var(--muted)";
      return `<div class="di-frag-seg" style="width:${Math.max(2, b.sharePct)}%;background:${col};" title="${escapeHtml(b.label)}: ${b.sharePct}% (${fmtCompactUsd(b.volume24hUsd)})"></div>`;
    })
    .join("");

  const rowsHtml = frag.buckets
    .map((b) => {
      const col = colorMap[b.id] || "var(--muted)";
      const venuesTxt =
        b.topVenues && b.topVenues.length > 0 ? b.topVenues.map((v) => escapeHtml(v)).join(", ") : "No active venues";
      return `
        <div class="di-frag-row">
          <div class="di-frag-row-head">
            <span class="di-frag-label">
              <span class="di-frag-swatch" style="background:${col};" aria-hidden="true"></span>
              <span>${escapeHtml(b.label)}</span>
              <span class="di-frag-count">(${b.venueCount})</span>
            </span>
            <span class="di-frag-vals">
              <strong>${b.sharePct.toFixed(1)}%</strong>
              <span class="muted">${fmtCompactUsd(b.volume24hUsd)}</span>
            </span>
          </div>
          <div class="di-frag-venues">${venuesTxt}</div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="di-frag-bar" role="img" aria-label="Solana ${frag.solanaSharePct}%, Other Chains DEX ${frag.otherChainsSharePct}%, CEX ${frag.cexSharePct}%">
      ${segmentsHtml}
    </div>
    <div class="di-frag-list">${rowsHtml}</div>
    <p class="di-footnote">${frag.totalVenueCount} global venues · ${fmtCompactUsd(frag.totalVolume24hUsd)} tracked 24h volume</p>
  `;
}

export function renderWrapperTurnoverCellHtml(velocity) {
  if (!velocity) {
    return `<span class="muted">N/A</span>`;
  }
  const ratioTxt =
    velocity.dexTurnoverRatio !== null ? `${velocity.dexTurnoverRatio.toFixed(2)}x` : "—";
  const mcapTxt =
    velocity.mcapVelocityPct !== null ? `${velocity.mcapVelocityPct.toFixed(1)}% mcap` : "";
  const chipCls =
    velocity.regime === "Active arb"
      ? "chip-positive"
      : velocity.regime === "Moderate"
        ? "chip-amber"
        : "chip-neutral";

  return `
    <div class="di-turnover-cell">
      <div class="di-turnover-top">
        <span class="di-turnover-ratio">${escapeHtml(ratioTxt)}</span>
        <span class="kpi-chip ${chipCls}">${escapeHtml(velocity.regime)}</span>
      </div>
      ${mcapTxt ? `<span class="di-turnover-sub">${escapeHtml(mcapTxt)}</span>` : ""}
    </div>
  `;
}

export function renderParity100kExitCellHtml(slippageBps) {
  if (slippageBps === null || slippageBps === undefined || !Number.isFinite(Number(slippageBps))) {
    return `<span class="muted">No pool</span>`;
  }
  const n = Math.round(Number(slippageBps));
  const color = n >= 150 ? "var(--danger)" : n >= 50 ? "var(--accent-text)" : "var(--positive)";
  return `<span style="color:${color};font-weight:600;">-${n} bps</span>`;
}


if (typeof document !== "undefined" && !window.__diBasisTooltipBound) {
  window.__diBasisTooltipBound = true;
  let activeWrap = null;

  const hideTip = (wrap) => {
    if (!wrap) return;
    const tip = wrap.querySelector(".di-basis-tooltip");
    const line = wrap.querySelector(".di-basis-crosshair");
    const dot = wrap.querySelector(".di-basis-hover-dot");
    if (tip) tip.hidden = true;
    if (line) line.style.display = "none";
    if (dot) dot.style.display = "none";
  };

  document.addEventListener("pointermove", (ev) => {
    const wrap = ev.target?.closest?.('[data-basis-interactive="1"]');
    if (!wrap) {
      if (activeWrap) {
        hideTip(activeWrap);
        activeWrap = null;
      }
      return;
    }
    if (activeWrap && activeWrap !== wrap) hideTip(activeWrap);
    activeWrap = wrap;

    const svg = wrap.querySelector(".di-basis-svg");
    const tip = wrap.querySelector(".di-basis-tooltip");
    const line = wrap.querySelector(".di-basis-crosshair");
    const dot = wrap.querySelector(".di-basis-hover-dot");
    if (!svg || !tip) return;

    let pts = wrap.__parsedBasisPoints;
    if (!pts) {
      try {
        pts = JSON.parse(wrap.getAttribute("data-points") || "[]");
      } catch (_) {
        pts = [];
      }
      wrap.__parsedBasisPoints = pts;
    }
    if (!Array.isArray(pts) || pts.length === 0) return;

    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const vbW = Number(wrap.getAttribute("data-vb-w") || 560);
    const vbH = Number(wrap.getAttribute("data-vb-h") || 168);
    const relX = ((ev.clientX - rect.left) / rect.width) * vbW;

    let nearest = pts[0];
    let bestDist = Math.abs(pts[0].x - relX);
    for (let i = 1; i < pts.length; i++) {
      const dist = Math.abs(pts[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = pts[i];
      }
    }

    if (line) {
      line.setAttribute("x1", String(nearest.x));
      line.setAttribute("x2", String(nearest.x));
      line.style.display = "";
    }
    if (dot) {
      dot.setAttribute("cx", String(nearest.x));
      dot.setAttribute("cy", String(nearest.y));
      dot.style.display = "";
    }

    const bpsStr = `${nearest.b > 0 ? "+" : ""}${nearest.b} bps`;
    const color = nearest.b >= 0 ? "var(--positive)" : "var(--danger)";
    tip.innerHTML = `
      <span class="di-tip-date">${escapeHtml(nearest.d)}</span>
      <strong style="color:${color};">${escapeHtml(bpsStr)}</strong>
      ${nearest.p ? `<span class="di-tip-price">$${escapeHtml(nearest.p)}</span>` : ""}
    `;
    tip.hidden = false;

    const wrapRect = wrap.getBoundingClientRect();
    const pxX = (nearest.x / vbW) * rect.width + (rect.left - wrapRect.left);
    const pxY = (nearest.y / vbH) * rect.height + (rect.top - wrapRect.top);
    const tipW = tip.offsetWidth || 120;
    const clampedLeft = Math.max(6, Math.min(wrapRect.width - tipW - 6, pxX - tipW / 2));
    const topPos = Math.max(4, pxY - 36);
    tip.style.left = `${Math.round(clampedLeft)}px`;
    tip.style.top = `${Math.round(topPos)}px`;
  });

  document.addEventListener("pointerleave", () => {
    if (activeWrap) {
      hideTip(activeWrap);
      activeWrap = null;
    }
  });
}
