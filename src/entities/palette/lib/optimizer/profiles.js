/**
 * Optimization context profiles, colorimetric pole constants, and hue-to-lightness curve.
 */

import { clamp, lerp, mod } from "../color/conversions.js";
import { findCusp } from "../gamut/boundaries.js";

export const WARM_POLE_H = 50;
export const COOL_POLE_H = 222;

export const CONTEXT_PROFILES = {
  free: {
    label: "Free",
    weights: {
      light: 0.2,
      harm: 0.24,
      chromaTemp: 0.16,
      a11y: 0.16,
      disc: 0.12,
      cvd: 0.2,
      cleanHk: 0.12,
    },
    a11yTarget: 60,
    dTarget: 0.105,
  },
  brand: {
    label: "Brand Identity",
    weights: {
      light: 0.22,
      harm: 0.28,
      chromaTemp: 0.18,
      a11y: 0.12,
      disc: 0.08,
      cvd: 0.2,
      cleanHk: 0.12,
    },
    a11yTarget: 60,
    dTarget: 0.105,
  },
  digital: {
    label: "Digital / UI",
    weights: {
      light: 0.2,
      harm: 0.16,
      chromaTemp: 0.12,
      a11y: 0.28,
      disc: 0.14,
      cvd: 0.5,
      cleanHk: 0.1,
    },
    a11yTarget: 65,
    dTarget: 0.11,
  },
  datavis: {
    label: "Data Visualization",
    weights: {
      light: 0.1,
      harm: 0.08,
      chromaTemp: 0.1,
      a11y: 0.18,
      disc: 0.4,
      cvd: 1.0,
      cleanHk: 0.14,
    },
    a11yTarget: 55,
    dTarget: 0.13,
  },
  editorial: {
    label: "Editorial",
    weights: {
      light: 0.26,
      harm: 0.26,
      chromaTemp: 0.2,
      a11y: 0.12,
      disc: 0.06,
      cvd: 0.1,
      cleanHk: 0.1,
    },
    a11yTarget: 60,
    dTarget: 0.095,
  },
  presentation: {
    label: "Presentation",
    weights: {
      light: 0.2,
      harm: 0.18,
      chromaTemp: 0.12,
      a11y: 0.24,
      disc: 0.18,
      cvd: 0.6,
      cleanHk: 0.08,
    },
    a11yTarget: 70,
    dTarget: 0.12,
  },
  print: {
    label: "Print",
    weights: {
      light: 0.22,
      harm: 0.22,
      chromaTemp: 0.16,
      a11y: 0.12,
      disc: 0.12,
      cvd: 0.2,
      cleanHk: 0.16,
    },
    a11yTarget: 55,
    dTarget: 0.105,
  },
};

export const gauss = (x, mu, sigma) => {
  const z = (x - mu) / Math.max(1e-6, sigma);
  return Math.exp(-0.5 * z * z);
};

const normalizeLightnessTune = (modeOrTune = 0) => {
  if (typeof modeOrTune === "number" && Number.isFinite(modeOrTune)) {
    return clamp(modeOrTune / 100, -1, 1);
  }
  if (modeOrTune === "light") {
    return 0.55;
  }
  if (modeOrTune === "dark") {
    return -0.55;
  }
  return 0;
};

/**
 * Computes optimal perceptual OKLab Lightness L for a hue without discrete threshold jumps.
 * Accepts either numeric lightnessTune [-100..100] or mode ("light"|"dark"|"balanced").
 * @param {number} h
 * @param {number|string} [modeOrTune=0]
 * @param {"srgb"|"p3"} [gamut="p3"]
 * @returns {number}
 */
export function optimalLightnessForHue(h, modeOrTune = 0, gamut = "p3") {
  const normH = mod(Number(h) || 0, 360);
  const rad = (normH * Math.PI) / 180;
  const a = Math.cos(rad);
  const b = Math.sin(rad);
  const cusp = findCusp(a, b);
  const cuspL = gamut === "p3" ? clamp(cusp.L * 0.98, 0.25, 0.94) : cusp.L;
  const perceptualBias = 0.57 + 0.14 * Math.sin(rad - 0.75);
  const baseTarget = cuspL * 0.62 + perceptualBias * 0.38;

  const tL = normalizeLightnessTune(modeOrTune);
  const target =
    tL >= 0
      ? lerp(baseTarget, Math.min(0.88, baseTarget + 0.16), tL)
      : lerp(baseTarget, Math.max(0.28, baseTarget - 0.18), -tL);

  return clamp(target, 0.26, 0.89);
}
