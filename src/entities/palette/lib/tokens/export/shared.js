/**
 * Shared token export normalization and base-token resolution helpers.
 */

import { rgbToHex } from "../../color/conversions.js";
import { resolveThemeTokens } from "../mapping/theme-mapping.js";
import { toTokenSlug } from "./slug.js";

/**
 * Normalizes token array and theme inclusion flags for all exporters.
 * @param {Array<object>} tokens
 * @param {object} [options={}]
 * @returns {{ safeTokens: Array<object>, includeLight: boolean, includeDark: boolean }}
 */
export const normalizeExportInputs = (tokens, options = {}) => {
  const safeTokens = Array.isArray(tokens) ? tokens : [];
  const opts = typeof options === "object" && options !== null ? options : {};
  return {
    safeTokens,
    includeLight: opts.includeLight !== false,
    includeDark: opts.includeDark !== false,
  };
};

/**
 * Resolves slug, fallback HEX, and theme token sets for a single palette token.
 * @param {object} item
 * @param {number} index
 * @param {string} targetGamut
 * @returns {{ slug: string, hex: string, resolved: object }}
 */
export const resolveTokenBase = (item, index, targetGamut) => ({
  slug: toTokenSlug(item.name || item.role, index),
  hex: item.hex || (item.rgb ? rgbToHex(item.rgb) : "#000000"),
  resolved: resolveThemeTokens(item, "both", targetGamut),
});
