/**
 * Palette Studio - Card Tonal Scale Component
 * Renders adaptive tonal scale segments with HEX copying and
 * Alt+Click to adopt a tone as base using in-place DOM patching
 * and a delegated click listener.
 */

import {
  adoptToneAsBase,
  gamutSafeInfo,
  individualShades,
  readableText,
  rgbToHex,
  rgbToOklch,
} from "../../../../entities/palette/index.js";
import { clipboardService } from "../../../../shared/platform/index.js";
import { showToast } from "../../../../shared/ui/toast/index.js";

const DEFAULT_SCALE_FORMAT = "50-950";
const PERCENT_SCALE = 100;

const segmentDataMap = new WeakMap();

const stepCss = (rgb, gamut, fallbackHex) => {
  if (gamut === "p3") {
    const [l, c, h] = rgbToOklch(rgb);
    return gamutSafeInfo(l, c, h, "p3").css || fallbackHex;
  }
  return fallbackHex;
};

const createSegmentButton = () => {
  const seg = document.createElement("button");
  seg.type = "button";
  seg.className = "shade-segment";
  const label = document.createElement("span");
  seg.appendChild(label);
  return seg;
};

const syncSegmentCount = (wrap, targetCount) => {
  while (wrap.children.length > targetCount) {
    wrap.lastElementChild?.remove();
  }
  while (wrap.children.length < targetCount) {
    wrap.appendChild(createSegmentButton());
  }
  return wrap.children;
};

const formatLightnessPercent = (targetL) => {
  if (typeof targetL === "number" && Number.isFinite(targetL)) {
    return `${Math.round(targetL * PERCENT_SCALE)}%`;
  }
  return "n/a";
};

/**
 * Updates tonal scale segments in place.
 * @param {HTMLElement} cardEl - Card DOM element.
 * @param {Object} [options={}]
 * @param {number[]} options.rgb - Color RGB triplet.
 * @param {number} options.index - Swatch index.
 * @param {string} options.name - Color role label.
 * @param {string} [options.gamut='p3'] - Gamut profile.
 * @param {boolean} [options.unifiedTonalCurve=false] - Whether unified lightness curve is enabled.
 * @param {string} [options.tonalCurveMode] - Explicit tonal curve mode override.
 * @param {string} [options.tonalScaleFormat='50-950'] - Tonal scale step format.
 * @param {Object} [options.customTonalCurve] - Optional custom tonal curve config.
 */
export const updateCardTonal = (cardEl, options = {}) => {
  const {
    rgb,
    index,
    name,
    gamut = "p3",
    unifiedTonalCurve = false,
    tonalCurveMode,
    tonalScaleFormat = DEFAULT_SCALE_FORMAT,
    customTonalCurve,
  } = options;
  if (!(cardEl && rgb)) {
    return;
  }
  const shadesWrap = cardEl.querySelector(".shades-breakdown");
  if (!shadesWrap) {
    return;
  }

  const mode = tonalCurveMode ?? (unifiedTonalCurve ? "unified" : "adaptive");
  const shades = individualShades(rgb, gamut, {
    mode,
    format: tonalScaleFormat,
    customCurve: customTonalCurve,
  });

  const buttons = syncSegmentCount(shadesWrap, shades.length);

  for (const [i, step] of shades.entries()) {
    const seg = buttons[i];
    if (!seg) {
      continue;
    }
    const segHex = rgbToHex(step.rgb);
    const segCss = stepCss(step.rgb, gamut, segHex);
    const segText = readableText(step.rgb);
    const lightnessText = formatLightnessPercent(step.targetL);

    segmentDataMap.set(seg, {
      hex: segHex,
      step: step.step,
      name,
      index,
      rgb: step.rgb,
    });

    seg.setAttribute(
      "aria-label",
      `${name}-${step.step}: ${segHex} (Lightness ${lightnessText}). Click to copy HEX, Alt+Click to adopt as base color.`
    );
    seg.style.setProperty("--shade-seg-bg", segCss);
    seg.style.setProperty("--shade-seg-fg", segText);

    const label = seg.firstElementChild;
    if (label) {
      label.textContent = String(step.step);
    }
  }
};

/**
 * Initializes tonal scale section on a color card with a delegated click listener.
 * @param {HTMLElement} cardEl - Card DOM element.
 * @param {Object} [options={}]
 * @param {number[]} options.rgb - Color RGB triplet.
 * @param {number} options.index - Swatch index.
 * @param {string} options.name - Color role label.
 * @param {string} [options.gamut='p3'] - Gamut profile.
 * @param {boolean} [options.unifiedTonalCurve=false] - Whether unified lightness curve is enabled.
 * @param {string} [options.tonalCurveMode] - Explicit tonal curve mode override.
 * @param {string} [options.tonalScaleFormat='50-950'] - Tonal scale step format.
 * @param {Object} [options.customTonalCurve] - Optional custom tonal curve config.
 * @returns {{ destroy: () => void }|null} Component controller.
 */
export const initCardTonal = (cardEl, options = {}) => {
  if (!cardEl) {
    return null;
  }

  const shadesWrap = cardEl.querySelector(".shades-breakdown");
  const controller = new AbortController();

  if (shadesWrap) {
    shadesWrap.addEventListener(
      "click",
      async (e) => {
        const seg = e.target?.closest?.(".shade-segment");
        if (!seg) {
          return;
        }
        e.stopPropagation();
        const data = segmentDataMap.get(seg);
        if (!data) {
          return;
        }
        if (e.altKey) {
          const currentIndex = Number(cardEl.dataset?.index ?? data.index);
          if (!Number.isFinite(currentIndex)) {
            return;
          }
          adoptToneAsBase(currentIndex, data.rgb);
          showToast(`Adopted ${data.name}-${data.step} as base color!`);
          return;
        }
        const ok = await clipboardService.copy(data.hex);
        if (!ok) {
          showToast("Failed to copy tone HEX to clipboard", "error");
          return;
        }
        showToast(`${data.name}-${data.step} HEX (${data.hex}) copied!`);
      },
      { signal: controller.signal }
    );
  }

  updateCardTonal(cardEl, options);

  return {
    destroy() {
      controller.abort();
    },
  };
};
