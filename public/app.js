const canvas = document.getElementById("graph-canvas");
const ctx = canvas.getContext("2d");
const tooltipEl = document.getElementById("hover-tooltip");
const loadingOverlay = document.getElementById("loading-overlay");
const loadingText = document.getElementById("loading-text");

const state = {
  graph: null,
  lens: "ghost", // "ghost" | "wash" | "lp"
  nodes: [],
  edges: [],
  nodeById: new Map(),
  selectedNodeId: null,
  selectedClusterId: null,
  selectedBucketIdx: null,
  hoveredNodeId: null,
  physicsRunning: true,
  camera: { x: 0, y: 0, zoom: 1 },
  dragNode: null,
  panning: false,
  panStart: { x: 0, y: 0 },
  pulsePhase: 0,
};

function fmtUsd(n) {
  if (!Number.isFinite(n)) return "$0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

function fmtPct(n) {
  return `${Number(n || 0).toFixed(2)}%`;
}

function setLoading(show, msg = "Loading graph...") {
  loadingText.textContent = msg;
  loadingOverlay.classList.toggle("hidden", !show);
}

function computeNodeRadius(node) {
  if (node.nodeType === "ghost") {
    const scaled = Math.sqrt(Math.max(1, node.realizedPnlUsd)) * 0.045;
    return Math.max(10, Math.min(34, scaled + 8));
  }
  if (node.nodeType === "wash_actor") {
    const scaled = Math.sqrt(Math.max(1, node.anomalousTxCount)) * 3.2;
    return Math.max(10, Math.min(30, scaled + 7));
  }
  const bySupply = Math.sqrt(Math.max(0.05, node.supplyPct)) * 7.5;
  const byPnl = Math.sqrt(Math.max(0, node.realizedPnlUsd)) * 0.03;
  return Math.max(10, Math.min(38, Math.max(bySupply, byPnl) + 7));
}

function initLayout(graph) {
  const rect = canvas.getBoundingClientRect();
  const cx = rect.width / 2 || 450;
  const cy = rect.height / 2 || 280;

  state.camera = { x: cx, y: cy, zoom: 1 };
  state.selectedNodeId = null;
  state.selectedClusterId = null;
  state.selectedBucketIdx = null;

  const nodes = graph.nodes.map((n, idx) => {
    const angle = (idx / Math.max(1, graph.nodes.length)) * Math.PI * 2;
    const ring = n.clusterId ? 110 : 190 + (idx % 3) * 35;
    return {
      ...n,
      r: computeNodeRadius(n),
      x: Math.cos(angle) * ring + (Math.random() - 0.5) * 30,
      y: Math.sin(angle) * ring + (Math.random() - 0.5) * 30,
      vx: 0,
      vy: 0,
    };
  });

  state.nodes = nodes;
  state.nodeById = new Map(nodes.map((n) => [n.id, n]));
  state.edges = graph.edges
    .map((e) => ({
      ...e,
      src: state.nodeById.get(e.source),
      tgt: state.nodeById.get(e.target),
    }))
    .filter((e) => e.src && e.tgt);

  // Pre-warm physics 90 ticks so initial frame opens settled
  for (let i = 0; i < 90; i++) stepPhysics();
}

function stepPhysics() {
  const nodes = state.nodes;
  const edges = state.edges;
  const n = nodes.length;
  if (n === 0) return;

  // Center gravity
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    if (a === state.dragNode) continue;
    a.vx += -a.x * 0.0022;
    a.vy += -a.y * 0.0022;
  }

  // Pairwise repulsion & collision
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let distSq = dx * dx + dy * dy;
      if (distSq < 1) {
        dx = (Math.random() - 0.5) * 2;
        dy = (Math.random() - 0.5) * 2;
        distSq = dx * dx + dy * dy;
      }
      const dist = Math.sqrt(distSq);
      const repulse = 1400 / distSq;
      const fx = (dx / dist) * repulse;
      const fy = (dy / dist) * repulse;
      if (a !== state.dragNode) {
        a.vx -= fx;
        a.vy -= fy;
      }
      if (b !== state.dragNode) {
        b.vx += fx;
        b.vy += fy;
      }

      const minDist = a.r + b.r + 12;
      if (dist < minDist) {
        const push = (minDist - dist) * 0.35;
        const px = (dx / dist) * push;
        const py = (dy / dist) * push;
        if (a !== state.dragNode) {
          a.x -= px;
          a.y -= py;
        }
        if (b !== state.dragNode) {
          b.x += px;
          b.y += py;
        }
      }
    }
  }

  // Link spring attraction
  for (const e of edges) {
    const dx = e.tgt.x - e.src.x;
    const dy = e.tgt.y - e.src.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const targetLen = e.edgeType === "transfer" ? 82 : 108;
    const strength = e.edgeType === "transfer" ? 0.028 : 0.016;
    const force = (dist - targetLen) * strength;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;
    if (e.src !== state.dragNode) {
      e.src.vx += fx;
      e.src.vy += fy;
    }
    if (e.tgt !== state.dragNode) {
      e.tgt.vx -= fx;
      e.tgt.vy -= fy;
    }
  }

  // Integrate with damping
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    if (a === state.dragNode) {
      a.vx = 0;
      a.vy = 0;
      continue;
    }
    a.vx *= 0.84;
    a.vy *= 0.84;
    a.x += a.vx;
    a.y += a.vy;
  }
}

function getActiveBucketWallets() {
  if (state.selectedBucketIdx === null || !state.graph) return null;
  const bucket = state.graph.timeline[state.selectedBucketIdx];
  return bucket ? new Set(bucket.activeWallets) : null;
}

function renderGraph() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, rect.width, rect.height);

  ctx.translate(state.camera.x, state.camera.y);
  ctx.scale(state.camera.zoom, state.camera.zoom);

  const activeBucketWallets = getActiveBucketWallets();
  const lens = state.lens;

  // Draw Edges
  for (const e of state.edges) {
    const isRelevantLens =
      (lens === "ghost" && (e.edgeType === "transfer" || e.edgeType === "shadow_cabal")) ||
      (lens === "wash" && e.edgeType === "wash_loop") ||
      lens === "lp";

    let alpha = isRelevantLens ? 0.72 : 0.12;
    if (state.selectedClusterId) {
      const inCluster =
        e.src.clusterId === state.selectedClusterId && e.tgt.clusterId === state.selectedClusterId;
      alpha = inCluster ? 0.92 : 0.08;
    }
    if (state.selectedNodeId) {
      const touches = e.src.id === state.selectedNodeId || e.tgt.id === state.selectedNodeId;
      alpha = touches ? 0.95 : 0.08;
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    if (e.edgeType === "transfer") {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = Math.min(4, 1.3 + Math.log2(e.weight + 1) * 0.7);
      ctx.setLineDash([]);
    } else if (e.edgeType === "shadow_cabal") {
      ctx.strokeStyle = "#a78bfa";
      ctx.lineWidth = Math.min(3.5, 1.2 + Math.log2(e.weight + 1) * 0.5);
      ctx.setLineDash([4, 5]);
    } else {
      ctx.strokeStyle = "#fb7185";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 4]);
    }
    ctx.moveTo(e.src.x, e.src.y);
    ctx.lineTo(e.tgt.x, e.tgt.y);
    ctx.stroke();
    ctx.restore();
  }

  // Draw Nodes
  for (const node of state.nodes) {
    const isSelected = node.id === state.selectedNodeId;
    const isHovered = node.id === state.hoveredNodeId;
    const inSelectedCluster =
      !state.selectedClusterId || node.clusterId === state.selectedClusterId;
    const inBucket = !activeBucketWallets || activeBucketWallets.has(node.id);

    let alpha = 1;
    if (!inSelectedCluster) alpha = 0.16;
    if (activeBucketWallets && !inBucket) alpha = 0.18;
    if (lens === "wash" && node.anomalousTxCount === 0 && !isSelected) {
      alpha = Math.min(alpha, 0.22);
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    // Pulsing aura for anomalous actors in Wash lens or active bucket wallets in LP lens
    const shouldPulse =
      (lens === "wash" && node.anomalousTxCount >= 5) ||
      (activeBucketWallets && inBucket);
    if (shouldPulse) {
      const pulse = 1 + Math.sin(state.pulsePhase) * 0.14;
      ctx.beginPath();
      ctx.arc(node.x, node.y, (node.r + 6) * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = lens === "wash" ? "rgba(251, 113, 133, 0.55)" : "rgba(45, 212, 191, 0.65)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Core bubble shape
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);

    if (node.nodeType === "ghost") {
      ctx.fillStyle = "rgba(245, 158, 11, 0.14)";
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = isSelected || isHovered ? 3 : 2;
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (node.nodeType === "wash_actor" || (lens === "wash" && node.anomalousTxCount >= 5)) {
      ctx.fillStyle = "rgba(251, 113, 133, 0.85)";
      ctx.fill();
      ctx.strokeStyle = isSelected || isHovered ? "#ffffff" : "#fda4af";
      ctx.lineWidth = isSelected || isHovered ? 2.5 : 1.4;
      ctx.stroke();
    } else if (node.nodeType === "both") {
      ctx.fillStyle = "rgba(45, 212, 191, 0.85)";
      ctx.fill();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = isSelected || isHovered ? 3 : 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(56, 189, 248, 0.82)";
      ctx.fill();
      ctx.strokeStyle = isSelected || isHovered ? "#ffffff" : "#7dd3fc";
      ctx.lineWidth = isSelected || isHovered ? 2.5 : 1.2;
      ctx.stroke();
    }

    // Node inner label for large or selected bubbles
    if (node.r >= 17 || isSelected || isHovered) {
      ctx.fillStyle = node.nodeType === "ghost" ? "#fde68a" : "#07131e";
      ctx.font = "600 10px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tag =
        node.clusterId ||
        (node.nodeType === "ghost"
          ? fmtUsd(node.realizedPnlUsd)
          : node.supplyPct > 0
            ? `${node.supplyPct.toFixed(1)}%`
            : node.shortAddress.slice(0, 4));
      ctx.fillText(tag, node.x, node.y);
    }

    ctx.restore();
  }

  ctx.restore();
}

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: (sx - state.camera.x) / state.camera.zoom,
    y: (sy - state.camera.y) / state.camera.zoom,
  };
}

function hitTestNode(wx, wy) {
  for (let i = state.nodes.length - 1; i >= 0; i--) {
    const n = state.nodes[i];
    const dx = wx - n.x;
    const dy = wy - n.y;
    if (dx * dx + dy * dy <= (n.r + 3) * (n.r + 3)) return n;
  }
  return null;
}

function updateMetricsAndPanels() {
  const g = state.graph;
  if (!g) return;

  document.getElementById("stat-token").textContent = `${g.token.symbol} (${g.token.dexId})`;
  document.getElementById("stat-ghosts").textContent = String(g.metrics.ghostCount);
  document.getElementById("stat-edges").textContent =
    `${g.metrics.shadowCabalEdgeCount} / ${g.metrics.transferEdgeCount}`;
  document.getElementById("stat-anom").textContent =
    `${fmtPct(g.metrics.anomalousVolumePct)} (${fmtUsd(g.metrics.anomalousVolumeUsd)})`;
  document.getElementById("stat-lp").textContent = String(g.metrics.lpEventCount);
  document.getElementById("stat-overhang").textContent =
    g.overhang && g.overhang.dumpToDepthRatio ? `${g.overhang.dumpToDepthRatio}x` : "N/A";
  document.getElementById("mode-readout").textContent =
    g.mode === "snapshot" ? "Snapshot Replay" : "Live Proxy";

  // Warnings
  const warnBox = document.getElementById("warnings-box");
  if (g.warnings && g.warnings.length > 0) {
    warnBox.textContent = g.warnings.join(" · ");
    warnBox.classList.remove("hidden");
  } else {
    warnBox.classList.add("hidden");
  }

  // Volume Split Panel (shown in Wash lens or whenever anomalous > 0)
  const splitPanel = document.getElementById("volume-split-panel");
  const showSplit = state.lens === "wash" || g.metrics.anomalousVolumePct > 0;
  splitPanel.classList.toggle("hidden", !showSplit);
  const anomPct = Math.min(100, Math.max(0, g.metrics.anomalousVolumePct));
  document.getElementById("split-organic-bar").style.width = `${(100 - anomPct).toFixed(2)}%`;
  document.getElementById("split-anomalous-bar").style.width = `${anomPct.toFixed(2)}%`;
  document.getElementById("split-nums").textContent =
    `Organic ${fmtUsd(g.metrics.organicVolumeUsd)} vs. Anomalous ${fmtUsd(g.metrics.anomalousVolumeUsd)} (${fmtPct(anomPct)})`;

  // Overhang section
  const overhangEl = document.getElementById("overhang-content");
  if (g.overhang) {
    overhangEl.innerHTML = `
      <div class="kv-grid">
        <div class="kv-box">
          <span class="kv-label">Dump-to-Depth Ratio</span>
          <span class="kv-val accent-gold">${g.overhang.dumpToDepthRatio ?? "N/A"}x</span>
        </div>
        <div class="kv-box">
          <span class="kv-label">CEX -2% Depth</span>
          <span class="kv-val">${fmtUsd(g.overhang.totalCostToMoveDownUsd)}</span>
        </div>
        <div class="kv-box">
          <span class="kv-label">Top Cluster / Holders</span>
          <span class="kv-val">${fmtUsd(g.overhang.topClusterUsd)}</span>
        </div>
        <div class="kv-box">
          <span class="kv-label">Anomalous CEX Tickers</span>
          <span class="kv-val accent-crimson">${g.overhang.anomalousTickerCount} / ${g.overhang.tickerCount}</span>
        </div>
      </div>
    `;
  } else {
    overhangEl.innerHTML = `<p class="muted">No CoinGecko CEX ticker depth found for this mint (DEX-only token).</p>`;
  }

  // Clusters list
  const clusterEl = document.getElementById("cluster-list");
  if (g.clusters.length === 0) {
    clusterEl.innerHTML = `<p class="muted">No multi-wallet transfer or shadow-cabal clusters detected.</p>`;
  } else {
    clusterEl.innerHTML = g.clusters
      .map((c) => {
        const types = [
          c.hasTransferEdges ? "SPL Transfer" : null,
          c.hasShadowEdges ? "Shadow Cabal" : null,
        ]
          .filter(Boolean)
          .join(" + ");
        const active = state.selectedClusterId === c.clusterId ? "active" : "";
        return `
          <button type="button" class="cluster-card ${active}" data-cluster="${c.clusterId}">
            <div class="cluster-top">
              <span>Cluster ${c.clusterId} (${c.memberCount} wallets)</span>
              <span class="accent-gold">${fmtUsd(c.totalRealizedPnlUsd)} PnL</span>
            </div>
            <div class="cluster-meta">
              ${types} · Holding ${fmtUsd(c.totalHoldingUsd)} (${fmtPct(c.totalSupplyPct)})
            </div>
          </button>
        `;
      })
      .join("");

    clusterEl.querySelectorAll(".cluster-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = btn.getAttribute("data-cluster");
        state.selectedClusterId = state.selectedClusterId === cid ? null : cid;
        updateMetricsAndPanels();
      });
    });
  }

  renderTimeline();
  renderWalletInspector();
}

function renderTimeline() {
  const g = state.graph;
  const container = document.getElementById("timeline-bars");
  const readout = document.getElementById("bucket-readout");
  const clearBtn = document.getElementById("btn-clear-bucket");

  if (!g || g.timeline.length === 0) {
    container.innerHTML = `<p class="muted">No timeline buckets available for this token.</p>`;
    readout.textContent = "No events";
    clearBtn.classList.add("hidden");
    return;
  }

  const maxAdd = Math.max(1, ...g.timeline.map((b) => b.lpAddUsd));
  const maxRem = Math.max(1, ...g.timeline.map((b) => b.lpRemoveUsd));
  const maxAnom = Math.max(1, ...g.timeline.map((b) => b.anomalousVolumeUsd));

  container.innerHTML = g.timeline
    .map((b, idx) => {
      const addH = b.lpAddUsd > 0 ? Math.max(10, Math.round((b.lpAddUsd / maxAdd) * 95)) : 0;
      const remH = b.lpRemoveUsd > 0 ? Math.max(10, Math.round((b.lpRemoveUsd / maxRem) * 95)) : 0;
      const anomH =
        addH === 0 && b.anomalousVolumeUsd > 0
          ? Math.max(10, Math.round((b.anomalousVolumeUsd / maxAnom) * 85))
          : 0;
      const selected = state.selectedBucketIdx === idx ? "selected" : "";
      const label = `${b.bucketStartIso.slice(5, 16).replace("T", " ")} UTC | Add ${fmtUsd(b.lpAddUsd)} | Remove ${fmtUsd(b.lpRemoveUsd)} | Swaps ${b.tradeCount}`;
      return `
        <button type="button" class="t-bar ${selected}" data-idx="${idx}" title="${label}">
          <div class="t-bar-top">
            ${addH > 0 ? `<div class="t-fill-add" style="height:${addH}%"></div>` : anomH > 0 ? `<div class="t-fill-anom" style="height:${anomH}%"></div>` : ""}
          </div>
          <div class="t-bar-bottom">
            ${remH > 0 ? `<div class="t-fill-rem" style="height:${remH}%"></div>` : ""}
          </div>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll(".t-bar").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.getAttribute("data-idx"));
      state.selectedBucketIdx = state.selectedBucketIdx === idx ? null : idx;
      renderTimeline();
    });
  });

  if (state.selectedBucketIdx !== null && g.timeline[state.selectedBucketIdx]) {
    const b = g.timeline[state.selectedBucketIdx];
    readout.textContent = `${b.bucketStartIso.slice(5, 16).replace("T", " ")} UTC · LP +${fmtUsd(b.lpAddUsd)} / -${fmtUsd(b.lpRemoveUsd)} · ${b.activeWallets.length} active nodes`;
    clearBtn.classList.remove("hidden");
  } else {
    readout.textContent = `${g.timeline.length} hourly buckets · LP +${fmtUsd(g.metrics.totalLpAddUsd)} / -${fmtUsd(g.metrics.totalLpRemoveUsd)}`;
    clearBtn.classList.add("hidden");
  }
}

function renderWalletInspector() {
  const el = document.getElementById("wallet-detail");
  if (!state.selectedNodeId || !state.nodeById.has(state.selectedNodeId)) {
    el.innerHTML = `<p class="muted">Click any bubble on the graph to inspect realized PnL, average buy price, anomalous trades, and shadow-cabal overlap.</p>`;
    return;
  }

  const n = state.nodeById.get(state.selectedNodeId);
  const connected = state.edges.filter((e) => e.source === n.id || e.target === n.id);
  const sharedTokens = new Set();
  for (const e of connected) {
    if (e.edgeType === "shadow_cabal" && Array.isArray(e.metadata?.sharedTokens)) {
      for (const s of e.metadata.sharedTokens) sharedTokens.add(s);
    }
  }

  el.innerHTML = `
    <div class="wallet-head">
      <a class="wallet-addr" href="${n.solscanUrl}" target="_blank" rel="noopener noreferrer">
        ${n.label ? `${n.label} (${n.shortAddress})` : n.shortAddress}
      </a>
      <span class="type-pill">${n.nodeType.replace("_", " ")}</span>
    </div>
    <div class="kv-grid">
      <div class="kv-box">
        <span class="kv-label">Realized PnL</span>
        <span class="kv-val accent-gold">${fmtUsd(n.realizedPnlUsd)}</span>
      </div>
      <div class="kv-box">
        <span class="kv-label">Current Holding</span>
        <span class="kv-val">${fmtUsd(n.holdingUsd)} (${fmtPct(n.supplyPct)})</span>
      </div>
      <div class="kv-box">
        <span class="kv-label">Avg Buy Price</span>
        <span class="kv-val">${n.avgBuyPriceUsd ? `$${n.avgBuyPriceUsd.toFixed(6)}` : "N/A"}</span>
      </div>
      <div class="kv-box">
        <span class="kv-label">Anomalous Ratio</span>
        <span class="kv-val accent-crimson">${fmtPct(n.anomalyRatio * 100)} (${n.anomalousTxCount} txs)</span>
      </div>
    </div>
    ${
      sharedTokens.size > 0
        ? `<div>
            <span class="kv-label">Co-held long-tail tokens (Shadow Cabal):</span>
            <div class="token-list">
              ${Array.from(sharedTokens)
                .slice(0, 16)
                .map((sym) => `<span class="token-item">${sym}</span>`)
                .join("")}
            </div>
          </div>`
        : ""
    }
  `;
}

async function loadSpecimen(slug) {
  setLoading(true, `Loading ${slug}...`);
  try {
    const res = await fetch(`/api/graph/specimen/${encodeURIComponent(slug)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.graph = data;

    // Auto-select the best lens for each specimen
    if (slug === "specimen-a-ghost-cabal") setLens("ghost");
    else if (slug === "specimen-b-wash-ring") setLens("wash");
    else if (slug === "specimen-c-lp-choreography") setLens("lp");

    initLayout(data);
    updateMetricsAndPanels();

    document.querySelectorAll(".specimen-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-slug") === slug);
    });
  } catch (err) {
    alert(`Failed to load specimen: ${err.message}`);
  } finally {
    setLoading(false);
  }
}

async function loadLiveMint(mint) {
  setLoading(true, `Scanning Solana mint ${mint.slice(0, 8)}... via CoinGecko API`);
  try {
    const res = await fetch(`/api/graph/live/${encodeURIComponent(mint)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.graph = data;
    initLayout(data);
    updateMetricsAndPanels();
    document.querySelectorAll(".specimen-btn").forEach((btn) => btn.classList.remove("active"));
  } catch (err) {
    alert(`Live scan error: ${err.message}`);
  } finally {
    setLoading(false);
  }
}

function setLens(lens) {
  state.lens = lens;
  document.querySelectorAll(".lens-tab").forEach((tab) => {
    const active = tab.getAttribute("data-lens") === lens;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });
  if (state.graph) updateMetricsAndPanels();
}

// Pointer Interactions
canvas.addEventListener("pointerdown", (ev) => {
  const world = screenToWorld(ev.clientX, ev.clientY);
  const hit = hitTestNode(world.x, world.y);
  if (hit) {
    state.dragNode = hit;
    state.selectedNodeId = hit.id;
    renderWalletInspector();
  } else {
    state.panning = true;
    state.panStart = { x: ev.clientX - state.camera.x, y: ev.clientY - state.camera.y };
  }
});

window.addEventListener("pointermove", (ev) => {
  if (state.dragNode) {
    const world = screenToWorld(ev.clientX, ev.clientY);
    state.dragNode.x = world.x;
    state.dragNode.y = world.y;
    return;
  }
  if (state.panning) {
    state.camera.x = ev.clientX - state.panStart.x;
    state.camera.y = ev.clientY - state.panStart.y;
    return;
  }

  const rect = canvas.getBoundingClientRect();
  if (
    ev.clientX < rect.left ||
    ev.clientX > rect.right ||
    ev.clientY < rect.top ||
    ev.clientY > rect.bottom
  ) {
    tooltipEl.classList.add("hidden");
    state.hoveredNodeId = null;
    return;
  }

  const world = screenToWorld(ev.clientX, ev.clientY);
  const hit = hitTestNode(world.x, world.y);
  state.hoveredNodeId = hit ? hit.id : null;

  if (hit) {
    tooltipEl.innerHTML = `
      <strong>${hit.label || hit.shortAddress}</strong> (${hit.nodeType.replace("_", " ")})<br/>
      Holding: ${fmtUsd(hit.holdingUsd)} (${fmtPct(hit.supplyPct)})<br/>
      Realized PnL: ${fmtUsd(hit.realizedPnlUsd)}<br/>
      Anomalous Txs: ${hit.anomalousTxCount} (${fmtPct(hit.anomalyRatio * 100)})
    `;
    tooltipEl.style.left = `${Math.min(rect.width - 250, ev.clientX - rect.left + 14)}px`;
    tooltipEl.style.top = `${Math.max(10, ev.clientY - rect.top - 10)}px`;
    tooltipEl.classList.remove("hidden");
  } else {
    tooltipEl.classList.add("hidden");
  }
});

window.addEventListener("pointerup", () => {
  state.dragNode = null;
  state.panning = false;
});

canvas.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY < 0 ? 1.1 : 0.91;
    state.camera.zoom = Math.max(0.35, Math.min(3.5, state.camera.zoom * factor));
  },
  { passive: false }
);

// UI Controls
document.querySelectorAll(".specimen-btn").forEach((btn) => {
  btn.addEventListener("click", () => loadSpecimen(btn.getAttribute("data-slug")));
});

document.querySelectorAll(".lens-tab").forEach((tab) => {
  tab.addEventListener("click", () => setLens(tab.getAttribute("data-lens")));
});

document.getElementById("mint-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const val = document.getElementById("mint-input").value.trim();
  if (val) loadLiveMint(val);
});

document.getElementById("btn-reset-view").addEventListener("click", () => {
  const rect = canvas.getBoundingClientRect();
  state.camera = { x: rect.width / 2, y: rect.height / 2, zoom: 1 };
  state.selectedNodeId = null;
  state.selectedClusterId = null;
  renderWalletInspector();
});

document.getElementById("btn-toggle-physics").addEventListener("click", (ev) => {
  state.physicsRunning = !state.physicsRunning;
  ev.target.textContent = state.physicsRunning ? "Pause Physics" : "Resume Physics";
});

document.getElementById("btn-clear-bucket").addEventListener("click", () => {
  state.selectedBucketIdx = null;
  renderTimeline();
});

// Animation Loop
function animate() {
  state.pulsePhase += 0.06;
  if (state.physicsRunning) stepPhysics();
  renderGraph();
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
loadSpecimen("specimen-a-ghost-cabal");
