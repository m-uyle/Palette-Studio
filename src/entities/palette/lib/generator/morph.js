/**
 * Continuous OKLrCH lightness shifting and perceptual OKLab palette blending.
 */

import { maxPrintChroma } from "../cmyk/cmyk.js";
import {
  clamp,
  cloneColor,
  lerp,
  mod,
  rgbToOklab,
  rgbToOklch,
  toe,
  toeInv,
} from "../color/conversions.js";
import {
  chromaFromRelative,
  gamutSafe,
  relativeChroma,
} from "../gamut/mapping.js";
import { signedHueDiff } from "./harmonies.js";
import { getRoleClass, getRoles } from "./roles.js";

const ROLE_LIGHTNESS_SHIFT = {
  anchor: 0.13,
  companion: 0.12,
  focal: 0.11,
  support: 0.1,
};

export const paletteRgbSpread = (a, b) => {
  if (!(a && b) || a.length !== b.length) {
    return 1;
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum +=
      Math.abs(a[i][0] - b[i][0]) +
      Math.abs(a[i][1] - b[i][1]) +
      Math.abs(a[i][2] - b[i][2]);
  }
  return sum / Math.max(1, a.length);
};

const shiftSwatchLightnessStep = (rgb, i, ctx) => {
  const { s, fixedFlags, roleNames, isDatavis, isPrint, fromTune, dtL } = ctx;
  const pLock = s.parameterLocks?.[i] || {};
  if (fixedFlags[i] || pLock.l) {
    return cloneColor(rgb);
  }
  const roleName =
    s.roleSystem === "free"
      ? `Color ${i + 1}`
      : roleNames[i] || `Color ${i + 1}`;
  const roleClass = isDatavis ? "support" : getRoleClass(roleName, i);
  if (roleClass === "surface") {
    return cloneColor(rgb);
  }

  const [curL, curC, curH] = rgbToOklch(rgb, rgb._fallbackHue ?? 0);
  const cRel = relativeChroma(curL, curC, curH, s.gamutTarget);
  const baseWeight = isDatavis ? 0.1 : ROLE_LIGHTNESS_SHIFT[roleClass] || 0.1;
  // Keep deep dark contrast (e.g. -60 -> -90) readable without crashing into the dark canvas
  const weight = fromTune <= -50 && dtL < 0 ? baseWeight * 0.45 : baseWeight;
  const nextLr = clamp(toe(curL) + weight * dtL, 0.18, isDatavis ? 0.91 : 0.89);
  const nextL = toeInv(nextLr);
  let mappedC = pLock.c
    ? curC
    : chromaFromRelative(nextL, cRel, curH, s.gamutTarget);
  if (!pLock.c && isPrint) {
    mappedC = Math.min(mappedC, maxPrintChroma(nextL, curH));
  }
  const out = gamutSafe(nextL, mappedC, curH, s.gamutTarget);
  if (rgb._fallbackHue !== undefined && out._fallbackHue === undefined) {
    out._fallbackHue = rgb._fallbackHue;
  }
  return out;
};

export const shiftPaletteLightnessContinuous = (
  paletteColors,
  fromTune,
  toTune,
  s,
  fixedFlags
) => {
  const dtL = clamp((toTune - fromTune) / 100, -2, 2);
  if (!paletteColors?.length || Math.abs(dtL) <= 1e-6) {
    return paletteColors;
  }
  const ctx = {
    s,
    fixedFlags,
    roleNames: getRoles(s.count),
    isDatavis: s.contextOfUse === "datavis",
    isPrint: s.contextOfUse === "print",
    fromTune,
    dtL,
  };
  return paletteColors.map((rgb, i) => shiftSwatchLightnessStep(rgb, i, ctx));
};

export const blendPalettesPerceptual = (
  paletteA,
  paletteB,
  t,
  s,
  fixedFlags
) => {
  if (t <= 0) {
    return paletteA;
  }
  if (t >= 1) {
    return paletteB;
  }
  return paletteA.map((colA, i) => {
    const colB = paletteB[i] || colA;
    const pLock = s.parameterLocks?.[i] || {};
    if (fixedFlags[i] || (pLock.l && pLock.c && pLock.h)) {
      return cloneColor(colA);
    }
    const [la, aa, ba] = rgbToOklab(colA);
    const [lb, ab, bb] = rgbToOklab(colB);
    const lchA = rgbToOklch(colA, colA._fallbackHue ?? 0);
    const lchB = rgbToOklch(colB, colB._fallbackHue ?? lchA[2]);
    const mixL = lerp(la, lb, t);
    const mixA = lerp(aa, ab, t);
    const mixB = lerp(ba, bb, t);
    const rawC = Math.hypot(mixA, mixB);
    const rawH =
      rawC > 1e-6
        ? mod((Math.atan2(mixB, mixA) * 180) / Math.PI, 360)
        : mod(lchA[2] + signedHueDiff(lchA[2], lchB[2]) * t, 360);
    const nextL = pLock.l ? lchA[0] : mixL;
    const nextH = pLock.h ? lchA[2] : rawH;
    let nextC = pLock.c ? lchA[1] : rawC;
    if (!pLock.c && s.contextOfUse === "print") {
      nextC = Math.min(nextC, maxPrintChroma(nextL, nextH));
    }
    return gamutSafe(nextL, nextC, nextH, s.gamutTarget);
  });
};
