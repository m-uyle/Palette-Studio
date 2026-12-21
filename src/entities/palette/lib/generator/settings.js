/**
 * Generator settings normalization, v2 seed hydration, and unlocked colorimetry randomization.
 */

import { clamp, cloneColor, rgbToOklch } from "../color/conversions.js";
import { resolveHarmony } from "./harmonies.js";
import {
  createDualPrng,
  encodeSeedV2,
  makeRandomSeed,
  normalizeSeedToken,
  parseSeedV2,
  rand,
} from "./rng.js";

const RANDOM_HARMONY_CHOICES = [
  "analogous",
  "complementary",
  "split",
  "triadic",
  "tetradic",
  "mono",
];

const DATAVIS_HARMONY_CHOICES = [
  "triadic",
  "tetradic",
  "split",
  "complementary",
  "analogous",
];

export const AUTO_FAMILIES = [
  "analogous",
  "complementary",
  "split",
  "triadic",
  "tetradic",
];

const tuneToPreset = (tune, negKey, posKey) => {
  if (tune <= -20) {
    return negKey;
  }
  if (tune >= 20) {
    return posKey;
  }
  return "balanced";
};

const resolveMacroSetting = (tune, explicit, negKey, posKey) => {
  if (typeof tune === "number" && Number.isFinite(tune)) {
    return tuneToPreset(tune, negKey, posKey);
  }
  if (explicit && explicit !== "balanced") {
    return explicit;
  }
  return explicit || "balanced";
};

const expandParamsToPatch = (params) => {
  const cTune = Number(params.chromaTune) || 0;
  const lTune = Number(params.lightnessTune) || 0;
  const tTune = Number(params.temperatureTune) || 0;
  const harmony = params.harmony || "auto";
  const chroma = tuneToPreset(cTune, "muted", "vivid");
  const lightness = tuneToPreset(lTune, "dark", "light");
  const temperature = tuneToPreset(tTune, "cool", "warm");
  const count = clamp(Number(params.colorCount) || 3, 1, 12);

  return {
    harmony,
    harmonyMode: harmony,
    chromaTune: cTune,
    chroma,
    lightnessTune: lTune,
    lightness,
    temperatureTune: tTune,
    temperature,
    temperatureMode: temperature,
    accentStrength: clamp(Number(params.accentStrength ?? 1), 0, 2),
    colorCount: count,
  };
};

const randomizeColorimetry = (settings = {}, rngParams = null) => {
  const locks = settings.generationLocks || {};
  const patch = {};
  const isDatavis = settings.contextOfUse === "datavis";

  if (!locks.harmony && settings.harmony !== "auto") {
    const pool = isDatavis ? DATAVIS_HARMONY_CHOICES : RANDOM_HARMONY_CHOICES;
    const idx = Math.floor(rand(0, pool.length, rngParams)) % pool.length;
    const h = pool[idx];
    patch.harmony = h;
    patch.harmonyMode = h;
    patch.resolvedHarmony = h;
  }

  if (!locks.chroma) {
    const cTune = Math.round(rand(-60, 75, rngParams));
    patch.chromaTune = cTune;
    patch.chroma = tuneToPreset(cTune, "muted", "vivid");
  }

  if (!locks.lightness) {
    const activeCTune = patch.chromaTune ?? settings.chromaTune ?? 0;
    const minL = activeCTune < -30 ? -24 : -62;
    const lTune = Math.round(rand(minL, 62, rngParams));
    patch.lightnessTune = lTune;
    patch.lightness = tuneToPreset(lTune, "dark", "light");
  }

  if (!locks.temperature) {
    const tTune = Math.round(rand(-38, 38, rngParams));
    patch.temperatureTune = tTune;
    const temp = tuneToPreset(tTune, "cool", "warm");
    patch.temperature = temp;
    patch.temperatureMode = temp;
  }

  if (!locks.accent) {
    patch.accentStrength = Math.floor(rand(0, 3, rngParams)) % 3;
  }

  if (locks.count === false) {
    const nextCount = 2 + (Math.floor(rand(0, 11, rngParams)) % 11);
    patch.colorCount = nextCount;
    patch.count = nextCount;
  }

  return {
    nextSettings: { ...settings, ...patch },
    patch,
  };
};

const hydrateOrRandomizeSettings = (opts, rawSettings, baseToken, parsedV2) => {
  const rerollIndex = opts.rerollIndex ?? null;
  const useBaseColor = opts.useBaseColor ?? false;
  const shouldHydrateV2 = Boolean(
    parsedV2 &&
      !opts.randomizeParams &&
      !opts.ignoreSeedParams &&
      !useBaseColor &&
      rerollIndex === null
  );
  const { rngParams, rngPalette } = createDualPrng(baseToken);
  if (shouldHydrateV2) {
    const paramPatch = expandParamsToPatch(parsedV2.params);
    return {
      settings: { ...rawSettings, ...paramPatch },
      paramPatch,
      rngPalette,
      rerollIndex,
      useBaseColor,
    };
  }
  if (opts.randomizeParams) {
    const randResult = randomizeColorimetry(rawSettings, rngParams);
    return {
      settings: randResult.nextSettings,
      paramPatch: randResult.patch,
      rngPalette,
      rerollIndex,
      useBaseColor,
    };
  }
  return {
    settings: rawSettings,
    paramPatch: {},
    rngPalette,
    rerollIndex,
    useBaseColor,
  };
};

const resolvePresetTune = (tune, preset, negVal, posVal) => {
  if (typeof tune === "number" && Number.isFinite(tune)) {
    return clamp(tune, -100, 100);
  }
  if (preset === "muted" || preset === "dark" || preset === "cool") {
    return negVal;
  }
  if (preset === "vivid" || preset === "light" || preset === "warm") {
    return posVal;
  }
  return 0;
};

export const resolveSeedContext = (opts, rawSettings) => {
  const rawSeed = opts.explicitSeed ?? opts.seed ?? rawSettings?.seed ?? null;
  const trimmedRawSeed =
    rawSeed !== null && String(rawSeed).trim() !== ""
      ? String(rawSeed).trim()
      : null;
  const parsedV2 = trimmedRawSeed ? parseSeedV2(trimmedRawSeed) : null;
  const seedRawBase = parsedV2
    ? parsedV2.baseSeed
    : (trimmedRawSeed ?? makeRandomSeed());
  return {
    baseToken: normalizeSeedToken(seedRawBase),
    parsedV2,
  };
};

export const resolveFixedAndAnchor = (
  count,
  colors,
  locked,
  rerollIndex,
  useBaseColor
) => {
  const fixed = Array.from({ length: count }, (_, i) => {
    if (
      (locked[i] || (rerollIndex !== null && i !== rerollIndex)) &&
      colors[i]
    ) {
      return cloneColor(colors[i]);
    }
    return null;
  });
  const fixedFlags = fixed.map(Boolean);
  const prev0 = colors[0] ? rgbToOklch(colors[0]) : null;
  const anchorToBase = Boolean(
    (useBaseColor || locked[0]) && rerollIndex !== 0 && prev0
  );
  return { fixed, fixedFlags, prev0, anchorToBase };
};

export const buildNormalizedGenSettings = (
  opts,
  colors,
  locked,
  rawSettings,
  baseToken,
  parsedV2 = null
) => {
  const { settings, paramPatch, rngPalette, rerollIndex, useBaseColor } =
    hydrateOrRandomizeSettings(opts, rawSettings, baseToken, parsedV2);

  const count = clamp(
    Number(settings.colorCount || settings.count) || colors.length || 3,
    1,
    12
  );
  const cTune = resolvePresetTune(
    settings.chromaTune,
    settings.chroma,
    -50,
    50
  );
  const lTune = resolvePresetTune(
    settings.lightnessTune,
    settings.lightness,
    -50,
    50
  );
  const tTune = resolvePresetTune(
    settings.temperatureTune,
    settings.temperature || settings.temperatureMode,
    -55,
    55
  );

  const harmonyInput = settings.harmony || settings.harmonyMode || "auto";
  const s = {
    count,
    colorCount: count,
    harmony: harmonyInput,
    resolvedHarmony: resolveHarmony(harmonyInput) || "auto",
    chroma: resolveMacroSetting(cTune, settings.chroma, "muted", "vivid"),
    chromaTune: cTune,
    lightness: resolveMacroSetting(lTune, settings.lightness, "dark", "light"),
    lightnessTune: lTune,
    temperature: resolveMacroSetting(
      tTune,
      settings.temperature || settings.temperatureMode,
      "cool",
      "warm"
    ),
    temperatureTune: tTune,
    accentStrength: clamp(Number(settings.accentStrength ?? 1), 0, 2),
    roleSystem: settings.roleSystem || "brand",
    contextOfUse: settings.contextOfUse || "brand",
    gamutTarget: settings.gamutTarget || "p3",
    gamutClipMode: settings.gamutClipMode || "smooth",
    activeTheme: opts.activeTheme ?? settings.activeTheme ?? "light",
    contrastMode: opts.contrastMode ?? settings.contrastMode ?? "apca",
    parameterLocks: opts.parameterLocks ?? settings.parameterLocks ?? {},
    seed: baseToken,
    anchorLocked: Boolean(locked[0]),
  };

  const finalSeed = encodeSeedV2(baseToken, {
    harmony: s.harmony,
    chromaTune: s.chromaTune,
    lightnessTune: s.lightnessTune,
    temperatureTune: s.temperatureTune,
    accentStrength: s.accentStrength,
    colorCount: s.count,
  });

  return { s, paramPatch, finalSeed, rngPalette, rerollIndex, useBaseColor };
};
