/**
 * Perceptual palette scoring criteria: A11y contrast, pair discrimination & CVD, cleanliness & HK.
 */

import { maxPrintChroma } from "../cmyk/cmyk.js";
import { clamp } from "../color/conversions.js";
import { calcAPCAFloat } from "../contrast/apca.js";
import { ratio } from "../contrast/wcag.js";
import {
  BUF_A,
  BUF_B,
  BUF_BL,
  BUF_C,
  BUF_CREL,
  BUF_DEUTAN_A,
  BUF_DEUTAN_B,
  BUF_DEUTAN_L,
  BUF_G,
  BUF_H,
  BUF_L,
  BUF_LR,
  BUF_LVIS,
  BUF_PROTAN_A,
  BUF_PROTAN_B,
  BUF_PROTAN_L,
  BUF_R,
  cvdTracking,
  ROLE_CLASSES,
  ROLE_NAMES,
} from "./buffers.js";
import { gauss } from "./profiles.js";

export const scoreA11yPairs = (
  n,
  bgRgb,
  { primaryIdx, accentIdx, borderIdx },
  profile,
  isDatavis,
  contrastMode
) => {
  const pRgb = [BUF_R[primaryIdx], BUF_G[primaryIdx], BUF_BL[primaryIdx]];
  const primaryLc = Math.abs(calcAPCAFloat(pRgb, bgRgb));
  let sA11y = Math.min(1, clamp(primaryLc / profile.a11yTarget, 0, 1.05));
  if (!isDatavis && primaryLc < 60.5) {
    sA11y -= (60.5 - primaryLc) * 0.08;
  }

  if (accentIdx >= 0 && accentIdx < n) {
    const aRgb = [BUF_R[accentIdx], BUF_G[accentIdx], BUF_BL[accentIdx]];
    const accentLc = Math.abs(calcAPCAFloat(aRgb, bgRgb));
    let accentScore = clamp(accentLc / 58, 0, 1);
    if (!isDatavis && accentLc < 56.5) {
      accentScore -= (56.5 - accentLc) * 0.1;
    }
    const pVsA = Math.hypot(
      BUF_L[primaryIdx] - BUF_L[accentIdx],
      BUF_A[primaryIdx] - BUF_A[accentIdx],
      BUF_B[primaryIdx] - BUF_B[accentIdx]
    );
    sA11y = 0.5 * sA11y + 0.32 * accentScore + 0.18 * clamp(pVsA / 0.13, 0, 1);
  }
  if (borderIdx >= 0 && borderIdx < n) {
    const bRgb = [BUF_R[borderIdx], BUF_G[borderIdx], BUF_BL[borderIdx]];
    const borderFit = gauss(Math.abs(calcAPCAFloat(bRgb, bgRgb)), 21, 9);
    sA11y = 0.8 * sA11y + 0.2 * borderFit;
  }
  if (contrastMode === "wcag") {
    sA11y = 0.75 * sA11y + 0.25 * clamp((ratio(pRgb, bgRgb) - 1) / 3.5, 0, 1);
  }
  return sA11y;
};

const updatePairDiscrimination = (i, j, w, isDatavis, state) => {
  const d = Math.hypot(
    BUF_L[i] - BUF_L[j],
    BUF_A[i] - BUF_A[j],
    BUF_B[i] - BUF_B[j]
  );
  state.minPairDist = Math.min(state.minPairDist, d);
  const rawH = Math.abs(BUF_H[i] - BUF_H[j]);
  const dH =
    (Math.min(rawH, 360 - rawH) / 180) *
    Math.min(1, Math.max(BUF_C[i], BUF_C[j]) / 0.025);
  const hlcDist = Math.sqrt(
    (Math.abs(BUF_L[i] - BUF_L[j]) / 0.035) ** 2 +
      (Math.abs(BUF_C[i] - BUF_C[j]) / 0.025) ** 2 +
      (dH / 0.1) ** 2
  );
  if (hlcDist < 1.15) {
    state.dupPenalty += 1.6 * (1.15 - hlcDist);
  }
  if (d < 0.068) {
    state.dupPenalty += 3.6 * ((0.068 - d) / 0.068);
  }
  if (w.cvd >= 0.15) {
    const m = Math.min(
      Math.hypot(
        BUF_PROTAN_L[i] - BUF_PROTAN_L[j],
        BUF_PROTAN_A[i] - BUF_PROTAN_A[j],
        BUF_PROTAN_B[i] - BUF_PROTAN_B[j]
      ),
      Math.hypot(
        BUF_DEUTAN_L[i] - BUF_DEUTAN_L[j],
        BUF_DEUTAN_A[i] - BUF_DEUTAN_A[j],
        BUF_DEUTAN_B[i] - BUF_DEUTAN_B[j]
      )
    );
    if (m < state.minCvdDist) {
      state.minCvdDist = m;
      state.worstCvdI = i;
      state.worstCvdJ = j;
    }
    if (m < 0.074) {
      state.cvdPenalty += (isDatavis ? 3.2 : 0.8) * ((0.074 - m) / 0.074);
    }
  }
};

export const scoreDiscriminationAndCvd = (
  n,
  bgLab,
  canvasIdx,
  profile,
  w,
  isDatavis
) => {
  const [bgL, bgA, bgB] = bgLab;
  let minBgDist = 1;
  const state = {
    minPairDist: 1,
    dupPenalty: 0,
    cvdPenalty: 0,
    minCvdDist: 1,
    worstCvdI: -1,
    worstCvdJ: -1,
  };

  for (let i = 0; i < n; i += 1) {
    if (i !== canvasIdx && ROLE_CLASSES[i] !== "surface") {
      minBgDist = Math.min(
        minBgDist,
        Math.hypot(BUF_L[i] - bgL, BUF_A[i] - bgA, BUF_B[i] - bgB)
      );
    }
    for (let j = i + 1; j < n; j += 1) {
      updatePairDiscrimination(i, j, w, isDatavis, state);
    }
  }
  cvdTracking.worstI = state.worstCvdI;
  cvdTracking.worstJ = state.worstCvdJ;
  cvdTracking.minDist = state.minCvdDist;

  const normBarrier = clamp(
    Math.min(state.minPairDist, minBgDist) / profile.dTarget,
    0,
    1
  );
  const cvdBarrier = w.cvd >= 0.15 ? clamp(state.minCvdDist / 0.075, 0, 1) : 1;
  const sDisc = clamp(
    (1 - 0.55 * w.cvd) * normBarrier +
      0.55 * w.cvd * cvdBarrier -
      state.dupPenalty,
    -2.5,
    1
  );
  return { sDisc, dupPenalty: state.dupPenalty, cvdPenalty: state.cvdPenalty };
};

const isHkPeerRole = (i, isDatavis) =>
  isDatavis ||
  ROLE_NAMES[i] === "Decorative 1" ||
  ROLE_NAMES[i] === "Decorative 2" ||
  ROLE_NAMES[i] === "Secondary" ||
  ROLE_NAMES[i] === "Support";

export const scoreCleanAndHk = (n, isDatavis, isPrint) => {
  let cleanPenalty = 0;
  let gamutPenalty = 0;
  let printPenalty = 0;
  let peerLVisSum = 0;
  let peerCount = 0;

  for (let i = 0; i < n; i += 1) {
    const h = BUF_H[i];
    const c = BUF_C[i];
    const lr = BUF_LR[i];
    if (h >= 95 && h <= 138 && lr < 0.5 && c > 0.05) {
      cleanPenalty +=
        (1 - Math.abs(h - 116.5) / 22) *
        ((0.5 - lr) / 0.5) *
        clamp(c / 0.14, 0, 1);
    }
    if (BUF_CREL[i] > 0.97) {
      gamutPenalty += (BUF_CREL[i] - 0.97) * 5;
    }
    if (isPrint) {
      const pMax = maxPrintChroma(BUF_L[i], h);
      if (c > pMax + 0.005) {
        printPenalty += (c - pMax) * 6;
      }
    }
    if (isHkPeerRole(i, isDatavis)) {
      peerLVisSum += BUF_LVIS[i];
      peerCount += 1;
    }
  }

  let hkDisp = 0;
  if (peerCount > 1) {
    const meanVis = peerLVisSum / peerCount;
    for (let i = 0; i < n; i += 1) {
      if (isHkPeerRole(i, isDatavis)) {
        const d = BUF_LVIS[i] - meanVis;
        hkDisp += d * d;
      }
    }
    hkDisp = Math.sqrt(hkDisp / peerCount);
  }
  const hkScore = Math.max(0, 1 - hkDisp * (isDatavis ? 4.5 : 2.2));
  return clamp(
    0.55 *
      Math.max(
        0,
        1 - cleanPenalty * 0.65 - gamutPenalty * 0.2 - printPenalty * 0.25
      ) +
      0.45 * hkScore,
    -1,
    1
  );
};
