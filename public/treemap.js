/**
 * Zero-dependency Bruls–Huizing–van Wijk Squarified Treemap layout + SVG sparkline renderer
 * for DeepSight Equities 100-RWA Heatmap.
 */

function worstAspectRatio(row, sideLength) {
  if (row.length === 0 || sideLength <= 0) return Infinity;
  let sum = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const item of row) {
    const a = item._area;
    sum += a;
    if (a < minVal) minVal = a;
    if (a > maxVal) maxVal = a;
  }
  if (sum <= 0 || minVal <= 0) return Infinity;
  const s2 = sideLength * sideLength;
  const sum2 = sum * sum;
  return Math.max((s2 * maxVal) / sum2, sum2 / (s2 * minVal));
}

function layoutRow(row, rect, out) {
  const sum = row.reduce((acc, it) => acc + it._area, 0);
  if (sum <= 0 || rect.w <= 0 || rect.h <= 0) return rect;

  if (rect.w >= rect.h) {
    // Lay out vertically along the left edge
    const stripW = sum / rect.h;
    let cy = rect.y;
    for (const it of row) {
      const h = stripW > 0 ? it._area / stripW : 0;
      out.push({
        item: it.item,
        x: rect.x,
        y: cy,
        w: stripW,
        h,
      });
      cy += h;
    }
    return { x: rect.x + stripW, y: rect.y, w: Math.max(0, rect.w - stripW), h: rect.h };
  }

  // Lay out horizontally along the top edge
  const stripH = sum / rect.w;
  let cx = rect.x;
  for (const it of row) {
    const w = stripH > 0 ? it._area / stripH : 0;
    out.push({
      item: it.item,
      x: cx,
      y: rect.y,
      w,
      h: stripH,
    });
    cx += w;
  }
  return { x: rect.x, y: rect.y + stripH, w: rect.w, h: Math.max(0, rect.h - stripH) };
}

/**
 * Computes percentage-positioned squarified treemap rectangles.
 * @param {Array<{weight: number}>} items - Items already ordered descending by importance.
 * @param {number} [canvasW=1000] - Virtual aspect width.
 * @param {number} [canvasH=580] - Virtual aspect height.
 * @returns {Array<{item: any, leftPct: number, topPct: number, widthPct: number, heightPct: number, areaPct: number}>}
 */
export function computeSquarifiedTreemap(items, canvasW = 1000, canvasH = 580) {
  if (!Array.isArray(items) || items.length === 0) return [];

  // Dampen extreme power-law outliers slightly with power 0.72 so #20 remains readable while #1 is clearly dominant
  const rawWeights = items.map((it) => Math.max(0, Number(it.weight) || 0));
  const maxW = Math.max(...rawWeights, 0);
  const effective = items.map((item, idx) => {
    const w = rawWeights[idx];
    const scaled = maxW > 0 && w > 0 ? Math.pow(w, 0.58) : Math.max(1, items.length - idx);
    return { item, scaled };
  });

  const totalScaled = effective.reduce((acc, e) => acc + e.scaled, 0);
  const totalArea = canvasW * canvasH;
  const nodes = effective.map((e) => ({
    item: e.item,
    _area: (e.scaled / totalScaled) * totalArea,
  }));

  const placed = [];
  let rect = { x: 0, y: 0, w: canvasW, h: canvasH };
  let row = [];

  for (const node of nodes) {
    const shortSide = Math.min(rect.w, rect.h);
    if (row.length === 0) {
      row.push(node);
      continue;
    }
    const currentWorst = worstAspectRatio(row, shortSide);
    const nextRow = [...row, node];
    const nextWorst = worstAspectRatio(nextRow, shortSide);
    if (nextWorst <= currentWorst) {
      row = nextRow;
    } else {
      rect = layoutRow(row, rect, placed);
      row = [node];
    }
  }
  if (row.length > 0) {
    layoutRow(row, rect, placed);
  }

  return placed.map((p) => ({
    item: p.item,
    leftPct: Number(((p.x / canvasW) * 100).toFixed(4)),
    topPct: Number(((p.y / canvasH) * 100).toFixed(4)),
    widthPct: Number(((p.w / canvasW) * 100).toFixed(4)),
    heightPct: Number(((p.h / canvasH) * 100).toFixed(4)),
    areaPct: Number((((p.w * p.h) / totalArea) * 100).toFixed(2)),
  }));
}

/**
 * Renders a crisp inline SVG sparkline for treemap tiles.
 */
export function renderSparklineSvg(points, strokeColor) {
  if (!Array.isArray(points) || points.length < 2) return "";
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const W = 120;
  const H = 36;
  const pad = 2;
  const coords = points.map((v, i) => {
    const x = pad + (i / (points.length - 1)) * (W - pad * 2);
    const y = H - pad - ((v - min) / span) * (H - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg class="tm-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${strokeColor}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" points="${coords.join(" ")}"/></svg>`;
}
