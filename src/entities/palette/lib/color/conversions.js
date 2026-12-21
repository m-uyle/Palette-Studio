import { rgbToOklab } from "../../../../shared/lib/index.js";

export { rgbToOklab, srgbToLinear } from "../../../../shared/lib/index.js";

const HEX_LEADING_HASH_REGEX = /^#+/u;
const HEX_4_REGEX = /^[0-9a-f]{4}$/iu;
const HEX_8_REGEX = /^[0-9a-f]{8}$/iu;
const HEX_3_REGEX = /^[0-9a-f]{3}$/iu;
const HEX_6_REGEX = /^[0-9a-f]{6}$/iu;

/**
 * Core Color Conversions
 * Mathematical functions for color space transformations (sRGB, Linear sRGB, HSV, OKLab, OKLCH, Display P3).
 * Standards: IEC 61966-2-1, Björn Ottosson (OKLab/OKLCH), W3C CSS Color Module Level 4.
 */

/**
 * Clamps numeric value to range [a, b]. Safe against inverted bounds and NaN.
 * @param {number} x
 * @param {number} [a=0]
 * @param {number} [b=1]
 * @returns {number}
 */
export const clamp = (x, a = 0, b = 1) => {
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  const val = Number(x);
  if (Number.isNaN(val)) {
    return min;
  }
  return Math.min(max, Math.max(min, val));
};

/**
 * Linear interpolation between a and b by factor t.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Modulo operation with positive remainder for cyclical angles [0, m).
 * @param {number} n
 * @param {number} m
 * @returns {number}
 */
export const mod = (n, m) => {
  if (!(Number.isFinite(n) && Number.isFinite(m) && m !== 0)) {
    return 0;
  }
  return ((n % m) + m) % m;
};

/**
 * Parses HEX color string (3, 4, 6, 8 hex digits) to normalized sRGB [0..1].
 * @param {string} hex
 * @returns {[number, number, number]|null}
 */
export function hexToRgb(hex) {
  if (typeof hex !== "string") {
    return null;
  }
  let v = hex.trim().replace(HEX_LEADING_HASH_REGEX, "").trim();
  if (HEX_4_REGEX.test(v)) {
    v = v.slice(0, 3);
  }
  if (HEX_8_REGEX.test(v)) {
    v = v.slice(0, 6);
  }
  if (HEX_3_REGEX.test(v)) {
    v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
  }
  if (!HEX_6_REGEX.test(v)) {
    return null;
  }
  return [
    Number.parseInt(v.slice(0, 2), 16) / 255,
    Number.parseInt(v.slice(2, 4), 16) / 255,
    Number.parseInt(v.slice(4, 6), 16) / 255,
  ];
}

const channelToHex = (c) =>
  Math.round(clamp(c) * 255)
    .toString(16)
    .padStart(2, "0");

/**
 * Converts sRGB [0..1] array to 6-digit uppercase HEX string.
 * @param {number[]} rgb
 * @returns {string}
 */
export function rgbToHex(rgb) {
  if (!(rgb && Array.isArray(rgb)) || rgb.length < 3) {
    return "#000000";
  }
  return `#${channelToHex(rgb[0])}${channelToHex(rgb[1])}${channelToHex(rgb[2])}`.toUpperCase();
}

/**
 * Linear to gamma transfer function (IEC 61966-2-1).
 * @param {number} x
 * @returns {number}
 */
export function linearToSrgb(x) {
  const num = Number(x);
  if (Number.isNaN(num)) {
    return 0;
  }
  const sign = num < 0 ? -1 : 1;
  const abs = Math.abs(num);
  return (
    sign * (abs <= 0.003_130_8 ? 12.92 * abs : 1.055 * abs ** (1 / 2.4) - 0.055)
  );
}

const copyColorMetadata = (source, target) => {
  if (Array.isArray(source?._oklch)) {
    target._oklch = [source._oklch[0], source._oklch[1], source._oklch[2]];
  }
  if (Array.isArray(source?._p3)) {
    target._p3 = [source._p3[0], source._p3[1], source._p3[2]];
  }
  if (Number.isFinite(source?._fallbackHue)) {
    target._fallbackHue = source._fallbackHue;
  }
  return target;
};

/**
 * Clones sRGB array and metadata (_oklch, _p3, _fallbackHue).
 * @param {number[]} rgb
 * @returns {number[]}
 */
export function cloneColor(rgb) {
  if (!(rgb && Array.isArray(rgb)) || rgb.length < 3) {
    return [0, 0, 0];
  }
  return copyColorMetadata(rgb, [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]);
}

/**
 * Normalizes [r, g, b] array or { r, g, b } object (0..1 or 0..255) into sRGB [0..1] with metadata.
 * @param {Array<number>|object} c
 * @returns {[number, number, number]}
 */
export const normalizeColor = (c) => {
  let r = 0.5;
  let g = 0.5;
  let b = 0.5;
  if (Array.isArray(c)) {
    r = Number(c[0]) || 0;
    g = Number(c[1]) || 0;
    b = Number(c[2]) || 0;
  } else if (c && typeof c === "object") {
    r = Number(c.r) || 0;
    g = Number(c.g) || 0;
    b = Number(c.b) || 0;
  }
  const is255 =
    Math.max(r, g, b) > 1.05 ||
    (Number.isInteger(r) &&
      Number.isInteger(g) &&
      Number.isInteger(b) &&
      (r > 1 || g > 1 || b > 1));
  const factor = is255 ? 255 : 1;
  return copyColorMetadata(c, [
    clamp(r / factor),
    clamp(g / factor),
    clamp(b / factor),
  ]);
};

const resolveCachedOklch = (rgb, fallbackHue) => {
  if (!(rgb?._oklch && Array.isArray(rgb._oklch)) || rgb._oklch.length < 3) {
    return null;
  }
  const checkRgb = oklchToRgb(rgb._oklch);
  const consistent =
    Array.isArray(rgb) &&
    rgb.length >= 3 &&
    Math.abs(clamp(checkRgb[0]) - clamp(rgb[0])) <= 0.01 &&
    Math.abs(clamp(checkRgb[1]) - clamp(rgb[1])) <= 0.01 &&
    Math.abs(clamp(checkRgb[2]) - clamp(rgb[2])) <= 0.01;
  if (!consistent) {
    return null;
  }
  const [oklchL, oklchC, oklchH] = rgb._oklch;
  let hue = oklchH;
  if (
    oklchC < 0.0001 &&
    fallbackHue !== null &&
    fallbackHue !== undefined &&
    Number.isFinite(Number(fallbackHue))
  ) {
    hue = mod(Number(fallbackHue), 360);
  }
  return [oklchL, oklchC, hue];
};

const resolveAchromaticHue = (fallbackHue, rgbFallbackHue) => {
  if (fallbackHue !== null && Number.isFinite(Number(fallbackHue))) {
    return mod(Number(fallbackHue), 360);
  }
  if (rgbFallbackHue !== null && Number.isFinite(Number(rgbFallbackHue))) {
    return mod(Number(rgbFallbackHue), 360);
  }
  return 0;
};

/**
 * Converts sRGB [0..1] to OKLCH [L 0..1, C 0..~0.4, H 0..360].
 * @param {number[]} rgb
 * @param {number|null} [fallbackHue=null]
 * @returns {[number, number, number]}
 */
export function rgbToOklch(rgb, fallbackHue = null) {
  const cached = resolveCachedOklch(rgb, fallbackHue);
  if (cached) {
    return cached;
  }
  if (!(rgb && Array.isArray(rgb)) || rgb.length < 3) {
    return [0, 0, 0];
  }
  const [ll, a, bb] = rgbToOklab(rgb);
  const chroma = Math.hypot(a, bb);
  const hue =
    chroma < 0.0001
      ? resolveAchromaticHue(fallbackHue, rgb._fallbackHue)
      : mod((Math.atan2(bb, a) * 180) / Math.PI, 360);
  return [ll, chroma, hue];
}

const oklabToLms = (l, a, b) => [
  (l + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3,
  (l - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3,
  (l - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3,
];

const oklchToLms = (oklch) => {
  const l = Number(oklch[0]) || 0;
  const c = Math.max(0, Number(oklch[1]) || 0);
  const h = Number(oklch[2]) || 0;
  const rad = (h * Math.PI) / 180;
  return oklabToLms(l, c * Math.cos(rad), c * Math.sin(rad));
};

const lmsToLinearSrgb = (L, M, S) => [
  4.076_741_662_1 * L - 3.307_711_591_3 * M + 0.230_969_929_2 * S,
  -1.268_438_004_6 * L + 2.609_757_401_1 * M - 0.341_319_396_5 * S,
  -0.004_196_086_3 * L - 0.703_418_614_7 * M + 1.707_614_701 * S,
];

/**
 * Converts OKLCH [L 0..1, C, H 0..360] to sRGB [0..1].
 * @param {[number, number, number]} oklch
 * @returns {[number, number, number]}
 */
export function oklchToRgb(oklch) {
  if (!(oklch && Array.isArray(oklch)) || oklch.length < 3) {
    return [0, 0, 0];
  }
  const [L, M, S] = oklchToLms(oklch);
  const [lr, lg, lb] = lmsToLinearSrgb(L, M, S);
  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

/**
 * Converts OKLCH to Display P3 [0..1] with sRGB transfer function.
 * Reference: W3C CSS Color Module Level 4.
 * @param {[number, number, number]} oklch
 * @returns {[number, number, number]}
 */
export function oklchToDisplayP3(oklch) {
  if (!(oklch && Array.isArray(oklch)) || oklch.length < 3) {
    return [0, 0, 0];
  }
  const [L, M, S] = oklchToLms(oklch);

  const X = 1.226_879_875_8 * L - 0.557_814_994_5 * M + 0.281_391_045_7 * S;
  const Y = -0.040_575_745_2 * L + 1.112_286_803_3 * M - 0.071_711_058_1 * S;
  const Z = -0.076_372_936_7 * L - 0.421_493_332_4 * M + 1.586_924_019_8 * S;

  const lr = 2.493_496_911_9 * X - 0.931_383_617_9 * Y - 0.402_710_784_5 * Z;
  const lg = -0.829_488_969_6 * X + 1.762_664_060_3 * Y + 0.023_624_685_8 * Z;
  const lb = 0.035_845_830_2 * X - 0.076_172_389_3 * Y + 0.956_884_524 * Z;

  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

/**
 * Formats sRGB color into OKLCH textual representation.
 * @param {number[]} rgb
 * @param {"text"|"css"} [format="text"]
 * @returns {string}
 */
export function formatOklch(rgb, format = "text") {
  if (!(rgb && Array.isArray(rgb)) || rgb.length < 3) {
    return format === "css" ? "oklch(0% 0 0deg)" : "0% 0.000 0°";
  }
  const [l, c, h] = rgbToOklch(rgb);
  if (format === "css") {
    return `oklch(${(clamp(l) * 100).toFixed(1)}% ${c.toFixed(3)} ${Math.round(mod(h, 360))}deg)`;
  }
  return `${Math.round(clamp(l) * 100)}% ${c.toFixed(3)} ${Math.round(mod(h, 360))}°`;
}

// ============================================================================
// OKLrCH (Ottosson Perceptual Lightness Toe) & Helmholtz–Kohlrausch L_vis
// ============================================================================

const OKLRCH_K1 = 0.206;
const OKLRCH_K2 = 0.03;
const OKLRCH_K3 = (1 + OKLRCH_K1) / (1 + OKLRCH_K2);

/**
 * Maps OKLab Lightness L ∈ [0..1] to perceptually uniform OKLrCH Lightness L_r ∈ [0..1]
 * using Björn Ottosson's invertible toe function.
 * @param {number} l - OKLab lightness [0..1]
 * @returns {number} OKLrCH lightness L_r [0..1]
 */
export function toe(l) {
  const x = clamp(Number(l) || 0, 0, 1);
  const t = OKLRCH_K3 * x - OKLRCH_K1;
  return clamp(
    0.5 * (t + Math.sqrt(Math.max(0, t * t + 4 * OKLRCH_K2 * OKLRCH_K3 * x))),
    0,
    1
  );
}

/**
 * Inverse Ottosson toe: converts OKLrCH Lightness L_r ∈ [0..1] back to OKLab Lightness L.
 * @param {number} lr - OKLrCH lightness [0..1]
 * @returns {number} OKLab lightness L [0..1]
 */
export function toeInv(lr) {
  const x = clamp(Number(lr) || 0, 0, 1);
  if (x <= 0) {
    return 0;
  }
  return clamp((x * x + OKLRCH_K1 * x) / (OKLRCH_K3 * (x + OKLRCH_K2)), 0, 1);
}

/**
 * Converts OKLab [L, a, b] directly to linear sRGB [r, g, b] without gamma clamping.
 * Used by gamut clipping and fast batch transforms.
 * @param {number} l
 * @param {number} a
 * @param {number} b
 * @returns {[number, number, number]}
 */
export function oklabToLinearSrgb(l, a, b) {
  const [L, M, S] = oklabToLms(l, a, b);
  return lmsToLinearSrgb(L, M, S);
}

/**
 * Estimates Helmholtz–Kohlrausch (HK) visual lightness L_vis from OKLCH.
 * Combines Fairchild & Pirrotta (1991) lightness attenuation (1 - L)
 * with Hellwig, Stolitzka & Fairchild (2022) non-linear chroma exponent (C^0.587)
 * and hue-dependent trigonometric sensitivity (yellow minimal, blue/violet/red highest).
 * Bounded shift ΔL <= 0.035 keeps perceptual equivalence without clipping.
 * @param {number} l - OKLab lightness [0..1]
 * @param {number} c - OKLCH chroma
 * @param {number} h - OKLCH hue in degrees [0..360)
 * @param {number} [kHk=0.055] - Engineering HK scale coefficient
 * @returns {number} Perceived visual lightness L_vis [0..1]
 */
export function hkLightness(l, c, h, kHk = 0.055) {
  const safeL = clamp(Number(l) || 0, 0, 1);
  const safeC = Math.max(0, Number(c) || 0);
  if (safeC < 0.002) {
    return safeL;
  }
  const rad = (mod(Number(h) || 0, 360) * Math.PI) / 180;
  // Hellwig, Stolitzka & Fairchild (2022) hue sensitivity polynomial f(h)
  const hueTrig = clamp(
    -0.16 * Math.cos(rad) +
      0.132 * Math.cos(2 * rad) -
      0.405 * Math.sin(rad) +
      0.08 * Math.sin(2 * rad) +
      0.792,
    0.15,
    1.35
  );
  const boost = Math.min(0.035, kHk * (1 - safeL) * safeC ** 0.587 * hueTrig);
  return clamp(safeL + boost, 0, 1);
}
