import { clampActiveIndex, padArrayToLength } from "./model-utils.js";
import { createInitialStudioState, store } from "./store.js";

const VALID_STUDIO_TABS = [
  "cards",
  "preview",
  "gamut",
  "gradients",
  "matrix",
  "semantic",
  "datavis",
];

const VALID_VIEW_MODES = ["normal", "proof", "mono"];
const VALID_TONAL_MODES = ["adaptive", "unified", "custom", "contrast"];
const NESTED_SETTINGS_KEYS = [
  "customTonalCurve",
  "contrastScale",
  "generationLocks",
];

/**
 * Sets the active studio theme ('light' or 'dark') in state.
 * @param {'light'|'dark'} theme
 */
export const setActiveTheme = (theme) => {
  const valid = theme === "dark" ? "dark" : "light";
  store.setState({ activeTheme: valid });
};

/**
 * Sets the canvas view inspection mode ('normal', 'proof', or 'mono').
 * @param {'normal'|'proof'|'mono'} mode
 */
export const setViewMode = (mode) => {
  const valid = VALID_VIEW_MODES.includes(mode) ? mode : "normal";
  store.setState({
    viewMode: valid,
    softProof: valid === "proof",
  });
};

/**
 * Sets the color vision deficiency simulation mode (0..3).
 * @param {number|string} mode
 */
export const setCvdMode = (mode) => {
  const val = Math.max(0, Math.min(3, Number.parseInt(mode, 10) || 0));
  store.setState({ cvdMode: val });
};

/**
 * Switches the active studio workspace view tab.
 * @param {'cards'|'preview'|'gamut'|'gradients'|'matrix'|'semantic'|'datavis'} tab
 */
export const setActiveStudioTab = (tab) => {
  const validTab = VALID_STUDIO_TABS.includes(tab) ? tab : "cards";
  store.setState({ activeStudioTab: validTab });
};

/**
 * Sets the currently focused card index.
 * @param {number|string} idx
 */
export const setActiveCardIndex = (idx) => {
  store.setState((state) => ({
    activeCardIndex: clampActiveIndex(idx, state.colors.length),
  }));
};

/**
 * Toggles the safe-only filter in contrast matrices.
 * @param {boolean|null} [forceState=null]
 */
export const toggleContrastSafeOnly = (forceState = null) => {
  store.setState((state) => ({
    contrastSafeOnly:
      forceState === null ? !state.contrastSafeOnly : Boolean(forceState),
  }));
};

/**
 * Merges partial settings into the studio configuration.
 * @param {Object} partial
 */
export const updateSettings = (partial) => {
  if (!partial || typeof partial !== "object") {
    return;
  }
  store.setState((state) => {
    const nextSettings = { ...state.settings, ...partial };
    if (VALID_TONAL_MODES.includes(partial.tonalCurveMode)) {
      nextSettings.unifiedTonalCurve = partial.tonalCurveMode === "unified";
    } else if (typeof partial.unifiedTonalCurve === "boolean") {
      nextSettings.tonalCurveMode = partial.unifiedTonalCurve
        ? "unified"
        : "adaptive";
    }
    for (const key of NESTED_SETTINGS_KEYS) {
      if (partial[key] && typeof partial[key] === "object") {
        nextSettings[key] = {
          ...state.settings?.[key],
          ...partial[key],
        };
      }
    }
    return { settings: nextSettings };
  });
};

/**
 * Resets studio view, locks, history, and settings back to initial defaults.
 * @param {Object} [defaultSettings={}]
 */
export const resetStudio = (defaultSettings = {}) => {
  const baseState = createInitialStudioState();
  const mergedSettings = {
    ...baseState.settings,
    ...defaultSettings,
  };
  const count = mergedSettings.colorCount;

  store.setState((state) => ({
    ...baseState,
    activeTheme: state.activeTheme,
    colors: padArrayToLength(state.colors, count, () => [0.5, 0.5, 0.5]),
    colorNames: padArrayToLength(
      state.colorNames,
      count,
      (idx) => `Color ${idx + 1}`
    ),
    locked: Array.from({ length: count }, () => false),
    parameterLocks: Array.from({ length: count }, () => ({})),
    parameterRefs: Array.from({ length: count }, () => ({})),
    settings: mergedSettings,
  }));
};
