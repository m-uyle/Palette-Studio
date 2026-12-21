import { calculatePrintCMYK } from "../../cmyk/cmyk.js";
import { generateAlphaScale } from "../../color/alpha-scale.js";
import {
  formatOklch,
  oklchToDisplayP3,
  rgbToHex,
  rgbToOklch,
} from "../../color/conversions.js";
import { generateAccessibleTones } from "../../tonal/contrast-finder.js";
import { individualShades } from "../../tonal/tonal-scale.js";
import { generateBrandbookHtml } from "./brandbook.js";
import { generateCssVariables } from "./css.js";
import { generateDataVisExport } from "./datavis.js";
import { generateDtcgTokens } from "./dtcg.js";
import { generateFigmaVariablesJson } from "./figma.js";
import { generateGplPalette } from "./gpl.js";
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
  const includeLight = safeOpts.includeLight !== false;
  const includeDark = safeOpts.includeDark !== false;

  const includeAlpha =
    safeOpts.includeAlpha === undefined
      ? settings.alphaScaleEnabled !== false
      : Boolean(safeOpts.includeAlpha);

  const tokens = colors.map((rgb, i) => {
    const name = colorNames[i] || `Color ${i + 1}`;
    const oklch = rgbToOklch(rgb);
    const p3 =
      Array.isArray(rgb?._p3) && rgb._p3.length >= 3
        ? rgb._p3
        : oklchToDisplayP3(oklch);
    return {
      name,
      role: name,
      rgb,
      p3,
      hex: rgbToHex(rgb),
      oklchCss: formatOklch(rgb, "css"),
      shades: individualShades(rgb, targetGamut, {
        mode:
          settings.tonalCurveMode ||
          (settings.unifiedTonalCurve ? "unified" : "adaptive"),
        format: settings.tonalScaleFormat || "50-950",
        customCurve: settings.customTonalCurve,
      }),
      alphaShades: includeAlpha ? generateAlphaScale(rgb) : [],
      accessible: generateAccessibleTones(rgb, targetGamut),
      cmykData: calculatePrintCMYK(rgb, oklch),
    };
  });

  switch (tab) {
    case "tailwind":
    case "tw":
      return generateTailwindConfig(tokens, tailwindVersion, targetGamut, {
        includeLight,
        includeDark,
      });

    case "figma":
      return generateFigmaVariablesJson(tokens, targetGamut, {
        includeLight,
        includeDark,
      });

    case "dtcg":
    case "tokens":
      return generateDtcgTokens(tokens, [], targetGamut, {
        includeLight,
        includeDark,
      });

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
      return generateScssVariables(tokens, targetGamut, {
        includeLight,
        includeDark,
      });

    case "style-dictionary":
      return generateStyleDictionary(tokens, targetGamut, {
        includeLight,
        includeDark,
      });

    case "swiftui":
      return generateSwiftUI(tokens, targetGamut, {
        includeLight,
        includeDark,
      });

    case "compose":
      return generateCompose(tokens, targetGamut, {
        includeLight,
        includeDark,
      });

    case "flutter":
      return generateFlutter(tokens, targetGamut, {
        includeLight,
        includeDark,
      });

    case "gpl":
      return generateGplPalette(colors, colorNames, tokens);

    case "brandbook":
      return generateBrandbookHtml(tokens, settings);

    case "gradients": {
      return generatePairedGradientsCss(colors, colorNames, {
        includeHeader: true,
      });
    }
    default:
      return generateCssVariables(tokens, [], targetGamut, {
        includeLight,
        includeDark,
      });
  }
}
