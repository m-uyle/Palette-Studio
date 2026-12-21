/**
 * WCAG 2.1 Luminance & Contrast
 * Compliant relative luminance calculations and contrast ratios per W3C WCAG 2.1 specifications.
 */

import { clamp, rgbToOklch, srgbToLinear } from "../color/conversions.js";
import { chromaFromRelative, gamutSafe } from "../gamut/mapping.js";

const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;
const WCAG_LUMA_OFFSET = 0.05;

const WCAG_AAA_MIN = 7.0;
const WCAG_AA_MIN = 4.5;
const WCAG_AA_LARGE_MIN = 3.0;
const WCAG_MAX_RATIO = 21;

const AUTO_POLARITY_LUMA_THRESHOLD = 0.18;
const WCAG_BISECTION_STEPS = 18;
const REACHABLE_TOLERANCE = 0.05;

/** @type {Readonly<Record<string, [number, number, number]>>} */
export const DESIGN_NEUTRALS = Object.freeze({
  white: [1, 1, 1],
  surface: [0.9608, 0.9569, 0.9333],
  ink: [0, 0, 0],
  inkSoft: [0.4, 0.4, 0.4],
  darkSurface: [24 / 255, 23 / 255, 21 / 255],
  darkSoft: [0.1451, 0.1412, 0.1255],
});

const luminance = (rgb) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return 0;
  }
  const r = srgbToLinear(Number(rgb[0]) || 0);
  const g = srgbToLinear(Number(rgb[1]) || 0);
  const b = srgbToLinear(Number(rgb[2]) || 0);
  return LUMA_R * r + LUMA_G * g + LUMA_B * b;
};

/**
 * Calculates WCAG 2.1 contrast ratio between two sRGB colors [1..21].
 * Order of arguments is commutative.
 * @param {number[]} a - sRGB [0..1]
 * @param {number[]} b - sRGB [0..1]
 * @returns {number}
 */
export function ratio(a, b) {
  const x = Math.max(0, luminance(a));
  const y = Math.max(0, luminance(b));
  const l1 = Math.max(x, y);
  const l2 = Math.min(x, y);
  return (l1 + WCAG_LUMA_OFFSET) / (l2 + WCAG_LUMA_OFFSET);
}

/**
 * Maps contrast ratio to WCAG 2.1 compliance level.
 * @param {number} cr
 * @returns {'AAA'|'AA'|'AA Large'|'Fail'}
 */
export function getWcagLevel(cr) {
  const val = Number(cr) || 1;
  if (val >= WCAG_AAA_MIN) {
    return "AAA";
  }
  if (val >= WCAG_AA_MIN) {
    return "AA";
  }
  if (val >= WCAG_AA_LARGE_MIN) {
    return "AA Large";
  }
  return "Fail";
}

const resolveWcagDirection = (direction, safeBg, bgLum, clampedTarget) => {
  if (direction !== "auto") {
    return direction;
  }
  const darkCap = ratio([0, 0, 0], safeBg);
  const lightCap = ratio([1, 1, 1], safeBg);
  if (bgLum > AUTO_POLARITY_LUMA_THRESHOLD) {
    return darkCap >= clampedTarget || darkCap >= lightCap
      ? "darker"
      : "lighter";
  }
  return lightCap >= clampedTarget || lightCap >= darkCap
    ? "lighter"
    : "darker";
};

/**
 * Solves OKLCH Lightness for a target WCAG 2.1 contrast ratio against `bgRgb`
 * via 18-step bisection at fixed hue and relative chroma.
 * @param {number} targetRatio - Target WCAG contrast ratio [1..21].
 * @param {number[]} bgRgb - Background sRGB [0..1].
 * @param {number} hue - Target hue [0..360).
 * @param {number} [relChroma=0.5] - Normalized relative chroma [0..1].
 * @param {"srgb"|"p3"} [targetGamut="p3"] - Active target gamut.
 * @param {"darker"|"lighter"|"auto"} [direction="auto"] - Search side relative to bgRgb.
 * @returns {{ rgb: number[], l: number, c: number, h: number, ratio: number, reachable: boolean }}
 */
export function solveLightnessForWcag(
  targetRatio,
  bgRgb,
  hue,
  relChroma = 0.5,
  targetGamut = "p3",
  direction = "auto"
) {
  const safeBg = Array.isArray(bgRgb) && bgRgb.length >= 3 ? bgRgb : [1, 1, 1];
  const bgLum = luminance(safeBg);
  const [bgL] = rgbToOklch(safeBg);
  const clampedTarget = clamp(Number(targetRatio) || 1, 1, WCAG_MAX_RATIO);
  const side = resolveWcagDirection(direction, safeBg, bgLum, clampedTarget);
  const isDarker = side === "darker";

  let lo = isDarker ? 0 : clamp(bgL, 0, 0.99);
  let hi = isDarker ? clamp(bgL, 0.01, 1) : 1;

  for (let i = 0; i < WCAG_BISECTION_STEPS; i += 1) {
    const mid = (lo + hi) * 0.5;
    const ch = chromaFromRelative(mid, relChroma, hue, targetGamut);
    const cr = ratio(gamutSafe(mid, ch, hue, targetGamut), safeBg);

    if (isDarker) {
      if (cr < clampedTarget) {
        hi = mid;
      } else {
        lo = mid;
      }
    } else if (cr < clampedTarget) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const finalL = isDarker ? lo : hi;
  const finalC = chromaFromRelative(finalL, relChroma, hue, targetGamut);
  const finalRgb = gamutSafe(finalL, finalC, hue, targetGamut);
  const finalRatio = ratio(finalRgb, safeBg);
  return {
    rgb: finalRgb,
    l: finalL,
    c: finalC,
    h: hue,
    ratio: finalRatio,
    reachable: finalRatio >= clampedTarget - REACHABLE_TOLERANCE,
  };
}
