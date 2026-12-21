/**
 * Reactive colorimetry fine-tune session coordinator for the Sidebar widget.
 * Manages OKLCH baseline snapshots, rAF scrubbing, and history commits.
 */

import {
  fineTunePaletteColorimetry,
  rgbToOklch,
  setPalette,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { createScheduler } from "../../../shared/lib/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  areAllSwatchesLocked,
  deriveMacroKey,
  POLAR_SLIDERS,
  readBaselineSettings,
} from "./sidebar-config.js";

const LOCKED_SHIFT_MSG = "All colors are locked (unlock swatches to shift)";

const SLIDER_BY_PARAM = new Map(POLAR_SLIDERS.map((cfg) => [cfg.param, cfg]));

const resolveMacroKey = (type, tuneVal) => {
  const cfg = SLIDER_BY_PARAM.get(type);
  return cfg ? deriveMacroKey(tuneVal, cfg.lowKey, cfg.highKey) : null;
};

/**
 * Creates a fine-tune session controller for polar sliders.
 * @returns {{
 *   apply: (type: string, tuneVal: number, onSync: (type: string, settings: Object) => void) => void,
 *   commit: (type: string, tuneVal: number, onSync: (type: string, settings: Object) => void) => void,
 *   resetBaselines: () => void,
 *   isInternalUpdate: () => boolean,
 *   cancel: () => void,
 * }}
 */
export const createFineTuneSession = () => {
  let baselineTokens = null;
  let baselineSettings = null;
  let internalUpdate = false;

  const ensureBaselines = () => {
    const state = store.getState();
    if (!baselineTokens || baselineTokens.length !== state.colors.length) {
      baselineTokens = state.colors.map(rgbToOklch);
      baselineSettings = readBaselineSettings(state.settings);
    }
  };

  const resetBaselines = () => {
    baselineTokens = null;
    baselineSettings = null;
  };

  const runPass = (state, type, tuneVal, { skipHistory }) => {
    ensureBaselines();

    const activeGamut = state.settings?.gamutTarget || "p3";
    const result = fineTunePaletteColorimetry({
      colors: state.colors,
      locked: state.locked,
      parameterLocks: state.parameterLocks,
      baselineTokens,
      baselineSettings,
      type,
      tuneVal,
      currentSettings: state.settings || {},
      activeGamut,
    });

    const macroKey = resolveMacroKey(type, tuneVal);

    internalUpdate = true;
    try {
      updateSettings({
        [`${type}Tune`]: tuneVal,
        ...(macroKey ? { [type]: macroKey } : {}),
        ...(type === "temperature" && macroKey
          ? { temperatureMode: macroKey }
          : {}),
      });
      setPalette(result.colors, state.colorNames, { skipHistory });
    } finally {
      internalUpdate = false;
    }
  };

  const scheduler = createScheduler((type, tuneVal) => {
    const state = store.getState();
    if (state.colors.length === 0 || areAllSwatchesLocked(state)) {
      return;
    }
    runPass(state, type, tuneVal, { skipHistory: true });
  });

  const apply = (type, tuneVal, onSync) => {
    const state = store.getState();
    if (areAllSwatchesLocked(state)) {
      onSync(type, state.settings);
      return;
    }
    scheduler(type, tuneVal);
  };

  const commit = (type, tuneVal, onSync) => {
    scheduler.cancel();
    const state = store.getState();
    if (state.colors.length === 0) {
      return;
    }
    if (areAllSwatchesLocked(state)) {
      showToast(LOCKED_SHIFT_MSG);
      onSync(type, state.settings);
      return;
    }
    runPass(state, type, tuneVal, { skipHistory: false });
  };

  return {
    apply,
    commit,
    resetBaselines,
    isInternalUpdate: () => internalUpdate,
    cancel: () => scheduler.cancel(),
  };
};
