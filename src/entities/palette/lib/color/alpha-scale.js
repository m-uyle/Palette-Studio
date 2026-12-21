/**
 * Palette Studio - Alpha / Opacity Scale Generator
 * Generates 11-step translucent oklch(L C H / alpha) equivalents with
 * linear sRGB compositing contrast verification against the provided background.
 */

import { calcAPCA } from "../contrast/apca.js";
import { ratio } from "../contrast/wcag.js";
import {
  clamp,
  linearToSrgb,
  rgbToHex,
  rgbToOklch,
  srgbToLinear,
} from "./conversions.js";

const ALPHA_STEPS = Object.freeze([
  { step: "50", alpha: 0.04 },
  { step: "100", alpha: 0.08 },
  { step: "200", alpha: 0.12 },
  { step: "300", alpha: 0.16 },
  { step: "400", alpha: 0.24 },
  { step: "500", alpha: 0.36 },
  { step: "600", alpha: 0.48 },
  { step: "700", alpha: 0.64 },
  { step: "800", alpha: 0.8 },
  { step: "900", alpha: 0.92 },
  { step: "950", alpha: 1.0 },
]);

const normalizeRgb = (rgb, fallback) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return fallback;
  }
  return [0, 1, 2].map((i) => {
    const channel = Number(rgb[i]);
    return Number.isFinite(channel) ? clamp(channel, 0, 1) : fallback[i];
  });
};

const compositeLinearOver = (fgLinear, bgLinear, alpha) => {
  const numAlpha = Number(alpha);
  const a = Number.isFinite(numAlpha) ? clamp(numAlpha, 0, 1) : 0;
  const out = [0, 1, 2].map((i) =>
    clamp(linearToSrgb(fgLinear[i] * a + bgLinear[i] * (1 - a)), 0, 1)
  );
  return /** @type {[number, number, number]} */ (out);
};

/**
 * Generates an 11-step alpha scale with composited contrast metrics against `bgRgb`.
 * @param {number[]} rgb - Source sRGB [0..1].
 * @param {number[]} [bgRgb=[1, 1, 1]] - Background sRGB [0..1].
 * @returns {Array<object>}
 */
export function generateAlphaScale(rgb, bgRgb = [1, 1, 1]) {
  const safeRgb = normalizeRgb(rgb, [0, 0, 0]);
  const safeBgRgb = normalizeRgb(bgRgb, [1, 1, 1]);
  const fgLinear = safeRgb.map(srgbToLinear);
  const bgLinear = safeBgRgb.map(srgbToLinear);

  const [l, c, h] = rgbToOklch(safeRgb);
  const lPct = (l * 100).toFixed(1);
  const cStr = c.toFixed(3);
  const hDeg = Math.round(h);

  return ALPHA_STEPS.map(({ step, alpha }) => {
    const composited = compositeLinearOver(fgLinear, bgLinear, alpha);
    const wcagRatio = ratio(composited, safeBgRgb);
    const apcaLc = Math.abs(Math.round(calcAPCA(composited, safeBgRgb)));
    const alphaStr = alpha === 1 ? "1" : String(alpha);
    return {
      step,
      alpha,
      oklchCss:
        alpha === 1
          ? `oklch(${lPct}% ${cStr} ${hDeg})`
          : `oklch(${lPct}% ${cStr} ${hDeg} / ${alphaStr})`,
      compositeRgb: composited,
      compositeHex: rgbToHex(composited),
      wcagRatio,
      apcaLc,
    };
  });
}
