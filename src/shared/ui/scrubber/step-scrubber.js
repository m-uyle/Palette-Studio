/**
 * Palette Studio - Unified Step Scrubber Component
 * Shared pill-shaped numeric stepper with decrement/increment buttons,
 * drag-to-scrub pointer capture, keyboard navigation, and optional double-click reset.
 */

import { renderIcon } from "../icons/icons.js";
import { showToast } from "../toast/toast.js";
import { clamp, setupScrubber, snapToStep } from "./scrubber.js";

const snapVal = (v, step, min, max) => clamp(snapToStep(v, step), min, max);

const createStepButton = (label, iconName) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "step-scrubber-btn";
  btn.setAttribute("aria-label", label);
  btn.innerHTML = renderIcon(iconName);
  return btn;
};

/**
 * Creates a unified step scrubber element + controller.
 * Inline editing is disabled so pointer capture and double-click reset remain intact.
 *
 * @param {Object} options
 * @param {number} [options.value=0] - Initial value.
 * @param {number} [options.min=0] - Minimum value.
 * @param {number} [options.max=100] - Maximum value.
 * @param {number} [options.step=1] - Increment step.
 * @param {number|null} [options.resetValue=null] - Optional double-click reset value.
 * @param {string} [options.resetToast=""] - Optional toast shown on reset.
 * @param {(v: number) => string} [options.formatValue] - Display formatter (e.g. v => `${v}°`).
 * @param {(d: number) => string} [options.formatDelta] - Drag delta badge formatter.
 * @param {string} [options.ariaLabel="Numeric value"] - Accessible spinbutton label.
 * @param {string} [options.decAriaLabel="Decrease value"] - Decrement button label.
 * @param {string} [options.incAriaLabel="Increase value"] - Increment button label.
 * @param {number} [options.pixelsPerStep=10] - Drag pixels per step.
 * @param {(v: number) => void} [options.onChange] - Value change callback.
 * @returns {{ element: HTMLElement, getValue: () => number, setValue: (val: number, emit?: boolean) => void, destroy: () => void }}
 */
export function createStepScrubber(options = {}) {
  const {
    value: initialValue = 0,
    min = 0,
    max = 100,
    step = 1,
    resetValue = null,
    resetToast = "",
    formatValue = (v) => String(v),
    formatDelta = (d) => `${d > 0 ? "+" : ""}${Math.round(d)}`,
    ariaLabel = "Numeric value",
    decAriaLabel = "Decrease value",
    incAriaLabel = "Increase value",
    pixelsPerStep = 10,
    onChange = null,
  } = options;

  const parsedInitial = Number(initialValue);
  let currentValue = snapVal(
    Number.isFinite(parsedInitial) ? parsedInitial : 0,
    step,
    min,
    max
  );

  const root = document.createElement("div");
  root.className = "step-scrubber";

  const decBtn = createStepButton(decAriaLabel, "chevron-left");
  const incBtn = createStepButton(incAriaLabel, "chevron-right");

  const valEl = document.createElement("span");
  valEl.className = "step-scrubber-val";
  valEl.setAttribute("role", "spinbutton");
  valEl.setAttribute("tabindex", "0");
  valEl.setAttribute("aria-label", ariaLabel);
  valEl.textContent = formatValue(currentValue);

  root.append(decBtn, valEl, incBtn);

  const abortController = new AbortController();
  const { signal } = abortController;

  const syncDom = (val) => {
    valEl.textContent = formatValue(val);
    valEl.setAttribute("aria-valuenow", String(val));
    decBtn.disabled = val <= min;
    incBtn.disabled = val >= max;
  };

  const setValue = (nextVal, emit = false) => {
    const numeric = Number(nextVal);
    if (!Number.isFinite(numeric)) {
      return;
    }
    const snapped = snapVal(numeric, step, min, max);
    const changed = snapped !== currentValue;
    currentValue = snapped;
    syncDom(currentValue);
    if (emit && changed && typeof onChange === "function") {
      onChange(currentValue);
    }
  };

  const onDec = () => setValue(currentValue - step, true);
  const onInc = () => setValue(currentValue + step, true);

  const onDblClick = () => {
    if (resetValue !== null && currentValue !== resetValue) {
      setValue(resetValue, true);
      if (resetToast) {
        showToast(resetToast);
      }
    }
  };

  // Handled locally because setupScrubber receives drag-scaled step and uses pageStep = step * 10.
  const onKeyDown = (e) => {
    const pageStep = step * 2;
    const keyMap = {
      ArrowUp: currentValue + step,
      ArrowRight: currentValue + step,
      ArrowDown: currentValue - step,
      ArrowLeft: currentValue - step,
      PageUp: currentValue + pageStep,
      PageDown: currentValue - pageStep,
      Home: min,
      End: max,
    };
    if (Object.hasOwn(keyMap, e.key)) {
      e.preventDefault();
      setValue(keyMap[e.key], true);
    }
  };

  decBtn.addEventListener("click", onDec, { signal });
  incBtn.addEventListener("click", onInc, { signal });
  valEl.addEventListener("dblclick", onDblClick, { signal });
  valEl.addEventListener("keydown", onKeyDown, { signal });

  const safePixelsPerStep =
    Number.isFinite(pixelsPerStep) && pixelsPerStep > 0 ? pixelsPerStep : 10;

  const cleanupScrubber = setupScrubber(valEl, null, {
    min,
    max,
    step: step / safePixelsPerStep,
    enableKeyboard: false,
    enableInlineEdit: false,
    deltaFormatter: formatDelta,
    adapter: {
      getValue: () => currentValue,
      getMax: () => max,
      getAriaLabel: () => ariaLabel,
      setValue: (val) => setValue(val, true),
    },
  });

  syncDom(currentValue);

  return {
    element: root,
    getValue: () => currentValue,
    setValue,
    destroy() {
      cleanupScrubber();
      abortController.abort();
    },
  };
}
