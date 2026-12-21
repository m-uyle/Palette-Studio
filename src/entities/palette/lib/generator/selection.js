/**
 * Candidate family sampling, diversity selection, anti-repeat tracking, and winner polish.
 */

import { rgbToOklch } from "../color/conversions.js";
import { score } from "../optimizer/scorer.js";
import { optimizePalette } from "../optimizer/search.js";
import { getHarmonyCorridors, signedHueDiff } from "./harmonies.js";
import { paletteRgbSpread } from "./morph.js";
import { createSeededRng, robertsR3 } from "./rng.js";
import {
  makeCandidate,
  pickSeedHue,
  resolveLightnessRhythm,
  samplePrimaryFromR3,
} from "./synthesis.js";

const AUTO_SOFTMAX_TEMP = 0.22;
const MAX_RECENT_HUES = 5;
const MIN_RECENT_HUE_GAP = 35;

const isHueTooCloseToRecent = (hue, recentHues) =>
  recentHues.some(
    (prev) => Math.abs(signedHueDiff(hue, prev)) < MIN_RECENT_HUE_GAP
  );

export const appendRecentPrimaryHue = (recentHues = [], rgb = null) => {
  if (!rgb) {
    return recentHues;
  }
  const [, , h] = rgbToOklch(rgb);
  if (!Number.isFinite(h)) {
    return recentHues;
  }
  return [...recentHues, h].slice(-MAX_RECENT_HUES);
};

export const buildFreshR3Offset = (rngPalette, s, recentHues = []) => {
  let offset = [rngPalette(), rngPalette(), rngPalette()];
  if (!Array.isArray(recentHues) || recentHues.length === 0) {
    return offset;
  }
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const firstR3 = robertsR3(1, offset);
    const candH = pickSeedHue(s, firstR3[0]);
    if (!isHueTooCloseToRecent(candH, recentHues)) {
      return offset;
    }
    offset = [rngPalette(), rngPalette(), rngPalette()];
  }
  return offset;
};

export const sampleFamilyPool = ({
  family,
  kCount,
  r3List,
  anchorS,
  s,
  baseToken,
  fixed,
  colors,
  anchorToBase,
  prev0,
}) => {
  const corridors = getHarmonyCorridors(s.count, family, {
    contextOfUse: s.contextOfUse,
  });
  const candSettings = { ...anchorS, resolvedHarmony: family };
  const skeletonSettings = { ...candSettings, chromaTune: 0 };
  const pool = [];
  for (let k = 0; k < kCount; k += 1) {
    const r3 = r3List[k];
    const rhythm = resolveLightnessRhythm(skeletonSettings, r3, anchorToBase);
    const turnSign = k % 2 === 0 ? 1 : -1;
    const sampleRng = createSeededRng(`${baseToken}:sample:${family}:${k}`);
    const primarySeed = anchorToBase
      ? prev0
      : samplePrimaryFromR3(skeletonSettings, r3, rhythm);
    const skelColors = makeCandidate(
      skeletonSettings,
      fixed,
      corridors,
      primarySeed,
      colors,
      r3,
      sampleRng,
      { turnSign, rhythm }
    );
    pool.push({
      k,
      r3,
      rhythm,
      turnSign,
      corridors,
      skelColors,
      score: score(skelColors, skeletonSettings),
      family,
      settings: candSettings,
    });
  }
  return pool;
};

const pickSoftmaxFamilyWinner = (candidatePool, rng) => {
  const bestByFamily = new Map();
  for (const cand of candidatePool) {
    const prev = bestByFamily.get(cand.family);
    if (!prev || cand.score > prev.score) {
      bestByFamily.set(cand.family, cand);
    }
  }
  const reps = [...bestByFamily.values()];
  if (reps.length <= 1) {
    return reps[0] || null;
  }
  const scores = reps.map((r) => r.score);
  const maxScore = Math.max(...scores);
  const minScore = Math.min(...scores);
  const temp = Math.max(AUTO_SOFTMAX_TEMP, (maxScore - minScore) * 0.72);
  const weights = reps.map((r) => Math.exp((r.score - maxScore) / temp));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return reps[0];
  }
  let target = rng() * totalWeight;
  for (let i = 0; i < reps.length; i += 1) {
    target -= weights[i];
    if (target <= 0) {
      return reps[i];
    }
  }
  return reps.at(-1);
};

const filterFreshCandidates = (candidatePool, recentHues) => {
  if (!Array.isArray(recentHues) || recentHues.length === 0) {
    return candidatePool;
  }
  const fresh = candidatePool.filter((cand) => {
    const primaryRgb = cand.skelColors?.[0];
    if (!primaryRgb) {
      return true;
    }
    const [, , h] = rgbToOklch(primaryRgb);
    return !isHueTooCloseToRecent(h, recentHues);
  });
  return fresh.length > 0 ? fresh : candidatePool;
};

export const selectDiverseTopCandidates = (
  candidatePool,
  maxTop,
  autoRng = null,
  recentHues = []
) => {
  const effectivePool = filterFreshCandidates(candidatePool, recentHues);
  effectivePool.sort((a, b) => b.score - a.score);
  const topCandidates = [];
  if (effectivePool.length === 0) {
    return topCandidates;
  }
  const firstWinner = autoRng
    ? pickSoftmaxFamilyWinner(effectivePool, autoRng)
    : effectivePool[0];
  topCandidates.push(firstWinner || effectivePool[0]);

  for (
    let i = 0;
    i < effectivePool.length && topCandidates.length < maxTop;
    i += 1
  ) {
    const cand = effectivePool[i];
    if (cand === topCandidates[0]) {
      continue;
    }
    if (
      topCandidates.every(
        (t) => paletteRgbSpread(t.skelColors, cand.skelColors) > 0.06
      )
    ) {
      topCandidates.push(cand);
    }
  }
  return topCandidates;
};

export const polishAnchorWinner = (
  topCandidates,
  { s, baseToken, anchorToBase, prev0, fixed, colors, fixedFlags }
) => {
  let bestFinal = null;
  let annealSteps = 0;
  if (s.count >= 9) {
    annealSteps = 140;
  } else if (s.count >= 7) {
    annealSteps = 100;
  }

  for (const entry of topCandidates) {
    const sampleRng = createSeededRng(
      `${baseToken}:sample:${entry.family}:${entry.k}`
    );
    const rhythm = entry.rhythm || "classic";
    const entrySettings =
      rhythm === "classic"
        ? entry.settings
        : { ...entry.settings, preserveRhythm: true };
    const primarySeed = anchorToBase
      ? prev0
      : samplePrimaryFromR3(entrySettings, entry.r3, rhythm);
    const initialColors = makeCandidate(
      entrySettings,
      fixed,
      entry.corridors,
      primarySeed,
      colors,
      entry.r3,
      sampleRng,
      { turnSign: entry.turnSign, rhythm }
    );
    const polishRng = createSeededRng(`${baseToken}:opt:${entry.family}`);
    const optimized = optimizePalette(
      initialColors,
      entrySettings,
      fixedFlags,
      polishRng,
      {
        iterations: s.count >= 7 ? 7 : 10,
        annealSteps,
        deltaL: rhythm === "classic" ? 0.045 : 0.024,
      }
    );
    const initScore = score(initialColors, entrySettings);
    const optScore = score(optimized, entrySettings);
    const winnerColors = optScore >= initScore ? optimized : initialColors;
    const winnerScore = Math.max(optScore, initScore);
    if (!bestFinal || winnerScore > bestFinal.score) {
      bestFinal = {
        colors: winnerColors,
        score: winnerScore,
        family: entry.family,
      };
    }
  }
  return bestFinal;
};
