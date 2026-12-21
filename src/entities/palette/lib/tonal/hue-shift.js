/**
 * Bezold-Brücke Hue Shift
 * Perceptual hue rotation along lightness transitions with gamut-safe tone mapping.
 */

import { clamp, mod } from "../color/conversions.js";
import { gamutSafe } from "../gamut/mapping.js";

const HUE_SHIFT_DELTA_NORM = 0.45;
const HUE_SHIFT_MIN_T = 0.0001;
const HUE_SHIFT_CHROMA_FLOOR = 0.008;
const HUE_SHIFT_CHROMA_SPAN = 0.035;
const HUE_SHIFT_MIN_WEIGHT = 0.01;
const HUE_SHIFT_CUSTOM_MAX_DEG = 32;

const YELLOW_HUE_START = 65;
const YELLOW_HUE_END = 140;
const WARM_HUE_CUTOFF = 325;
const WARM_SHIFT_DEG = 4.5;

/**
 * Calculates Bezold-Brücke hue shift for shadow/highlight transitions.
 * Darkening yellows shifts toward warm amber/ochre instead of olive;
 * cool hues remain hue-invariant.
 * @param {number} lBase - Base Lightness [0..1]
 * @param {number} hBase - Base Hue [0..360]
 * @param {number} targetL - Target Lightness [0..1]
 * @param {number} [cBase=0.1] - Base Chroma
 * @param {number} [hueDrift=1] - Custom hue rotation multiplier [0..2] (1 = natural only)
 * @returns {number} Hue angle delta in degrees
 */
export const toneHueShift = (
  lBase,
  hBase,
  targetL,
  cBase = 0.1,
  hueDrift = 1
) => {
  const delta = targetL - lBase;
  const distance = clamp(Math.abs(delta) / HUE_SHIFT_DELTA_NORM, 0, 1);
  const t = distance * distance * (3 - 2 * distance);
  if (t < HUE_SHIFT_MIN_T) {
    return 0;
  }

  // Attenuate hue shift for near-neutral colors so greys stay consistent
  const chromaWeight = clamp(
    (cBase - HUE_SHIFT_CHROMA_FLOOR) / HUE_SHIFT_CHROMA_SPAN,
    0,
    1
  );
  if (chromaWeight < HUE_SHIFT_MIN_WEIGHT) {
    return 0;
  }

  const h = mod(hBase, 360);
  let naturalShift = 0;

  if (h >= YELLOW_HUE_START && h < YELLOW_HUE_END) {
    // Yellows & yellow-greens: darkening shifts toward warm amber/ochre (-H) instead of muddy olive (+H)
    const yellowStrength = Math.sin(
      ((h - YELLOW_HUE_START) / (YELLOW_HUE_END - YELLOW_HUE_START)) * Math.PI
    );
    naturalShift =
      delta < 0
        ? -(4 + 5 * yellowStrength) * t
        : (2.5 + 2.5 * yellowStrength) * t;
  } else if (h < YELLOW_HUE_START || h >= WARM_HUE_CUTOFF) {
    // Reds, oranges, warm magentas: subtle warmth shift
    naturalShift = (delta > 0 ? WARM_SHIFT_DEG : -WARM_SHIFT_DEG) * t;
  }

  const customRotation =
    (hueDrift - 1) * HUE_SHIFT_CUSTOM_MAX_DEG * Math.sign(delta) * t;
  return (naturalShift * Math.min(1, hueDrift) + customRotation) * chromaWeight;
};

/**
 * Computes a gamut-safe sRGB tone with Bezold-Brücke hue shift applied.
 * @param {number} lBase
 * @param {number} cBase
 * @param {number} hBase
 * @param {number} targetL
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @param {number} [hueDrift=1]
 * @returns {number[]}
 */
export const getHighHueShiftedTone = (
  lBase,
  cBase,
  hBase,
  targetL,
  targetGamut = "p3",
  hueDrift = 1
) => {
  const shift = toneHueShift(lBase, hBase, targetL, cBase, hueDrift);
  const newH = mod(hBase + shift, 360);
  return gamutSafe(targetL, cBase, newH, targetGamut);
};
