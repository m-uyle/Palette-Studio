/**
 * Palette Studio v2.0 - Semantic Tokens Engine
 * Pure math and color harmonizer for Success, Warning, Error, Info based on primary hue.
 */

import { calculatePrintCMYK } from "../cmyk/cmyk.js";
import {
  clamp,
  formatOklch,
  lerp,
  mod,
  rgbToHex,
  rgbToOklch,
} from "../color/conversions.js";
import { findGamutCusp } from "../gamut/boundaries.js";
import { gamutSafeInfo } from "../gamut/mapping.js";
import { generateAccessibleTones } from "../tonal/contrast-finder.js";
import { individualShades } from "../tonal/tonal-scale.js";

const SEMANTIC_DEFINITIONS = [
  {
    key: "success",
    label: "Success",
    purpose: "Positive outcome",
    hue: 145,
    lightness: 0.58,
    chromaFactor: 0.92,
  },
  {
    key: "warning",
    label: "Warning",
    purpose: "Attention / caution",
    hue: 82,
    lightness: 0.68,
    chromaFactor: 0.82,
  },
  {
    key: "error",
    label: "Error",
    purpose: "Failure / destructive",
    hue: 25,
    lightness: 0.58,
    chromaFactor: 0.9,
  },
  {
    key: "info",
    label: "Info",
    purpose: "Neutral information",
    hue: 235,
    lightness: 0.58,
    chromaFactor: 0.82,
  },
];

function blendHue(a, b, amount) {
  const delta = mod(b - a + 180, 360) - 180;
  return mod(a + delta * clamp(amount, 0, 1), 360);
}

function optimalLightnessForHue(
  h,
  lightnessMode = "balanced",
  targetGamut = "p3"
) {
  const cusp = findGamutCusp(h, targetGamut);
  const baseL = cusp.peakL;
  if (lightnessMode === "light") {
    return clamp(baseL + 0.08, 0.45, 0.85);
  }
  if (lightnessMode === "dark") {
    return clamp(baseL - 0.08, 0.35, 0.75);
  }
  return clamp(baseL, 0.4, 0.8);
}

const resolveSemanticBaseChroma = (primaryC, cusp, targetGamut, chromaMode) => {
  if (chromaMode === "muted") {
    return clamp(0.062 + primaryC * 0.4, 0.055, 0.115);
  }
  if (chromaMode === "vivid") {
    return clamp(
      Math.max(0.145 + primaryC * 0.45, cusp.peakC * 0.8),
      0.14,
      targetGamut === "p3" ? 0.28 : 0.24
    );
  }
  return clamp(0.105 + primaryC * 0.45, 0.1, 0.18);
};

const computeSemanticColorCoords = (
  def,
  primaryOklch,
  targetGamut,
  chromaMode,
  lightnessMode
) => {
  const h = mod(blendHue(def.hue, primaryOklch[2], 0.16), 360);
  const cusp = findGamutCusp(h, targetGamut);
  const baseC = resolveSemanticBaseChroma(
    primaryOklch[1],
    cusp,
    targetGamut,
    chromaMode
  );
  const cMinMap = { muted: 0.048, vivid: 0.12 };
  const cMinBound = cMinMap[chromaMode] ?? 0.075;
  const defaultMaxC = targetGamut === "p3" ? 0.26 : 0.22;
  const cMaxBound = chromaMode === "muted" ? 0.115 : defaultMaxC;
  const c = clamp(baseC * def.chromaFactor, cMinBound, cMaxBound);

  const lShiftMap = { light: 0.065, dark: -0.065 };
  const lShift = lShiftMap[lightnessMode] ?? 0;
  const baseNaturalL =
    def.lightness +
    (optimalLightnessForHue(h, lightnessMode, targetGamut) - 0.62) * 0.14 +
    lShift;
  const naturalL =
    chromaMode === "vivid"
      ? lerp(baseNaturalL, cusp.peakL, 0.35)
      : baseNaturalL;
  const lVal = clamp(naturalL, 0.4, 0.82);
  const { rgb } = gamutSafeInfo(lVal, c, h, targetGamut);
  return { rgb, lVal, c, h };
};

export function rerollSemanticColor(
  key,
  targetGamut = "p3",
  currentRgb = null
) {
  const def = SEMANTIC_DEFINITIONS.find((d) => d.key === key);
  if (!def) {
    return null;
  }
  const curH = Array.isArray(currentRgb) ? rgbToOklch(currentRgb)[2] : def.hue;
  let offset = (Math.random() * 2 - 1) * 28;
  let h = mod(def.hue + offset, 360);
  if (Math.abs(((h - curH + 540) % 360) - 180) < 8) {
    offset = offset >= 0 ? 22 : -22;
    h = mod(def.hue + offset, 360);
  }
  const cusp = findGamutCusp(h, targetGamut);
  const l = clamp(def.lightness + (Math.random() * 2 - 1) * 0.1, 0.42, 0.78);
  const c = clamp(
    cusp.peakC * (0.55 + Math.random() * 0.32),
    0.08,
    targetGamut === "p3" ? 0.26 : 0.22
  );
  return gamutSafeInfo(l, c, h, targetGamut).rgb;
}

export function resolveSemanticModes(settings = {}) {
  const cTune = Number(settings.chromaTune);
  let chromaMode = settings.chroma || "balanced";
  if (Number.isFinite(cTune)) {
    if (cTune <= -20) {
      chromaMode = "muted";
    } else if (cTune >= 20) {
      chromaMode = "vivid";
    }
  }
  const lTune = Number(settings.lightnessTune);
  let lightnessMode = settings.lightness || "balanced";
  if (Number.isFinite(lTune)) {
    if (lTune <= -20) {
      lightnessMode = "dark";
    } else if (lTune >= 20) {
      lightnessMode = "light";
    }
  }
  return { chromaMode, lightnessMode };
}

export function buildSemanticColors(primaryColorRgb, options = {}) {
  const {
    targetGamut = "p3",
    chromaMode = "balanced",
    lightnessMode = "balanced",
    isUnified = false,
    overrides = {},
  } = options;
  if (!primaryColorRgb) {
    return [];
  }

  const primaryOklch = rgbToOklch(primaryColorRgb);
  const result = [];

  for (const def of SEMANTIC_DEFINITIONS) {
    let rgb, lVal, c, h;
    if (overrides?.[def.key]) {
      rgb = overrides[def.key];
      [lVal, c, h] = rgbToOklch(rgb);
    } else {
      ({ rgb, lVal, c, h } = computeSemanticColorCoords(
        def,
        primaryOklch,
        targetGamut,
        chromaMode,
        lightnessMode
      ));
    }

    const gamut = gamutSafeInfo(lVal, c, h, targetGamut);
    const shades = individualShades(rgb, targetGamut, isUnified);
    const accessible = generateAccessibleTones(rgb, targetGamut);
    const cmykData = calculatePrintCMYK(rgb, rgbToOklch(rgb));

    result.push({
      ...def,
      rgb,
      hex: rgbToHex(rgb),
      oklch: [lVal, c, h],
      p3: gamut.p3,
      css: gamut.css || rgbToHex(rgb),
      oklchCss: gamut.oklchCss,
      oklchText: formatOklch(rgb),
      cmyk: cmykData.text,
      cmykData,
      shades,
      accessible,
    });
  }

  return result;
}
