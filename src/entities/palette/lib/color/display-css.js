/**
 * Display CSS Color Formatter
 * Converts an sRGB [0..1] triplet into a CSS color string respecting
 * gamut target ("p3" vs sRGB) and CMYK soft-proofing.
 */

import { simulatePrintColor } from "../cmyk/cmyk.js";
import { gamutSafeInfo } from "../gamut/mapping.js";
import { rgbToHex, rgbToOklch } from "./conversions.js";

/**
 * Formats an sRGB [0..1] triplet as a display-ready CSS color string.
 * @param {number[]} rgb - sRGB triplet in [0..1].
 * @param {string} [targetGamut="p3"] - Target gamut ("p3" or "srgb").
 * @param {boolean} [softProof=false] - Whether CMYK soft-proofing is enabled.
 * @returns {string}
 */
export const toDisplayCss = (rgb, targetGamut = "p3", softProof = false) => {
  if (softProof) {
    return rgbToHex(simulatePrintColor(rgb));
  }
  if (targetGamut === "p3") {
    const [l, c, h] = rgbToOklch(rgb);
    return gamutSafeInfo(l, c, h, "p3").css || rgbToHex(rgb);
  }
  return rgbToHex(rgb);
};
