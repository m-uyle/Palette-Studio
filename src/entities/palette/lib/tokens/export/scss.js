/**
 * Palette Studio - SCSS Variables & Palette Map Generator
 */

import { rgbToHex } from "../../color/conversions.js";
import { normalizeExportInputs, resolveTokenBase } from "./shared.js";

/**
 * Generates SCSS variables, tonal scale variables, and a `$palette` map.
 * @param {Array<object>} [tokens=[]]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
const appendScssToken = (
  lines,
  mapEntries,
  item,
  i,
  targetGamut,
  includeLight,
  includeDark
) => {
  const { slug, hex, resolved } = resolveTokenBase(item, i, targetGamut);
  lines.push(`$color-${slug}: ${hex};`);

  const shadeLines = [];
  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      const sHex = rgbToHex(s.rgb);
      lines.push(`$color-${slug}-${s.step}: ${sHex};`);
      shadeLines.push(`    "${s.step}": ${sHex},`);
    }
  }
  if (includeLight && resolved?.light) {
    lines.push(`$surface-${slug}-light: ${resolved.light.surfaceBaseHex};`);
  }
  if (includeDark && resolved?.dark) {
    lines.push(`$surface-${slug}-dark: ${resolved.dark.surfaceBaseHex};`);
  }
  lines.push("");

  mapEntries.push(
    `  "${slug}": (\n    "base": ${hex},\n${shadeLines.join("\n")}\n  ),`
  );
};

export function generateScssVariables(
  tokens = [],
  targetGamut = "p3",
  options = {}
) {
  const { safeTokens, includeLight, includeDark } = normalizeExportInputs(
    tokens,
    options
  );

  const lines = ["// Palette Studio - SCSS Design Tokens", ""];
  const mapEntries = [];

  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendScssToken(
        lines,
        mapEntries,
        item,
        i,
        targetGamut,
        includeLight,
        includeDark
      );
    }
  }

  lines.push("$palette: (");
  lines.push(...mapEntries);
  lines.push(");");

  return `${lines.join("\n")}\n`;
}
