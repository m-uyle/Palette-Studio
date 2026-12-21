/**
 * DataVis Diverging Scales (Optical Weight Balance & Opposing Pair Finder)
 */

import {
  clamp,
  lerp,
  mod,
  rgbToHex,
  rgbToOklch,
  toe,
  toeInv,
} from "../color/conversions.js";
import { mapAndFormatStep, normalizeStepCount } from "./shared.js";

/**
 * Finds complementary/opposing color pairs sorted by hue contrast.
 * @param {number[][]} colors Palette swatches
 * @param {string[]} [names=[]] Role names
 * @returns {Array<{ idxA: number, idxB: number, nameA: string, nameB: string, rgbA: number[], rgbB: number[], hexA: string, hexB: string, hueDiff: number }>}
 */
export function findBestOpposingPairs(colors, names = []) {
  if (!colors || colors.length === 0) {
    return [];
  }
  if (colors.length === 1) {
    const name = names[0] || "Series 1";
    return [
      {
        idxA: 0,
        idxB: 0,
        nameA: name,
        nameB: name,
        rgbA: colors[0],
        rgbB: colors[0],
        hexA: rgbToHex(colors[0]),
        hexB: rgbToHex(colors[0]),
        hueDiff: 0,
      },
    ];
  }

  const pairs = [];
  for (let i = 0; i < colors.length; i += 1) {
    for (let j = i + 1; j < colors.length; j += 1) {
      const [, , hA] = rgbToOklch(colors[i]);
      const [, , hB] = rgbToOklch(colors[j]);
      const deltaH = Math.abs(hA - hB);
      const hueDiff = Math.min(deltaH, 360 - deltaH);
      pairs.push({
        idxA: i,
        idxB: j,
        nameA: names[i] || `Color ${i + 1}`,
        nameB: names[j] || `Color ${j + 1}`,
        rgbA: colors[i],
        rgbB: colors[j],
        hexA: rgbToHex(colors[i]),
        hexB: rgbToHex(colors[j]),
        hueDiff: Math.round(hueDiff),
      });
    }
  }

  pairs.sort((a, b) => b.hueDiff - a.hueDiff);
  return pairs;
}

const resolveDivergingStepCoords = (
  i,
  steps,
  { isOdd, midIndex, half, endLrA, endLrB, midLr, midL, midC, cA, cB, hA, hB }
) => {
  if (isOdd && i === midIndex) {
    return {
      l: midL,
      c: midC,
      h: mod(hA + (mod(hB - hA + 540, 360) - 180) * 0.5, 360),
      stepLabel: "0 (Center)",
    };
  }
  if (i < half) {
    const t = isOdd ? i / midIndex : i / half;
    const dist = isOdd ? midIndex - i : Math.floor(half) - i;
    return {
      l: toeInv(lerp(endLrA, midLr, t)),
      c: lerp(Math.max(0.04, cA), midC, t ** 0.85),
      h: hA,
      stepLabel: `–${dist}`,
    };
  }
  const tFromPole = isOdd ? (steps - 1 - i) / midIndex : (steps - 1 - i) / half;
  const dist = isOdd ? i - midIndex : i - Math.floor(half) + 1;
  return {
    l: toeInv(lerp(endLrB, midLr, tFromPole)),
    c: lerp(Math.max(0.04, cB), midC, tFromPole ** 0.85),
    h: hB,
    stepLabel: `+${dist}`,
  };
};

/**
 * Generates Cynthia Brewer lightness-balanced diverging scale.
 *
 * @param {number[]} rgbA Left pole color [r, g, b]
 * @param {number[]} rgbB Right pole color [r, g, b]
 * @param {number} [steps=7] Number of steps (1..15)
 * @param {object} [options={}] Configuration options
 * @returns {Array<{ rgb: number[], hex: string, l: number, c: number, h: number, stepLabel: string }>}
 */
export function generateDivergingScale(rgbA, rgbB, steps = 7, options = {}) {
  const safeSteps = normalizeStepCount(steps, 7);
  const [lA, cA, hA] = rgbToOklch(rgbA);
  const [lB, cB, hB] = rgbToOklch(rgbB);
  const targetGamut = options.targetGamut || "p3";
  const isDark = Boolean(options.isDark);
  const softProof = Boolean(options.softProof);

  const balanceWeight = options.balanceWeight !== false;
  let endLA = lA;
  let endLB = lB;
  if (balanceWeight) {
    const avgL = (lA + lB) * 0.5;
    const targetL = isDark
      ? clamp(Math.max(lA, lB, avgL), 0.62, 0.82)
      : clamp(avgL, 0.48, 0.72);
    endLA = targetL;
    endLB = targetL;
  }

  const midStyle = options.midStyle || "neutral";
  let midL = isDark ? 0.28 : 0.94;
  if (midStyle === "surface") {
    midL = isDark ? 0.12 : 0.98;
  }
  const midC = 0.002;
  const endLrA = toe(endLA);
  const endLrB = toe(endLB);
  const midLr = toe(midL);

  const isOdd = safeSteps % 2 === 1;
  const midIndex = isOdd ? Math.floor(safeSteps / 2) : -1;
  const half = safeSteps / 2;
  const stepCtx = {
    isOdd,
    midIndex,
    half,
    endLrA,
    endLrB,
    midLr,
    midL,
    midC,
    cA,
    cB,
    hA,
    hB,
  };

  const result = [];
  for (let i = 0; i < safeSteps; i += 1) {
    const { l, c, h, stepLabel } = resolveDivergingStepCoords(
      i,
      safeSteps,
      stepCtx
    );
    result.push(
      mapAndFormatStep(l, c, h, targetGamut, softProof, { stepLabel })
    );
  }

  return result;
}
