/**
 * Primary swatch, canvas surface, and parameter-lock synthesis helpers.
 */

import { maxPrintChroma } from "../cmyk/cmyk.js";
import {
  clamp,
  cloneColor,
  lerp,
  mod,
  rgbToOklch,
  toe,
  toeInv,
} from "../color/conversions.js";
import { calcAPCAFloat, solveLightnessForApca } from "../contrast/apca.js";
import {
  chromaFromRelative,
  gamutSafe,
  relativeChroma,
} from "../gamut/mapping.js";
import { COOL_POLE_H, WARM_POLE_H } from "../optimizer/profiles.js";
import { signedHueDiff } from "./harmonies.js";
import { rand } from "./rng.js";
import { getRoleSpec } from "./roles.js";

export const frac = (x) => x - Math.floor(x);

export const applyTemperaturePull = (hue, tT, weight, isMono = false) => {
  if (isMono || weight <= 0 || Math.abs(tT) <= 0.05) {
    return mod(hue, 360);
  }
  const poleH = tT > 0 ? WARM_POLE_H : COOL_POLE_H;
  const pull = signedHueDiff(hue, poleH) * Math.abs(tT) * weight;
  return mod(hue + clamp(pull, -18, 18), 360);
};

export const applyBezoldBrucke = (lr, hue, isMono = false) => {
  if (isMono) {
    return mod(hue, 360);
  }
  const normH = mod(hue, 360);
  let shift = 0;

  if (lr < 0.44 && normH >= 35 && normH <= 135) {
    shift = -clamp((0.44 - lr) / 0.2, 0, 1) * 5;
  } else if (lr > 0.74 && normH <= 72) {
    shift = clamp((lr - 0.74) / 0.22, 0, 1) * 4.5;
  } else if (lr > 0.74 && normH >= 290 && normH <= 350) {
    shift = clamp((lr - 0.74) / 0.22, 0, 1) * 3;
  }
  return mod(normH + shift, 360);
};

export const pickSeedHue = (settings = {}, rngOrU = null) => {
  const u = typeof rngOrU === "number" ? frac(rngOrU) : rand(0, 1, rngOrU);
  const rawTune = Number(settings?.temperatureTune);
  let tT = 0;
  if (Number.isFinite(rawTune) && rawTune !== 0) {
    tT = clamp(rawTune / 100, -1, 1);
  } else if (settings?.temperature === "warm") {
    tT = 0.55;
  } else if (settings?.temperature === "cool") {
    tT = -0.55;
  }

  const rawH = mod(u * 360, 360);
  if (Math.abs(tT) <= 0.05) {
    return rawH;
  }
  const poleH = tT > 0 ? WARM_POLE_H : COOL_POLE_H;
  const pullWeight = settings?.generationLocks?.temperature ? 0.55 : 0.22;
  const pull = signedHueDiff(rawH, poleH) * Math.abs(tT) * pullWeight;
  return mod(rawH + pull, 360);
};

export const resolveSurfaceHue = (hue, tT, poleH) =>
  Math.abs(tT) > 0.08
    ? mod(hue + signedHueDiff(hue, poleH) * Math.min(0.85, Math.abs(tT)), 360)
    : hue;

const clampPrintChroma = (l, c, h, isPrint) =>
  isPrint ? Math.min(c, maxPrintChroma(l, h)) : c;

export const resolveBoundedChroma = (l, cRel, h, gamut, isPrint) =>
  clampPrintChroma(l, chromaFromRelative(l, cRel, h, gamut), h, isPrint);

export const buildCanvasRgb = (s, fixed, baseH, uC) => {
  if (fixed.length >= 12 && fixed[11]) {
    return cloneColor(fixed[11]);
  }
  const tL = clamp((Number(s.lightnessTune) || 0) / 100, -1, 1);
  const tC = clamp((Number(s.chromaTune) || 0) / 100, -1, 1);
  const tT = clamp((Number(s.temperatureTune) || 0) / 100, -1, 1);
  const spec = getRoleSpec("Canvas", 11, s.count, {
    tL,
    tC,
    activeTheme: s.activeTheme,
    accentStrength: s.accentStrength,
    contextOfUse: s.contextOfUse,
  });
  const canvasLr = lerp(spec.lrRange[0], spec.lrRange[1], 0.35 + uC * 0.45);
  const canvasL = toeInv(canvasLr);
  let poleH = baseH;
  if (tT > 0) {
    poleH = WARM_POLE_H;
  } else if (tT < 0) {
    poleH = COOL_POLE_H;
  }
  const canvasH = resolveSurfaceHue(baseH, tT, poleH);
  const canvasCRel = lerp(spec.cRelRange[0], spec.cRelRange[1], 0.45);
  const canvasC = chromaFromRelative(
    canvasL,
    canvasCRel,
    canvasH,
    s.gamutTarget
  );
  return gamutSafe(canvasL, canvasC, canvasH, s.gamutTarget);
};

export const applySwatchParamLocks = ({
  idx,
  lVal,
  cVal,
  hVal,
  settings,
  prevColors,
  gamut,
  isPrint,
}) => {
  const pLock = settings.parameterLocks?.[idx];
  const prev = prevColors?.[idx];
  if (!(pLock && prev && (pLock.h || pLock.l || pLock.c))) {
    return gamutSafe(lVal, cVal, hVal, gamut);
  }
  const [pl, pc, ph] = rgbToOklch(prev);
  const usedL = pLock.l ? pl : lVal;
  const usedH = pLock.h ? ph : hVal;
  const usedC = pLock.c ? pc : clampPrintChroma(usedL, cVal, usedH, isPrint);
  return gamutSafe(usedL, usedC, usedH, gamut);
};

export const synthesizePrimaryCandidate = (primaryOklch, spec, pLock, ctx) => {
  const [baseL, baseC, baseH] = primaryOklch;
  let lr0 = toe(baseL);
  const h0 = pLock.h ? baseH : applyBezoldBrucke(lr0, baseH, ctx.isMono);
  const cRel0 = relativeChroma(baseL, baseC, h0, ctx.gamut);

  if (!(ctx.isDatavis || pLock.l || ctx.settings.anchorLocked)) {
    const pastelScale =
      ctx.darkBlend > 0.5
        ? 1
        : lerp(1, 0.72, clamp((ctx.tL - 0.2) / 0.75, 0, 1));
    const reqLc = (spec.apcaTarget + 3) * pastelScale;
    const cTest = chromaFromRelative(baseL, cRel0, h0, ctx.gamut);
    const curLc = Math.abs(
      calcAPCAFloat(gamutSafe(baseL, cTest, h0, ctx.gamut), ctx.canvasRgb)
    );
    if (curLc < reqLc) {
      const solved = solveLightnessForApca(
        reqLc,
        ctx.canvasRgb,
        h0,
        cRel0,
        ctx.gamut,
        spec.preferDirection
      );
      lr0 = toe(lerp(baseL, solved.l, ctx.darkBlend > 0.3 ? 1.0 : 0.96));
    }
  }

  const finalL0 = toeInv(clamp(lr0, 0.12, 0.94));
  const finalC0 = resolveBoundedChroma(
    finalL0,
    cRel0,
    h0,
    ctx.gamut,
    ctx.isPrint
  );
  return applySwatchParamLocks({
    idx: 0,
    lVal: finalL0,
    cVal: finalC0,
    hVal: h0,
    settings: ctx.settings,
    prevColors: ctx.prevColors,
    gamut: ctx.gamut,
    isPrint: ctx.isPrint,
  });
};
