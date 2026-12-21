/**
 * Coordinate Descent and Simulated Annealing palette search.
 */

import { maxPrintChroma } from "../cmyk/cmyk.js";
import { clamp, cloneColor, mod } from "../color/conversions.js";
import { chromaFromRelative, gamutSafe } from "../gamut/mapping.js";
import { createSeededRng, rand } from "../generator/rng.js";
import {
  BUF_C,
  BUF_CAP,
  BUF_CREL,
  BUF_H,
  BUF_L,
  cvdTracking,
  fillSlotBuffer,
  initRoleBuffers,
  ROLE_CLASSES,
  restoreSlotBuffer,
  saveSlotBuffer,
} from "./buffers.js";
import { CONTEXT_PROFILES } from "./profiles.js";
import { scoreFromBuffers } from "./scorer.js";

const resolveConstrainedChroma = (l, cRel, h, gamut, isPrint) => {
  const c = chromaFromRelative(l, cRel, h, gamut);
  return isPrint ? Math.min(c, maxPrintChroma(l, h)) : c;
};

const pickAnnealingSlot = (n, k, contextOfUse, locked, prng) => {
  let idx = Math.floor(rand(0, n, prng)) % n;
  if (
    contextOfUse === "datavis" &&
    cvdTracking.minDist < 0.075 &&
    cvdTracking.worstI >= 0 &&
    k % 3 !== 0
  ) {
    const candidateIdx = prng() < 0.5 ? cvdTracking.worstI : cvdTracking.worstJ;
    if (!locked[candidateIdx]) {
      idx = candidateIdx;
    }
  }
  return idx;
};

const proposeAnnealingColor = (idx, pLock, gamut, isMono, isPrint, prng) => {
  const cl = BUF_L[idx];
  const ch = BUF_H[idx];
  const cRel = BUF_CREL[idx];
  const nl = pLock.l ? cl : clamp(cl + rand(-0.11, 0.11, prng), 0.22, 0.9);
  const ncRel = pLock.c
    ? cRel
    : clamp(cRel + rand(-0.18, 0.18, prng), 0.18, 0.94);
  const nh = pLock.h || isMono ? ch : mod(ch + rand(-36, 36, prng), 360);
  const nc = resolveConstrainedChroma(
    nl,
    ncRel,
    nh,
    gamut,
    isPrint && !pLock.c
  );
  return gamutSafe(nl, nc, nh, gamut);
};

const runSimulatedAnnealingPass = (
  work,
  { n, s, locked, paramLocks, gamut, isMono, isPrint, needCvd, contextOfUse },
  rng,
  annealSteps
) => {
  const prng = rng || createSeededRng(s.seed || "anneal");
  let curScore = scoreFromBuffers(n, s);
  let bestSA = work.map(cloneColor);
  let bestSAScore = curScore;
  let temp = 2.0;

  for (let k = 0; k < annealSteps; k += 1) {
    const idx = pickAnnealingSlot(n, k, contextOfUse, locked, prng);
    const pLock = paramLocks[idx] || {};
    if (locked[idx] || (pLock.l && pLock.c && pLock.h)) {
      temp *= 0.94;
      continue;
    }

    const trialRgb = proposeAnnealingColor(
      idx,
      pLock,
      gamut,
      isMono,
      isPrint,
      prng
    );
    const prevRgb = work[idx];

    saveSlotBuffer(idx);
    work[idx] = trialRgb;
    fillSlotBuffer(idx, trialRgb, gamut, needCvd);
    const nextScore = scoreFromBuffers(n, s);
    const delta = nextScore - curScore;

    if (delta >= 0 || prng() < Math.exp(delta / Math.max(0.05, temp))) {
      curScore = nextScore;
      if (nextScore > bestSAScore) {
        bestSAScore = nextScore;
        bestSA = work.map(cloneColor);
      }
    } else {
      work[idx] = prevRgb;
      restoreSlotBuffer(idx);
    }
    temp *= 0.94;
  }

  for (let i = 0; i < n; i += 1) {
    fillSlotBuffer(i, bestSA[i], gamut, needCvd);
  }
  return bestSA;
};

const trySlotTrial = (work, i, cand, n, s, gamut, needCvd, state) => {
  work[i] = cand;
  fillSlotBuffer(i, cand, gamut, needCvd);
  const sc = scoreFromBuffers(n, s);
  if (sc > state.localBestScore + 1e-5) {
    state.localBestScore = sc;
    state.bestRgb = cand;
    state.bestL = BUF_L[i];
    state.bestC = BUF_C[i];
    state.bestH = BUF_H[i];
    state.bestCRel = BUF_CREL[i];
  }
};

const stepSlotLightness = (
  work,
  i,
  state,
  { n, s, pLock, gamut, isPrint, needCvd, deltaL }
) => {
  const stepL =
    ROLE_CLASSES[i] === "surface" ? Math.min(deltaL * 0.25, 0.01) : deltaL;
  const { bestL: curL, bestC: curC, bestH: curH, bestCRel: curCRel } = state;
  for (const dir of [-1, 1]) {
    const nl = clamp(curL + dir * stepL, 0.14, 0.96);
    const nc = pLock.c
      ? curC
      : resolveConstrainedChroma(nl, curCRel, curH, gamut, isPrint);
    trySlotTrial(
      work,
      i,
      gamutSafe(nl, nc, curH, gamut),
      n,
      s,
      gamut,
      needCvd,
      state
    );
  }
};

const stepSlotHue = (
  work,
  i,
  state,
  { n, s, pLock, gamut, isPrint, needCvd, deltaH }
) => {
  const { bestL: bL, bestC: bC, bestH: bH, bestCRel: bCRel } = state;
  for (const dir of [-1, 1]) {
    const nh = mod(bH + dir * deltaH, 360);
    const nc = pLock.c
      ? bC
      : resolveConstrainedChroma(bL, bCRel, nh, gamut, isPrint);
    trySlotTrial(
      work,
      i,
      gamutSafe(bL, nc, nh, gamut),
      n,
      s,
      gamut,
      needCvd,
      state
    );
  }
};

const stepSlotChroma = (
  work,
  i,
  state,
  { n, s, gamut, isPrint, needCvd, deltaCRel }
) => {
  const { bestL: bL, bestH: bH, bestCRel: bCRel } = state;
  for (const dir of [-1, 1]) {
    const ncRel = clamp(bCRel + dir * deltaCRel, 0.02, 0.97);
    const nc = resolveConstrainedChroma(bL, ncRel, bH, gamut, isPrint);
    trySlotTrial(
      work,
      i,
      gamutSafe(bL, nc, bH, gamut),
      n,
      s,
      gamut,
      needCvd,
      state
    );
  }
};

const optimizeSingleSlotCoordinate = (work, i, opts) => {
  const { pLock, gamut, isMono, needCvd, deltaH, bestScore } = opts;
  const origRgb = work[i];
  const state = {
    bestRgb: origRgb,
    bestL: BUF_L[i],
    bestC: BUF_C[i],
    bestH: BUF_H[i],
    bestCRel: BUF_CREL[i],
    localBestScore: bestScore,
  };

  saveSlotBuffer(i);

  if (!pLock.l) {
    stepSlotLightness(work, i, state, opts);
  }
  if (!(pLock.h || isMono) && deltaH >= 1) {
    stepSlotHue(work, i, state, opts);
  }
  if (!pLock.c) {
    stepSlotChroma(work, i, state, opts);
  }

  work[i] = state.bestRgb;
  if (state.bestRgb === origRgb) {
    restoreSlotBuffer(i);
  } else {
    fillSlotBuffer(i, state.bestRgb, gamut, needCvd);
  }
  return state.localBestScore;
};

const runCoordinateDescentPass = (work, ctx) => {
  const { n, s, locked, paramLocks, gamut, isPrint, isMono, needCvd } = ctx;
  let { deltaL, deltaCRel, deltaH, bestScore } = ctx;
  for (let it = 0; it < ctx.cdIterations; it += 1) {
    let improvedAny = false;
    for (let i = 0; i < n; i += 1) {
      const pLock = paramLocks[i] || {};
      if (locked[i] || (pLock.l && pLock.c && pLock.h)) {
        continue;
      }
      const nextBest = optimizeSingleSlotCoordinate(work, i, {
        n,
        s,
        pLock,
        gamut,
        isPrint,
        isMono,
        needCvd,
        deltaL,
        deltaH,
        deltaCRel,
        bestScore,
      });
      if (nextBest > bestScore + 1e-5) {
        bestScore = nextBest;
        improvedAny = true;
      }
    }
    deltaL *= 0.78;
    deltaCRel *= 0.78;
    deltaH *= 0.78;
    if (!improvedAny && deltaL < 0.015) {
      break;
    }
  }
};

const buildOptimizeContext = (n, settings, locked, options) => {
  const s = settings || {};
  const gamut = s.gamutTarget || "p3";
  const paramLocks = s.parameterLocks || {};
  const isMono = (s.resolvedHarmony || s.harmony) === "mono";
  const contextOfUse = s.contextOfUse || "brand";
  const isPrint = contextOfUse === "print";
  const profile = CONTEXT_PROFILES[contextOfUse] || CONTEXT_PROFILES.brand;
  const needCvd = profile.weights.cvd >= 0.15;
  return {
    n,
    s,
    locked,
    paramLocks,
    gamut,
    isMono,
    isPrint,
    needCvd,
    contextOfUse,
    annealSteps: options.annealSteps || (n >= 9 ? 140 : 100),
    cdIterations: options.iterations ?? (n >= 7 ? 8 : 12),
    deltaL: options.deltaL ?? 0.045,
    deltaCRel: options.deltaCRel ?? 0.08,
    deltaH: options.deltaH ?? 10,
  };
};

/**
 * Optimizes palette colors via Coordinate Descent (and Simulated Annealing for DataVis m >= 7).
 * @param {Array<[number, number, number]>} colors
 * @param {object} [settings={}]
 * @param {boolean[]} [locked=[]]
 * @param {(() => number)|null} [rng=null]
 * @param {object} [options={}]
 * @returns {Array<[number, number, number]>}
 */
export function optimizePalette(
  colors,
  settings = {},
  locked = [],
  rng = null,
  options = {}
) {
  if (!(colors && Array.isArray(colors) && colors.length)) {
    return colors || [];
  }
  const n = Math.min(colors.length, BUF_CAP);
  const ctx = buildOptimizeContext(n, settings, locked, options);

  initRoleBuffers(n, ctx.s);

  let work = colors.map(cloneColor);
  for (let i = 0; i < n; i += 1) {
    fillSlotBuffer(i, work[i], ctx.gamut, ctx.needCvd);
  }

  if ((ctx.contextOfUse === "datavis" && n >= 7) || options.useAnnealing) {
    work = runSimulatedAnnealingPass(work, ctx, rng, ctx.annealSteps);
  }

  runCoordinateDescentPass(work, {
    ...ctx,
    bestScore: scoreFromBuffers(n, ctx.s),
  });

  return work;
}
