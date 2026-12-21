/**
 * Cached offscreen OKLCH gamut slice field and sRGB/P3 boundary curves.
 * Reuses shared OKLab -> linear sRGB and gamma transfer functions from entities/palette.
 */

import {
  clamp,
  findGamutCusp,
  linearToSrgb,
  maxGamutChroma,
  maxGamutChromaP3,
  oklabToLinearSrgb,
  toneHueShift,
} from "../../../entities/palette/index.js";

export const L_SAMPLES = 144;
const FIELD_SIZE = 128;
const DEFAULT_MAX_C = 0.35;
const FALLBACK_PEAK_C = 0.28;
const MIN_AXIS_MAX_C = 0.05;
const FIELD_BLEED_C = 0.02;
const AXIS_HEADROOM = 1.04;

const linearToSrgb255 = (v) => {
  if (v <= 0) {
    return 0;
  }
  if (v >= 1) {
    return 255;
  }
  return Math.round(clamp(linearToSrgb(v), 0, 1) * 255);
};

const computeBoundaryCuspPoint = (
  hue,
  gamut,
  maxChromaFn,
  anchorL,
  anchorC,
  hueDrift
) => {
  const cusp = findGamutCusp(hue, gamut);
  if (!(cusp && Number.isFinite(cusp.peakL))) {
    return null;
  }
  const hAtCusp =
    hue + toneHueShift(anchorL, hue, cusp.peakL, anchorC, hueDrift);
  return { l: cusp.peakL, c: maxChromaFn(cusp.peakL, hAtCusp) };
};

const sampleBoundary = (curve, l) => {
  const pos = clamp(l, 0, 1) * L_SAMPLES;
  const i0 = Math.min(L_SAMPLES - 1, Math.floor(pos));
  const t = pos - i0;
  return curve[i0] + (curve[i0 + 1] - curve[i0]) * t;
};

/**
 * Creates a reusable cache for the 2D OKLCH gamut field image and boundary curves.
 */
export const createGamutFieldCache = () => {
  const offscreen = document.createElement("canvas");
  offscreen.width = FIELD_SIZE;
  offscreen.height = FIELD_SIZE;
  const offCtx = offscreen.getContext("2d");
  const fieldImage = offCtx
    ? offCtx.createImageData(FIELD_SIZE, FIELD_SIZE)
    : null;

  const srgbBoundary = new Float32Array(L_SAMPLES + 1);
  const p3Boundary = new Float32Array(L_SAMPLES + 1);

  let cachedHueKey = "";
  let axisMaxC = DEFAULT_MAX_C;
  let srgbCuspPt = null;
  let p3CuspPt = null;

  const paintOffscreenField = (hue, anchorL, anchorC, hueDrift) => {
    if (!(offCtx && fieldImage)) {
      return;
    }
    const { data } = fieldImage;
    data.fill(0);
    const invSize = 1 / (FIELD_SIZE - 1);

    for (let px = 0; px < FIELD_SIZE; px += 1) {
      const l = 1 - px * invSize;
      const hAtL = hue + toneHueShift(anchorL, hue, l, anchorC, hueDrift);
      const rad = (hAtL * Math.PI) / 180;
      const cosH = Math.cos(rad);
      const sinH = Math.sin(rad);
      const maxP3 = sampleBoundary(p3Boundary, l);

      for (let py = 0; py < FIELD_SIZE; py += 1) {
        const c = (1 - py * invSize) * axisMaxC;
        if (c > maxP3 + FIELD_BLEED_C) {
          continue;
        }
        const sampleC = Math.min(c, maxP3);
        const [lr, lg, lb] = oklabToLinearSrgb(
          l,
          sampleC * cosH,
          sampleC * sinH
        );
        const idx = (py * FIELD_SIZE + px) * 4;
        data[idx] = linearToSrgb255(lr);
        data[idx + 1] = linearToSrgb255(lg);
        data[idx + 2] = linearToSrgb255(lb);
        data[idx + 3] = 255;
      }
    }

    offCtx.putImageData(fieldImage, 0, 0);
  };

  return {
    ensure(hue, anchorL, anchorC, hueDrift = 1) {
      const hueKey = `${Math.round(hue * 10)}|${Math.round(anchorL * 50)}|${Math.round(anchorC * 100)}|${Math.round(hueDrift * 100)}`;
      if (hueKey === cachedHueKey) {
        return;
      }
      cachedHueKey = hueKey;

      p3CuspPt = computeBoundaryCuspPoint(
        hue,
        "p3",
        maxGamutChromaP3,
        anchorL,
        anchorC,
        hueDrift
      );
      srgbCuspPt = computeBoundaryCuspPoint(
        hue,
        "srgb",
        maxGamutChroma,
        anchorL,
        anchorC,
        hueDrift
      );
      let peakC = p3CuspPt?.c || FALLBACK_PEAK_C;

      for (let i = 0; i <= L_SAMPLES; i += 1) {
        const l = i / L_SAMPLES;
        const hAtL = hue + toneHueShift(anchorL, hue, l, anchorC, hueDrift);
        srgbBoundary[i] = maxGamutChroma(l, hAtL);
        const p3C = maxGamutChromaP3(l, hAtL);
        p3Boundary[i] = p3C;
        if (p3C > peakC) {
          peakC = p3C;
        }
      }
      axisMaxC = Math.max(MIN_AXIS_MAX_C, peakC * AXIS_HEADROOM);
      paintOffscreenField(hue, anchorL, anchorC, hueDrift);
    },
    get offscreen() {
      return offscreen;
    },
    get axisMaxC() {
      return axisMaxC;
    },
    get srgbBoundary() {
      return srgbBoundary;
    },
    get p3Boundary() {
      return p3Boundary;
    },
    get srgbCuspPt() {
      return srgbCuspPt;
    },
    get p3CuspPt() {
      return p3CuspPt;
    },
  };
};
