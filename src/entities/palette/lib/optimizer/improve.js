/**
 * Local harmony refinement for an existing palette.
 */

import { maxPrintChroma } from "../cmyk/cmyk.js";
import { cloneColor, rgbToOklch } from "../color/conversions.js";
import { gamutSafe } from "../gamut/mapping.js";
import { score } from "./scorer.js";
import { optimizePalette } from "./search.js";

const normalizeImproveSettings = (count, settings, options) => ({
  count,
  harmony: settings?.harmony || "auto",
  resolvedHarmony: settings?.resolvedHarmony || settings?.harmony || "auto",
  chroma: settings?.chroma || "balanced",
  chromaTune: Number(settings?.chromaTune) || 0,
  lightness: settings?.lightness || "balanced",
  lightnessTune: Number(settings?.lightnessTune) || 0,
  temperature: settings?.temperature || "balanced",
  temperatureTune: Number(settings?.temperatureTune) || 0,
  accentStrength: settings?.accentStrength ?? 1,
  roleSystem: settings?.roleSystem || "brand",
  contextOfUse: settings?.contextOfUse || "brand",
  gamutTarget: settings?.gamutTarget || "p3",
  activeTheme: options.activeTheme ?? settings?.activeTheme ?? "light",
  contrastMode: options.contrastMode ?? settings?.contrastMode ?? "apca",
  parameterLocks: options.parameterLocks ?? settings?.parameterLocks ?? {},
  anchorIndex: options.anchorIndex ?? settings?.anchorIndex,
  seed: settings?.seed || "improve",
});

const clampPrintBaseColors = (colors, s, locked) =>
  colors.map((rgb, i) => {
    const pLock = s.parameterLocks?.[i] || {};
    if (locked[i] || pLock.c) {
      return cloneColor(rgb);
    }
    const [l, c, h] = rgbToOklch(rgb);
    const pMax = maxPrintChroma(l, h);
    if (c <= pMax) {
      return cloneColor(rgb);
    }
    const clamped = gamutSafe(l, pMax, h, s.gamutTarget);
    if (rgb?._fallbackHue !== undefined && clamped._fallbackHue === undefined) {
      clamped._fallbackHue = rgb._fallbackHue;
    }
    return clamped;
  });

const alignMonoSeedColors = (baseColors, anchorH, s, locked) =>
  baseColors.map((rgb, i) => {
    const pLock = s.parameterLocks?.[i] || {};
    if (locked[i] || pLock.h) {
      return cloneColor(rgb);
    }
    const [l, c] = rgbToOklch(rgb);
    return gamutSafe(l, c, anchorH, s.gamutTarget);
  });

const buildAnchorParamLocks = (paramLocks, count, anchorIdx, hasUserLocks) => {
  const nextLocks = Array.from({ length: count }, (_, i) => ({
    ...paramLocks?.[i],
  }));
  if (!hasUserLocks && nextLocks[anchorIdx]) {
    // Keep Primary hue anchored during gentle harmony refinement
    nextLocks[anchorIdx].h = true;
  }
  return nextLocks;
};

const evaluateHarmonyFamily = (
  baseColors,
  family,
  anchorH,
  s,
  effectiveParamLocks,
  safeLocked,
  rng,
  options
) => {
  const famSettings = {
    ...s,
    resolvedHarmony: family,
    parameterLocks: effectiveParamLocks,
  };
  const seedColors =
    family === "mono"
      ? alignMonoSeedColors(baseColors, anchorH, famSettings, safeLocked)
      : baseColors;
  const baseFamScore = score(seedColors, famSettings);
  const optimized = optimizePalette(seedColors, famSettings, safeLocked, rng, {
    iterations: options.iterations ?? 16,
    useAnnealing: false,
    deltaL: options.deltaL ?? 0.025,
    deltaCRel: options.deltaCRel ?? 0.05,
    deltaH: options.deltaH ?? 8,
  });
  const optScore = score(optimized, famSettings);
  if (optScore >= baseFamScore) {
    return { colors: optimized, scoreVal: optScore, family };
  }
  return {
    colors: seedColors.map(cloneColor),
    scoreVal: baseFamScore,
    family,
  };
};

const PALETTE_DIFF_EPSILON = 1e-4;

/**
 * Checks whether two RGB palettes differ meaningfully.
 * @param {Array<[number, number, number]>} a
 * @param {Array<[number, number, number]>} b
 * @returns {boolean}
 */
function hasPaletteChanged(a, b) {
  if (!(Array.isArray(a) && Array.isArray(b)) || a.length !== b.length) {
    return true;
  }
  return a.some((ca, i) => {
    const cb = b[i];
    if (!(ca && cb)) {
      return true;
    }
    return (
      Math.abs(ca[0] - cb[0]) > PALETTE_DIFF_EPSILON ||
      Math.abs(ca[1] - cb[1]) > PALETTE_DIFF_EPSILON ||
      Math.abs(ca[2] - cb[2]) > PALETTE_DIFF_EPSILON
    );
  });
}

/**
 * Improves harmony & perceptual balance of an existing palette locally via Coordinate Descent,
 * anchoring to the first locked swatch (or Primary hue if none are locked),
 * and returns both the refined colors and the winning harmony family.
 *
 * @param {Array<[number, number, number]>} colors
 * @param {object} [settings={}]
 * @param {boolean[]} [locked=[]]
 * @param {(() => number)|null} [rng=null]
 * @param {object} [options={}]
 * @returns {{ colors: Array<[number, number, number]>, resolvedHarmony: string, changed: boolean }}
 */
export function improvePaletteWithMeta(
  colors,
  settings = {},
  locked = [],
  rng = null,
  options = {}
) {
  if (!(colors && Array.isArray(colors) && colors.length)) {
    return {
      colors: colors || [],
      resolvedHarmony: "analogous",
      changed: false,
    };
  }
  const safeLocked = Array.isArray(locked) ? locked : [];
  const firstLocked = safeLocked.findIndex(Boolean);
  const anchorIdx = Math.max(firstLocked, 0);

  const s = normalizeImproveSettings(colors.length, settings, {
    ...options,
    anchorIndex: options.anchorIndex ?? anchorIdx,
  });
  const effectiveParamLocks = buildAnchorParamLocks(
    s.parameterLocks,
    colors.length,
    anchorIdx,
    firstLocked >= 0
  );
  const baseColors =
    s.contextOfUse === "print"
      ? clampPrintBaseColors(colors, s, safeLocked)
      : colors;

  const families =
    s.harmony === "auto"
      ? ["analogous", "complementary", "split", "triadic", "tetradic"]
      : [s.harmony];

  const [, , anchorH] = rgbToOklch(baseColors[anchorIdx] || baseColors[0]);

  let bestColors = baseColors.map(cloneColor);
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestFamily = families[0] || "analogous";

  for (const family of families) {
    const candidate = evaluateHarmonyFamily(
      baseColors,
      family,
      anchorH,
      s,
      effectiveParamLocks,
      safeLocked,
      rng,
      options
    );
    if (candidate.scoreVal > bestScore) {
      bestScore = candidate.scoreVal;
      bestColors = candidate.colors;
      bestFamily = candidate.family;
    }
  }

  return {
    colors: bestColors,
    resolvedHarmony: bestFamily,
    changed: hasPaletteChanged(colors, bestColors),
  };
}
