import { formatOklch, rgbToHex } from "../../color/conversions.js";
import { normalizeExportInputs, resolveTokenBase } from "./shared.js";

/**
 * Generates W3C Design Tokens Community Group (DTCG) JSON structure.
 * @param {Array<object>} [tokens=[]]
 * @param {Array<object>} [semanticItems=[]]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
const buildDtcgP3 = (p3Arr, fallbackHex) => {
  if (
    Array.isArray(p3Arr) &&
    p3Arr.length >= 3 &&
    Number.isFinite(p3Arr[0]) &&
    Number.isFinite(p3Arr[1]) &&
    Number.isFinite(p3Arr[2])
  ) {
    return `color(display-p3 ${p3Arr[0].toFixed(4)} ${p3Arr[1].toFixed(4)} ${p3Arr[2].toFixed(4)})`;
  }
  return fallbackHex;
};

const buildDtcgShadeScale = (shades) => {
  const scale = {};
  for (const s of shades || []) {
    if (s?.step && s.rgb) {
      scale[s.step] = { $value: rgbToHex(s.rgb), $type: "color" };
    }
  }
  return scale;
};

const buildDtcgThemeExt = (resolved, includeLight, includeDark) => {
  if (!resolved) {
    return null;
  }
  const themeExt = {};
  for (const [mode, enabled] of [
    ["light", includeLight],
    ["dark", includeDark],
  ]) {
    if (enabled && resolved[mode]) {
      themeExt[mode] = {
        surface: resolved[mode].surfaceCardHex,
        text: resolved[mode].textPrimaryHex,
        interactive: resolved[mode].interactiveHex,
      };
    }
  }
  return Object.keys(themeExt).length > 0 ? themeExt : null;
};

const appendDtcgToken = (
  root,
  item,
  i,
  targetGamut,
  includeLight,
  includeDark
) => {
  const { slug, hex, resolved } = resolveTokenBase(item, i, targetGamut);
  const p3 = buildDtcgP3(item.p3, hex);
  const oklch =
    item.oklchCss || (item.rgb ? formatOklch(item.rgb, "css") : hex);

  const extensions = { "com.palettestudio.meta": { p3, oklch } };
  const themeExt = buildDtcgThemeExt(resolved, includeLight, includeDark);
  if (themeExt) {
    extensions["com.palettestudio.theme"] = themeExt;
  }

  // W3C DTCG §6.1: token leaf contains only $-prefixed properties (no child objects)
  root.color[slug] = { $value: hex, $type: "color", $extensions: extensions };

  if (item.accessible) {
    const accGroup = {};
    for (const [k, rgb] of [
      ["on-light", item.accessible.onLight],
      ["on-base", item.accessible.textOnBase],
      ["on-dark", item.accessible.onDark],
    ]) {
      if (rgb) {
        accGroup[k] = { $value: rgbToHex(rgb), $type: "color" };
      }
    }
    if (Object.keys(accGroup).length > 0) {
      root.accessible[slug] = accGroup;
    }
  }

  const shades = buildDtcgShadeScale(item.shades);
  if (Object.keys(shades).length > 0) {
    root.scale[slug] = shades;
  }
  if (Array.isArray(item.alphaShades) && item.alphaShades.length > 0) {
    root.scale[`${slug}-alpha`] = {};
    for (const a of item.alphaShades) {
      root.scale[`${slug}-alpha`][a.step] = {
        $value: a.oklchCss,
        $type: "color",
      };
    }
  }
};

export function generateDtcgTokens(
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

  const root = { color: {}, accessible: {}, scale: {}, semantic: {} };

  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendDtcgToken(root, item, i, targetGamut, includeLight, includeDark);
    }
  }
  for (const item of safeSemantics) {
    if (!item) {
      continue;
    }
    const key = item.key || "feedback";
    root.semantic[key] = {
      $value: item.hex,
      $type: "color",
      $extensions: { "com.palettestudio.meta": { oklch: item.oklchCss } },
    };
    const shades = buildDtcgShadeScale(item.shades);
    if (Object.keys(shades).length > 0) {
      root.scale[`semantic-${key}`] = shades;
    }
  }
  for (const key of ["accessible", "scale", "semantic"]) {
    if (Object.keys(root[key]).length === 0) {
      root[key] = undefined;
    }
  }

  return JSON.stringify(root, null, 2);
}

const _generateDtcgJson = generateDtcgTokens;
