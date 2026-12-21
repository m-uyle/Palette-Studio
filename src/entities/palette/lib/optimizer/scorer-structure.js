/**
 * Structural palette scoring criteria: lightness hierarchy, harmony/entropy, chroma & temperature.
 */

import { clamp, lerp, mod } from "../color/conversions.js";
import { getHarmonyCorridors, hueDistance } from "../generator/harmonies.js";
import {
  BUF_C,
  BUF_CREL,
  BUF_H,
  BUF_L,
  BUF_LR,
  HUE_BINS,
  ROLE_CLASSES,
} from "./buffers.js";
import {
  COOL_POLE_H,
  gauss,
  optimalLightnessForHue,
  WARM_POLE_H,
} from "./profiles.js";

const scoreSurfaceTiers = (canvasIdx, neutralIdx, darkBlend) => {
  let penalty = 0;
  if (canvasIdx >= 0) {
    const cMinLr = lerp(0.95, 0.14, darkBlend);
    const cMaxLr = lerp(0.98, 0.19, darkBlend);
    const cLr = BUF_LR[canvasIdx];
    if (cLr < cMinLr) {
      penalty -= (cMinLr - cLr) * 4.5;
    } else if (cLr > cMaxLr) {
      penalty -= (cLr - cMaxLr) * 4.5;
    }
    if (BUF_CREL[canvasIdx] > 0.1) {
      penalty -= (BUF_CREL[canvasIdx] - 0.1) * 2.5;
    }
  }
  if (neutralIdx >= 0) {
    const nMinLr = lerp(0.85, 0.214, darkBlend);
    const nMaxLr = lerp(0.91, 0.275, darkBlend);
    const nLr = BUF_LR[neutralIdx];
    if (nLr < nMinLr) {
      penalty -= (nMinLr - nLr) * 6.0;
    } else if (nLr > nMaxLr) {
      penalty -= (nLr - nMaxLr) * 6.0;
    } else {
      penalty -= Math.abs(nLr - 0.5 * (nMinLr + nMaxLr)) * 0.3;
    }
    if (BUF_CREL[neutralIdx] > 0.12) {
      penalty -= (BUF_CREL[neutralIdx] - 0.12) * 2.5;
    }
  }
  return penalty;
};

const computeBorderlineLightnessPenalty = (n, isDatavis) => {
  let borderlinePenalty = 0;
  let pairLChecks = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (ROLE_CLASSES[i] === "surface" && ROLE_CLASSES[j] === "surface") {
        continue;
      }
      const dLr = Math.abs(BUF_LR[i] - BUF_LR[j]);
      if (dLr > 0.025 && dLr < 0.095) {
        const hGap = hueDistance(BUF_H[i], BUF_H[j]);
        const fallbackScale = isDatavis ? 0.2 : 0.45;
        const scale = hGap < 40 ? 1.0 : fallbackScale;
        borderlinePenalty +=
          scale * Math.max(0, 1 - Math.abs(dLr - 0.06) / 0.035);
      }
      pairLChecks += 1;
    }
  }
  return pairLChecks > 0 ? (borderlinePenalty / pairLChecks) * 0.7 : 0;
};

export const scoreLightnessHierarchy = (
  n,
  settings,
  targetGamut,
  isDatavis,
  darkBlend,
  { canvasIdx, neutralIdx, primaryIdx }
) => {
  let minLr = 1;
  let maxLr = 0;
  for (let i = 0; i < n; i += 1) {
    minLr = Math.min(minLr, BUF_LR[i]);
    maxLr = Math.max(maxLr, BUF_LR[i]);
  }
  const lrSpan = maxLr - minLr;
  const idealSpanMin = n <= 3 ? 0.24 : 0.46;
  let sLight = 1;
  if (lrSpan < idealSpanMin) {
    sLight = lrSpan / idealSpanMin;
  } else if (lrSpan > 0.8) {
    sLight = Math.max(0.4, 1 - (lrSpan - 0.8) * 1.8);
  }

  if (!isDatavis && darkBlend <= 0.35 && !settings.preserveRhythm) {
    const optPrimL = optimalLightnessForHue(
      BUF_H[primaryIdx],
      Number(settings.lightnessTune) || 0,
      targetGamut
    );
    const anchorWeight = Math.max(0, 1 - darkBlend * 3) * 0.045;
    sLight +=
      anchorWeight *
      (1 - clamp(Math.abs(BUF_L[primaryIdx] - optPrimL) / 0.35, 0, 1));
  }

  if (darkBlend > 0.5 && maxLr < 0.66) {
    sLight -= (0.66 - maxLr) * 1.5;
  } else if (darkBlend <= 0.5 && minLr > 0.62) {
    sLight -= (minLr - 0.62) * 1.2;
  }

  sLight += scoreSurfaceTiers(canvasIdx, neutralIdx, darkBlend);
  sLight -= computeBorderlineLightnessPenalty(n, isDatavis);
  return clamp(sLight, -1, 1);
};

const computeHueEntropyScore = (n, mode, isMono, isDatavis) => {
  HUE_BINS.fill(0);
  let chromaticTotal = 0;
  for (let i = 0; i < n; i += 1) {
    if (BUF_C[i] <= 0.028) {
      continue;
    }
    chromaticTotal += 1;
    for (let k = 0; k < 12; k += 1) {
      HUE_BINS[k] += gauss(hueDistance(BUF_H[i], k * 30 + 15), 0, 18);
    }
  }
  if (isMono || chromaticTotal < 2) {
    return 1;
  }
  let binSum = 0;
  for (let k = 0; k < 12; k += 1) {
    binSum += HUE_BINS[k];
  }
  let entropy = 0;
  if (binSum > 1e-6) {
    for (let k = 0; k < 12; k += 1) {
      const p = HUE_BINS[k] / binSum;
      if (p > 1e-6) {
        entropy -= p * Math.log2(p);
      }
    }
  }
  if (isDatavis) {
    return clamp(entropy / 2.2, 0.3, 1);
  }
  const ENTROPY_BOUNDS = {
    analogous: [0.65, 1.65],
    complementary: [0.95, 1.85],
  };
  const [entMin, entMax] = ENTROPY_BOUNDS[mode] ?? [1.05, 2.3];
  if (entropy >= entMin && entropy <= entMax) {
    return 1;
  }
  return entropy < entMin
    ? 0.55 + 0.45 * (entropy / entMin)
    : Math.max(0.25, 1 - (entropy - entMax) * 0.45);
};

const computeRoleCircuitScore = (
  i,
  rClass,
  baseH,
  resolvedHarmony,
  isMono,
  anchorIndex = 0
) => {
  const dH = hueDistance(baseH, BUF_H[i]);
  const dLr = Math.abs(BUF_LR[anchorIndex] - BUF_LR[i]);
  if (rClass === "companion" || rClass === "support") {
    const cSim =
      1 - Math.min(1, Math.abs(BUF_CREL[anchorIndex] - BUF_CREL[i]) * 1.4);
    const lBonus = dLr >= 0.09 ? 1 : dLr / 0.09;
    return 0.5 * cSim + 0.5 * lBonus;
  }
  if (rClass === "focal") {
    const hScale = resolvedHarmony === "analogous" ? 28 : 55;
    return isMono || dLr >= 0.25
      ? clamp(dLr / 0.28, 0.35, 1)
      : clamp(dH / hScale, 0.25, 1);
  }
  return null;
};

export const scoreHarmonyAndEntropy = (
  n,
  resolvedHarmony,
  ctxKey,
  isMono,
  isDatavis,
  anchorIndex = 0
) => {
  const mode = resolvedHarmony === "auto" ? "analogous" : resolvedHarmony;
  const corridors = getHarmonyCorridors(n, mode, { contextOfUse: ctxKey });
  const safeAnchor = clamp(Math.floor(Number(anchorIndex) || 0), 0, n - 1);
  const baseH = BUF_H[safeAnchor];
  const anchorOffset = corridors[safeAnchor]?.offset || 0;
  let corridorSum = 0;
  let corridorCount = 0;
  let circuitScore = 0;
  let circuitCount = 0;

  for (let i = 0; i < n; i += 1) {
    if (i === safeAnchor) {
      continue;
    }
    const rClass = ROLE_CLASSES[i];
    if (rClass === "surface") {
      continue;
    }
    const targetH = mod(baseH + corridors[i].offset - anchorOffset, 360);
    const d = hueDistance(BUF_H[i], targetH);
    const tol = Math.max(12, corridors[i].tolerance);
    corridorSum += Math.max(0, 1 - (d / (tol * 1.8)) ** 2);
    corridorCount += 1;

    const rcScore = computeRoleCircuitScore(
      i,
      rClass,
      baseH,
      resolvedHarmony,
      isMono,
      safeAnchor
    );
    if (rcScore !== null) {
      circuitScore += rcScore;
      circuitCount += 1;
    }
  }

  const corridorScore = corridorCount > 0 ? corridorSum / corridorCount : 1;
  const dualCircuit = circuitCount > 0 ? circuitScore / circuitCount : 0.8;
  const entropyScore = computeHueEntropyScore(n, mode, isMono, isDatavis);
  return clamp(
    0.45 * corridorScore + 0.35 * dualCircuit + 0.2 * entropyScore,
    0,
    1
  );
};

const computeNonFocalRelVar = (n, nonFocalCount, meanNonFocalC) => {
  if (nonFocalCount <= 1) {
    return 0;
  }
  let relVar = 0;
  for (let i = 0; i < n; i += 1) {
    if (ROLE_CLASSES[i] !== "surface" && ROLE_CLASSES[i] !== "focal") {
      const d = BUF_CREL[i] - meanNonFocalC;
      relVar += d * d;
    }
  }
  return Math.sqrt(relVar / nonFocalCount);
};

export const scoreChromaAndTemperature = (n, ctxKey, tC, tT) => {
  const targetRelC =
    ctxKey === "editorial"
      ? clamp(0.45 + 0.2 * tC, 0.18, 0.8)
      : clamp(0.56 + 0.3 * tC, 0.18, 0.94);

  let relSum = 0;
  let relNonFocalSum = 0;
  let relCount = 0;
  let nonFocalCount = 0;
  let sinSum = 0;
  let cosSum = 0;
  let tempWeightSum = 0;

  for (let i = 0; i < n; i += 1) {
    if (ROLE_CLASSES[i] === "surface") {
      continue;
    }
    const cRel = BUF_CREL[i];
    relSum += cRel;
    relCount += 1;

    if (ROLE_CLASSES[i] !== "focal") {
      relNonFocalSum += cRel;
      nonFocalCount += 1;
      const rad = (BUF_H[i] * Math.PI) / 180;
      const wHue = Math.max(0.02, BUF_C[i]) * (i === 0 ? 2.5 : 0.6);
      cosSum += wHue * Math.cos(rad);
      sinSum += wHue * Math.sin(rad);
      tempWeightSum += wHue;
    }
  }

  const meanRelC = relCount > 0 ? relSum / relCount : targetRelC;
  const meanNonFocalC =
    nonFocalCount > 0 ? relNonFocalSum / nonFocalCount : meanRelC;
  const relVar = computeNonFocalRelVar(n, nonFocalCount, meanNonFocalC);

  const chromaTargetFit = Math.max(
    0,
    1 - Math.abs(meanRelC - targetRelC) * 2.1
  );
  const chromaCohesion = Math.max(0, 1 - relVar * 3.0);
  let tempFit = 1;
  if (Math.abs(tT) > 0.08 && tempWeightSum > 0) {
    const centroidHue = mod((Math.atan2(sinSum, cosSum) * 180) / Math.PI, 360);
    const dist = hueDistance(centroidHue, tT > 0 ? WARM_POLE_H : COOL_POLE_H);
    tempFit = 1 - Math.abs(tT) * clamp((dist - 15) / 145, 0, 1);
  }
  return clamp(
    0.45 * chromaTargetFit + 0.3 * chromaCohesion + 0.25 * tempFit,
    0,
    1
  );
};
