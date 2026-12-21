import { cloneColor } from "../lib/color/conversions.js";
import { clampActiveIndex, padArrayToLength } from "./model-utils.js";
import { store } from "./store.js";

const MAX_HISTORY_ENTRIES = 200;
const COLOR_COMPARE_EPSILON = 0.001;
const FALLBACK_COLOR = [0.5, 0.5, 0.5];

const createSnapshotId = () =>
  typeof crypto?.randomUUID === "function"
    ? `hist_${crypto.randomUUID()}`
    : `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

const cloneSettings = (settings) => {
  if (!settings || typeof settings !== "object") {
    return null;
  }
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(settings);
    } catch {
      // Fallback for non-clonable objects
    }
  }
  try {
    return JSON.parse(JSON.stringify(settings));
  } catch {
    return { ...settings };
  }
};

const normalizeSnapshotColors = (colors) =>
  Array.isArray(colors)
    ? colors.map((c) =>
        Array.isArray(c) ? cloneColor(c) : [...FALLBACK_COLOR]
      )
    : [];

const normalizeCursor = (val) => {
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
};

export const getHistoryCursor = () => store.getState().historyCursor ?? 0;

/**
 * Creates an immutable snapshot object of a palette state.
 * @param {Array<number[]>} colors
 * @param {string[]} colorNames
 * @param {boolean[]} locked
 * @param {string} [seed=""]
 * @param {Array<object>} [parameterLocks=[]]
 * @param {object|null} [settings=null]
 * @returns {object}
 */
const cloneSemanticColors = (semanticColors) => {
  if (!semanticColors || typeof semanticColors !== "object") {
    return {};
  }
  const cloned = {};
  for (const [key, val] of Object.entries(semanticColors)) {
    if (Array.isArray(val)) {
      cloned[key] = cloneColor(val);
    }
  }
  return cloned;
};

const cloneSemanticLocks = (semanticLocks) => {
  if (!semanticLocks || typeof semanticLocks !== "object") {
    return {};
  }
  const cloned = {};
  for (const [key, val] of Object.entries(semanticLocks)) {
    if (val) {
      cloned[key] = true;
    }
  }
  return cloned;
};

const createHistorySnapshot = (
  colors,
  colorNames,
  locked,
  seed = "",
  parameterLocks = [],
  settings = null,
  semanticColors = {},
  semanticLocks = {}
) => {
  const safeColors = normalizeSnapshotColors(colors);
  const safeNames = Array.isArray(colorNames) ? [...colorNames] : [];
  const safeLocked = Array.isArray(locked) ? [...locked] : [];
  const safeParamLocks = Array.isArray(parameterLocks)
    ? parameterLocks.map((p) => (p && typeof p === "object" ? { ...p } : {}))
    : [];

  return {
    id: createSnapshotId(),
    colors: safeColors,
    colorNames: safeNames,
    locked: safeLocked,
    parameterLocks: safeParamLocks,
    settingsSnapshot: cloneSettings(settings),
    semanticColors: cloneSemanticColors(semanticColors),
    semanticLocks: cloneSemanticLocks(semanticLocks),
    seed: seed ? String(seed) : "",
    timestamp: Date.now(),
  };
};

/**
 * Trims history stack to maxHistory entries.
 * @param {Array<object>} list
 * @param {number} [maxHistory=MAX_HISTORY_ENTRIES]
 * @returns {Array<object>}
 */
const trimHistory = (list, maxHistory = MAX_HISTORY_ENTRIES) => {
  const result = Array.isArray(list) ? list : [];
  return result.length > maxHistory ? result.slice(0, maxHistory) : result;
};

const areArraysEqual = (a, b) => {
  const arrA = Array.isArray(a) ? a : [];
  const arrB = Array.isArray(b) ? b : [];
  return (
    arrA.length === arrB.length && arrA.every((val, idx) => val === arrB[idx])
  );
};

const canonicalizeJson = (val) => {
  if (Array.isArray(val)) {
    return val.map(canonicalizeJson);
  }
  if (val && typeof val === "object") {
    const sorted = {};
    for (const key of Object.keys(val).sort()) {
      sorted[key] = canonicalizeJson(val[key]);
    }
    return sorted;
  }
  return val;
};

const areJsonEqual = (a, b) => {
  try {
    return (
      JSON.stringify(canonicalizeJson(a ?? null)) ===
      JSON.stringify(canonicalizeJson(b ?? null))
    );
  } catch {
    return false;
  }
};

/**
 * Checks if candidate palette state matches the reference snapshot.
 * @param {object} top
 * @param {Array<number[]>} colors
 * @param {string[]} [colorNames=[]]
 * @param {boolean[]} [locked=[]]
 * @param {Array<object>} [parameterLocks=[]]
 * @param {string} [seed=""]
 * @param {object|null} [settings=null]
 * @returns {boolean}
 */
const isDuplicateSnapshot = (
  top,
  colors,
  colorNames = [],
  locked = [],
  parameterLocks = [],
  seed = "",
  settings = null,
  semanticColors = {},
  semanticLocks = {}
) => {
  if (
    !(top && Array.isArray(top.colors) && Array.isArray(colors)) ||
    top.colors.length !== colors.length
  ) {
    return false;
  }
  const colorsMatch = top.colors.every((c, i) => {
    const candidate = colors[i];
    if (!(Array.isArray(c) && Array.isArray(candidate))) {
      return false;
    }
    return (
      Math.abs((Number(c[0]) || 0) - (Number(candidate[0]) || 0)) <
        COLOR_COMPARE_EPSILON &&
      Math.abs((Number(c[1]) || 0) - (Number(candidate[1]) || 0)) <
        COLOR_COMPARE_EPSILON &&
      Math.abs((Number(c[2]) || 0) - (Number(candidate[2]) || 0)) <
        COLOR_COMPARE_EPSILON
    );
  });
  if (!colorsMatch) {
    return false;
  }

  return (
    areArraysEqual(top.colorNames, colorNames) &&
    areArraysEqual(top.locked, locked) &&
    String(top.seed ?? "") === String(seed ?? "") &&
    areJsonEqual(top.parameterLocks ?? [], parameterLocks ?? []) &&
    areJsonEqual(top.settingsSnapshot ?? null, settings ?? null) &&
    areJsonEqual(top.semanticColors ?? {}, semanticColors ?? {}) &&
    areJsonEqual(top.semanticLocks ?? {}, semanticLocks ?? {})
  );
};

/**
 * Purely appends a deduplicated snapshot to the history stack.
 * @param {Array<object>} currentHistory
 * @param {Array<number[]>} colors
 * @param {string[]} colorNames
 * @param {boolean[]} locked
 * @param {string} [seed=""]
 * @param {Array<object>} [parameterLocks=[]]
 * @param {object|null} [settings=null]
 * @param {number} [cursor=0]
 * @returns {Array<object>}
 */
export const appendSnapshotToHistory = (
  currentHistory,
  colors,
  colorNames,
  locked,
  seed = "",
  parameterLocks = [],
  settings = null,
  cursor = 0,
  semanticColors = {},
  semanticLocks = {}
) => {
  const list = Array.isArray(currentHistory) ? currentHistory : [];
  const safeCursor = Math.min(list.length, normalizeCursor(cursor));
  const activeEntry = list[safeCursor];
  if (
    isDuplicateSnapshot(
      activeEntry,
      colors,
      colorNames,
      locked,
      parameterLocks,
      seed,
      settings,
      semanticColors,
      semanticLocks
    )
  ) {
    return list;
  }
  const baseHistory = list.slice(safeCursor);
  const snapshot = createHistorySnapshot(
    colors,
    colorNames,
    locked,
    seed,
    parameterLocks,
    settings,
    semanticColors,
    semanticLocks
  );
  return trimHistory([snapshot, ...baseHistory], MAX_HISTORY_ENTRIES);
};

/**
 * Pushes the current palette state into the undo/redo history stack.
 */
export const pushHistory = () => {
  store.setState((state) => {
    if (!state.colors || state.colors.length === 0) {
      return state;
    }
    const history = appendSnapshotToHistory(
      state.history,
      state.colors,
      state.colorNames ?? [],
      state.locked ?? [],
      state.settings?.seed ?? "",
      state.parameterLocks ?? [],
      state.settings ?? null,
      state.historyCursor ?? 0,
      state.semanticColors ?? {},
      state.semanticLocks ?? {}
    );
    if (history === state.history) {
      return state;
    }
    return { history, historyCursor: 0 };
  });
};

/**
 * Clears entries from the history stack while preserving the active cursor item.
 */
export const clearHistory = () => {
  store.setState((state) => {
    const list = state.history || [];
    const cursor = state.historyCursor ?? 0;
    const activeItem = list[cursor] ?? null;
    const history = activeItem ? [activeItem] : [];
    return { history, historyCursor: 0 };
  });
};

/**
 * Restores a past palette snapshot from the history stack.
 * @param {number} idx - Index in the history array.
 */
export const restoreHistory = (idx) => {
  const safeIdx = normalizeCursor(idx);
  const state = store.getState();
  const item = state.history?.[safeIdx];
  if (!(item && Array.isArray(item.colors)) || item.colors.length === 0) {
    return;
  }

  const validColors = normalizeSnapshotColors(item.colors);
  const count = validColors.length;
  const nextNames = padArrayToLength(
    item.colorNames,
    count,
    (i) => `Color ${i + 1}`
  );
  const nextLocked = padArrayToLength(item.locked, count, () => false);

  store.setState((cur) => {
    const sourceParamLocks = Array.isArray(item.parameterLocks)
      ? item.parameterLocks
      : cur.parameterLocks || [];
    const nextParamLocks = padArrayToLength(
      sourceParamLocks.map((p) => (p && typeof p === "object" ? { ...p } : {})),
      count,
      () => ({})
    );
    const nextParamRefs = padArrayToLength(
      cur.parameterRefs,
      count,
      () => ({})
    );
    const clonedSettings = cloneSettings(item.settingsSnapshot) ?? {};

    return {
      colors: validColors,
      colorNames: nextNames,
      locked: nextLocked,
      parameterLocks: nextParamLocks,
      parameterRefs: nextParamRefs,
      semanticColors: cloneSemanticColors(item.semanticColors),
      semanticLocks: cloneSemanticLocks(item.semanticLocks),
      previewColors: null,
      historyCursor: safeIdx,
      activeCardIndex: clampActiveIndex(cur.activeCardIndex, count),
      settings: {
        ...cur.settings,
        ...clonedSettings,
        colorCount: count,
        ...(item.seed === undefined ? {} : { seed: String(item.seed) }),
      },
    };
  });
};

/**
 * Navigates one step backwards in the palette history stack.
 * @returns {boolean} True if an undo step occurred.
 */
export const undo = () => {
  const { history = [], historyCursor = 0 } = store.getState();
  if (historyCursor + 1 < history.length) {
    restoreHistory(historyCursor + 1);
    return true;
  }
  return false;
};

/**
 * Navigates one step forwards in the palette history stack.
 * @returns {boolean} True if a redo step occurred.
 */
export const redo = () => {
  const { historyCursor = 0 } = store.getState();
  if (historyCursor > 0) {
    restoreHistory(historyCursor - 1);
    return true;
  }
  return false;
};
