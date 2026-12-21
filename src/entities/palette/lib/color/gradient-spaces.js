/**
 * Multi-space Color Interpolation (sRGB, OKLab, OKLCH, CIE LCH, HSL, OKHSV)
 * Pure color-space conversions and interpolation used by gradient exporters.
 */

import { findCusp } from "../gamut/boundaries.js";
import {
  clamp,
  lerp,
  linearToSrgb,
  mod,
  oklabToLinearSrgb,
  oklchToRgb,
  rgbToOklab,
  rgbToOklch,
  srgbToLinear,
  toe,
  toeInv,
} from "./conversions.js";

const D65_XN = 0.950_47;
const D65_YN = 1;
const D65_ZN = 1.088_83;
const LAB_EPSILON = 216 / 24_389;
const LAB_KAPPA = 24_389 / 27;

export const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);

export const clampRgb = (rgb) => [
  clamp01(rgb[0]),
  clamp01(rgb[1]),
  clamp01(rgb[2]),
];

export const normHue = (h) => mod(h, 360);

const lerpHueShortest = (hA, hB, t) => {
  const diff = ((hB - hA + 540) % 360) - 180;
  return normHue(hA + diff * t);
};

const resolveHuePair = (hA, isAchA, hB, isAchB) => {
  if (isAchA && isAchB) {
    return [0, 0];
  }
  if (isAchA) {
    return [hB, hB];
  }
  if (isAchB) {
    return [hA, hA];
  }
  return [hA, hB];
};

export const rgbToHsl = (rgb) => {
  const [r, g, b] = clampRgb(rgb);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d < 1e-6) {
    return [0, 0, l];
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  return [h * 60, clamp01(s), clamp01(l)];
};

const hslToRgb = (h, s, l) => {
  const safeS = clamp01(s);
  const safeL = clamp01(l);
  if (safeS < 1e-6) {
    return [safeL, safeL, safeL];
  }
  const q = safeL < 0.5 ? safeL * (1 + safeS) : safeL + safeS - safeL * safeS;
  const p = 2 * safeL - q;
  const hk = normHue(h) / 360;

  const hue2rgb = (t) => {
    const wrapped = (t + 1) % 1;
    if (wrapped < 1 / 6) {
      return p + (q - p) * 6 * wrapped;
    }
    if (wrapped < 0.5) {
      return q;
    }
    if (wrapped < 2 / 3) {
      return p + (q - p) * (2 / 3 - wrapped) * 6;
    }
    return p;
  };

  return clampRgb([hue2rgb(hk + 1 / 3), hue2rgb(hk), hue2rgb(hk - 1 / 3)]);
};

export const rgbToLch = (rgb) => {
  const [sr, sg, sb] = clampRgb(rgb);
  const r = srgbToLinear(sr);
  const g = srgbToLinear(sg);
  const b = srgbToLinear(sb);

  const x = (0.412_456_4 * r + 0.357_576_1 * g + 0.180_437_5 * b) / D65_XN;
  const y = (0.212_672_9 * r + 0.715_152_2 * g + 0.072_175 * b) / D65_YN;
  const z = (0.019_333_9 * r + 0.119_192 * g + 0.950_304_1 * b) / D65_ZN;

  const f = (t) =>
    t > LAB_EPSILON ? Math.cbrt(t) : (LAB_KAPPA * t + 16) / 116;
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  const l = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const bLab = 200 * (fy - fz);
  const c = Math.hypot(a, bLab);
  const h = normHue((Math.atan2(bLab, a) * 180) / Math.PI);
  return [l, c, h];
};

const lchToRgb = (l, c, h) => {
  const rad = (normHue(h) * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const bLab = c * Math.sin(rad);

  const fy = (l + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - bLab / 200;

  const inv = (t) => (t > 6 / 29 ? t ** 3 : (108 / 841) * (t - 16 / 116));
  const x = D65_XN * inv(fx);
  const y = D65_YN * inv(fy);
  const z = D65_ZN * inv(fz);

  const r = 3.240_454_2 * x - 1.537_138_5 * y - 0.498_531_4 * z;
  const g = -0.969_266 * x + 1.876_010_8 * y + 0.041_556 * z;
  const b = 0.055_643_4 * x - 0.204_025_9 * y + 1.057_225_2 * z;

  return clampRgb([linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)]);
};

const getStMid = (a, b) => {
  const s =
    0.115_169_93 +
    1 /
      (7.447_789_7 +
        4.159_012_4 * b +
        a *
          (-2.195_573_47 +
            1.751_984_01 * b +
            a *
              (-2.137_049_48 -
                10.023_010_43 * b +
                a * (-4.248_945_61 + 5.387_708_19 * b + 4.698_910_13 * a))));
  const t =
    0.112_396_42 +
    1 /
      (1.613_203_2 -
        0.681_243_79 * b +
        a *
          (0.403_706_12 +
            0.901_481_23 * b +
            a *
              (-0.270_879_43 +
                0.612_239_9 * b +
                a * (0.002_992_15 - 0.453_995_68 * b - 0.146_618_72 * a))));
  return [s, t];
};

const rgbToOkhsv = (rgb) => {
  const [l, a, b] = rgbToOklab(clampRgb(rgb));
  const c = Math.hypot(a, b);
  if (c < 1e-6) {
    return [0, 0, clamp01(toe(l))];
  }
  const aN = a / c;
  const bN = b / c;
  const h = normHue((Math.atan2(b, a) * 180) / Math.PI);
  const { L: lCusp, C: cCusp } = findCusp(aN, bN);
  const sMax = cCusp / lCusp;
  const tMax = cCusp / (1 - lCusp);
  const s0 = 0.5;
  const k = 1 - s0 / sMax;

  const t = tMax / (c + l * tMax);
  const lv = t * l;
  const cv = t * c;
  const lv1 = lv * (s0 + tMax) - lv;
  const lvStar = clamp01(toeInv((lv * s0) / Math.max(lv + lv1, 1e-9)));
  const cvStar = (cv * lvStar) / Math.max(lv, 1e-9);
  const v = clamp01(toe(l / Math.max(lv, 1e-9)));
  const s = clamp01(((s0 + tMax) * cvStar) / (tMax * s0 + tMax * k * cvStar));

  if (Number.isNaN(s) || Number.isNaN(v)) {
    return [h, 0, clamp01(toe(l))];
  }
  return [h, s, v];
};

const okhsvToRgb = (h, s, v) => {
  const safeS = clamp01(s);
  const safeV = clamp01(v);
  if (safeV <= 1e-6) {
    return [0, 0, 0];
  }
  if (safeS <= 1e-6) {
    const lGray = toeInv(safeV);
    const [r, g, b] = oklabToLinearSrgb(lGray, 0, 0);
    return clampRgb([linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)]);
  }

  const rad = (normHue(h) * Math.PI) / 180;
  const aN = Math.cos(rad);
  const bN = Math.sin(rad);
  const { L: lCusp, C: cCusp } = findCusp(aN, bN);
  const sMax = cCusp / lCusp;
  const tMax = cCusp / (1 - lCusp);
  const s0 = 0.5;
  const k = 1 - s0 / sMax;

  const lv = 1 - (safeS * s0) / (s0 + tMax - tMax * k * safeS);
  const cv = (safeS * tMax * s0) / (s0 + tMax - tMax * k * safeS);

  let l = safeV * lv;
  let c = safeV * cv;
  const lVt = toeInv(lv);
  const cVt = (cv * lVt) / Math.max(lv, 1e-9);
  const lNew = toeInv(l);
  c = (c * lNew) / Math.max(l, 1e-9);
  l = lNew;

  const [rScale, gScale, bScale] = oklabToLinearSrgb(lVt, aN * cVt, bN * cVt);
  const scaleL = Math.cbrt(1 / Math.max(rScale, gScale, bScale, 1e-9));
  l *= scaleL;
  c *= scaleL;

  // Preserve Ottosson's smooth max-saturation clamping inside sRGB gamut
  const [sMid, tMid] = getStMid(aN, bN);
  const maxC = Math.min(c, l * Math.max(sMax, sMid * 0.5) + (1 - l) * tMid);
  const [r, g, b] = oklabToLinearSrgb(l, aN * maxC, bN * maxC);
  return clampRgb([linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)]);
};

/**
 * Interpolates between two sRGB colors in the given perceptual/device space.
 * @param {number[]} rgbA
 * @param {number[]} rgbB
 * @param {string} space
 * @param {number} t
 * @returns {number[]}
 */
export const interpolateInSpace = (rgbA, rgbB, space, t) => {
  if (space === "srgb") {
    return clampRgb([
      lerp(rgbA[0], rgbB[0], t),
      lerp(rgbA[1], rgbB[1], t),
      lerp(rgbA[2], rgbB[2], t),
    ]);
  }
  if (space === "oklab") {
    const [lA, aA, bA] = rgbToOklab(rgbA);
    const [lB, aB, bB] = rgbToOklab(rgbB);
    const [r, g, b] = oklabToLinearSrgb(
      lerp(lA, lB, t),
      lerp(aA, aB, t),
      lerp(bA, bB, t)
    );
    return clampRgb([linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)]);
  }
  if (space === "oklch") {
    const [lA, cA, hA] = rgbToOklch(rgbA);
    const [lB, cB, hB] = rgbToOklch(rgbB);
    const [safeHa, safeHb] = resolveHuePair(
      hA,
      cA < 0.004 || Number.isNaN(hA),
      hB,
      cB < 0.004 || Number.isNaN(hB)
    );
    return clampRgb(
      oklchToRgb([
        lerp(lA, lB, t),
        lerp(cA, cB, t),
        lerpHueShortest(safeHa, safeHb, t),
      ])
    );
  }
  if (space === "lch") {
    const [lA, cA, hA] = rgbToLch(rgbA);
    const [lB, cB, hB] = rgbToLch(rgbB);
    const [safeHa, safeHb] = resolveHuePair(hA, cA < 0.5, hB, cB < 0.5);
    return lchToRgb(
      lerp(lA, lB, t),
      lerp(cA, cB, t),
      lerpHueShortest(safeHa, safeHb, t)
    );
  }
  if (space === "hsl") {
    const [hA, sA, lA] = rgbToHsl(rgbA);
    const [hB, sB, lB] = rgbToHsl(rgbB);
    const [safeHa, safeHb] = resolveHuePair(hA, sA < 0.002, hB, sB < 0.002);
    return hslToRgb(
      lerpHueShortest(safeHa, safeHb, t),
      lerp(sA, sB, t),
      lerp(lA, lB, t)
    );
  }
  // okhsv
  const [hA, sA, vA] = rgbToOkhsv(rgbA);
  const [hB, sB, vB] = rgbToOkhsv(rgbB);
  const [safeHa, safeHb] = resolveHuePair(hA, sA < 0.002, hB, sB < 0.002);
  return okhsvToRgb(
    lerpHueShortest(safeHa, safeHb, t),
    lerp(sA, sB, t),
    lerp(vA, vB, t)
  );
};
