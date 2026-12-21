/**
 * Palette Studio - HLC Sliders Component
 * OKLCH sliders for Hue (0..360°), Lightness (0..100%), and Chroma (0..dynamicMaxC)
 * with dynamic gradient tracks, drag-to-scrub labels, and micro-nudge stepping.
 */

import {
  clamp,
  findGamutCusp,
  gamutSafeInfo,
  maxGamutChroma,
  maxGamutChromaP3,
  mod,
  rgbToHex,
  rgbToOklch,
} from "../../../../entities/palette/index.js";
import { createScheduler } from "../../../../shared/lib/index.js";
import { setupScrubber } from "../../../../shared/ui/scrubber/index.js";
import { getSwatchEdgeColor } from "../../../../shared/ui/swatch-edge/index.js";

const DEFAULT_GAMUT_TARGET = "p3";
const DEFAULT_RGB = Object.freeze([0.5, 0.5, 0.5]);
const HUE_PERIOD = 360;
const MAX_CHROMA = 0.38;
const MIN_DYNAMIC_CHROMA = 0.12;
const CHROMA_SCALE = 1000;
const MAX_CHROMA_SCALED = Math.round(MAX_CHROMA * CHROMA_SCALE);
const CUSP_EPSILON = 0.002;
const GAMUT_SNAP_THRESHOLD = 0.003;
const GAMUT_SNAP_EPSILON = 0.0012;
const GAMUT_LIMIT_MAX_FRAC = 0.995;
const HUE_STOPS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360];
const LIGHTNESS_STOPS = [0.05, 0.25, 0.5, 0.75, 0.95];
const CHROMA_FRACTIONS = [0, 0.25, 0.5, 0.75, 1];
const SVG_NS = "http://www.w3.org/2000/svg";
const LENS_HEIGHT = 24;
const LENS_CENTER_Y = LENS_HEIGHT / 2;
const LENS_BAR_RADIUS = 4;
const LENS_BAR_INSET = 3;
const LENS_PEAK_RADIUS = 10;
const LENS_FILLET_RADIUS = 10;
const LENS_LERP_FACTOR = 0.32;
const LENS_EPSILON = 0.0004;

let nextLensGradId = 0;

const solveNeckGeometry = (availDx, r, b, maxF) => {
  const minDx = Math.sqrt(Math.max(0, r * r - b * b));
  if (availDx <= minDx) {
    return { active: false, f: 0, dx: minDx, txOff: minDx, tyOff: b };
  }
  const f = clamp(
    (availDx * availDx - (r * r - b * b)) / (2 * (r - b)),
    0,
    maxF
  );
  const d = r + f;
  const dy = b + f;
  const dx = Math.sqrt(Math.max(0, d * d - dy * dy));
  return {
    active: true,
    f,
    dx,
    txOff: dx * (r / d),
    tyOff: dy * (r / d),
  };
};

const computeLensGeometry = (width, pct) => {
  const r = LENS_PEAK_RADIUS;
  const b = LENS_BAR_RADIUS;
  const fMax = LENS_FILLET_RADIUS;
  const cy = LENS_CENTER_Y;
  const safeWidth = Math.max(r * 2 + 2, width);
  const cx = r + clamp(pct, 0, 1) * (safeWidth - r * 2);

  const barMinX = LENS_BAR_INSET + b;
  const barMaxX = safeWidth - LENS_BAR_INSET - b;

  const left = solveNeckGeometry(cx - barMinX, r, b, fMax);
  const right = solveNeckGeometry(barMaxX - cx, r, b, fMax);

  return {
    r,
    cy,
    cx,
    topBar: cy - b,
    botBar: cy + b,
    left,
    right,
    joinL: cx - left.dx,
    joinR: cx + right.dx,
    txL: cx - left.txOff,
    txR: cx + right.txOff,
    tyTopL: cy - left.tyOff,
    tyBotL: cy + left.tyOff,
    tyTopR: cy - right.tyOff,
    tyBotR: cy + right.tyOff,
  };
};

const pushTopLensCurve = (parts, g, moveToStart) => {
  const {
    r,
    cy,
    cx,
    topBar,
    left,
    right,
    joinL,
    joinR,
    txL,
    txR,
    tyTopL,
    tyTopR,
  } = g;
  if (moveToStart) {
    if (left.active) {
      if (left.f >= 0.05) {
        parts.push(
          `M ${joinL} ${topBar}`,
          `A ${left.f} ${left.f} 0 0 0 ${txL} ${tyTopL}`
        );
      } else {
        parts.push(`M ${txL} ${tyTopL}`);
      }
    } else {
      parts.push(`M ${cx - r} ${cy}`, `A ${r} ${r} 0 0 1 ${txL} ${tyTopL}`);
    }
  } else {
    parts.push(`A ${r} ${r} 0 0 1 ${txL} ${tyTopL}`);
  }

  parts.push(
    `A ${r} ${r} 0 0 1 ${cx} ${cy - r}`,
    `A ${r} ${r} 0 0 1 ${txR} ${tyTopR}`
  );

  if (right.active) {
    if (right.f >= 0.05) {
      parts.push(`A ${right.f} ${right.f} 0 0 0 ${joinR} ${topBar}`);
    }
  } else {
    parts.push(`A ${r} ${r} 0 0 1 ${cx + r} ${cy}`);
  }
};

const pushBottomLensCurve = (parts, g, moveToStart) => {
  const {
    r,
    cy,
    cx,
    botBar,
    left,
    right,
    joinL,
    joinR,
    txL,
    txR,
    tyBotL,
    tyBotR,
  } = g;
  if (moveToStart) {
    if (right.active) {
      if (right.f >= 0.05) {
        parts.push(
          `M ${joinR} ${botBar}`,
          `A ${right.f} ${right.f} 0 0 0 ${txR} ${tyBotR}`
        );
      } else {
        parts.push(`M ${txR} ${tyBotR}`);
      }
    } else {
      parts.push(`M ${cx + r} ${cy}`, `A ${r} ${r} 0 0 1 ${txR} ${tyBotR}`);
    }
  } else if (right.active && right.f >= 0.05) {
    parts.push(`A ${right.f} ${right.f} 0 0 0 ${txR} ${tyBotR}`);
  } else if (!right.active) {
    parts.push(`A ${r} ${r} 0 0 1 ${txR} ${tyBotR}`);
  }

  parts.push(
    `A ${r} ${r} 0 0 1 ${cx} ${cy + r}`,
    `A ${r} ${r} 0 0 1 ${txL} ${tyBotL}`
  );

  if (left.active) {
    if (left.f >= 0.05) {
      parts.push(`A ${left.f} ${left.f} 0 0 0 ${joinL} ${botBar}`);
    }
  } else {
    parts.push(`A ${r} ${r} 0 0 1 ${cx - r} ${cy}`);
  }
};

const buildLensPath = (g) => {
  const {
    topBar,
    botBar,
    left,
    right,
    joinL,
    joinR,
    txL,
    tyTopL,
    txR,
    tyBotR,
  } = g;
  const parts = [];
  pushTopLensCurve(parts, g, true);
  if (right.active) {
    parts.push(right.f >= 0.05 ? `L ${joinR} ${botBar}` : `L ${txR} ${tyBotR}`);
  }
  pushBottomLensCurve(parts, g, false);
  if (left.active) {
    parts.push(left.f >= 0.05 ? `L ${joinL} ${topBar}` : `L ${txL} ${tyTopL}`);
  }
  parts.push("Z");
  return parts.join(" ");
};

const buildLensStrokePath = (g) => {
  const parts = [];
  if (!g.left.active && g.right.active) {
    pushBottomLensCurve(parts, g, true);
    pushTopLensCurve(parts, g, false);
    return parts.join(" ");
  }
  pushTopLensCurve(parts, g, true);
  pushBottomLensCurve(parts, g, g.right.active);
  return parts.join(" ");
};

const createLensTrack = (sliderEl) => {
  const wrap = sliderEl?.closest?.(".slider-track-wrap");
  if (!wrap) {
    return null;
  }

  const existingSvg = wrap.querySelector(".slider-lens-svg");
  if (existingSvg) {
    existingSvg.remove();
  }

  nextLensGradId += 1;
  const gradId = `hlc-lens-grad-${nextLensGradId}`;
  const shapeId = `hlc-lens-shape-${nextLensGradId}`;
  const leftClipId = `hlc-lens-left-${nextLensGradId}`;
  const rightClipId = `hlc-lens-right-${nextLensGradId}`;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "slider-lens-svg");
  svg.setAttribute("height", String(LENS_HEIGHT));
  svg.setAttribute("shape-rendering", "geometricPrecision");

  const defs = document.createElementNS(SVG_NS, "defs");
  const linearGrad = document.createElementNS(SVG_NS, "linearGradient");
  linearGrad.setAttribute("id", gradId);
  linearGrad.setAttribute("gradientUnits", "userSpaceOnUse");
  linearGrad.setAttribute("x1", "0");
  linearGrad.setAttribute("y1", "0");
  linearGrad.setAttribute("x2", "240");
  linearGrad.setAttribute("y2", "0");
  defs.appendChild(linearGrad);

  const leftClip = document.createElementNS(SVG_NS, "clipPath");
  leftClip.setAttribute("id", leftClipId);
  const leftClipRect = document.createElementNS(SVG_NS, "rect");
  leftClipRect.setAttribute("x", "0");
  leftClipRect.setAttribute("y", "0");
  leftClipRect.setAttribute("height", String(LENS_HEIGHT));
  leftClip.appendChild(leftClipRect);
  defs.appendChild(leftClip);

  const rightClip = document.createElementNS(SVG_NS, "clipPath");
  rightClip.setAttribute("id", rightClipId);
  const rightClipRect = document.createElementNS(SVG_NS, "rect");
  rightClipRect.setAttribute("y", "0");
  rightClipRect.setAttribute("height", String(LENS_HEIGHT));
  rightClip.appendChild(rightClipRect);
  defs.appendChild(rightClip);

  const shapeGroup = document.createElementNS(SVG_NS, "g");
  shapeGroup.setAttribute("id", shapeId);

  const barEl = document.createElementNS(SVG_NS, "rect");
  barEl.setAttribute("class", "slider-lens-bar");
  barEl.setAttribute("x", String(LENS_BAR_INSET));
  barEl.setAttribute("y", String(LENS_CENTER_Y - LENS_BAR_RADIUS));
  barEl.setAttribute("height", String(LENS_BAR_RADIUS * 2));
  barEl.setAttribute("rx", String(LENS_BAR_RADIUS));
  barEl.setAttribute("fill", `url(#${gradId})`);

  const pathEl = document.createElementNS(SVG_NS, "path");
  pathEl.setAttribute("class", "slider-lens-body");
  pathEl.setAttribute("fill", `url(#${gradId})`);

  const outlineEl = document.createElementNS(SVG_NS, "path");
  outlineEl.setAttribute("class", "slider-lens-outline");

  shapeGroup.appendChild(barEl);
  shapeGroup.appendChild(pathEl);
  shapeGroup.appendChild(outlineEl);
  defs.appendChild(shapeGroup);

  const inGamutUse = document.createElementNS(SVG_NS, "use");
  inGamutUse.setAttribute("href", `#${shapeId}`);
  inGamutUse.setAttribute("clip-path", `url(#${leftClipId})`);

  const outGamutGroup = document.createElementNS(SVG_NS, "g");
  outGamutGroup.setAttribute("class", "slider-lens-ootg-group");
  outGamutGroup.setAttribute("clip-path", `url(#${rightClipId})`);
  outGamutGroup.setAttribute("display", "none");
  const outGamutUse = document.createElementNS(SVG_NS, "use");
  outGamutUse.setAttribute("href", `#${shapeId}`);
  outGamutGroup.appendChild(outGamutUse);

  svg.appendChild(defs);
  svg.appendChild(inGamutUse);
  svg.appendChild(outGamutGroup);
  wrap.insertBefore(svg, sliderEl);

  let lastWidth = Math.round(wrap.getBoundingClientRect().width) || 240;
  let gamutLimitFrac = 1;

  const readTargetPct = () => {
    const min = Number.parseFloat(sliderEl.min) || 0;
    const max = Number.parseFloat(sliderEl.max) || 1;
    const val = Number.parseFloat(sliderEl.value) || 0;
    return max > min ? clamp((val - min) / (max - min), 0, 1) : 0;
  };

  let displayPct = readTargetPct();
  let targetPct = displayPct;
  let isPointerDragging = false;
  let rafId = 0;

  const syncGamutLimitOverlay = (intWidth) => {
    if (gamutLimitFrac >= GAMUT_LIMIT_MAX_FRAC) {
      leftClipRect.setAttribute("width", String(intWidth));
      outGamutGroup.setAttribute("display", "none");
      return;
    }
    const limitX =
      LENS_PEAK_RADIUS +
      clamp(gamutLimitFrac, 0, 1) * (intWidth - LENS_PEAK_RADIUS * 2);
    leftClipRect.setAttribute("width", String(Math.max(0, limitX)));
    rightClipRect.setAttribute("x", String(limitX));
    rightClipRect.setAttribute("width", String(Math.max(0, intWidth - limitX)));
    outGamutGroup.removeAttribute("display");
  };

  const drawFrame = (pct) => {
    const intWidth = Math.max(LENS_PEAK_RADIUS * 2 + 2, Math.round(lastWidth));
    const geom = computeLensGeometry(intWidth, pct);
    svg.setAttribute("width", String(intWidth));
    svg.setAttribute("viewBox", `0 0 ${intWidth} ${LENS_HEIGHT}`);
    linearGrad.setAttribute("x2", String(intWidth));
    barEl.setAttribute(
      "width",
      String(Math.max(0, intWidth - LENS_BAR_INSET * 2))
    );
    pathEl.setAttribute("d", buildLensPath(geom));
    outlineEl.setAttribute("d", buildLensStrokePath(geom));
    syncGamutLimitOverlay(intWidth);
  };

  const stopAnim = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const stepAnim = () => {
    rafId = 0;
    const diff = targetPct - displayPct;
    if (Math.abs(diff) <= LENS_EPSILON) {
      displayPct = targetPct;
      drawFrame(displayPct);
      return;
    }
    displayPct += diff * LENS_LERP_FACTOR;
    drawFrame(displayPct);
    rafId = requestAnimationFrame(stepAnim);
  };

  const updateGeometry = (immediate = false, smoothSnap = false) => {
    targetPct = readTargetPct();
    if (immediate || (isPointerDragging && !smoothSnap)) {
      stopAnim();
      displayPct = targetPct;
      drawFrame(displayPct);
      return;
    }
    if (Math.abs(targetPct - displayPct) <= LENS_EPSILON) {
      stopAnim();
      displayPct = targetPct;
      drawFrame(displayPct);
      return;
    }
    if (!rafId) {
      rafId = requestAnimationFrame(stepAnim);
    }
  };

  const pointerAbort = new AbortController();
  const endPointerDrag = () => {
    isPointerDragging = false;
  };
  sliderEl.addEventListener(
    "pointerdown",
    () => {
      isPointerDragging = true;
    },
    { signal: pointerAbort.signal }
  );
  window.addEventListener("pointerup", endPointerDrag, {
    signal: pointerAbort.signal,
  });
  window.addEventListener("pointercancel", endPointerDrag, {
    signal: pointerAbort.signal,
  });

  const setStops = (colors) => {
    const count = colors.length;
    if (count === 0) {
      return;
    }
    while (linearGrad.children.length > count) {
      linearGrad.lastChild.remove();
    }
    for (const [idx, color] of colors.entries()) {
      let stop = linearGrad.children[idx];
      if (!stop) {
        stop = document.createElementNS(SVG_NS, "stop");
        linearGrad.appendChild(stop);
      }
      const offset = count > 1 ? (idx / (count - 1)) * 100 : 0;
      stop.setAttribute("offset", `${offset}%`);
      stop.setAttribute("stop-color", color);
    }
  };

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect?.width;
          if (width && width > 0) {
            const rounded = Math.round(width);
            if (rounded !== lastWidth) {
              lastWidth = rounded;
              updateGeometry(true);
            }
          }
        })
      : null;

  resizeObserver?.observe(wrap);
  updateGeometry(true);

  const setGamutLimit = (frac) => {
    gamutLimitFrac = clamp(Number.isFinite(frac) ? frac : 1, 0, 1);
    const intWidth = Math.max(LENS_PEAK_RADIUS * 2 + 2, Math.round(lastWidth));
    syncGamutLimitOverlay(intWidth);
  };

  return {
    updateGeometry,
    setStops,
    setGamutLimit,
    destroy() {
      stopAnim();
      pointerAbort.abort();
      resizeObserver?.disconnect();
      svg.remove();
    },
  };
};

const normalizeRgb = (rgb) =>
  Array.isArray(rgb) && rgb.length === 3 ? rgb : DEFAULT_RGB;

const parseFiniteOr = (raw, fallback) => {
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const syncChromaGamutStatus = (sliderChroma, { isAtLimit, isOutOfGamut }) => {
  const chromaRow = sliderChroma.closest(".card-slider-row");
  const chromaHeader = chromaRow?.querySelector(".card-slider-header");
  const gamutStatusEl = chromaRow?.querySelector(".gamut-status");
  chromaHeader?.classList.toggle("is-at-gamut-limit", isAtLimit);
  chromaHeader?.classList.toggle("is-out-of-gamut", isOutOfGamut);

  let statusText = "";
  let headerTitle = "";
  if (isOutOfGamut) {
    statusText = "(Shifts Lightness)";
    headerTitle =
      "Lightness shifts toward gamut peak; returning Chroma restores it";
  } else if (isAtLimit) {
    statusText = "(Gamut peak)";
    headerTitle =
      "Maximum chroma at current Lightness. Drag further to shift Lightness";
  }

  if (chromaHeader) {
    chromaHeader.title = headerTitle;
  }
  if (gamutStatusEl) {
    gamutStatusEl.textContent = statusText;
  }
};

/**
 * Updates dynamic OKLCH gradient backgrounds across Hue, Lightness, and Chroma slider tracks.
 * @param {HTMLElement} cardEl - Parent container element.
 * @param {number} [curL=0.5] - Current OKLCH Lightness [0..1].
 * @param {number} [curC=0.15] - Current OKLCH Chroma [0..0.38].
 * @param {number} [curH=0] - Current OKLCH Hue angle [0..360).
 * @param {string} [gamutTarget='p3'] - Color gamut target ('p3' | 'srgb').
 */
const updateSliderGradients = (
  cardEl,
  curL = 0.5,
  curC = 0.15,
  curH = 0,
  gamutTarget = DEFAULT_GAMUT_TARGET,
  lenses = null
) => {
  if (!cardEl) {
    return;
  }
  const sliderHue = cardEl.querySelector(".slider-hue");
  const sliderLightness = cardEl.querySelector(".slider-lightness");
  const sliderChroma = cardEl.querySelector(".slider-chroma");
  if (!(sliderHue && sliderLightness && sliderChroma)) {
    return;
  }

  const safeL = clamp(Number.isFinite(curL) ? curL : 0.5, 0, 1);
  const safeC = clamp(Number.isFinite(curC) ? curC : 0.15, 0, MAX_CHROMA);
  const safeH = mod(Number.isFinite(curH) ? curH : 0, HUE_PERIOD);

  const cusp = findGamutCusp(safeH, gamutTarget);
  const maxCAtCurL =
    gamutTarget === DEFAULT_GAMUT_TARGET
      ? maxGamutChromaP3(safeL, safeH)
      : maxGamutChroma(safeL, safeH);
  const dynamicMaxC = Math.max(
    MIN_DYNAMIC_CHROMA,
    Math.min(MAX_CHROMA, Math.max(cusp.peakC, safeC))
  );
  sliderChroma.max = String(Math.ceil(dynamicMaxC * CHROMA_SCALE));

  const hueTrackC = Math.max(0.06, Math.min(safeC, 0.22));
  const hueTrackL = Math.max(0.3, Math.min(safeL, 0.8));
  const hStops = HUE_STOPS.map((h) => {
    const info = gamutSafeInfo(hueTrackL, hueTrackC, h, gamutTarget);
    return info.css || rgbToHex(info.rgb);
  });
  lenses?.h?.setStops(hStops);

  const lStops = LIGHTNESS_STOPS.map((stepL) => {
    const info = gamutSafeInfo(stepL, safeC, safeH, gamutTarget);
    return info.css || rgbToHex(info.rgb);
  });
  lenses?.l?.setStops(lStops);

  const cStops = CHROMA_FRACTIONS.map((frac) => {
    const stepC = frac * dynamicMaxC;
    let stepL = safeL;
    if (stepC > maxCAtCurL && cusp.peakC > maxCAtCurL + CUSP_EPSILON) {
      const pull = clamp(
        (stepC - maxCAtCurL) / (cusp.peakC - maxCAtCurL),
        0,
        1
      );
      stepL = safeL + (cusp.peakL - safeL) * pull;
    }
    const info = gamutSafeInfo(stepL, stepC, safeH, gamutTarget);
    return info.css || rgbToHex(info.rgb);
  });
  const curInfo = gamutSafeInfo(safeL, safeC, safeH, gamutTarget);
  const isAtLimit =
    dynamicMaxC > maxCAtCurL + CUSP_EPSILON &&
    Math.abs(safeC - maxCAtCurL) <= GAMUT_SNAP_EPSILON;
  const isOutOfGamut =
    dynamicMaxC > maxCAtCurL + CUSP_EPSILON &&
    safeC > maxCAtCurL + GAMUT_SNAP_EPSILON;

  const effectiveL = isOutOfGamut
    ? clamp(rgbToOklch(curInfo.rgb)[0], 0, 1)
    : safeL;
  if (document.activeElement !== sliderLightness) {
    sliderLightness.value = String(Math.round(effectiveL * 100));
  }
  const scrubL = cardEl.querySelector(".card-l-val");
  if (scrubL && document.activeElement !== sliderLightness) {
    scrubL.textContent = `${Math.round(effectiveL * 100)}%`;
  }

  lenses?.c?.setStops(cStops);
  lenses?.c?.setGamutLimit(dynamicMaxC > 0 ? maxCAtCurL / dynamicMaxC : 1);
  lenses?.h?.updateGeometry();
  lenses?.l?.updateGeometry();
  lenses?.c?.updateGeometry();

  syncChromaGamutStatus(sliderChroma, { isAtLimit, isOutOfGamut });

  cardEl.style.setProperty("--thumb-color", curInfo.css);
  cardEl.style.setProperty(
    "--thumb-edge-color",
    getSwatchEdgeColor(curInfo.rgb)
  );
};

/**
 * Initializes and binds HLC sliders within an existing container.
 * @param {HTMLElement} cardEl - Card or slider container element.
 * @param {Object} [options={}]
 * @param {number[]} [options.rgb=[0.5, 0.5, 0.5]] - Current RGB color [r, g, b].
 * @param {string} [options.gamut='p3'] - Gamut target ('p3' | 'srgb').
 * @param {(paramKey: "h" | "l" | "c", nextValue: number) => void} [options.onParamChange] - Callback on parameter value change.
 * @param {() => void} [options.onParamCommit] - Callback when user commits slider change.
 * @returns {{ update: Function, destroy: () => void } | null}
 */
export const setupCardSliders = (cardEl, options = {}) => {
  if (!cardEl) {
    return null;
  }

  const {
    rgb = DEFAULT_RGB,
    gamut = DEFAULT_GAMUT_TARGET,
    onParamChange,
    onParamCommit,
  } = options;

  let activeGamut = gamut;
  const abortController = new AbortController();
  const { signal } = abortController;

  let [curL, curC, curH] = rgbToOklch(normalizeRgb(rgb));

  const sliderHue = cardEl.querySelector(".slider-hue");
  const sliderLightness = cardEl.querySelector(".slider-lightness");
  const sliderChroma = cardEl.querySelector(".slider-chroma");

  const scrubH = cardEl.querySelector(".card-h-val");
  const scrubL = cardEl.querySelector(".card-l-val");
  const scrubC = cardEl.querySelector(".card-c-val");

  const lenses = {
    h: createLensTrack(sliderHue),
    l: createLensTrack(sliderLightness),
    c: createLensTrack(sliderChroma),
  };

  const syncSliderValue = (el, valStr, skipFocused) => {
    if (!el || (skipFocused && document.activeElement === el)) {
      return;
    }
    el.value = valStr;
  };

  const syncChannelUI = ({ skipFocused = false } = {}) => {
    const hRound = Math.round(mod(curH, HUE_PERIOD));
    const lRound = Math.round(clamp(curL) * 100);
    const cClamped = clamp(curC, 0, MAX_CHROMA);
    syncSliderValue(sliderHue, String(hRound), skipFocused);
    syncSliderValue(sliderLightness, String(lRound), skipFocused);
    syncSliderValue(
      sliderChroma,
      String(Math.round(cClamped * CHROMA_SCALE)),
      skipFocused
    );
    if (scrubH) {
      scrubH.textContent = `${hRound}°`;
    }
    if (scrubL) {
      scrubL.textContent = `${lRound}%`;
    }
    if (scrubC) {
      scrubC.textContent = cClamped.toFixed(3);
    }
  };

  syncChannelUI();
  updateSliderGradients(cardEl, curL, curC, curH, activeGamut, lenses);

  const scheduleTrackUpdate = createScheduler(() => {
    updateSliderGradients(cardEl, curL, curC, curH, activeGamut, lenses);
  });

  const handleCommit = () => {
    onParamCommit?.();
  };

  if (sliderHue) {
    sliderHue.addEventListener(
      "input",
      () => {
        curH = mod(parseFiniteOr(sliderHue.value, 0), HUE_PERIOD);
        if (scrubH) {
          scrubH.textContent = `${Math.round(curH)}°`;
        }
        lenses.h?.updateGeometry();
        scheduleTrackUpdate();
        onParamChange?.("h", curH);
      },
      { signal }
    );
    sliderHue.addEventListener("change", handleCommit, { signal });
  }

  if (sliderLightness) {
    sliderLightness.addEventListener(
      "input",
      () => {
        const lVal = parseFiniteOr(sliderLightness.value, 50);
        curL = clamp(lVal / 100, 0, 1);
        if (scrubL) {
          scrubL.textContent = `${Math.round(lVal)}%`;
        }
        lenses.l?.updateGeometry();
        scheduleTrackUpdate();
        onParamChange?.("l", lVal);
      },
      { signal }
    );
    sliderLightness.addEventListener("change", handleCommit, { signal });
  }

  if (sliderChroma) {
    sliderChroma.addEventListener(
      "input",
      () => {
        const rawC = parseFiniteOr(sliderChroma.value, 150) / CHROMA_SCALE;
        const maxAtL =
          activeGamut === DEFAULT_GAMUT_TARGET
            ? maxGamutChromaP3(curL, curH)
            : maxGamutChroma(curL, curH);
        const { peakC } = findGamutCusp(curH, activeGamut);
        const hasLimit = peakC > maxAtL + CUSP_EPSILON;
        const snappedC =
          hasLimit && Math.abs(rawC - maxAtL) <= GAMUT_SNAP_THRESHOLD
            ? maxAtL
            : rawC;
        const didSnap = snappedC !== rawC;
        curC = clamp(snappedC, 0, MAX_CHROMA);
        if (didSnap) {
          sliderChroma.value = String(Math.round(curC * CHROMA_SCALE));
        }
        if (scrubC) {
          scrubC.textContent = curC.toFixed(3);
        }
        lenses.c?.updateGeometry(false, didSnap);
        scheduleTrackUpdate();
        onParamChange?.("c", curC);
      },
      { signal }
    );
    sliderChroma.addEventListener("change", handleCommit, { signal });
  }

  const scrubberCleanups = [];

  if (scrubH && sliderHue) {
    scrubberCleanups.push(
      setupScrubber(scrubH, sliderHue, {
        min: 0,
        max: HUE_PERIOD,
        step: 0.8,
        parser: (str) => parseFiniteOr(str, 0),
        deltaFormatter: (d) => `${d > 0 ? "+" : ""}${Math.round(d)}°`,
        onCommit: handleCommit,
      })
    );
  }

  if (scrubL && sliderLightness) {
    scrubberCleanups.push(
      setupScrubber(scrubL, sliderLightness, {
        min: 0,
        max: 100,
        step: 0.4,
        parser: (str) => parseFiniteOr(str, 0),
        deltaFormatter: (d) => `${d > 0 ? "+" : ""}${Math.round(d)}%`,
        onCommit: handleCommit,
      })
    );
  }

  if (scrubC && sliderChroma) {
    scrubberCleanups.push(
      setupScrubber(scrubC, sliderChroma, {
        min: 0,
        max: MAX_CHROMA_SCALED,
        step: 0.4,
        parser: (str) => parseFiniteOr(str, 0) * CHROMA_SCALE,
        formatForInput: (v) => (v / CHROMA_SCALE).toFixed(3),
        parseFromInput: (str) => {
          const parsed = Number.parseFloat(str);
          return Number.isFinite(parsed) ? parsed * CHROMA_SCALE : Number.NaN;
        },
        deltaFormatter: (d) =>
          `${d > 0 ? "+" : ""}${(d / CHROMA_SCALE).toFixed(3)}`,
        onCommit: handleCommit,
      })
    );
  }

  const nudgeHandlers = {
    h: (direction) => {
      curH = mod(curH + direction, HUE_PERIOD);
      syncChannelUI();
      onParamChange?.("h", curH);
    },
    l: (direction) => {
      const nextLVal = clamp(Math.round(curL * 100) + direction, 0, 100);
      curL = nextLVal / 100;
      syncChannelUI();
      onParamChange?.("l", nextLVal);
    },
    c: (direction) => {
      curC = clamp(curC + direction / CHROMA_SCALE, 0, MAX_CHROMA);
      syncChannelUI();
      onParamChange?.("c", curC);
    },
  };

  cardEl.addEventListener(
    "click",
    (e) => {
      const btn = e.target?.closest?.(".parameter-nudge-btn");
      if (!btn) {
        return;
      }
      e.stopPropagation();
      const handler = nudgeHandlers[btn.dataset.nudge];
      handler?.(parseFiniteOr(btn.dataset.direction, 1));
      updateSliderGradients(cardEl, curL, curC, curH, activeGamut, lenses);
      onParamCommit?.();
    },
    { signal }
  );

  return {
    update(
      nextRgb,
      _nextLocks = null,
      nextGamut = activeGamut,
      overrideOklch = null
    ) {
      if (nextGamut) {
        activeGamut = nextGamut;
      }
      const [nl, nc, nh] =
        Array.isArray(overrideOklch) && overrideOklch.length === 3
          ? overrideOklch
          : rgbToOklch(normalizeRgb(nextRgb));
      curL = nl;
      curC = nc;
      curH = nh;
      syncChannelUI({ skipFocused: true });
      const isDraggingSlider =
        document.activeElement === sliderHue ||
        document.activeElement === sliderLightness ||
        document.activeElement === sliderChroma;
      if (!(isDraggingSlider && scheduleTrackUpdate.isPending())) {
        updateSliderGradients(cardEl, curL, curC, curH, activeGamut, lenses);
      }
    },
    destroy() {
      abortController.abort();
      scheduleTrackUpdate.cancel();
      lenses.h?.destroy();
      lenses.l?.destroy();
      lenses.c?.destroy();
      for (const cleanup of scrubberCleanups) {
        cleanup?.();
      }
    },
  };
};
