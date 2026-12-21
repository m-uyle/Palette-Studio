import { clamp, rgbToOklch } from "../../color/conversions.js";
import { gamutSafe } from "../../gamut/mapping.js";
import {
  buildThemeTokenSet,
  ensureLightnessContrast,
  extractShadeMap,
  isValidRgb,
  resolveContrastCandidate,
} from "./mapping-helpers.js";

const DARK_CHROMA_DAMPING = 0.82;
const CHROMA_DAMP_MIN = 0.65;
const CHROMA_DAMP_MAX = 0.95;

const MUTED_CONTRAST = {
  minRatio: 4.5,
  minLc: 60,
  stepDelta: 0.07,
  minL: 0.68,
  maxL: 0.88,
};

const INTERACTIVE_CONTRAST = {
  minRatio: 4.5,
  minLc: 55,
  stepDelta: 0.07,
  minL: 0.72,
  maxL: 0.92,
};

const DARK_FALLBACKS = {
  surfaceBase: [0.08, 0.08, 0.1],
  surfaceCard: [0.12, 0.12, 0.15],
  surfaceRaised: [0.16, 0.16, 0.2],
  surfaceOverlay: [0.22, 0.22, 0.26],
  borderFocus: [0.48, 0.48, 0.54],
  textPrimary: [0.96, 0.96, 0.98],
  textMuted: [0.68, 0.68, 0.72],
  interactive: [0.45, 0.68, 0.98],
};

/**
 * Optical chroma damping for dark surfaces (Apple HIG & Material 3: -15-20% chroma).
 * @param {[number, number, number]} rgb
 * @param {number} [dampingFactor=0.82]
 * @param {string} [targetGamut="p3"]
 * @returns {[number, number, number]|null}
 */
const dampChromaForDarkMode = (
  rgb,
  dampingFactor = DARK_CHROMA_DAMPING,
  targetGamut = "p3"
) => {
  if (!isValidRgb(rgb)) {
    return null;
  }
  const [l, c, h] = rgbToOklch(rgb);
  const dampedC = c * clamp(dampingFactor, CHROMA_DAMP_MIN, CHROMA_DAMP_MAX);
  return gamutSafe(l, dampedC, h, targetGamut);
};

const resolveDarkMutedText = (
  shade400,
  shade300,
  shade200,
  surfaceCard,
  targetGamut
) =>
  resolveContrastCandidate(
    [shade400, shade300, shade200, DARK_FALLBACKS.textMuted],
    surfaceCard,
    MUTED_CONTRAST,
    targetGamut
  );

const resolveDarkInteractive = (
  baseRgb,
  shade400,
  shade300,
  surfaceBase,
  targetGamut
) => {
  const shadeCandidate = shade400 || shade300;
  let interactive = null;

  if (shadeCandidate) {
    interactive = dampChromaForDarkMode(
      shadeCandidate,
      DARK_CHROMA_DAMPING,
      targetGamut
    );
  } else if (isValidRgb(baseRgb)) {
    // Base colors with low lightness fail on dark surfaces; lift L and damp chroma once.
    const [bl, bc, bh] = rgbToOklch(baseRgb);
    const liftedL = clamp(Math.max(bl, 0.72), 0.68, 0.84);
    interactive = gamutSafe(liftedL, bc * DARK_CHROMA_DAMPING, bh, targetGamut);
  }

  return ensureLightnessContrast(
    interactive ?? DARK_FALLBACKS.interactive,
    surfaceBase,
    { ...INTERACTIVE_CONTRAST, targetGamut }
  );
};

/**
 * @param {Array<{step: string|number, rgb: [number, number, number]}>} [shades=[]]
 * @param {[number, number, number]|null} [baseRgb=null]
 * @param {string} [targetGamut="p3"]
 * @returns {{
 *   mode: 'dark',
 *   surfaceBase: number[], surfaceBaseHex: string,
 *   surfaceCard: number[], surfaceCardHex: string,
 *   surfaceRaised: number[], surfaceRaisedHex: string,
 *   surfaceOverlay: number[], surfaceOverlayHex: string,
 *   borderSubtle: number[], borderSubtleHex: string,
 *   borderFocus: number[], borderFocusHex: string,
 *   textPrimary: number[], textPrimaryHex: string,
 *   textMuted: number[], textMutedHex: string,
 *   textInverse: number[], textInverseHex: string,
 *   interactive: number[], interactiveHex: string
 * }}
 */
export const mapDarkTokens = (
  shades = [],
  baseRgb = null,
  targetGamut = "p3"
) => {
  const {
    50: shade50,
    200: shade200,
    300: shade300,
    400: shade400,
    700: shade700,
    800: shade800,
    900: shade900,
    950: shade950,
  } = extractShadeMap(shades, [
    "50",
    "200",
    "300",
    "400",
    "700",
    "800",
    "900",
    "950",
  ]);

  // Inverted surfaces: dark elevations start at 950 and step up to 700
  const surfaceBase = shade950 || DARK_FALLBACKS.surfaceBase;
  const surfaceCard = shade900 || DARK_FALLBACKS.surfaceCard;
  const surfaceRaised = shade800 || DARK_FALLBACKS.surfaceRaised;
  const surfaceOverlay = shade700 || DARK_FALLBACKS.surfaceOverlay;

  const borderSubtle = shade700 || DARK_FALLBACKS.surfaceOverlay;
  const borderFocus = shade400 || DARK_FALLBACKS.borderFocus;

  const textPrimary = shade50 || DARK_FALLBACKS.textPrimary;
  const textMuted = resolveDarkMutedText(
    shade400,
    shade300,
    shade200,
    surfaceCard,
    targetGamut
  );
  const textInverse = shade950 || DARK_FALLBACKS.surfaceBase;

  const interactive = resolveDarkInteractive(
    baseRgb,
    shade400,
    shade300,
    surfaceBase,
    targetGamut
  );

  return buildThemeTokenSet("dark", {
    surfaceBase,
    surfaceCard,
    surfaceRaised,
    surfaceOverlay,
    borderSubtle,
    borderFocus,
    textPrimary,
    textMuted,
    textInverse,
    interactive,
  });
};
