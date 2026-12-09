/**
 * Zero-dependency FOMO-style 2026 Solana Stock Trading Wrapped Canvas Video Engine.
 * Renders a 10.5-second 60fps portrait (720x900) animation with:
 * - Animated weekly 2026 PnL curve + live floating right-axis value badge
 * - Smooth pop-up stock buy callouts rising from the graph line and fading to opacity 0
 * - Live ticking 2026 PnL & % return card
 * - Final 3-column summary reveal (Invested, Current Stock Worth, First Buy / Top Stock)
 * - Native MediaRecorder client-side video export (.mp4 / .webm) + final-frame PNG download
 */

const CANVAS_W = 720;
const CANVAS_H = 900;
const DURATION_MS = 10_500;
const CURVE_END_MS = 8_200; // Curve completes at 8.2s, final 2.3s reveals & holds end summary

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

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t) {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function fmtSignedUsd(n, decimals = 2) {
  const v = Number(n) || 0;
  const sign = v >= 0 ? "+" : "-";
  const abs = Math.abs(v);
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function fmtCompactUsd(n, signed = false) {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : signed ? "+" : "";
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function hashHue(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
}

/**
 * Draws a single frame of the 2026 Solana Stock Trading Wrapped video at elapsed time `elapsedMs`.
 */
export function renderWrappedFrame(ctx, data, elapsedMs) {
  const W = CANVAS_W;
  const H = CANVAS_H;
  const curve = Array.isArray(data.weeklyCurve) && data.weeklyCurve.length >= 2
    ? data.weeklyCurve
    : [
        { weekIndex: 0, label: "Jan 1", cumulativePnlUsd: 0, portfolioValueUsd: 0, pctReturn: 0 },
        { weekIndex: 1, label: "Dec 9", cumulativePnlUsd: data.totalStockPnlUsd || 0, portfolioValueUsd: data.currentHoldingsValueUsd || 0, pctReturn: data.totalStockPnlPct || 0 },
      ];

  const tCurve = Math.max(0, Math.min(1, elapsedMs / CURVE_END_MS));
  const progressFloat = tCurve * (curve.length - 1);
  const idxFloor = Math.floor(progressFloat);
  const idxCeil = Math.min(curve.length - 1, idxFloor + 1);
  const frac = progressFloat - idxFloor;

  const curPnl =
    curve[idxFloor].cumulativePnlUsd +
    (curve[idxCeil].cumulativePnlUsd - curve[idxFloor].cumulativePnlUsd) * frac;
  const curPct =
    curve[idxFloor].pctReturn +
    (curve[idxCeil].pctReturn - curve[idxFloor].pctReturn) * frac;
  const curDateLabel = curve[Math.min(curve.length - 1, Math.round(progressFloat))].label;

  const isPositive = curPnl >= 0;
  const lineColor = isPositive ? "#22c58b" : "#f0565c";
  const lineGlow = isPositive ? "rgba(34, 197, 139, 0.28)" : "rgba(240, 86, 92, 0.28)";

  // 1. Deep dark background (matching FOMO dark aesthetic)
  ctx.fillStyle = "#08090c";
  ctx.fillRect(0, 0, W, H);

  // Subtle radial ambient glow
  const amb = ctx.createRadialGradient(W * 0.5, 290, 20, W * 0.5, 290, 380);
  amb.addColorStop(0, isPositive ? "rgba(34, 197, 139, 0.09)" : "rgba(240, 86, 92, 0.09)");
  amb.addColorStop(1, "rgba(8, 9, 12, 0)");
  ctx.fillStyle = amb;
  ctx.fillRect(0, 0, W, H);

  // 2. Top Header Bar (y: 0..104)
  // Avatar circle
  const avX = 34;
  const avY = 30;
  const avR = 26;
  const avGrad = ctx.createLinearGradient(avX, avY, avX + avR * 2, avY + avR * 2);
  avGrad.addColorStop(0, "#f59233");
  avGrad.addColorStop(1, "#f7a64b");
  ctx.beginPath();
  ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2);
  ctx.fillStyle = avGrad;
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const initials = String(data.displayLabel || "DS").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "DS";
  ctx.fillText(initials, avX + avR, avY + avR + 1);

  // Handle + status pill
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(data.displayLabel || "Solana Wallet", 98, 28);

  // Status badge pill
  const pillText = data.isDemo ? "2026 WRAPPED · DEMO" : "2026 WRAPPED";
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const pillW = ctx.measureText(pillText).width + 20;
  roundRect(ctx, 98, 60, pillW, 24, 7);
  ctx.fillStyle = "rgba(245, 146, 51, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 146, 51, 0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#f7a64b";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, 108, 72);

  // Right top: running date + live worth
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#8b909a";
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`${curDateLabel}, 2026`, W - 34, 30);

  ctx.fillStyle = "#f5f6f8";
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`Holdings ${fmtCompactUsd(data.currentHoldingsValueUsd || 0)}`, W - 34, 56);
  ctx.textAlign = "left";

  // 3. Chart Area (y: 120..492)
  const chartX = 36;
  const chartY = 128;
  const chartW = W - 152; // leave room on right for Y-axis + live pill
  const chartH = 342;

  // Dynamic Y bounds based on visible slice so the chart scales smoothly like FOMO!
  const visibleCount = Math.max(2, idxCeil + 1);
  let minVal = 0;
  let maxVal = 0;
  for (let i = 0; i < visibleCount; i++) {
    const v = curve[i].cumulativePnlUsd;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  if (curPnl < minVal) minVal = curPnl;
  if (curPnl > maxVal) maxVal = curPnl;
  const rawSpan = Math.max(500, maxVal - minVal);
  const yMin = minVal - rawSpan * 0.18;
  const yMax = maxVal + rawSpan * 0.24;
  const ySpan = yMax - yMin || 1;

  const mapX = (iFloat) => chartX + (iFloat / Math.max(1, curve.length - 1)) * chartW;
  const mapY = (val) => chartY + chartH - ((val - yMin) / ySpan) * chartH;

  // Horizontal gridlines & right Y-axis labels
  ctx.lineWidth = 1;
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "middle";
  for (let g = 0; g <= 3; g++) {
    const fracG = g / 3;
    const valG = yMin + (1 - fracG) * ySpan;
    const gy = chartY + fracG * chartH;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.moveTo(chartX, gy);
    ctx.lineTo(chartX + chartW, gy);
    ctx.stroke();

    ctx.fillStyle = "#6c727f";
    ctx.textAlign = "left";
    ctx.fillText(fmtCompactUsd(valG, true), chartX + chartW + 14, gy);
  }

  // Zero baseline (dashed)
  if (yMin < 0 && yMax > 0) {
    const zeroY = mapY(0);
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.moveTo(chartX, zeroY);
    ctx.lineTo(chartX + chartW, zeroY);
    ctx.stroke();
    ctx.restore();
  }

  // Area gradient under the active curve
  const tipX = mapX(progressFloat);
  const tipY = mapY(curPnl);

  ctx.beginPath();
  ctx.moveTo(mapX(0), mapY(curve[0].cumulativePnlUsd));
  for (let i = 1; i <= idxFloor; i++) {
    ctx.lineTo(mapX(i), mapY(curve[i].cumulativePnlUsd));
  }
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(tipX, chartY + chartH);
  ctx.lineTo(mapX(0), chartY + chartH);
  ctx.closePath();

  const areaGrad = ctx.createLinearGradient(0, chartY, 0, chartY + chartH);
  areaGrad.addColorStop(0, lineGlow);
  areaGrad.addColorStop(1, "rgba(8, 9, 12, 0)");
  ctx.fillStyle = areaGrad;
  ctx.fill();

  // Main glowing equity line
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(mapX(0), mapY(curve[0].cumulativePnlUsd));
  for (let i = 1; i <= idxFloor; i++) {
    ctx.lineTo(mapX(i), mapY(curve[i].cumulativePnlUsd));
  }
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = lineColor;
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.restore();

  // Glowing live dot at tip
  ctx.beginPath();
  ctx.arc(tipX, tipY, 6, 0, Math.PI * 2);
  ctx.fillStyle = lineColor;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(tipX, tipY, 11, 0, Math.PI * 2);
  ctx.fillStyle = lineGlow;
  ctx.fill();

  // Live floating right-axis value pill (FOMO signature)
  const liveTagText = fmtCompactUsd(curPnl, true);
  ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const tagW = Math.max(88, ctx.measureText(liveTagText).width + 20);
  const tagH = 30;
  const tagX = chartX + chartW + 10;
  const tagY = Math.max(chartY, Math.min(chartY + chartH - tagH, tipY - tagH / 2));
  roundRect(ctx, tagX, tagY, tagW, tagH, 8);
  ctx.fillStyle = lineColor;
  ctx.fill();
  ctx.fillStyle = "#08090c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(liveTagText, tagX + tagW / 2, tagY + tagH / 2 + 1);
  ctx.textAlign = "left";

  // X-axis date ticks
  ctx.fillStyle = "#6c727f";
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "top";
  const xTicks = [0, Math.floor(curve.length * 0.33), Math.floor(curve.length * 0.66), curve.length - 1];
  xTicks.forEach((ti) => {
    const pt = curve[ti];
    if (!pt) return;
    ctx.textAlign = ti === 0 ? "left" : ti === curve.length - 1 ? "right" : "center";
    ctx.fillText(pt.label, mapX(ti), chartY + chartH + 12);
  });
  ctx.textAlign = "left";

  // 4. Pop-up Big Stock Buys rising smoothly from the graph line and fading to opacity 0!
  const buys = Array.isArray(data.notableBuys) ? data.notableBuys : [];
  for (const buy of buys) {
    const triggerMs = (buy.weekIndex / Math.max(1, curve.length - 1)) * CURVE_END_MS;
    const ageMs = elapsedMs - triggerMs;
    if (ageMs < 0) continue;

    // Permanent small "B" dot marker on the line once crossed
    const bx = mapX(buy.weekIndex);
    const bVal = curve[Math.min(curve.length - 1, buy.weekIndex)]?.cumulativePnlUsd ?? 0;
    const by = mapY(bVal);

    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#16a34a";
    ctx.fill();
    ctx.strokeStyle = "#08090c";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = '800 11px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("B", bx, by + 0.5);

    // Floating pop-up coin/stock pill: pops up for 2.3s then smoothly fades to opacity 0
    const lifeMs = 2300;
    if (ageMs <= lifeMs) {
      const p = ageMs / lifeMs;
      const popIn = easeOutBack(Math.min(1, p / 0.22));
      const fadeOut = p < 0.55 ? 1 : Math.max(0, 1 - (p - 0.55) / 0.45);
      const liftY = 26 + easeOutCubic(p) * 58;
      const scale = 0.72 + 0.28 * popIn;

      const label = `${buy.symbol}  +${fmtCompactUsd(buy.usdAmount)}`;
      ctx.save();
      ctx.globalAlpha = fadeOut;
      ctx.translate(bx, Math.max(chartY + 26, by - liftY));
      ctx.scale(scale, scale);

      ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      const tw = ctx.measureText(label).width;
      const pillW2 = tw + 44;
      const pillH2 = 34;
      const px = Math.max(-bx + chartX + 4, Math.min(chartX + chartW - bx - pillW2 / 2, -pillW2 / 2));

      roundRect(ctx, px, -pillH2 / 2, pillW2, pillH2, 17);
      ctx.fillStyle = "rgba(22, 26, 34, 0.94)";
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 146, 51, 0.8)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Circular token emblem inside pill
      const hue = hashHue(buy.symbol || "ST");
      ctx.beginPath();
      ctx.arc(px + 17, 0, 11, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue}, 72%, 48%)`;
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = '800 9px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((buy.underlyingSymbol || buy.symbol || "S").slice(0, 3), px + 17, 0.5);

      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(label, px + 34, 1);
      ctx.restore();
    }
  }

  // 5. Bottom Live PnL + End-Reveal Card (y: 514..796)
  const cardX = 26;
  const cardY = 514;
  const cardW = W - 52;
  const cardH = 282;

  roundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = "#111318";
  ctx.fill();
  ctx.strokeStyle = "#232730";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top label inside card
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#9aa1ad";
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(
    `Solana 2026 Stock Trading Wrapped · Top: ${data.topStockSymbol || "NVDAx"}`,
    W / 2,
    cardY + 40
  );

  // Giant live ticking PnL + % return
  const pnlStr = fmtSignedUsd(curPnl, 2);
  const pctStr = `${curPct >= 0 ? "▲" : "▼"} ${Math.abs(curPct).toFixed(1)}%`;

  ctx.font = '800 56px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const pnlW = ctx.measureText(pnlStr).width;
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const pctW = ctx.measureText(pctStr).width;
  const totalRowW = pnlW + 16 + pctW;
  const startX = (W - totalRowW) / 2;

  ctx.textAlign = "left";
  ctx.fillStyle = isPositive ? "#22c58b" : "#f0565c";
  ctx.font = '800 56px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(pnlStr, startX, cardY + 108);

  ctx.fillStyle = "#d1d5db";
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`(${pctStr})`, startX + pnlW + 14, cardY + 114);

  // End-of-video 3-column metrics reveal (fades/slides in smoothly from 7.6s -> 8.6s)
  const revealT = easeOutCubic((elapsedMs - 7_500) / 900);
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * revealT;
  const shiftY = (1 - revealT) * 14;

  // Divider line
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(cardX + 28, cardY + 164 + shiftY);
  ctx.lineTo(cardX + cardW - 28, cardY + 164 + shiftY);
  ctx.stroke();

  const cols = [
    { label: "Current Stock Worth", val: fmtCompactUsd(data.currentHoldingsValueUsd || 0) },
    { label: "Started Buying", val: data.firstBuyLabel || "2026" },
    { label: "Trades · Win Rate", val: `${data.totalEquityTrades || 0} · ${data.winRatePct || 0}%` },
  ];

  const colW = (cardW - 40) / 3;
  cols.forEach((c, i) => {
    const cx = cardX + 20 + colW * i + colW / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = "#8b909a";
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(c.label, cx, cardY + 196 + shiftY);

    ctx.fillStyle = "#ffffff";
    ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(c.val, cx, cardY + 232 + shiftY);
  });
  ctx.restore();

  // 6. Signature Bottom DeepSight Brand Footer Bar (y: 816..900)
  const barY = 816;
  const barH = H - barY;
  const barGrad = ctx.createLinearGradient(0, barY, W, barY);
  barGrad.addColorStop(0, "#f59233");
  barGrad.addColorStop(1, "#e06d1b");
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, barY, W, barH);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("DeepSight", 32, barY + barH / 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("2026 Solana Equities Wrapped", W - 32, barY + barH / 2 - 12);

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("deepsight.incepture.dev · CoinGecko API", W - 32, barY + barH / 2 + 13);
  ctx.textAlign = "left";
}

/**
 * Creates an interactive player + MediaRecorder video exporter bound to a <canvas>.
 */
export function createWrappedVideoPlayer(canvas, data, { onProgress, onComplete } = {}) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");

  let rafId = null;
  let startTs = 0;
  let paused = false;
  let elapsed = 0;

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const step = (now) => {
    if (paused) return;
    if (!startTs) startTs = now - elapsed;
    elapsed = Math.min(DURATION_MS, now - startTs);
    renderWrappedFrame(ctx, data, elapsed);
    onProgress?.(elapsed / DURATION_MS);

    if (elapsed < DURATION_MS) {
      rafId = requestAnimationFrame(step);
    } else {
      rafId = null;
      onComplete?.();
    }
  };

  const play = (fromStart = true) => {
    stopLoop();
    paused = false;
    if (fromStart) elapsed = 0;
    startTs = 0;
    rafId = requestAnimationFrame(step);
  };

  const downloadFinalPng = () => {
    renderWrappedFrame(ctx, data, DURATION_MS);
    const link = document.createElement("a");
    const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]/gi, "").slice(0, 20);
    link.download = `deepsight-2026-wrapped-${slug}.png`;
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const recordAndDownloadVideo = async (onStatus) => {
    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      throw new Error("Video recording is not supported in this browser. Try Chrome, Edge, or Brave, or use Download PNG.");
    }

    const mimeCandidates = [
      "video/mp4;codecs=avc1.42E01E",
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";

    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : { videoBitsPerSecond: 4_500_000 }
    );
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise((resolve, reject) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]/gi, "").slice(0, 20);
        link.download = `deepsight-2026-wrapped-${slug}.${ext}`;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        resolve(ext);
      };
      recorder.onerror = (e) => reject(e?.error || new Error("MediaRecorder failed."));
    });

    onStatus?.(`Recording 2026 Wrapped (.${ext})…`);
    stopLoop();
    recorder.start(100);

    // Replay from 0 -> DURATION_MS while recording
    await new Promise((resolve) => {
      let recStart = 0;
      const tick = (now) => {
        if (!recStart) recStart = now;
        const t = Math.min(DURATION_MS, now - recStart);
        renderWrappedFrame(ctx, data, t);
        onProgress?.(t / DURATION_MS);
        if (t < DURATION_MS) {
          rafId = requestAnimationFrame(tick);
        } else {
          rafId = null;
          setTimeout(resolve, 250);
        }
      };
      rafId = requestAnimationFrame(tick);
    });

    recorder.stop();
    return donePromise;
  };

  return {
    play,
    stop: stopLoop,
    downloadFinalPng,
    recordAndDownloadVideo,
  };
}
