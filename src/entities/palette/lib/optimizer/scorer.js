/**
 * Multi-criteria perceptual palette scorer operating over preallocated buffers.
 */

import { clamp, lerp, rgbToOklab } from "../color/conversions.js";
import { gamutSafe } from "../gamut/mapping.js";
import { getDarkSurfaceBlend } from "../generator/roles.js";
import {
  BUF_BL,
  BUF_CAP,
  BUF_G,
  BUF_R,
  fillSlotBuffer,
  initRoleBuffers,
  ROLE_NAMES,
} from "./buffers.js";
import { CONTEXT_PROFILES } from "./profiles.js";
import {
  scoreA11yPairs,
  scoreCleanAndHk,
  scoreDiscriminationAndCvd,
} from "./scorer-perceptual.js";
import {
  scoreChromaAndTemperature,
  scoreHarmonyAndEntropy,
  scoreLightnessHierarchy,
} from "./scorer-structure.js";

const resolveScoreRoleIndices = (n) => {
  let canvasIdx = -1;
  let neutralIdx = -1;
  let accentIdx = -1;
  let borderIdx = -1;

  for (let i = 0; i < n; i += 1) {
    const rName = ROLE_NAMES[i];
    if (rName === "Canvas") {
      canvasIdx = i;
    } else if (rName === "Neutral") {
      neutralIdx = i;
    } else if (rName === "Border") {
      borderIdx = i;
    } else if (rName === "Accent" && accentIdx < 0) {
      accentIdx = i;
    }
  }
  const primaryIdx = 0;
  if (accentIdx < 0 && n >= 2 && neutralIdx !== 1 && canvasIdx !== 1) {
    accentIdx = 1;
  }
  return { canvasIdx, neutralIdx, primaryIdx, accentIdx, borderIdx };
};

const resolveScoreCanvasRgb = (canvasIdx, darkBlend, targetGamut) => {
  if (canvasIdx >= 0) {
    return [BUF_R[canvasIdx], BUF_G[canvasIdx], BUF_BL[canvasIdx]];
  }
  return gamutSafe(lerp(0.985, 0.16, darkBlend), 0.004, 240, targetGamut, {
    gamutClipMode: "pure",
    smartGamutFallbackMode: "off",
  });
};

/**
 * Evaluates perceptual palette quality from populated BUF_* arrays.
 * @param {number} n
 * @param {object} [s={}]
 * @returns {number}
 */
export function scoreFromBuffers(n, s = {}) {
  const settings = s || {};
  const ctxKey = settings.contextOfUse || "brand";
  const profile = CONTEXT_PROFILES[ctxKey] || CONTEXT_PROFILES.brand;
  const w = profile.weights;
  const targetGamut = settings.gamutTarget || "p3";
  const resolvedHarmony =
    settings.resolvedHarmony || settings.harmony || "auto";
  const isMono = resolvedHarmony === "mono";
  const isDatavis = ctxKey === "datavis";
  const isPrint = ctxKey === "print";

  const tC = clamp((Number(settings.chromaTune) || 0) / 100, -1, 1);
  const tL = clamp((Number(settings.lightnessTune) || 0) / 100, -1, 1);
  const tT = clamp((Number(settings.temperatureTune) || 0) / 100, -1, 1);
  const darkBlend = getDarkSurfaceBlend(tL, settings.activeTheme || "light");

  const indices = resolveScoreRoleIndices(n);
  const bgRgb = resolveScoreCanvasRgb(
    indices.canvasIdx,
    darkBlend,
    targetGamut
  );
  const bgLab = rgbToOklab(bgRgb);

  const sLight = scoreLightnessHierarchy(
    n,
    settings,
    targetGamut,
    isDatavis,
    darkBlend,
    indices
  );
  const sHarm = scoreHarmonyAndEntropy(
    n,
    resolvedHarmony,
    ctxKey,
    isMono,
    isDatavis,
    settings.anchorIndex ?? 0
  );
  const sChromaTemp = scoreChromaAndTemperature(n, ctxKey, tC, tT);
  const sA11y = scoreA11yPairs(
    n,
    bgRgb,
    indices,
    profile,
    isDatavis,
    settings.contrastMode
  );
  const { sDisc, dupPenalty, cvdPenalty } = scoreDiscriminationAndCvd(
    n,
    bgLab,
    indices.canvasIdx,
    profile,
    w,
    isDatavis
  );
  const sCleanHk = scoreCleanAndHk(n, isDatavis, isPrint);

  return (
    100 *
      (w.light * sLight +
        w.harm * sHarm +
        w.chromaTemp * sChromaTemp +
        w.a11y * sA11y +
        w.disc * sDisc +
        w.cleanHk * sCleanHk) -
    dupPenalty * 55 -
    cvdPenalty * 28
  );
}

/**
 * Evaluates perceptual palette quality: 100 * weighted sum of 7 criteria minus duplicate/CVD penalties.
 * @param {Array<[number, number, number]>} colors
 * @param {object} [s={}]
 * @returns {number}
 */
export function score(colors, s = {}) {
  if (!(colors && Array.isArray(colors) && colors.length)) {
    return Number.NEGATIVE_INFINITY;
  }
  const n = Math.min(colors.length, BUF_CAP);
  if (n === 0) {
    return Number.NEGATIVE_INFINITY;
  }
  const settings = s || {};
  const ctxKey = settings.contextOfUse || "brand";
  const profile = CONTEXT_PROFILES[ctxKey] || CONTEXT_PROFILES.brand;
  const targetGamut = settings.gamutTarget || "p3";
  const needCvd = profile.weights.cvd >= 0.15;

  initRoleBuffers(n, settings);
  for (let i = 0; i < n; i += 1) {
    fillSlotBuffer(i, colors[i], targetGamut, needCvd);
  }
  return scoreFromBuffers(n, settings);
}
