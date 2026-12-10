// DeepSight Equities — 2026 Wrapped Bento Poster PNG Generator & Save Image Modal
// Inspired by bento-card wrapped posters with Story (9:16), Square (1:1), and Wide (4:3) presets.

import { escapeHtml } from "./liquid-glass.js";

const FORMATS = {
  story: {
    id: "story",
    label: "Story",
    ratioLabel: "9:16 · 1080×1920",
    width: 1080,
    height: 1920,
    hint: "Best for Instagram, TikTok, and X vertical stories.",
  },
  square: {
    id: "square",
    label: "Square",
    ratioLabel: "1:1 · 1080×1080",
    width: 1080,
    height: 1080,
    hint: "Best for X/Twitter cards, Instagram feed, and profile shares.",
  },
  wide: {
    id: "wide",
    label: "Wide",
    ratioLabel: "4:3 · 1440×1080",
    width: 1440,
    height: 1080,
    hint: "Best for X/Twitter timelines, newsletters, and desktop shares.",
  },
};

const MIX_PALETTE = ["#C8F53B", "#FF4D9E", "#C4B5FD", "#F97316", "#2563EB"];
const FONT_SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const FONT_MONO = '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace';

let cachedOwlImg = null;
function loadOwlLogoImage() {
  if (cachedOwlImg && cachedOwlImg.complete && cachedOwlImg.naturalWidth > 0) {
    return Promise.resolve(cachedOwlImg);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedOwlImg = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = "/deepsight.svg";
  });
}

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fmtCompactUsd(val, signed = false) {
  const n = Number(val || 0);
  const abs = Math.abs(n);
  const sign = signed ? (n >= 0 ? "+" : "-") : n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(abs >= 1e5 ? 0 : 1)}K`;
  return `${sign}$${abs.toFixed(abs < 10 ? 2 : 0)}`;
}

function fmtCompactInt(val) {
  const n = Math.round(Number(val || 0));
  return n.toLocaleString("en-US");
}

function shortDate(label) {
  if (!label) return "2026";
  return String(label).replace(/,\s*2026$/i, "").trim() || "2026";
}

function getTraderArchetype(data) {
  const pnl = Number(data.totalStockPnlUsd || 0);
  const trades = Number(data.totalEquityTrades || 0);
  const win = Number(data.winRatePct || 0);
  if (pnl >= 1_000_000) return { pill: "Top 0.1%", level: "Apex Equity Whale" };
  if (pnl >= 250_000) return { pill: "Top 1%", level: "Smart-Money Titan" };
  if (pnl >= 50_000) return { pill: "Top 5%", level: "Basis Sniper" };
  if (trades >= 1000) return { pill: "High Freq", level: "24/7 Arb Machine" };
  if (win >= 60 && pnl > 0) return { pill: "Sharp", level: "Parity Specialist" };
  if (pnl > 0) return { pill: "Profitable", level: "Solana Stock Pioneer" };
  return { pill: "Active", level: "24/7 Equity Explorer" };
}

function buildAllocationMix(data) {
  const counts = new Map();
  const holdings = Array.isArray(data.holdings) ? data.holdings : [];
  for (const h of holdings) {
    const key = String(h.underlyingSymbol || h.symbol || "").trim();
    const val = Math.max(0, Number(h.valueUsd || 0));
    if (key && val > 0) counts.set(key, (counts.get(key) || 0) + val);
  }
  if (counts.size === 0 && Array.isArray(data.notableBuys)) {
    for (const b of data.notableBuys) {
      const key = String(b.symbol || "").trim();
      const val = Math.max(0, Number(b.usdAmount || 0));
      if (key && val > 0) counts.set(key, (counts.get(key) || 0) + val);
    }
  }
  if (counts.size === 0) {
    return [
      { label: data.topStockSymbol || "NVDA", pct: 100, color: MIX_PALETTE[0] },
    ];
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4);
  const restSum = sorted.slice(4).reduce((s, [, v]) => s + v, 0);
  if (restSum > 0) top.push(["Other", restSum]);
  const total = top.reduce((s, [, v]) => s + v, 0) || 1;
  return top.map(([label, v], i) => ({
    label,
    pct: Math.max(1, Math.round((v / total) * 100)),
    color: MIX_PALETTE[i % MIX_PALETTE.length],
  }));
}

function fitTextFont(ctx, text, maxWidth, startPx, minPx, weight = "900", family = FONT_SANS) {
  let size = startPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBentoCard(ctx, data, owlImg, cardX, cardY, cardW, cardH, accentHex) {
  const s = cardW / 540; // Scale factor relative to 540px reference card width
  const pad = 24 * s;
  const gap = 14 * s;
  const rad = 26 * s;

  // Offset vibrant shadow card behind main bento container (git-wrapped signature look)
  ctx.save();
  rrect(ctx, cardX + 14 * s, cardY + 14 * s, cardW, cardH, rad);
  ctx.fillStyle = accentHex;
  ctx.fill();
  ctx.restore();

  // Main obsidian card container
  ctx.save();
  rrect(ctx, cardX, cardY, cardW, cardH, rad);
  ctx.fillStyle = "#0D0E12";
  ctx.fill();
  ctx.lineWidth = 1.5 * s;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.stroke();
  ctx.restore();

  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  let y = cardY + pad;

  const archetype = getTraderArchetype(data);
  const pnlPos = Number(data.totalStockPnlUsd || 0) >= 0;

  // ── 1. HEADER: Owl Brand Badge + "My 2026" + Handle + Tier Pill ──
  const avatarSize = 86 * s;
  ctx.save();
  rrect(ctx, innerX, y, avatarSize, avatarSize, 20 * s);
  const avGrad = ctx.createLinearGradient(innerX, y, innerX + avatarSize, y + avatarSize);
  avGrad.addColorStop(0, "#FF9F43");
  avGrad.addColorStop(1, "#EA580C");
  ctx.fillStyle = avGrad;
  ctx.fill();
  if (owlImg) {
    const imgPad = 14 * s;
    const iw = avatarSize - imgPad * 2;
    const ih = iw * (74 / 96);
    ctx.drawImage(owlImg, innerX + imgPad, y + (avatarSize - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 ${32 * s}px ${FONT_SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("DS", innerX + avatarSize / 2, y + avatarSize / 2 + 2 * s);
  }
  ctx.restore();

  const titleX = innerX + avatarSize + 18 * s;
  ctx.save();
  ctx.fillStyle = "#F4F4F5";
  ctx.font = `900 ${50 * s}px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("My 2026", titleX, y + 2 * s);

  const handle = String(data.displayLabel || "Solana Wallet");
  ctx.font = `600 ${16 * s}px ${FONT_MONO}`;
  ctx.fillStyle = "#D4D4D8";
  const maxHandleW = innerW - avatarSize - 130 * s;
  let clippedHandle = handle;
  while (clippedHandle.length > 6 && ctx.measureText(clippedHandle).width > maxHandleW) {
    clippedHandle = `${clippedHandle.slice(0, -2)}…`;
  }
  ctx.fillText(clippedHandle, titleX, y + 60 * s);

  const handleW = ctx.measureText(clippedHandle).width;
  const pillX = titleX + handleW + 10 * s;
  const pillY = y + 55 * s;
  ctx.font = `700 ${13 * s}px ${FONT_MONO}`;
  const pillTextW = ctx.measureText(archetype.pill).width;
  const pillW = pillTextW + 18 * s;
  const pillH = 24 * s;
  rrect(ctx, pillX, pillY, pillW, pillH, 999);
  ctx.fillStyle = "#E4E4E7";
  ctx.fill();
  ctx.fillStyle = "#09090B";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(archetype.pill, pillX + pillW / 2, pillY + pillH / 2 + 0.5 * s);
  ctx.restore();

  y += avatarSize + 18 * s;

  // ── 2. ROW 1: TWO LARGE BENTO TILES (PnL + Trades) ──
  const bigH = 178 * s;
  const leftW = Math.round(innerW * 0.56);
  const rightW = innerW - leftW - gap;
  const rightX = innerX + leftW + gap;

  // Left Tile: 2026 Realized + Unrealized PnL
  ctx.save();
  rrect(ctx, innerX, y, leftW, bigH, 20 * s);
  ctx.fillStyle = pnlPos ? "#C8F53B" : "#FB7185";
  ctx.fill();

  ctx.fillStyle = "#111215";
  ctx.font = `700 ${12.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("2026 STOCK PNL", innerX + 18 * s, y + 16 * s);

  const pnlStr = fmtCompactUsd(data.totalStockPnlUsd, true);
  const pnlFont = fitTextFont(ctx, pnlStr, leftW - 36 * s, 50 * s, 28 * s, "900", FONT_SANS);
  ctx.font = `900 ${pnlFont}px ${FONT_SANS}`;
  ctx.fillText(pnlStr, innerX + 18 * s, y + 44 * s);

  const roiStr = `${pnlPos ? "▲ +" : "▼ "}${Math.abs(Number(data.totalStockPnlPct || 0)).toFixed(1)}% ROI`;
  ctx.font = `800 ${14.5 * s}px ${FONT_SANS}`;
  ctx.fillStyle = "rgba(17, 18, 21, 0.82)";
  ctx.fillText(roiStr, innerX + 18 * s, y + 104 * s);

  // Mini monthly/weekly histogram bars along bottom of left tile
  const curve = Array.isArray(data.weeklyCurve) && data.weeklyCurve.length > 0 ? data.weeklyCurve : [];
  const barCount = 12;
  const barAreaW = leftW - 36 * s;
  const barGap = 4 * s;
  const barW = (barAreaW - barGap * (barCount - 1)) / barCount;
  const barBaseY = y + bigH - 16 * s;
  const barMaxH = 34 * s;
  const sampled = [];
  for (let i = 0; i < barCount; i++) {
    const idx = curve.length > 0 ? Math.min(curve.length - 1, Math.floor((i / barCount) * curve.length)) : 0;
    sampled.push(curve.length > 0 ? Math.abs(Number(curve[idx]?.cumulativePnlUsd || 0)) : (i + 1) * 10);
  }
  const maxBar = Math.max(1, ...sampled);
  for (let i = 0; i < barCount; i++) {
    const ratio = sampled[i] / maxBar;
    const bh = Math.max(4 * s, ratio * barMaxH);
    const bx = innerX + 18 * s + i * (barW + barGap);
    rrect(ctx, bx, barBaseY - bh, barW, bh, 3 * s);
    ctx.fillStyle = i === barCount - 1 ? "#111215" : `rgba(17, 18, 21, ${(0.22 + ratio * 0.55).toFixed(2)})`;
    ctx.fill();
  }
  ctx.restore();

  // Right Tile: Equity Trades + Win Rate
  ctx.save();
  rrect(ctx, rightX, y, rightW, bigH, 20 * s);
  ctx.fillStyle = "#FF4D9E";
  ctx.fill();

  ctx.fillStyle = "#111215";
  ctx.font = `700 ${12.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("EQUITY TRADES", rightX + 18 * s, y + 16 * s);

  const tradesStr = fmtCompactInt(data.totalEquityTrades);
  const tradesFont = fitTextFont(ctx, tradesStr, rightW - 36 * s, 50 * s, 26 * s, "900", FONT_SANS);
  ctx.font = `900 ${tradesFont}px ${FONT_SANS}`;
  ctx.fillText(tradesStr, rightX + 18 * s, y + 44 * s);

  const winRate = Math.max(0, Math.min(100, Math.round(Number(data.winRatePct || 0))));
  ctx.font = `800 ${15 * s}px ${FONT_SANS}`;
  ctx.fillText(`${winRate}% win rate`, rightX + 18 * s, y + 104 * s);

  // 7 win-rate dots along bottom of right tile
  const dotCount = 7;
  const filledDots = Math.max(1, Math.round((winRate / 100) * dotCount));
  const dotGap = 6 * s;
  const dotW = (rightW - 36 * s - dotGap * (dotCount - 1)) / dotCount;
  const dotH = 16 * s;
  const dotY = y + bigH - 16 * s - dotH;
  for (let i = 0; i < dotCount; i++) {
    rrect(ctx, rightX + 18 * s + i * (dotW + dotGap), dotY, dotW, dotH, 4 * s);
    ctx.fillStyle = i < filledDots ? "#111215" : "rgba(17, 18, 21, 0.24)";
    ctx.fill();
  }
  ctx.restore();

  y += bigH + gap;

  // ── 3. ROW 2: THREE COMPACT BENTO TILES (Top Ticker / Started / Holdings) ──
  const midH = 124 * s;
  const colW = (innerW - gap * 2) / 3;

  // Tile 1: Lavender — Top Ticker
  const t1X = innerX;
  ctx.save();
  rrect(ctx, t1X, y, colW, midH, 20 * s);
  ctx.fillStyle = "#C4B5FD";
  ctx.fill();
  ctx.fillStyle = "#111215";
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("TOP TICKER", t1X + 16 * s, y + 15 * s);
  const topSym = String(data.topStockSymbol || "NVDA").toUpperCase();
  const symFont = fitTextFont(ctx, topSym, colW - 32 * s, 32 * s, 18 * s, "900", FONT_SANS);
  ctx.font = `900 ${symFont}px ${FONT_SANS}`;
  ctx.fillText(topSym, t1X + 16 * s, y + 54 * s);
  ctx.font = `700 ${12 * s}px ${FONT_SANS}`;
  ctx.fillStyle = "rgba(17, 18, 21, 0.72)";
  ctx.fillText(`${Number(data.distinctStocksTraded || 1)} RWAs traded`, t1X + 16 * s, y + 94 * s);
  ctx.restore();

  // Tile 2: DeepSight Orange — Started
  const t2X = innerX + colW + gap;
  ctx.save();
  rrect(ctx, t2X, y, colW, midH, 20 * s);
  ctx.fillStyle = "#F97316";
  ctx.fill();
  ctx.fillStyle = "#111215";
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("FIRST BUY", t2X + 16 * s, y + 15 * s);
  const startStr = shortDate(data.firstBuyLabel);
  const startFont = fitTextFont(ctx, startStr, colW - 32 * s, 30 * s, 17 * s, "900", FONT_SANS);
  ctx.font = `900 ${startFont}px ${FONT_SANS}`;
  ctx.fillText(startStr, t2X + 16 * s, y + 54 * s);
  ctx.font = `700 ${12 * s}px ${FONT_SANS}`;
  ctx.fillStyle = "rgba(17, 18, 21, 0.75)";
  ctx.fillText("2026 season", t2X + 16 * s, y + 94 * s);
  ctx.restore();

  // Tile 3: Electric Cobalt — Holdings + Sparkle Star
  const t3X = innerX + (colW + gap) * 2;
  ctx.save();
  rrect(ctx, t3X, y, colW, midH, 20 * s);
  ctx.fillStyle = "#2563EB";
  ctx.fill();
  drawFourPointStar(ctx, t3X + colW - 26 * s, y + 26 * s, 14 * s, 4 * s, "#93C5FD");
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("HOLDINGS", t3X + 16 * s, y + 15 * s);
  const holdStr = fmtCompactUsd(data.currentHoldingsValueUsd, false);
  const holdFont = fitTextFont(ctx, holdStr, colW - 32 * s, 32 * s, 18 * s, "900", FONT_SANS);
  ctx.font = `900 ${holdFont}px ${FONT_SANS}`;
  ctx.fillText(holdStr, t3X + 16 * s, y + 54 * s);
  ctx.font = `700 ${12 * s}px ${FONT_SANS}`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.fillText(`${(data.holdings || []).length} active pos.`, t3X + 16 * s, y + 94 * s);
  ctx.restore();

  y += midH + 22 * s;

  // ── 4. STACKED EQUITIES & ISSUER MIX BAR ──
  const mix = buildAllocationMix(data);
  ctx.save();
  ctx.fillStyle = "#A1A1AA";
  ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("EQUITY MIX", innerX, y + 8 * s);

  ctx.fillStyle = "#F4F4F5";
  ctx.font = `900 ${18 * s}px ${FONT_SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(String(data.topIssuer || mix[0]?.label || "Solana RWAs"), innerX + innerW, y + 8 * s);
  ctx.restore();

  y += 24 * s;
  const mixBarH = 16 * s;
  ctx.save();
  rrect(ctx, innerX, y, innerW, mixBarH, 8 * s);
  ctx.clip();
  let segX = innerX;
  const totalPct = mix.reduce((acc, m) => acc + m.pct, 0) || 100;
  mix.forEach((m, idx) => {
    const segW = idx === mix.length - 1 ? innerX + innerW - segX : (m.pct / totalPct) * innerW;
    ctx.fillStyle = m.color;
    ctx.fillRect(segX, y, Math.max(2 * s, segW), mixBarH);
    segX += segW;
  });
  ctx.restore();

  // Legend row under stacked bar
  y += mixBarH + 12 * s;
  ctx.save();
  ctx.font = `600 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let lx = innerX;
  let ly = y + 6 * s;
  for (const m of mix) {
    const txt = `${m.label} ${m.pct}%`;
    const itemW = 14 * s + ctx.measureText(txt).width + 14 * s;
    if (lx + itemW > innerX + innerW && lx > innerX) {
      lx = innerX;
      ly += 19 * s;
    }
    rrect(ctx, lx, ly - 5 * s, 9 * s, 9 * s, 2.5 * s);
    ctx.fillStyle = m.color;
    ctx.fill();
    ctx.fillStyle = "#D4D4D8";
    ctx.fillText(txt, lx + 14 * s, ly);
    lx += itemW;
  }
  ctx.restore();

  y = ly + 22 * s;

  // ── 5. POWER LEVEL / TRADER TIER PILL STRIP ──
  const stripH = 44 * s;
  ctx.save();
  rrect(ctx, innerX, y, innerW, stripH, 13 * s);
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  ctx.fill();
  ctx.lineWidth = 1.2 * s;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
  ctx.stroke();

  ctx.fillStyle = "#A1A1AA";
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("TRADER LEVEL", innerX + 16 * s, y + stripH / 2);

  ctx.fillStyle = "#F4F4F5";
  ctx.font = `900 ${19 * s}px ${FONT_SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(archetype.level, innerX + innerW - 16 * s, y + stripH / 2);
  ctx.restore();

  y += stripH + 16 * s;

  // ── 6. EQUITY ACTIVITY DOT MATRIX + OVERLAID PNL CURVE ──
  const footerReserve = 36 * s;
  const matrixH = Math.max(54 * s, cardY + cardH - pad - footerReserve - y);
  const cols = 34;
  const rows = 7;
  const cellGap = 3.5 * s;
  const cellW = (innerW - cellGap * (cols - 1)) / cols;
  const cellH = (matrixH - cellGap * (rows - 1)) / rows;

  ctx.save();
  const baseRgb = pnlPos ? "34, 197, 94" : "244, 63, 94";
  for (let c = 0; c < cols; c++) {
    const progress = c / (cols - 1);
    const ptIdx = curve.length > 0 ? Math.min(curve.length - 1, Math.floor(progress * curve.length)) : 0;
    const ptVal = curve.length > 0 ? Math.abs(Number(curve[ptIdx]?.cumulativePnlUsd || 0)) : 0;
    const norm = curve.length > 0 ? ptVal / Math.max(1, ...curve.map((p) => Math.abs(Number(p.cumulativePnlUsd || 0)))) : 0.35;
    for (let r = 0; r < rows; r++) {
      const hash = ((c * 31 + r * 17) % 11) / 11;
      const intensity = norm * 0.72 + hash * 0.28;
      const alpha = intensity > 0.72 ? 0.82 : intensity > 0.48 ? 0.42 : intensity > 0.3 ? 0.2 : 0.08;
      ctx.fillStyle = `rgba(${baseRgb}, ${alpha.toFixed(2)})`;
      rrect(ctx, innerX + c * (cellW + cellGap), y + r * (cellH + cellGap), cellW, cellH, 2 * s);
      ctx.fill();
    }
  }

  // Crisp glowing PnL line overlaid on top of dot matrix
  if (curve.length >= 2) {
    const vals = curve.map((p) => Number(p.cumulativePnlUsd || 0));
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(1, maxV - minV);
    ctx.beginPath();
    curve.forEach((p, idx) => {
      const px = innerX + (idx / (curve.length - 1)) * innerW;
      const py = y + matrixH - 6 * s - ((Number(p.cumulativePnlUsd || 0) - minV) / span) * (matrixH - 12 * s);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = pnlPos ? "#4ADE80" : "#FB7185";
    ctx.lineWidth = 3 * s;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = pnlPos ? "rgba(74, 222, 128, 0.55)" : "rgba(251, 113, 133, 0.55)";
    ctx.shadowBlur = 10 * s;
    ctx.stroke();
  }
  ctx.restore();

  // ── 7. CARD FOOTER ──
  const footY = cardY + cardH - pad - 4 * s;
  ctx.save();
  ctx.fillStyle = "#E4E4E7";
  ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("deepsight.incepture.dev", innerX, footY);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = `600 ${11 * s}px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText("Data by CoinGecko API", innerX + innerW, footY);
  ctx.restore();
}

export async function renderWrappedPosterCanvas(data, format = "square") {
  const spec = FORMATS[format] || FORMATS.square;
  const owlImg = await loadOwlLogoImage();

  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");

  const pnlPos = Number(data.totalStockPnlUsd || 0) >= 0;
  const accentHex = pnlPos ? "#22C55E" : "#F43F5E";
  const outlineStroke = pnlPos ? "rgba(34, 197, 94, 0.42)" : "rgba(244, 63, 94, 0.42)";

  // Deep obsidian backdrop
  ctx.fillStyle = "#08090B";
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Subtle ambient top radial glow
  const glow = ctx.createRadialGradient(spec.width * 0.5, spec.height * 0.12, 20, spec.width * 0.5, spec.height * 0.45, spec.width * 0.72);
  glow.addColorStop(0, pnlPos ? "rgba(34, 197, 94, 0.12)" : "rgba(244, 63, 94, 0.12)");
  glow.addColorStop(1, "rgba(8, 9, 11, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Giant outlined "2026" background typography (inspired by git-wrapped bento posters)
  ctx.save();
  ctx.strokeStyle = outlineStroke;
  ctx.lineWidth = 3.5;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (spec.id === "square") {
    ctx.font = `900 470px ${FONT_SANS}`;
    ctx.strokeText("20", spec.width / 2, spec.height * 0.30);
    ctx.strokeText("26", spec.width / 2, spec.height * 0.71);
  } else if (spec.id === "wide") {
    ctx.font = `900 460px ${FONT_SANS}`;
    ctx.strokeText("2026", spec.width / 2, spec.height * 0.52);
  } else {
    ctx.font = `900 390px ${FONT_SANS}`;
    ctx.strokeText("20", spec.width / 2, spec.height * 0.22);
    ctx.strokeText("26", spec.width / 2, spec.height * 0.80);
  }
  ctx.restore();

  // Compute floating Bento Card frame for each aspect ratio
  let cardW;
  let cardH;
  let cardX;
  let cardY;
  if (spec.id === "story") {
    cardW = 920;
    cardH = 1480;
    cardX = (spec.width - cardW) / 2 - 6;
    cardY = (spec.height - cardH) / 2 - 20;
  } else if (spec.id === "wide") {
    cardW = 550;
    cardH = 920;
    cardX = (spec.width - cardW) / 2 - 6;
    cardY = (spec.height - cardH) / 2 - 20;
  } else {
    cardW = 540;
    cardH = 920;
    cardX = (spec.width - cardW) / 2 - 6;
    cardY = (spec.height - cardH) / 2 - 22;
  }

  drawBentoCard(ctx, data, owlImg, cardX, cardY, cardW, cardH, accentHex);

  // Outer poster corner footer (brand left, wallet handle right)
  const marginX = 44;
  const footY = spec.height - 34;
  ctx.save();
  rrect(ctx, marginX, footY - 22, 24, 24, 6);
  ctx.fillStyle = "#F59233";
  ctx.fill();
  if (owlImg) {
    ctx.drawImage(owlImg, marginX + 3, footY - 19, 18, 14);
  }
  ctx.fillStyle = "#F4F4F5";
  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("deepsight.incepture.dev", marginX + 34, footY + 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "#E4E4E7";
  ctx.fillText(String(data.displayLabel || "2026 Wrapped"), spec.width - marginX, footY + 2);
  ctx.restore();

  return canvas;
}

export function openWrappedSaveImageModal(data) {
  document.getElementById("wrapped-save-modal")?.remove();

  let selectedFormat = "square";
  let lastCanvas = null;

  const modal = document.createElement("div");
  modal.id = "wrapped-save-modal";
  modal.className = "wrapped-save-backdrop";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Save 2026 Wrapped image");

  modal.innerHTML = `
    <div class="wrapped-save-sheet">
      <div class="wrapped-save-head">
        <h2 class="wrapped-save-title">Save image</h2>
        <button type="button" class="wrapped-save-close" id="wrapped-save-close" aria-label="Close save image dialog">×</button>
      </div>

      <div class="wrapped-save-preview-box">
        <img id="wrapped-save-preview-img" class="wrapped-save-preview-img" alt="2026 Wrapped share card preview" />
      </div>

      <div class="wrapped-save-formats" role="radiogroup" aria-label="Image aspect ratio">
        ${Object.values(FORMATS)
          .map(
            (f) => `
          <button
            type="button"
            class="wrapped-format-btn ${f.id === selectedFormat ? "is-active" : ""}"
            data-wrap-fmt="${escapeHtml(f.id)}"
            aria-pressed="${f.id === selectedFormat ? "true" : "false"}"
          >
            <span class="wrapped-fmt-icon wrapped-fmt-icon-${escapeHtml(f.id)}" aria-hidden="true"></span>
            <span class="wrapped-fmt-name">${escapeHtml(f.label)}</span>
            <span class="wrapped-fmt-meta">${escapeHtml(f.ratioLabel)}</span>
          </button>`
          )
          .join("")}
      </div>

      <p class="wrapped-save-hint" id="wrapped-save-hint">${escapeHtml(FORMATS[selectedFormat].hint)}</p>

      <div class="wrapped-save-actions">
        <button type="button" class="wrapped-save-primary" id="wrapped-save-download">Download square image</button>
        <button type="button" class="wrapped-save-secondary" id="wrapped-save-copy">Copy image to clipboard</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const previewImg = modal.querySelector("#wrapped-save-preview-img");
  const hintEl = modal.querySelector("#wrapped-save-hint");
  const dlBtn = modal.querySelector("#wrapped-save-download");
  const copyBtn = modal.querySelector("#wrapped-save-copy");

  const refreshPreview = async () => {
    const spec = FORMATS[selectedFormat] || FORMATS.square;
    if (hintEl) hintEl.textContent = spec.hint;
    if (dlBtn) dlBtn.textContent = `Download ${spec.label.toLowerCase()} image`;
    modal.querySelectorAll("[data-wrap-fmt]").forEach((btn) => {
      const active = btn.getAttribute("data-wrap-fmt") === selectedFormat;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    const canvas = await renderWrappedPosterCanvas(data, selectedFormat);
    lastCanvas = canvas;
    if (previewImg) previewImg.src = canvas.toDataURL("image/png");
  };

  modal.querySelectorAll("[data-wrap-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedFormat = btn.getAttribute("data-wrap-fmt") || "square";
      refreshPreview();
    });
  });

  dlBtn?.addEventListener("click", async () => {
    const canvas = lastCanvas || (await renderWrappedPosterCanvas(data, selectedFormat));
    const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]+/gi, "").slice(0, 18) || "wallet";
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `deepsight-2026-wrapped-${slug}-${selectedFormat}.png`;
    a.click();
    const prev = dlBtn.textContent;
    dlBtn.textContent = "Downloaded PNG ✓";
    setTimeout(() => {
      dlBtn.textContent = prev;
    }, 1500);
  });

  copyBtn?.addEventListener("click", async () => {
    const canvas = lastCanvas || (await renderWrappedPosterCanvas(data, selectedFormat));
    const prev = copyBtn.textContent;
    try {
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (blob && navigator.clipboard && typeof window.ClipboardItem === "function") {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        copyBtn.textContent = "Copied image to clipboard ✓";
      } else if (blob && navigator.share && navigator.canShare) {
        const file = new File([blob], `deepsight-2026-wrapped-${selectedFormat}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "My 2026 Solana Equities Wrapped" });
          copyBtn.textContent = "Shared ✓";
        }
      } else {
        copyBtn.textContent = "Use Download button above";
      }
    } catch {
      copyBtn.textContent = "Clipboard blocked — use Download";
    }
    setTimeout(() => {
      copyBtn.textContent = prev;
    }, 1800);
  });

  const closeModal = () => {
    modal.remove();
    window.removeEventListener("keydown", onEsc);
  };
  const onEsc = (ev) => {
    if (ev.key === "Escape") closeModal();
  };
  window.addEventListener("keydown", onEsc);
  modal.querySelector("#wrapped-save-close")?.addEventListener("click", closeModal);
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) closeModal();
  });

  refreshPreview();
}
