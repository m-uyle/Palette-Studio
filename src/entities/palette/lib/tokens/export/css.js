import {
  formatOklch,
  oklchToDisplayP3,
  rgbToHex,
  rgbToOklch,
} from "../../color/conversions.js";
import { resolveThemeTokens } from "../mapping/theme-mapping.js";
import { normalizeExportInputs } from "./shared.js";
import { toTokenSlug } from "./slug.js";

const formatCssP3 = (rgbOrP3, fallbackHex) => {
  let p3 = null;
  if (Array.isArray(rgbOrP3?._p3)) {
    p3 = rgbOrP3._p3;
  } else if (Array.isArray(rgbOrP3) && rgbOrP3.length >= 3) {
    p3 = rgbOrP3;
  } else if (rgbOrP3) {
    p3 = oklchToDisplayP3(rgbToOklch(rgbOrP3));
  }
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

const formatCssColorVars = (varName, rgb, p3Override, formatFlags = {}) => {
  const {
    includeHex = true,
    includeP3 = false,
    includeOklch = true,
  } = formatFlags;
  if (!rgb) {
    return "";
  }
  const hex = rgbToHex(rgb);
  const singleMode =
    Number(includeHex) + Number(includeP3) + Number(includeOklch) === 1;
  let out = "";
  if (includeHex) {
    out += `  ${varName}: ${hex};\n`;
  }
  if (includeP3) {
    const p3Name = singleMode ? varName : `${varName}-p3`;
    out += `  ${p3Name}: ${formatCssP3(p3Override || rgb, hex)};\n`;
  }
  if (includeOklch) {
    const oklchName = singleMode ? varName : `${varName}-oklch`;
    out += `  ${oklchName}: ${formatOklch(rgb, "css")};\n`;
  }
  return out;
};

const formatAccessibleVars = (prefix, accessible, formatFlags) => {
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
      out += formatCssColorVars(`${prefix}-${suffix}`, rgb, null, formatFlags);
    }
  }
  return out;
};

const resolveColorVarPrefix = (slug) =>
  slug.startsWith("color-") ? `--${slug}` : `--color-${slug}`;

const formatLightTokenCss = (item, i, formatFlags = {}) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const varPrefix = resolveColorVarPrefix(slug);
  let out = item.rgb
    ? formatCssColorVars(varPrefix, item.rgb, item.p3, formatFlags)
    : "";
  out += formatAccessibleVars(varPrefix, item.accessible, formatFlags);
  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      out += formatCssColorVars(
        `${varPrefix}-${s.step}`,
        s.rgb,
        null,
        formatFlags
      );
    }
  }
  return `${out}\n`;
};

const formatLightSemanticCss = (item, formatFlags = {}) => {
  const name = toTokenSlug(item.key || "feedback");
  let out = item.rgb
    ? formatCssColorVars(
        `--color-semantic-${name}`,
        item.rgb,
        item.p3,
        formatFlags
      )
    : "";
  out += formatAccessibleVars(
    `--color-semantic-${name}`,
    item.accessible,
    formatFlags
  );
  for (const t of item.shades || []) {
    if (t?.step && t.rgb) {
      out += formatCssColorVars(
        `--color-semantic-${name}-${t.step}`,
        t.rgb,
        null,
        formatFlags
      );
    }
  }
  return `${out}\n`;
};

const formatLightBlock = (safeTokens, safeSemantics, formatFlags) => {
  let out = ":root {\n";
  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      out += formatLightTokenCss(item, i, formatFlags);
    }
  }
  if (safeSemantics.length) {
    out += "  /* Semantic Colors */\n";
    for (const item of safeSemantics) {
      if (item) {
        out += formatLightSemanticCss(item, formatFlags);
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

  let out = "";
  if (includeLight) {
    out += formatLightBlock(safeTokens, safeSemantics, options);
  }
  if (includeDark) {
    if (includeLight) {
      out += "\n";
    }
    out += formatDarkBlock(safeTokens, safeSemantics, targetGamut);
  }
  return out;
}
