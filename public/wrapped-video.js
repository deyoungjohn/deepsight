/**
 * DeepSight Equities — 2026 Solana Stock Trading Wrapped Kinetic 9:16 Video Engine (720×1280).
 * - 8 kinetic story slides (Emerald, Cobalt, Hot Pink, Orange, Lavender, Full Investing Journey, Jet Black PnL, Dark Mode Top 5)
 * - Instagram-style top story progress bars + smooth wipe transitions + animated number counters
 * - Looping background audio (/wrapped-audio.mp3) muxed into the recorded video via Web Audio API
 * - Records automatically during FIRST playback so Download Video & Share to X are instant
 */

const CANVAS_W = 720;
const CANVAS_H = 1280;
const SLIDE_DURATIONS_MS = [2400, 2600, 2600, 2600, 2600, 10500, 2800, 3200];
const SLIDE_STARTS_MS = SLIDE_DURATIONS_MS.reduce((acc, d, i) => {
  acc.push(i === 0 ? 0 : acc[i - 1] + SLIDE_DURATIONS_MS[i - 1]);
  return acc;
}, []);
const DURATION_MS = SLIDE_DURATIONS_MS.reduce((a, b) => a + b, 0);

const FONT_SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const FONT_MONO = '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace';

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
    cachedAudioBuffer = await audioCtx.decodeAudioData(raw.slice(0));
    return cachedAudioBuffer;
  } catch (_) {
    return null;
  }
}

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

function fmtCompactUsd(n, signed = false) {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : signed ? "+" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(abs >= 1e5 ? 0 : 1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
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

function fitFont(ctx, text, maxW, startPx, minPx, weight = "900", family = FONT_SANS) {
  let size = startPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    size -= 3;
  }
  return size;
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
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

function drawChrome(ctx, slideIdx, localT, isDarkBg, { hideTopMeta = false } = {}) {
  const padX = 44;
  const barY = hideTopMeta ? 20 : 36;
  const gap = 8;
  const count = SLIDE_DURATIONS_MS.length;
  const barW = (CANVAS_W - padX * 2 - gap * (count - 1)) / count;
  const barH = 6;

  // Story progress bars
  for (let i = 0; i < count; i++) {
    const x = padX + i * (barW + gap);
    ctx.save();
    roundRect(ctx, x, barY, barW, barH, 999);
    ctx.fillStyle = isDarkBg ? "rgba(255,255,255,0.22)" : "rgba(10,12,16,0.20)";
    ctx.fill();
    const fill = i < slideIdx ? 1 : i === slideIdx ? Math.min(1, Math.max(0, localT)) : 0;
    if (fill > 0) {
      roundRect(ctx, x, barY, Math.max(6, barW * fill), barH, 999);
      ctx.fillStyle = isDarkBg ? "#FFFFFF" : "#09090B";
      ctx.fill();
    }
    ctx.restore();
  }

  if (hideTopMeta) return;

  // Top meta bar: DEEPSIGHT WRAPPED left · 2026 EDITION pill right
  const metaY = 74;
  ctx.save();
  ctx.fillStyle = isDarkBg ? "rgba(255,255,255,0.82)" : "rgba(9,9,11,0.78)";
  ctx.font = `700 17px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("DEEPSIGHT WRAPPED", padX, metaY);

  const pillText = "DATA BY COINGECKO API";
  ctx.font = `700 13px ${FONT_MONO}`;
  const tw = ctx.measureText(pillText).width;
  const pw = tw + 24;
  const ph = 30;
  roundRect(ctx, CANVAS_W - padX - pw, metaY - ph / 2, pw, ph, 999);
  ctx.strokeStyle = isDarkBg ? "rgba(255,255,255,0.34)" : "rgba(9,9,11,0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = isDarkBg ? "rgba(255,255,255,0.88)" : "rgba(9,9,11,0.84)";
  ctx.textAlign = "center";
  ctx.fillText(pillText, CANVAS_W - padX - pw / 2, metaY + 0.5);
  ctx.restore();
}

function drawWrappedLines(ctx, text, x, y, maxW, lineH) {
  const words = String(text || "").split(/\s+/);
  let line = "";
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineH;
}

function getTopFive(data) {
  if (Array.isArray(data.topFiveStocks) && data.topFiveStocks.length > 0) {
    return data.topFiveStocks.slice(0, 5);
  }
  const holdings = Array.isArray(data.holdings) ? data.holdings : [];
  if (holdings.length > 0) {
    const total = holdings.reduce((s, h) => s + Math.max(1, Number(h.valueUsd || 0)), 0) || 1;
    return holdings.slice(0, 5).map((h) => ({
      symbol: h.underlyingSymbol || h.symbol,
      sharePct: Math.max(1, Math.round((Math.max(1, Number(h.valueUsd || 0)) / total) * 100)),
      valueUsd: Number(h.valueUsd || 0),
    }));
  }
  return [{ symbol: data.topStockSymbol || "NVDA", sharePct: 100, valueUsd: data.currentHoldingsValueUsd || 0 }];
}

function drawSlide0Intro(ctx, data, t) {
  // Electric Emerald background + Cobalt tilted corner block
  ctx.fillStyle = "#22C55E";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const cornerRise = easeOutCubic(Math.min(1, t / 0.45));
  ctx.save();
  ctx.translate(CANVAS_W - 110, CANVAS_H - 110 + (1 - cornerRise) * 160);
  ctx.rotate(-0.12);
  roundRect(ctx, -180, -140, 360, 360, 36);
  ctx.fillStyle = "#2563EB";
  ctx.fill();
  ctx.restore();

  const padX = 52;
  const pop = easeOutBack(Math.min(1, t / 0.32));

  // DeepSight Owl Avatar Box
  ctx.save();
  const avSize = 156;
  const avY = 210 + (1 - Math.min(1, pop)) * 30;
  ctx.translate(padX + avSize / 2, avY + avSize / 2);
  ctx.rotate(-0.04);
  ctx.scale(0.85 + 0.15 * Math.min(1.06, pop), 0.85 + 0.15 * Math.min(1.06, pop));
  roundRect(ctx, -avSize / 2, -avSize / 2, avSize, avSize, 32);
  const g = ctx.createLinearGradient(-avSize / 2, -avSize / 2, avSize / 2, avSize / 2);
  g.addColorStop(0, "#FF9F43");
  g.addColorStop(1, "#EA580C");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  if (cachedLogoImg) {
    ctx.drawImage(cachedLogoImg, -54, -42, 108, 84);
  }
  ctx.restore();

  const textAlpha = easeOutCubic(Math.min(1, Math.max(0, (t - 0.12) / 0.28)));
  ctx.save();
  ctx.globalAlpha = textAlpha;
  ctx.fillStyle = "#09090B";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `900 84px ${FONT_SANS}`;
  ctx.fillText("Hey,", padX, 430);
  const label = `${String(data.displayLabel || "Trader")}.`;
  const lblSize = fitFont(ctx, label, CANVAS_W - padX * 2, 74, 42, "900", FONT_SANS);
  ctx.font = `900 ${lblSize}px ${FONT_SANS}`;
  ctx.fillText(label, padX, 524);

  const subAlpha = easeOutCubic(Math.min(1, Math.max(0, (t - 0.32) / 0.25)));
  ctx.globalAlpha = subAlpha;
  ctx.font = `700 36px ${FONT_SANS}`;
  ctx.fillStyle = "rgba(9, 9, 11, 0.88)";
  drawWrappedLines(ctx, "You traded a lot of stocks this year. Let's rewind it.", padX, 646, CANVAS_W - padX * 2, 48);
  ctx.restore();

  // Bottom tag
  ctx.save();
  ctx.fillStyle = "rgba(9, 9, 11, 0.72)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText(String(data.displayLabel || "SOLANA WALLET").toUpperCase(), padX, CANVAS_H - 96);
  ctx.fillText("2026 SOLANA EQUITIES EDITION", padX, CANVAS_H - 66);
  ctx.restore();
}

function drawSlide1Streak(ctx, data, t) {
  // Electric Cobalt background + Hot Pink tilted corner square
  ctx.fillStyle = "#2563EB";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  ctx.translate(CANVAS_W - 110, CANVAS_H - 130);
  ctx.rotate(0.14);
  roundRect(ctx, -64, -64, 128, 128, 24);
  ctx.fillStyle = "#FF4D9E";
  ctx.fill();
  ctx.restore();

  const padX = 52;
  const streak = Math.max(1, Number(data.longestStreakDays || 14));
  const streakRange = String(data.longestStreakRange || "2026 ACTIVE RUN").toUpperCase();

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("LONGEST STREAK", padX, 170);

  if (t < 0.36) {
    const beat = t < 0.18 ? "Consistency is key..." : "And you've been on fire.";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 44px ${FONT_SANS}`;
    drawWrappedLines(ctx, beat, padX, 224, CANVAS_W - padX * 2, 56);
  } else {
    const revealT = easeOutCubic(Math.min(1, (t - 0.36) / 0.34));
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 34px ${FONT_SANS}`;
    drawWrappedLines(ctx, "Consistency is key. You didn't miss a beat for", padX, 224, CANVAS_W - padX * 2, 44);

    const shownNum = Math.max(1, Math.round(streak * revealT));
    ctx.fillStyle = "#C8F53B";
    ctx.font = `900 220px ${FONT_SANS}`;
    ctx.fillText(String(shownNum), padX, 344);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 54px ${FONT_SANS}`;
    ctx.fillText("days straight.", padX, 578);

    // 10 neon-lime progress pills
    const pills = 10;
    const pGap = 10;
    const pW = (CANVAS_W - padX * 2 - pGap * (pills - 1)) / pills;
    const lit = Math.max(1, Math.round(pills * revealT));
    for (let i = 0; i < pills; i++) {
      roundRect(ctx, padX + i * (pW + pGap), 770, pW, 44, 10);
      ctx.fillStyle = i < lit ? "#C8F53B" : "rgba(255,255,255,0.22)";
      ctx.fill();
    }

    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillText(streakRange, padX, 860);
    ctx.fillText("YOUR BEST RUN OF 2026", padX, 892);
  }
  ctx.restore();
}

function drawSlide2Trades(ctx, data, t) {
  // Hot Pink background + repeating diagonal watermark + Orange corner block
  ctx.fillStyle = "#FF3B9A";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  ctx.translate(CANVAS_W / 2, 420);
  ctx.rotate(-0.14);
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.font = `900 72px ${FONT_SANS}`;
  ctx.textAlign = "center";
  for (let row = -2; row <= 3; row++) {
    ctx.fillText("swap buy swap buy swap buy", (row % 2) * 40, row * 78);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(80, CANVAS_H - 95);
  ctx.rotate(-0.12);
  roundRect(ctx, -120, -120, 240, 240, 32);
  ctx.fillStyle = "#F97316";
  ctx.fill();
  ctx.restore();

  const padX = 52;
  const totalTrades = Math.max(1, Number(data.totalEquityTrades || 1));
  const perDay = Number(data.avgTradesPerDay || 1.2);

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  if (t < 0.34) {
    const beat = t < 0.17 ? "You've been busy..." : "Swapping, sizing, printing.";
    ctx.fillStyle = "#09090B";
    ctx.font = `800 48px ${FONT_SANS}`;
    drawWrappedLines(ctx, beat, padX, 640, CANVAS_W - padX * 2, 60);
  } else {
    const rev = easeOutCubic(Math.min(1, (t - 0.34) / 0.36));
    ctx.fillStyle = "rgba(9,9,11,0.72)";
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillText("TOTAL EQUITY TRADES", padX, 550);

    const shown = Math.max(1, Math.round(totalTrades * rev)).toLocaleString("en-US");
    const numFont = fitFont(ctx, shown, CANVAS_W - padX * 2, 134, 72, "900", FONT_SANS);
    ctx.fillStyle = "#09090B";
    ctx.font = `900 ${numFont}px ${FONT_SANS}`;
    ctx.fillText(shown, padX, 588);

    ctx.font = `800 36px ${FONT_SANS}`;
    drawWrappedLines(
      ctx,
      `Swapping, sizing, printing. That's ${perDay} trades a day.`,
      padX,
      746,
      CANVAS_W - padX * 2,
      48
    );

    ctx.fillStyle = "rgba(9,9,11,0.75)";
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`${Number(data.distinctStocksTraded || 1)} TOKENIZED STOCKS`, CANVAS_W - padX, CANVAS_H - 94);
    ctx.fillText(`${Number(data.winRatePct || 50)}% WIN RATE`, CANVAS_W - padX, CANVAS_H - 66);
  }
  ctx.restore();
}

function drawSlide3PeakMonth(ctx, data, t) {
  // Vivid DeepSight Orange background + 12-month rising block towers
  ctx.fillStyle = "#F97316";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const padX = 52;
  const counts =
    Array.isArray(data.monthlyTradeCounts) && data.monthlyTradeCounts.length === 12
      ? data.monthlyTradeCounts
      : [1, 2, 2, 3, 2, 4, 3, 4, 3, 5, 10, 6];
  const maxC = Math.max(1, ...counts);
  const peakIdx = counts.indexOf(maxC);
  const peakMonth = String(data.peakMonthLabel || "November");
  const peakTrades = Number(data.peakMonthTrades || maxC);
  const letters = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(9,9,11,0.72)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillText("MOST ACTIVE MONTH", padX, 170);

  if (t < 0.34) {
    const beat = t < 0.17 ? "Every trader has a moment..." : "Here's when you peaked.";
    ctx.fillStyle = "#09090B";
    ctx.font = `800 48px ${FONT_SANS}`;
    drawWrappedLines(ctx, beat, padX, 224, CANVAS_W - padX * 2, 60);
  } else {
    ctx.fillStyle = "#09090B";
    ctx.font = `700 34px ${FONT_SANS}`;
    drawWrappedLines(ctx, "Every trader has a moment. Yours was", padX, 224, CANVAS_W - padX * 2, 44);

    const mFont = fitFont(ctx, peakMonth, CANVAS_W - padX * 2, 104, 60, "900", FONT_SANS);
    ctx.font = `900 ${mFont}px ${FONT_SANS}`;
    ctx.fillText(peakMonth, padX, 326);

    ctx.font = `700 30px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(9,9,11,0.82)";
    ctx.fillText(`${peakTrades.toLocaleString("en-US")} equity trades in 30 days.`, padX, 452);
  }

  // Rising 12-month stacked square block towers along bottom
  const barGrow = easeOutCubic(Math.min(1, Math.max(0, (t - 0.30) / 0.38)));
  const colGap = 10;
  const colW = (CANVAS_W - padX * 2 - colGap * 11) / 12;
  const baseY = CANVAS_H - 110;
  const maxBlocks = 8;

  for (let i = 0; i < 12; i++) {
    const x = padX + i * (colW + colGap);
    const targetBlocks = Math.max(1, Math.round((counts[i] / maxC) * maxBlocks));
    const shownBlocks = Math.max(1, Math.round(targetBlocks * barGrow));
    for (let b = 0; b < shownBlocks; b++) {
      const by = baseY - (b + 1) * (colW + 6);
      roundRect(ctx, x, by, colW, colW, 8);
      if (i === peakIdx && b === shownBlocks - 1 && barGrow > 0.85) {
        ctx.fillStyle = "#C4B5FD";
      } else {
        ctx.fillStyle = i === peakIdx ? "#09090B" : "rgba(9,9,11,0.34)";
      }
      ctx.fill();
    }
    ctx.fillStyle = i === peakIdx ? "#09090B" : "rgba(9,9,11,0.62)";
    ctx.font = `800 18px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(letters[i], x + colW / 2, baseY + 18);
  }
  ctx.restore();
}

function drawSlide4PeakDay(ctx, data, t) {
  // Soft Electric Lavender background + Jet Black corner block
  ctx.fillStyle = "#C4B5FD";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  ctx.translate(CANVAS_W - 104, CANVAS_H - 120);
  ctx.rotate(0.14);
  roundRect(ctx, -58, -58, 116, 116, 22);
  ctx.fillStyle = "#09090B";
  ctx.fill();
  ctx.restore();

  const padX = 52;
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const peakDay = String(data.peakDayOfWeek || "Monday");
  const peakTrades = Number(data.peakDayTrades || Math.max(1, Math.round((data.totalEquityTrades || 10) * 0.25)));

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(9,9,11,0.68)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillText("PEAK PERFORMANCE DAY", padX, 170);

  ctx.fillStyle = "#09090B";
  ctx.font = `800 36px ${FONT_SANS}`;
  drawWrappedLines(ctx, "We analyzed your patterns. One day stood out.", padX, 220, CANVAS_W - padX * 2, 46);

  const locked = t >= 0.44;
  const listY = 390;
  const rowH = 78;
  days.forEach((day, idx) => {
    const isWin = day.toLowerCase() === peakDay.toLowerCase();
    const y = listY + idx * rowH;
    ctx.font = `900 66px ${FONT_SANS}`;
    if (locked && isWin) {
      ctx.fillStyle = "#09090B";
      ctx.fillText(day, padX, y);
    } else {
      ctx.strokeStyle = "rgba(9, 9, 11, 0.42)";
      ctx.lineWidth = 2.2;
      ctx.strokeText(day, padX, y);
    }
  });

  if (locked) {
    const subA = easeOutCubic(Math.min(1, (t - 0.44) / 0.25));
    ctx.globalAlpha = subA;
    ctx.fillStyle = "#09090B";
    ctx.font = `700 24px ${FONT_MONO}`;
    drawWrappedLines(
      ctx,
      `${peakTrades.toLocaleString("en-US")} equity trades on ${peakDay}s. The alpha just flows.`,
      padX,
      CANVAS_H - 175,
      CANVAS_W - padX * 2 - 120,
      34
    );
  }
  ctx.restore();
}

function drawSlide5InvestingJourney(ctx, data, localMs) {
  const W = CANVAS_W;
  const H = CANVAS_H;
  const CURVE_END_MS = 8200;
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

  const tCurve = Math.max(0, Math.min(1, localMs / CURVE_END_MS));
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
  const amb = ctx.createRadialGradient(W * 0.5, 428, 30, W * 0.5, 428, 440);
  amb.addColorStop(0, isPositive ? "rgba(34, 197, 139, 0.09)" : "rgba(240, 86, 92, 0.09)");
  amb.addColorStop(1, "rgba(8, 9, 12, 0)");
  ctx.fillStyle = amb;
  ctx.fillRect(0, 0, W, H);

  // 2. Top Header Bar (shifted slightly below the 8-segment story progress bar)
  const avX = 34;
  const avY = 48;
  const avR = 28;
  const avGrad = ctx.createLinearGradient(avX, avY, avX + avR * 2, avY + avR * 2);
  avGrad.addColorStop(0, "#f59233");
  avGrad.addColorStop(1, "#f7a64b");
  ctx.beginPath();
  ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2);
  ctx.fillStyle = avGrad;
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 22px ${FONT_SANS}`;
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
  ctx.font = `800 26px ${FONT_SANS}`;
  ctx.fillText(data.displayLabel || "Solana Wallet", 104, 46);

  const pillText = data.isDemo ? "2026 WRAPPED · DEMO" : "2026 WRAPPED";
  ctx.font = `700 12px ${FONT_SANS}`;
  const pillW = ctx.measureText(pillText).width + 20;
  roundRect(ctx, 104, 82, pillW, 24, 7);
  ctx.fillStyle = "rgba(245, 146, 51, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 146, 51, 0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#f7a64b";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, 114, 94);

  // Top-Right: Generation Date + Holdings
  const genDateStr = formatGenerationDate(data.generatedAt);
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#9aa1ad";
  ctx.font = `600 16px ${FONT_SANS}`;
  ctx.fillText(genDateStr, W - 34, 48);

  ctx.fillStyle = "#f5f6f8";
  ctx.font = `700 17px ${FONT_SANS}`;
  ctx.fillText(`Holdings ${fmtCompactUsd(data.currentHoldingsValueUsd || 0)}`, W - 34, 76);
  ctx.textAlign = "left";

  // 3. Spacious 9:16 Chart Stage
  const chartX = 36;
  const chartY = 166;
  const chartW = W - 156;
  const chartH = 532;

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
  ctx.font = `500 14px ${FONT_SANS}`;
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

  // Alternating GREEN (up) / RED (down) line segments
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
  ctx.font = `800 15px ${FONT_SANS}`;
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
  ctx.font = `500 14px ${FONT_SANS}`;
  ctx.textBaseline = "top";
  const xTicks = [0, Math.floor(curve.length * 0.33), Math.floor(curve.length * 0.66), curve.length - 1];
  xTicks.forEach((ti) => {
    const pt = curve[ti];
    if (!pt) return;
    ctx.textAlign = ti === 0 ? "left" : ti === curve.length - 1 ? "right" : "center";
    ctx.fillText(pt.label, mapX(ti), chartY + chartH + 16);
  });
  ctx.textAlign = "left";

  // 4. Smooth Pop-up Big Stock Buys rising from the graph line & fading out
  const buys = Array.isArray(data.notableBuys) ? data.notableBuys : [];
  for (const buy of buys) {
    const triggerMs = (buy.weekIndex / Math.max(1, curve.length - 1)) * CURVE_END_MS;
    const ageMs = localMs - triggerMs;
    if (ageMs < 0) continue;

    const bx = mapX(buy.weekIndex);
    const bVal = curve[Math.min(curve.length - 1, buy.weekIndex)]?.cumulativePnlUsd ?? 0;
    const by = mapY(bVal);

    ctx.beginPath();
    ctx.arc(bx, by, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = "#16a34a";
    ctx.fill();
    ctx.strokeStyle = "#08090c";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 11px ${FONT_SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("B", bx, by + 0.5);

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

      ctx.font = `800 15px ${FONT_SANS}`;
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
      ctx.font = `800 9.5px ${FONT_SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((buy.underlyingSymbol || buy.symbol || "S").slice(0, 3), px + 18, 0.5);

      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 15px ${FONT_SANS}`;
      ctx.fillText(label, px + 36, 1);
      ctx.restore();
    }
  }

  // 5. Bottom Live PnL + End-Reveal Card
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

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#9aa1ad";
  ctx.font = `700 19px ${FONT_SANS}`;
  ctx.fillText(
    `2026 Solana Equities Wrapped · Top: ${data.topStockSymbol || "NVDAx"}`,
    W / 2,
    cardY + 50
  );

  const pnlStr = fmtSignedUsd(curPnl, 2);
  const pctStr = `${curPct >= 0 ? "▲" : "▼"} ${Math.abs(curPct).toFixed(1)}%`;

  ctx.font = `800 60px ${FONT_SANS}`;
  const pnlW = ctx.measureText(pnlStr).width;
  ctx.font = `700 24px ${FONT_SANS}`;
  const pctW = ctx.measureText(`(${pctStr})`).width;
  const totalRowW = pnlW + 16 + pctW;
  const fitScale = totalRowW > cardW - 48 ? (cardW - 48) / totalRowW : 1;

  ctx.save();
  ctx.translate(W / 2, cardY + 132);
  ctx.scale(fitScale, fitScale);
  const startX = -totalRowW / 2;

  ctx.textAlign = "left";
  ctx.fillStyle = isPositive ? "#22c58b" : "#f0565c";
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillText(pnlStr, startX, 0);

  ctx.fillStyle = "#d1d5db";
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillText(`(${pctStr})`, startX + pnlW + 16, 6);
  ctx.restore();

  // End-of-slide 3-column metrics reveal (7.5s -> 8.4s)
  const revealT = easeOutCubic((localMs - 7500) / 900);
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
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.fillText(c.label, cx, cardY + 252 + shiftY);

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 25px ${FONT_SANS}`;
    ctx.fillText(c.val, cx, cardY + 294 + shiftY);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#7c8492";
  ctx.font = `600 14px ${FONT_SANS}`;
  ctx.fillText(
    `Top Issuer: ${data.topIssuer || "Solana RWA"} · ${data.distinctStocksTraded || 0} Tokenized Equities Traded`,
    W / 2,
    cardY + 344 + shiftY
  );
  ctx.restore();

  // 6. Signature Bottom DeepSight Amber Footer Bar
  const barY = 1172;
  const barH = H - barY;
  const barGrad = ctx.createLinearGradient(0, barY, W, barY);
  barGrad.addColorStop(0, "#f59233");
  barGrad.addColorStop(1, "#e06d1b");
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, barY, W, barH);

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
  ctx.font = `800 34px ${FONT_SANS}`;
  ctx.fillText("DeepSight", logoX + logoSize + 14, barY + barH / 2 + 1);

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = `600 15px ${FONT_SANS}`;
  ctx.fillText("2026 Solana Equities Wrapped", W - 32, barY + barH / 2 - 14);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 19px ${FONT_SANS}`;
  ctx.fillText("Data by CoinGecko API", W - 32, barY + barH / 2 + 14);
  ctx.textAlign = "left";
}

function drawSlide5PnlStars(ctx, data, t) {
  // Deep Jet Black background + sparkling 4-point stars + giant Lime PnL reveal
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const pnl = Number(data.totalStockPnlUsd || 0);
  const pnlPos = pnl >= 0;
  const heroColor = pnlPos ? "#C8F53B" : "#FB7185";
  const twinkle = 0.72 + 0.28 * Math.sin(t * Math.PI * 6);

  drawFourPointStar(ctx, CANVAS_W - 120, 290, 56, 16, "#C8F53B", twinkle);
  drawFourPointStar(ctx, 520, 420, 18, 6, "#FF4D9E", 0.9);
  drawFourPointStar(ctx, 130, 880, 24, 8, "#C4B5FD", 0.85);
  drawFourPointStar(ctx, CANVAS_W - 150, 760, 22, 7, "#F97316", twinkle);

  const padX = 52;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillText("2026 STOCK PNL · ALL TIME", padX, 170);

  if (t < 0.30) {
    const beat = t < 0.15 ? "They say reach for the stars..." : pnlPos ? "You didn't just reach." : "You stayed in the arena.";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 46px ${FONT_SANS}`;
    drawWrappedLines(ctx, beat, padX, 230, CANVAS_W - padX * 2 - 90, 58);
  } else {
    const rev = easeOutCubic(Math.min(1, (t - 0.30) / 0.36));
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = `700 32px ${FONT_SANS}`;
    ctx.fillText("They say reach for the stars.", padX, 230);

    const animVal = pnl * rev;
    const pnlStr = fmtCompactUsd(animVal, true);
    const pFont = fitFont(ctx, pnlStr, CANVAS_W - padX * 2, 136, 68, "900", FONT_SANS);
    ctx.fillStyle = heroColor;
    ctx.font = `900 ${pFont}px ${FONT_SANS}`;
    ctx.fillText(pnlStr, padX, 340);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 46px ${FONT_SANS}`;
    drawWrappedLines(
      ctx,
      pnlPos ? "You didn't just reach. You printed." : "You traded through every session.",
      padX,
      515,
      CANVAS_W - padX * 2,
      58
    );

    const roiText = `${pnlPos ? "▲ +" : "▼ "}${Math.abs(Number(data.totalStockPnlPct || 0)).toFixed(1)}% ROI  ·  ${Number(data.winRatePct || 0)}% WIN RATE  ·  HOLDINGS ${fmtCompactUsd(data.currentHoldingsValueUsd, false)}`;
    ctx.fillStyle = "#A1A1AA";
    ctx.font = `700 18px ${FONT_MONO}`;
    drawWrappedLines(ctx, roiText, padX, 668, CANVAS_W - padX * 2, 28);

    // Glowing equity curve along bottom
    const curve = Array.isArray(data.weeklyCurve) ? data.weeklyCurve : [];
    if (curve.length >= 2) {
      const vals = curve.map((p) => Number(p.cumulativePnlUsd || 0));
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const span = Math.max(1, maxV - minV);
      const chartY = 820;
      const chartH = 260;
      const chartW = CANVAS_W - padX * 2;
      const maxIdx = Math.max(1, Math.floor((curve.length - 1) * rev));
      ctx.beginPath();
      for (let i = 0; i <= maxIdx; i++) {
        const px = padX + (i / (curve.length - 1)) * chartW;
        const py = chartY + chartH - ((vals[i] - minV) / span) * chartH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = heroColor;
      ctx.lineWidth = 6;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.shadowColor = heroColor;
      ctx.shadowBlur = 18;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSlide6TopFive(ctx, data, t) {
  // Obsidian Dark Mode finale + elevated #1 lime-accented hero card + crisp #2..#5 rows
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle ambient emerald/lime radial glow at top-right
  const glow = ctx.createRadialGradient(CANVAS_W * 0.78, 360, 20, CANVAS_W * 0.78, 360, 440);
  glow.addColorStop(0, "rgba(200, 245, 59, 0.11)");
  glow.addColorStop(1, "rgba(9, 9, 11, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const padX = 52;
  const top5 = getTopFive(data);

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillText("TOP TOKENIZED EQUITIES", padX, 170);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 62px ${FONT_SANS}`;
  drawWrappedLines(ctx, "Your top 5 convictions.", padX, 214, CANVAS_W - padX * 2, 72);

  // #1 Hero Card (elevated obsidian surface + Electric Lime border & rank)
  const hero = top5[0] || { symbol: data.topStockSymbol || "NVDA", sharePct: 100 };
  const cardPop = easeOutBack(Math.min(1, Math.max(0, (t - 0.14) / 0.30)));
  ctx.save();
  const cardW = CANVAS_W - padX * 2;
  const cardH = 216;
  ctx.translate(CANVAS_W / 2, 420 + cardH / 2);
  ctx.rotate(-0.02);
  ctx.scale(0.9 + 0.1 * Math.min(1.04, cardPop), 0.9 + 0.1 * Math.min(1.04, cardPop));
  roundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 28);
  ctx.fillStyle = "#151820";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#C8F53B";
  ctx.stroke();

  ctx.fillStyle = "#C8F53B";
  ctx.font = `900 84px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("1", -cardW / 2 + 34, -cardH / 2 + 22);

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText(`${hero.sharePct}% OF PORTFOLIO`, cardW / 2 - 34, -cardH / 2 + 34);

  const symFont = fitFont(ctx, String(hero.symbol).toUpperCase(), cardW - 68, 66, 38, "900", FONT_SANS);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 ${symFont}px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(String(hero.symbol).toUpperCase(), -cardW / 2 + 34, -cardH / 2 + 114);
  ctx.restore();

  // #2 to #5 crisp dark-mode rows
  top5.slice(1, 5).forEach((item, idx) => {
    const rowAlpha = easeOutCubic(Math.min(1, Math.max(0, (t - (0.30 + idx * 0.08)) / 0.22)));
    const ry = 690 + idx * 96;
    ctx.save();
    ctx.globalAlpha = rowAlpha;
    ctx.fillStyle = "#C8F53B";
    ctx.font = `900 42px ${FONT_SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(String(idx + 2), padX + 8, ry);

    ctx.fillStyle = "#F4F4F5";
    ctx.font = `900 44px ${FONT_SANS}`;
    ctx.fillText(String(item.symbol).toUpperCase(), padX + 84, ry);

    ctx.fillStyle = "#A1A1AA";
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`${item.sharePct}%`, CANVAS_W - padX, ry);

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, ry + 44);
    ctx.lineTo(CANVAS_W - padX, ry + 44);
    ctx.stroke();
    ctx.restore();
  });

  // Bottom DeepSight footer bar (dark mode)
  ctx.fillStyle = "#F4F4F5";
  ctx.font = `800 22px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("deepsight.incepture.dev", padX, CANVAS_H - 80);
  ctx.fillStyle = "#A1A1AA";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText("2026 WRAPPED", CANVAS_W - padX, CANVAS_H - 78);
  ctx.restore();
}

export function renderWrappedFrame(ctx, data, elapsedMs) {
  const clamped = Math.max(0, Math.min(DURATION_MS, elapsedMs));
  let slideIdx = SLIDE_DURATIONS_MS.length - 1;
  for (let i = 0; i < SLIDE_DURATIONS_MS.length; i++) {
    if (clamped < SLIDE_STARTS_MS[i] + SLIDE_DURATIONS_MS[i]) {
      slideIdx = i;
      break;
    }
  }
  const localMs = clamped - SLIDE_STARTS_MS[slideIdx];
  const localT = Math.min(1, Math.max(0, localMs / SLIDE_DURATIONS_MS[slideIdx]));

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const isDarkBg = slideIdx === 1 || slideIdx === 5 || slideIdx === 6 || slideIdx === 7;
  if (slideIdx === 0) drawSlide0Intro(ctx, data, localT);
  else if (slideIdx === 1) drawSlide1Streak(ctx, data, localT);
  else if (slideIdx === 2) drawSlide2Trades(ctx, data, localT);
  else if (slideIdx === 3) drawSlide3PeakMonth(ctx, data, localT);
  else if (slideIdx === 4) drawSlide4PeakDay(ctx, data, localT);
  else if (slideIdx === 5) drawSlide5InvestingJourney(ctx, data, localMs);
  else if (slideIdx === 6) drawSlide5PnlStars(ctx, data, localT);
  else drawSlide6TopFive(ctx, data, localT);

  drawChrome(ctx, slideIdx, localT, isDarkBg, { hideTopMeta: slideIdx === 5 });
}

export function createWrappedVideoPlayer(canvas, data, { onProgress, onSlideChange, onComplete, onRecordingReady } = {}) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");

  let rafId = null;
  let recordHeartbeatId = null;
  let startTs = 0;
  let elapsed = 0;
  let isMuted = false;

  let audioCtx = null;
  let audioSource = null;
  let gainNode = null;
  let mediaStreamDest = null;

  let hasAutoRecorded = false;
  let didScrubOrPause = false;
  let activeRecorder = null;
  let recordedResult = null;
  let recordingPromise = null;

  const slug = String(data.displayLabel || "wallet").replace(/[^a-z0-9._-]/gi, "").slice(0, 20) || "wallet";

  const clearRecordHeartbeat = () => {
    if (recordHeartbeatId) {
      clearInterval(recordHeartbeatId);
      recordHeartbeatId = null;
    }
  };

  const stopAudio = () => {
    if (audioSource) {
      try { audioSource.stop(); } catch (_) {}
      try { audioSource.disconnect(); } catch (_) {}
      audioSource = null;
    }
  };

  const abortActiveRecorder = () => {
    clearRecordHeartbeat();
    if (activeRecorder) {
      const rec = activeRecorder;
      activeRecorder = null;
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      if (rec.state !== "inactive") {
        try { rec.stop(); } catch (_) {}
      }
    }
    recordingPromise = null;
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    clearRecordHeartbeat();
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
      if (audioCtx.state !== "running") return null;
      const buf = await preloadAudioBuffer(audioCtx);
      if (!buf) return null;

      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = buf;
      audioSource.loop = true;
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
    // Prefer widely-supported WebM codecs before experimental MP4 so MediaRecorder never stalls
    const mimeCandidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";

    const videoStream = canvas.captureStream(30);
    const tracks = [...videoStream.getVideoTracks()];
    if (audioStream && audioCtx && audioCtx.state === "running") {
      const aTracks = audioStream.getAudioTracks();
      if (aTracks.length > 0) tracks.push(aTracks[0]);
    }
    const combinedStream = new MediaStream(tracks);

    try {
      const recorder = new MediaRecorder(
        combinedStream,
        mimeType ? { mimeType, videoBitsPerSecond: 4_000_000 } : { videoBitsPerSecond: 4_000_000 }
      );
      const chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      activeRecorder = recorder;
      recordingPromise = new Promise((resolve) => {
        let settled = false;
        const finish = (val) => {
          if (settled) return;
          settled = true;
          clearRecordHeartbeat();
          if (activeRecorder === recorder) activeRecorder = null;
          resolve(val);
        };
        recorder.onstop = () => {
          const finalType = mimeType || "video/webm";
          const blob = new Blob(chunks, { type: finalType });
          if (blob.size > 0) {
            recordedResult = {
              blob,
              ext,
              mimeType: finalType,
              filename: `deepsight-2026-wrapped-${slug}.${ext}`,
            };
            onRecordingReady?.(recordedResult);
            finish(recordedResult);
          } else {
            finish(null);
          }
        };
        recorder.onerror = () => finish(null);
      });
      recorder.start(250);
    } catch (_) {
      activeRecorder = null;
      recordingPromise = null;
    }
  };

  const finishRecordingIfActive = (immediate = false) => {
    clearRecordHeartbeat();
    const rec = activeRecorder;
    if (!rec || rec.state !== "recording") return;
    const doStop = () => {
      if (rec.state === "recording") {
        try { rec.requestData?.(); } catch (_) {}
        try { rec.stop(); } catch (_) {}
      }
    };
    if (immediate) doStop();
    else setTimeout(doStop, 180);
  };

  const advanceFrame = (now) => {
    if (!startTs) startTs = now - elapsed;
    elapsed = Math.min(DURATION_MS, now - startTs);
    renderWrappedFrame(ctx, data, elapsed);
    onProgress?.(elapsed / DURATION_MS);
    onSlideChange?.(getCurrentSlideIndex(), SLIDE_DURATIONS_MS.length);

    if (elapsed >= DURATION_MS) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      clearRecordHeartbeat();
      stopAudio();
      finishRecordingIfActive(false);
      onComplete?.();
      return true;
    }
    return false;
  };

  const play = async (fromStart = true) => {
    stopLoop();
    await preloadLogo();
    if (fromStart) {
      elapsed = 0;
      didScrubOrPause = false;
    }
    startTs = 0;

    renderWrappedFrame(ctx, data, elapsed);

    const audioStream = await startLoopingAudio();

    if (!hasAutoRecorded && fromStart) {
      hasAutoRecorded = true;
      startAutoRecording(audioStream);
    }

    // Fallback interval heartbeat keeps frames advancing during recording even if tab is backgrounded
    if (activeRecorder && activeRecorder.state === "recording") {
      clearRecordHeartbeat();
      recordHeartbeatId = setInterval(() => {
        if (!activeRecorder || activeRecorder.state !== "recording") {
          clearRecordHeartbeat();
          return;
        }
        advanceFrame(performance.now());
      }, 50);
    }

    const step = (now) => {
      const done = advanceFrame(now);
      if (!done) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
  };

  const seekToSlide = (idx, { endOfSlide = false } = {}) => {
    const safeIdx = Math.max(0, Math.min(SLIDE_STARTS_MS.length - 1, idx));
    didScrubOrPause = true;
    if (endOfSlide) {
      stopLoop();
      elapsed = SLIDE_STARTS_MS[safeIdx] + SLIDE_DURATIONS_MS[safeIdx] - 40;
      startTs = performance.now() - elapsed;
      renderWrappedFrame(ctx, data, elapsed);
      onProgress?.(elapsed / DURATION_MS);
      onSlideChange?.(safeIdx, SLIDE_DURATIONS_MS.length);
      return;
    }
    elapsed = SLIDE_STARTS_MS[safeIdx] + 40;
    startTs = performance.now() - elapsed;
    renderWrappedFrame(ctx, data, elapsed);
    onProgress?.(elapsed / DURATION_MS);
    onSlideChange?.(safeIdx, SLIDE_DURATIONS_MS.length);
    if (!rafId) {
      play(false);
    }
  };

  const getCurrentSlideIndex = () => {
    for (let i = SLIDE_STARTS_MS.length - 1; i >= 0; i--) {
      if (elapsed >= SLIDE_STARTS_MS[i]) return i;
    }
    return 0;
  };

  const setMuted = (muted) => {
    isMuted = Boolean(muted);
    if (gainNode) gainNode.gain.value = isMuted ? 0 : 0.75;
    return isMuted;
  };

  const getRecordingState = () => ({
    ready: Boolean(recordedResult),
    recording: Boolean(activeRecorder && activeRecorder.state === "recording"),
    progressPct: Math.min(99, Math.max(0, Math.round((elapsed / DURATION_MS) * 100))),
  });

  const getRecordedVideo = async () => {
    if (recordedResult?.blob && recordedResult.blob.size > 0) return recordedResult;
    const isCleanlyRecording =
      Boolean(recordingPromise) &&
      Boolean(activeRecorder && activeRecorder.state === "recording") &&
      Boolean(rafId || recordHeartbeatId) &&
      !didScrubOrPause;

    if (!isCleanlyRecording) {
      abortActiveRecorder();
      recordedResult = null;
      hasAutoRecorded = false;
      didScrubOrPause = false;
      await play(true);
    }
    if (!recordingPromise) return null;

    const currentPromise = recordingPromise;
    const timeoutId = setTimeout(() => {
      if (!recordedResult && activeRecorder && activeRecorder.state === "recording") {
        finishRecordingIfActive(true);
      }
    }, DURATION_MS + 6_000);
    try {
      return await currentPromise;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const downloadRecordedVideo = async () => {
    const rec = await getRecordedVideo();
    if (!rec?.blob) {
      throw new Error("Video recording is unavailable in this browser. Try Chrome, Edge, or Brave, or use PNG.");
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
    nextSlide: () => seekToSlide(getCurrentSlideIndex() + 1, { endOfSlide: false }),
    prevSlide: () => seekToSlide(getCurrentSlideIndex() - 1, { endOfSlide: true }),
    seekToSlide,
    getSlideCount: () => SLIDE_DURATIONS_MS.length,
    getRecordingState,
    getRecordedVideo,
    downloadRecordedVideo,
    downloadFinalPng,
  };
}
