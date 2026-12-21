import { mapDarkTokens } from "./dark-mapping.js";
import { mapLightTokens } from "./light-mapping.js";
import { findShade, isValidRgb } from "./mapping-helpers.js";

const NEUTRAL_FALLBACK_RGB = [0.5, 0.5, 0.5];

/**
 * @param {{ shades?: Array<{step: string|number, rgb: [number, number, number]}>, rgb?: [number, number, number] }} token
 * @param {'light'|'dark'|'both'} [mode="both"]
 * @param {string} [targetGamut="p3"]
 * @returns {{ light?: object, dark?: object }|null}
 */
export const resolveThemeTokens = (
  token,
  mode = "both",
  targetGamut = "p3"
) => {
  if (!token || typeof token !== "object" || Array.isArray(token)) {
    return null;
  }

  const shades = Array.isArray(token.shades) ? token.shades : [];
  const shade500 = findShade(shades, "500");
  const midRgb = shades[Math.floor(shades.length / 2)]?.rgb;
  const fallbackRgb =
    shade500 || (isValidRgb(midRgb) ? midRgb : NEUTRAL_FALLBACK_RGB);

  const rgb = isValidRgb(token.rgb) ? token.rgb : fallbackRgb;

  if (mode === "light") {
    return { light: mapLightTokens(shades, rgb, targetGamut) };
  }
  if (mode === "dark") {
    return { dark: mapDarkTokens(shades, rgb, targetGamut) };
  }

  return {
    light: mapLightTokens(shades, rgb, targetGamut),
    dark: mapDarkTokens(shades, rgb, targetGamut),
  };
};
