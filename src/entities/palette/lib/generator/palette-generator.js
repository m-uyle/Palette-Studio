/**
 * Palette synthesis orchestrator: combines seed hydration, R3 candidate generation,
 * harmony selection, 3-anchor lightness morphing, and anti-collision repair.
 */

import { clamp, rgbToOklab } from "../color/conversions.js";
import { score } from "../optimizer/scorer.js";
import { optimizePalette } from "../optimizer/search.js";
import {
  blendPalettesPerceptual,
  shiftPaletteLightnessContinuous,
} from "./morph.js";
import { createSeededRng, robertsR3 } from "./rng.js";
import { getDarkSurfaceBlend, getRoles } from "./roles.js";
import {
  appendRecentPrimaryHue,
  buildFreshR3Offset,
  polishAnchorWinner,
  sampleFamilyPool,
  selectDiverseTopCandidates,
} from "./selection.js";
import {
  AUTO_FAMILIES,
  buildNormalizedGenSettings,
  resolveFixedAndAnchor,
  resolveSeedContext,
} from "./settings.js";

const hasUnlockedPairCollision = (
  paletteColors,
  fixedFlags,
  minOkDist = 0.061
) => {
  const labs = paletteColors.map((c) => rgbToOklab(c));
  for (let i = 0; i < labs.length; i += 1) {
    for (let j = i + 1; j < labs.length; j += 1) {
      if (fixedFlags[i] && fixedFlags[j]) {
        continue;
      }
      const d = Math.hypot(
        labs[i][0] - labs[j][0],
        labs[i][1] - labs[j][1],
        labs[i][2] - labs[j][2]
      );
      if (d < minOkDist) {
        return true;
      }
    }
  }
  return false;
};

const synthesizeAnchorPalette = (anchorTune, anchorTheme, ctx) => {
  const {
    s,
    families,
    rerollIndex,
    r3Offset,
    baseToken,
    fixed,
    colors,
    anchorToBase,
    prev0,
    rngPalette,
    recentHues,
    fixedFlags,
  } = ctx;

  let anchorLightness = "balanced";
  if (anchorTheme === "dark") {
    anchorLightness = "dark";
  } else if (anchorTune >= 25) {
    anchorLightness = "light";
  }

  const anchorS = {
    ...s,
    lightnessTune: anchorTune,
    activeTheme: anchorTheme,
    lightness: anchorLightness,
  };
  const poolCtx = {
    anchorS,
    s,
    baseToken,
    fixed,
    colors,
    anchorToBase,
    prev0,
  };

  let candidatePool = [];
  if (families.length === 1) {
    const kCount = rerollIndex === null ? 18 : 10;
    const r3List = Array.from({ length: kCount }, (_, idx) =>
      robertsR3(idx + 1, r3Offset)
    );
    candidatePool = sampleFamilyPool({
      ...poolCtx,
      family: families[0],
      kCount,
      r3List,
    });
  } else {
    const r3List = Array.from({ length: 3 }, (_, idx) =>
      robertsR3(idx + 1, r3Offset)
    );
    for (const family of families) {
      candidatePool.push(
        ...sampleFamilyPool({ ...poolCtx, family, kCount: 3, r3List })
      );
    }
  }

  const maxTop = families.length === 1 || s.count >= 7 ? 1 : 2;
  const autoRng = families.length > 1 ? rngPalette : null;
  const topCandidates = selectDiverseTopCandidates(
    candidatePool,
    maxTop,
    autoRng,
    recentHues
  );
  const bestFinal = polishAnchorWinner(topCandidates, {
    s,
    baseToken,
    anchorToBase,
    prev0,
    fixed,
    colors,
    fixedFlags,
  });

  const baseColors = bestFinal?.colors || colors;
  return {
    colors: shiftPaletteLightnessContinuous(
      baseColors,
      anchorTune,
      s.lightnessTune,
      s,
      fixedFlags
    ),
    family: bestFinal?.family || s.resolvedHarmony || s.harmony,
  };
};

const blendAnchorPalettes = (tuneA, themeA, tuneB, themeB, t, ctx) => {
  const resA = synthesizeAnchorPalette(tuneA, themeA, ctx);
  const resB = synthesizeAnchorPalette(tuneB, themeB, ctx);
  return {
    colors: blendPalettesPerceptual(
      resA.colors,
      resB.colors,
      t,
      ctx.s,
      ctx.fixedFlags
    ),
    family: t >= 0.5 ? resB.family : resA.family,
  };
};

const resolveThreeAnchorPalette = (ctx) => {
  const { s } = ctx;
  const tL = clamp(s.lightnessTune / 100, -1, 1);
  const darkBlend = getDarkSurfaceBlend(tL, s.activeTheme);
  const rawPastel = clamp((tL - 0.25) / 0.3, 0, 1);
  const pastelBlend =
    darkBlend > 0 ? 0 : rawPastel * rawPastel * (3 - 2 * rawPastel);

  if (darkBlend >= 1) {
    return synthesizeAnchorPalette(-60, "dark", ctx);
  }
  if (darkBlend > 0) {
    return blendAnchorPalettes(0, "light", -60, "dark", darkBlend, ctx);
  }
  if (pastelBlend >= 1) {
    return synthesizeAnchorPalette(75, "light", ctx);
  }
  if (pastelBlend > 0) {
    return blendAnchorPalettes(0, "light", 75, "light", pastelBlend, ctx);
  }
  return synthesizeAnchorPalette(0, "light", ctx);
};

const repairPairCollisions = (finalResult, s, baseToken, fixedFlags) => {
  if (!hasUnlockedPairCollision(finalResult.colors, fixedFlags, 0.061)) {
    return finalResult;
  }
  const repairSettings = { ...s, resolvedHarmony: finalResult.family };
  const repairRng = createSeededRng(
    `${baseToken}:repair:${finalResult.family}`
  );
  const repaired = optimizePalette(
    finalResult.colors,
    repairSettings,
    fixedFlags,
    repairRng,
    { iterations: 8, deltaL: 0.038 }
  );
  const passesCheck =
    !hasUnlockedPairCollision(repaired, fixedFlags, 0.06) ||
    score(repaired, repairSettings) >=
      score(finalResult.colors, repairSettings);
  return passesCheck ? { ...finalResult, colors: repaired } : finalResult;
};

/**
 * Generates an optimized harmonious color palette in OKLrCH space.
 * @param {object|number} [options={}]
 * @returns {{
 *   colors: Array<[number, number, number]>,
 *   colorNames: string[],
 *   seed: string,
 *   baseSeed: string,
 *   harmony: string,
 *   resolvedHarmony: string,
 *   settingsPatch: object
 * }}
 */
export function generate(options = {}) {
  const opts =
    typeof options === "object" && options !== null
      ? options
      : { rerollIndex: options };

  const colors = opts.colors || [];
  const locked = opts.locked || [];
  const rawSettings = opts.settings || {};
  const { baseToken, parsedV2 } = resolveSeedContext(opts, rawSettings);

  const { s, paramPatch, finalSeed, rngPalette, rerollIndex, useBaseColor } =
    buildNormalizedGenSettings(
      opts,
      colors,
      locked,
      rawSettings,
      baseToken,
      parsedV2
    );

  const { fixed, fixedFlags, prev0, anchorToBase } = resolveFixedAndAnchor(
    s.count,
    colors,
    locked,
    rerollIndex,
    useBaseColor
  );

  const isFreeRandom =
    rerollIndex === null &&
    !opts.explicitSeed &&
    !opts.seed &&
    !rawSettings?.seed &&
    !anchorToBase;
  const families = s.harmony === "auto" ? AUTO_FAMILIES : [s.harmony];
  const recentHues =
    isFreeRandom && Array.isArray(opts.recentHues) ? opts.recentHues : [];
  const r3Offset = buildFreshR3Offset(rngPalette, s, recentHues);

  const rawResult = resolveThreeAnchorPalette({
    s,
    families,
    rerollIndex,
    r3Offset,
    baseToken,
    fixed,
    colors,
    anchorToBase,
    prev0,
    rngPalette,
    recentHues,
    fixedFlags,
  });
  const finalResult = repairPairCollisions(rawResult, s, baseToken, fixedFlags);

  const generatedColors = finalResult.colors;
  const nextRecentHues = isFreeRandom
    ? appendRecentPrimaryHue(recentHues, generatedColors[0])
    : recentHues;
  const activeFamily = finalResult.family;
  const isFreeRoles = s.roleSystem === "free";
  const roles = isFreeRoles ? [] : getRoles(s.count);
  const colorNames = Array.from(
    { length: s.count },
    (_, i) => roles[i] || `Color ${i + 1}`
  );

  return {
    colors: generatedColors,
    colorNames,
    seed: finalSeed,
    baseSeed: baseToken,
    harmony: activeFamily,
    resolvedHarmony: activeFamily,
    recentHues: nextRecentHues,
    settingsPatch: {
      ...paramPatch,
      resolvedHarmony: activeFamily,
      seed: finalSeed,
    },
  };
}
