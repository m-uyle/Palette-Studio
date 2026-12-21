/**
 * Palette Studio v2.0 - Shared Sidebar Fine-Tune Control Factory
 * Parameterizes continuous bipolar sliders (-100%..+100%) and generation locks
 * for Chroma, Lightness, and Temperature sidebar subcomponents.
 */

import { store, updateSettings } from "../../../entities/palette/index.js";
import { updateLockButtonUI } from "../../../shared/ui/lock-button/index.js";
import { setupBipolarSlider } from "../../../shared/ui/range-slider/index.js";
import { defaultScrubParser } from "../../../shared/ui/scrubber/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  areAllSwatchesLocked,
  deriveMacroKey,
} from "../model/sidebar-config.js";
import { attachGenerationLock } from "./generation-lock.js";

const formatTunePercent = (val) => {
  const rounded = Number.isFinite(val) ? Math.round(val) : 0;
  if (rounded === 0) {
    return "Balance";
  }
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
};

/**
 * Initializes a bipolar fine-tune slider and its generation lock button in the sidebar.
 * @param {Object} config
 * @param {string} [config.paramKey] - Settings key ("chroma" | "lightness" | "temperature").
 * @param {string} [config.param] - Fallback settings key when paramKey is omitted.
 * @param {string} config.label - Human-readable label for aria-labels and toasts.
 * @param {RegExp} config.negativePattern - Pattern matching negative preset words (e.g. /muted/iu).
 * @param {string} config.lowKey - Semantic key for val <= -20.
 * @param {string} config.highKey - Semantic key for val >= 20.
 * @param {HTMLElement} [containerEl=document] - Parent container element.
 * @param {Object} [options={}]
 * @param {Function} [options.onApplyFineTune] - Live input handler `(paramKey, val) => void`.
 * @param {Function} [options.onCommitFineTune] - Commit handler `(paramKey, val) => void`.
 * @returns {{ sync: Function, destroy: Function }|null} Component controller.
 */
export const initSidebarFineTune = (
  config,
  containerEl = document,
  options = {}
) => {
  const { param, label, negativePattern, lowKey, highKey } = config;
  const paramKey = config.paramKey ?? param;
  const tuneKey = `${paramKey}Tune`;
  const sliderInput = containerEl.querySelector(`#${paramKey}-tune`);
  const valBadge = containerEl.querySelector(`#${paramKey}-tune-val`);
  const lockBtn = containerEl.querySelector(
    `.param-lock[data-generation-lock="${paramKey}"]`
  );

  if (!sliderInput) {
    return null;
  }

  if (valBadge && !valBadge.getAttribute("aria-label")) {
    valBadge.setAttribute("aria-label", `${label} adjustment`);
  }
  if (!sliderInput.getAttribute("aria-label")) {
    sliderInput.setAttribute(
      "aria-label",
      `Fine tune ${label.toLowerCase()} degree`
    );
  }

  const parseTune = (str) => {
    const text = String(str ?? "").trim();
    const num = defaultScrubParser(text);
    return negativePattern.test(text) ? -Math.abs(num) : num;
  };

  const fineTuneContainer = sliderInput.closest(".rail-group") || sliderInput;

  const applyUpdate = (val, callbackName, { isCommit }) => {
    const callback =
      typeof options[callbackName] === "function"
        ? options[callbackName]
        : null;
    const state = store.getState();

    if (areAllSwatchesLocked(state)) {
      if (isCommit && callback) {
        callback(paramKey, val);
        return;
      }
      if (isCommit) {
        showToast("All colors are locked (unlock swatches to shift)");
      }
      syncUI(state.settings?.[tuneKey]);
      return;
    }

    if (callback) {
      callback(paramKey, val);
      return;
    }

    updateSettings({
      [tuneKey]: val,
      [paramKey]: deriveMacroKey(val, lowKey, highKey),
    });
  };

  const fineTuneCtrl = setupBipolarSlider(fineTuneContainer, {
    unit: "%",
    formatter: formatTunePercent,
    parser: parseTune,
    onInput: (val) => applyUpdate(val, "onApplyFineTune", { isCommit: false }),
    onCommit: (val) => applyUpdate(val, "onCommitFineTune", { isCommit: true }),
  });

  if (!fineTuneCtrl) {
    return null;
  }

  const lockCtrl = attachGenerationLock(lockBtn, paramKey, label);

  function syncUI(maybeTune) {
    const s = store.getState().settings || {};
    const rawTune = Number.isFinite(maybeTune) ? maybeTune : s[tuneKey];
    const tuneVal = Number.isFinite(rawTune) ? rawTune : 0;

    fineTuneCtrl.setValue(tuneVal, false);

    if (lockBtn) {
      updateLockButtonUI(lockBtn, Boolean(s.generationLocks?.[paramKey]));
    }
  }

  syncUI();

  return {
    sync: syncUI,
    destroy() {
      fineTuneCtrl.destroy();
      lockCtrl?.destroy();
    },
  };
};
