import { clamp, rgbToHex, rgbToOklch } from "../../color/conversions.js";
import { calcAPCA } from "../../contrast/apca.js";
import { ratio } from "../../contrast/wcag.js";
import { gamutSafe } from "../../gamut/mapping.js";

const MAX_CONTRAST_STEPS = 5;

export const isValidRgb = (rgb) =>
  Array.isArray(rgb) &&
  rgb.length >= 3 &&
  Number.isFinite(rgb[0]) &&
  Number.isFinite(rgb[1]) &&
  Number.isFinite(rgb[2]);

export const findShade = (shades, step) => {
  if (!Array.isArray(shades)) {
    return null;
  }
  const match = shades.find(
    (item) => item && String(item.step) === String(step)
  );
  return match && isValidRgb(match.rgb) ? match.rgb : null;
};

const passesContrast = (fg, bg, minRatio, minLc) =>
  isValidRgb(fg) &&
  isValidRgb(bg) &&
  ratio(fg, bg) >= minRatio &&
  Math.abs(calcAPCA(fg, bg)) >= minLc;

export const ensureLightnessContrast = (
  color,
  bg,
  { minRatio, minLc, stepDelta, minL, maxL, targetGamut = "p3" }
) => {
  if (passesContrast(color, bg, minRatio, minLc)) {
    return color;
  }

  const [startL, startC, hue] = rgbToOklch(color);
  let candidate = color;

  for (let step = 1; step <= MAX_CONTRAST_STEPS; step += 1) {
    const nextL = clamp(startL + stepDelta * step, minL, maxL);
    candidate = gamutSafe(nextL, startC, hue, targetGamut);
    if (passesContrast(candidate, bg, minRatio, minLc)) {
      return candidate;
    }
    if ((stepDelta > 0 && nextL >= maxL) || (stepDelta < 0 && nextL <= minL)) {
      break;
    }
  }

  return candidate;
};

export const resolveContrastCandidate = (
  candidates,
  bg,
  contrastConfig,
  targetGamut
) => {
  const validCandidates = candidates.filter(Boolean);
  for (const candidate of validCandidates) {
    if (
      passesContrast(
        candidate,
        bg,
        contrastConfig.minRatio,
        contrastConfig.minLc
      )
    ) {
      return candidate;
    }
  }
  const initial = validCandidates[0] || bg;
  return ensureLightnessContrast(initial, bg, {
    ...contrastConfig,
    targetGamut,
  });
};

export const extractShadeMap = (shades, steps) => {
  const safeShades = Array.isArray(shades) ? shades : [];
  const map = {};
  for (const step of steps) {
    map[step] = findShade(safeShades, step);
  }
  return map;
};

export const buildThemeTokenSet = (mode, tokens) => {
  const result = { mode };
  for (const [key, rgb] of Object.entries(tokens)) {
    result[key] = rgb;
    result[`${key}Hex`] = rgbToHex(rgb);
  }
  return result;
};
