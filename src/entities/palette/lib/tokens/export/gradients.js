/**
 * Palette Studio v2.0 - Core Tokens Export: Paired Gradients
 * Pure mathematical functions for multi-space CSS linear gradients,
 * color-mix() interpolation declarations, vector SVG generation,
 * and batch paired token exports.
 *
 * Tier 1: Core Domain (0 DOM, 0 Network/FS I/O, pure deterministic functions)
 */

import { rgbToHex, rgbToOklab, rgbToOklch } from "../../color/conversions.js";
import {
  clamp01,
  clampRgb,
  interpolateInSpace,
  normHue,
  rgbToHsl,
  rgbToLch,
} from "../../color/gradient-spaces.js";
import { toTokenSlug } from "./slug.js";

export { interpolateInSpace } from "../../color/gradient-spaces.js";

export const GRADIENT_SPACES = Object.freeze([
  "oklch",
  "oklab",
  "srgb",
  "lch",
  "hsl",
  "okhsv",
]);

export const SPACE_LABELS = Object.freeze({
  oklch: "OKLCH",
  oklab: "Oklab",
  srgb: "sRGB",
  lch: "LCH",
  hsl: "HSL",
  okhsv: "OKHSV",
});

const DEFAULT_SPACE = "oklch";
const DEFAULT_STOP_COUNT = 9;

/**
 * Normalizes a requested gradient interpolation space to one of GRADIENT_SPACES.
 *
 * @param {string} [space="oklch"] - Candidate space id.
 * @returns {string} Valid gradient space id.
 */
export function normalizeGradientSpace(space = DEFAULT_SPACE) {
  const key = String(space || DEFAULT_SPACE).toLowerCase();
  return GRADIENT_SPACES.includes(key) ? key : DEFAULT_SPACE;
}

/**
 * Samples evenly spaced sRGB stops between two colors in the chosen interpolation space.
 *
 * @param {number[]} rgbA - Source sRGB triplet in [0, 1].
 * @param {number[]} rgbB - Target sRGB triplet in [0, 1].
 * @param {string} [space="oklch"] - Interpolation space id.
 * @param {number} [steps=9] - Number of stops (minimum 2).
 * @returns {Array<[number, number, number]>} Array of sRGB triplets in [0, 1].
 */
function sampleGradientStops(
  rgbA,
  rgbB,
  space = DEFAULT_SPACE,
  steps = DEFAULT_STOP_COUNT
) {
  if (!(Array.isArray(rgbA) && Array.isArray(rgbB))) {
    return [
      [0, 0, 0],
      [0, 0, 0],
    ];
  }
  const normalized = normalizeGradientSpace(space);
  const count = Math.max(2, Math.round(Number(steps) || DEFAULT_STOP_COUNT));
  const safeA = clampRgb(rgbA);
  const safeB = clampRgb(rgbB);

  const stops = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    if (i === 0) {
      stops.push(safeA);
    } else if (i === count - 1) {
      stops.push(safeB);
    } else {
      stops.push(interpolateInSpace(safeA, safeB, normalized, t));
    }
  }
  return stops;
}

const formatOklchEndpoint = (rgb) => {
  const [l, c, h] = rgbToOklch(rgb);
  const hNorm = Number.isNaN(h) ? 0 : Math.round(normHue(h));
  const hStr = c < 0.005 || Number.isNaN(h) ? "none" : `${hNorm}deg`;
  const safeL = clamp01(l);
  const safeC = Math.max(0, Number.isFinite(c) ? c : 0);
  return `oklch(${(safeL * 100).toFixed(1)}% ${safeC.toFixed(3)} ${hStr})`;
};

const formatOklabEndpoint = (rgb) => {
  const [l, a, b] = rgbToOklab(rgb);
  return `oklab(${(clamp01(l) * 100).toFixed(1)}% ${a.toFixed(4)} ${b.toFixed(4)})`;
};

const formatLchEndpoint = (rgb) => {
  const [l, c, h] = rgbToLch(rgb);
  const hStr = c < 0.5 ? "none" : `${Math.round(h)}deg`;
  return `lch(${l.toFixed(1)}% ${c.toFixed(1)} ${hStr})`;
};

const formatHslEndpoint = (rgb) => {
  const [h, s, l] = rgbToHsl(rgb);
  const hStr = s < 0.005 ? "none" : `${Math.round(h)}deg`;
  return `hsl(${hStr} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`;
};

/**
 * Generates a CSS linear-gradient string for two colors in the selected space.
 *
 * @param {number[]} rgbA - Source sRGB triplet in [0, 1].
 * @param {number[]} rgbB - Target sRGB triplet in [0, 1].
 * @param {string} [space="oklch"] - Interpolation space id.
 * @returns {string} CSS linear-gradient rule.
 */
export function getGradientCss(rgbA, rgbB, space = DEFAULT_SPACE) {
  const normalized = normalizeGradientSpace(space);
  if (!(Array.isArray(rgbA) && Array.isArray(rgbB))) {
    return "linear-gradient(90deg in oklch, oklch(0% 0 none), oklch(0% 0 none))";
  }

  if (normalized === "srgb") {
    return `linear-gradient(90deg, ${rgbToHex(rgbA)}, ${rgbToHex(rgbB)})`;
  }
  if (normalized === "oklch") {
    return `linear-gradient(90deg in oklch, ${formatOklchEndpoint(rgbA)}, ${formatOklchEndpoint(rgbB)})`;
  }
  if (normalized === "oklab") {
    return `linear-gradient(90deg in oklab, ${formatOklabEndpoint(rgbA)}, ${formatOklabEndpoint(rgbB)})`;
  }
  if (normalized === "lch") {
    return `linear-gradient(90deg in lch, ${formatLchEndpoint(rgbA)}, ${formatLchEndpoint(rgbB)})`;
  }
  if (normalized === "hsl") {
    return `linear-gradient(90deg in hsl, ${formatHslEndpoint(rgbA)}, ${formatHslEndpoint(rgbB)})`;
  }

  // OKHSV is not a native CSS Color 4 gradient space: emit 9-stop sRGB fallback
  const stops = sampleGradientStops(rgbA, rgbB, "okhsv", DEFAULT_STOP_COUNT);
  const stopStrings = stops.map((c, idx) => {
    const pct = Number(((idx / (stops.length - 1)) * 100).toFixed(1));
    return `${rgbToHex(c)} ${pct}%`;
  });
  return `linear-gradient(90deg, ${stopStrings.join(", ")})`;
}

/**
 * Generates standalone SVG code for a paired linear gradient pill.
 * Uses 9 sampled stops for non-sRGB spaces so the vector export matches the live preview.
 *
 * @param {string} roleA - Source role name.
 * @param {string} roleB - Target role name.
 * @param {string} hexA - Source hex string.
 * @param {string} hexB - Target hex string.
 * @param {Object} [options={}]
 * @param {number[]|null} [options.rgbA=null] - Optional source sRGB triplet for multi-stop sampling.
 * @param {number[]|null} [options.rgbB=null] - Optional target sRGB triplet for multi-stop sampling.
 * @param {string} [options.space="oklch"] - Interpolation space id.
 * @returns {string} Standalone SVG markup.
 */
export function getGradientSvgCode(roleA, roleB, hexA, hexB, options = {}) {
  const { rgbA = null, rgbB = null, space = DEFAULT_SPACE } = options;
  const normalized = normalizeGradientSpace(space);
  const idA = toTokenSlug(roleA, 0);
  const idB = toTokenSlug(roleB, 1);
  const gradId = `gradient-${idA}-${idB}`;
  const cleanHexA = String(hexA || "#000000");
  const cleanHexB = String(hexB || "#000000");

  let stopMarkup = `      <stop offset="0%" stop-color="${cleanHexA}"/>\n      <stop offset="100%" stop-color="${cleanHexB}"/>`;
  if (normalized !== "srgb" && Array.isArray(rgbA) && Array.isArray(rgbB)) {
    const stops = sampleGradientStops(
      rgbA,
      rgbB,
      normalized,
      DEFAULT_STOP_COUNT
    );
    stopMarkup = stops
      .map((c, idx) => {
        const pct = Number(((idx / (stops.length - 1)) * 100).toFixed(1));
        return `      <stop offset="${pct}%" stop-color="${rgbToHex(c)}"/>`;
      })
      .join("\n");
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" width="100%" height="100%">
  <defs>
    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%">
${stopMarkup}
    </linearGradient>
  </defs>
  <rect width="400" height="100" rx="50" fill="url(#${gradId})"/>
</svg>`;
}

/**
 * Generates an array of all paired gradient token objects for a palette.
 *
 * @param {Array<number[]>} colors - Array of sRGB triplets.
 * @param {string[]} [colorNames=[]] - Array of color role names.
 * @param {Object} [options={}]
 * @param {string} [options.space="oklch"] - Interpolation space id.
 * @returns {Array<{ nameA: string, nameB: string, tokenName: string, css: string }>}
 */
function generatePairedGradientsTokens(
  colors = [],
  colorNames = [],
  options = {}
) {
  const safeColors = Array.isArray(colors) ? colors : [];
  const safeNames = Array.isArray(colorNames) ? colorNames : [];
  const space = normalizeGradientSpace(options.space);
  const n = safeColors.length;
  if (n < 2) {
    return [];
  }

  const tokens = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i === j) {
        continue;
      }
      const nameA = toTokenSlug(safeNames[i] || `color-${i + 1}`, i);
      const nameB = toTokenSlug(safeNames[j] || `color-${j + 1}`, j);
      const tokenName = `--gradient-${nameA}-${nameB}`;
      const css = getGradientCss(safeColors[i], safeColors[j], space);
      tokens.push({
        nameA,
        nameB,
        tokenName,
        css,
      });
    }
  }
  return tokens;
}

/**
 * Generates a full CSS bundle string containing all paired gradient custom properties.
 *
 * @param {Array<number[]>} colors - Array of sRGB triplets.
 * @param {string[]} [colorNames=[]] - Array of color role names.
 * @param {Object} [options={}]
 * @param {boolean} [options.includeHeader=false] - Whether to prepend comment header.
 * @param {string} [options.space="oklch"] - Interpolation space id.
 * @returns {string} CSS root bundle.
 */
export function generatePairedGradientsCss(
  colors = [],
  colorNames = [],
  options = {}
) {
  const space = normalizeGradientSpace(options.space);
  const tokens = generatePairedGradientsTokens(colors, colorNames, { space });
  if (tokens.length === 0) {
    return options.includeHeader
      ? "/* At least 2 colors required for paired gradients */"
      : ":root {\n}";
  }
  const lines = tokens.map((t) => `  ${t.tokenName}: ${t.css};`);
  const body = `:root {\n${lines.join("\n")}\n}`;
  if (options.includeHeader) {
    const label = SPACE_LABELS[space] || "OKLCH";
    return `/* Palette Studio - Paired ${label} Gradients */\n${body}`;
  }
  return body;
}
