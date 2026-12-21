/**
 * Palette Studio - Inverse Contrast Target Solver (Leonardo / Harmonizer style)
 * Solves OKLCH Lightness for each tonal step to hit exact APCA Lc or WCAG contrast targets.
 */

import { clamp, rgbToHex, rgbToOklch } from "../color/conversions.js";
import { solveLightnessForApca } from "../contrast/apca.js";
import { solveLightnessForWcag } from "../contrast/wcag.js";
import { relativeChroma } from "../gamut/mapping.js";

const MIN_BIAS = 0.6;
const MAX_BIAS = 1.4;
const DEFAULT_BIAS = 1;

const MIN_WCAG_RATIO = 1;
const MAX_WCAG_RATIO = 21;
const MIN_APCA_LC = 0;
const MAX_APCA_LC = 104;
const APCA_REACHABLE_TOLERANCE = 1.5;

const MIN_CHROMA_EPSILON = 1e-4;
const MIN_REL_CHROMA = 0.05;
const FALLBACK_REL_CHROMA = 0.4;

const DEFAULT_RGB_FALLBACK = [0.5, 0.5, 0.5];
const DEFAULT_BG_FALLBACK = [1, 1, 1];

const CONTRAST_SOLVER_PRESETS = Object.freeze({
  apca: [
    { step: "50", target: 8 },
    { step: "100", target: 14 },
    { step: "200", target: 22 },
    { step: "300", target: 32 },
    { step: "400", target: 44 },
    { step: "500", target: 56 },
    { step: "600", target: 65 },
    { step: "700", target: 76 },
    { step: "800", target: 86 },
    { step: "900", target: 94 },
    { step: "950", target: 100 },
  ],
  wcag: [
    { step: "50", target: 1.1 },
    { step: "100", target: 1.2 },
    { step: "200", target: 1.45 },
    { step: "300", target: 1.9 },
    { step: "400", target: 2.5 },
    { step: "500", target: 3.3 },
    { step: "600", target: 4.6 },
    { step: "700", target: 6.4 },
    { step: "800", target: 8.8 },
    { step: "900", target: 12.2 },
    { step: "950", target: 16.0 },
  ],
});

const isValidRgb = (rgb) =>
  Array.isArray(rgb) &&
  rgb.length >= 3 &&
  Number.isFinite(rgb[0]) &&
  Number.isFinite(rgb[1]) &&
  Number.isFinite(rgb[2]);

const parseFiniteNumber = (value, fallback) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

/**
 * Builds contrast targets across `steps` from `start`, `end`, and `bias` curve parameters.
 * @param {"apca"|"wcag"} [metric="apca"]
 * @param {string[]|null} [steps=null]
 * @param {{ start?: number, end?: number, bias?: number }} [curve={}]
 * @returns {Array<{ step: string, target: number }>}
 */
export const buildContrastCurveTargets = (
  metric = "apca",
  steps = null,
  curve = {}
) => {
  const isWcag = metric === "wcag";
  const preset =
    CONTRAST_SOLVER_PRESETS[metric] ?? CONTRAST_SOLVER_PRESETS.apca;
  const stepList =
    Array.isArray(steps) && steps.length > 0
      ? steps
      : preset.map((t) => t.step);

  const defaultStart = preset[0].target;
  const defaultEnd = preset.at(-1).target;
  const safeCurve = curve && typeof curve === "object" ? curve : {};

  const minBound = isWcag ? MIN_WCAG_RATIO : MIN_APCA_LC;
  const maxBound = isWcag ? MAX_WCAG_RATIO : MAX_APCA_LC;
  const start = clamp(
    parseFiniteNumber(safeCurve.start, defaultStart),
    minBound,
    maxBound
  );
  const end = clamp(
    parseFiniteNumber(safeCurve.end, defaultEnd),
    minBound,
    maxBound
  );

  const rawBias = parseFiniteNumber(safeCurve.bias, DEFAULT_BIAS);
  const bias = clamp(rawBias > 0 ? rawBias : DEFAULT_BIAS, MIN_BIAS, MAX_BIAS);
  const exp = 1 / bias;
  const last = Math.max(1, stepList.length - 1);

  return stepList.map((step, i) => {
    const t = i / last;
    const u = t ** exp;
    const val = isWcag
      ? start * (Math.max(start, end) / Math.max(MIN_WCAG_RATIO, start)) ** u
      : start + (end - start) * u;
    return {
      step: String(step),
      target: isWcag ? Number(val.toFixed(1)) : Math.round(val),
    };
  });
};

/**
 * Solves a full tonal scale for `rgb` against `bgRgb` to match `targets`.
 * @param {number[]} rgb - Source sRGB [0..1].
 * @param {number[]} bgRgb - Target background sRGB [0..1].
 * @param {Array<{ step: string, target: number }>} [targets]
 * @param {{ metric?: "apca"|"wcag", targetGamut?: "srgb"|"p3" }} [options={}]
 * @returns {Array<object>}
 */
export const solveContrastScale = (rgb, bgRgb, targets, options = {}) => {
  const safeOptions = options && typeof options === "object" ? options : {};
  const { metric = "apca", targetGamut = "p3" } = safeOptions;
  const isWcag = metric === "wcag";
  const activeTargets =
    Array.isArray(targets) && targets.length > 0
      ? targets
      : (CONTRAST_SOLVER_PRESETS[metric] ?? CONTRAST_SOLVER_PRESETS.apca);

  const safeRgb = isValidRgb(rgb) ? rgb : DEFAULT_RGB_FALLBACK;
  const safeBg = isValidRgb(bgRgb) ? bgRgb : DEFAULT_BG_FALLBACK;

  const [l, c, h] = rgbToOklch(safeRgb);
  const rawRelChroma = relativeChroma(l, c, h, targetGamut);
  const relChroma =
    c > MIN_CHROMA_EPSILON
      ? clamp(rawRelChroma, MIN_REL_CHROMA, 1)
      : FALLBACK_REL_CHROMA;

  return activeTargets.map(({ step, target }) => {
    const solved = isWcag
      ? solveLightnessForWcag(target, safeBg, h, relChroma, targetGamut)
      : solveLightnessForApca(target, safeBg, h, relChroma, targetGamut);
    const actualContrast = isWcag ? solved.ratio : Math.abs(solved.lc);
    const reachable = isWcag
      ? solved.reachable
      : actualContrast >= target - APCA_REACHABLE_TOLERANCE;

    return {
      step: String(step),
      rgb: solved.rgb,
      hex: rgbToHex(solved.rgb),
      l: solved.l,
      c: solved.c,
      h: solved.h,
      actualContrast,
      targetContrast: target,
      reachable,
    };
  });
};
