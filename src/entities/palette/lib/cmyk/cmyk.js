/**
 * CMYK & Print Proofing Engine
 * Offset printing simulation (ISO 12647-2 / FOGRA39L, 300% TAC),
 * pre-baked 3D LUT with 6-simplex tetrahedral interpolation,
 * calibrated OKLCH print gamut hull, and sRGB soft-proofing.
 *
 * Input scale convention:
 *   `rgb` triplets are strictly normalized sRGB [0..1] (finite numbers clamped to [0..1]).
 *   Non-finite or malformed inputs never throw and degrade safely to 0/0/0/0 (or [1, 1, 1] proof).
 */

import { clamp, mod, rgbToOklch } from "../color/conversions.js";
import { maxGamutChroma } from "../gamut/boundaries.js";
import {
  CMYK_LUT,
  HULL_H_STEPS,
  HULL_L_STEPS,
  HULL_MAX_CHROMA,
  LUT_SIZE,
  PRINT_HULL_CHROMA,
} from "./cmyk-lut-data.js";

const MAX_TAC = 300;
const LUT_MAX_IDX = LUT_SIZE - 1;
const LUT_STRIDE_B = 7;
const LUT_STRIDE_G = LUT_SIZE * LUT_STRIDE_B;
const LUT_STRIDE_R = LUT_SIZE * LUT_STRIDE_G;
const HULL_INV_SCALE = HULL_MAX_CHROMA / 65_535;
const GAMUT_CHROMA_TOLERANCE = 0.008;

const buildCmykResult = (c, m, y, k, inPrintGamut) => ({
  c,
  m,
  y,
  k,
  tac: c + m + y + k,
  inPrintGamut,
  maxTAC: MAX_TAC,
  text: `${c} / ${m} / ${y} / ${k}`,
  css: `device-cmyk(${c}% ${m}% ${y}% ${k}%)`,
});

const INVALID_CMYK_RESULT = Object.freeze(buildCmykResult(0, 0, 0, 0, true));

/**
 * Parses a finite number from a number or non-empty numeric string.
 * Rejects null, booleans, objects, empty strings, NaN, and +/-Infinity.
 * @param {unknown} value
 * @returns {number}
 */
const toFiniteNumber = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : Number.NaN;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return Number.NaN;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  return Number.NaN;
};

/**
 * Validates and clamps a finite sRGB [0..1] triplet.
 * Returns null if `rgb` is malformed or contains any non-finite/non-numeric channel.
 * @param {unknown} rgb
 * @returns {[number, number, number] | null}
 */
const parseFiniteRgb = (rgb) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return null;
  }
  const [r, g, b] = rgb;
  if (
    typeof r !== "number" ||
    typeof g !== "number" ||
    typeof b !== "number" ||
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b)
  ) {
    return null;
  }
  return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)];
};

/**
 * Validates an explicit [L, C, H] OKLCH triplet.
 * @param {unknown} oklch
 * @returns {[number, number, number] | null}
 */
const parseFiniteOklch = (oklch) => {
  if (!Array.isArray(oklch) || oklch.length < 3) {
    return null;
  }
  const [l, c, h] = oklch;
  if (
    typeof l !== "number" ||
    typeof c !== "number" ||
    typeof h !== "number" ||
    !Number.isFinite(l) ||
    !Number.isFinite(c) ||
    !Number.isFinite(h) ||
    l < 0 ||
    l > 1 ||
    c < 0
  ) {
    return null;
  }
  return [l, c, h];
};

/**
 * Performs 6-simplex (Kuhn) tetrahedral interpolation on the 25x25x25x7 LUT.
 * @param {number} r - Clamped [0..1]
 * @param {number} g - Clamped [0..1]
 * @param {number} b - Clamped [0..1]
 * @param {number} channelOffset - 0 for CMYK [0..3], 4 for ProofRGB [4..6]
 * @returns {[number, number, number, number]} Interpolated byte values (4th element unused when channelOffset === 4)
 */
const sampleLutTetrahedral = (r, g, b, channelOffset) => {
  const xr = r * LUT_MAX_IDX;
  const xg = g * LUT_MAX_IDX;
  const xb = b * LUT_MAX_IDX;

  const r0 = Math.min(LUT_MAX_IDX - 1, Math.floor(xr));
  const g0 = Math.min(LUT_MAX_IDX - 1, Math.floor(xg));
  const b0 = Math.min(LUT_MAX_IDX - 1, Math.floor(xb));

  const fr = xr - r0;
  const fg = xg - g0;
  const fb = xb - b0;

  const base =
    ((r0 * LUT_SIZE + g0) * LUT_SIZE + b0) * LUT_STRIDE_B + channelOffset;
  const idx000 = base;
  const idx111 = base + LUT_STRIDE_R + LUT_STRIDE_G + LUT_STRIDE_B;

  let w1 = 0;
  let w2 = 0;
  let w3 = 0;
  let idx1 = base;
  let idx2 = base;

  if (fr >= fg) {
    if (fg >= fb) {
      w1 = fr - fg;
      w2 = fg - fb;
      w3 = fb;
      idx1 = base + LUT_STRIDE_R;
      idx2 = base + LUT_STRIDE_R + LUT_STRIDE_G;
    } else if (fr >= fb) {
      w1 = fr - fb;
      w2 = fb - fg;
      w3 = fg;
      idx1 = base + LUT_STRIDE_R;
      idx2 = base + LUT_STRIDE_R + LUT_STRIDE_B;
    } else {
      w1 = fb - fr;
      w2 = fr - fg;
      w3 = fg;
      idx1 = base + LUT_STRIDE_B;
      idx2 = base + LUT_STRIDE_R + LUT_STRIDE_B;
    }
  } else if (fb > fg) {
    w1 = fb - fg;
    w2 = fg - fr;
    w3 = fr;
    idx1 = base + LUT_STRIDE_B;
    idx2 = base + LUT_STRIDE_G + LUT_STRIDE_B;
  } else if (fr >= fb) {
    w1 = fg - fr;
    w2 = fr - fb;
    w3 = fb;
    idx1 = base + LUT_STRIDE_G;
    idx2 = base + LUT_STRIDE_R + LUT_STRIDE_G;
  } else {
    w1 = fg - fb;
    w2 = fb - fr;
    w3 = fr;
    idx1 = base + LUT_STRIDE_G;
    idx2 = base + LUT_STRIDE_G + LUT_STRIDE_B;
  }

  // Express as c0 + sum(wi * (vi - c0)) so identical vertex values incur zero IEEE-754 drift
  const c00 = CMYK_LUT[idx000];
  const c01 = CMYK_LUT[idx000 + 1];
  const c02 = CMYK_LUT[idx000 + 2];
  const c03 = channelOffset === 0 ? CMYK_LUT[idx000 + 3] : 0;

  const v0 =
    c00 +
    w1 * (CMYK_LUT[idx1] - c00) +
    w2 * (CMYK_LUT[idx2] - c00) +
    w3 * (CMYK_LUT[idx111] - c00);
  const v1 =
    c01 +
    w1 * (CMYK_LUT[idx1 + 1] - c01) +
    w2 * (CMYK_LUT[idx2 + 1] - c01) +
    w3 * (CMYK_LUT[idx111 + 1] - c01);
  const v2 =
    c02 +
    w1 * (CMYK_LUT[idx1 + 2] - c02) +
    w2 * (CMYK_LUT[idx2 + 2] - c02) +
    w3 * (CMYK_LUT[idx111 + 2] - c02);
  const v3 =
    channelOffset === 0
      ? c03 +
        w1 * (CMYK_LUT[idx1 + 3] - c03) +
        w2 * (CMYK_LUT[idx2 + 3] - c03) +
        w3 * (CMYK_LUT[idx111 + 3] - c03)
      : 0;

  return [v0, v1, v2, v3];
};

/**
 * Calculates maximum reproducible chroma in FOGRA39L CMYK gamut for given lightness and hue.
 * Uses calibrated 41x72 (L, H) OKLCH hull with bilinear interpolation.
 * @param {number} l - OKLCH Lightness [0..1]
 * @param {number} h - OKLCH Hue [0..360]
 * @returns {number}
 */
export function maxPrintChroma(l, h) {
  const numL = toFiniteNumber(l);
  const numH = toFiniteNumber(h);
  if (!(Number.isFinite(numL) && Number.isFinite(numH))) {
    return 0;
  }
  if (numL <= 0.001 || numL >= 0.999) {
    return 0;
  }

  const lPos = numL * (HULL_L_STEPS - 1);
  const l0 = Math.min(HULL_L_STEPS - 2, Math.floor(lPos));
  const l1 = l0 + 1;
  const fl = lPos - l0;

  const wrappedH = mod(numH, 360);
  const hPos = (wrappedH / 360) * HULL_H_STEPS;
  const hBase = Math.floor(hPos);
  const h0 = hBase % HULL_H_STEPS;
  const h1 = (h0 + 1) % HULL_H_STEPS;
  const fh = hPos - hBase;

  const row0 = l0 * HULL_H_STEPS;
  const row1 = l1 * HULL_H_STEPS;
  const c00 = PRINT_HULL_CHROMA[row0 + h0];
  const c01 = PRINT_HULL_CHROMA[row0 + h1];
  const c10 = PRINT_HULL_CHROMA[row1 + h0];
  const c11 = PRINT_HULL_CHROMA[row1 + h1];

  const top = c00 + (c01 - c00) * fh;
  const bot = c10 + (c11 - c10) * fh;
  let chroma = (top + (bot - top) * fl) * HULL_INV_SCALE;
  if (wrappedH < 85 || wrappedH >= 246) {
    chroma = Math.min(chroma, maxGamutChroma(numL, wrappedH));
  } else if (wrappedH > 245) {
    const srgbCap = maxGamutChroma(numL, wrappedH);
    if (chroma > srgbCap) {
      chroma = srgbCap + (chroma - srgbCap) * (246 - wrappedH);
    }
  }
  return Number.isFinite(chroma) && chroma > 0 ? chroma : 0;
}

/**
 * Calculates CMYK percentages and Total Area Coverage (TAC) calibrated to FOGRA39L (300% max TAC).
 * @param {number[]} rgb - sRGB [0..1]
 * @param {number[]|null} [oklch=null] - Pre-computed [L, C, H]
 * @returns {{ c: number, m: number, y: number, k: number, tac: number, inPrintGamut: boolean, maxTAC: number, text: string, css: string }}
 */
export function calculatePrintCMYK(rgb, oklch = null) {
  const validRgb = parseFiniteRgb(rgb);
  if (!validRgb) {
    return { ...INVALID_CMYK_RESULT };
  }

  const [r, g, b] = validRgb;
  const validOklch = parseFiniteOklch(oklch);
  const [l, chroma, h] = validOklch ?? rgbToOklch(validRgb);
  const inPrintGamut =
    Number.isFinite(chroma) &&
    chroma <= maxPrintChroma(l, h) + GAMUT_CHROMA_TOLERANCE;

  if (r > 0.9999 && g > 0.9999 && b > 0.9999) {
    return buildCmykResult(0, 0, 0, 0, inPrintGamut);
  }

  const [rawC, rawM, rawY, rawK] = sampleLutTetrahedral(r, g, b, 0);
  let c = Math.round(clamp(rawC * 0.5, 0, 100));
  let m = Math.round(clamp(rawM * 0.5, 0, 100));
  let y = Math.round(clamp(rawY * 0.5, 0, 100));
  let k = Math.round(clamp(rawK * 0.5, 0, 100));

  let tac = c + m + y + k;
  while (tac > MAX_TAC) {
    if (y >= m && y >= c && y > 0) {
      y -= 1;
    } else if (m >= c && m > 0) {
      m -= 1;
    } else if (c > 0) {
      c -= 1;
    } else if (k > 0) {
      k -= 1;
    } else {
      break;
    }
    tac = c + m + y + k;
  }

  return buildCmykResult(c, m, y, k, inPrintGamut);
}

/**
 * Simulates offset print reproduction in sRGB for soft-proofing.
 * Uses pre-baked FOGRA39L CMYK round-trip + ISO 18619 BPC + paper white LUT.
 * @param {number[]} rgb - sRGB [0..1]
 * @returns {[number, number, number]} Soft-proofed sRGB [0..1]
 */
export function simulatePrintColor(rgb) {
  const validRgb = parseFiniteRgb(rgb);
  if (!validRgb) {
    return [1, 1, 1];
  }
  const [r, g, b] = validRgb;
  const [pr, pg, pb] = sampleLutTetrahedral(r, g, b, 4);
  return [clamp(pr / 255, 0, 1), clamp(pg / 255, 0, 1), clamp(pb / 255, 0, 1)];
}
