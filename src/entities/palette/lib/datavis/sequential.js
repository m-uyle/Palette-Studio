/**
 * DataVis Sequential Scales (Single-Hue, Multi-Hue Presets & Palette Spectrum)
 */

import { simulatePrintColor } from "../cmyk/cmyk.js";
import {
  lerp,
  mod,
  rgbToHex,
  rgbToOklch,
  toe,
  toeInv,
} from "../color/conversions.js";
import { interpolateInSpace } from "../tokens/export/gradients.js";
import {
  computeSingleHueChroma,
  mapAndFormatStep,
  normalizeStepCount,
  resolveHueAnchorBounds,
} from "./shared.js";

const MULTI_HUE_PRESETS = {
  viridis: {
    id: "viridis",
    name: "Viridis",
    description: "Perceptually uniform dark-indigo → teal → bright-yellow",
    startL: 0.22,
    endL: 0.94,
    startH: 285,
    deltaH: -180,
    peakChroma: 0.18,
    direction: "ccw",
  },
  magma: {
    id: "magma",
    name: "Magma",
    description: "Black-purple → electric magenta → fiery orange → warm gold",
    startL: 0.18,
    endL: 0.95,
    startH: 300,
    deltaH: 155,
    peakChroma: 0.22,
    direction: "cw",
  },
  oceanic: {
    id: "oceanic",
    name: "Oceanic",
    description: "Deep abyss navy → vivid azure → arctic seafoam mint",
    startL: 0.2,
    endL: 0.95,
    startH: 260,
    deltaH: -100,
    peakChroma: 0.17,
    direction: "ccw",
  },
  thermal: {
    id: "thermal",
    name: "Thermal",
    description: "Deep ruby wine → flame vermilion → golden incandescent",
    startL: 0.18,
    endL: 0.96,
    startH: 350,
    deltaH: 95,
    peakChroma: 0.21,
    direction: "cw",
  },
};

/**
 * Generates a classic Single-Hue sequential scale interpolated in OKLrCH.
 * @param {number[]} baseRgb [r, g, b] in 0..1
 * @param {number} [steps=7] Number of steps (1..15)
 * @param {object} [options={}] Configuration options
 * @returns {Array<{ rgb: number[], hex: string, l: number, c: number, h: number }>}
 */
export function generateSingleHueScale(baseRgb, steps = 7, options = {}) {
  const safeSteps = normalizeStepCount(steps, 7);
  const [baseL, baseC, baseH] = rgbToOklch(baseRgb);
  const targetGamut = options.targetGamut || "p3";
  const invert = Boolean(options.invertLightness);
  const softProof = Boolean(options.softProof);

  const { lrMin, lrMax, anchorFromLight } = resolveHueAnchorBounds(
    baseL,
    invert
  );
  const tintC = Math.min(baseC * 0.28, 0.035);
  const deepC = Math.max(Math.min(baseC * 0.72, baseC), 0.045);

  const result = [];
  for (let i = 0; i < safeSteps; i += 1) {
    const t = safeSteps === 1 ? 0.5 : i / (safeSteps - 1);
    const l = toeInv(lerp(lrMin, lrMax, t));
    const tFromLight = invert ? 1 - t : t;
    const c = computeSingleHueChroma(
      tFromLight,
      anchorFromLight,
      baseC,
      tintC,
      deepC
    );
    result.push(mapAndFormatStep(l, c, baseH, targetGamut, softProof));
  }
  return result;
}

const generateMultiHuePresetScale = (
  p,
  steps,
  targetGamut,
  softProof,
  invert
) => {
  const startLr = toe(invert ? p.endL : p.startL);
  const endLr = toe(invert ? p.startL : p.endL);
  const result = [];
  for (let i = 0; i < steps; i += 1) {
    const t = steps === 1 ? 0.5 : i / (steps - 1);
    const l = toeInv(lerp(startLr, endLr, t));
    const h = mod(p.startH + p.deltaH * t, 360);
    const arc = Math.sin(Math.PI * t ** 0.85);
    const c = Math.max(0.015, p.peakChroma * arc);
    result.push(mapAndFormatStep(l, c, h, targetGamut, softProof));
  }
  return result;
};

/**
 * Generates a Multi-Hue sequential ramp in OKLrCH with smooth hue rotation and soft gamut mapping.
 *
 * @param {number[]} baseRgb [r, g, b] in 0..1
 * @param {number} [steps=7] Number of steps (1..15)
 * @param {object} [options={}] Configuration options
 * @returns {Array<{ rgb: number[], hex: string, l: number, c: number, h: number }>}
 */
export function generateMultiHueScale(baseRgb, steps = 7, options = {}) {
  const safeSteps = normalizeStepCount(steps, 7);
  const targetGamut = options.targetGamut || "p3";
  const presetKey = options.preset;
  const softProof = Boolean(options.softProof);
  const invert = Boolean(options.invertLightness);

  if (presetKey && MULTI_HUE_PRESETS[presetKey]) {
    return generateMultiHuePresetScale(
      MULTI_HUE_PRESETS[presetKey],
      safeSteps,
      targetGamut,
      softProof,
      invert
    );
  }

  const [baseL, baseC, baseH] = rgbToOklch(baseRgb);
  const rotation = Math.abs(options.deltaH ?? 90);
  const signedRot = options.direction === "ccw" ? -rotation : rotation;
  const startH = mod(baseH - signedRot * 0.5, 360);

  const { lrMin, lrMax, anchorFromLight } = resolveHueAnchorBounds(
    baseL,
    invert
  );
  const peakC = baseC > 0.015 ? Math.max(baseC * 1.15, 0.12) : baseC;
  const tintC = Math.min(peakC * 0.35, 0.055);
  const deepC = Math.max(Math.min(peakC * 0.78, peakC), 0.06);

  const result = [];
  for (let i = 0; i < safeSteps; i += 1) {
    const t = safeSteps === 1 ? 0.5 : i / (safeSteps - 1);
    const l = toeInv(lerp(lrMin, lrMax, t));
    const tFromLight = invert ? 1 - t : t;
    const c = computeSingleHueChroma(
      tFromLight,
      anchorFromLight,
      peakC,
      tintC,
      deepC
    );
    const h = mod(startH + signedRot * t, 360);
    result.push(mapAndFormatStep(l, c, h, targetGamut, softProof));
  }
  return result;
}

/**
 * Generates a unified spectrum sequential ramp interpolating through all active palette swatches in order.
 * @param {number[][]} colors Array of [r, g, b]
 * @param {number} [steps=7] Number of output steps (1..15)
 * @param {object} [options={}] Configuration options
 * @returns {Array<{ rgb: number[], hex: string, l: number, c: number, h: number }>}
 */
export function generateSpectrumSequential(colors, steps = 7, options = {}) {
  if (!colors || colors.length === 0) {
    return [];
  }
  const safeSteps = normalizeStepCount(steps, 7);
  if (colors.length === 1) {
    return generateSingleHueScale(colors[0], safeSteps, options);
  }

  const softProof = Boolean(options.softProof);
  const space = options.space || "oklch";

  const result = [];
  const n = colors.length;

  for (let i = 0; i < safeSteps; i += 1) {
    const t = safeSteps === 1 ? 0.5 : i / (safeSteps - 1);
    const pos = t * (n - 1);
    const idx0 = Math.floor(pos);
    const idx1 = Math.min(n - 1, idx0 + 1);
    const subT = pos - idx0;

    const mapped = interpolateInSpace(colors[idx0], colors[idx1], space, subT);
    const rgb = softProof ? simulatePrintColor(mapped) : mapped;
    const [l, c, h] = rgbToOklch(rgb);

    result.push({
      rgb,
      hex: rgbToHex(rgb),
      l: Math.round(l * 100),
      c: Number(c.toFixed(3)),
      h: Math.round(h),
    });
  }

  return result;
}
