/**
 * Palette Studio - Bipolar Range Slider Primitive
 * Wires a native bipolar range slider with drag-to-scrub badge,
 * optional pill polar fill visualization, and nudge buttons.
 */

import { defaultScrubParser, setupScrubber } from "../scrubber/scrubber.js";

const formatSliderValue = (val, unit = "%", bipolar = true, step = 1) => {
  const isFractional =
    Number.isFinite(step) && step > 0 && !Number.isInteger(step);
  const formattedNum = isFractional
    ? Number(val.toFixed((String(step).split(".")[1] || "").length))
    : Math.round(val);
  const sign = bipolar && formattedNum > 0 ? "+" : "";
  return `${sign}${formattedNum}${unit}`;
};

const clampDefault = (min, max) => Math.min(max, Math.max(min, 0));

const clampNumber = (val, min, max) => {
  const num = Number(val);
  if (!Number.isFinite(num)) {
    return clampDefault(min, max);
  }
  return Math.min(max, Math.max(min, num));
};

const parseFiniteAttr = (raw, fallback) => {
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const updatePolarState = (polarEl, val, min, max, step) => {
  if (!polarEl) {
    return;
  }

  const clamped = clampNumber(val, min, max);
  const centerThreshold = Math.max(1e-6, Math.abs(step) / 2);

  if (Math.abs(clamped) < centerThreshold) {
    polarEl.style.removeProperty("--polar-clip-l");
    polarEl.style.removeProperty("--polar-clip-r");
    polarEl.dataset.polarState = "center";
    return;
  }

  if (clamped < 0) {
    const negSpan = Math.abs(Math.min(0, min));
    const pct =
      negSpan > 0 ? Math.min(50, (Math.abs(clamped) / negSpan) * 50) : 0;
    polarEl.style.setProperty("--polar-clip-l", `${50 - pct}%`);
    polarEl.style.setProperty("--polar-clip-r", "50%");
    polarEl.dataset.polarState = "negative";
    return;
  }

  const posSpan = Math.max(0, max);
  const pct = posSpan > 0 ? Math.min(50, (clamped / posSpan) * 50) : 0;
  polarEl.style.setProperty("--polar-clip-l", "50%");
  polarEl.style.setProperty("--polar-clip-r", `${50 - pct}%`);
  polarEl.dataset.polarState = "positive";
};

/**
 * Sets up a bipolar range slider with scrubber, optional polar fill, and nudge button support.
 * Explicit `min`, `max`, and `step` options are synced to the underlying `<input type="range">`,
 * and formatted values are mirrored to `aria-valuetext`.
 *
 * @param {HTMLElement} container - Container element holding an input[type="range"] and optional value badge / polar slider.
 * @param {Object} [options={}]
 * @param {number} [options.min] - Minimum value (defaults to input `min` attribute or -100).
 * @param {number} [options.max] - Maximum value (defaults to input `max` attribute or 100).
 * @param {number} [options.step] - Step increment (defaults to input `step` attribute or 1).
 * @param {string} [options.unit='%']
 * @param {boolean} [options.bipolar=true]
 * @param {Function} [options.formatter]
 * @param {Function} [options.parser]
 * @param {((val: number) => void)|null} [options.onInput=null]
 * @param {((val: number) => void)|null} [options.onCommit=null]
 * @returns {{ element: HTMLElement, slider: HTMLInputElement, valueBadge: HTMLElement|null, getValue: () => number, setValue: (val: number, triggerEvent?: boolean) => void, destroy: () => void }|null}
 */
export const setupBipolarSlider = (container, options = {}) => {
  if (!container) {
    return null;
  }

  const slider =
    container.querySelector('input[type="range"]') ||
    (container.tagName === "INPUT" && container.type === "range"
      ? container
      : null);

  if (!slider) {
    return null;
  }

  const rawMin =
    options.min !== undefined && Number.isFinite(options.min)
      ? options.min
      : parseFiniteAttr(slider.min, -100);
  const rawMax =
    options.max !== undefined && Number.isFinite(options.max)
      ? options.max
      : parseFiniteAttr(slider.max, 100);
  const min = Math.min(rawMin, rawMax);
  const max = Math.max(rawMin, rawMax);
  const step =
    options.step !== undefined &&
    Number.isFinite(options.step) &&
    options.step > 0
      ? options.step
      : parseFiniteAttr(slider.step, 1);

  if (options.min !== undefined || rawMin > rawMax) {
    slider.min = String(min);
  }
  if (options.max !== undefined || rawMin > rawMax) {
    slider.max = String(max);
  }
  if (options.step !== undefined) {
    slider.step = String(step);
  }

  const {
    unit = "%",
    bipolar = true,
    onInput = null,
    onCommit = null,
  } = options;

  const formatter =
    typeof options.formatter === "function"
      ? options.formatter
      : (v) => formatSliderValue(v, unit, bipolar, step);

  const parser =
    typeof options.parser === "function" ? options.parser : defaultScrubParser;

  const valueBadge = container.querySelector(
    ".polar-slider-val, .scrub-target"
  );

  const abortController = new AbortController();
  const { signal } = abortController;

  const parseVal = () => {
    const parsed = Number.parseFloat(slider.value);
    return Number.isFinite(parsed) ? parsed : clampDefault(min, max);
  };

  const polarEl = container.querySelector(".polar-slider");

  const syncBadge = (val) => {
    const formatted = formatter(val);
    if (valueBadge) {
      valueBadge.textContent = formatted;
    }
    slider.setAttribute("aria-valuetext", formatted);
    updatePolarState(polarEl, val, min, max, step);
  };

  slider.addEventListener(
    "input",
    () => {
      const val = parseVal();
      syncBadge(val);
      onInput?.(val);
    },
    { signal }
  );

  slider.addEventListener(
    "change",
    () => {
      const val = parseVal();
      syncBadge(val);
      onCommit?.(val);
    },
    { signal }
  );

  if (polarEl) {
    polarEl.addEventListener(
      "click",
      (e) => {
        if (!(e.target instanceof Element)) {
          return;
        }
        const nudgeBtn = e.target.closest(".polar-slider-nudge");
        if (!nudgeBtn || slider.disabled) {
          return;
        }
        e.stopPropagation();
        const dir = Number.parseFloat(nudgeBtn.dataset.polarDir);
        if (!Number.isFinite(dir) || dir === 0) {
          return;
        }
        const delta = dir * step * (e.shiftKey ? 10 : 1);
        const nextVal = clampNumber(parseVal() + delta, min, max);
        slider.value = String(nextVal);
        syncBadge(nextVal);
        onInput?.(nextVal);
        onCommit?.(nextVal);
      },
      { signal }
    );
  }

  let cleanupScrubber = null;
  if (valueBadge) {
    cleanupScrubber = setupScrubber(valueBadge, slider, {
      min,
      max,
      step,
      parser,
      deltaFormatter: (delta) => formatSliderValue(delta, unit, bipolar, step),
      onCommit: () => {
        onCommit?.(parseVal());
      },
    });
  }

  syncBadge(parseVal());

  const setValue = (nextVal, triggerEvent = false) => {
    const clamped = clampNumber(nextVal, min, max);
    slider.value = String(clamped);
    syncBadge(clamped);
    if (triggerEvent) {
      onInput?.(clamped);
      onCommit?.(clamped);
    }
  };

  const destroy = () => {
    abortController.abort();
    cleanupScrubber?.();
  };

  return {
    element: container,
    slider,
    valueBadge,
    getValue: parseVal,
    setValue,
    destroy,
  };
};
