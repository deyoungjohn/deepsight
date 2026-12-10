// DeepSight Equities — 2026 Wrapped Poster Studio (4 Templates × 5 Color Themes × 3 Aspect Ratios)
// Templates inspired by git-wrapped.mp4: Bento, Ticket, Headline, Profile.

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

const TEMPLATES = [
  { id: "bento", label: "Bento" },
  { id: "ticket", label: "Ticket" },
  { id: "headline", label: "Headline" },
  { id: "profile", label: "Profile" },
];

const THEMES = [
  {
    id: "obsidian",
    swatch: "#0D0E12",
    cardBg: "#0D0E12",
    cardText: "#F4F4F5",
    cardMuted: "#A1A1AA",
    cardBorder: "rgba(255,255,255,0.16)",
    tileBg: "rgba(255,255,255,0.06)",
    accent: "#C8F53B",
    accentInk: "#09090B",
    shadow: "#22C55E",
    secondary: "#FF4D9E",
    outline: "rgba(34, 197, 94, 0.42)",
    isLight: false,
  },
  {
    id: "cream",
    swatch: "#F5F3EE",
    cardBg: "#F5F3EE",
    cardText: "#09090B",
    cardMuted: "#52525B",
    cardBorder: "rgba(9,9,11,0.14)",
    tileBg: "rgba(9,9,11,0.06)",
    accent: "#2563EB",
    accentInk: "#FFFFFF",
    shadow: "#F97316",
    secondary: "#FF4D9E",
    outline: "rgba(249, 115, 22, 0.42)",
    isLight: true,
  },
  {
    id: "emerald",
    swatch: "#22C55E",
    cardBg: "#22C55E",
    cardText: "#09090B",
    cardMuted: "rgba(9,9,11,0.72)",
    cardBorder: "rgba(9,9,11,0.22)",
    tileBg: "rgba(9,9,11,0.12)",
    accent: "#C8F53B",
    accentInk: "#09090B",
    shadow: "#2563EB",
    secondary: "#09090B",
    outline: "rgba(34, 197, 94, 0.48)",
    isLight: true,
  },
  {
    id: "cobalt",
    swatch: "#2563EB",
    cardBg: "#2563EB",
    cardText: "#FFFFFF",
    cardMuted: "rgba(255,255,255,0.78)",
    cardBorder: "rgba(255,255,255,0.24)",
    tileBg: "rgba(255,255,255,0.14)",
    accent: "#C8F53B",
    accentInk: "#09090B",
    shadow: "#C8F53B",
    secondary: "#FF4D9E",
    outline: "rgba(37, 99, 235, 0.55)",
    isLight: false,
  },
  {
    id: "pink",
    swatch: "#FF3B9A",
    cardBg: "#FF3B9A",
    cardText: "#09090B",
    cardMuted: "rgba(9,9,11,0.74)",
    cardBorder: "rgba(9,9,11,0.22)",
    tileBg: "rgba(9,9,11,0.12)",
    accent: "#C8F53B",
    accentInk: "#09090B",
    shadow: "#F97316",
    secondary: "#2563EB",
    outline: "rgba(255, 59, 154, 0.50)",
    isLight: true,
  },
];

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
  return Math.round(Number(val || 0)).toLocaleString("en-US");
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

function getTopFive(data) {
  if (Array.isArray(data.topFiveStocks) && data.topFiveStocks.length > 0) {
    return data.topFiveStocks.slice(0, 5);
  }
  const counts = new Map();
  for (const h of data.holdings || []) {
    const k = String(h.underlyingSymbol || h.symbol || "").trim();
    const v = Math.max(0, Number(h.valueUsd || 0));
    if (k && v > 0) counts.set(k, (counts.get(k) || 0) + v);
  }
  if (counts.size === 0) {
    return [{ symbol: data.topStockSymbol || "NVDA", sharePct: 100, valueUsd: data.currentHoldingsValueUsd || 0 }];
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const total = sorted.reduce((s, [, v]) => s + v, 0) || 1;
  return sorted.map(([symbol, valueUsd]) => ({
    symbol,
    sharePct: Math.max(1, Math.round((valueUsd / total) * 100)),
    valueUsd,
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

function drawOwlBadge(ctx, owlImg, x, y, size, rad) {
  ctx.save();
  rrect(ctx, x, y, size, size, rad);
  const avGrad = ctx.createLinearGradient(x, y, x + size, y + size);
  avGrad.addColorStop(0, "#FF9F43");
  avGrad.addColorStop(1, "#EA580C");
  ctx.fillStyle = avGrad;
  ctx.fill();
  if (owlImg) {
    const p = size * 0.16;
    const iw = size - p * 2;
    const ih = iw * (74 / 96);
    ctx.drawImage(owlImg, x + p, y + (size - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 ${size * 0.36}px ${FONT_SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("DS", x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

function drawActivityMatrix(ctx, data, x, y, w, h, s, baseRgb, _lineColor) {
  const curve = Array.isArray(data.weeklyCurve) ? data.weeklyCurve : [];
  const cols = 28;
  const cellGap = 4 * s;
  // True 1:1 square blocks: derive cellSize from width, compute how many square rows fit in h
  const cellSize = (w - cellGap * (cols - 1)) / cols;
  const rows = Math.max(3, Math.floor((h + cellGap) / (cellSize + cellGap)));
  const gridH = rows * cellSize + (rows - 1) * cellGap;
  const startY = y + Math.max(0, (h - gridH) / 2);
  const maxCurve = Math.max(1, ...curve.map((p) => Math.abs(Number(p.cumulativePnlUsd || 0))));

  ctx.save();
  for (let c = 0; c < cols; c++) {
    const ptIdx = curve.length > 0 ? Math.min(curve.length - 1, Math.floor((c / cols) * curve.length)) : 0;
    const norm = curve.length > 0 ? Math.abs(Number(curve[ptIdx]?.cumulativePnlUsd || 0)) / maxCurve : 0.35;
    for (let r = 0; r < rows; r++) {
      const hash = ((c * 31 + r * 17) % 11) / 11;
      const intensity = norm * 0.72 + hash * 0.28;
      const alpha = intensity > 0.72 ? 0.82 : intensity > 0.48 ? 0.42 : intensity > 0.3 ? 0.22 : 0.09;
      ctx.fillStyle = `rgba(${baseRgb}, ${alpha.toFixed(2)})`;
      rrect(ctx, x + c * (cellSize + cellGap), startY + r * (cellSize + cellGap), cellSize, cellSize, 2.5 * s);
      ctx.fill();
    }
  }

  if (curve.length >= 2) {
    const vals = curve.map((p) => Number(p.cumulativePnlUsd || 0));
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(1, maxV - minV);
    const pts = vals.map((v, idx) => ({
      px: x + (idx / (curve.length - 1)) * w,
      py: startY + gridH - 5 * s - ((v - minV) / span) * Math.max(12 * s, gridH - 10 * s),
      val: v,
    }));

    // Subtle dark halo behind the line so green & red segments stay crisp on every theme (including Pink & Emerald)
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.px, pt.py);
      else ctx.lineTo(pt.px, pt.py);
    });
    ctx.strokeStyle = "rgba(9, 9, 11, 0.58)";
    ctx.lineWidth = 5.4 * s;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Segment-by-segment gradient coloring: green for positive slope, red for negative slope
    ctx.lineWidth = 3.2 * s;
    for (let i = 1; i < pts.length; i++) {
      const isUp = pts[i].val >= pts[i - 1].val;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].px, pts[i - 1].py);
      ctx.lineTo(pts[i].px, pts[i].py);
      ctx.strokeStyle = isUp ? "#22C55E" : "#EF4444";
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCardFrame(ctx, cardX, cardY, cardW, cardH, s, theme) {
  const rad = 26 * s;
  ctx.save();
  rrect(ctx, cardX + 14 * s, cardY + 14 * s, cardW, cardH, rad);
  ctx.fillStyle = theme.shadow;
  ctx.fill();
  ctx.restore();

  ctx.save();
  rrect(ctx, cardX, cardY, cardW, cardH, rad);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.lineWidth = 1.5 * s;
  ctx.strokeStyle = theme.cardBorder;
  ctx.stroke();
  ctx.restore();
}

function drawCardFooter(ctx, innerX, innerW, cardY, cardH, pad, s, theme) {
  const footY = cardY + cardH - pad - 2 * s;
  ctx.save();
  ctx.fillStyle = theme.cardText;
  ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("deepsight.incepture.dev", innerX, footY);
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `600 ${11 * s}px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText("Data by CoinGecko API", innerX + innerW, footY);
  ctx.restore();
}

/* ── TEMPLATE 1: BENTO ── */
function drawBentoTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme) {
  const s = cardW / 540;
  const pad = 24 * s;
  const gap = 14 * s;
  drawCardFrame(ctx, cardX, cardY, cardW, cardH, s, theme);

  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  let y = cardY + pad;
  const archetype = getTraderArchetype(data);
  const pnlPos = Number(data.totalStockPnlUsd || 0) >= 0;

  // Header
  const av = 82 * s;
  drawOwlBadge(ctx, owlImg, innerX, y, av, 20 * s);
  const tx = innerX + av + 16 * s;
  const maxTitleW = innerX + innerW - tx;
  ctx.save();
  ctx.fillStyle = theme.cardText;
  const titleText = "2026 Stocks Wrapped";
  let titleSize = 36 * s;
  ctx.font = `900 ${titleSize}px ${FONT_SANS}`;
  while (ctx.measureText(titleText).width > maxTitleW && titleSize > 18 * s) {
    titleSize -= 1.5 * s;
    ctx.font = `900 ${titleSize}px ${FONT_SANS}`;
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(titleText, tx, y + Math.max(4 * s, (46 * s - titleSize) * 0.5));

  const handle = String(data.displayLabel || "Solana Wallet");
  ctx.font = `600 ${15 * s}px ${FONT_MONO}`;
  ctx.fillStyle = theme.cardMuted;
  ctx.fillText(handle.slice(0, 14), tx, y + 58 * s);
  const hw = ctx.measureText(handle.slice(0, 14)).width;
  ctx.font = `700 ${12.5 * s}px ${FONT_MONO}`;
  const pw = ctx.measureText(archetype.pill).width + 16 * s;
  rrect(ctx, tx + hw + 10 * s, y + 53 * s, pw, 23 * s, 999);
  ctx.fillStyle = theme.isLight ? "#09090B" : "#E4E4E7";
  ctx.fill();
  ctx.fillStyle = theme.isLight ? "#FFFFFF" : "#09090B";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(archetype.pill, tx + hw + 10 * s + pw / 2, y + 64.5 * s);
  ctx.restore();

  y += av + 18 * s;

  // Row 1: 2 big tiles
  const bigH = 172 * s;
  const leftW = Math.round(innerW * 0.56);
  const rightW = innerW - leftW - gap;
  const rightX = innerX + leftW + gap;

  ctx.save();
  rrect(ctx, innerX, y, leftW, bigH, 20 * s);
  ctx.fillStyle = pnlPos ? "#C8F53B" : "#FB7185";
  ctx.fill();
  ctx.fillStyle = "#111215";
  ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("2026 STOCK PNL", innerX + 18 * s, y + 15 * s);
  const pnlStr = fmtCompactUsd(data.totalStockPnlUsd, true);
  ctx.font = `900 ${fitTextFont(ctx, pnlStr, leftW - 36 * s, 48 * s, 26 * s)}px ${FONT_SANS}`;
  ctx.fillText(pnlStr, innerX + 18 * s, y + 42 * s);
  ctx.font = `800 ${14 * s}px ${FONT_SANS}`;
  ctx.fillStyle = "rgba(17,18,21,0.78)";
  ctx.fillText(`${pnlPos ? "▲ +" : "▼ "}${Math.abs(Number(data.totalStockPnlPct || 0)).toFixed(1)}% ROI`, innerX + 18 * s, y + 100 * s);
  const bars = Array.isArray(data.monthlyTradeCounts) && data.monthlyTradeCounts.length === 12 ? data.monthlyTradeCounts : [1,2,2,3,2,4,3,4,3,5,9,6];
  const maxB = Math.max(1, ...bars);
  const bw = (leftW - 36 * s - 4 * s * 11) / 12;
  for (let i = 0; i < 12; i++) {
    const bh = Math.max(4 * s, (bars[i] / maxB) * 32 * s);
    rrect(ctx, innerX + 18 * s + i * (bw + 4 * s), y + bigH - 14 * s - bh, bw, bh, 2.5 * s);
    ctx.fillStyle = bars[i] === maxB ? "#111215" : "rgba(17,18,21,0.34)";
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  rrect(ctx, rightX, y, rightW, bigH, 20 * s);
  ctx.fillStyle = "#FF4D9E";
  ctx.fill();
  ctx.fillStyle = "#111215";
  ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("STREAK · TRADES", rightX + 18 * s, y + 15 * s);
  const tradesStr = fmtCompactInt(data.totalEquityTrades);
  ctx.font = `900 ${fitTextFont(ctx, tradesStr, rightW - 36 * s, 46 * s, 24 * s)}px ${FONT_SANS}`;
  ctx.fillText(tradesStr, rightX + 18 * s, y + 42 * s);
  ctx.font = `800 ${14 * s}px ${FONT_SANS}`;
  ctx.fillText(`${Number(data.longestStreakDays || 14)}d streak · ${Number(data.winRatePct || 50)}% win`, rightX + 18 * s, y + 100 * s);
  const dotW = (rightW - 36 * s - 5 * s * 6) / 7;
  const lit = Math.max(1, Math.round((Number(data.winRatePct || 50) / 100) * 7));
  for (let i = 0; i < 7; i++) {
    rrect(ctx, rightX + 18 * s + i * (dotW + 5 * s), y + bigH - 30 * s, dotW, 15 * s, 4 * s);
    ctx.fillStyle = i < lit ? "#111215" : "rgba(17,18,21,0.24)";
    ctx.fill();
  }
  ctx.restore();

  y += bigH + gap;

  // Row 2: 3 compact tiles (Best Month / Best Day / Holdings)
  const midH = 120 * s;
  const colW = (innerW - gap * 2) / 3;
  const midTiles = [
    { bg: "#C4B5FD", ink: "#111215", lbl: "BEST MONTH", val: String(data.peakMonthLabel || "November").slice(0, 9), sub: `${Number(data.peakMonthTrades || 12)} trades` },
    { bg: "#F97316", ink: "#111215", lbl: "BEST DAY", val: String(data.peakDayOfWeek || "Monday").slice(0, 3), sub: shortDate(data.firstBuyLabel) },
    { bg: "#2563EB", ink: "#FFFFFF", lbl: "HOLDINGS", val: fmtCompactUsd(data.currentHoldingsValueUsd, false), sub: `${(data.holdings || []).length} pos.`, star: true },
  ];
  midTiles.forEach((mt, i) => {
    const mx = innerX + i * (colW + gap);
    ctx.save();
    rrect(ctx, mx, y, colW, midH, 20 * s);
    ctx.fillStyle = mt.bg;
    ctx.fill();
    if (mt.star) drawFourPointStar(ctx, mx + colW - 24 * s, y + 24 * s, 13 * s, 4 * s, "#93C5FD");
    ctx.fillStyle = mt.ink;
    ctx.font = `700 ${11 * s}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(mt.lbl, mx + 15 * s, y + 14 * s);
    ctx.font = `900 ${fitTextFont(ctx, mt.val, colW - 30 * s, 30 * s, 17 * s)}px ${FONT_SANS}`;
    ctx.fillText(mt.val, mx + 15 * s, y + 50 * s);
    ctx.font = `700 ${11.5 * s}px ${FONT_SANS}`;
    ctx.globalAlpha = 0.78;
    ctx.fillText(mt.sub, mx + 15 * s, y + 90 * s);
    ctx.restore();
  });

  y += midH + 20 * s;

  // Stacked Top 5 Equities Bar
  const top5 = getTopFive(data);
  ctx.save();
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("TOP EQUITIES", innerX, y + 8 * s);
  ctx.fillStyle = theme.cardText;
  ctx.font = `900 ${17 * s}px ${FONT_SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(String(top5[0]?.symbol || data.topStockSymbol || "NVDA"), innerX + innerW, y + 8 * s);
  ctx.restore();

  y += 22 * s;
  ctx.save();
  rrect(ctx, innerX, y, innerW, 15 * s, 8 * s);
  ctx.clip();
  let sx = innerX;
  const tot = top5.reduce((a, b) => a + b.sharePct, 0) || 100;
  top5.forEach((m, i) => {
    const sw = i === top5.length - 1 ? innerX + innerW - sx : (m.sharePct / tot) * innerW;
    ctx.fillStyle = MIX_PALETTE[i % MIX_PALETTE.length];
    ctx.fillRect(sx, y, Math.max(2 * s, sw), 15 * s);
    sx += sw;
  });
  ctx.restore();

  y += 26 * s;
  ctx.save();
  ctx.font = `600 ${11.5 * s}px ${FONT_MONO}`;
  let lx = innerX;
  let ly = y + 4 * s;
  top5.forEach((m, i) => {
    const txt = `${m.symbol} ${m.sharePct}%`;
    const iw = 13 * s + ctx.measureText(txt).width + 12 * s;
    if (lx + iw > innerX + innerW && lx > innerX) {
      lx = innerX;
      ly += 18 * s;
    }
    rrect(ctx, lx, ly - 5 * s, 9 * s, 9 * s, 2.5 * s);
    ctx.fillStyle = MIX_PALETTE[i % MIX_PALETTE.length];
    ctx.fill();
    ctx.fillStyle = theme.cardText;
    ctx.fillText(txt, lx + 13 * s, ly);
    lx += iw;
  });
  ctx.restore();

  y = ly + 20 * s;

  // Trader Level Strip
  const stripH = 42 * s;
  ctx.save();
  rrect(ctx, innerX, y, innerW, stripH, 12 * s);
  ctx.fillStyle = theme.tileBg;
  ctx.fill();
  ctx.lineWidth = 1.2 * s;
  ctx.strokeStyle = theme.cardBorder;
  ctx.stroke();
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("POWER LEVEL", innerX + 15 * s, y + stripH / 2);
  ctx.fillStyle = theme.cardText;
  ctx.font = `900 ${18 * s}px ${FONT_SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(archetype.level, innerX + innerW - 15 * s, y + stripH / 2);
  ctx.restore();

  y += stripH + 14 * s;
  const matH = Math.max(54 * s, cardY + cardH - pad - 34 * s - y);
  drawActivityMatrix(
    ctx,
    data,
    innerX,
    y,
    innerW,
    matH,
    s,
    theme.isLight ? "9, 9, 11" : "34, 197, 94",
    theme.isLight ? "#09090B" : "#4ADE80"
  );
  drawCardFooter(ctx, innerX, innerW, cardY, cardH, pad, s, theme);
}

/* ── TEMPLATE 2: TICKET / RECEIPT (1:45 in git-wrapped.mp4) ── */
function drawTicketTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme) {
  const s = cardW / 540;
  const pad = 26 * s;
  drawCardFrame(ctx, cardX, cardY, cardW, cardH, s, theme);

  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  let y = cardY + pad;
  const archetype = getTraderArchetype(data);

  // Header + Barcode
  drawOwlBadge(ctx, owlImg, innerX, y, 70 * s, 16 * s);
  ctx.save();
  ctx.fillStyle = theme.cardText;
  ctx.font = `900 ${32 * s}px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("2026", innerX + 86 * s, y + 2 * s);
  ctx.font = `600 ${14 * s}px ${FONT_MONO}`;
  ctx.fillStyle = theme.cardMuted;
  ctx.fillText(String(data.displayLabel || "Wallet").slice(0, 16), innerX + 86 * s, y + 40 * s);

  // Right-side Top % pill + mini barcode lines
  const bx = innerX + innerW - 110 * s;
  rrect(ctx, bx, y, 110 * s, 24 * s, 999);
  ctx.fillStyle = theme.isLight ? "#09090B" : "#FFFFFF";
  ctx.fill();
  ctx.fillStyle = theme.isLight ? "#FFFFFF" : "#09090B";
  ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(archetype.pill, bx + 55 * s, y + 12 * s);

  ctx.fillStyle = theme.cardText;
  for (let i = 0; i < 18; i++) {
    const bw = i % 3 === 0 ? 4 * s : 2 * s;
    ctx.fillRect(bx + i * 6 * s, y + 32 * s, bw, 28 * s);
  }
  ctx.restore();

  y += 92 * s;

  // Divider
  ctx.save();
  ctx.strokeStyle = theme.cardBorder;
  ctx.setLineDash([6 * s, 4 * s]);
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerX + innerW, y);
  ctx.stroke();
  ctx.restore();
  y += 18 * s;

  // Two columns: Left Top 5 Stocks | Right Peak Month / Best Day / Level
  const colSplit = innerX + innerW * 0.52;
  const top5 = getTopFive(data);
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `700 ${11.5 * s}px ${FONT_MONO}`;
  ctx.fillText("TOP EQUITIES", innerX, y);
  top5.forEach((item, idx) => {
    ctx.fillStyle = theme.cardText;
    ctx.font = `800 ${19 * s}px ${FONT_SANS}`;
    ctx.fillText(`${idx + 1}  ${item.symbol}`, innerX, y + 24 * s + idx * 32 * s);
  });

  const rightMaxW = innerX + innerW - colSplit;
  const rightMeta = [
    ["BEST MONTH", String(data.peakMonthLabel || "November")],
    ["BEST DAY", String(data.peakDayOfWeek || "Monday")],
    ["TOP ISSUER", String(data.topIssuer || "xStocks")],
    ["LEVEL", archetype.level],
  ];
  rightMeta.forEach(([k, v], idx) => {
    ctx.fillStyle = theme.cardMuted;
    ctx.font = `700 ${10.5 * s}px ${FONT_MONO}`;
    ctx.fillText(k, colSplit, y + idx * 46 * s);
    ctx.fillStyle = theme.cardText;
    const fitted = fitTextFont(ctx, v, rightMaxW, 17 * s, 11 * s, "800", FONT_SANS);
    ctx.font = `800 ${fitted}px ${FONT_SANS}`;
    ctx.fillText(v, colSplit, y + 14 * s + idx * 46 * s);
  });
  ctx.restore();

  y += 206 * s;

  // Big Right-Aligned Counters (matching 1:48 of git-wrapped.mp4!)
  const bigRows = [
    ["2026 STOCK PNL", fmtCompactUsd(data.totalStockPnlUsd, true)],
    ["EQUITY TRADES", fmtCompactInt(data.totalEquityTrades)],
    ["LONGEST STREAK", `${Number(data.longestStreakDays || 14)} DAYS`],
  ];
  bigRows.forEach(([lbl, val]) => {
    ctx.save();
    ctx.strokeStyle = theme.cardBorder;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();

    ctx.fillStyle = theme.cardMuted;
    ctx.font = `700 ${12 * s}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lbl, innerX, y + 36 * s);

    ctx.fillStyle = theme.cardText;
    ctx.font = `900 ${fitTextFont(ctx, val, innerW * 0.62, 42 * s, 24 * s)}px ${FONT_SANS}`;
    ctx.textAlign = "right";
    ctx.fillText(val, innerX + innerW, y + 36 * s);
    ctx.restore();
    y += 72 * s;
  });

  y += 12 * s;
  const matH = Math.max(54 * s, cardY + cardH - pad - 34 * s - y);
  drawActivityMatrix(ctx, data, innerX, y, innerW, matH, s, theme.isLight ? "9, 9, 11" : "200, 245, 59", theme.cardText);
  drawCardFooter(ctx, innerX, innerW, cardY, cardH, pad, s, theme);
}

/* ── TEMPLATE 3: HEADLINE EDITORIAL (1:55 in git-wrapped.mp4) ── */
function drawHeadlineTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme) {
  const s = cardW / 540;
  const pad = 26 * s;
  drawCardFrame(ctx, cardX, cardY, cardW, cardH, s, theme);

  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  let y = cardY + pad;
  const archetype = getTraderArchetype(data);
  const pnlPos = Number(data.totalStockPnlUsd || 0) >= 0;

  // Top handle + year
  drawOwlBadge(ctx, owlImg, innerX, y, 36 * s, 9 * s);
  ctx.save();
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `700 ${14 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(String(data.displayLabel || "Solana Wallet"), innerX + 46 * s, y + 18 * s);
  ctx.textAlign = "right";
  ctx.fillText("2026", innerX + innerW, y + 18 * s);
  ctx.restore();

  y += 58 * s;

  // Big editorial hero headline
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = theme.cardText;
  ctx.font = `800 ${26 * s}px ${FONT_SANS}`;
  ctx.fillText(pnlPos ? "This year I printed" : "This year I traded", innerX, y);

  const heroVal = fmtCompactUsd(data.totalStockPnlUsd, true);
  ctx.fillStyle = theme.accent;
  ctx.font = `900 ${fitTextFont(ctx, heroVal, innerW, 92 * s, 50 * s)}px ${FONT_SANS}`;
  ctx.fillText(heroVal, innerX, y + 34 * s);

  ctx.fillStyle = theme.cardText;
  ctx.font = `800 ${28 * s}px ${FONT_SANS}`;
  ctx.fillText(`across ${Number(data.distinctStocksTraded || 1)} tokenized stocks.`, innerX, y + 136 * s);
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `700 ${20 * s}px ${FONT_MONO}`;
  ctx.fillText(`${archetype.pill} · ${Number(data.winRatePct || 50)}% win rate`, innerX, y + 174 * s);
  ctx.restore();

  y += 226 * s;

  // 2x3 Highlighted Stat Chips Grid
  const gap = 12 * s;
  const boxW = (innerW - gap) / 2;
  const boxH = 84 * s;
  const boxes = [
    { lbl: "LONGEST STREAK", val: `${Number(data.longestStreakDays || 14)} days`, hi: true },
    { lbl: "EQUITY TRADES", val: fmtCompactInt(data.totalEquityTrades), hi: false },
    { lbl: "BEST MONTH", val: String(data.peakMonthLabel || "November"), hi: false },
    { lbl: "BEST DAY", val: String(data.peakDayOfWeek || "Monday"), hi: false },
    { lbl: "TOP TICKER", val: String(data.topStockSymbol || "NVDA").toUpperCase(), hi: false },
    { lbl: "POWER LEVEL", val: archetype.level.split(" ").slice(0, 2).join(" "), hi: true },
  ];

  boxes.forEach((b, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = innerX + col * (boxW + gap);
    const by = y + row * (boxH + gap);
    ctx.save();
    rrect(ctx, bx, by, boxW, boxH, 16 * s);
    ctx.fillStyle = b.hi ? theme.accent : theme.tileBg;
    ctx.fill();
    ctx.fillStyle = b.hi ? theme.accentInk : theme.cardMuted;
    ctx.font = `700 ${11 * s}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(b.lbl, bx + 15 * s, by + 13 * s);
    ctx.fillStyle = b.hi ? theme.accentInk : theme.cardText;
    ctx.font = `900 ${fitTextFont(ctx, b.val, boxW - 30 * s, 26 * s, 16 * s)}px ${FONT_SANS}`;
    ctx.fillText(b.val, bx + 15 * s, by + 40 * s);
    ctx.restore();
  });

  y += 3 * (boxH + gap) + 12 * s;
  const matH = Math.max(54 * s, cardY + cardH - pad - 34 * s - y);
  drawActivityMatrix(ctx, data, innerX, y, innerW, matH, s, theme.isLight ? "9, 9, 11" : "200, 245, 59", theme.accent);
  drawCardFooter(ctx, innerX, innerW, cardY, cardH, pad, s, theme);
}

/* ── TEMPLATE 4: PROFILE ANALYTICS CARD (2:05 in git-wrapped.mp4) ── */
function drawProfileTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme) {
  const s = cardW / 540;
  const pad = 26 * s;
  drawCardFrame(ctx, cardX, cardY, cardW, cardH, s, theme);

  const innerX = cardX + pad;
  const innerW = cardW - pad * 2;
  let y = cardY + pad;
  const archetype = getTraderArchetype(data);

  // Header
  drawOwlBadge(ctx, owlImg, innerX, y, 56 * s, 14 * s);
  ctx.save();
  ctx.fillStyle = theme.cardText;
  ctx.font = `800 ${22 * s}px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(String(data.displayLabel || "Solana Wallet"), innerX + 70 * s, y + 4 * s);
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `600 ${13 * s}px ${FONT_MONO}`;
  ctx.fillText("2026 Year in Solana Equities", innerX + 70 * s, y + 34 * s);
  ctx.restore();

  y += 74 * s;

  // Embedded Activity Matrix Banner
  const topMatH = 112 * s;
  ctx.save();
  rrect(ctx, innerX, y, innerW, topMatH, 16 * s);
  ctx.fillStyle = theme.tileBg;
  ctx.fill();
  ctx.restore();
  drawActivityMatrix(ctx, data, innerX + 12 * s, y + 12 * s, innerW - 24 * s, topMatH - 24 * s, s, theme.isLight ? "9, 9, 11" : "34, 197, 94", theme.accent);

  y += topMatH + 14 * s;
  ctx.save();
  ctx.fillStyle = theme.cardMuted;
  ctx.font = `600 ${12 * s}px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText(`${fmtCompactInt(data.totalEquityTrades)} equity trades across ${Number(data.distinctStocksTraded || 1)} tokenized stocks in 2026`, innerX, y + 8 * s);
  ctx.restore();

  y += 32 * s;

  // 2x4 Profile Metric Cards
  const gap = 12 * s;
  const boxW = (innerW - gap) / 2;
  const boxH = 98 * s;
  const metrics = [
    ["2026 STOCK PNL", fmtCompactUsd(data.totalStockPnlUsd, true)],
    ["LONGEST STREAK", `${Number(data.longestStreakDays || 14)} days`],
    ["CURRENT HOLDINGS", fmtCompactUsd(data.currentHoldingsValueUsd, false)],
    ["PEAK MONTH", String(data.peakMonthLabel || "November")],
    ["MOST ACTIVE DAY", String(data.peakDayOfWeek || "Monday")],
    ["WIN RATE", `${Number(data.winRatePct || 50)}%`],
    ["TOP TICKER", String(data.topStockSymbol || "NVDA").toUpperCase()],
    ["TRADER LEVEL", archetype.level],
  ];

  metrics.forEach(([lbl, val], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = innerX + col * (boxW + gap);
    const by = y + row * (boxH + gap);
    ctx.save();
    rrect(ctx, bx, by, boxW, boxH, 16 * s);
    ctx.fillStyle = theme.tileBg;
    ctx.fill();
    ctx.lineWidth = 1 * s;
    ctx.strokeStyle = theme.cardBorder;
    ctx.stroke();

    ctx.fillStyle = theme.cardMuted;
    ctx.font = `700 ${11 * s}px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(lbl, bx + 15 * s, by + 16 * s);

    ctx.fillStyle = idx === 0 ? theme.accent : theme.cardText;
    ctx.font = `900 ${fitTextFont(ctx, val, boxW - 30 * s, 28 * s, 16 * s)}px ${FONT_SANS}`;
    ctx.fillText(val, bx + 15 * s, by + 46 * s);
    ctx.restore();
  });

  drawCardFooter(ctx, innerX, innerW, cardY, cardH, pad, s, theme);
}

export async function renderWrappedPosterCanvas(
  data,
  { format = "square", template = "bento", themeId = "obsidian" } = {}
) {
  const spec = FORMATS[format] || FORMATS.square;
  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  const owlImg = await loadOwlLogoImage();

  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");

  // Deep obsidian outer backdrop
  ctx.fillStyle = "#08090B";
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Subtle radial glow tinted to theme shadow
  const glow = ctx.createRadialGradient(
    spec.width * 0.5,
    spec.height * 0.14,
    20,
    spec.width * 0.5,
    spec.height * 0.48,
    spec.width * 0.72
  );
  glow.addColorStop(0, theme.outline);
  glow.addColorStop(1, "rgba(8, 9, 11, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Giant outlined "2026" background numerals
  ctx.save();
  ctx.strokeStyle = theme.outline;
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

  let cardW;
  let cardH;
  if (spec.id === "story") {
    cardW = 920;
    cardH = 1480;
  } else if (spec.id === "wide") {
    cardW = 550;
    cardH = 920;
  } else {
    cardW = 540;
    cardH = 920;
  }
  const cardX = (spec.width - cardW) / 2 - 6;
  const cardY = (spec.height - cardH) / 2 - 20;

  if (template === "ticket") drawTicketTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme);
  else if (template === "headline") drawHeadlineTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme);
  else if (template === "profile") drawProfileTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme);
  else drawBentoTemplate(ctx, data, owlImg, cardX, cardY, cardW, cardH, theme);

  // Outer poster corner footer
  const marginX = 44;
  const footY = spec.height - 34;
  ctx.save();
  rrect(ctx, marginX, footY - 22, 24, 24, 6);
  ctx.fillStyle = "#F59233";
  ctx.fill();
  if (owlImg) ctx.drawImage(owlImg, marginX + 3, footY - 19, 18, 14);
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
  let selectedTemplate = "bento";
  let selectedTheme = "obsidian";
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
        <button type="button" class="wrapped-save-close" id="wrapped-save-close" aria-label="Close save image dialog"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      </div>

      <div class="wrapped-template-tabs" role="tablist" aria-label="Card templates">
        ${TEMPLATES.map(
          (t) => `
          <button type="button" class="wrapped-tpl-btn ${t.id === selectedTemplate ? "is-active" : ""}" data-wrap-tpl="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
        ).join("")}
      </div>

      <div class="wrapped-save-preview-box">
        <img id="wrapped-save-preview-img" class="wrapped-save-preview-img" alt="2026 Wrapped share card preview" />
      </div>

      <div class="wrapped-theme-swatches" role="radiogroup" aria-label="Card color theme">
        ${THEMES.map(
          (th) => `
          <button
            type="button"
            class="wrapped-swatch-btn ${th.id === selectedTheme ? "is-active" : ""}"
            data-wrap-theme="${escapeHtml(th.id)}"
            title="${escapeHtml(th.id)} theme"
            aria-label="${escapeHtml(th.id)} theme"
            style="background:${escapeHtml(th.swatch)};"
          ></button>`
        ).join("")}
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
    modal.querySelectorAll("[data-wrap-tpl]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-wrap-tpl") === selectedTemplate);
    });
    modal.querySelectorAll("[data-wrap-theme]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-wrap-theme") === selectedTheme);
    });
    const canvas = await renderWrappedPosterCanvas(data, {
      format: selectedFormat,
      template: selectedTemplate,
      themeId: selectedTheme,
    });
    lastCanvas = canvas;
    if (previewImg) previewImg.src = canvas.toDataURL("image/png");
  };

  modal.querySelectorAll("[data-wrap-tpl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedTemplate = btn.getAttribute("data-wrap-tpl") || "bento";
      refreshPreview();
    });
  });

  modal.querySelectorAll("[data-wrap-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedTheme = btn.getAttribute("data-wrap-theme") || "obsidian";
      refreshPreview();
    });
  });

  modal.querySelectorAll("[data-wrap-fmt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedFormat = btn.getAttribute("data-wrap-fmt") || "square";
      refreshPreview();
    });
  });

  dlBtn?.addEventListener("click", async () => {
    const canvas =
      lastCanvas ||
      (await renderWrappedPosterCanvas(data, {
        format: selectedFormat,
        template: selectedTemplate,
        themeId: selectedTheme,
      }));
    const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]+/gi, "").slice(0, 18) || "wallet";
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `deepsight-2026-wrapped-${slug}-${selectedTemplate}-${selectedFormat}.png`;
    a.click();
    const prev = dlBtn.textContent;
    dlBtn.textContent = "Downloaded PNG ✓";
    setTimeout(() => {
      dlBtn.textContent = prev;
    }, 1500);
  });

  copyBtn?.addEventListener("click", async () => {
    const canvas =
      lastCanvas ||
      (await renderWrappedPosterCanvas(data, {
        format: selectedFormat,
        template: selectedTemplate,
        themeId: selectedTheme,
      }));
    const prev = copyBtn.textContent;
    try {
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (blob && navigator.clipboard && typeof window.ClipboardItem === "function") {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        copyBtn.textContent = "Copied image to clipboard ✓";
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
