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
  const grad = ctx.createLinearGradient(0, y, W, y);
  grad.addColorStop(0, "#f59233");
  grad.addColorStop(1, "#e06d1b");
  ctx.fillStyle = grad;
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
 * Generates & downloads a 1200x630 PNG snapshot of the 100-RWA Squarified Treemap Heatmap.
 */
export function downloadTreemapShareCardPng({ items, tierLabel, timeframeLabel, getChangePct, getWeight }) {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0b0d11";
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = "#f5f6f8";
  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "top";
  ctx.fillText("Solana Tokenized Equities Heatmap", 36, 22);

  ctx.textAlign = "right";
  ctx.fillStyle = "#f7a64b";
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const dateStr = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  ctx.fillText(`${tierLabel} · ${timeframeLabel} · ${dateStr}`, W - 36, 30);
  ctx.textAlign = "left";

  // Treemap box
  const mapX = 36;
  const mapY = 74;
  const mapW = W - 72;
  const mapH = H - 74 - 74 - 16;

  const weightedItems = (Array.isArray(items) ? items : []).map((it) => ({
    ...it,
    weight: typeof getWeight === "function" ? getWeight(it) : Number(it?.weight || 1),
  }));
  const rects = computeSquarifiedTreemap(weightedItems, mapW, mapH);
  for (const r of rects) {
    const it = r.item;
    const pct = Number(getChangePct ? getChangePct(it) : 0) || 0;
    const x = mapX + (r.leftPct / 100) * mapW + 1;
    const y = mapY + (r.topPct / 100) * mapH + 1;
    const w = Math.max(2, (r.widthPct / 100) * mapW - 2);
    const h = Math.max(2, (r.heightPct / 100) * mapH - 2);

    let bg = "#1c232d";
    let stroke = "#94a3b8";
    if (pct > 0.15) {
      bg = pct >= 3 ? "#0c5e3a" : "#0e432c";
      stroke = "#34d399";
    } else if (pct < -0.15) {
      bg = pct <= -3 ? "#7b1d28" : "#531922";
      stroke = "#fb7185";
    }

    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);

    if (w > 54 && h > 40) {
      ctx.fillStyle = "#f8fafc";
      ctx.font = `800 ${w > 160 ? 22 : w > 95 ? 16 : 12}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillText(String(it.symbol || ""), x + 8, y + 8);

      const pctTxt = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
      ctx.fillStyle = pct >= 0 ? "#6ee7b7" : "#fda4af";
      ctx.font = `700 ${w > 160 ? 16 : 12}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.fillText(pctTxt, x + 8, y + (w > 160 ? 36 : 28));
    }

    // Mini sparkline if tile is tall enough
    if (w > 80 && h > 78 && Array.isArray(it.sparkline7d) && it.sparkline7d.length >= 2) {
      const pts = it.sparkline7d;
      const min = Math.min(...pts);
      const max = Math.max(...pts);
      const span = max - min || 1;
      const sx = x + 8;
      const sw = w - 16;
      const sy = y + h - 34;
      const sh = 24;
      ctx.beginPath();
      pts.forEach((v, idx) => {
        const px = sx + (idx / (pts.length - 1)) * sw;
        const py = sy + sh - ((v - min) / span) * sh;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  drawBrandFooter(ctx, W, H);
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

  const glow = ctx.createRadialGradient(W - 140, 80, 10, W - 140, 80, 440);
  glow.addColorStop(0, "rgba(245, 146, 51, 0.18)");
  glow.addColorStop(1, "rgba(245, 146, 51, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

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

  // Risk Grade Pill (top right)
  const grade = audit.riskScorecard?.grade || "—";
  const score = audit.riskScorecard?.score ?? null;
  const gradeColor =
    grade === "A" || grade === "B" ? "#22c55e" : grade === "C" ? "#f59233" : "#ef4444";

  roundRect(ctx, W - 268, 38, 220, 74, 18);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fill();
  ctx.strokeStyle = gradeColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = gradeColor;
  ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(`Grade ${grade}`, W - 248, 52);

  if (score !== null) {
    ctx.fillStyle = "#9aa1ad";
    ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(`${score}/100`, W - 64, 68);
  }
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
