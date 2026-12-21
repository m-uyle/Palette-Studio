/**
 * Color Vision Deficiency (CVD) Simulation
 * Standardized Machado (2009) physiologically-based linear-RGB severity-1.0 matrices
 * for Protanopia, Deuteranopia, and Tritanopia.
 */

import { clamp, linearToSrgb, srgbToLinear } from "./conversions.js";

/** @type {readonly ["normal", "protanopia", "deuteranopia", "tritanopia"]} */
export const CVD_KEYS = Object.freeze([
  "normal",
  "protanopia",
  "deuteranopia",
  "tritanopia",
]);

/** @type {Record<string, string>} */
const CVD_LABELS = {
  normal: "Normal Vision",
  protanopia: "Protanopia (Red-Blind)",
  deuteranopia: "Deuteranopia (Green-Blind)",
  tritanopia: "Tritanopia (Blue-Blind)",
};

/**
 * Machado, Oliveira & Fernandes (2009) 3x3 linear-RGB CVD simulation matrices (severity = 1.0).
 * @type {Record<string, number[]>}
 */
const CVD_MATRICES = {
  protanopia: [
    0.152_286, 1.052_583, -0.204_868, 0.114_503, 0.786_281, 0.099_216,
    -0.003_882, -0.048_116, 1.051_998,
  ],
  deuteranopia: [
    0.367_322, 0.860_646, -0.227_968, 0.280_085, 0.672_501, 0.047_413,
    -0.011_82, 0.042_94, 0.968_881,
  ],
  tritanopia: [
    1.255_528, -0.076_749, -0.178_779, -0.078_411, 0.930_809, 0.147_602,
    0.004_733, 0.691_367, 0.3039,
  ],
};

/**
 * Resolves CVD mode identifier from index (0..3) or string key.
 * @param {number|string} keyOrIndex
 * @returns {"normal"|"protanopia"|"deuteranopia"|"tritanopia"}
 */
function getCvdKey(keyOrIndex) {
  if (typeof keyOrIndex === "number") {
    const idx = Number.isFinite(keyOrIndex)
      ? Math.max(0, Math.min(3, Math.trunc(keyOrIndex)))
      : 0;
    return CVD_KEYS[idx] || "normal";
  }
  const key = String(keyOrIndex || "").toLowerCase();
  return CVD_KEYS.includes(key) ? key : "normal";
}

/**
 * Returns user-facing label for CVD mode.
 * @param {number|string} keyOrIndex
 * @returns {string}
 */
export function getCvdLabel(keyOrIndex) {
  const key = getCvdKey(keyOrIndex);
  return CVD_LABELS[key] || CVD_LABELS.normal;
}

/**
 * Simulates color vision deficiency for normalized sRGB [0..1] in linear-RGB space.
 * @param {number[]} rgb
 * @param {number|string} [typeOrIndex="normal"]
 * @returns {[number, number, number]}
 */
export function simulateCvd(rgb, typeOrIndex = "normal") {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return [0.5, 0.5, 0.5];
  }

  const key = getCvdKey(typeOrIndex);
  if (key === "normal") {
    return [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])];
  }

  const m = CVD_MATRICES[key];

  const lr = srgbToLinear(clamp(rgb[0]));
  const lg = srgbToLinear(clamp(rgb[1]));
  const lb = srgbToLinear(clamp(rgb[2]));

  const simLr = m[0] * lr + m[1] * lg + m[2] * lb;
  const simLg = m[3] * lr + m[4] * lg + m[5] * lb;
  const simLb = m[6] * lr + m[7] * lg + m[8] * lb;

  return [
    clamp(linearToSrgb(simLr), 0, 1),
    clamp(linearToSrgb(simLg), 0, 1),
    clamp(linearToSrgb(simLb), 0, 1),
  ];
}
