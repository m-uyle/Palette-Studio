/**
 * Palette Studio v2.1 - Core Domain: Palette & Colorimetry Adjustments
 * Pure algorithms for reactive chroma scaling, lightness shifting,
 * temperature bias adjustment, and fine-tuning.
 */

import {
  findGamutCusp,
  maxGamutChroma,
  maxGamutChromaP3,
} from "../gamut/boundaries.js";
import { gamutSafe } from "../gamut/mapping.js";
import { clamp, mod, rgbToOklch, toe, toeInv } from "./conversions.js";

const WARM_POLE_H = 50;
const COOL_POLE_H = 222;

const toFiniteNumber = (val, fallback = 0) => {
  const num = Number(val ?? fallback);
  return Number.isFinite(num) ? num : fallback;
};

const getDynamicMaxChroma = (hue, activeGamut) => {
  const cusp = findGamutCusp(hue, activeGamut);
  return Math.max(cusp.peakC, activeGamut === "p3" ? 0.36 : 0.32);
};

const mapAdjustedColor = (l, c, h, activeGamut, preserveInGamutChroma) => {
  if (preserveInGamutChroma) {
    const localMaxC =
      activeGamut === "p3"
        ? maxGamutChromaP3(l, h, Math.max(c, 0.42))
        : maxGamutChroma(l, h, Math.max(c, 0.4));
    if (c <= localMaxC) {
      return gamutSafe(l, c, h, activeGamut, {
        gamutClipMode: "pure",
        smartGamutFallbackMode: "off",
      });
    }
  }
  return gamutSafe(l, c, h, activeGamut);
};

/**
 * Calculates the shortest angular difference between two hues on the 360° color wheel.
 * @param {number} fromH - Source hue angle in degrees [0..360].
 * @param {number} toH - Target hue angle in degrees [0..360].
 * @returns {number} Shortest signed angular distance in range [-180, 180].
 */
const shortestAngularDiff = (fromH, toH) =>
  ((((toH - fromH) % 360) + 540) % 360) - 180;

const shiftAdjustedLightness = (curL0, deltaL, maxFactor) => {
  const curLr = toe(curL0);
  const factor = Math.min(maxFactor, Math.abs(deltaL) * 0.36);
  const nextLr =
    deltaL > 0
      ? clamp(curLr + (0.94 - curLr) * factor, 0.08, 0.98)
      : clamp(curLr - (curLr - 0.1) * factor, 0.08, 0.98);
  return toeInv(nextLr);
};

const shiftAdjustedTemperature = (curH, deltaT, maxPull) => {
  const pole = deltaT > 0 ? COOL_POLE_H : WARM_POLE_H;
  const pullFactor = Math.min(maxPull, Math.abs(deltaT) * 0.3);
  return mod(curH + shortestAngularDiff(curH, pole) * pullFactor, 360);
};

const fineTuneSingleSwatch = (color, baselineToken, pLocks, ctx) => {
  const [curL0, curC0, curH0] = baselineToken || rgbToOklch(color);
  const curL =
    !pLocks.l && Math.abs(ctx.deltaL) > 1e-6
      ? shiftAdjustedLightness(curL0, ctx.deltaL, 0.65)
      : curL0;
  let curC = curC0;
  if (!pLocks.c && Math.abs(ctx.deltaTC) > 1e-6) {
    const dynamicMax = getDynamicMaxChroma(curH0, ctx.activeGamut);
    curC = clamp(curC0 * ctx.chromaRatio, Math.min(curC0, 0.015), dynamicMax);
  }
  const curH =
    !pLocks.h && Math.abs(ctx.deltaT) > 1e-6
      ? shiftAdjustedTemperature(curH0, ctx.deltaT, 0.6)
      : curH0;

  return mapAdjustedColor(
    curL,
    curC,
    curH,
    ctx.activeGamut,
    Math.abs(ctx.deltaTC) <= 1e-6
  );
};

const mapPaletteSwatches = ({
  colors,
  locked,
  parameterLocks,
  baselineTokens,
  mapper,
}) => {
  const nextColors = [...colors];
  let anyModified = false;

  for (let i = 0; i < colors.length; i += 1) {
    if (locked[i]) {
      continue;
    }
    nextColors[i] = mapper(
      colors[i],
      baselineTokens?.[i],
      parameterLocks[i] || {}
    );
    anyModified = true;
  }

  return { colors: nextColors, modified: anyModified };
};

const buildFineTuneContext = ({
  type,
  tuneVal,
  currentSettings,
  baselineSettings,
  activeGamut,
}) => {
  const s = currentSettings || {};
  const safeTuneVal = toFiniteNumber(tuneVal, 0);
  const targetTT =
    (type === "temperature" ? safeTuneVal : toFiniteNumber(s.temperatureTune)) /
    100;
  const targetTC =
    (type === "chroma" ? safeTuneVal : toFiniteNumber(s.chromaTune)) / 100;
  const targetTL =
    (type === "lightness" ? safeTuneVal : toFiniteNumber(s.lightnessTune)) /
    100;

  const baseSettings = baselineSettings || {
    chroma: s.chroma || "balanced",
    lightness: s.lightness || "balanced",
    temperature: s.temperature || "balanced",
    chromaTune: toFiniteNumber(s.chromaTune),
    lightnessTune: toFiniteNumber(s.lightnessTune),
    temperatureTune: toFiniteNumber(s.temperatureTune),
  };

  const deltaTC = targetTC - toFiniteNumber(baseSettings.chromaTune) / 100;
  const deltaTL = targetTL - toFiniteNumber(baseSettings.lightnessTune) / 100;
  const deltaTT = targetTT - toFiniteNumber(baseSettings.temperatureTune) / 100;

  return {
    deltaTC,
    chromaRatio: 2 ** (deltaTC * 0.75),
    deltaL: deltaTL * 0.85,
    deltaT: -deltaTT,
    activeGamut,
  };
};

/**
 * Applies continuous fine-tuning offsets (Chroma, Lightness, Temperature) to unlocked swatches.
 */
export function fineTunePaletteColorimetry({
  colors = [],
  locked = [],
  parameterLocks = [],
  baselineTokens = null,
  baselineSettings = null,
  type,
  tuneVal = 0,
  currentSettings = {},
  activeGamut = "p3",
}) {
  if (colors.length === 0) {
    return { colors: [], modified: false };
  }

  const ctx = buildFineTuneContext({
    type,
    tuneVal,
    currentSettings,
    baselineSettings,
    activeGamut,
  });

  return mapPaletteSwatches({
    colors,
    locked,
    parameterLocks,
    baselineTokens,
    mapper: (color, baselineToken, pLocks) =>
      fineTuneSingleSwatch(color, baselineToken, pLocks, ctx),
  });
}
