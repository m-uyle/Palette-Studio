/**
 * R3 quasirandom candidate synthesis in OKLrCH with APCA lightness solving,
 * temperature pull, and Bezold-Brucke stabilization.
 */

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
import { chromaFromRelative, gamutSafe } from "../gamut/mapping.js";
import {
  COOL_POLE_H,
  optimalLightnessForHue,
  WARM_POLE_H,
} from "../optimizer/profiles.js";
import { rand } from "./rng.js";
import { getDarkSurfaceBlend, getRoleSpec, getRoles } from "./roles.js";
import {
  applyBezoldBrucke,
  applySwatchParamLocks,
  applyTemperaturePull,
  buildCanvasRgb,
  frac,
  pickSeedHue,
  resolveBoundedChroma,
  resolveSurfaceHue,
  synthesizePrimaryCandidate,
} from "./synthesis-primary.js";

export { pickSeedHue } from "./synthesis-primary.js";

const computeCandidateCorridorHue = (corridor, i, ctx) => {
  const phaseU = frac(ctx.uC * 1.618_033_98 + i * 0.381_966);
  const tol = ctx.isMono ? 0 : Math.min(12, corridor.tolerance * 0.5);
  const jitter = tol > 0 ? (phaseU - 0.5) * 2 * tol : 0;
  const baseOffset = ctx.isMono ? 0 : mod(corridor.offset * ctx.turnSign, 360);
  return mod(ctx.baseH + baseOffset + jitter, 360);
};

const computeMonoRungLr = (i, count, primaryLr, roleUL) => {
  const n = Math.max(2, count);
  const minLr = 0.14;
  const maxLr = 0.94;
  const step = (maxLr - minLr) / (n - 1);
  const pIdx = clamp(Math.round((primaryLr - minLr) / step), 0, n - 1);
  const rungs = [];
  for (let offset = 1; rungs.length < n - 1 && offset < n; offset += 1) {
    if (pIdx - offset >= 0) {
      rungs.push(pIdx - offset);
    }
    if (pIdx + offset < n) {
      rungs.push(pIdx + offset);
    }
  }
  const rungIdx = rungs[i - 1] ?? i % n;
  const jitter = (roleUL - 0.5) * Math.min(0.02, step * 0.25);
  return clamp(minLr + rungIdx * step + jitter, minLr, maxLr);
};

const computeCandidateLr = (i, roleUL, spec, primaryColor, ctx) => {
  if (ctx.isMono && spec.roleClass !== "surface") {
    const primaryLr = toe(rgbToOklch(primaryColor)[0]);
    const count = Number(ctx.settings?.count) || 3;
    return computeMonoRungLr(i, count, primaryLr, roleUL);
  }
  if (ctx.isDatavis) {
    return lerp(
      spec.lrRange[0],
      spec.lrRange[1],
      (i % 2) * 0.35 + roleUL * 0.65
    );
  }
  const bandBias =
    spec.roleClass === "surface"
      ? roleUL
      : lerp(roleUL, i % 2 === 1 ? 0.82 : 0.18, 0.45);
  return lerp(spec.lrRange[0], spec.lrRange[1], bandBias);
};

const solveCandidateContrastL = ({
  lr,
  targetL,
  roleName,
  spec,
  h,
  cRel,
  pLock,
  ctx,
}) => {
  if (roleName === "Border") {
    const solvedBorder = solveLightnessForApca(
      spec.apcaTarget,
      ctx.canvasRgb,
      h,
      cRel,
      ctx.gamut,
      spec.preferDirection
    );
    const nextL = clamp(lerp(solvedBorder.l, toeInv(lr), 0.15), 0.08, 0.96);
    return { targetL: nextL, lr: toe(nextL) };
  }
  if (
    ctx.isDatavis ||
    pLock.l ||
    spec.apcaTarget <= 0 ||
    spec.roleClass === "surface"
  ) {
    return { targetL, lr };
  }
  const pastelScale =
    ctx.darkBlend > 0.5 ? 1 : lerp(1, 0.7, clamp((ctx.tL - 0.2) / 0.75, 0, 1));
  const reqLc =
    (spec.roleClass === "focal"
      ? Math.max(spec.apcaTarget + 5, 60)
      : spec.apcaTarget + 2) * pastelScale;
  const probeC = chromaFromRelative(targetL, cRel, h, ctx.gamut);
  const curLc = Math.abs(
    calcAPCAFloat(gamutSafe(targetL, probeC, h, ctx.gamut), ctx.canvasRgb)
  );
  if (curLc >= reqLc) {
    return { targetL, lr };
  }
  const solved = solveLightnessForApca(
    reqLc,
    ctx.canvasRgb,
    h,
    cRel,
    ctx.gamut,
    spec.preferDirection
  );
  const PULL_WEIGHT_BY_CLASS = { focal: 1.0, companion: 0.8 };
  const pullWeight = PULL_WEIGHT_BY_CLASS[spec.roleClass] ?? 0.6;
  const nextL = clamp(lerp(targetL, solved.l, pullWeight), 0.06, 0.96);
  return { targetL: nextL, lr: toe(nextL) };
};

const synthesizeRoleCandidate = (
  i,
  roleName,
  spec,
  pLock,
  primaryColor,
  ctx
) => {
  const corridor = ctx.corridors[i] || { offset: 0, tolerance: 18, cluster: 0 };
  let h = computeCandidateCorridorHue(corridor, i, ctx);
  h =
    spec.roleClass === "surface"
      ? resolveSurfaceHue(h, ctx.tT, ctx.poleH)
      : applyTemperaturePull(h, ctx.tT, spec.tempWeight, ctx.isMono);

  const roleUL = frac(ctx.uL + i * 0.414_213_56);
  const roleUC = frac(ctx.uC + i * 0.754_877_66);
  const initLr = computeCandidateLr(i, roleUL, spec, primaryColor, ctx);
  const microC = ctx.rng ? rand(-0.03, 0.03, ctx.rng) : 0;
  const monoSign = i % 2 === 0 ? 0.09 : -0.09;
  const monoChromaAlt =
    ctx.isMono && (Number(ctx.settings?.count) || 3) >= 8 ? monoSign : 0;
  const cRel = clamp(
    lerp(spec.cRelRange[0], spec.cRelRange[1], roleUC) + microC + monoChromaAlt,
    0.015,
    0.98
  );

  const solved = solveCandidateContrastL({
    lr: initLr,
    targetL: toeInv(clamp(initLr, 0.08, 0.98)),
    roleName,
    spec,
    h,
    cRel,
    pLock,
    ctx,
  });
  if (!pLock.h) {
    h = applyBezoldBrucke(solved.lr, h, ctx.isMono);
  }
  const c = resolveBoundedChroma(
    solved.targetL,
    cRel,
    h,
    ctx.gamut,
    ctx.isPrint
  );
  return applySwatchParamLocks({
    idx: i,
    lVal: solved.targetL,
    cVal: c,
    hVal: h,
    settings: ctx.settings,
    prevColors: ctx.prevColors,
    gamut: ctx.gamut,
    isPrint: ctx.isPrint,
  });
};

const buildCandidateContext = ({
  settings,
  fixed,
  corridors,
  primaryOklch,
  prevColors,
  r3Sample,
  rng,
  options,
}) => {
  const context = settings.contextOfUse || "brand";
  const resolvedHarmony =
    settings.resolvedHarmony || settings.harmony || "analogous";
  const tL = clamp((Number(settings.lightnessTune) || 0) / 100, -1, 1);
  const tC = clamp((Number(settings.chromaTune) || 0) / 100, -1, 1);
  const tT = clamp((Number(settings.temperatureTune) || 0) / 100, -1, 1);
  const [, uL, uC] = r3Sample;
  const [, , baseH] = primaryOklch;
  return {
    settings,
    corridors,
    prevColors,
    rng,
    context,
    gamut: settings.gamutTarget || "p3",
    isDatavis: context === "datavis",
    isPrint: context === "print",
    isMono: resolvedHarmony === "mono",
    turnSign: options.turnSign === -1 ? -1 : 1,
    tL,
    tC,
    tT,
    darkBlend: getDarkSurfaceBlend(tL, settings.activeTheme || "light"),
    poleH: tT >= 0 ? WARM_POLE_H : COOL_POLE_H,
    baseH,
    uL,
    uC,
    canvasRgb: buildCanvasRgb(settings, fixed, baseH, uC),
  };
};

export const resolveLightnessRhythm = (settings, r3Sample, anchorToBase) => {
  const count = Number(settings.colorCount ?? settings.count) || 3;
  const ctx = settings.contextOfUse || "brand";
  if (
    count < 2 ||
    count > 4 ||
    anchorToBase ||
    settings.parameterLocks?.[0]?.l ||
    ctx === "datavis" ||
    ctx === "ui"
  ) {
    return "classic";
  }
  const u = frac((r3Sample?.[0] ?? 0.5) * 7.13 + (r3Sample?.[1] ?? 0.5) * 3.71);
  if (settings.roleSystem === "free") {
    if (u < 0.34) {
      return "classic";
    }
    return u < 0.67 ? "inverted" : "midtone";
  }
  if (u < 0.4) {
    return "classic";
  }
  return u < 0.75 ? "inverted" : "midtone";
};

const applyRhythmToSpec = (spec, index, rhythm) => {
  if (rhythm === "classic") {
    return spec;
  }
  if (rhythm === "inverted") {
    if (index === 0) {
      return { ...spec, lrRange: [0.66, 0.84], preferDirection: "lighter" };
    }
    if (index === 1) {
      return { ...spec, lrRange: [0.28, 0.48], preferDirection: "darker" };
    }
    return spec;
  }
  if (index === 0 || index === 1) {
    return { ...spec, lrRange: [0.46, 0.64] };
  }
  if (index === 2) {
    return { ...spec, lrRange: [0.72, 0.88], preferDirection: "lighter" };
  }
  return spec;
};

export const makeCandidate = (
  settings = {},
  fixed = [],
  corridors = [],
  primaryOklch = [0.58, 0.14, 220],
  prevColors = [],
  r3Sample = [0.5, 0.5, 0.5],
  rng = null,
  options = {}
) => {
  const count = clamp(
    Number(settings.colorCount ?? settings.count) || 3,
    1,
    12
  );
  const ctx = buildCandidateContext({
    settings,
    fixed,
    corridors,
    primaryOklch,
    prevColors,
    r3Sample,
    rng,
    options,
  });

  const systemRoles = getRoles(count);
  const candColors = Array.from({ length: count });
  const rhythm = options.rhythm || "classic";

  for (let i = 0; i < count; i += 1) {
    if (fixed[i]) {
      candColors[i] = cloneColor(fixed[i]);
      continue;
    }
    const roleName =
      settings.roleSystem === "free"
        ? `Color ${i + 1}`
        : systemRoles[i] || `Color ${i + 1}`;
    const pLock = settings.parameterLocks?.[i] || {};
    const baseSpec = getRoleSpec(roleName, i, count, {
      tL: ctx.tL,
      tC: ctx.tC,
      activeTheme: settings.activeTheme || "light",
      accentStrength: settings.accentStrength ?? 1,
      contextOfUse: ctx.context,
    });
    const spec = pLock.l ? baseSpec : applyRhythmToSpec(baseSpec, i, rhythm);

    candColors[i] =
      i === 0
        ? synthesizePrimaryCandidate(primaryOklch, spec, pLock, ctx)
        : synthesizeRoleCandidate(i, roleName, spec, pLock, candColors[0], ctx);
  }

  return candColors;
};

export const samplePrimaryFromR3 = (s, r3Vec, rhythm = "classic") => {
  const [u1, u2, u3] = r3Vec;
  const seedH = pickSeedHue(s, u1);
  const tL = clamp(s.lightnessTune / 100, -1, 1);
  const tC = clamp(s.chromaTune / 100, -1, 1);
  const baseSpec = getRoleSpec("Primary", 0, s.count, {
    tL,
    tC,
    activeTheme: s.activeTheme,
    accentStrength: s.accentStrength,
    contextOfUse: s.contextOfUse,
  });
  const spec = applyRhythmToSpec(baseSpec, 0, rhythm);

  const targetLr = lerp(spec.lrRange[0], spec.lrRange[1], u2);
  const optL = optimalLightnessForHue(seedH, s.lightnessTune, s.gamutTarget);
  const baseL = clamp(lerp(toeInv(targetLr), optL, 0.3), 0.2, 0.88);
  const cRel = clamp(
    lerp(spec.cRelRange[0], spec.cRelRange[1], u3),
    0.16,
    0.96
  );
  const baseC = resolveBoundedChroma(
    baseL,
    cRel,
    seedH,
    s.gamutTarget,
    s.contextOfUse === "print"
  );
  return [baseL, baseC, seedH];
};
