/**
 * Advanced Perceptual Contrast Algorithm (APCA W3-0.98G-4g).
 * Computes signed Lightness Contrast (Lc) and solves OKLCH lightness for target |Lc|.
 */

import { clamp, rgbToOklch } from "../color/conversions.js";
import { chromaFromRelative, gamutSafe } from "../gamut/mapping.js";

// APCA W3-0.98G-4g constants
const SRGB_TRC = 2.4;
const R_COEFF = 0.212_672_9;
const G_COEFF = 0.715_152_2;
const B_COEFF = 0.072_175;

const BLK_THRS = 0.022;
const BLK_CLAMP = Math.SQRT2;
const DELTA_Y_MIN = 0.0005;

const NORM_BG = 0.56;
const NORM_TXT = 0.57;
const REV_BG = 0.65;
const REV_TXT = 0.62;
const SCALE_SAPC = 1.14;
const LO_CLIP = 0.1;
const LO_OFFSET = 0.027;
const LC_SCALE = 100;

const AUTO_POLARITY_Y_THRESHOLD = 0.22;
const MAX_TARGET_LC = 104;
const APCA_BISECTION_STEPS = 16;

const sRGBtoY = (rgb) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return 0;
  }
  const r = clamp(Number(rgb[0]) || 0) ** SRGB_TRC;
  const g = clamp(Number(rgb[1]) || 0) ** SRGB_TRC;
  const b = clamp(Number(rgb[2]) || 0) ** SRGB_TRC;
  return R_COEFF * r + G_COEFF * g + B_COEFF * b;
};

// Soft clamp black levels to account for display flare / ambient reflection
const applyBlackClamp = (y) =>
  y < BLK_THRS ? y + (BLK_THRS - y) ** BLK_CLAMP : y;

/**
 * Calculates unrounded APCA Lightness Contrast (Lc) for continuous search.
 * @param {number[]} txtRgb - Text sRGB [0..1]
 * @param {number[]} bgRgb - Background sRGB [0..1]
 * @returns {number} Signed unrounded Lc score (-108 to +106).
 */
export function calcAPCAFloat(txtRgb, bgRgb) {
  const yTxt = applyBlackClamp(sRGBtoY(txtRgb));
  const yBg = applyBlackClamp(sRGBtoY(bgRgb));

  if (Math.abs(yBg - yTxt) < DELTA_Y_MIN) {
    return 0;
  }

  if (yBg > yTxt) {
    const sapc = (yBg ** NORM_BG - yTxt ** NORM_TXT) * SCALE_SAPC;
    return sapc < LO_CLIP ? 0 : (sapc - LO_OFFSET) * LC_SCALE;
  }

  const sapc = (yBg ** REV_BG - yTxt ** REV_TXT) * SCALE_SAPC;
  return sapc > -LO_CLIP ? 0 : (sapc + LO_OFFSET) * LC_SCALE;
}

/**
 * Calculates rounded APCA Lightness Contrast (Lc).
 * Positive Lc: dark text on light bg; negative Lc: light text on dark bg.
 * @param {number[]} txtRgb - Text sRGB [0..1]
 * @param {number[]} bgRgb - Background sRGB [0..1]
 * @returns {number} Signed Lc score (-108 to +106).
 */
export function calcAPCA(txtRgb, bgRgb) {
  return Math.round(calcAPCAFloat(txtRgb, bgRgb));
}

const resolveApcaDirection = (direction, safeBg, bgY, absTarget) => {
  if (direction !== "auto") {
    return direction;
  }
  const darkCap = Math.abs(calcAPCAFloat([0, 0, 0], safeBg));
  const lightCap = Math.abs(calcAPCAFloat([1, 1, 1], safeBg));
  if (bgY > AUTO_POLARITY_Y_THRESHOLD) {
    return darkCap >= absTarget || darkCap >= lightCap ? "darker" : "lighter";
  }
  return lightCap >= absTarget || lightCap >= darkCap ? "lighter" : "darker";
};

/**
 * Solves OKLab Lightness L for a target APCA |Lc| against bgRgb,
 * preserving hue and relative chroma via 16-step bisection.
 * @param {number} targetLc - Desired minimum |Lc| (clamped to 0..104).
 * @param {number[]} bgRgb - Canvas/background sRGB [0..1].
 * @param {number} hue - Target hue [0..360).
 * @param {number} [relChroma=0.5] - Normalized relative chroma [0..1].
 * @param {"srgb"|"p3"} [targetGamut="p3"] - Active target gamut.
 * @param {"darker"|"lighter"|"auto"} [direction="auto"] - Search side relative to bgRgb.
 * @returns {{ rgb: number[], l: number, c: number, h: number, lc: number }}
 */
export function solveLightnessForApca(
  targetLc,
  bgRgb,
  hue,
  relChroma = 0.5,
  targetGamut = "p3",
  direction = "auto"
) {
  const safeBg = Array.isArray(bgRgb) && bgRgb.length >= 3 ? bgRgb : [1, 1, 1];
  const bgY = sRGBtoY(safeBg);
  const [bgL] = rgbToOklch(safeBg);
  const absTarget = Math.max(0, Math.min(MAX_TARGET_LC, Number(targetLc) || 0));
  const side = resolveApcaDirection(direction, safeBg, bgY, absTarget);
  const isDarker = side === "darker";

  let lo = isDarker ? 0 : clamp(bgL, 0, 0.99);
  let hi = isDarker ? clamp(bgL, 0.01, 1) : 1;

  for (let i = 0; i < APCA_BISECTION_STEPS; i += 1) {
    const mid = (lo + hi) * 0.5;
    const ch = chromaFromRelative(mid, relChroma, hue, targetGamut);
    const lc = calcAPCAFloat(gamutSafe(mid, ch, hue, targetGamut), safeBg);

    if (isDarker) {
      // Lower L yields higher positive Lc against light bg
      if (lc < absTarget) {
        hi = mid;
      } else {
        lo = mid;
      }
    } else if (lc > 0 || Math.abs(lc) < absTarget) {
      // Higher L yields stronger negative Lc against dark bg
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const finalL = isDarker ? lo : hi;
  const finalC = chromaFromRelative(finalL, relChroma, hue, targetGamut);
  const finalRgb = gamutSafe(finalL, finalC, hue, targetGamut);
  return {
    rgb: finalRgb,
    l: finalL,
    c: finalC,
    h: hue,
    lc: calcAPCAFloat(finalRgb, safeBg),
  };
}
