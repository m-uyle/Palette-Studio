/**
 * Shared constants, defaults, and pure helpers for the Gamut & Curves widget.
 */

export const CONTRAST_BASES = Object.freeze({
  light: Object.freeze({
    key: "light",
    label: "Light (#FFFFFF)",
    hex: "#FFFFFF",
    rgb: Object.freeze([1, 1, 1]),
  }),
  dark: Object.freeze({
    key: "dark",
    label: "Dark (#121318)",
    hex: "#121318",
    rgb: Object.freeze([18 / 255, 19 / 255, 24 / 255]),
  }),
});

export const DEFAULT_MODE = "adaptive";
export const DEFAULT_FORMAT = "50-950";
export const DEFAULT_METRIC = "apca";
export const WCAG_METRIC = "wcag";

export const CURVE_DEFAULTS = Object.freeze({
  lightSpan: 1,
  chromaBell: 1,
  hueDrift: 1,
});

export const CURVE_SLIDER_SPECS = Object.freeze({
  lightSpan: Object.freeze({
    label: "Lightness Curve",
    min: 0.6,
    max: 1.4,
    step: 0.02,
    fallback: CURVE_DEFAULTS.lightSpan,
  }),
  chromaBell: Object.freeze({
    label: "Chroma Bell",
    min: 0.4,
    max: 1.6,
    step: 0.02,
    fallback: CURVE_DEFAULTS.chromaBell,
  }),
  hueDrift: Object.freeze({
    label: "Hue Rotation",
    min: 0,
    max: 2,
    step: 0.05,
    fallback: CURVE_DEFAULTS.hueDrift,
  }),
});

export const CURVE_KEYS = Object.freeze(Object.keys(CURVE_SLIDER_SPECS));

export const CONTRAST_METRIC_RANGES = Object.freeze({
  start: Object.freeze({
    wcag: Object.freeze({ min: 1, max: 3, step: 0.1, fallback: 1.1 }),
    apca: Object.freeze({ min: 0, max: 35, step: 1, fallback: 8 }),
  }),
  end: Object.freeze({
    wcag: Object.freeze({ min: 4.5, max: 21, step: 0.5, fallback: 16 }),
    apca: Object.freeze({ min: 60, max: 104, step: 1, fallback: 100 }),
  }),
  bias: Object.freeze({ min: 0.6, max: 1.4, step: 0.02, fallback: 1 }),
});

export const CONTRAST_DEFAULTS = Object.freeze({
  metric: DEFAULT_METRIC,
  base: CONTRAST_BASES.light.key,
  bases: Object.freeze({}),
  start: CONTRAST_METRIC_RANGES.start[DEFAULT_METRIC].fallback,
  end: CONTRAST_METRIC_RANGES.end[DEFAULT_METRIC].fallback,
  bias: CONTRAST_METRIC_RANGES.bias.fallback,
});

const COLOR_EPSILON = 1e-4;
const CONTRAST_EPSILON = 0.001;

const resolveContrastBgRgb = (baseKey, colors) => {
  if (baseKey === CONTRAST_BASES.dark.key) {
    return CONTRAST_BASES.dark.rgb;
  }
  if (baseKey.startsWith("swatch:")) {
    const bIdx = Number(baseKey.slice(7));
    if (Number.isInteger(bIdx) && colors[bIdx]) {
      return colors[bIdx];
    }
  }
  return CONTRAST_BASES.light.rgb;
};

/**
 * Normalizes widget curve and contrast settings from store state.
 * @param {object} settings
 * @param {Array<number[]>} colors
 * @param {number} [activeIndex=0]
 * @returns {object}
 */
export const resolveCurveSettings = (settings, colors, activeIndex = 0) => {
  const gamutTarget = settings.gamutTarget || "p3";
  const mode =
    settings.tonalCurveMode ||
    (settings.unifiedTonalCurve ? "unified" : DEFAULT_MODE);
  const format = settings.tonalScaleFormat || DEFAULT_FORMAT;
  const customCurve = settings.customTonalCurve || CURVE_DEFAULTS;
  const contrastScale = settings.contrastScale || {
    ...CONTRAST_DEFAULTS,
    bases: {},
  };
  const activeBase =
    contrastScale.bases?.[activeIndex] ||
    contrastScale.base ||
    CONTRAST_BASES.light.key;
  const bgRgb = resolveContrastBgRgb(activeBase, colors);
  return {
    gamutTarget,
    mode,
    format,
    customCurve,
    contrastScale: { ...contrastScale, base: activeBase },
    bgRgb,
  };
};

/**
 * Checks whether two RGB triplets differ beyond `COLOR_EPSILON`.
 * @param {number[]} a
 * @param {number[]} b
 * @returns {boolean}
 */
export const colorsDiffer = (a, b) => {
  if (!(Array.isArray(a) && Array.isArray(b)) || a.length < 3 || b.length < 3) {
    return false;
  }
  return (
    Math.abs(a[0] - b[0]) > COLOR_EPSILON ||
    Math.abs(a[1] - b[1]) > COLOR_EPSILON ||
    Math.abs(a[2] - b[2]) > COLOR_EPSILON
  );
};

/**
 * Formats a contrast slider value according to key and active metric.
 * @param {string} key
 * @param {number} val
 * @param {string} metric
 * @returns {string}
 */
export const formatContrastVal = (key, val, metric) => {
  if (key === "bias") {
    return val.toFixed(2);
  }
  return metric === WCAG_METRIC ? val.toFixed(1) : String(Math.round(val));
};

const resolveMetricSpec = (rawVal, cfg) => {
  const num = Number(rawVal);
  return {
    min: cfg.min,
    max: cfg.max,
    step: cfg.step,
    val: Number.isFinite(num) ? num : cfg.fallback,
  };
};

/**
 * Returns true when `contrastScale` matches `CONTRAST_DEFAULTS`.
 * @param {object|null|undefined} contrastScale
 * @returns {boolean}
 */
export const isContrastScaleDefault = (contrastScale) => {
  if (!contrastScale) {
    return true;
  }
  const metric =
    contrastScale.metric === WCAG_METRIC ? WCAG_METRIC : DEFAULT_METRIC;
  const bases = contrastScale.bases || {};
  const hasPerSwatchBase = Object.keys(bases).length > 0;
  return (
    metric === DEFAULT_METRIC &&
    (contrastScale.base || CONTRAST_BASES.light.key) ===
      CONTRAST_BASES.light.key &&
    !hasPerSwatchBase &&
    Math.abs(
      (contrastScale.start ?? CONTRAST_DEFAULTS.start) - CONTRAST_DEFAULTS.start
    ) < CONTRAST_EPSILON &&
    Math.abs(
      (contrastScale.end ?? CONTRAST_DEFAULTS.end) - CONTRAST_DEFAULTS.end
    ) < CONTRAST_EPSILON &&
    Math.abs(
      (contrastScale.bias ?? CONTRAST_DEFAULTS.bias) - CONTRAST_DEFAULTS.bias
    ) < CONTRAST_EPSILON
  );
};

/**
 * Builds normalized slider specs for contrast controls based on active metric.
 * @param {object} contrastScale
 * @param {string} metric
 * @returns {{ start: object, end: object, bias: object }}
 */
export const buildContrastSliderSpecs = (contrastScale, metric) => {
  const key = metric === WCAG_METRIC ? WCAG_METRIC : DEFAULT_METRIC;
  return {
    start: resolveMetricSpec(
      contrastScale.start,
      CONTRAST_METRIC_RANGES.start[key]
    ),
    end: resolveMetricSpec(contrastScale.end, CONTRAST_METRIC_RANGES.end[key]),
    bias: resolveMetricSpec(contrastScale.bias, CONTRAST_METRIC_RANGES.bias),
  };
};
