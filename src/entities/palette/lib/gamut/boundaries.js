/**
 * Gamut Boundaries & Cusps (sRGB & Display P3)
 * Analytical sRGB boundaries (Björn Ottosson) with Halley refinement,
 * and bisection / golden-section search for Display P3.
 */

import { clamp, mod, oklabToLinearSrgb } from "../color/conversions.js";

const _cuspP3Cache = new Map();

const computeOklabLmsDirection = (a, b) => [
  0.396_337_777_4 * a + 0.215_803_757_3 * b,
  -0.105_561_345_8 * a - 0.063_854_172_8 * b,
  -0.089_484_177_5 * a - 1.291_485_548 * b,
];

const computeMaxSaturation = (a, b) => {
  let k0;
  let k1;
  let k2;
  let k3;
  let k4;
  let wl;
  let wm;
  let ws;

  if (-1.881_703_28 * a - 0.809_364_93 * b > 1) {
    k0 = 1.190_862_77;
    k1 = 1.765_767_28;
    k2 = 0.596_626_41;
    k3 = 0.755_151_97;
    k4 = 0.567_712_45;
    wl = 4.076_741_662_1;
    wm = -3.307_711_591_3;
    ws = 0.230_969_929_2;
  } else if (1.814_441_04 * a - 1.194_452_76 * b > 1) {
    k0 = 0.739_565_15;
    k1 = -0.459_544_04;
    k2 = 0.082_854_27;
    k3 = 0.125_410_7;
    k4 = 0.145_032_04;
    wl = -1.268_438_004_6;
    wm = 2.609_757_401_1;
    ws = -0.341_319_396_5;
  } else {
    k0 = 1.357_336_52;
    k1 = -0.009_157_99;
    k2 = -1.151_302_1;
    k3 = -0.505_596_06;
    k4 = 0.006_921_67;
    wl = -0.004_196_086_3;
    wm = -0.703_418_614_7;
    ws = 1.707_614_701;
  }

  let S = k0 + k1 * a + k2 * b + k3 * a * a + k4 * a * b;
  const [kL, kM, kS] = computeOklabLmsDirection(a, b);

  for (let iter = 0; iter < 2; iter += 1) {
    const l_ = 1 + S * kL;
    const m_ = 1 + S * kM;
    const s_ = 1 + S * kS;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    const lDS = 3 * kL * l_ * l_;
    const mDS = 3 * kM * m_ * m_;
    const sDS = 3 * kS * s_ * s_;

    const lDS2 = 6 * kL * kL * l_;
    const mDS2 = 6 * kM * kM * m_;
    const sDS2 = 6 * kS * kS * s_;

    const f = wl * l + wm * m + ws * s;
    const f1 = wl * lDS + wm * mDS + ws * sDS;
    const f2 = wl * lDS2 + wm * mDS2 + ws * sDS2;

    const denom = f1 * f1 - 0.5 * f * f2;
    if (Math.abs(denom) <= 1e-12) {
      break;
    }
    S -= (f * f1) / denom;
  }
  return S;
};

/**
 * Analytical O(1) sRGB gamut cusp { L, C } for normalized direction (a, b).
 * @param {number} a - cos(hueRad)
 * @param {number} b - sin(hueRad)
 * @returns {{ L: number, C: number }}
 */
export function findCusp(a, b) {
  const sCusp = computeMaxSaturation(a, b);
  const [lr, lg, lb] = oklabToLinearSrgb(1, sCusp * a, sCusp * b);
  const maxChannel = Math.max(1e-9, lr, lg, lb);
  const L = Math.cbrt(1 / maxChannel);
  return { L, C: L * sCusp };
}

const pickActiveCubeWall = (r, r1, r2, g, g1, g2, bv, b1, b2, isUpper) => {
  const pickG = isUpper ? g >= r && g >= bv : g <= r && g <= bv;
  if (pickG) {
    return [g, g1, g2];
  }
  const pickB = isUpper ? bv >= r && bv >= g : bv <= r && bv <= g;
  if (pickB) {
    return [bv, b1, b2];
  }
  return [r, r1, r2];
};

const refineSrgbEdgeHalley = (
  tInit,
  { L0, L1, C1, kL, kM, kS, lDt, mDt, sDt, isUpper }
) => {
  let t = tInit;
  const wallOffset = isUpper ? 1 : 0;
  for (let iter = 0; iter < 2; iter += 1) {
    const L = L0 * (1 - t) + t * L1;
    const C = t * C1;
    const l_ = L + C * kL;
    const m_ = L + C * kM;
    const s_ = L + C * kS;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    const ldt = 3 * lDt * l_ * l_;
    const mdt = 3 * mDt * m_ * m_;
    const sdt = 3 * sDt * s_ * s_;

    const ldt2 = 6 * lDt * lDt * l_;
    const mdt2 = 6 * mDt * mDt * m_;
    const sdt2 = 6 * sDt * sDt * s_;

    const [f, f1, f2] = pickActiveCubeWall(
      4.076_741_662_1 * l -
        3.307_711_591_3 * m +
        0.230_969_929_2 * s -
        wallOffset,
      4.076_741_662_1 * ldt - 3.307_711_591_3 * mdt + 0.230_969_929_2 * sdt,
      4.076_741_662_1 * ldt2 - 3.307_711_591_3 * mdt2 + 0.230_969_929_2 * sdt2,
      -1.268_438_004_6 * l +
        2.609_757_401_1 * m -
        0.341_319_396_5 * s -
        wallOffset,
      -1.268_438_004_6 * ldt + 2.609_757_401_1 * mdt - 0.341_319_396_5 * sdt,
      -1.268_438_004_6 * ldt2 + 2.609_757_401_1 * mdt2 - 0.341_319_396_5 * sdt2,
      -0.004_196_086_3 * l -
        0.703_418_614_7 * m +
        1.707_614_701 * s -
        wallOffset,
      -0.004_196_086_3 * ldt - 0.703_418_614_7 * mdt + 1.707_614_701 * sdt,
      -0.004_196_086_3 * ldt2 - 0.703_418_614_7 * mdt2 + 1.707_614_701 * sdt2,
      isUpper
    );

    const denom = f1 * f1 - 0.5 * f * f2;
    if (Math.abs(denom) <= 1e-12 || (isUpper && f1 <= 0)) {
      break;
    }
    const step = -(f * f1) / denom;
    if (Math.abs(step) >= 0.35 * Math.max(t, 1e-3)) {
      break;
    }
    t = isUpper ? t + step : Math.max(0, t + step);
  }
  return Math.max(0, t);
};

/**
 * Analytical intersection parameter t ∈ [0..∞) along ray (L0, 0) -> (L1, C1)
 * with the sRGB gamut boundary at hue direction (a, b), refined via Halley steps.
 * @param {number} a - cos(hueRad)
 * @param {number} b - sin(hueRad)
 * @param {number} L1
 * @param {number} C1
 * @param {number} L0
 * @param {{ L: number, C: number }|null} [cusp=null]
 * @returns {number}
 */
export function findGamutIntersection(a, b, L1, C1, L0, cusp = null) {
  const c = cusp || findCusp(a, b);
  if (C1 <= 1e-9) {
    return 1;
  }

  const dL = L1 - L0;
  const dC = C1;
  const [kL, kM, kS] = computeOklabLmsDirection(a, b);

  const lDt = dL + dC * kL;
  const mDt = dL + dC * kM;
  const sDt = dL + dC * kS;
  const params = { L0, L1, C1, kL, kM, kS, lDt, mDt, sDt };

  // Lower triangle edge (black -> cusp): min(R, G, B) = 0 curved wall
  if ((L1 - L0) * c.C - (c.L - L0) * C1 <= 0) {
    const denom = C1 * c.L - (L1 - L0) * c.C;
    const t = denom > 1e-12 ? (L0 * c.C) / denom : 0;
    if (t <= 0) {
      return 0;
    }
    return refineSrgbEdgeHalley(t, { ...params, isUpper: false });
  }

  // Upper curved edge (cusp -> white) with 2 Halley refinement steps
  const linDenom = C1 * (c.L - 1) + c.C * (L0 - L1);
  const t = Math.abs(linDenom) > 1e-12 ? (c.C * (L0 - 1)) / linDenom : 0;
  return refineSrgbEdgeHalley(t, { ...params, isUpper: true });
}

/**
 * Björn Ottosson's smooth 3-curve chroma model (get_Cs) for perceptual chroma normalization.
 * Returns [C_0, C_mid, C_max] at lightness L and unit hue direction (a_, b_).
 * @param {number} L - OKLab lightness [0..1]
 * @param {number} a_ - cos(hueRad)
 * @param {number} b_ - sin(hueRad)
 * @returns {[number, number, number]}
 */
export function getCs(L, a_, b_) {
  const cusp = findCusp(a_, b_);
  const CMax = findGamutIntersection(a_, b_, L, 1, L, cusp);

  const stMax = {
    S: cusp.L > 1e-6 ? cusp.C / cusp.L : 0,
    T: 1 - cusp.L > 1e-6 ? cusp.C / (1 - cusp.L) : 0,
  };
  const k = CMax / Math.max(1e-6, Math.min(L * stMax.S, (1 - L) * stMax.T));

  const sMid =
    0.115_169_93 +
    1 /
      (7.447_789_7 +
        4.159_012_4 * b_ +
        a_ *
          (-2.195_573_47 +
            1.751_984_01 * b_ +
            a_ *
              (-2.137_049_48 -
                10.023_010_43 * b_ +
                a_ * (-4.248_945_61 + 5.387_708_19 * b_ + 4.698_910_13 * a_))));
  const tMid =
    0.112_396_42 +
    1 /
      (1.613_203_2 -
        0.681_243_79 * b_ +
        a_ *
          (0.403_706_12 +
            0.901_481_23 * b_ +
            a_ *
              (-0.270_879_43 +
                0.612_239_9 * b_ +
                a_ * (0.002_992_15 - 0.453_995_68 * b_ - 0.146_618_72 * a_))));

  const cMid = k * Math.min(L * sMid, (1 - L) * tMid);
  const c0 = k * Math.min(L * 0.4, (1 - L) * 0.8);

  return [Math.max(0, c0), Math.max(0, cMid), Math.max(0, CMax)];
}

/**
 * Finds maximum achievable OKLCH Chroma in sRGB for given lightness and hue analytically (O(1)).
 * @param {number} l - Lightness [0..1]
 * @param {number} h - Hue [0..360]
 * @param {number} [upper=0.4] - Upper search limit
 * @returns {number}
 */
export function maxGamutChroma(l, h, upper = 0.4) {
  const numL = clamp(Number(l) || 0);
  const numH = mod(Number(h) || 0, 360);
  const rawUpper = Number.isFinite(Number(upper))
    ? Math.max(0, Number(upper))
    : 0.4;
  const numUpper = Math.min(rawUpper, 0.4);
  if (numL <= 0.0001 || numL >= 0.9999 || numUpper <= 0) {
    return 0;
  }

  const rad = (numH * Math.PI) / 180;
  const boundary = findGamutIntersection(
    Math.cos(rad),
    Math.sin(rad),
    numL,
    1,
    numL
  );
  return Math.min(numUpper, Math.max(0, boundary));
}

const inP3GamutScalar = (l, kL, kM, kS, c) => {
  const l_ = l + c * kL;
  const m_ = l + c * kM;
  const s_ = l + c * kS;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;

  const X = 1.226_879_875_8 * L - 0.557_814_994_5 * M + 0.281_391_045_7 * S;
  const Y = -0.040_575_745_2 * L + 1.112_286_803_3 * M - 0.071_711_058_1 * S;
  const Z = -0.076_372_936_7 * L - 0.421_493_332_4 * M + 1.586_924_019_8 * S;

  const lr = 2.493_496_911_9 * X - 0.931_383_617_9 * Y - 0.402_710_784_5 * Z;
  if (lr < -1e-7 || lr > 1 + 1e-7) {
    return false;
  }
  const lg = -0.829_488_969_6 * X + 1.762_664_060_3 * Y + 0.023_624_685_8 * Z;
  if (lg < -1e-7 || lg > 1 + 1e-7) {
    return false;
  }
  const lb = 0.035_845_830_2 * X - 0.076_172_389_3 * Y + 0.956_884_524 * Z;
  return lb >= -1e-7 && lb <= 1 + 1e-7;
};

/**
 * Finds maximum achievable OKLCH Chroma in Display P3 for given lightness and hue via bisection.
 * @param {number} l - Lightness [0..1]
 * @param {number} h - Hue [0..360]
 * @param {number} [upper=0.42] - Upper search limit
 * @returns {number}
 */
export function maxGamutChromaP3(l, h, upper = 0.42) {
  const numL = clamp(Number(l) || 0);
  const numH = mod(Number(h) || 0, 360);
  const rawUpper = Number.isFinite(Number(upper))
    ? Math.max(0, Number(upper))
    : 0.42;
  const numUpper = Math.min(rawUpper, 0.42);
  if (numL <= 0.0001 || numL >= 0.9999 || numUpper <= 0) {
    return 0;
  }

  const rad = (numH * Math.PI) / 180;
  const [kL, kM, kS] = computeOklabLmsDirection(Math.cos(rad), Math.sin(rad));

  let lo = 0;
  let hi = numUpper;
  if (inP3GamutScalar(numL, kL, kM, kS, hi)) {
    return hi;
  }
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (inP3GamutScalar(numL, kL, kM, kS, mid)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Finds the gamut cusp (lightness with peak chroma) for a given hue.
 * Uses analytical cusp for sRGB and memoized 0.05° golden-section search for Display P3.
 * @param {number} h - Hue [0..360]
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @returns {{ peakL: number, peakC: number }}
 */
export function findGamutCusp(h, targetGamut = "p3") {
  const normH = mod(Number(h) || 0, 360);
  if (targetGamut !== "p3") {
    const rad = (normH * Math.PI) / 180;
    const c = findCusp(Math.cos(rad), Math.sin(rad));
    return { peakL: c.L, peakC: c.C };
  }

  // Quantize to 0.05 deg grid for deterministic lookups with high vertex accuracy
  const qH = mod(Math.round(normH * 20) / 20, 360);
  if (_cuspP3Cache.has(qH)) {
    return _cuspP3Cache.get(qH);
  }

  let a = 0.25;
  let b = 0.98;
  const phi = 0.618_033_988_7;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = maxGamutChromaP3(c, qH);
  let fd = maxGamutChromaP3(d, qH);
  for (let i = 0; i < 14; i += 1) {
    if (fc > fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = maxGamutChromaP3(c, qH);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = maxGamutChromaP3(d, qH);
    }
  }
  const peakL = (a + b) / 2;
  const peakC = maxGamutChromaP3(peakL, qH);
  const res = { peakL, peakC };
  if (_cuspP3Cache.size >= 2048) {
    _cuspP3Cache.clear();
  }
  _cuspP3Cache.set(qH, res);
  return res;
}
