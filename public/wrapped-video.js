/**
 * Zero-dependency FOMO-style 2026 Solana Stock Trading Wrapped Canvas Video Engine (9:16 HD).
 * - True 9:16 aspect ratio (720x1280)
 * - Alternating green/red line segments based on up/down movement
 * - Smooth pop-up stock buy callouts rising from the line and fading to opacity 0
 * - DeepSight logo embedded in the video + generation date in top right + Data by CoinGecko API footer
 * - Looping background audio (/wrapped-audio.mp3) muxed into the recorded video via Web Audio API
 * - Records automatically during FIRST playback so Download Video & Share to X are instant (no re-render)
 */

const CANVAS_W = 720;
const CANVAS_H = 1280;
const DURATION_MS = 10_500;
const CURVE_END_MS = 8_200;

let cachedLogoImg = null;
let cachedAudioBuffer = null;
let logoPromise = null;
let audioFetchPromise = null;

function preloadLogo() {
  if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
  if (logoPromise) return logoPromise;
  logoPromise = new Promise((resolve) => {
    const img = new Image();
    if (typeof location !== "undefined" && location.protocol !== "file:") img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedLogoImg = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = "/deepsight.svg";
  });
  return logoPromise;
}

async function preloadAudioBuffer(audioCtx) {
  if (cachedAudioBuffer) return cachedAudioBuffer;
  if (!audioFetchPromise) {
    audioFetchPromise = fetch("/wrapped-audio.mp3")
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }
  const raw = await audioFetchPromise;
  if (!raw || !audioCtx) return null;
  try {
    // slice(0) so decodeAudioData can be called safely across AudioContexts
    cachedAudioBuffer = await audioCtx.decodeAudioData(raw.slice(0));
    return cachedAudioBuffer;
  } catch (_) {
    return null;
  }
}

// Preload logo on module load
if (typeof window !== "undefined") {
  preloadLogo();
}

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

function formatGenerationDate(isoStr) {
  const d = isoStr ? new Date(isoStr) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return safe.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Draws a single 9:16 (720x1280) frame of the 2026 Solana Stock Trading Wrapped video.
 */
export function renderWrappedFrame(ctx, data, elapsedMs) {
  const W = CANVAS_W;
  const H = CANVAS_H;
  const curve =
    Array.isArray(data.weeklyCurve) && data.weeklyCurve.length >= 2
      ? data.weeklyCurve
      : [
          { weekIndex: 0, label: "Jan 1", cumulativePnlUsd: 0, portfolioValueUsd: 0, pctReturn: 0 },
          {
            weekIndex: 1,
            label: "Dec 9",
            cumulativePnlUsd: data.totalStockPnlUsd || 0,
            portfolioValueUsd: data.currentHoldingsValueUsd || 0,
            pctReturn: data.totalStockPnlPct || 0,
          },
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
    curve[idxFloor].pctReturn + (curve[idxCeil].pctReturn - curve[idxFloor].pctReturn) * frac;
  const prevRefPnl = curve[idxFloor].cumulativePnlUsd;
  const tipUp = curPnl >= prevRefPnl;
  const isPositive = curPnl >= 0;

  const tipColor = tipUp ? "#22c58b" : "#f0565c";
  const tipGlow = tipUp ? "rgba(34, 197, 139, 0.28)" : "rgba(240, 86, 92, 0.28)";

  // 1. Deep dark background
  ctx.fillStyle = "#08090c";
  ctx.fillRect(0, 0, W, H);

  // Ambient glow behind chart
  const amb = ctx.createRadialGradient(W * 0.5, 420, 30, W * 0.5, 420, 440);
  amb.addColorStop(0, isPositive ? "rgba(34, 197, 139, 0.09)" : "rgba(240, 86, 92, 0.09)");
  amb.addColorStop(1, "rgba(8, 9, 12, 0)");
  ctx.fillStyle = amb;
  ctx.fillRect(0, 0, W, H);

  // 2. Top Header Bar (y: 0..136)
  const avX = 34;
  const avY = 38;
  const avR = 28;
  const avGrad = ctx.createLinearGradient(avX, avY, avX + avR * 2, avY + avR * 2);
  avGrad.addColorStop(0, "#f59233");
  avGrad.addColorStop(1, "#f7a64b");
  ctx.beginPath();
  ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2);
  ctx.fillStyle = avGrad;
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const initials =
    String(data.displayLabel || "DS")
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(0, 2)
      .toUpperCase() || "DS";
  ctx.fillText(initials, avX + avR, avY + avR + 1);

  // Handle + 2026 WRAPPED badge
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 26px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(data.displayLabel || "Solana Wallet", 104, 36);

  const pillText = data.isDemo ? "2026 WRAPPED · DEMO" : "2026 WRAPPED";
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const pillW = ctx.measureText(pillText).width + 20;
  roundRect(ctx, 104, 72, pillW, 24, 7);
  ctx.fillStyle = "rgba(245, 146, 51, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 146, 51, 0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#f7a64b";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, 114, 84);

  // Top-Right: Date of Video Generation + DeepSight logo badge
  const genDateStr = formatGenerationDate(data.generatedAt);
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#9aa1ad";
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(genDateStr, W - 34, 38);

  ctx.fillStyle = "#f5f6f8";
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`Holdings ${fmtCompactUsd(data.currentHoldingsValueUsd || 0)}`, W - 34, 66);
  ctx.textAlign = "left";

  // 3. Spacious 9:16 Chart Stage (y: 156..726)
  const chartX = 36;
  const chartY = 160;
  const chartW = W - 156;
  const chartH = 540;

  // Dynamic Y bounds based on visible slice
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
  const yMin = minVal - rawSpan * 0.16;
  const yMax = maxVal + rawSpan * 0.24;
  const ySpan = yMax - yMin || 1;

  const mapX = (iFloat) => chartX + (iFloat / Math.max(1, curve.length - 1)) * chartW;
  const mapY = (val) => chartY + chartH - ((val - yMin) / ySpan) * chartH;

  // Horizontal gridlines & right Y-axis labels
  ctx.lineWidth = 1;
  ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "middle";
  for (let g = 0; g <= 4; g++) {
    const fracG = g / 4;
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

  // Dashed zero baseline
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

  const tipX = mapX(progressFloat);
  const tipY = mapY(curPnl);

  // Soft vertical area fill under visible curve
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
  areaGrad.addColorStop(0, isPositive ? "rgba(34, 197, 139, 0.16)" : "rgba(240, 86, 92, 0.16)");
  areaGrad.addColorStop(1, "rgba(8, 9, 12, 0)");
  ctx.fillStyle = areaGrad;
  ctx.fill();

  // Alternating GREEN (up) / RED (down) line segments!
  ctx.save();
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (let i = 1; i <= idxFloor; i++) {
    const prevV = curve[i - 1].cumulativePnlUsd;
    const currV = curve[i].cumulativePnlUsd;
    const segColor = currV >= prevV ? "#22c58b" : "#f0565c";
    ctx.beginPath();
    ctx.moveTo(mapX(i - 1), mapY(prevV));
    ctx.lineTo(mapX(i), mapY(currV));
    ctx.strokeStyle = segColor;
    ctx.shadowColor = segColor;
    ctx.shadowBlur = 10;
    ctx.stroke();
  }

  // Active live tip segment
  if (frac > 0.001) {
    ctx.beginPath();
    ctx.moveTo(mapX(idxFloor), mapY(prevRefPnl));
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = tipColor;
    ctx.shadowColor = tipColor;
    ctx.shadowBlur = 12;
    ctx.stroke();
  }
  ctx.restore();

  // Glowing live dot at tip
  ctx.beginPath();
  ctx.arc(tipX, tipY, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = tipColor;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(tipX, tipY, 13, 0, Math.PI * 2);
  ctx.fillStyle = tipGlow;
  ctx.fill();

  // Live floating right-axis value pill
  const liveTagText = fmtCompactUsd(curPnl, true);
  ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const tagW = Math.max(92, ctx.measureText(liveTagText).width + 20);
  const tagH = 32;
  const tagX = chartX + chartW + 10;
  const tagY = Math.max(chartY, Math.min(chartY + chartH - tagH, tipY - tagH / 2));
  roundRect(ctx, tagX, tagY, tagW, tagH, 8);
  ctx.fillStyle = tipColor;
  ctx.fill();
  ctx.fillStyle = "#08090c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(liveTagText, tagX + tagW / 2, tagY + tagH / 2 + 1);
  ctx.textAlign = "left";

  // X-axis date ticks
  ctx.fillStyle = "#6c727f";
  ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = "top";
  const xTicks = [0, Math.floor(curve.length * 0.33), Math.floor(curve.length * 0.66), curve.length - 1];
  xTicks.forEach((ti) => {
    const pt = curve[ti];
    if (!pt) return;
    ctx.textAlign = ti === 0 ? "left" : ti === curve.length - 1 ? "right" : "center";
    ctx.fillText(pt.label, mapX(ti), chartY + chartH + 16);
  });
  ctx.textAlign = "left";

  // 4. Smooth Pop-up Big Stock Buys rising from the graph line & fading to opacity 0
  const buys = Array.isArray(data.notableBuys) ? data.notableBuys : [];
  for (const buy of buys) {
    const triggerMs = (buy.weekIndex / Math.max(1, curve.length - 1)) * CURVE_END_MS;
    const ageMs = elapsedMs - triggerMs;
    if (ageMs < 0) continue;

    const bx = mapX(buy.weekIndex);
    const bVal = curve[Math.min(curve.length - 1, buy.weekIndex)]?.cumulativePnlUsd ?? 0;
    const by = mapY(bVal);

    // Permanent green "B" marker dot on the line
    ctx.beginPath();
    ctx.arc(bx, by, 10.5, 0, Math.PI * 2);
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

    // Floating pop-up coin badge
    const lifeMs = 2400;
    if (ageMs <= lifeMs) {
      const p = ageMs / lifeMs;
      const popIn = easeOutBack(Math.min(1, p / 0.22));
      const fadeOut = p < 0.55 ? 1 : Math.max(0, 1 - (p - 0.55) / 0.45);
      const liftY = 30 + easeOutCubic(p) * 76;
      const scale = 0.72 + 0.28 * popIn;

      const label = `${buy.symbol}  +${fmtCompactUsd(buy.usdAmount)}`;
      ctx.save();
      ctx.globalAlpha = fadeOut;
      ctx.translate(bx, Math.max(chartY + 28, by - liftY));
      ctx.scale(scale, scale);

      ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      const tw = ctx.measureText(label).width;
      const pillW2 = tw + 46;
      const pillH2 = 36;
      const px = Math.max(-bx + chartX + 4, Math.min(chartX + chartW - bx - pillW2 / 2, -pillW2 / 2));

      roundRect(ctx, px, -pillH2 / 2, pillW2, pillH2, 18);
      ctx.fillStyle = "rgba(22, 26, 34, 0.95)";
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 146, 51, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const hue = hashHue(buy.symbol || "ST");
      ctx.beginPath();
      ctx.arc(px + 18, 0, 12, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue}, 72%, 48%)`;
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = '800 9.5px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((buy.underlyingSymbol || buy.symbol || "S").slice(0, 3), px + 18, 0.5);

      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(label, px + 36, 1);
      ctx.restore();
    }
  }

  // 5. Bottom Live PnL + End-Reveal Card (y: 764..1142)
  const cardX = 28;
  const cardY = 764;
  const cardW = W - 56;
  const cardH = 376;

  roundRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = "#111318";
  ctx.fill();
  ctx.strokeStyle = "#232730";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top label inside card
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#9aa1ad";
  ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(
    `2026 Solana Equities Wrapped · Top: ${data.topStockSymbol || "NVDAx"}`,
    W / 2,
    cardY + 50
  );

  // Giant live ticking PnL + % return
  const pnlStr = fmtSignedUsd(curPnl, 2);
  const pctStr = `${curPct >= 0 ? "▲" : "▼"} ${Math.abs(curPct).toFixed(1)}%`;

  ctx.font = '800 60px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const pnlW = ctx.measureText(pnlStr).width;
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  const pctW = ctx.measureText(`(${pctStr})`).width;
  const totalRowW = pnlW + 16 + pctW;
  const fitScale = totalRowW > cardW - 48 ? (cardW - 48) / totalRowW : 1;

  ctx.save();
  ctx.translate(W / 2, cardY + 132);
  ctx.scale(fitScale, fitScale);
  const startX = -totalRowW / 2;

  ctx.textAlign = "left";
  ctx.fillStyle = isPositive ? "#22c58b" : "#f0565c";
  ctx.font = '800 60px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(pnlStr, startX, 0);

  ctx.fillStyle = "#d1d5db";
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(`(${pctStr})`, startX + pnlW + 16, 6);
  ctx.restore();

  // End-of-video 3-column metrics reveal (7.5s -> 8.5s)
  const revealT = easeOutCubic((elapsedMs - 7_500) / 900);
  ctx.save();
  ctx.globalAlpha = 0.28 + 0.72 * revealT;
  const shiftY = (1 - revealT) * 16;

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(cardX + 30, cardY + 210 + shiftY);
  ctx.lineTo(cardX + cardW - 30, cardY + 210 + shiftY);
  ctx.stroke();

  const cols = [
    { label: "Current Stock Worth", val: fmtCompactUsd(data.currentHoldingsValueUsd || 0) },
    { label: "Started Buying", val: data.firstBuyLabel || "2026" },
    { label: "Trades · Win Rate", val: `${data.totalEquityTrades || 0} · ${data.winRatePct || 0}%` },
  ];

  const colW = (cardW - 36) / 3;
  cols.forEach((c, i) => {
    const cx = cardX + 18 + colW * i + colW / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = "#8b909a";
    ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(c.label, cx, cardY + 252 + shiftY);

    ctx.fillStyle = "#ffffff";
    ctx.font = '800 25px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(c.val, cx, cardY + 294 + shiftY);
  });

  // Top issuer sub-caption inside card
  ctx.textAlign = "center";
  ctx.fillStyle = "#7c8492";
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(
    `Top Issuer: ${data.topIssuer || "Solana RWA"} · ${data.distinctStocksTraded || 0} Tokenized Equities Traded`,
    W / 2,
    cardY + 344 + shiftY
  );
  ctx.restore();

  // 6. Signature Bottom DeepSight Amber Footer Bar with Logo + CoinGecko API ONLY (y: 1172..1280)
  const barY = 1172;
  const barH = H - barY;
  const barGrad = ctx.createLinearGradient(0, barY, W, barY);
  barGrad.addColorStop(0, "#f59233");
  barGrad.addColorStop(1, "#e06d1b");
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, barY, W, barH);

  // DeepSight Logo mark + wordmark on the left
  const logoSize = 50;
  const logoX = 32;
  const logoY = barY + (barH - logoSize) / 2;
  ctx.save();
  roundRect(ctx, logoX, logoY, logoSize, logoSize, 13);
  ctx.fillStyle = "#111318";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (cachedLogoImg) {
    ctx.clip();
    const pad = 4;
    const iw = cachedLogoImg.naturalWidth || logoSize;
    const ih = cachedLogoImg.naturalHeight || logoSize;
    const box = logoSize - pad * 2;
    const scale = Math.min(box / iw, box / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(
      cachedLogoImg,
      logoX + (logoSize - dw) / 2,
      logoY + (logoSize - dh) / 2,
      dw,
      dh
    );
  }
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("DeepSight", logoX + logoSize + 14, barY + barH / 2 + 1);

  // Right side: CoinGecko API only (no web link)
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("2026 Solana Equities Wrapped", W - 32, barY + barH / 2 - 14);

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 19px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Data by CoinGecko API", W - 32, barY + barH / 2 + 14);
  ctx.textAlign = "left";
}

/**
 * Interactive 9:16 Wrapped player that automatically records video + looping audio
 * on FIRST playback so Download Video and Share to X are instant with zero re-render.
 */
export function createWrappedVideoPlayer(canvas, data, { onProgress, onComplete, onRecordingReady } = {}) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");

  let rafId = null;
  let startTs = 0;
  let elapsed = 0;
  let isMuted = false;

  // Audio playback state
  let audioCtx = null;
  let audioSource = null;
  let gainNode = null;
  let mediaStreamDest = null;

  // First-playback auto-recording cache
  let hasAutoRecorded = false;
  let activeRecorder = null;
  let recordedResult = null; // { blob, ext, filename, mimeType }
  let recordingPromise = null;

  const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]/gi, "").slice(0, 20) || "wallet";

  const stopAudio = () => {
    if (audioSource) {
      try { audioSource.stop(); } catch (_) {}
      try { audioSource.disconnect(); } catch (_) {}
      audioSource = null;
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    stopAudio();
  };

  const startLoopingAudio = async () => {
    stopAudio();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!audioCtx) {
        audioCtx = new AudioCtx();
        gainNode = audioCtx.createGain();
        gainNode.gain.value = isMuted ? 0 : 0.75;
        gainNode.connect(audioCtx.destination);
        mediaStreamDest = audioCtx.createMediaStreamDestination();
      }
      if (audioCtx.state === "suspended") {
        await audioCtx.resume().catch(() => {});
      }
      const buf = await preloadAudioBuffer(audioCtx);
      if (!buf) return mediaStreamDest?.stream ?? null;

      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = buf;
      audioSource.loop = true; // Loops seamlessly if video is longer than track!
      audioSource.connect(gainNode);
      if (mediaStreamDest) audioSource.connect(mediaStreamDest);
      audioSource.start(0);
      return mediaStreamDest?.stream ?? null;
    } catch (_) {
      return null;
    }
  };

  const startAutoRecording = (audioStream) => {
    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      return;
    }
    const mimeCandidates = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm;codecs=vp9",
      "video/webm",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";

    const videoStream = canvas.captureStream(60);
    const tracks = [...videoStream.getVideoTracks()];
    if (audioStream) {
      const aTracks = audioStream.getAudioTracks();
      if (aTracks.length > 0) tracks.push(aTracks[0]);
    }
    const combinedStream = new MediaStream(tracks);

    try {
      const recorder = new MediaRecorder(
        combinedStream,
        mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : { videoBitsPerSecond: 4_500_000 }
      );
      const chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      activeRecorder = recorder;
      recordingPromise = new Promise((resolve) => {
        recorder.onstop = () => {
          const finalType = mimeType || "video/webm";
          const blob = new Blob(chunks, { type: finalType });
          recordedResult = {
            blob,
            ext,
            mimeType: finalType,
            filename: `deepsight-2026-wrapped-${slug}.${ext}`,
          };
          activeRecorder = null;
          onRecordingReady?.(recordedResult);
          resolve(recordedResult);
        };
        recorder.onerror = () => {
          activeRecorder = null;
          resolve(null);
        };
      });
      recorder.start(120);
    } catch (_) {
      activeRecorder = null;
    }
  };

  const finishRecordingIfActive = () => {
    if (activeRecorder && activeRecorder.state === "recording") {
      setTimeout(() => {
        if (activeRecorder && activeRecorder.state === "recording") {
          try { activeRecorder.stop(); } catch (_) {}
        }
      }, 220);
    }
  };

  const play = async (fromStart = true) => {
    stopLoop();
    await preloadLogo();
    if (fromStart) elapsed = 0;
    startTs = 0;

    // Render frame 0 before starting MediaRecorder so first frame is never blank
    renderWrappedFrame(ctx, data, elapsed);

    const audioStream = await startLoopingAudio();

    if (!hasAutoRecorded && fromStart) {
      hasAutoRecorded = true;
      startAutoRecording(audioStream);
    }

    const step = (now) => {
      if (!startTs) startTs = now - elapsed;
      elapsed = Math.min(DURATION_MS, now - startTs);
      renderWrappedFrame(ctx, data, elapsed);
      onProgress?.(elapsed / DURATION_MS);

      if (elapsed < DURATION_MS) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
        stopAudio();
        finishRecordingIfActive();
        onComplete?.();
      }
    };

    rafId = requestAnimationFrame(step);
  };

  const setMuted = (muted) => {
    isMuted = Boolean(muted);
    if (gainNode) gainNode.gain.value = isMuted ? 0 : 0.75;
    return isMuted;
  };

  const getRecordedVideo = async () => {
    if (recordedResult) return recordedResult;
    if (recordingPromise) return recordingPromise;
    // Fallback if somehow never started
    hasAutoRecorded = false;
    await play(true);
    return recordingPromise;
  };

  const downloadRecordedVideo = async () => {
    const rec = await getRecordedVideo();
    if (!rec?.blob) {
      throw new Error("Video recording is unavailable in this browser. Try Chrome, Edge, or Brave, or use PNG Card.");
    }
    const url = URL.createObjectURL(rec.blob);
    const link = document.createElement("a");
    link.download = rec.filename;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return rec;
  };

  const downloadFinalPng = async () => {
    await preloadLogo();
    renderWrappedFrame(ctx, data, DURATION_MS);
    const link = document.createElement("a");
    link.download = `deepsight-2026-wrapped-${slug}.png`;
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return {
    play,
    stop: stopLoop,
    setMuted,
    isMuted: () => isMuted,
    getRecordedVideo,
    downloadRecordedVideo,
    downloadFinalPng,
  };
}
