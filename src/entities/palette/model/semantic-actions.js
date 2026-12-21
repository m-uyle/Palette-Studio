import { normalizeColor } from "../lib/color/conversions.js";
import { isColorInput, parseValidIndex } from "./model-utils.js";
import { store } from "./store.js";

const SEMANTIC_KEYS = ["success", "warning", "error", "info"];

const resolveSemanticKey = (keyOrIndex) => {
  if (typeof keyOrIndex === "number") {
    return SEMANTIC_KEYS[keyOrIndex] || null;
  }
  const str = String(keyOrIndex ?? "").toLowerCase();
  return SEMANTIC_KEYS.includes(str) ? str : null;
};

/**
 * Sets the active semantic role index [0..3].
 * @param {number} index
 */
export const setActiveSemanticIndex = (index) => {
  const idx = parseValidIndex(index, SEMANTIC_KEYS.length);
  if (idx === null) {
    return;
  }
  store.setState({ activeSemanticIndex: idx });
};

/**
 * Overrides a semantic role color (success, warning, error, info).
 * @param {string|number} keyOrIndex
 * @param {number[]|object} newRgb
 */
export const updateSemanticColor = (keyOrIndex, newRgb) => {
  const key = resolveSemanticKey(keyOrIndex);
  if (!(key && isColorInput(newRgb))) {
    return;
  }
  const rgb = normalizeColor(newRgb);
  store.setState((state) => ({
    semanticColors: {
      ...(Array.isArray(state.semanticColors) ? {} : state.semanticColors),
      [key]: rgb,
    },
  }));
};

/**
 * Toggles lock state for a semantic role, pinning currentRgb when locking an auto role.
 * @param {string|number} keyOrIndex
 * @param {number[]|null} [currentRgb=null]
 */
export const toggleSemanticLock = (keyOrIndex, currentRgb = null) => {
  const key = resolveSemanticKey(keyOrIndex);
  if (!key) {
    return;
  }
  store.setState((state) => {
    const prevLocks = state.semanticLocks || {};
    const nextLocked = !prevLocks[key];
    const nextLocks = { ...prevLocks, [key]: nextLocked };
    const prevColors = Array.isArray(state.semanticColors)
      ? {}
      : { ...state.semanticColors };
    if (nextLocked && !prevColors[key] && Array.isArray(currentRgb)) {
      prevColors[key] = normalizeColor(currentRgb);
    }
    return {
      semanticLocks: nextLocks,
      semanticColors: prevColors,
    };
  });
};
