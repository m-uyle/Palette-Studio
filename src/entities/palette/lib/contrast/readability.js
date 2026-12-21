/**
 * Readability & Harmonic Foreground Selection.
 * Selects accessible black/white or tonal OKLCH text/pill colors for swatches.
 */

import { rgbToHex, rgbToOklch } from "../color/conversions.js";
import { gamutSafe } from "../gamut/mapping.js";
import { calcAPCA } from "./apca.js";
import { DESIGN_NEUTRALS } from "./wcag.js";

const TONAL_DARK_TEXT_L_THRESHOLD = 0.58;
const TONAL_DARK_L = 0.3;
const TONAL_LIGHT_L = 0.9;
const TONAL_DARK_C_MIN = 0.04;
const TONAL_DARK_C_MAX = 0.16;
const TONAL_DARK_C_SCALE = 0.75;
const TONAL_LIGHT_C_MIN = 0.03;
const TONAL_LIGHT_C_MAX = 0.12;
const TONAL_LIGHT_C_SCALE = 0.55;

const PILL_LIGHT_L_THRESHOLD = 0.56;
const PILL_L_DELTA = 0.16;
const PILL_L_MIN = 0.22;
const PILL_L_MAX = 0.92;
const PILL_C_MAX = 0.22;
const PILL_LIGHT_C_SCALE = 0.96;
const PILL_DARK_C_SCALE = 0.88;
const PILL_NEUTRAL_C_THRESHOLD = 0.01;

const isValidRgb = (rgb) => Array.isArray(rgb) && rgb.length >= 3;

const safeOklch = (rgb) => {
  const [l, c, h] = rgbToOklch(rgb);
  return [
    Number.isFinite(l) ? l : 0.5,
    Number.isFinite(c) ? c : 0,
    Number.isFinite(h) ? h : 0,
  ];
};

/**
 * Returns optimal accessible text color ('#000000' or '#FFFFFF') for a given background using APCA polarity.
 * @param {number[]} rgb - Background sRGB [0..1]
 * @returns {"#000000"|"#FFFFFF"}
 */
export function readableText(rgb) {
  if (!isValidRgb(rgb)) {
    return "#000000";
  }
  const inkLc = Math.abs(calcAPCA(DESIGN_NEUTRALS.ink, rgb));
  const whiteLc = Math.abs(calcAPCA(DESIGN_NEUTRALS.white, rgb));
  return inkLc >= whiteLc ? "#000000" : "#FFFFFF";
}

/**
 * Calculates a tonal light or dark foreground color derived from `rgb` (with optional hue).
 * @param {number[]} rgb - Background sRGB triplet [0..1].
 * @param {number|null} [overrideHue=null] - Optional hue override.
 * @returns {string} Hex color string.
 */
export function getHarmonicTonalText(rgb, overrideHue = null) {
  if (!isValidRgb(rgb)) {
    return "#111318";
  }
  const [safeL, safeC, fallbackH] = safeOklch(rgb);
  const safeH = Number.isFinite(overrideHue) ? overrideHue : fallbackH;
  const useDarkText = safeL >= TONAL_DARK_TEXT_L_THRESHOLD;
  const fgL = useDarkText ? TONAL_DARK_L : TONAL_LIGHT_L;
  const fgC = useDarkText
    ? Math.min(
        TONAL_DARK_C_MAX,
        Math.max(TONAL_DARK_C_MIN, safeC * TONAL_DARK_C_SCALE)
      )
    : Math.min(
        TONAL_LIGHT_C_MAX,
        Math.max(TONAL_LIGHT_C_MIN, safeC * TONAL_LIGHT_C_SCALE)
      );
  return rgbToHex(gamutSafe(fgL, fgC, safeH, "srgb"));
}

/**
 * Calculates tonal background & readable foreground colors for an `active` pill tag
 * derived from the swatch color (lighter on dark swatches, darker on light swatches, same hue).
 * @param {number[]} rgb - Base swatch sRGB triplet [0..1].
 * @returns {{ bg: string, fg: string }}
 */
export function getHarmonicActivePillColors(rgb) {
  if (!isValidRgb(rgb)) {
    return { bg: "#e5e7eb", fg: "#111318" };
  }
  const [safeL, safeC, safeH] = safeOklch(rgb);
  const isLight = safeL >= PILL_LIGHT_L_THRESHOLD;
  const pillL = isLight
    ? Math.max(PILL_L_MIN, safeL - PILL_L_DELTA)
    : Math.min(PILL_L_MAX, safeL + PILL_L_DELTA);
  const chromaticPillC = isLight
    ? Math.min(PILL_C_MAX, safeC * PILL_LIGHT_C_SCALE)
    : Math.min(PILL_C_MAX, safeC * PILL_DARK_C_SCALE);
  const pillC = safeC < PILL_NEUTRAL_C_THRESHOLD ? safeC : chromaticPillC;

  const pillRgb = gamutSafe(pillL, pillC, safeH, "srgb");
  return {
    bg: rgbToHex(pillRgb),
    fg: getHarmonicTonalText(pillRgb, safeH),
  };
}
