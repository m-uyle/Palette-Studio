/**
 * Gamut Mapping & Relative Chroma (sRGB & Display P3)
 * C1-smooth chroma compression, hard clipping, relative chroma normalization,
 * and diagnostic gamut info for UI display.
 */

import {
  clamp,
  mod,
  oklchToDisplayP3,
  oklchToRgb,
  rgbToHex,
} from "../color/conversions.js";
import {
  findCusp,
  findGamutCusp,
  findGamutIntersection,
  getCs,
  maxGamutChroma,
  maxGamutChromaP3,
} from "./boundaries.js";

const isInUnitCube = (rgb) => {
  if (!(rgb && Array.isArray(rgb)) || rgb.length < 3) {
    return false;
  }
  const [r, g, b] = rgb;
  return (
    typeof r === "number" &&
    !Number.isNaN(r) &&
    r >= -0.0001 &&
    r <= 1.0001 &&
    typeof g === "number" &&
    !Number.isNaN(g) &&
    g >= -0.0001 &&
    g <= 1.0001 &&
    typeof b === "number" &&
    !Number.isNaN(b) &&
    b >= -0.0001 &&
    b <= 1.0001
  );
};

const resolveChromaAnchor = (safeL, normH, targetGamut) => {
  const rad = (normH * Math.PI) / 180;
  const [, cMid, srgbMax] = getCs(safeL, Math.cos(rad), Math.sin(rad));
  if (targetGamut === "p3") {
    const p3Max = maxGamutChromaP3(safeL, normH);
    const p3Mid = cMid * (p3Max / Math.max(1e-5, srgbMax));
    const anchor = Math.min(p3Max * 0.92, Math.max(p3Mid, p3Max * 0.62));
    return { anchor, maxC: p3Max };
  }
  const anchor = Math.min(srgbMax * 0.92, Math.max(cMid, srgbMax * 0.6));
  return { anchor, maxC: srgbMax };
};

/**
 * Converts perceptual relative chroma cRel ∈ [0..1] to OKLCH chroma C
 * using smooth Ottosson saturation curves (sRGB) or gamut max (P3),
 * keeping perceived colorfulness consistent across hues.
 * @param {number} l - OKLab lightness [0..1]
 * @param {number} cRel - Relative chroma [0..1]
 * @param {number} h - Hue [0..360)
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @returns {number}
 */
export function chromaFromRelative(l, cRel, h, targetGamut = "p3") {
  const safeL = clamp(Number(l) || 0, 0.001, 0.999);
  const rel = clamp(Number(cRel) || 0, 0, 1);
  const normH = mod(Number(h) || 0, 360);
  if (rel <= 0) {
    return 0;
  }

  const { anchor, maxC } = resolveChromaAnchor(safeL, normH, targetGamut);
  if (rel <= 0.8) {
    return (rel / 0.8) * anchor;
  }
  return anchor + ((rel - 0.8) / 0.2) * Math.max(0, maxC - anchor);
}

/**
 * Computes normalized relative chroma cRel ∈ [0..1] for OKLCH (l, c, h).
 * @param {number} l
 * @param {number} c
 * @param {number} h
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @returns {number}
 */
export function relativeChroma(l, c, h, targetGamut = "p3") {
  const safeL = clamp(Number(l) || 0, 0.001, 0.999);
  const safeC = Math.max(0, Number(c) || 0);
  const normH = mod(Number(h) || 0, 360);
  if (safeC <= 0) {
    return 0;
  }

  const { anchor, maxC } = resolveChromaAnchor(safeL, normH, targetGamut);
  if (safeC <= anchor) {
    return anchor > 1e-6 ? clamp((safeC / anchor) * 0.8, 0, 0.8) : 0;
  }
  return clamp(
    0.8 + ((safeC - anchor) / Math.max(1e-6, maxC - anchor)) * 0.2,
    0.8,
    1
  );
}

const computeSoftL0Pull = (numL, cuspL, requestedC, localMaxC) => {
  const rampStart = localMaxC * 0.9;
  const rampSpan = Math.max(0.08, localMaxC * 0.6);
  const tRamp = clamp((requestedC - rampStart) / rampSpan, 0, 1);
  const smoothWeight = tRamp * tRamp * (3 - 2 * tRamp);
  const ld = numL - cuspL;
  const sideHalf = ld > 0 ? 1 - cuspL : cuspL;
  const scale = Math.max(0.05, 2 * sideHalf);
  const e1 = 0.5 + Math.abs(ld) / scale + 0.05 * requestedC;
  const L0 =
    cuspL +
    Math.sign(ld) *
      scale *
      (e1 - Math.sqrt(Math.max(0, e1 * e1 - (2 * Math.abs(ld)) / scale)));
  return (
    smoothWeight *
    clamp((cuspL - numL) * 0.14 + (L0 - numL) * 0.08, -0.035, 0.035)
  );
};

const isRgbOutOfRange = (rgb) =>
  rgb[0] < 0 ||
  rgb[0] > 1 ||
  rgb[1] < 0 ||
  rgb[1] > 1 ||
  rgb[2] < 0 ||
  rgb[2] > 1;

const compressSoftChroma = (requestedC, localMaxC) => {
  if (localMaxC <= 1e-6) {
    return 0;
  }
  const knee = 0.85 * localMaxC;
  if (requestedC <= knee) {
    return requestedC;
  }
  const headroom = 0.15 * localMaxC;
  return (
    knee + headroom * Math.tanh((requestedC - knee) / Math.max(1e-6, headroom))
  );
};

/**
 * Cusp-aware C1-smooth gamut mapper (0.85 * Cmax tanh knee + adaptive L0 cusp pull).
 * Never produces NaN, keeps all output channels strictly inside [0, 1]^3,
 * and maintains C1 derivative continuity at C = 0.85 * Cmax.
 * @param {number} l - OKLab lightness [0..1]
 * @param {number} c - Requested OKLCH chroma
 * @param {number} h - Hue [0..360)
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @param {object} [options={}]
 * @returns {number[]}
 */
function softGamutMap(l, c, h, targetGamut = "p3", options = {}) {
  let numL = clamp(Number.isFinite(Number(l)) ? Number(l) : 0.5, 0, 1);
  const requestedC = Math.max(0, Number.isFinite(Number(c)) ? Number(c) : 0);
  const numH = mod(Number.isFinite(Number(h)) ? Number(h) : 0, 360);
  const rad = (numH * Math.PI) / 180;
  const a_ = Math.cos(rad);
  const b_ = Math.sin(rad);
  const adaptive = options.adaptiveL0 !== false;
  const isP3Target = targetGamut === "p3";

  const cuspSrgb = isP3Target ? null : findCusp(a_, b_);

  let localMaxC = isP3Target
    ? maxGamutChromaP3(numL, numH, Math.max(requestedC, 0.42))
    : findGamutIntersection(a_, b_, numL, 1, numL, cuspSrgb);

  // Smooth cusp-centered L0 shift starting after 0.90 * localMaxC (preserves C1 knee at 0.85 * Cmax)
  if (adaptive && requestedC > localMaxC * 0.9 && requestedC > 0.01) {
    const cuspL = isP3Target ? findGamutCusp(numH, "p3").peakL : cuspSrgb.L;
    if (Math.abs(cuspL - numL) > 0.01) {
      const pull = computeSoftL0Pull(numL, cuspL, requestedC, localMaxC);
      if (Math.abs(pull) > 1e-9) {
        numL = clamp(numL + pull, 0.002, 0.998);
        localMaxC = isP3Target
          ? maxGamutChromaP3(numL, numH, Math.max(requestedC, 0.42))
          : findGamutIntersection(a_, b_, numL, 1, numL, cuspSrgb);
      }
    }
  }

  let mappedC = compressSoftChroma(requestedC, localMaxC);

  let rawSrgb = oklchToRgb([numL, mappedC, numH]);
  let rawP3 = oklchToDisplayP3([numL, mappedC, numH]);
  const targetRaw = isP3Target ? rawP3 : rawSrgb;
  if (isRgbOutOfRange(targetRaw)) {
    mappedC = Math.min(mappedC, localMaxC);
    rawSrgb = oklchToRgb([numL, mappedC, numH]);
    rawP3 = oklchToDisplayP3([numL, mappedC, numH]);
  }

  const rgbClamped = [
    clamp(rawSrgb[0], 0, 1),
    clamp(rawSrgb[1], 0, 1),
    clamp(rawSrgb[2], 0, 1),
  ];
  rgbClamped._oklch = [numL, mappedC, numH];
  rgbClamped._p3 = [
    clamp(rawP3[0], 0, 1),
    clamp(rawP3[1], 0, 1),
    clamp(rawP3[2], 0, 1),
  ];
  return rgbClamped;
}

/**
 * Clips or softly compresses chroma to stay within target gamut while preserving lightness and hue.
 * Returns cloned sRGB array decorated with _oklch and _p3 metadata.
 * @param {number} l
 * @param {number} c
 * @param {number} h
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @param {object} [settings={}]
 * @returns {number[]}
 */
export function gamutSafe(l, c, h, targetGamut = "p3", settings = {}) {
  const safeSettings = settings || {};
  const pureOklch = safeSettings.gamutClipMode === "pure";
  const fallbackMode = safeSettings.smartGamutFallbackMode || "off";

  if (!pureOklch || fallbackMode === "auto") {
    return softGamutMap(l, c, h, targetGamut, {
      adaptiveL0: safeSettings.adaptiveL0 !== false,
    });
  }

  const numL = clamp(Number(l) || 0);
  const requestedC = Math.max(0, Number(c) || 0);
  const numH = mod(Number(h) || 0, 360);
  const rawSrgb = oklchToRgb([numL, requestedC, numH]);
  const rgbClamped = [clamp(rawSrgb[0]), clamp(rawSrgb[1]), clamp(rawSrgb[2])];
  rgbClamped._oklch = [numL, requestedC, numH];
  const rawP3 = oklchToDisplayP3([numL, requestedC, numH]);
  rgbClamped._p3 = [clamp(rawP3[0]), clamp(rawP3[1]), clamp(rawP3[2])];
  return rgbClamped;
}

const resolveGamutSpace = (targetGamut, isSrgb, isP3) => {
  if (targetGamut === "p3") {
    if (isSrgb) {
      return { space: "srgb", limited: false };
    }
    if (isP3) {
      return { space: "p3", limited: false };
    }
    return { space: "limited", limited: true };
  }
  return isSrgb
    ? { space: "srgb", limited: false }
    : { space: "limited", limited: true };
};

/**
 * Computes diagnostic gamut status and CSS representations for UI display.
 * @param {number} l
 * @param {number} c
 * @param {number} h
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @param {object} [settings={}]
 * @returns {object}
 */
export function gamutSafeInfo(l, c, h, targetGamut = "p3", settings = {}) {
  const safeSettings = settings || {};
  const numL = clamp(Number(l) || 0);
  const requestedC = Math.max(0, Number(c) || 0);
  const numH = mod(Number(h) || 0, 360);

  const maxCSrgb = maxGamutChroma(numL, numH, Math.max(requestedC, 0.4));
  const maxCP3 = maxGamutChromaP3(numL, numH, Math.max(requestedC, 0.42));
  const activeMaxC = targetGamut === "p3" ? maxCP3 : maxCSrgb;
  const pureOklch = safeSettings.gamutClipMode === "pure";
  const fallbackMode = safeSettings.smartGamutFallbackMode || "off";

  const rawRequestedSrgb = oklchToRgb([numL, requestedC, numH]);
  const rawRequestedP3 = oklchToDisplayP3([numL, requestedC, numH]);
  const requestedInTarget =
    requestedC <= activeMaxC + 0.0005 &&
    isInUnitCube(targetGamut === "p3" ? rawRequestedP3 : rawRequestedSrgb);
  const fallbackApplied = fallbackMode === "auto" && !requestedInTarget;
  const mappedC = Math.min(requestedC, activeMaxC);
  let clampedC = mappedC;
  if (!fallbackApplied && pureOklch) {
    clampedC = requestedC;
  }

  const rawSrgb =
    clampedC === requestedC
      ? rawRequestedSrgb
      : oklchToRgb([numL, clampedC, numH]);
  const isSrgb = clampedC <= maxCSrgb + 0.0005 && isInUnitCube(rawSrgb);
  const rawP3 =
    clampedC === requestedC
      ? rawRequestedP3
      : oklchToDisplayP3([numL, clampedC, numH]);
  const isP3 = clampedC <= maxCP3 + 0.0005 && isInUnitCube(rawP3);

  const rgbClamped = [clamp(rawSrgb[0]), clamp(rawSrgb[1]), clamp(rawSrgb[2])];
  const p3Clamped = [clamp(rawP3[0]), clamp(rawP3[1]), clamp(rawP3[2])];

  rgbClamped._oklch = [numL, clampedC, numH];
  rgbClamped._p3 = p3Clamped;

  const { space, limited } = resolveGamutSpace(targetGamut, isSrgb, isP3);

  return {
    rgb: rgbClamped,
    p3: p3Clamped,
    requestedC,
    actualC: clampedC,
    maxC: activeMaxC,
    maxCSrgb,
    maxCP3,
    space,
    limited,
    fallbackApplied,
    fallbackMode,
    outOfTarget: requestedC > activeMaxC + 0.0005,
    css:
      targetGamut === "p3"
        ? `color(display-p3 ${p3Clamped[0].toFixed(4)} ${p3Clamped[1].toFixed(4)} ${p3Clamped[2].toFixed(4)})`
        : rgbToHex(rgbClamped),
    oklchCss: `oklch(${(numL * 100).toFixed(1)}% ${clampedC.toFixed(3)} ${Math.round(numH)}deg)`,
  };
}
