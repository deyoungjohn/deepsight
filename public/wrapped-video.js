/**
 * DeepSight Equities — 2026 Solana Stock Trading Wrapped Kinetic 9:16 Video Engine (720×1280).
 * - 7 color-blocked kinetic slides (Emerald, Cobalt, Hot Pink, Orange, Lavender, Jet Black, Warm Cream)
 * - Instagram-style top story progress bars + smooth wipe transitions + animated number counters
 * - Looping background audio (/wrapped-audio.mp3) muxed into the recorded video via Web Audio API
 * - Records automatically during FIRST playback so Download Video & Share to X are instant
 */

const CANVAS_W = 720;
const CANVAS_H = 1280;
const SLIDE_DURATIONS_MS = [2400, 2600, 2600, 2600, 2600, 2800, 2900];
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

function drawChrome(ctx, slideIdx, localT, isDarkBg) {
  const padX = 44;
  const barY = 36;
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
  // Warm Cream background + tilted black #1 hero card + #2..#5 rows
  ctx.fillStyle = "#F5F3EE";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const padX = 52;
  const top5 = getTopFive(data);

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(9,9,11,0.58)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillText("TOP TOKENIZED EQUITIES", padX, 170);

  ctx.fillStyle = "#09090B";
  ctx.font = `900 64px ${FONT_SANS}`;
  drawWrappedLines(ctx, "These five spoke back.", padX, 214, CANVAS_W - padX * 2, 74);

  // #1 Hero Card (tilted jet black with Electric Lime text)
  const hero = top5[0] || { symbol: data.topStockSymbol || "NVDA", sharePct: 100 };
  const cardPop = easeOutBack(Math.min(1, Math.max(0, (t - 0.14) / 0.30)));
  ctx.save();
  const cardW = CANVAS_W - padX * 2;
  const cardH = 216;
  ctx.translate(CANVAS_W / 2, 420 + cardH / 2);
  ctx.rotate(-0.025);
  ctx.scale(0.9 + 0.1 * Math.min(1.04, cardPop), 0.9 + 0.1 * Math.min(1.04, cardPop));
  roundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 28);
  ctx.fillStyle = "#09090B";
  ctx.fill();

  ctx.fillStyle = "#C8F53B";
  ctx.font = `900 84px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("1", -cardW / 2 + 34, -cardH / 2 + 22);

  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textAlign = "right";
  ctx.fillText(`${hero.sharePct}% OF PORTFOLIO`, cardW / 2 - 34, -cardH / 2 + 34);

  const symFont = fitFont(ctx, String(hero.symbol).toUpperCase(), cardW - 68, 66, 38, "900", FONT_SANS);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 ${symFont}px ${FONT_SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(String(hero.symbol).toUpperCase(), -cardW / 2 + 34, -cardH / 2 + 114);
  ctx.restore();

  // #2 to #5 clean rows
  top5.slice(1, 5).forEach((item, idx) => {
    const rowAlpha = easeOutCubic(Math.min(1, Math.max(0, (t - (0.30 + idx * 0.08)) / 0.22)));
    const ry = 690 + idx * 96;
    ctx.save();
    ctx.globalAlpha = rowAlpha;
    ctx.fillStyle = "#09090B";
    ctx.font = `900 44px ${FONT_SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(String(idx + 2), padX + 8, ry);
    ctx.fillText(String(item.symbol).toUpperCase(), padX + 84, ry);

    ctx.fillStyle = "rgba(9,9,11,0.58)";
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(`${item.sharePct}%`, CANVAS_W - padX, ry);

    ctx.strokeStyle = "rgba(9,9,11,0.12)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, ry + 44);
    ctx.lineTo(CANVAS_W - padX, ry + 44);
    ctx.stroke();
    ctx.restore();
  });

  // Bottom DeepSight footer bar
  ctx.fillStyle = "#09090B";
  ctx.font = `800 22px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("deepsight.incepture.dev", padX, CANVAS_H - 80);
  ctx.fillStyle = "rgba(9,9,11,0.62)";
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

  const isDarkBg = slideIdx === 1 || slideIdx === 5;
  if (slideIdx === 0) drawSlide0Intro(ctx, data, localT);
  else if (slideIdx === 1) drawSlide1Streak(ctx, data, localT);
  else if (slideIdx === 2) drawSlide2Trades(ctx, data, localT);
  else if (slideIdx === 3) drawSlide3PeakMonth(ctx, data, localT);
  else if (slideIdx === 4) drawSlide4PeakDay(ctx, data, localT);
  else if (slideIdx === 5) drawSlide5PnlStars(ctx, data, localT);
  else drawSlide6TopFive(ctx, data, localT);

  drawChrome(ctx, slideIdx, localT, isDarkBg);
}

export function createWrappedVideoPlayer(canvas, data, { onProgress, onComplete, onRecordingReady } = {}) {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");

  let rafId = null;
  let startTs = 0;
  let elapsed = 0;
  let isMuted = false;

  let audioCtx = null;
  let audioSource = null;
  let gainNode = null;
  let mediaStreamDest = null;

  let hasAutoRecorded = false;
  let activeRecorder = null;
  let recordedResult = null;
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

  const seekToSlide = (idx) => {
    const safeIdx = Math.max(0, Math.min(SLIDE_STARTS_MS.length - 1, idx));
    elapsed = SLIDE_STARTS_MS[safeIdx] + 40;
    startTs = performance.now() - elapsed;
    renderWrappedFrame(ctx, data, elapsed);
    onProgress?.(elapsed / DURATION_MS);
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

  const getRecordedVideo = async () => {
    if (recordedResult) return recordedResult;
    if (recordingPromise) return recordingPromise;
    hasAutoRecorded = false;
    await play(true);
    return recordingPromise;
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
    nextSlide: () => seekToSlide(getCurrentSlideIndex() + 1),
    prevSlide: () => seekToSlide(getCurrentSlideIndex() - 1),
    seekToSlide,
    getSlideCount: () => SLIDE_DURATIONS_MS.length,
    getRecordedVideo,
    downloadRecordedVideo,
    downloadFinalPng,
  };
}
