/**
 * Shared configuration metadata and pure helpers for the Sidebar widget.
 */

const CONTEXT_ITEMS = [
  { key: "free", label: "Free" },
  { key: "brand", label: "Brand Identity" },
  { key: "digital", label: "UI / Digital" },
  { key: "datavis", label: "Data Visualization" },
  { key: "editorial", label: "Editorial" },
  { key: "presentation", label: "Presentation" },
  { key: "print", label: "Print (CMYK)" },
];

export const CONTEXT_KEYS = CONTEXT_ITEMS.map((item) => item.key);
export const CONTEXT_LABELS = Object.fromEntries(
  CONTEXT_ITEMS.map((item) => [item.key, item.label])
);
export const CONTEXT_OPTIONS = CONTEXT_ITEMS.map((item) => item.label);

const HARMONY_ITEMS = [
  { key: "auto", label: "Auto", optionLabel: "Auto Harmony" },
  { key: "analogous", label: "Analogous", optionLabel: "Analogous" },
  {
    key: "complementary",
    label: "Complementary",
    optionLabel: "Complementary",
  },
  {
    key: "split",
    label: "Split-Complementary",
    optionLabel: "Split-Complementary",
  },
  { key: "triadic", label: "Triadic", optionLabel: "Triadic" },
  { key: "tetradic", label: "Tetradic", optionLabel: "Tetradic" },
  { key: "mono", label: "Monochrome", optionLabel: "Monochrome" },
];

export const HARMONY_KEYS = HARMONY_ITEMS.map((item) => item.key);
export const HARMONY_LABELS = Object.fromEntries(
  HARMONY_ITEMS.map((item) => [item.key, item.label])
);
export const HARMONY_OPTIONS = HARMONY_ITEMS.map((item) => item.optionLabel);

export const VIEW_INSPECTOR_SECTIONS = [
  {
    label: "Canvas Mode",
    target: "view-mode",
    items: [
      { val: "normal", label: "Normal" },
      { val: "proof", label: "Print Proof (CMYK)" },
      { val: "mono", label: "Monochrome" },
    ],
  },
  {
    label: "Color Vision (CVD)",
    target: "cvd-mode",
    items: [
      { val: "0", label: "Normal Vision" },
      { val: "1", label: "Protanopia" },
      { val: "2", label: "Deuteranopia" },
      { val: "3", label: "Tritanopia" },
    ],
  },
  {
    label: "Color Gamut",
    target: "gamut-target",
    items: [
      { val: "p3", label: "Display P3" },
      { val: "srgb", label: "sRGB" },
    ],
  },
];

const POLAR_SLIDER_SPECS = [
  {
    param: "chroma",
    label: "Chroma",
    negativePattern: /muted/iu,
    lowKey: "muted",
    highKey: "vivid",
    minAriaLabel: "More Muted",
    minLabel: "Muted",
    maxAriaLabel: "More Vivid",
    maxLabel: "Vivid",
  },
  {
    param: "lightness",
    label: "Lightness",
    negativePattern: /darker/iu,
    lowKey: "dark",
    highKey: "light",
    minLabel: "Darker",
    maxLabel: "Lighter",
  },
  {
    param: "temperature",
    label: "Temperature",
    negativePattern: /cooler/iu,
    lowKey: "cool",
    highKey: "warm",
    minLabel: "Cooler",
    maxLabel: "Warmer",
  },
];

export const POLAR_SLIDERS = POLAR_SLIDER_SPECS.map((spec) => ({
  ...spec,
  minAriaLabel: spec.minAriaLabel ?? spec.minLabel,
  maxAriaLabel: spec.maxAriaLabel ?? spec.maxLabel,
  lockLabel: `Lock ${spec.label} during Generate`,
  lockTitle: `Lock ${spec.label}`,
  valId: `${spec.param}-tune-val`,
  inputId: `${spec.param}-tune`,
  inputAriaLabel: `Fine tune ${spec.label.toLowerCase()} degree (-100% ${spec.minLabel} .. +100% ${spec.maxLabel})`,
}));

const MACRO_TUNE_THRESHOLD = 20;

const toFiniteNumber = (value) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
};

/**
 * Checks whether all swatches in the current palette are locked.
 * @param {{ colors?: Array, locked?: Array<boolean> }|null|undefined} state
 * @returns {boolean}
 */
export const areAllSwatchesLocked = (state) => {
  if (!(Array.isArray(state?.colors) && Array.isArray(state?.locked))) {
    return false;
  }
  const n = state.colors.length;
  return n > 0 && state.locked.length === n && state.locked.every(Boolean);
};

/**
 * Maps a fine-tune slider value (-100..100) to its semantic macro key.
 * @param {number} val
 * @param {string} lowKey
 * @param {string} highKey
 * @returns {string}
 */
export const deriveMacroKey = (val, lowKey, highKey) => {
  if (val <= -MACRO_TUNE_THRESHOLD) {
    return lowKey;
  }
  if (val >= MACRO_TUNE_THRESHOLD) {
    return highKey;
  }
  return "balanced";
};

/**
 * Extracts normalized colorimetry baseline settings from store settings.
 * @param {Record<string, unknown>|null} [settings]
 * @returns {Object}
 */
export const readBaselineSettings = (settings) => {
  const s = settings ?? {};
  return {
    chroma: s.chroma || "balanced",
    lightness: s.lightness || "balanced",
    temperature: s.temperature || "balanced",
    chromaTune: toFiniteNumber(s.chromaTune),
    lightnessTune: toFiniteNumber(s.lightnessTune),
    temperatureTune: toFiniteNumber(s.temperatureTune),
  };
};

/**
 * Generates numbered fallback color names for Free Roles mode.
 * @param {number} count
 * @returns {string[]}
 */
export const buildFreeColorNames = (count) =>
  Array.from({ length: count }, (_, i) => `Color ${i + 1}`);

/**
 * Resolves the target role system when switching Context of Use.
 * @param {string} key
 * @param {string} prevContext
 * @param {string} currentRoleSystem
 * @returns {string}
 */
export const resolveRoleSystemForContext = (
  key,
  prevContext,
  currentRoleSystem
) => {
  if (key === "datavis") {
    return "free";
  }
  if (prevContext === "datavis" || key === "digital" || key === "brand") {
    return "brand";
  }
  return currentRoleSystem;
};

/**
 * Builds normalized input payload for palette regeneration from current store state.
 * @param {Object} state
 * @param {Object} [settingsPatch={}]
 * @returns {Object}
 */
export const buildGenerateInput = (state, settingsPatch = {}) => ({
  colors: state.colors,
  locked: state.locked,
  settings: {
    ...state.settings,
    ...settingsPatch,
    activeTheme: state.activeTheme,
    parameterLocks: state.parameterLocks,
    contrastMode: state.contrastMode,
  },
  useBaseColor: true,
  explicitSeed: state.settings?.seed,
  ignoreSeedParams: true,
});
