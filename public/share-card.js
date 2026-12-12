/**
 * Zero-dependency 1200x630 X/Twitter-ready PNG Share Card generator for DeepSight Equities.
 */

import { computeSquarifiedTreemap } from "./treemap.js";

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fmtUsdShort(n) {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

function triggerDownload(canvas, filename) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function drawBrandFooter(ctx, W, H) {
  const barH = 74;
  const y = H - barH;
  ctx.fillStyle = "#f59233";
  ctx.fillRect(0, y, W, barH);

  // Left wordmark
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("DeepSight", 44, y + barH / 2);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("SOLANA EQUITIES TERMINAL", 214, y + barH / 2 + 1);

  // Right attribution
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("deepsight.incepture.dev", W - 44, y + barH / 2 - 10);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Data by CoinGecko API", W - 44, y + barH / 2 + 13);
  ctx.textAlign = "left";
}

/**
 * Generates & downloads a 1200x630 PNG share card for any Stock Detail page.
 */
function wrapCanvasLines(ctx, text, maxWidth) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export function downloadStockShareCardPng(ev) {
  const W = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");

  // Pre-measure full wrapped signal text so it is NEVER cut off (extend PNG height as needed)
  const headline = String(ev.insightHeadline || "");
  ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const signalLines = wrapCanvasLines(ctx, headline, W - 140);
  const signalLineH = 28;
  const insY = 318;
  const insBoxH = Math.max(84, 54 + signalLines.length * signalLineH);
  const wrapY = insY + insBoxH + 26;
  const footerBarH = 74;
  const H = Math.max(630, wrapY + 24 + 72 + 28 + footerBarH);
  canvas.height = H;

  // Clean uniform dark terminal canvas background (no top-right orange gradient)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b0d11");
  bg.addColorStop(1, "#12151c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = "#f5f6f8";
  ctx.font = '800 54px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "top";
  ctx.fillText(ev.underlyingSymbol || "STOCK", 48, 42);

  const symW = ctx.measureText(ev.underlyingSymbol || "STOCK").width;
  ctx.fillStyle = "#9aa1ad";
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(ev.underlyingName || "", 48 + symW + 18, 62);

  // Right price & date
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const median = Number(ev.lens3?.parity?.medianPriceUsd || 0);
  ctx.fillText(median > 0 ? `$${median.toFixed(2)}` : "N/A", W - 48, 44);

  const dateStr = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  ctx.fillStyle = "#8b909a";
  ctx.font = '500 16px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`Solana Tokenized Equity Microstructure · ${dateStr}`, W - 48, 96);
  ctx.textAlign = "left";

  // 4 KPI cards
  const spreadBps = ev.lens3?.parity?.maxSpreadBps ?? 0;
  const driftBps = ev.lens3?.parity?.offHoursDriftBps ?? 0;
  const smFlow = ev.lens1?.smartMoneyNetFlowUsd ?? 0;
  const reserveUsd = ev.lens3?.totalSolanaReserveUsd ?? 0;

  const kpis = [
    {
      label: "CROSS-ISSUER SPREAD",
      val: `${spreadBps} bps`,
      sub: `${(ev.wrappers || []).length} Solana wrapper(s)`,
      color: spreadBps >= 100 ? "#f0565c" : spreadBps >= 40 ? "#f59233" : "#22c58b",
    },
    {
      label: "OFF-HOURS DRIFT",
      val: `${driftBps >= 0 ? "+" : ""}${driftBps} bps`,
      sub: `${ev.lens2?.offHoursVolumeSharePct ?? 0}% off-hours flow`,
      color: driftBps >= 0 ? "#22c58b" : "#f0565c",
    },
    {
      label: "SMART-MONEY NET FLOW",
      val: `${smFlow >= 0 ? "+" : "-"}${fmtUsdShort(Math.abs(smFlow))}`,
      sub: `${ev.lens1?.smartMoneyWalletCount ?? 0} profitable wallets`,
      color: smFlow >= 0 ? "#22c58b" : "#f0565c",
    },
    {
      label: "SOLANA DEX RESERVES",
      val: fmtUsdShort(reserveUsd),
      sub: `${ev.lens3?.stockQuotedPoolCount ?? 0} stock-quoted pools`,
      color: "#f5f6f8",
    },
  ];

  const cardY = 148;
  const cardW = 262;
  const cardH = 144;
  const gap = 18;
  kpis.forEach((k, idx) => {
    const x = 48 + idx * (cardW + gap);
    roundRect(ctx, x, cardY, cardW, cardH, 16);
    ctx.fillStyle = "#161920";
    ctx.fill();
    ctx.strokeStyle = "#262a33";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#8b909a";
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(k.label, x + 20, cardY + 22);

    ctx.fillStyle = k.color;
    ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(k.val, x + 20, cardY + 52);

    ctx.fillStyle = "#9aa1ad";
    ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(k.sub, x + 20, cardY + 104);
  });

  // Headline insight box (dynamically sized to fit complete signal text)
  roundRect(ctx, 48, insY, W - 96, insBoxH, 16);
  ctx.fillStyle = "rgba(245, 146, 51, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 146, 51, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#f7a64b";
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("MICROSTRUCTURE SIGNAL", 70, insY + 16);

  ctx.fillStyle = "#f5f6f8";
  ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  signalLines.forEach((line, idx) => {
    ctx.fillText(line, 70, insY + 42 + idx * signalLineH);
  });

  // Competing wrappers strip
  ctx.fillStyle = "#8b909a";
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("COMPETING SOLANA WRAPPERS", 48, wrapY);

  const wrappers = (ev.wrappers || []).slice(0, 4);
  wrappers.forEach((w, i) => {
    const wx = 48 + i * 280;
    const wy = wrapY + 24;
    roundRect(ctx, wx, wy, 264, 72, 12);
    ctx.fillStyle = "#161920";
    ctx.fill();
    ctx.strokeStyle = "#262a33";
    ctx.stroke();

    ctx.fillStyle = "#f5f6f8";
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(w.tokenSymbol || "WRAP", wx + 16, wy + 14);

    ctx.textAlign = "right";
    ctx.fillStyle = "#22c58b";
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(w.priceUsd ? `$${Number(w.priceUsd).toFixed(2)}` : "—", wx + 248, wy + 14);
    ctx.textAlign = "left";

    ctx.fillStyle = "#8b909a";
    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(`${w.issuer || "Issuer"} · Vol ${fmtUsdShort(w.volume24hUsd || 0)}`, wx + 16, wy + 44);
  });

  drawBrandFooter(ctx, W, H);
  triggerDownload(canvas, `deepsight-${String(ev.underlyingSymbol || "stock").toLowerCase()}-card.png`);
}

/**
 * Loads a token icon via same-origin /api/img-proxy (avoiding canvas CORS taint) with fast timeout.
 */
function loadProxiedIcon(rawUrl, timeoutMs = 2400) {
  return new Promise((resolve) => {
    const s = String(rawUrl || "").trim();
    if (!s || (!s.startsWith("https://") && !s.startsWith("/"))) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 ? img : null);
    img.onerror = () => finish(null);
    img.src = s.startsWith("https://") ? `/api/img-proxy?url=${encodeURIComponent(s)}` : s;
  });
}

function fmtTilePrice(price) {
  const n = Number(price || 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

/**
 * Generates & downloads a 1920x1080 (16:9 HD) media-grade PNG snapshot of the RWA Squarified Treemap Heatmap,
 * carrying every live detail: token icons, rank badges, price, market cap, % change, 7d sparklines, and legend.
 */
export async function downloadTreemapShareCardPng({
  items,
  tierLabel,
  timeframeLabel,
  sizeLabel = "Market Cap",
  rankOffset = 0,
  totalMcapUsd = 0,
  totalVolUsd = 0,
  breadthPct = null,
  getChangePct,
  getWeight,
}) {
  const W = 1920;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const list = Array.isArray(items) ? items : [];
  // Preload all icons concurrently via same-origin proxy
  const iconImages = await Promise.all(list.map((it) => loadProxiedIcon(it?.image)));
  const iconMap = new Map();
  list.forEach((it, idx) => {
    if (iconImages[idx]) iconMap.set(it, iconImages[idx]);
  });

  // Background
  ctx.fillStyle = "#0b0d11";
  ctx.fillRect(0, 0, W, H);

  // Header bar
  const padX = 36;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = "#f5f6f8";
  ctx.font = '700 34px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Solana Tokenized Equities Heatmap", padX, 20);

  const dateStr = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  ctx.fillStyle = "#9aa1ad";
  ctx.font = '500 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`${tierLabel} · ${timeframeLabel} Performance · Sized by ${sizeLabel} · ${dateStr}`, padX, 60);

  // Right-side summary KPI pills in header
  const headerPills = [];
  if (totalMcapUsd > 0) headerPills.push({ k: "MCap", v: fmtUsdShort(totalMcapUsd), c: "#f5f6f8" });
  if (totalVolUsd > 0) headerPills.push({ k: "24h Vol", v: fmtUsdShort(totalVolUsd), c: "#f5f6f8" });
  if (breadthPct !== null && Number.isFinite(breadthPct)) {
    headerPills.push({ k: "Breadth", v: `${Math.round(breadthPct)}% Adv`, c: breadthPct >= 50 ? "#34d399" : "#fb7185" });
  }
  let pillRightX = W - padX;
  for (let i = headerPills.length - 1; i >= 0; i--) {
    const p = headerPills[i];
    ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    const kw = ctx.measureText(p.k).width;
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    const vw = ctx.measureText(p.v).width;
    const pw = Math.round(kw + vw + 38);
    const px = pillRightX - pw;
    const py = 26;
    roundRect(ctx, px, py, pw, 40, 10);
    ctx.fillStyle = "#141820";
    ctx.fill();
    ctx.strokeStyle = "#262b35";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#8b909a";
    ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(p.k, px + 14, py + 11);

    ctx.fillStyle = p.c;
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(p.v, px + 14 + kw + 10, py + 10);

    pillRightX = px - 12;
  }

  // Treemap container
  const mapX = padX;
  const mapY = 96;
  const mapW = W - padX * 2;
  const mapH = 856;

  // Container frame
  roundRect(ctx, mapX - 2, mapY - 2, mapW + 4, mapH + 4, 14);
  ctx.fillStyle = "#0e1117";
  ctx.fill();
  ctx.strokeStyle = "#1f2530";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const weightedItems = list.map((it, idx) => ({
    ...it,
    __rank: rankOffset + idx + 1,
    __orig: it,
    weight: typeof getWeight === "function" ? getWeight(it) : Number(it?.weight || 1),
  }));
  const rects = computeSquarifiedTreemap(weightedItems, mapW, mapH);

  for (const r of rects) {
    const it = r.item;
    const rank = it.__rank || 1;
    const pct = Number(getChangePct ? getChangePct(it) : 0) || 0;
    const gap = 3;
    const x = mapX + (r.leftPct / 100) * mapW + gap / 2;
    const y = mapY + (r.topPct / 100) * mapH + gap / 2;
    const w = Math.max(4, (r.widthPct / 100) * mapW - gap);
    const h = Math.max(4, (r.heightPct / 100) * mapH - gap);

    let bg = "#1c232d";
    let stroke = "#94a3b8";
    let pctColor = "#cbd5e1";
    if (pct > 0.15) {
      bg = pct >= 4 ? "#0c5e3a" : pct >= 1.5 ? "#0d4d32" : "#0e3f2b";
      stroke = "#34d399";
      pctColor = "#6ee7b7";
    } else if (pct < -0.15) {
      bg = pct <= -4 ? "#7b1d28" : pct <= -1.5 ? "#611b24" : "#4b1821";
      stroke = "#fb7185";
      pctColor = "#fda4af";
    }

    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();

    const pad = w > 240 ? 18 : w > 140 ? 14 : 10;
    const isLarge = w >= 260 && h >= 180;
    const isMed = w >= 150 && h >= 110;
    const iconSize = isLarge ? 30 : isMed ? 24 : w >= 100 ? 18 : 0;

    // Top row: Icon + Symbol on left, Rank badge on right
    if (w >= 72 && h >= 52) {
      let textX = x + pad;
      const topY = y + pad;

      if (iconSize > 0) {
        const loadedIcon = iconMap.get(it.__orig);
        const cx = x + pad + iconSize / 2;
        const cy = topY + iconSize / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, iconSize / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fill();
        ctx.clip();
        if (loadedIcon) {
          ctx.drawImage(loadedIcon, x + pad, topY, iconSize, iconSize);
        } else {
          ctx.fillStyle = "#e2e8f0";
          ctx.font = `700 ${Math.round(iconSize * 0.46)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(it.symbol || "?").slice(0, 2).toUpperCase(), cx, cy + 1);
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
        }
        ctx.restore();
        textX = x + pad + iconSize + (isLarge ? 10 : 8);
      }

      const symFont = isLarge ? 26 : isMed ? 20 : w >= 105 ? 16 : 13;
      ctx.fillStyle = "#f8fafc";
      ctx.font = `700 ${symFont}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      const symY = iconSize > 0 ? topY + Math.max(0, Math.round((iconSize - symFont) / 2)) : topY;
      ctx.fillText(String(it.symbol || ""), textX, symY);

      // Rank badge (top-right, matching live UI colors: 1 gold, 2 pink, 3 orange, #4+ slate)
      if (w >= 110) {
        const rankTxt = rank <= 3 ? String(rank) : `#${rank}`;
        const rankColor =
          rank === 1 ? "#facc15" : rank === 2 ? "#f472b6" : rank === 3 ? "#fb923c" : "rgba(226,232,240,0.68)";
        ctx.fillStyle = rankColor;
        ctx.font = `${rank <= 3 ? "700" : "600"} ${isLarge ? 20 : 15}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
        ctx.textAlign = "right";
        ctx.fillText(rankTxt, x + w - pad, symY + 1);
        ctx.textAlign = "left";
      }

      // Percentage change
      const pctFont = isLarge ? 21 : isMed ? 17 : 13;
      const pctY = topY + Math.max(iconSize, symFont) + (isLarge ? 10 : 6);
      ctx.fillStyle = pctColor;
      ctx.font = `700 ${pctFont}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillText(`${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`, x + pad, pctY);

      // Price · Market Cap line
      if (h >= 96 && w >= 115) {
        const priceStr = fmtTilePrice(it.currentPriceUsd);
        const mcapStr = it.marketCapUsd > 0 ? fmtUsdShort(it.marketCapUsd) : "";
        const metaStr =
          w >= 210 && priceStr && mcapStr
            ? `${priceStr} · ${mcapStr}`
            : mcapStr || priceStr;
        if (metaStr) {
          const metaFont = isLarge ? 16 : isMed ? 14 : 12;
          const metaY = pctY + pctFont + 6;
          ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
          ctx.font = `500 ${metaFont}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
          ctx.fillText(metaStr, x + pad, metaY);
        }
      }
    }

    // 7-day sparkline along the bottom of every tile
    if (w >= 90 && h >= 100 && Array.isArray(it.sparkline7d) && it.sparkline7d.length >= 2) {
      const pts = it.sparkline7d;
      const min = Math.min(...pts);
      const max = Math.max(...pts);
      const span = max - min || 1;
      const sx = x + pad;
      const sw = w - pad * 2;
      const sh = Math.min(isLarge ? 68 : isMed ? 48 : 30, Math.max(20, Math.round(h * 0.24)));
      const sy = y + h - pad - sh;

      ctx.beginPath();
      pts.forEach((v, idx) => {
        const px = sx + (idx / (pts.length - 1)) * sw;
        const py = sy + sh - ((v - min) / span) * sh;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isLarge ? 2.4 : 1.9;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
    }

    ctx.restore();
  }

  // Legend row below treemap
  const legY = mapY + mapH + 16;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = "#8b909a";
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`Tile area = ${sizeLabel} · Color = ${timeframeLabel} performance · Sparkline = 7d trend`, padX, legY);

  // Color scale swatches on right of legend row
  const swatches = ["#7b1d28", "#4b1821", "#1c232d", "#0e3f2b", "#0c5e3a"];
  ctx.textAlign = "right";
  ctx.fillStyle = "#8b909a";
  ctx.fillText("+5%+", W - padX, legY);
  let swX = W - padX - 46;
  for (let i = swatches.length - 1; i >= 0; i--) {
    swX -= 22;
    roundRect(ctx, swX, legY + 2, 18, 13, 3);
    ctx.fillStyle = swatches[i];
    ctx.fill();
  }
  ctx.fillStyle = "#8b909a";
  ctx.fillText("-5%+", swX - 8, legY);
  ctx.textAlign = "left";

  // Media-grade DeepSight footer bar
  const footerH = 74;
  const footerY = H - footerH;
  ctx.fillStyle = "#f59233";
  ctx.fillRect(0, footerY, W, footerH);

  ctx.fillStyle = "#111318";
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText("DeepSight", padX, footerY + footerH / 2);

  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Solana Tokenized Equities Terminal", padX + 154, footerY + footerH / 2 + 1);

  ctx.textAlign = "right";
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("deepsight.incepture.dev", W - padX, footerY + 26);

  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Data by CoinGecko API", W - padX, footerY + 52);
  ctx.textAlign = "left";

  triggerDownload(canvas, `deepsight-rwa-heatmap-${timeframeLabel.toLowerCase()}.png`);
}

/**
 * Generates & downloads a 1200x630 PNG Share Card for the audited Solana Equity Wallet.
 */
export function downloadWalletAuditShareCardPng(audit) {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b0d11");
  bg.addColorStop(1, "#12151c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Clean dark background (zero orange radial gradient/glow)

  const walletAddr = String(audit.walletAddress || "");
  const displayWallet =
    audit.resolvedDomain ||
    (walletAddr.length > 10 ? `${walletAddr.slice(0, 6)}…${walletAddr.slice(-4)}` : walletAddr || "Solana Wallet");

  ctx.fillStyle = "#f5f6f8";
  ctx.font = '800 42px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText("Wallet Equity Audit", 48, 38);

  ctx.fillStyle = "#9aa1ad";
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(displayWallet, 48, 88);

  // Risk Grade Pill (top right) — dynamically sized so Grade and score never overlap
  const grade = audit.riskScorecard?.grade || "N/A";
  const score = audit.riskScorecard?.score ?? null;
  const isUngraded = grade === "N/A" || score === null;
  const gradeColor = isUngraded
    ? "#9aa1ad"
    : grade === "A" || grade === "B"
      ? "#22c55e"
      : grade === "C"
        ? "#f59233"
        : "#ef4444";
  const gradeLabel = isUngraded ? "Unscored" : `Grade ${grade}`;
  const scoreLabel = isUngraded ? "No equity" : `${score}/100`;

  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const gradeW = ctx.measureText(gradeLabel).width;
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const scoreW = ctx.measureText(scoreLabel).width;
  const pillH = 74;
  const pillY = 38;
  const pillW = Math.max(256, Math.ceil(gradeW + scoreW + 68));
  const pillX = W - 48 - pillW;

  roundRect(ctx, pillX, pillY, pillW, pillH, 18);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fill();
  ctx.strokeStyle = gradeColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.fillStyle = gradeColor;
  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(gradeLabel, pillX + 22, pillY + pillH / 2);

  ctx.fillStyle = "#9aa1ad";
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = "right";
  ctx.fillText(scoreLabel, pillX + pillW - 22, pillY + pillH / 2 + 1);
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  // 4 KPI Cards
  const eqPnl = Number(audit.equityTotalPnlUsd || 0);
  const topIssuer = audit.issuerConcentration?.[0];
  const kpis = [
    {
      label: "TOKENIZED EQUITY VALUE",
      value: fmtUsdShort(audit.totalEquityValueUsd || 0),
      sub: `${(audit.holdings || []).length} position(s)`,
      color: "#f5f6f8",
    },
    {
      label: "EQUITY-ONLY PNL",
      value: `${eqPnl >= 0 ? "+" : ""}${fmtUsdShort(eqPnl)}`,
      sub: "Realized + Unrealized",
      color: eqPnl >= 0 ? "#22c55e" : "#ef4444",
    },
    {
      label: "TOP ISSUER SHARE",
      value: topIssuer ? `${topIssuer.sharePct}%` : "0%",
      sub: topIssuer ? `${topIssuer.issuer} (HHI ${audit.riskScorecard?.hhi ?? "—"})` : "None",
      color: (topIssuer?.sharePct || 0) >= 70 ? "#f59233" : "#f5f6f8",
    },
    {
      label: "ACTIVE WARNINGS",
      value: String(audit.activeWarningCount ?? (audit.holdings || []).filter((h) => h.warning).length),
      sub: "Depeg / Slippage / LP flags",
      color: (audit.activeWarningCount || 0) > 0 ? "#ef4444" : "#22c55e",
    },
  ];

  const cardW = 262;
  const cardGap = 18;
  kpis.forEach((k, i) => {
    const x = 48 + i * (cardW + cardGap);
    const y = 136;
    roundRect(ctx, x, y, cardW, 118, 16);
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#8b909a";
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(k.label, x + 18, y + 18);

    ctx.fillStyle = k.color;
    ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(k.value, x + 18, y + 44);

    ctx.fillStyle = "#9aa1ad";
    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(k.sub.slice(0, 30), x + 18, y + 86);
  });

  // Top Audited Holdings Card
  roundRect(ctx, 48, 274, W - 96, 256, 18);
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#f5f6f8";
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Top Audited Tokenized Equities", 72, 294);

  const topHoldings = (audit.holdings || []).slice(0, 4);
  if (topHoldings.length === 0) {
    ctx.fillStyle = "#8b909a";
    ctx.font = '500 16px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText("No Solana tokenized equities detected in this wallet.", 72, 344);
  } else {
    topHoldings.forEach((h, idx) => {
      const ry = 334 + idx * 46;
      ctx.fillStyle = "#f5f6f8";
      ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(`${h.tokenSymbol} (${h.underlyingSymbol})`, 72, ry);

      ctx.fillStyle = "#9aa1ad";
      ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(String(h.issuer || "").slice(0, 24), 310, ry + 2);

      ctx.fillStyle = "#ffffff";
      ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.textAlign = "right";
      ctx.fillText(fmtUsdShort(h.valueUsd || 0), 690, ry);

      const hPnl = Number(h.realizedPnlUsd || 0) + Number(h.unrealizedPnlUsd || 0);
      ctx.fillStyle = hPnl >= 0 ? "#22c55e" : "#ef4444";
      ctx.fillText(`${hPnl >= 0 ? "+" : ""}${fmtUsdShort(hPnl)} PnL`, 910, ry);

      const impact = h.estimatedExitImpactBps != null ? `~${h.estimatedExitImpactBps} bps exit` : `${h.wrapperSpreadBps || 0} bps spread`;
      ctx.fillStyle = (h.estimatedExitImpactBps || 0) >= 100 ? "#ef4444" : "#9aa1ad";
      ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(impact, W - 72, ry + 2);
      ctx.textAlign = "left";
    });
  }

  drawBrandFooter(ctx, W, H);
  triggerDownload(canvas, `deepsight-wallet-audit-${displayWallet.replace(/[^a-z0-9._-]/gi, "_")}.png`);
}
