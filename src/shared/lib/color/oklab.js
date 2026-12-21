/**
 * Pure sRGB -> Linear sRGB and OKLab conversion helpers.
 * Standards: IEC 61966-2-1, Björn Ottosson (2020) OKLab matrices.
 */

const clampUnit = (value) => {
  const num = Number(value);
  if (Number.isNaN(num)) {
    return 0;
  }
  return Math.min(1, Math.max(0, num));
};

/**
 * Gamma to linear transfer function (IEC 61966-2-1).
 * @param {number} x - sRGB channel value in [0..1].
 * @returns {number}
 */
export const srgbToLinear = (x) => {
  const val = clampUnit(x);
  return val <= 0.040_45 ? val / 12.92 : ((val + 0.055) / 1.055) ** 2.4;
};

/**
 * Converts sRGB [0..1] to OKLab [L 0..1, a, b].
 * Reference: Björn Ottosson, 2020.
 * @param {number[]} rgb - sRGB triplet in [0..1].
 * @returns {[number, number, number]}
 */
export const rgbToOklab = (rgb) => {
  if (!(rgb && Array.isArray(rgb)) || rgb.length < 3) {
    return [0, 0, 0];
  }
  const r = srgbToLinear(rgb[0]);
  const g = srgbToLinear(rgb[1]);
  const b = srgbToLinear(rgb[2]);
  const l = 0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b;
  const m = 0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b;
  const s = 0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b;
  const lCbrt = Math.cbrt(Math.max(0, l));
  const mCbrt = Math.cbrt(Math.max(0, m));
  const sCbrt = Math.cbrt(Math.max(0, s));
  const oklabL =
    0.210_454_255_3 * lCbrt + 0.793_617_785 * mCbrt - 0.004_072_046_8 * sCbrt;
  const oklabA =
    1.977_998_495_1 * lCbrt - 2.428_592_205 * mCbrt + 0.450_593_709_9 * sCbrt;
  const oklabB =
    0.025_904_037_1 * lCbrt + 0.782_771_766_2 * mCbrt - 0.808_675_766 * sCbrt;
  return [oklabL, oklabA, oklabB];
};
