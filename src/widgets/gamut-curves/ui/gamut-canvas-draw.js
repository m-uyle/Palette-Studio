/**
 * Pure 2D Canvas geometry & drawing helpers for the OKLCH Gamut Slice.
 */

import {
  clamp,
  findGamutCusp,
  getHarmonicTonalText,
  maxPrintChroma,
  rgbToHex,
  rgbToOklch,
  toneHueShift,
} from "../../../entities/palette/index.js";
import { getSwatchEdgeColor } from "../../../shared/ui/swatch-edge/index.js";
import { L_SAMPLES } from "./gamut-field-cache.js";

const PAD = Object.freeze({ top: 12, right: 14, bottom: 14, left: 14 });
const MIN_PLOT_SIZE = 40;
const NODE_RADIUS = 9;
const ANCHOR_RADIUS = 16;
const NODE_STROKE_WIDTH = 2;
const ANCHOR_STROKE_WIDTH = 3;
const SRGB_STROKE_WIDTH = 1.5;
const PRINT_STROKE_WIDTH = 1.75;
const ANCHOR_FONT_SPEC = "700 10px";

const SRGB_GRAD_STOPS = Object.freeze([
  Object.freeze([0, "rgb(0 0 0 / 55%)"]),
  Object.freeze([0.46, "rgb(0 0 0 / 50%)"]),
  Object.freeze([0.54, "rgb(255 255 255 / 65%)"]),
  Object.freeze([1, "rgb(255 255 255 / 75%)"]),
]);

export const NODE_HIT_RADIUS = 11;
export const ANCHOR_HIT_RADIUS = 18;
export const CUSP_HIT_RADIUS = 11;

export const getPlotRect = (width, height) => ({
  x: PAD.left,
  y: PAD.top,
  w: Math.max(MIN_PLOT_SIZE, width - PAD.left - PAD.right),
  h: Math.max(MIN_PLOT_SIZE, height - PAD.top - PAD.bottom),
});

// X = Lightness [1..0] (light left to dark right, matching tonal scale), Y = Chroma [0..maxC]
const toCanvasX = (l, rect) => rect.x + (1 - clamp(l, 0, 1)) * rect.w;
const toCanvasY = (c, rect, maxC) =>
  rect.y + (1 - clamp(c / maxC, 0, 1)) * rect.h;
export const toLightness = (px, rect) =>
  clamp(1 - (px - rect.x) / rect.w, 0, 1);
export const toChroma = (py, rect, maxC) =>
  clamp(1 - (py - rect.y) / rect.h, 0, 1) * maxC;

const traceCurvePath = (ctx, rect, maxC, sampleChroma, cuspPt = null) => {
  ctx.beginPath();
  let prevL = 0;
  let cuspInserted = !cuspPt;
  for (let i = 0; i <= L_SAMPLES; i += 1) {
    const l = i / L_SAMPLES;
    if (!cuspInserted && cuspPt.l > prevL && cuspPt.l < l) {
      ctx.lineTo(toCanvasX(cuspPt.l, rect), toCanvasY(cuspPt.c, rect, maxC));
      cuspInserted = true;
    }
    const x = toCanvasX(l, rect);
    const y = toCanvasY(sampleChroma(i, l), rect, maxC);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
    prevL = l;
  }
};

export const drawGridLines = (ctx, rect, maxC, borderSubtle) => {
  ctx.strokeStyle = borderSubtle;
  ctx.lineWidth = 1;
  for (const lTick of [0, 0.25, 0.5, 0.75, 1]) {
    const x = Math.round(toCanvasX(lTick, rect)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, rect.y);
    ctx.lineTo(x, rect.y + rect.h);
    ctx.stroke();
  }
  const cStep = maxC <= 0.25 ? 0.05 : 0.1;
  for (let cTick = 0; cTick <= maxC + 0.001; cTick += cStep) {
    const y = Math.round(toCanvasY(cTick, rect, maxC)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(rect.x, y);
    ctx.lineTo(rect.x + rect.w, y);
    ctx.stroke();
  }
};

export const drawP3Field = (ctx, fieldCache, rect, maxC) => {
  ctx.save();
  traceCurvePath(
    ctx,
    rect,
    maxC,
    (i) => fieldCache.p3Boundary[i],
    fieldCache.p3CuspPt
  );
  ctx.lineTo(toCanvasX(1, rect), toCanvasY(0, rect, maxC));
  ctx.lineTo(toCanvasX(0, rect), toCanvasY(0, rect, maxC));
  ctx.closePath();
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fieldCache.offscreen, rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
};

export const drawSrgbBoundaryCurve = (ctx, fieldCache, rect, maxC) => {
  ctx.save();
  const srgbGrad = ctx.createLinearGradient(
    toCanvasX(1, rect),
    0,
    toCanvasX(0, rect),
    0
  );
  for (const [stop, color] of SRGB_GRAD_STOPS) {
    srgbGrad.addColorStop(stop, color);
  }
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = srgbGrad;
  ctx.lineWidth = SRGB_STROKE_WIDTH;
  traceCurvePath(
    ctx,
    rect,
    maxC,
    (i) => fieldCache.srgbBoundary[i],
    fieldCache.srgbCuspPt
  );
  ctx.stroke();
  ctx.restore();
};

export const drawPrintBoundaryCurve = (
  ctx,
  rect,
  anchorH,
  anchorL,
  anchorC,
  hueDrift,
  maxC,
  brandColor
) => {
  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.strokeStyle = brandColor;
  ctx.lineWidth = PRINT_STROKE_WIDTH;
  traceCurvePath(ctx, rect, maxC, (_i, l) => {
    const hAtL = anchorH + toneHueShift(anchorL, anchorH, l, anchorC, hueDrift);
    return maxPrintChroma(l, hAtL);
  });
  ctx.stroke();
  ctx.restore();
};

export const resolveRenderedCusp = (rect, anchorH, gamutTarget, maxC) => {
  const cusp = findGamutCusp(anchorH, gamutTarget);
  if (cusp && Number.isFinite(cusp.peakC) && Number.isFinite(cusp.peakL)) {
    return {
      x: toCanvasX(cusp.peakL, rect),
      y: toCanvasY(cusp.peakC, rect, maxC),
      l: cusp.peakL,
      c: cusp.peakC,
    };
  }
  return null;
};

export const drawTonalNodes = (ctx, shades, rect, maxC) => {
  if (shades.length === 0) {
    return { points: [], anchorStep: "" };
  }
  const points = shades.map((s) => {
    const [sl, sc] = rgbToOklch(s.rgb);
    return {
      x: toCanvasX(sl, rect),
      y: toCanvasY(sc, rect, maxC),
      l: sl,
      c: sc,
      rgb: s.rgb,
      // Compare against the node's own color because it sits on the matching gamut field.
      edgeColor: getSwatchEdgeColor(s.rgb, s.rgb),
      hex: rgbToHex(s.rgb),
      step: s.step,
      isAnchor: Boolean(s.isAnchor),
    };
  });

  let anchorStep = "";
  ctx.save();
  for (const pt of points) {
    if (pt.isAnchor) {
      anchorStep = String(pt.step);
    } else {
      ctx.fillStyle = pt.hex;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, NODE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      if (pt.edgeColor !== "transparent") {
        ctx.strokeStyle = pt.edgeColor;
        ctx.lineWidth = NODE_STROKE_WIDTH;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  return { points, anchorStep };
};

export const drawAnchorNode = (
  ctx,
  activeRgb,
  anchorL,
  anchorC,
  anchorStep,
  rect,
  maxC,
  fontFamily
) => {
  const ax = toCanvasX(anchorL, rect);
  const ay = toCanvasY(anchorC, rect, maxC);
  const anchorEdge = getSwatchEdgeColor(activeRgb, activeRgb);
  ctx.save();
  ctx.fillStyle = rgbToHex(activeRgb);
  ctx.beginPath();
  ctx.arc(ax, ay, ANCHOR_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  if (anchorEdge !== "transparent") {
    ctx.strokeStyle = anchorEdge;
    ctx.lineWidth = ANCHOR_STROKE_WIDTH;
    ctx.stroke();
  }
  if (anchorStep) {
    ctx.fillStyle = getHarmonicTonalText(activeRgb);
    ctx.font = `${ANCHOR_FONT_SPEC} ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(anchorStep, ax, ay + 0.5);
  }
  ctx.restore();
};
