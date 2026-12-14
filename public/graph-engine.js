import { escapeHtml } from "./liquid-glass.js";

// Theme-aware 60fps HiDPI HTML5 Canvas 3-Lens Force-Directed Graph Engine
// Includes auto-fit camera framing and radius-aware text fitting (zero clipping)

export function fmtUsd(n) {
  if (!Number.isFinite(n)) return "$0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

export function fmtPct(n) {
  return `${Number(n || 0).toFixed(2)}%`;
}

function getPalette() {
  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  return isLight
    ? {
        holderFill: "rgba(2, 132, 199, 0.85)",
        holderStroke: "#0369a1",
        ghostFill: "rgba(239, 138, 44, 0.16)",
        ghostStroke: "#d97706",
        ghostLabel: "#92400e",
        bothFill: "rgba(20, 156, 107, 0.88)",
        washFill: "rgba(220, 59, 66, 0.9)",
        washStroke: "#991b1b",
        transferEdge: "#0284c7",
        shadowEdge: "#7c3aed",
        washEdge: "#dc3b42",
        nodeDarkText: "#ffffff",
        labelBg: "rgba(244, 245, 247, 0.94)",
        labelShadowText: "#5b21b6",
        poolFillAdd: "rgba(20, 156, 107, 0.14)",
        poolFillRem: "rgba(220, 59, 66, 0.14)",
        poolStrokeAdd: "#149c6b",
        poolStrokeRem: "#dc3b42",
        poolTitle: "#171c26",
      }
    : {
        holderFill: "rgba(56, 189, 248, 0.84)",
        holderStroke: "#7dd3fc",
        ghostFill: "rgba(245, 146, 51, 0.16)",
        ghostStroke: "#f59233",
        ghostLabel: "#fde68a",
        bothFill: "rgba(34, 197, 139, 0.86)",
        washFill: "rgba(240, 86, 92, 0.9)",
        washStroke: "#fda4af",
        transferEdge: "#38bdf8",
        shadowEdge: "#c4b5fd",
        washEdge: "#f0565c",
        nodeDarkText: "#0b1117",
        labelBg: "rgba(20, 21, 24, 0.92)",
        labelShadowText: "#ddd6fe",
        poolFillAdd: "rgba(34, 197, 139, 0.16)",
        poolFillRem: "rgba(240, 86, 92, 0.16)",
        poolStrokeAdd: "#22c58b",
        poolStrokeRem: "#f0565c",
        poolTitle: "#f5f6f8",
      };
}

function computeNodeRadius(node) {
  if (String(node.id).startsWith("wrapper:")) {
    const bySupply = Math.sqrt(Math.max(1, node.supplyPct)) * 6.4;
    return Math.max(24, Math.min(38, bySupply + 10));
  }
  if (node.nodeType === "ghost") {
    return Math.max(12, Math.min(34, Math.sqrt(Math.max(1, node.realizedPnlUsd)) * 0.042 + 8));
  }
  if (node.nodeType === "wash_actor" || node.anomalousTxCount >= 5) {
    return Math.max(16, Math.min(34, Math.sqrt(Math.max(1, node.anomalousTxCount)) * 3.2 + 10));
  }
  const bySupply = Math.sqrt(Math.max(0.05, node.supplyPct)) * 7.2;
  const byPnl = Math.sqrt(Math.max(0, node.realizedPnlUsd)) * 0.028;
  return Math.max(11, Math.min(36, Math.max(bySupply, byPnl) + 7));
}

export class GraphCanvasController {
  constructor(canvas, tooltipEl, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.tooltipEl = tooltipEl;
    this.callbacks = callbacks || {};

    this.graph = null;
    this.lens = "ghost";
    this.nodes = [];
    this.edges = [];
    this.nodeById = new Map();
    this.selectedNodeId = null;
    this.selectedClusterId = null;
    this.selectedBucketIdx = null;
    this.hoveredNodeId = null;
    this.physicsRunning = true;
    this.alpha = 1;
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.dragNode = null;
    this.panning = false;
    this.panStart = { x: 0, y: 0 };
    this.pulsePhase = 0;
    this.rafId = null;
    this.disposed = false;

    this.bindEvents();
    this.loop();
  }

  fitToView() {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 680;
    const h = rect.height || 440;
    if (this.nodes.length === 0) {
      this.camera = { x: w / 2, y: h / 2, zoom: 1 };
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const n of this.nodes) {
      const pad = n.r + 18;
      if (n.x - pad < minX) minX = n.x - pad;
      if (n.x + pad > maxX) maxX = n.x + pad;
      if (n.y - pad < minY) minY = n.y - pad;
      if (n.y + pad > maxY) maxY = n.y + pad;
    }
    if (this.lens === "lp" && this.nodes.length > 0) {
      minX = Math.min(minX, -70);
      maxX = Math.max(maxX, 70);
      minY = Math.min(minY, -70);
      maxY = Math.max(maxY, 70);
    }

    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(120, maxY - minY);
    const usableW = Math.max(160, w - 48);
    const usableH = Math.max(160, h - 68);
    const zoom = Math.max(0.45, Math.min(1.15, Math.min(usableW / spanX, usableH / spanY)));

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this.camera = {
      x: w / 2 - cx * zoom,
      y: h / 2 - cy * zoom - 6,
      zoom,
    };
  }

  setGraph(graph, lens = "ghost") {
    this.graph = graph;
    this.lens = lens;
    this.selectedNodeId = null;
    this.selectedClusterId = null;
    this.selectedBucketIdx = null;

    const hubNodes = graph.nodes.filter((n) => String(n.id).startsWith("wrapper:"));
    const outerNodes = graph.nodes.filter((n) => !String(n.id).startsWith("wrapper:"));
    const posMap = new Map();
    hubNodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, hubNodes.length)) * Math.PI * 2 - Math.PI / 2;
      const ring = hubNodes.length === 1 ? 0 : 92;
      posMap.set(n.id, { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring });
    });
    outerNodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, outerNodes.length)) * Math.PI * 2 - Math.PI / 2;
      const ring = 220 + (idx % 2) * 36;
      posMap.set(n.id, { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring });
    });

    this.nodes = graph.nodes.map((n, idx) => {
      const pos = posMap.get(n.id) || {
        x: Math.cos((idx / Math.max(1, graph.nodes.length)) * Math.PI * 2) * 190,
        y: Math.sin((idx / Math.max(1, graph.nodes.length)) * Math.PI * 2) * 190,
      };
      return {
        ...n,
        r: computeNodeRadius(n),
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
      };
    });
    this.nodeById = new Map(this.nodes.map((n) => [n.id, n]));
    this.edges = graph.edges
      .map((e) => ({ ...e, src: this.nodeById.get(e.source), tgt: this.nodeById.get(e.target) }))
      .filter((e) => e.src && e.tgt);

    this.alpha = 1;
    for (let i = 0; i < 140; i++) this.stepPhysics();
    this.alpha = 0.25;
    this.fitToView();
  }

  setLens(lens) {
    this.lens = lens;
    this.alpha = 0.45;
    for (let i = 0; i < 36; i++) this.stepPhysics();
    this.alpha = 0.15;
    this.fitToView();
  }

  resetView() {
    this.selectedNodeId = null;
    this.selectedClusterId = null;
    this.fitToView();
    this.callbacks.onSelectNode?.(null);
  }

  stepPhysics() {
    const nodes = this.nodes;
    const edges = this.edges;
    const n = nodes.length;
    if (n === 0) return;

    const lpMode = this.lens === "lp";
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      if (a === this.dragNode) continue;
      a.vx += -a.x * 0.0024;
      a.vy += -a.y * 0.0024;
      if (lpMode) {
        const dist = Math.sqrt(a.x * a.x + a.y * a.y) || 1;
        const minCore = 94 + a.r;
        if (dist < minCore) {
          const push = (minCore - dist) * 0.25;
          a.x += (a.x / dist) * push;
          a.y += (a.y / dist) * push;
        }
      }
    }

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
        const repulse = 1350 / distSq;
        const fx = (dx / dist) * repulse;
        const fy = (dy / dist) * repulse;
        if (a !== this.dragNode) {
          a.vx -= fx;
          a.vy -= fy;
        }
        if (b !== this.dragNode) {
          b.vx += fx;
          b.vy += fy;
        }
        const minDist = a.r + b.r + 18;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.22;
          const px = (dx / dist) * push;
          const py = (dy / dist) * push;
          if (a !== this.dragNode) {
            a.x -= px;
            a.y -= py;
          }
          if (b !== this.dragNode) {
            b.x += px;
            b.y += py;
          }
        }
      }
    }

    for (const e of edges) {
      const dx = e.tgt.x - e.src.x;
      const dy = e.tgt.y - e.src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = e.src.r + e.tgt.r + (e.edgeType === "transfer" ? 68 : 96);
      const strength = e.edgeType === "transfer" ? 0.016 : 0.011;
      const force = (dist - targetLen) * strength;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (e.src !== this.dragNode) {
        e.src.vx += fx;
        e.src.vy += fy;
      }
      if (e.tgt !== this.dragNode) {
        e.tgt.vx -= fx;
        e.tgt.vy -= fy;
      }
    }

    const stepScale = this.dragNode ? 0.65 : this.alpha;
    const maxSpeed = 6;
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      if (a === this.dragNode) {
        a.vx = 0;
        a.vy = 0;
        continue;
      }
      a.vx *= 0.72;
      a.vy *= 0.72;
      const speed = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
      if (speed > maxSpeed) {
        a.vx = (a.vx / speed) * maxSpeed;
        a.vy = (a.vy / speed) * maxSpeed;
      }
      a.x += a.vx * stepScale;
      a.y += a.vy * stepScale;
    }

    if (!this.dragNode) {
      this.alpha = Math.max(0, this.alpha * 0.965);
    }
  }

  render() {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (
      this.canvas.width !== Math.round(rect.width * dpr) ||
      this.canvas.height !== Math.round(rect.height * dpr)
    ) {
      this.canvas.width = Math.round(rect.width * dpr);
      this.canvas.height = Math.round(rect.height * dpr);
    }

    const pal = getPalette();
    const bucket =
      this.selectedBucketIdx !== null && this.graph
        ? this.graph.timeline[this.selectedBucketIdx]
        : null;
    const activeBucketWallets = bucket ? new Set(bucket.activeWallets) : null;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.translate(this.camera.x, this.camera.y);
    ctx.scale(this.camera.zoom, this.camera.zoom);

    // Cluster hulls in Ghost lens
    if (this.lens === "ghost" && this.graph) {
      for (const c of this.graph.clusters) {
        const members = c.members.map((id) => this.nodeById.get(id)).filter(Boolean);
        if (members.length < 2) continue;
        let cx = 0;
        let cy = 0;
        for (const m of members) {
          cx += m.x;
          cy += m.y;
        }
        cx /= members.length;
        cy /= members.length;
        let maxR = 0;
        for (const m of members) {
          const d = Math.hypot(m.x - cx, m.y - cy) + m.r + 16;
          if (d > maxR) maxR = d;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
        ctx.fillStyle = c.hasShadowEdges ? "rgba(139, 92, 246, 0.08)" : "rgba(56, 189, 248, 0.07)";
        ctx.fill();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = c.hasShadowEdges ? pal.shadowEdge : pal.transferEdge;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Central Pool Core in LP lens
    if (this.lens === "lp" && this.graph && this.nodes.length > 0) {
      if (activeBucketWallets) {
        for (const node of this.nodes) {
          if (!activeBucketWallets.has(node.id)) continue;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(node.x, node.y);
          ctx.strokeStyle = bucket && bucket.lpRemoveUsd > 0 ? pal.poolStrokeRem : pal.poolStrokeAdd;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.restore();
        }
      }

      const pulse = 1 + Math.sin(this.pulsePhase) * 0.04;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = bucket && bucket.lpRemoveUsd > 0 ? pal.poolFillRem : pal.poolFillAdd;
      ctx.fill();
      ctx.strokeStyle = bucket && bucket.lpRemoveUsd > 0 ? pal.poolStrokeRem : pal.poolStrokeAdd;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = pal.poolTitle;
      ctx.font = "700 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${this.graph.token.symbol} POOL`, 0, -14);
      ctx.fillStyle = pal.poolStrokeAdd;
      ctx.font = "600 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(fmtUsd(this.graph.token.reserveUsd), 0, 2);
      if (bucket && (bucket.lpRemoveUsd > 0 || bucket.lpAddUsd > 0)) {
        ctx.fillStyle = bucket.lpRemoveUsd > 0 ? pal.poolStrokeRem : pal.poolStrokeAdd;
        ctx.font = "700 10px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
        ctx.fillText(
          bucket.lpRemoveUsd > 0 ? `-${fmtUsd(bucket.lpRemoveUsd)}` : `+${fmtUsd(bucket.lpAddUsd)}`,
          0,
          18
        );
      }
      ctx.restore();
    }

    // Edges
    for (const e of this.edges) {
      const isPrimaryForLens =
        (this.lens === "ghost" && (e.edgeType === "transfer" || e.edgeType === "shadow_cabal")) ||
        (this.lens === "wash" && e.edgeType === "wash_loop") ||
        (this.lens === "lp" && e.edgeType === "transfer");
      const isWashBaseline =
        this.lens === "wash" && (e.edgeType === "transfer" || e.edgeType === "shadow_cabal");
      if (!isPrimaryForLens && !isWashBaseline) continue;

      let alpha = isWashBaseline ? 0.72 : 0.88;
      if (this.selectedClusterId) {
        alpha =
          e.src.clusterId === this.selectedClusterId && e.tgt.clusterId === this.selectedClusterId
            ? 1
            : 0.08;
      }
      if (this.selectedNodeId) {
        alpha = e.src.id === this.selectedNodeId || e.tgt.id === this.selectedNodeId ? 1 : 0.1;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      if (isWashBaseline) {
        // Green solid lines in Lens 2 signify healthy organic liquidity flow (no wash anomaly)
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2.0;
      } else if (e.edgeType === "transfer") {
        ctx.strokeStyle = pal.transferEdge;
        ctx.lineWidth = Math.min(3.5, 1.6 + Math.log2(e.weight + 1) * 0.5);
      } else if (e.edgeType === "shadow_cabal") {
        ctx.strokeStyle = pal.shadowEdge;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([4, 5]);
      } else {
        ctx.strokeStyle = pal.washEdge;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 4]);
      }
      ctx.moveTo(e.src.x, e.src.y);
      ctx.lineTo(e.tgt.x, e.tgt.y);
      ctx.stroke();


      ctx.restore();
    }

    // Nodes
    for (const node of this.nodes) {
      const isSelected = node.id === this.selectedNodeId;
      const isHovered = node.id === this.hoveredNodeId;
      const inCluster = !this.selectedClusterId || node.clusterId === this.selectedClusterId;
      const inBucket = !activeBucketWallets || activeBucketWallets.has(node.id);

      const hasWashActors =
        (this.graph?.metrics?.washActorCount ?? 0) > 0 ||
        (this.graph?.metrics?.anomalousVolumeUsd ?? 0) >= 1;
      const hasLpEvents = (this.graph?.metrics?.lpEventCount ?? 0) > 0;

      let alpha = 1;
      if (!inCluster) alpha = 0.14;
      if (this.lens === "lp" && hasLpEvents && activeBucketWallets && !inBucket) alpha = 0.18;
      if (this.lens === "wash" && node.anomalousTxCount === 0 && !isSelected) {
        alpha = hasWashActors ? 0.12 : 0.78;
      }

      const isWashHit = this.lens === "wash" && node.anomalousTxCount > 0;
      const isLpHit = this.lens === "lp" && activeBucketWallets && inBucket;

      ctx.save();
      ctx.globalAlpha = alpha;

      if (isWashHit || isLpHit) {
        const pulse = 1 + Math.sin(this.pulsePhase) * 0.14;
        ctx.beginPath();
        ctx.arc(node.x, node.y, (node.r + 6) * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = isWashHit ? pal.washEdge : pal.poolStrokeAdd;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);

      if (isWashHit || node.nodeType === "wash_actor") {
        ctx.fillStyle = pal.washFill;
        ctx.fill();
        ctx.strokeStyle = isSelected || isHovered ? "#ffffff" : pal.washStroke;
        ctx.lineWidth = isSelected || isHovered ? 2.5 : 1.5;
        ctx.stroke();
      } else if (isLpHit) {
        ctx.fillStyle = pal.bothFill;
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (node.nodeType === "ghost") {
        ctx.fillStyle = pal.ghostFill;
        ctx.fill();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = pal.ghostStroke;
        ctx.lineWidth = isSelected || isHovered ? 3 : 2;
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (node.nodeType === "both") {
        ctx.fillStyle = pal.bothFill;
        ctx.fill();
        ctx.strokeStyle = pal.ghostStroke;
        ctx.lineWidth = isSelected || isHovered ? 3 : 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = pal.holderFill;
        ctx.fill();
        ctx.strokeStyle = isSelected || isHovered ? "#ffffff" : pal.holderStroke;
        ctx.lineWidth = isSelected || isHovered ? 2.5 : 1.3;
        ctx.stroke();
      }

      // Radius-aware inner label — never overflows bubble edge
      if (node.r >= 15 || isSelected || isHovered || isWashHit) {
        let tag = node.shortAddress.slice(0, 6);
        if (isWashHit) tag = `${node.anomalousTxCount} tx`;
        else if (String(node.id).startsWith("wrapper:")) tag = node.shortAddress;
        else if (node.nodeType === "ghost") tag = fmtUsd(node.realizedPnlUsd);
        else if (node.clusterId && this.lens === "ghost") tag = node.clusterId;
        else if (node.supplyPct > 0) tag = `${node.supplyPct.toFixed(1)}%`;

        let fontSize = Math.min(10, Math.max(8, Math.floor(node.r * 0.48)));
        const minFont = String(node.id).startsWith("wrapper:") ? 6 : 7;
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
        while (fontSize > minFont && ctx.measureText(tag).width > node.r * 1.78) {
          fontSize -= 1;
          ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
        }
        if (String(node.id).startsWith("wrapper:") && ctx.measureText(tag).width > node.r * 1.85) {
          while (tag.length > 3 && ctx.measureText(tag).width > node.r * 1.85) {
            tag = tag.slice(0, -1);
          }
        }
        if (ctx.measureText(tag).width <= node.r * 1.85) {
          ctx.fillStyle =
            node.nodeType === "ghost" && !isWashHit && !isLpHit ? pal.ghostLabel : pal.nodeDarkText;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(tag, node.x, node.y);
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.camera.x) / this.camera.zoom,
      y: (clientY - rect.top - this.camera.y) / this.camera.zoom,
    };
  }

  hitTest(wx, wy) {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      if ((wx - n.x) ** 2 + (wy - n.y) ** 2 <= (n.r + 3) ** 2) return n;
    }
    return null;
  }

  bindEvents() {
    this._downPos = null;
    this._didDrag = false;
    this._downHit = null;
    this._pointerDownInCanvas = false;
    this._activePointerId = null;

    this._onDown = (ev) => {
      if (this._activePointerId !== null) return;
      this._activePointerId = ev.pointerId;
      this._pointerDownInCanvas = true;
      this._downPos = { x: ev.clientX, y: ev.clientY };
      this._didDrag = false;
      const w = this.screenToWorld(ev.clientX, ev.clientY);
      const hit = this.hitTest(w.x, w.y);
      this._downHit = hit;
      if (hit) {
        this.dragNode = hit;
        this.alpha = 0.55;
      } else {
        this.panning = true;
        this.panStart = { x: ev.clientX - this.camera.x, y: ev.clientY - this.camera.y };
      }
    };

    this._onMove = (ev) => {
      if (this._activePointerId !== null && ev.pointerId !== this._activePointerId) return;
      const rect = this.canvas.getBoundingClientRect();
      if (this._downPos) {
        const moved = Math.hypot(ev.clientX - this._downPos.x, ev.clientY - this._downPos.y);
        if (moved > 6) this._didDrag = true;
      }
      if (this.dragNode) {
        // On touch devices, leaving the canvas (e.g. scrolling outside) cancels drag instead of pulling the node away
        if (
          ev.pointerType === "touch" &&
          (ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom)
        ) {
          this._onUp(ev);
          return;
        }
        if (!this._didDrag) return;
        const pad = Math.max(20, (this.dragNode.r || 18) * this.camera.zoom + 8);
        const clampedX = Math.max(rect.left + pad, Math.min(rect.right - pad, ev.clientX));
        const clampedY = Math.max(rect.top + pad, Math.min(rect.bottom - pad, ev.clientY));
        const w = this.screenToWorld(clampedX, clampedY);
        this.dragNode.x = w.x;
        this.dragNode.y = w.y;
        return;
      }
      if (this.panning) {
        if (
          ev.pointerType === "touch" &&
          (ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom)
        ) {
          this._onUp(ev);
          return;
        }
        if (!this._didDrag) return;
        this.camera.x = ev.clientX - this.panStart.x;
        this.camera.y = ev.clientY - this.panStart.y;
        return;
      }
      if (
        ev.clientX < rect.left ||
        ev.clientX > rect.right ||
        ev.clientY < rect.top ||
        ev.clientY > rect.bottom
      ) {
        this.tooltipEl?.classList.add("hidden");
        this.hoveredNodeId = null;
        return;
      }
      const w = this.screenToWorld(ev.clientX, ev.clientY);
      const hit = this.hitTest(w.x, w.y);
      this.hoveredNodeId = hit ? hit.id : null;
      if (hit && this.tooltipEl) {
        const roleLabel = String(hit.id).startsWith("wrapper:")
          ? "Wrapper Pool"
          : hit.nodeType === "ghost"
            ? "Smart Money"
            : hit.nodeType === "wash_actor"
              ? "Anomalous Actor"
              : "Profitable Trader";
        const isWrapperNode = String(hit.id).startsWith("wrapper:");
        const detailLines = isWrapperNode
          ? `DEX Reserve: ${fmtUsd(hit.holdingUsd)}<br/>24h Volume: ${fmtUsd(hit.totalTradeVolumeUsd)}<br/>Price: ${hit.avgBuyPriceUsd ? `$${Number(hit.avgBuyPriceUsd).toFixed(2)}` : "N/A"}`
          : `Realized PnL: ${fmtUsd(hit.realizedPnlUsd)}<br/>Unrealized PnL: ${fmtUsd(hit.unrealizedPnlUsd)}<br/>${hit.totalTokensTraded ? `Tokens Traded: ${Number(hit.totalTokensTraded).toLocaleString()}` : `Wrappers Active: ${Number(hit.sharedLongTailCount) || 1}`}`;
        this.tooltipEl.innerHTML = `
          <strong>${escapeHtml(hit.label || hit.shortAddress)}</strong> (${escapeHtml(roleLabel)})<br/>
          ${detailLines}
        `;
        this.tooltipEl.style.left = `${Math.min(rect.width - 240, ev.clientX - rect.left + 14)}px`;
        this.tooltipEl.style.top = `${Math.max(10, ev.clientY - rect.top - 10)}px`;
        this.tooltipEl.classList.remove("hidden");
      } else {
        this.tooltipEl?.classList.add("hidden");
      }
    };

    this._onUp = (ev) => {
      if (ev && typeof ev.pointerId === "number" && this._activePointerId !== null && ev.pointerId !== this._activePointerId) {
        return;
      }
      const isCancel = Boolean(ev && (ev.type === "pointercancel" || ev.type === "blur"));
      const wasInCanvas = this._pointerDownInCanvas;
      this._pointerDownInCanvas = false;
      this._activePointerId = null;
      if (wasInCanvas && !this._didDrag && !isCancel) {
        if (this._downHit) {
          if (this.selectedNodeId === this._downHit.id) {
            this.selectedNodeId = null;
            this.callbacks.onSelectNode?.(null);
          } else {
            this.selectedNodeId = this._downHit.id;
            this.callbacks.onSelectNode?.(this._downHit);
          }
        } else if (this.selectedNodeId !== null) {
          this.selectedNodeId = null;
          this.callbacks.onSelectNode?.(null);
        }
      }
      this.dragNode = null;
      this.panning = false;
      this._downPos = null;
      this._downHit = null;
      this._didDrag = false;
    };

    this._onWheel = (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.1 : 0.91;
      this.camera.zoom = Math.max(0.35, Math.min(3.5, this.camera.zoom * factor));
    };

    this.canvas.addEventListener("pointerdown", this._onDown);
    window.addEventListener("pointermove", this._onMove);
    window.addEventListener("pointerup", this._onUp);
    window.addEventListener("pointercancel", this._onUp);
    window.addEventListener("blur", this._onUp);
    this.canvas.addEventListener("wheel", this._onWheel, { passive: false });
  }

  loop() {
    if (this.disposed) return;
    this.pulsePhase += 0.06;
    if (this.physicsRunning && (this.alpha > 0.015 || this.dragNode)) this.stepPhysics();
    this.render();
    this.rafId = requestAnimationFrame(() => this.loop());
  }

  destroy() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener("pointerdown", this._onDown);
    window.removeEventListener("pointermove", this._onMove);
    window.removeEventListener("pointerup", this._onUp);
    window.removeEventListener("pointercancel", this._onUp);
    window.removeEventListener("blur", this._onUp);
    this.canvas.removeEventListener("wheel", this._onWheel);
  }
}
