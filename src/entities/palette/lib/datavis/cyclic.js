/**
 * DataVis Closed-Loop Cyclic Scales (0° ↔ 360°)
 */

import { clamp, lerp, mod, rgbToOklch, toeInv } from "../color/conversions.js";
import {
  mapAndFormatStep,
  normalizeStepCount,
  oklabToOklch,
  rgbToToeOklab,
} from "./shared.js";

const buildCyclicWheelStep = (t, baseHue, l, c, targetGamut, softProof) => {
  const h = mod(baseHue + t * 360, 360);
  return mapAndFormatStep(l, c, h, targetGamut, softProof, {
    angle: Math.round(t * 360),
  });
};

const resolvePaletteLoopColors = (colors, stopIndices) => {
  const baseColors = colors && colors.length > 0 ? colors : [[0.2, 0.4, 0.8]];
  if (!Array.isArray(stopIndices) || stopIndices.length === 0) {
    return baseColors;
  }
  const customStops = stopIndices
    .map((idx) => baseColors[idx])
    .filter((c) => Array.isArray(c));
  return customStops.length > 0 ? customStops : baseColors;
};

/**
 * Generates a closed periodic cyclic scale where step[0] seamlessly meets step[end].
 *
 * @param {number[][]} colors Palette swatches [r, g, b][]
 * @param {number} [steps=12] Number of steps around the cycle (e.g. 8, 12, 16, 24)
 * @param {'harmonic-wheel'|'twilight'|'palette-loop'} [type='harmonic-wheel'] Cyclic algorithm type
 * @param {object} [options={}] Configuration options
 * @returns {Array<{ rgb: number[], hex: string, angle: number, l: number, c: number, h: number }>}
 */
export function generateCyclicScale(
  colors,
  steps = 12,
  type = "harmonic-wheel",
  options = {}
) {
  const safeSteps = normalizeStepCount(steps, 12);
  const targetGamut = options.targetGamut || "p3";
  const softProof = Boolean(options.softProof);

  let baseHue = options.baseHue ?? 0;
  if (colors && colors.length > 0 && options.baseHue === undefined) {
    const [, , h0] = rgbToOklch(colors[0]);
    baseHue = h0;
  }

  if (type === "harmonic-wheel") {
    const l = options.isoluminantL ?? 0.65;
    const c = options.targetChroma ?? 0.14;
    return Array.from({ length: safeSteps }, (_, i) =>
      buildCyclicWheelStep(i / safeSteps, baseHue, l, c, targetGamut, softProof)
    );
  }

  if (type === "twilight") {
    const targetC = options.targetChroma ?? 0.13;
    return Array.from({ length: safeSteps }, (_, i) => {
      const t = i / safeSteps;
      const l = clamp(0.58 + 0.22 * Math.sin(2 * Math.PI * t), 0.2, 0.92);
      return buildCyclicWheelStep(
        t,
        baseHue,
        l,
        targetC,
        targetGamut,
        softProof
      );
    });
  }

  if (type === "palette-loop") {
    const validColors = resolvePaletteLoopColors(colors, options.stopIndices);
    const n = validColors.length;
    const labs = validColors.map(rgbToToeOklab);
    const result = [];

    for (let i = 0; i < safeSteps; i += 1) {
      const t = i / safeSteps;
      const angle = Math.round(t * 360);
      const rawPos = t * n;
      const idx0 = Math.floor(rawPos) % n;
      const idx1 = (idx0 + 1) % n;
      const subT = rawPos - Math.floor(rawPos);

      const smoothT = (1 - Math.cos(subT * Math.PI)) * 0.5;
      const lab0 = labs[idx0];
      const lab1 = labs[idx1];

      const l = toeInv(lerp(lab0[0], lab1[0], smoothT));
      const a = lerp(lab0[1], lab1[1], smoothT);
      const b = lerp(lab0[2], lab1[2], smoothT);
      const [, c, h] = oklabToOklch(l, a, b);

      result.push(mapAndFormatStep(l, c, h, targetGamut, softProof, { angle }));
    }
    return result;
  }

  return [];
}
