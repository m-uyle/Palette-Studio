/**
 * Palette Studio - Style Dictionary JSON Generator (v3/v4 compatible)
 */

import { rgbToHex } from "../../color/conversions.js";
import { normalizeExportInputs, resolveTokenBase } from "./shared.js";

/**
 * Generates Style Dictionary JSON token structure.
 * @param {Array<object>} [tokens=[]]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
const buildSdColor = (val) => ({ value: val, $value: val, $type: "color" });

const appendStyleDictToken = (
  brand,
  theme,
  item,
  i,
  targetGamut,
  includeLight,
  includeDark
) => {
  const { slug, hex, resolved } = resolveTokenBase(item, i, targetGamut);
  const group = { base: buildSdColor(hex) };

  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      group[String(s.step)] = buildSdColor(rgbToHex(s.rgb));
    }
  }
  brand[slug] = group;
  if (includeLight && resolved?.light) {
    theme.light = theme.light || {};
    theme.light[slug] = {
      surface: buildSdColor(resolved.light.surfaceBaseHex),
      text: buildSdColor(resolved.light.textMainHex),
    };
  }
  if (includeDark && resolved?.dark) {
    theme.dark = theme.dark || {};
    theme.dark[slug] = {
      surface: buildSdColor(resolved.dark.surfaceBaseHex),
      text: buildSdColor(resolved.dark.textMainHex),
    };
  }
};

export function generateStyleDictionary(
  tokens = [],
  targetGamut = "p3",
  options = {}
) {
  const { safeTokens, includeLight, includeDark } = normalizeExportInputs(
    tokens,
    options
  );

  const brand = {};
  const theme = {};

  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendStyleDictToken(
        brand,
        theme,
        item,
        i,
        targetGamut,
        includeLight,
        includeDark
      );
    }
  }

  const output = {
    color: {
      brand,
      ...(Object.keys(theme).length > 0 ? { theme } : {}),
    },
  };

  return `${JSON.stringify(output, null, 2)}\n`;
}
