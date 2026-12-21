/**
 * Shared internal helpers for DataVis color scale generators.
 */

import { simulatePrintColor } from "../cmyk/cmyk.js";
import {
  clamp,
  lerp,
  mod,
  rgbToHex,
  rgbToOklab,
  toe,
} from "../color/conversions.js";
import { gamutSafe } from "../gamut/mapping.js";

export const normalizeStepCount = (steps, fallback = 7) => {
  const num = Number(steps);
  if (!Number.isFinite(num) || num < 1) {
    return fallback;
  }
  return Math.max(1, Math.round(num));
};

export const oklabToOklch = (l, a, b) => {
  const c = Math.hypot(a, b);
  const h = mod((Math.atan2(b, a) * 180) / Math.PI, 360);
  return [l, c, h];
};

export const rgbToToeOklab = (rgb) => {
  const lab = rgbToOklab(rgb);
  return [toe(lab[0]), lab[1], lab[2]];
};

export const mapAndFormatStep = (
  l,
  c,
  h,
  targetGamut,
  softProof,
  extra = {}
) => {
  const mapped = gamutSafe(l, c, h, targetGamut);
  const rgb = softProof ? simulatePrintColor(mapped) : mapped;
  return {
    rgb,
    hex: rgbToHex(rgb),
    l: Math.round(l * 100),
    c: Number(c.toFixed(3)),
    h: Math.round(h),
    ...extra,
  };
};

export const resolveHueAnchorBounds = (baseL, invert) => {
  const lightEnd = clamp(Math.max(0.95, baseL + 0.14), 0.92, 0.97);
  const darkEnd = clamp(Math.min(0.32, baseL * 0.48), 0.24, 0.36);
  const lrMin = toe(invert ? darkEnd : lightEnd);
  const lrMax = toe(invert ? lightEnd : darkEnd);

  const baseLr = toe(clamp(baseL, darkEnd + 0.04, lightEnd - 0.04));
  const anchorT = clamp((baseLr - lrMin) / (lrMax - lrMin || 1), 0.22, 0.78);
  const anchorFromLight = invert ? 1 - anchorT : anchorT;

  return { lrMin, lrMax, anchorFromLight };
};

export const computeSingleHueChroma = (
  tFromLight,
  anchorFromLight,
  baseC,
  tintC,
  deepC
) => {
  if (tFromLight <= anchorFromLight) {
    const u = anchorFromLight > 1e-4 ? tFromLight / anchorFromLight : 1;
    return lerp(tintC, baseC, u ** 0.75);
  }
  const denom = 1 - anchorFromLight;
  const u = denom > 1e-4 ? (tFromLight - anchorFromLight) / denom : 1;
  return lerp(baseC, deepC, u ** 1.1);
};
