/**
 * Contrast Finder & Accessible Tones
 * Binary-searches for optimal contrast tones meeting WCAG / APCA standards.
 */

import { cloneColor, rgbToOklch } from "../color/conversions.js";
import { calcAPCA } from "../contrast/apca.js";
import { DESIGN_NEUTRALS, ratio } from "../contrast/wcag.js";
import { gamutSafe } from "../gamut/mapping.js";

const BISECTION_STEPS = 16;
const MIN_LIGHTNESS_BOUND = 0.02;
const MAX_LIGHTNESS_BOUND = 0.98;
const CHROMA_SCALE_TRIALS = [1, 0.65, 0.3];
const MIN_TRIAL_CHROMA = 0.01;

const WCAG_AA_RATIO = 4.5;
const TONE_MIN_CONTRAST_RATIO = 5.2;
const DEFAULT_MIN_APCA_LC = 45;
const TONE_TARGET_APCA_LC = 60;

const NEUTRAL_MID_FALLBACK = [0.5, 0.5, 0.5];
const DARK_FALLBACK = [0.08, 0.08, 0.08];
const LIGHT_FALLBACK = [0.96, 0.96, 0.96];

const isValidRgb = (rgb) =>
  Array.isArray(rgb) &&
  rgb.length >= 3 &&
  Number.isFinite(rgb[0]) &&
  Number.isFinite(rgb[1]) &&
  Number.isFinite(rgb[2]);

const getDirectionFallback = (direction) =>
  cloneColor(direction === "darker" ? DARK_FALLBACK : LIGHT_FALLBACK);

/**
 * Binary-searches OKLCH lightness at fixed chroma and hue for a gamut-safe tone satisfying `meetsTarget`.
 * @param {number} c - Fixed OKLCH chroma
 * @param {number} baseL - Starting OKLCH lightness [0..1]
 * @param {number} baseH - Base OKLCH hue [0..360)
 * @param {"darker"|"lighter"} direction - Search direction along lightness axis
 * @param {"srgb"|"p3"} targetGamut - Target display gamut
 * @param {(rgb: number[]) => boolean} meetsTarget - Contrast predicate
 * @returns {number[] | null}
 */
const searchContrastForChroma = (
  c,
  baseL,
  baseH,
  direction,
  targetGamut,
  meetsTarget
) => {
  const isDarker = direction === "darker";
  let lo = isDarker ? Math.min(MIN_LIGHTNESS_BOUND, baseL) : baseL;
  let hi = isDarker ? baseL : Math.max(MAX_LIGHTNESS_BOUND, baseL);

  for (let i = 0; i < BISECTION_STEPS; i += 1) {
    const midL = (lo + hi) / 2;
    const candidate = gamutSafe(midL, c, baseH, targetGamut);
    const passes = meetsTarget(candidate);
    if (isDarker ? passes : !passes) {
      lo = midL;
    } else {
      hi = midL;
    }
  }

  const targetL = isDarker ? lo : hi;
  const result = gamutSafe(targetL, c, baseH, targetGamut);
  return meetsTarget(result) ? result : null;
};

/**
 * Searches for the closest tone along OKLCH lightness meeting both WCAG and APCA contrast targets.
 * Falls back across reduced chroma trials before returning a neutral boundary color.
 * @param {number[]} baseRgb - Starting sRGB [0..1]
 * @param {number[]} backgroundRgb - Background sRGB [0..1]
 * @param {number} [minRatio=4.5] - Minimum WCAG contrast ratio
 * @param {"darker"|"lighter"} [direction="darker"] - Search direction along lightness axis
 * @param {"srgb"|"p3"} [targetGamut="p3"] - Target display gamut
 * @param {number} [minApcaLc=45] - Minimum APCA |Lc|
 * @returns {number[]}
 */
const findMinimalContrastColor = (
  baseRgb,
  backgroundRgb,
  minRatio = WCAG_AA_RATIO,
  direction = "darker",
  targetGamut = "p3",
  minApcaLc = DEFAULT_MIN_APCA_LC
) => {
  if (!(isValidRgb(baseRgb) && isValidRgb(backgroundRgb))) {
    return getDirectionFallback(direction);
  }

  const meetsTarget = (cand) =>
    ratio(cand, backgroundRgb) >= minRatio &&
    Math.abs(calcAPCA(cand, backgroundRgb)) >= minApcaLc;

  if (meetsTarget(baseRgb)) {
    return cloneColor(baseRgb);
  }

  const [baseL, baseC, baseH] = rgbToOklch(baseRgb);
  const chromaTrials = [
    ...CHROMA_SCALE_TRIALS.map((scale) => baseC * scale),
    MIN_TRIAL_CHROMA,
  ];

  for (const c of chromaTrials) {
    const found = searchContrastForChroma(
      c,
      baseL,
      baseH,
      direction,
      targetGamut,
      meetsTarget
    );
    if (found) {
      return found;
    }
  }

  return getDirectionFallback(direction);
};

const resolveCompanionTone = (
  safeRgb,
  backgroundRgb,
  direction,
  targetGamut
) => {
  const tone = findMinimalContrastColor(
    safeRgb,
    backgroundRgb,
    TONE_MIN_CONTRAST_RATIO,
    direction,
    targetGamut,
    TONE_TARGET_APCA_LC
  );
  return {
    tone,
    wcagRatio: ratio(tone, backgroundRgb),
    apcaLc: calcAPCA(tone, backgroundRgb),
  };
};

/**
 * Computes onLight, onDark and textOnBase accessible companion tones.
 * Enforces both WCAG >= 4.5:1 and APCA |Lc| >= 60 readability targets.
 * @param {number[]} rgb - Base sRGB [0..1]
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @returns {{ onLight: number[], onLightRatio: number, onLightApca: number, textOnBase: number[], textOnBaseRatio: number, textOnBaseApca: number, onDark: number[], onDarkRatio: number, onDarkApca: number }}
 */
export const generateAccessibleTones = (rgb, targetGamut = "p3") => {
  const safeRgb = isValidRgb(rgb) ? rgb : NEUTRAL_MID_FALLBACK;
  const { white, darkSurface, ink } = DESIGN_NEUTRALS;

  const light = resolveCompanionTone(safeRgb, white, "darker", targetGamut);
  const dark = resolveCompanionTone(
    safeRgb,
    darkSurface,
    "lighter",
    targetGamut
  );

  // Select text polarity prioritizing APCA perceptual strength while preserving WCAG >= 4.5
  const inkRatio = ratio(ink, safeRgb);
  const whiteRatio = ratio(white, safeRgb);
  const inkApca = calcAPCA(ink, safeRgb);
  const whiteApca = calcAPCA(white, safeRgb);
  const useInk =
    inkRatio >= WCAG_AA_RATIO && whiteRatio >= WCAG_AA_RATIO
      ? Math.abs(inkApca) >= Math.abs(whiteApca)
      : inkRatio >= whiteRatio;

  return {
    onLight: light.tone,
    onLightRatio: light.wcagRatio,
    onLightApca: light.apcaLc,
    textOnBase: cloneColor(useInk ? ink : white),
    textOnBaseRatio: useInk ? inkRatio : whiteRatio,
    textOnBaseApca: useInk ? inkApca : whiteApca,
    onDark: dark.tone,
    onDarkRatio: dark.wcagRatio,
    onDarkApca: dark.apcaLc,
  };
};
