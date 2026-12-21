/**
 * Perceptual Near Duplicate Detection.
 * Computes Euclidean OKLab distance (ΔE_OK) against peer swatches (< 0.06).
 */

import { rgbToHex, rgbToOklab } from "../color/conversions.js";

const OKLAB_DUPLICATE_THRESHOLD = 0.06;
const EMPTY_DUPLICATE_INFO = Object.freeze({
  isDuplicate: false,
  deltaE: 999,
  deltaHlc: 999,
  otherIndex: -1,
  hex: "",
});

const findClosestPeer = (targetRgb, index, colors) => {
  const [l1, a1, b1] = rgbToOklab(targetRgb);
  let minD = Number.POSITIVE_INFINITY;
  let closestPeer = -1;

  for (let j = 0; j < colors.length; j += 1) {
    if (j === index) {
      continue;
    }
    const [l2, a2, b2] = rgbToOklab(colors[j]);
    const d = Math.hypot(l1 - l2, a1 - a2, b1 - b2);
    if (d < minD) {
      minD = d;
      closestPeer = j;
    }
  }

  return { minD, closestPeer };
};

/**
 * Evaluates near-duplicate status for a swatch against its palette peers.
 * @param {number[]} rgb - Target sRGB [0..1]
 * @param {number} index - Target swatch index in colors
 * @param {number[][]} [colors=[]] - Palette sRGB [0..1] array
 * @returns {{ isDuplicate: boolean, deltaE: number, deltaHlc: number, otherIndex: number, hex: string }}
 */
export function getNearDuplicateInfo(rgb, index, colors = []) {
  if (
    !(Array.isArray(rgb) && Array.isArray(colors)) ||
    colors.length < 2 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= colors.length
  ) {
    return { ...EMPTY_DUPLICATE_INFO };
  }

  const { minD, closestPeer } = findClosestPeer(rgb, index, colors);
  if (closestPeer === -1) {
    return { ...EMPTY_DUPLICATE_INFO };
  }

  const isDuplicate = minD < OKLAB_DUPLICATE_THRESHOLD;
  return {
    isDuplicate,
    deltaE: Number(minD.toFixed(4)),
    deltaHlc: Number((minD / OKLAB_DUPLICATE_THRESHOLD).toFixed(2)),
    otherIndex: isDuplicate ? closestPeer : -1,
    hex: isDuplicate ? rgbToHex(colors[closestPeer]) : "",
  };
}
