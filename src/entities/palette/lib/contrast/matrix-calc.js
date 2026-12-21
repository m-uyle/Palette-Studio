/**
 * Pairwise WCAG 2.1 and APCA contrast metrics for background/text pairs.
 */

import { calcAPCA } from "./apca.js";
import { ratio } from "./wcag.js";

const WCAG_AA_MIN = 4.5;
const WCAG_AAA_MIN = 7;
const APCA_SAFE_MIN = 60;

const resolveWcagLevel = (contrastRatio) => {
  if (contrastRatio >= WCAG_AAA_MIN) {
    return "AAA";
  }
  if (contrastRatio >= WCAG_AA_MIN) {
    return "AA";
  }
  return "Fail";
};

/**
 * Calculates WCAG 2.1 and APCA contrast metrics for a background/text pair.
 * @param {number[]} bgRgb - Background sRGB [0..1].
 * @param {number[]} txtRgb - Text sRGB [0..1].
 * @returns {{ r: number, lc: number, absLc: number, wcagLevel: "AAA"|"AA"|"Fail", isWcagSafe: boolean, isApcaSafe: boolean, isSafeAny: boolean }}
 */
export function getContrastPairMetrics(bgRgb, txtRgb) {
  const safeBg = Array.isArray(bgRgb) && bgRgb.length >= 3 ? bgRgb : [1, 1, 1];
  const safeTxt =
    Array.isArray(txtRgb) && txtRgb.length >= 3 ? txtRgb : [0, 0, 0];

  const r = ratio(safeBg, safeTxt);
  const lc = calcAPCA(safeTxt, safeBg);
  const absLc = Math.abs(lc);

  const wcagLevel = resolveWcagLevel(r);
  const isWcagSafe = wcagLevel !== "Fail";
  const isApcaSafe = absLc >= APCA_SAFE_MIN;

  return {
    r,
    lc,
    absLc,
    wcagLevel,
    isWcagSafe,
    isApcaSafe,
    isSafeAny: isWcagSafe || isApcaSafe,
  };
}
