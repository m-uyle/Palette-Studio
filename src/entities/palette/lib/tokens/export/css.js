import { formatOklch, rgbToHex } from "../../color/conversions.js";
import { resolveThemeTokens } from "../mapping/theme-mapping.js";
import { normalizeExportInputs } from "./shared.js";
import { toTokenSlug } from "./slug.js";

const formatCssP3 = (rgb, fallbackHex) => {
  const p3 = rgb?._p3;
  if (
    Array.isArray(p3) &&
    p3.length >= 3 &&
    Number.isFinite(p3[0]) &&
    Number.isFinite(p3[1]) &&
    Number.isFinite(p3[2])
  ) {
    return `color(display-p3 ${p3[0].toFixed(4)} ${p3[1].toFixed(4)} ${p3[2].toFixed(4)})`;
  }
  return fallbackHex;
};

const formatAccessibleVars = (prefix, accessible) => {
  if (!accessible) {
    return "";
  }
  const pairs = [
    ["on-light", accessible.onLight],
    ["on-base", accessible.textOnBase],
    ["on-dark", accessible.onDark],
  ];
  let out = "";
  for (const [suffix, rgb] of pairs) {
    if (rgb) {
      out += `  ${prefix}-${suffix}: ${rgbToHex(rgb)};\n`;
    }
  }
  return out;
};

const formatLightTokenCss = (item, i, targetGamut) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const hex = item.hex || (item.rgb ? rgbToHex(item.rgb) : "#000000");
  let out = `  --color-${slug}: ${hex};\n`;
  out += `  --color-${slug}-p3: ${formatCssP3(item.p3, hex)};\n`;
  if (item.oklchCss) {
    out += `  --color-${slug}-oklch: ${item.oklchCss};\n`;
  }
  if (item.cmykData?.css) {
    out += `  --color-${slug}-cmyk: ${item.cmykData.css};\n`;
  }
  out += formatAccessibleVars(`--color-${slug}`, item.accessible);
  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      out += `  --color-${slug}-${s.step}: ${rgbToHex(s.rgb)};\n`;
    }
  }
  for (const a of item.alphaShades || []) {
    out += `  --color-${slug}-alpha-${a.step}: ${a.oklchCss};\n`;
  }
  const resolved = resolveThemeTokens(item, "light", targetGamut);
  if (resolved?.light) {
    out += `  --surface-${slug}-base: ${resolved.light.surfaceBaseHex};\n`;
    out += `  --surface-${slug}-card: ${resolved.light.surfaceCardHex};\n`;
    out += `  --text-${slug}-primary: ${resolved.light.textPrimaryHex};\n`;
    out += `  --text-${slug}-muted: ${resolved.light.textMutedHex};\n`;
    out += `  --interactive-${slug}: ${resolved.light.interactiveHex};\n`;
  }
  return `${out}\n`;
};

const formatLightSemanticCss = (item, targetGamut) => {
  const name = toTokenSlug(item.key || "feedback");
  let out = `  --color-semantic-${name}: ${item.hex};\n`;
  out += `  --color-semantic-${name}-p3: ${formatCssP3(item.p3, item.hex)};\n`;
  if (item.oklchCss) {
    out += `  --color-semantic-${name}-oklch: ${item.oklchCss};\n`;
  }
  out += formatAccessibleVars(`--color-semantic-${name}`, item.accessible);
  for (const t of item.shades || []) {
    if (t?.step && t.rgb) {
      out += `  --color-semantic-${name}-${t.step}: ${rgbToHex(t.rgb)};\n`;
    }
  }
  const resolved = resolveThemeTokens(item, "light", targetGamut);
  if (resolved?.light) {
    out += `  --semantic-${name}-surface: ${resolved.light.surfaceBaseHex};\n`;
    out += `  --semantic-${name}-text: ${resolved.light.textPrimaryHex};\n`;
  }
  return `${out}\n`;
};

const formatLightBlock = (safeTokens, safeSemantics, targetGamut) => {
  let out = "/* Light Theme Tokens */\n:root {\n";
  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      out += formatLightTokenCss(item, i, targetGamut);
    }
  }
  if (safeSemantics.length) {
    out += "  /* Semantic Feedback Tokens (Light) */\n";
    for (const item of safeSemantics) {
      if (item) {
        out += formatLightSemanticCss(item, targetGamut);
      }
    }
  }
  return `${out}}\n`;
};

const formatDarkColorVars = (varPrefix, darkRgb, darkHex) =>
  `  ${varPrefix}: ${darkHex};\n` +
  `  ${varPrefix}-p3: ${formatCssP3(darkRgb, darkHex)};\n` +
  `  ${varPrefix}-oklch: ${formatOklch(darkRgb, "css")};\n`;

const formatDarkTokenCss = (item, i, targetGamut) => {
  const resolved = resolveThemeTokens(item, "dark", targetGamut);
  if (!resolved?.dark) {
    return "";
  }
  const slug = toTokenSlug(item.name || item.role, i);
  const darkRgb = resolved.dark.interactive;
  const darkHex = resolved.dark.interactiveHex;
  return (
    formatDarkColorVars(`--color-${slug}`, darkRgb, darkHex) +
    `  --surface-${slug}-base: ${resolved.dark.surfaceBaseHex};\n` +
    `  --surface-${slug}-card: ${resolved.dark.surfaceCardHex};\n` +
    `  --surface-${slug}-raised: ${resolved.dark.surfaceRaisedHex};\n` +
    `  --border-${slug}-subtle: ${resolved.dark.borderSubtleHex};\n` +
    `  --text-${slug}-primary: ${resolved.dark.textPrimaryHex};\n` +
    `  --text-${slug}-muted: ${resolved.dark.textMutedHex};\n` +
    `  --interactive-${slug}: ${darkHex};\n\n`
  );
};

const formatDarkSemanticCss = (item, targetGamut) => {
  const resolved = resolveThemeTokens(item, "dark", targetGamut);
  if (!resolved?.dark) {
    return "";
  }
  const name = toTokenSlug(item.key || "feedback");
  const darkRgb = resolved.dark.interactive;
  const darkHex = resolved.dark.interactiveHex;
  return (
    formatDarkColorVars(`--color-semantic-${name}`, darkRgb, darkHex) +
    `  --semantic-${name}-surface: ${resolved.dark.surfaceCardHex};\n` +
    `  --semantic-${name}-text: ${resolved.dark.textPrimaryHex};\n`
  );
};

const formatDarkBlock = (safeTokens, safeSemantics, targetGamut) => {
  let out = `/* Dark Theme Token Mapping (Inverted Elevations & Chroma Damped) */\n[data-theme="dark"] {\n`;
  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      out += formatDarkTokenCss(item, i, targetGamut);
    }
  }
  if (safeSemantics.length) {
    out += "  /* Semantic Feedback Tokens (Dark) */\n";
    for (const item of safeSemantics) {
      if (item) {
        out += formatDarkSemanticCss(item, targetGamut);
      }
    }
    out += "\n";
  }
  return `${out}}\n`;
};

/**
 * Generates CSS Custom Properties (:root and [data-theme="dark"]).
 * @param {Array<object>} [tokens=[]]
 * @param {Array<object>} [semanticItems=[]]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
export function generateCssVariables(
  tokens = [],
  semanticItems = [],
  targetGamut = "p3",
  options = {}
) {
  const { safeTokens, includeLight, includeDark } = normalizeExportInputs(
    tokens,
    options
  );
  const safeSemantics = Array.isArray(semanticItems) ? semanticItems : [];

  let out = "/* Palette Studio - Design System Tokens */\n\n";
  if (includeLight) {
    out += formatLightBlock(safeTokens, safeSemantics, targetGamut);
  }
  if (includeDark) {
    if (includeLight) {
      out += "\n";
    }
    out += formatDarkBlock(safeTokens, safeSemantics, targetGamut);
  }
  return out;
}
