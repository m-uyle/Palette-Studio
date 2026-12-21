import { formatOklch, rgbToHex } from "../../color/conversions.js";
import { normalizeExportInputs } from "./shared.js";
import { toTokenSlug } from "./slug.js";

/**
 * Generates Tailwind CSS v3 or v4 configuration block.
 * @param {Array<object>} [tokens=[]]
 * @param {"v3"|"v4"} [version="v4"]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
const ACCESSIBLE_KEYS = [
  ["on-light", "onLight"],
  ["on-base", "textOnBase"],
  ["on-dark", "onDark"],
];

const formatTailwindV4Token = (item, i) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const hex = item.hex || (item.rgb ? rgbToHex(item.rgb) : "#000000");
  let out = `  /* ${item.name || item.role || `Color ${i + 1}`} */\n`;
  out += `  --color-${slug}: ${item.oklchCss || hex};\n`;
  if (item.accessible) {
    for (const [suffix, prop] of ACCESSIBLE_KEYS) {
      if (item.accessible[prop]) {
        out += `  --color-${slug}-${suffix}: ${rgbToHex(item.accessible[prop])};\n`;
      }
    }
  }
  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      out += `  --color-${slug}-${s.step}: ${formatOklch(s.rgb, "css")};\n`;
    }
  }
  for (const a of item.alphaShades || []) {
    out += `  --color-${slug}-alpha-${a.step}: ${a.oklchCss};\n`;
  }
  return `${out}\n`;
};

const generateTailwindV4 = (safeTokens, includeLight, includeDark) => {
  let out = "/* Tailwind CSS v4 Theme Configuration */\n";
  if (includeLight) {
    out += "@theme {\n";
    for (const [i, item] of safeTokens.entries()) {
      if (item) {
        out += formatTailwindV4Token(item, i);
      }
    }
    out += "}\n";
  }
  if (includeDark) {
    out += `\n/* Dark theme variant overrides */\n@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));\n`;
  }
  return out;
};

const formatTailwindV3Token = (item, i) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const hex = item.hex || (item.rgb ? rgbToHex(item.rgb) : "#000000");
  let out = `        '${slug}': {\n          DEFAULT: '${hex}',\n`;
  if (item.accessible) {
    for (const [key, prop] of ACCESSIBLE_KEYS) {
      if (item.accessible[prop]) {
        out += `          '${key}': '${rgbToHex(item.accessible[prop])}',\n`;
      }
    }
  }
  for (const t of item.shades || []) {
    if (t?.step && t.rgb) {
      out += `          '${t.step}': '${rgbToHex(t.rgb)}',\n`;
    }
  }
  return `${out}        },\n`;
};

export function generateTailwindConfig(
  tokens = [],
  version = "v4",
  _targetGamut = "p3",
  options = {}
) {
  const { safeTokens, includeLight, includeDark } = normalizeExportInputs(
    tokens,
    options
  );

  if (version === "v4") {
    return generateTailwindV4(safeTokens, includeLight, includeDark);
  }

  let out = "// tailwind.config.js (v3)\nmodule.exports = {\n";
  if (includeDark) {
    out += `  darkMode: ['class', '[data-theme="dark"]'],\n`;
  }
  out += "  theme: {\n    extend: {\n      colors: {\n";
  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      out += formatTailwindV3Token(item, i);
    }
  }
  out += "      }\n    }\n  }\n};\n";
  return out;
}
