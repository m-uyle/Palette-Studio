import {
  formatOklch,
  oklchToDisplayP3,
  rgbToHex,
  rgbToOklch,
} from "../../color/conversions.js";
import { generateAccessibleTones } from "../../tonal/contrast-finder.js";
import { individualShades } from "../../tonal/tonal-scale.js";
import {
  buildSemanticColors,
  resolveSemanticModes,
} from "../semantic-generator.js";
import { generateCssVariables } from "./css.js";
import { generateDataVisExport } from "./datavis.js";
import { generateDtcgTokens } from "./dtcg.js";
import { generateFigmaVariablesJson } from "./figma.js";
import { generatePairedGradientsCss } from "./gradients.js";
import { generateCompose, generateFlutter, generateSwiftUI } from "./mobile.js";
import { generateScssVariables } from "./scss.js";
import { generateStyleDictionary } from "./style-dictionary.js";
import { generateTailwindConfig } from "./tailwind.js";

/**
 * Orchestrator generating export code string based on active tab and options.
 * @param {string} tab
 * @param {object} [options={}]
 * @returns {string}
 */
export function generateExportCode(tab, options = {}) {
  const safeOpts =
    typeof options === "object" && options !== null ? options : {};
  const colors = Array.isArray(safeOpts.colors) ? safeOpts.colors : [];
  const colorNames = Array.isArray(safeOpts.colorNames)
    ? safeOpts.colorNames
    : [];
  const settings = safeOpts.settings || {};
  const targetGamut = settings.gamutTarget || "p3";
  const tailwindVersion = safeOpts.tailwindVersion || "v4";
  const includeSemantic = safeOpts.includeSemantic !== false;
  const colorFormat = safeOpts.colorFormat || "oklch";
  const includeHex = colorFormat === "hex";
  const includeOklch = colorFormat === "oklch";
  const includeP3 = colorFormat === "p3";

  const colorOptions = Array.isArray(safeOpts.colorOptions)
    ? safeOpts.colorOptions
    : [];

  const tokens = colors.map((rgb, i) => {
    const name = colorNames[i] || `Color ${i + 1}`;
    const oklch = rgbToOklch(rgb);
    const p3 =
      Array.isArray(rgb?._p3) && rgb._p3.length >= 3
        ? rgb._p3
        : oklchToDisplayP3(oklch);
    const opts = colorOptions[i] || {};
    const includeScale = opts.includeScale !== false;
    const includeAccessible = opts.includeAccessible !== false;
    return {
      name,
      role: name,
      rgb,
      p3: includeP3 ? p3 : null,
      hex: rgbToHex(rgb),
      oklchCss: includeOklch ? formatOklch(rgb, "css") : "",
      shades: includeScale
        ? individualShades(rgb, targetGamut, {
            mode:
              settings.tonalCurveMode ||
              (settings.unifiedTonalCurve ? "unified" : "adaptive"),
            format: settings.tonalScaleFormat || "50-950",
            customCurve: settings.customTonalCurve,
          })
        : [],
      alphaShades: [],
      accessible: includeAccessible
        ? generateAccessibleTones(rgb, targetGamut)
        : null,
      cmykData: null,
    };
  });

  const isDigital = settings.contextOfUse === "digital" && includeSemantic;
  const semanticModes = isDigital ? resolveSemanticModes(settings) : null;
  const semanticItems =
    isDigital && colors.length > 0
      ? buildSemanticColors(colors[0], {
          targetGamut,
          chromaMode: semanticModes.chromaMode,
          lightnessMode: semanticModes.lightnessMode,
          isUnified:
            settings.tonalCurveMode === "unified" ||
            Boolean(settings.unifiedTonalCurve),
          overrides: safeOpts.semanticColors || {},
        }).map((item) => ({
          ...item,
          p3: includeP3 ? item.p3 : null,
          oklchCss: includeOklch ? formatOklch(item.rgb, "css") : "",
          alphaShades: [],
        }))
      : [];

  const semanticAsTokens = semanticItems.map((item) => ({
    name: `semantic-${item.key}`,
    role: `semantic-${item.key}`,
    rgb: item.rgb,
    p3: item.p3,
    hex: item.hex,
    oklchCss: item.oklchCss,
    shades: item.shades,
    alphaShades: [],
    accessible: item.accessible,
    cmykData: item.cmykData,
  }));
  const allTokens = [...tokens, ...semanticAsTokens];
  const noThemeOpts = { includeLight: false, includeDark: false };

  switch (tab) {
    case "tailwind":
    case "tw":
      return generateTailwindConfig(
        allTokens,
        tailwindVersion,
        targetGamut,
        noThemeOpts
      );

    case "figma":
      return generateFigmaVariablesJson(allTokens, targetGamut, noThemeOpts);

    case "dtcg":
    case "tokens":
      return generateDtcgTokens(
        tokens,
        semanticItems,
        targetGamut,
        noThemeOpts
      );

    case "svg": {
      if (colors.length === 0) {
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 200" width="100%" height="200">\n  <rect width="1000" height="200" rx="16" fill="#000000" />\n</svg>`;
      }
      const stops = colors
        .map(
          (c, i) =>
            `<stop offset="${((i / Math.max(1, colors.length - 1)) * 100).toFixed(1)}%" stop-color="${rgbToHex(c)}" />`
        )
        .join("\n    ");
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 200" width="100%" height="200">\n  <defs>\n    <linearGradient id="palette-gradient" x1="0%" y1="0%" x2="100%" y2="0%">\n    ${stops}\n    </linearGradient>\n  </defs>\n  <rect width="1000" height="200" rx="16" fill="url(#palette-gradient)" />\n</svg>`;
    }

    case "ase": {
      let out =
        "Adobe Swatch Exchange (ASE) Palette\n========================================\n\n";
      colors.forEach((c, i) => {
        out += `${i + 1}. ${colorNames[i] || `Color ${i + 1}`}: ${rgbToHex(c)}\n`;
      });
      return out;
    }

    case "datavis": {
      const format = safeOpts.datavisFormat || "d3";
      const steps = safeOpts.datavisSteps || 7;
      return generateDataVisExport(
        colors,
        colorNames,
        format,
        steps,
        targetGamut
      );
    }

    case "scss":
      return generateScssVariables(allTokens, targetGamut, noThemeOpts);

    case "style-dictionary":
      return generateStyleDictionary(allTokens, targetGamut, noThemeOpts);

    case "swiftui":
      return generateSwiftUI(allTokens, targetGamut, noThemeOpts);

    case "compose":
      return generateCompose(allTokens, targetGamut, noThemeOpts);

    case "flutter":
      return generateFlutter(allTokens, targetGamut, noThemeOpts);

    case "gradients": {
      return generatePairedGradientsCss(colors, colorNames, {
        includeHeader: true,
      });
    }
    default:
      return generateCssVariables(tokens, semanticItems, targetGamut, {
        includeLight: true,
        includeDark: false,
        includeHex,
        includeOklch,
        includeP3,
      });
  }
}
