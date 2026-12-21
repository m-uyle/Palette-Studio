/**
 * Color Cards Inspector Model
 * Pure state-mapping helpers for active palette vs. semantic token inspection.
 */

import {
  buildSemanticColors,
  resolveRoleName,
  resolveSemanticModes,
} from "../../../entities/palette/index.js";

const DEFAULT_STUDIO_TAB = "cards";
const SEMANTIC_STUDIO_TAB = "semantic";
const DEFAULT_CONTRAST_MODE = "wcag";
const DEFAULT_GAMUT_TARGET = "p3";

const toPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};

const pickCardSettingsKey = (settings, isSemantic) => {
  const s = toPlainObject(settings);
  const base = [
    s.contextOfUse ?? null,
    s.gamutTarget ?? DEFAULT_GAMUT_TARGET,
    s.spotCatalog ?? "coated",
    Boolean(s.unifiedTonalCurve),
    s.tonalCurveMode ?? null,
    s.tonalScaleFormat ?? null,
    s.customTonalCurve ?? null,
  ];
  if (!isSemantic) {
    return base;
  }
  return [
    ...base,
    s.chroma ?? null,
    s.chromaTune ?? null,
    s.lightness ?? null,
    s.lightnessTune ?? null,
  ];
};

/**
 * Serializes the subset of props a card cares about in deterministic order
 * so unrelated store updates do not trigger redundant DOM patches.
 * @param {Object} params
 * @param {number[]} params.rgb - Card sRGB triplet.
 * @param {number} params.index - Card index.
 * @param {number} params.totalCount - Total number of rendered cards.
 * @param {string[]} params.colorNames - Array of swatch names.
 * @param {boolean[]} params.locked - Array of swatch lock flags.
 * @param {Object[]} params.parameterLocks - Array of per-channel lock maps.
 * @param {Object} params.settings - Studio settings object.
 * @param {boolean} params.softProof - Whether CMYK soft proofing is active.
 * @param {string} params.contrastMode - Contrast algorithm ("wcag" | "apca").
 * @param {boolean} [params.isSemantic=false] - Whether semantic token mode is active.
 * @returns {string} Stable JSON signature for memoization.
 */
export const buildCardKey = ({
  rgb,
  index,
  totalCount,
  colorNames = [],
  locked = [],
  parameterLocks = [],
  settings = {},
  softProof = false,
  contrastMode = DEFAULT_CONTRAST_MODE,
  isSemantic = false,
}) =>
  JSON.stringify([
    rgb ?? null,
    index,
    totalCount,
    colorNames[index] ?? null,
    Boolean(locked[index]),
    parameterLocks[index] ?? null,
    pickCardSettingsKey(settings, isSemantic),
    Boolean(softProof),
    contrastMode,
    Boolean(isSemantic),
  ]);

/**
 * Maps a store state slice to inspector card props for palette or semantic mode.
 * @param {Object} [state={}] - Store state slice.
 * @param {Object} [options={}]
 * @param {(key: string, rgb: number[]) => void} [options.onSemanticColorChange] - External callback invoked when a semantic color is edited.
 * @returns {{
 *   isSemantic: boolean,
 *   displayColors: Array<number[]>,
 *   displayNames: string[],
 *   displayLocked: boolean[],
 *   displayParamLocks: Object[],
 *   activeIndex: number,
 *   settings: Object,
 *   softProof: boolean,
 *   contrastMode: string,
 *   onColorChange: ((nextRgb: number[], cardProps: Object) => void)|null
 * }}
 */
export const resolveInspectorPayload = (state = {}, options = {}) => {
  const {
    colors = [],
    colorNames = [],
    locked = [],
    parameterLocks = [],
    settings = {},
    activeCardIndex = 0,
    activeSemanticIndex = 0,
    semanticColors = {},
    semanticLocks = {},
    activeStudioTab = DEFAULT_STUDIO_TAB,
    softProof = false,
    contrastMode = DEFAULT_CONTRAST_MODE,
  } = state ?? {};

  const { onSemanticColorChange } = options;

  const isSemantic =
    activeStudioTab === SEMANTIC_STUDIO_TAB && colors.length > 0;
  if (!isSemantic) {
    const isDataVis = settings?.contextOfUse === "datavis";
    return {
      isSemantic: false,
      displayColors: colors,
      displayNames: colors.map((_, idx) =>
        resolveRoleName(colorNames[idx], idx, isDataVis)
      ),
      displayLocked: locked,
      displayParamLocks: parameterLocks,
      activeIndex: activeCardIndex,
      settings,
      softProof,
      contrastMode,
      onColorChange: null,
    };
  }

  const targetGamut = settings?.gamutTarget ?? DEFAULT_GAMUT_TARGET;
  const { chromaMode, lightnessMode } = resolveSemanticModes(settings);
  const overrides = toPlainObject(semanticColors);
  const locksMap = toPlainObject(semanticLocks);
  const semanticList = buildSemanticColors(colors[0], {
    targetGamut,
    chromaMode,
    lightnessMode,
    isUnified: Boolean(settings?.unifiedTonalCurve),
    overrides,
  });

  const rawSemanticIndex = Number(activeSemanticIndex);
  const boundedIndex = Number.isFinite(rawSemanticIndex)
    ? Math.trunc(rawSemanticIndex)
    : 0;
  const safeSemanticIdx =
    semanticList.length > 0
      ? Math.max(0, Math.min(semanticList.length - 1, boundedIndex))
      : 0;

  return {
    isSemantic: true,
    displayColors: semanticList.map((item) => item.rgb),
    displayNames: semanticList.map((item) => item.label),
    displayLocked: semanticList.map((item) => Boolean(locksMap[item.key])),
    displayParamLocks: semanticList.map(() => ({})),
    activeIndex: safeSemanticIdx,
    settings,
    softProof,
    contrastMode,
    onColorChange:
      typeof onSemanticColorChange === "function"
        ? (nextRgb, cardProps) => {
            const target = semanticList[cardProps.index];
            if (target) {
              onSemanticColorChange(target.key, nextRgb);
            }
          }
        : null,
  };
};
