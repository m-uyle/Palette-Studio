import { simulatePrintColor } from "../cmyk/cmyk.js";
import { readableText } from "../contrast/readability.js";
import { gamutSafeInfo } from "../gamut/mapping.js";
import { rgbToHex, rgbToOklch } from "./conversions.js";

/**
 * Resolves display RGB, HEX, gamut-aware CSS color, and readable foreground color for a swatch.
 * @param {number[]} rgb - Source sRGB triplet [0..255].
 * @param {Object} [options]
 * @param {boolean} [options.softProof=false] - Whether print simulation is active.
 * @param {string} [options.gamutTarget="p3"] - Target gamut profile ("p3" | "srgb").
 * @returns {{ displayRgb: number[], hex: string, css: string, textColor: string }}
 */
export const resolveSwatchDisplayColor = (
  rgb,
  { softProof = false, gamutTarget = "p3" } = {}
) => {
  const displayRgb = softProof ? simulatePrintColor(rgb) : rgb;
  const hex = rgbToHex(displayRgb);
  let css = hex;
  if (!softProof && gamutTarget === "p3") {
    const [l, c, h] = rgbToOklch(rgb);
    css = gamutSafeInfo(l, c, h, "p3").css || hex;
  }
  return {
    displayRgb,
    hex,
    css,
    textColor: readableText(displayRgb),
  };
};
