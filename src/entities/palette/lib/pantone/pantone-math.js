/**
 * CIE Lab (D50, Bradford D65->D50) and CIEDE2000 (Delta E00) math for spot color matching.
 */

const EPSILON = 216 / 24_389;
const KAPPA = 24_389 / 27;
const D50_X = 0.9642;
const D50_Y = 1.0;
const D50_Z = 0.8249;
const POW25_7 = 25 ** 7;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// IEC 61966-2-1 Linear sRGB -> CIE XYZ (D65)
const M_SRGB_TO_XYZ65 = [
  [0.412_390_799_265_959_5, 0.357_584_339_383_878, 0.180_480_788_401_834_3],
  [0.212_639_005_871_510_4, 0.715_168_678_767_756, 0.072_192_315_360_733_7],
  [0.019_330_818_715_591_8, 0.119_194_779_794_625_9, 0.950_532_152_249_660_6],
];

// Bradford chromatic adaptation D65 -> D50 (ICC.1 / CSS Color 4)
const M_D65_TO_D50 = [
  [
    1.047_886_003_222_550_5, 0.022_918_765_174_779_58,
    -0.050_216_095_311_733_06,
  ],
  [
    0.029_581_782_498_003_45, 0.990_483_518_490_548_8,
    -0.017_078_707_704_482_686,
  ],
  [
    -0.009_251_880_839_208_838, 0.015_072_607_487_031_368,
    0.751_678_133_617_603_6,
  ],
];

const srgbChannelToLinear = (channel) => {
  const clamped = Math.min(1, Math.max(0, channel));
  return clamped <= 0.040_45
    ? clamped / 12.92
    : ((clamped + 0.055) / 1.055) ** 2.4;
};

const labTransfer = (t) =>
  t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116;

/**
 * Converts sRGB [0..1] triplet to CIE Lab (D50, 2-degree) via Bradford D65->D50.
 * @param {[number, number, number]} rgb
 * @returns {[number, number, number]}
 */
export function srgbToLabD50(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    throw new TypeError("rgb must be an array of at least 3 numbers");
  }
  const [r, g, b] = rgb;
  if (
    typeof r !== "number" ||
    typeof g !== "number" ||
    typeof b !== "number" ||
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b)
  ) {
    throw new RangeError("rgb must contain finite numeric coordinates");
  }

  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const x65 =
    M_SRGB_TO_XYZ65[0][0] * lr +
    M_SRGB_TO_XYZ65[0][1] * lg +
    M_SRGB_TO_XYZ65[0][2] * lb;
  const y65 =
    M_SRGB_TO_XYZ65[1][0] * lr +
    M_SRGB_TO_XYZ65[1][1] * lg +
    M_SRGB_TO_XYZ65[1][2] * lb;
  const z65 =
    M_SRGB_TO_XYZ65[2][0] * lr +
    M_SRGB_TO_XYZ65[2][1] * lg +
    M_SRGB_TO_XYZ65[2][2] * lb;

  const x50 =
    M_D65_TO_D50[0][0] * x65 +
    M_D65_TO_D50[0][1] * y65 +
    M_D65_TO_D50[0][2] * z65;
  const y50 =
    M_D65_TO_D50[1][0] * x65 +
    M_D65_TO_D50[1][1] * y65 +
    M_D65_TO_D50[1][2] * z65;
  const z50 =
    M_D65_TO_D50[2][0] * x65 +
    M_D65_TO_D50[2][1] * y65 +
    M_D65_TO_D50[2][2] * z65;

  const fx = labTransfer(x50 / D50_X);
  const fy = labTransfer(y50 / D50_Y);
  const fz = labTransfer(z50 / D50_Z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const hueAngleDeg = (ap, bp) => {
  if (ap === 0 && bp === 0) {
    return 0;
  }
  const deg = Math.atan2(bp, ap) * RAD_TO_DEG;
  if (deg < 0) {
    return deg + 360;
  }
  return deg === 0 ? 0 : deg;
};

/**
 * Computes squared CIEDE2000 perceptual color difference (Delta E00^2).
 */
export const ciede2000Sq = (L1, a1, b1, C1, L2, a2, b2, C2, kL, kC, kH) => {
  const Cbar = 0.5 * (C1 + C2);
  const Cbar7 = Cbar ** 7;
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + POW25_7)));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);

  const h1p = hueAngleDeg(a1p, b1);
  const h2p = hueAngleDeg(a2p, b2);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let dhp = 0;
  const Cprod = C1p * C2p;
  if (Cprod !== 0) {
    const hDiff = h2p - h1p;
    if (Math.abs(hDiff) <= 180) {
      dhp = hDiff;
    } else if (hDiff > 180) {
      dhp = hDiff - 360;
    } else {
      dhp = hDiff + 360;
    }
  }

  const dHp = 2 * Math.sqrt(Cprod) * Math.sin(0.5 * dhp * DEG_TO_RAD);

  const LpBar = 0.5 * (L1 + L2);
  const CpBar = 0.5 * (C1p + C2p);

  let hpBar = h1p + h2p;
  if (Cprod !== 0) {
    const hSum = h1p + h2p;
    if (Math.abs(h1p - h2p) <= 180) {
      hpBar = 0.5 * hSum;
    } else if (hSum < 360) {
      hpBar = 0.5 * (hSum + 360);
    } else {
      hpBar = 0.5 * (hSum - 360);
    }
  }

  const T =
    1 -
    0.17 * Math.cos((hpBar - 30) * DEG_TO_RAD) +
    0.24 * Math.cos(2 * hpBar * DEG_TO_RAD) +
    0.32 * Math.cos((3 * hpBar + 6) * DEG_TO_RAD) -
    0.2 * Math.cos((4 * hpBar - 63) * DEG_TO_RAD);

  const dTheta = 30 * Math.exp(-(((hpBar - 275) / 25) ** 2));
  const CpBar7 = CpBar ** 7;
  const RC = 2 * Math.sqrt(CpBar7 / (CpBar7 + POW25_7));

  const LpBarM50Sq = (LpBar - 50) ** 2;
  const SL = 1 + (0.015 * LpBarM50Sq) / Math.sqrt(20 + LpBarM50Sq);
  const SC = 1 + 0.045 * CpBar;
  const SH = 1 + 0.015 * CpBar * T;
  const RT = -Math.sin(2 * dTheta * DEG_TO_RAD) * RC;

  const tL = dLp / (kL * SL);
  const tC = dCp / (kC * SC);
  const tH = dHp / (kH * SH);

  return tL * tL + tC * tC + tH * tH + RT * tC * tH;
};
