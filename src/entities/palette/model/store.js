/**
 * Deep clones a value using structuredClone.
 * @template T
 * @param {T} obj
 * @returns {T}
 */
const deepClone = (obj) => {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  return structuredClone(obj);
};

/**
 * Recursively freezes an object and its nested objects/arrays.
 * @template T
 * @param {T} obj
 * @returns {T}
 */
const deepFreeze = (obj) => {
  if (obj === null || typeof obj !== "object" || Object.isFrozen(obj)) {
    return obj;
  }
  Object.freeze(obj);
  for (const value of Object.values(obj)) {
    deepFreeze(value);
  }
  return obj;
};

/**
 * Shallow equality comparison for primitives, objects, and arrays.
 * Uses Object.is to properly handle NaN and signed zeroes.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
const shallowEqual = (a, b) => {
  if (Object.is(a, b)) {
    return true;
  }
  if (
    typeof a !== "object" ||
    a === null ||
    typeof b !== "object" ||
    b === null
  ) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }

  if (Array.isArray(a)) {
    return a.length === b.length && a.every((val, i) => Object.is(val, b[i]));
  }

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!(Object.hasOwn(b, key) && Object.is(a[key], b[key]))) {
      return false;
    }
  }
  return true;
};

const isPlainObject = (val) =>
  val !== null && typeof val === "object" && !Array.isArray(val);

const notifySubscriber = (sub, state, prevState) => {
  try {
    if (sub.selector) {
      const nextSlice = sub.selector(state);
      if (!shallowEqual(nextSlice, sub.prevSlice)) {
        const oldSlice = sub.prevSlice;
        sub.prevSlice = nextSlice;
        sub.callback(nextSlice, oldSlice, state);
      }
      return;
    }
    sub.callback(state, prevState);
  } catch (err) {
    console.error("[Store] Error in subscriber:", err);
  }
};

/**
 * Creates an isolated reactive state store with selector-based subscriptions.
 * @param {object} [initialState={}]
 * @returns {{
 *   getState: () => object,
 *   setState: (updater: object | ((prevState: object) => object | null | undefined)) => object,
 *   subscribe: (selectorOrCallback: Function, maybeCallback?: Function) => (() => void)
 * }}
 */
const createStore = (initialState = {}) => {
  let state = deepClone(initialState);
  const subscriptions = new Set();

  return {
    getState() {
      return state;
    },

    setState(updater) {
      const isUpdaterFn = typeof updater === "function";
      if (!(isUpdaterFn || isPlainObject(updater))) {
        throw new TypeError(
          "[Store] setState expects a plain object or updater function"
        );
      }

      const prevState = state;
      const partial = isUpdaterFn ? updater(state) : updater;
      if (!isPlainObject(partial) || partial === state) {
        return state;
      }

      state = { ...state, ...partial };

      // Snapshot subscriptions to prevent mutation side-effects during iteration
      for (const sub of Array.from(subscriptions)) {
        if (subscriptions.has(sub)) {
          notifySubscriber(sub, state, prevState);
        }
      }
      return state;
    },

    subscribe(selectorOrCallback, maybeCallback) {
      const sub = {};
      if (typeof maybeCallback === "function") {
        if (typeof selectorOrCallback !== "function") {
          throw new TypeError("[Store] Selector must be a function");
        }
        sub.selector = selectorOrCallback;
        sub.callback = maybeCallback;
        try {
          sub.prevSlice = sub.selector(state);
        } catch (err) {
          console.error(
            "[Store] Error evaluating initial selector slice:",
            err
          );
          sub.prevSlice = undefined;
        }
      } else if (typeof selectorOrCallback === "function") {
        if (maybeCallback !== undefined) {
          throw new TypeError("[Store] Callback must be a function");
        }
        sub.callback = selectorOrCallback;
      } else {
        throw new TypeError(
          "[Store] subscribe expects a callback function or (selector, callback)"
        );
      }

      subscriptions.add(sub);
      return () => {
        subscriptions.delete(sub);
      };
    },
  };
};

const initialStudioState = deepFreeze({
  colors: [],
  colorNames: [],
  locked: [],
  parameterLocks: [],
  parameterRefs: [],
  settings: {
    gamutTarget: "p3",
    spotCatalog: "coated",
    alphaScaleEnabled: false,
    gamutClipMode: "smooth",
    smartGamutFallbackMode: "off",
    temperature: "balanced",
    temperatureMode: "balanced",
    harmony: "auto",
    harmonyMode: "auto",
    resolvedHarmony: "auto",
    generationLocks: {
      harmony: false,
      count: true,
      chroma: false,
      lightness: false,
      accent: false,
      temperature: false,
    },
    seed: "",
    contextOfUse: "free",
    colorCount: 3,
    roleSystem: "free",
    unifiedTonalCurve: false,
    tonalCurveMode: "adaptive",
    tonalScaleFormat: "50-950",
    gradientSpace: "oklch",
    customTonalCurve: {
      lightSpan: 1,
      chromaBell: 1,
      hueDrift: 1,
    },
    contrastScale: {
      metric: "apca",
      base: "light",
      bases: {},
      start: 8,
      end: 100,
      bias: 1,
    },
    accentStrength: 1,
    chroma: "balanced",
    lightness: "balanced",
    temperatureTune: 0,
    chromaTune: 0,
    lightnessTune: 0,
  },
  activeTheme: "light",
  viewMode: "normal",
  cvdMode: 0,
  contrastMode: "wcag",
  contrastSafeOnly: false,
  activeStudioTab: "cards",
  activeCardIndex: 0,
  activeSemanticIndex: 0,
  softProof: false,
  tokens: [],
  semanticColors: {},
  semanticLocks: {},
  previewColors: null,
  history: [],
  historyCursor: 0,
});

export const createInitialStudioState = () => deepClone(initialStudioState);

export const store = createStore(initialStudioState);
