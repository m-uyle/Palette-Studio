/**
 * Adaptive Swatch Edge Protection
 * Computes an OKLab perceptual lightness-based inner edge color when a swatch
 * is close in lightness to the surrounding surface, fading out smoothly when
 * the swatch already has sufficient contrast.
 */

import { rgbToOklab } from "../../lib/color/oklab.js";

/** Mirrors `--palette-neutral-0` and `--palette-neutral-900` in tokens.css. */
const LIGHT_SURFACE_LIGHTNESS = 0.996;
const DARK_SURFACE_LIGHTNESS = 0.195;

const FALLBACK_LIGHTNESS = 0.5;
const EDGE_DELTA_L_THRESHOLD = 0.18;
const LIGHT_SURFACE_THRESHOLD = 0.5;
const EDGE_MIN_ALPHA = 0.04;
const EDGE_LIGHT_SURFACE_MAX_ALPHA = 0.14;
const EDGE_DARK_SURFACE_MAX_ALPHA = 0.2;

/**
 * Validates an sRGB triplet in [0..1] and returns finite channels or null.
 * @param {number[]} rgb - sRGB triplet in [0..1].
 * @returns {[number, number, number]|null}
 */
const parseUnitRgb = (rgb) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return null;
  }
  const r = Number(rgb[0]);
  const g = Number(rgb[1]);
  const b = Number(rgb[2]);
  if (!(Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b))) {
    return null;
  }
  return [r, g, b];
};

/**
 * Computes exact OKLab perceptual lightness L in [0..1] from sRGB [r, g, b].
 * @param {number[]} rgb - sRGB triplet in [0..1].
 * @returns {number}
 */
const getPerceptualLightness = (rgb) => {
  const unitRgb = parseUnitRgb(rgb);
  if (!unitRgb) {
    return FALLBACK_LIGHTNESS;
  }
  return rgbToOklab(unitRgb)[0];
};

/**
 * Detects current theme surface lightness when explicit bgRgb is not provided.
 * Respects `data-theme` override and falls back to `prefers-color-scheme`.
 * @returns {number}
 */
const getThemeSurfaceLightness = () => {
  if (typeof document !== "undefined") {
    const theme = document.documentElement?.getAttribute("data-theme");
    if (theme === "dark") {
      return DARK_SURFACE_LIGHTNESS;
    }
    if (theme === "light") {
      return LIGHT_SURFACE_LIGHTNESS;
    }
  }
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
  ) {
    return DARK_SURFACE_LIGHTNESS;
  }
  return LIGHT_SURFACE_LIGHTNESS;
};

/**
 * Returns an adaptive CSS color string for the 1px inset swatch edge,
 * or "transparent" when the swatch already contrasts well with the background.
 * @param {number[]} rgb - Swatch sRGB triplet in [0..1].
 * @param {number[]|null} [bgRgb=null] - Optional background sRGB triplet in [0..1].
 * @returns {string}
 */
export const getSwatchEdgeColor = (rgb, bgRgb = null) => {
  const swatchL = getPerceptualLightness(rgb);
  const bgL = bgRgb
    ? getPerceptualLightness(bgRgb)
    : getThemeSurfaceLightness();
  const deltaL = Math.abs(swatchL - bgL);

  if (deltaL >= EDGE_DELTA_L_THRESHOLD) {
    return "transparent";
  }

  const t = 1 - deltaL / EDGE_DELTA_L_THRESHOLD;
  const isLightSurface = bgL >= LIGHT_SURFACE_THRESHOLD;
  const maxAlpha = isLightSurface
    ? EDGE_LIGHT_SURFACE_MAX_ALPHA
    : EDGE_DARK_SURFACE_MAX_ALPHA;
  const alpha = (EDGE_MIN_ALPHA + t * (maxAlpha - EDGE_MIN_ALPHA)).toFixed(3);
  const edgeL = isLightSurface ? "0%" : "100%";

  return `oklch(${edgeL} 0 0deg / ${alpha})`;
};

/**
 * Applies adaptive edge protection to a swatch element via `--swatch-edge-color`.
 * @param {HTMLElement|null} el
 * @param {number[]} rgb - Swatch sRGB triplet in [0..1].
 * @param {number[]|null} [bgRgb=null] - Optional background sRGB triplet in [0..1].
 */
export const applySwatchEdge = (el, rgb, bgRgb = null) => {
  if (!el) {
    return;
  }
  el.style.setProperty("--swatch-edge-color", getSwatchEdgeColor(rgb, bgRgb));
};
