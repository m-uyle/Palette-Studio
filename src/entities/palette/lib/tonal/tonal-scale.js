/**
 * Tonal Curves & Scales
 * Adaptive, unified, custom, and contrast-solved tonal scales around an anchor color.
 */

import {
  clamp,
  cloneColor,
  lerp,
  rgbToOklch,
  toe,
  toeInv,
} from "../color/conversions.js";
import {
  buildContrastCurveTargets,
  solveContrastScale,
} from "./contrast-solver.js";
import { getHighHueShiftedTone } from "./hue-shift.js";
import { resolveTonalFormat } from "./tonal-formats.js";

const MIN_LR = 0.02;
const MAX_LR = 0.995;
const LR_MID_PIVOT = 0.56;
const TOP_LR_STEP = 0.025;
const TOP_LR_MIN_STEP = 0.014;
const BOT_LR_STEP = 0.025;
const BOT_LR_MIN_STEP = 0.014;
const MIN_REF_SPAN = 0.001;

const CHROMA_BOOST_BASE_THRESHOLD = 0.025;
const CHROMA_BOOST_MIN = 1.15;
const CHROMA_BOOST_MAX = 1.85;
const CHROMA_BOOST_SLOPE = 14;
const ANCHOR_ENV_FLOOR = 0.42;
const REL_CHROMA_MIN = 0.18;

const UNIFIED_ACHROMATIC_CHROMA = 0.004;
const UNIFIED_MIN_CHROMA = 0.012;

const LIGHT_SPAN_MIN = 0.6;
const LIGHT_SPAN_MAX = 1.4;
const CHROMA_BELL_MIN = 0.4;
const CHROMA_BELL_MAX = 1.6;
const HUE_DRIFT_MIN = 0;
const HUE_DRIFT_MAX = 2;
const CUSTOM_ENV_MIN = 0.05;
const CUSTOM_ENV_MAX = 1.5;

const DEFAULT_BG_RGB = [1, 1, 1];

const isValidRgb = (rgb) =>
  Array.isArray(rgb) &&
  rgb.length >= 3 &&
  Number.isFinite(rgb[0]) &&
  Number.isFinite(rgb[1]) &&
  Number.isFinite(rgb[2]);

const parseFiniteNumber = (value, fallback) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const findClosestIndex = (items, getValue, target, fallbackIdx = 0) => {
  let closestIdx = fallbackIdx;
  let minDiff = Number.POSITIVE_INFINITY;
  for (let i = 0; i < items.length; i += 1) {
    const diff = Math.abs(getValue(items[i]) - target);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  return closestIdx;
};

const solveContrastModeShades = (rgb, formatDef, opts, targetGamut) => {
  const [baseL] = rgbToOklch(rgb);
  const cs = opts.contrastScale || {};
  const metric = cs.metric === "wcag" ? "wcag" : "apca";
  const bgRgb = isValidRgb(cs.bgRgb) ? cs.bgRgb : DEFAULT_BG_RGB;
  const targets = buildContrastCurveTargets(metric, formatDef.steps, cs);
  const solved = solveContrastScale(rgb, bgRgb, targets, {
    metric,
    targetGamut,
  });
  const bestIdx = findClosestIndex(solved, (s) => s.l, baseL, 0);

  return solved.map((s, idx) => ({
    step: s.step,
    rgb: s.rgb,
    isAnchor: idx === bestIdx,
    targetL: s.l,
    unified: false,
    actualContrast: s.actualContrast,
    reachable: s.reachable,
  }));
};

const computeAdaptiveTonalShades = (
  rgb,
  { steps, refLr, stepEnvelope },
  { l, c, h, lLr, closestIdx, chromaBell, hueDrift, targetGamut }
) => {
  const lastIdx = steps.length - 1;
  const anchorIdx = closestIdx;
  const [topAnchorLr] = refLr;
  const botAnchorLr = refLr[lastIdx];
  const topLr =
    anchorIdx === 0
      ? lLr
      : clamp(
          Math.max(topAnchorLr, lLr + anchorIdx * TOP_LR_STEP),
          Math.min(MAX_LR, lLr + anchorIdx * TOP_LR_MIN_STEP),
          MAX_LR
        );
  const botLr =
    anchorIdx === lastIdx
      ? lLr
      : clamp(
          Math.min(botAnchorLr, lLr - (lastIdx - anchorIdx) * BOT_LR_STEP),
          MIN_LR,
          Math.max(MIN_LR, lLr - (lastIdx - anchorIdx) * BOT_LR_MIN_STEP)
        );

  const anchorEnv = stepEnvelope[anchorIdx];
  const maxMidtoneBoost =
    c < CHROMA_BOOST_BASE_THRESHOLD
      ? CHROMA_BOOST_MIN
      : clamp(
          1 + (c - CHROMA_BOOST_BASE_THRESHOLD) * CHROMA_BOOST_SLOPE,
          CHROMA_BOOST_MIN,
          CHROMA_BOOST_MAX
        );

  return steps.map((step, index) => {
    if (index === anchorIdx) {
      return {
        step,
        rgb: cloneColor(rgb),
        isAnchor: true,
        targetL: l,
        unified: false,
      };
    }

    let targetLr = lLr;
    if (index < anchorIdx) {
      const refSpan = refLr[0] - refLr[anchorIdx];
      const t =
        refSpan > MIN_REF_SPAN
          ? (refLr[index] - refLr[anchorIdx]) / refSpan
          : (anchorIdx - index) / anchorIdx;
      targetLr = lerp(lLr, topLr, clamp(t, 0, 1));
    } else {
      const refSpan = refLr[anchorIdx] - refLr[lastIdx];
      const t =
        refSpan > MIN_REF_SPAN
          ? (refLr[anchorIdx] - refLr[index]) / refSpan
          : (index - anchorIdx) / (lastIdx - anchorIdx);
      targetLr = lerp(lLr, botLr, clamp(t, 0, 1));
    }
    const targetL = toeInv(targetLr);

    const relChroma = clamp(
      (stepEnvelope[index] / Math.max(ANCHOR_ENV_FLOOR, anchorEnv)) *
        chromaBell,
      REL_CHROMA_MIN,
      maxMidtoneBoost * Math.max(1, chromaBell)
    );
    const stepC = c * relChroma;
    return {
      step,
      rgb: getHighHueShiftedTone(l, stepC, h, targetL, targetGamut, hueDrift),
      isAnchor: false,
      targetL,
      unified: false,
    };
  });
};

const buildUnifiedTonalShades = (
  { steps, refLr, stepEnvelope },
  { l, c, h, closestIdx, targetGamut, hueDrift }
) =>
  steps.map((step, index) => {
    const targetL = toeInv(refLr[index]);
    const minChroma = Math.min(c, UNIFIED_MIN_CHROMA);
    const stepC =
      c < UNIFIED_ACHROMATIC_CHROMA
        ? 0
        : Math.max(minChroma, c * stepEnvelope[index]);
    return {
      step,
      rgb: getHighHueShiftedTone(l, stepC, h, targetL, targetGamut, hueDrift),
      isAnchor: index === closestIdx,
      targetL,
      unified: true,
    };
  });

const resolveTonalOptions = (optionsOrUnified) => {
  const opts =
    typeof optionsOrUnified === "object" && optionsOrUnified !== null
      ? optionsOrUnified
      : { mode: optionsOrUnified ? "unified" : "adaptive" };
  const mode =
    opts.mode === "unified" ||
    opts.mode === "custom" ||
    opts.mode === "contrast"
      ? opts.mode
      : "adaptive";
  const formatDef = resolveTonalFormat(opts.format);
  const custom =
    opts.customCurve && typeof opts.customCurve === "object"
      ? opts.customCurve
      : {};
  const isCustom = mode === "custom";
  return {
    opts,
    mode,
    formatDef,
    lightSpan: isCustom
      ? clamp(
          parseFiniteNumber(custom.lightSpan, 1),
          LIGHT_SPAN_MIN,
          LIGHT_SPAN_MAX
        )
      : 1,
    chromaBell: isCustom
      ? clamp(
          parseFiniteNumber(custom.chromaBell, 1),
          CHROMA_BELL_MIN,
          CHROMA_BELL_MAX
        )
      : 1,
    hueDrift: isCustom
      ? clamp(
          parseFiniteNumber(custom.hueDrift, 1),
          HUE_DRIFT_MIN,
          HUE_DRIFT_MAX
        )
      : 1,
  };
};

/**
 * Generates a tonal scale around an anchor color.
 * Supports adaptive, unified, custom, and contrast modes across 50-950, 100-900, Radix 1-12, and MD3 0-100 formats.
 * @param {number[]} rgb - Base color sRGB [0..1]
 * @param {"srgb"|"p3"} [targetGamut="p3"]
 * @param {boolean|{ mode?: string, format?: string, customCurve?: Object, contrastScale?: Object }} [optionsOrUnified=false]
 * @returns {Array<{ step: string, rgb: number[], isAnchor: boolean, targetL: number, unified: boolean }>}
 */
export const individualShades = (
  rgb,
  targetGamut = "p3",
  optionsOrUnified = false
) => {
  if (!isValidRgb(rgb)) {
    return [];
  }

  const { opts, mode, formatDef, lightSpan, chromaBell, hueDrift } =
    resolveTonalOptions(optionsOrUnified);

  if (mode === "contrast") {
    return solveContrastModeShades(rgb, formatDef, opts, targetGamut);
  }

  const [l, c, h] = rgbToOklch(rgb);
  const { steps, refLr: baseRefLr, stepEnvelope: baseEnv } = formatDef;
  const lLr = toe(l);
  const refLr =
    lightSpan === 1
      ? baseRefLr
      : baseRefLr.map((val) =>
          clamp(LR_MID_PIVOT + (val - LR_MID_PIVOT) * lightSpan, MIN_LR, MAX_LR)
        );
  const stepEnvelope =
    chromaBell === 1
      ? baseEnv
      : baseEnv.map((val) =>
          clamp(val * chromaBell, CUSTOM_ENV_MIN, CUSTOM_ENV_MAX)
        );

  const closestIdx = findClosestIndex(
    refLr,
    (val) => val,
    lLr,
    Math.floor(steps.length / 2)
  );

  if (mode === "unified") {
    return buildUnifiedTonalShades(
      { steps, refLr, stepEnvelope },
      { l, c, h, closestIdx, targetGamut, hueDrift }
    );
  }

  return computeAdaptiveTonalShades(
    rgb,
    { steps, refLr, stepEnvelope },
    { l, c, h, lLr, closestIdx, chromaBell, hueDrift, targetGamut }
  );
};
