import { showToast } from "../../../shared/ui/toast/index.js";
import { normalizeColor } from "../lib/color/conversions.js";
import { generate } from "../lib/generator/palette-generator.js";
import { resolveRoleName } from "../lib/generator/roles.js";
import { appendSnapshotToHistory, pushHistory } from "./history.js";
import {
  clampActiveIndex,
  isColorInput,
  padArrayToLength,
  parseValidIndex,
} from "./model-utils.js";
import { store } from "./store.js";

export const MIN_PALETTE_SWATCHES = 2;
export const MAX_PALETTE_SWATCHES = 12;
export const MAX_COLOR_NAME_LENGTH = 32;
const OKLCH_CHANNELS = ["l", "c", "h"];

const resolvePaletteNames = (colorNames, stateNames, count) => {
  if (Array.isArray(colorNames)) {
    return padArrayToLength(
      colorNames.slice(0, count).map((n, i) => {
        const trimmed = String(n ?? "").trim();
        return trimmed || `Color ${i + 1}`;
      }),
      count,
      (idx) => `Color ${idx + 1}`
    );
  }
  return padArrayToLength(stateNames, count, (idx) => `Color ${idx + 1}`);
};

/**
 * Replaces the active palette with normalized colors and updates synchronized slices.
 * @param {Array<number[]|object>} colors
 * @param {string[]|null} [colorNames=null]
 * @param {Object} [meta={}]
 */
export const setPalette = (colors, colorNames = null, meta = {}) => {
  if (!Array.isArray(colors) || colors.length === 0) {
    return;
  }

  const safeMeta = meta ?? {};
  const validColors = colors.map(normalizeColor);

  store.setState((state) => {
    const count = validColors.length;
    const nextLocked = padArrayToLength(state.locked, count, () => false);
    const nextParamLocks = padArrayToLength(
      state.parameterLocks,
      count,
      () => ({})
    );
    const nextParamRefs = padArrayToLength(
      state.parameterRefs,
      count,
      () => ({})
    );
    const nextNames = resolvePaletteNames(colorNames, state.colorNames, count);
    const nextSeed =
      safeMeta.seed === undefined
        ? state.settings?.seed
        : String(safeMeta.seed);

    const nextSettings = {
      ...state.settings,
      ...(safeMeta.settingsPatch && typeof safeMeta.settingsPatch === "object"
        ? safeMeta.settingsPatch
        : {}),
      colorCount: count,
      ...(safeMeta.seed === undefined ? {} : { seed: String(safeMeta.seed) }),
    };

    const nextHistory = safeMeta.skipHistory
      ? state.history || []
      : appendSnapshotToHistory(
          state.history,
          validColors,
          nextNames,
          nextLocked,
          nextSeed,
          nextParamLocks,
          nextSettings,
          state.historyCursor ?? 0,
          state.semanticColors ?? {},
          state.semanticLocks ?? {}
        );
    const nextHistoryCursor =
      !safeMeta.skipHistory && nextHistory !== state.history
        ? 0
        : (state.historyCursor ?? 0);

    return {
      colors: validColors,
      colorNames: nextNames,
      locked: nextLocked,
      parameterLocks: nextParamLocks,
      parameterRefs: nextParamRefs,
      previewColors: null,
      activeCardIndex: clampActiveIndex(
        safeMeta.activeCardIndex ?? state.activeCardIndex,
        count
      ),
      history: nextHistory,
      historyCursor: nextHistoryCursor,
      settings: nextSettings,
    };
  });
};

/**
 * Updates a single swatch by index; auto-locks it unless options.autoLock is false.
 * @param {number} index
 * @param {number[]|object} newRgb
 * @param {Object} [options={}]
 * @param {boolean} [options.autoLock=true]
 */
export const updateColor = (index, newRgb, options = {}) => {
  if (!isColorInput(newRgb)) {
    return;
  }
  const rgb = normalizeColor(newRgb);
  const shouldAutoLock = options?.autoLock !== false;
  let autoLockedLabel = "";

  store.setState((state) => {
    const idx = parseValidIndex(index, state.colors.length);
    if (idx === null) {
      return state;
    }
    const colors = [...state.colors];
    colors[idx] = rgb;

    if (shouldAutoLock && state.locked && !state.locked[idx]) {
      const locked = [...state.locked];
      locked[idx] = true;
      autoLockedLabel = resolveRoleName(
        state.colorNames?.[idx],
        idx,
        state.settings?.contextOfUse === "datavis"
      );
      return { colors, locked };
    }
    return { colors };
  });

  if (autoLockedLabel && options?.notifyAutoLock !== false) {
    showToast(`Auto-locked ${autoLockedLabel} on edit`);
  }
};

/**
 * Sets a custom display label for a color swatch (max 32 chars).
 * @param {number} index
 * @param {string} name
 */
export const setColorName = (index, name) => {
  const safeName = String(name ?? "")
    .trim()
    .slice(0, MAX_COLOR_NAME_LENGTH);
  store.setState((state) => {
    const idx = parseValidIndex(index, state.colorNames.length);
    if (idx === null) {
      return state;
    }
    const colorNames = [...state.colorNames];
    colorNames[idx] = safeName || `Color ${idx + 1}`;
    return { colorNames };
  });
};

/**
 * Toggles or explicitly sets the lock state of a swatch.
 * @param {number} index
 * @param {boolean|null} [forceState=null]
 */
export const toggleLock = (index, forceState = null) => {
  store.setState((state) => {
    const idx = parseValidIndex(index, state.locked.length);
    if (idx === null) {
      return state;
    }
    const locked = [...state.locked];
    locked[idx] = forceState === null ? !locked[idx] : Boolean(forceState);
    return { locked };
  });
};

/**
 * Locks or unlocks all swatches simultaneously.
 * @param {boolean|null} [forceState=null]
 */
export const toggleAllLocks = (forceState = null) => {
  store.setState((state) => {
    const shouldLock =
      forceState === null ? !state.locked.every(Boolean) : Boolean(forceState);
    return {
      locked: state.colors.map(() => shouldLock),
    };
  });
};

/**
 * Toggles or explicitly sets an OKLCH parameter lock (L, C, or H) on a card.
 * @param {number} cardIndex
 * @param {'l'|'c'|'h'} paramKey
 * @param {boolean|null} [forceState=null]
 */
export const toggleParameterLock = (cardIndex, paramKey, forceState = null) => {
  if (!OKLCH_CHANNELS.includes(paramKey)) {
    return;
  }
  store.setState((state) => {
    const idx = parseValidIndex(cardIndex, state.colors.length);
    if (idx === null) {
      return state;
    }
    const locks = padArrayToLength(state.parameterLocks, idx + 1, () => ({}));
    const cardLocks = { ...locks[idx] };
    cardLocks[paramKey] =
      forceState === null ? !cardLocks[paramKey] : Boolean(forceState);
    locks[idx] = cardLocks;
    return { parameterLocks: locks };
  });
};

/**
 * Removes a swatch by index while keeping at least 2 swatches.
 * @param {number} index
 */
export const removeSwatch = (index) => {
  let didMutate = false;
  store.setState((state) => {
    if (state.colors.length <= MIN_PALETTE_SWATCHES) {
      return state;
    }
    const idx = parseValidIndex(index, state.colors.length);
    if (idx === null) {
      return state;
    }

    didMutate = true;
    const omitAtIdx = (_, i) => i !== idx;
    const colors = state.colors.filter(omitAtIdx);

    return {
      colors,
      colorNames: state.colorNames.filter(omitAtIdx),
      locked: state.locked.filter(omitAtIdx),
      parameterLocks: state.parameterLocks.filter(omitAtIdx),
      parameterRefs: state.parameterRefs.filter(omitAtIdx),
      previewColors: null,
      activeCardIndex: clampActiveIndex(state.activeCardIndex, colors.length),
      settings: { ...state.settings, colorCount: colors.length },
    };
  });
  if (didMutate) {
    pushHistory();
  }
};

/**
 * Promotes a tonal step to replace the base swatch color and records history.
 * @param {number} cardIndex
 * @param {number[]|object} rgb
 */
export const adoptToneAsBase = (cardIndex, rgb) => {
  if (!isColorInput(rgb)) {
    return;
  }
  const validRgb = normalizeColor(rgb);
  let didMutate = false;

  store.setState((state) => {
    const idx = parseValidIndex(cardIndex, state.colors.length);
    if (idx === null) {
      return state;
    }
    didMutate = true;
    const colors = [...state.colors];
    colors[idx] = validRgb;
    return {
      colors,
      activeCardIndex: idx,
    };
  });
  if (didMutate) {
    pushHistory();
  }
};

/**
 * Sets temporary preview colors (e.g. during history hover or drag preview).
 * @param {Array<number[]>} colors
 */
export const setPreviewColors = (colors) => {
  if (!Array.isArray(colors)) {
    return;
  }
  store.setState({ previewColors: colors });
};

export const clearPreviewColors = () => {
  store.setState({ previewColors: null });
};

/**
 * Rerolling a single unlocked swatch while keeping all other swatches fixed.
 * @param {number} index
 * @returns {{ ok: boolean, reason?: "invalid" | "locked" | "failed", label?: string }}
 */
export const rerollSwatch = (index) => {
  const state = store.getState();
  const idx = parseValidIndex(index, state.colors.length);
  if (idx === null) {
    return { ok: false, reason: "invalid" };
  }
  if (state.locked[idx]) {
    return { ok: false, reason: "locked" };
  }

  const lockedCopy = state.colors.map((_, i) => i !== idx);
  const result = generate({
    colors: state.colors,
    locked: lockedCopy,
    settings: {
      ...state.settings,
      activeTheme: state.activeTheme,
      parameterLocks: state.parameterLocks,
      contrastMode: state.contrastMode,
      seed: undefined,
      colorCount: state.colors.length,
    },
    explicitSeed: null,
    rerollIndex: idx,
    ignoreSeedParams: true,
  });

  if (!result.colors[idx]) {
    return { ok: false, reason: "failed" };
  }

  const nextNames =
    state.settings?.roleSystem === "free"
      ? result.colors.map((_, i) => state.colorNames[i] || `Color ${i + 1}`)
      : state.colorNames;
  setPalette(result.colors, nextNames, {
    seed: result.seed,
    settingsPatch: result.settingsPatch,
  });
  return {
    ok: true,
    label: nextNames[idx] || `Color ${idx + 1}`,
  };
};

/**
 * Appends a new generated swatch while keeping existing swatches locked.
 * @returns {{ ok: boolean, reason?: "max" | "failed", count?: number }}
 */
export const addPaletteSwatch = () => {
  const state = store.getState();
  const currentCount = state.colors.length;
  if (currentCount >= MAX_PALETTE_SWATCHES) {
    return { ok: false, reason: "max", count: currentCount };
  }

  const nextCount = currentCount + 1;
  const lockedAllExisting = Array.from(
    { length: nextCount },
    (_, i) => i < currentCount
  );
  const result = generate({
    colors: state.colors,
    locked: lockedAllExisting,
    settings: {
      ...state.settings,
      activeTheme: state.activeTheme,
      parameterLocks: state.parameterLocks,
      contrastMode: state.contrastMode,
      colorCount: nextCount,
      seed: undefined,
    },
    explicitSeed: null,
    ignoreSeedParams: true,
  });

  if (result.colors.length !== nextCount) {
    return { ok: false, reason: "failed" };
  }

  const nextNames =
    state.settings?.roleSystem === "free"
      ? Array.from(
          { length: nextCount },
          (_, i) => state.colorNames[i] || `Color ${i + 1}`
        )
      : result.colorNames;
  setPalette(result.colors, nextNames, {
    seed: result.seed,
    activeCardIndex: nextCount - 1,
    settingsPatch: {
      ...result.settingsPatch,
      colorCount: nextCount,
    },
  });
  return { ok: true, count: nextCount };
};
