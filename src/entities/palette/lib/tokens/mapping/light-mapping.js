import {
  buildThemeTokenSet,
  extractShadeMap,
  isValidRgb,
  resolveContrastCandidate,
} from "./mapping-helpers.js";

const MUTED_CONTRAST = {
  minRatio: 4.5,
  minLc: 60,
  stepDelta: -0.06,
  minL: 0.25,
  maxL: 0.45,
};

const INTERACTIVE_CONTRAST = {
  minRatio: 3.0,
  minLc: 45,
  stepDelta: -0.08,
  minL: 0.28,
  maxL: 0.52,
};

const LIGHT_FALLBACKS = {
  surfaceBase: [0.98, 0.98, 0.99],
  surfaceCard: [1, 1, 1],
  surfaceRaised: [0.94, 0.94, 0.96],
  surfaceOverlay: [0.88, 0.88, 0.92],
  borderFocus: [0.55, 0.55, 0.6],
  textPrimary: [0.08, 0.08, 0.1],
  textMuted: [0.36, 0.36, 0.4],
  interactive: [0.25, 0.45, 0.85],
};

const resolveLightMutedText = (
  shade600,
  shade700,
  shade800,
  surfaceCard,
  targetGamut
) =>
  resolveContrastCandidate(
    [shade600, shade700, shade800, LIGHT_FALLBACKS.textMuted],
    surfaceCard,
    MUTED_CONTRAST,
    targetGamut
  );

const resolveLightInteractive = (
  baseRgb,
  shade500,
  shade600,
  shade700,
  surfaceBase,
  targetGamut
) =>
  // WCAG 1.4.11 + APCA UI minimum >= 45 Lc against light surface
  resolveContrastCandidate(
    [
      isValidRgb(baseRgb) ? baseRgb : null,
      shade600,
      shade500,
      shade700,
      LIGHT_FALLBACKS.interactive,
    ],
    surfaceBase,
    INTERACTIVE_CONTRAST,
    targetGamut
  );

/**
 * @param {Array<{step: string|number, rgb: [number, number, number]}>} [shades=[]]
 * @param {[number, number, number]|null} [baseRgb=null]
 * @param {string} [targetGamut="p3"]
 * @returns {{
 *   mode: 'light',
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
export const mapLightTokens = (
  shades = [],
  baseRgb = null,
  targetGamut = "p3"
) => {
  const {
    50: shade50,
    100: shade100,
    200: shade200,
    300: shade300,
    400: shade400,
    500: shade500,
    600: shade600,
    700: shade700,
    800: shade800,
    900: shade900,
    950: shade950,
  } = extractShadeMap(shades, [
    "50",
    "100",
    "200",
    "300",
    "400",
    "500",
    "600",
    "700",
    "800",
    "900",
    "950",
  ]);

  const { surfaceCard } = LIGHT_FALLBACKS;
  const surfaceBase = shade50 || shade100 || LIGHT_FALLBACKS.surfaceBase;
  const surfaceRaised = shade100 || shade200 || LIGHT_FALLBACKS.surfaceRaised;
  const surfaceOverlay = shade200 || shade300 || LIGHT_FALLBACKS.surfaceOverlay;

  const borderSubtle = shade200 || shade100 || LIGHT_FALLBACKS.surfaceOverlay;
  const borderFocus = shade400 || shade500 || LIGHT_FALLBACKS.borderFocus;

  const textPrimary =
    shade950 || shade900 || shade800 || LIGHT_FALLBACKS.textPrimary;
  const textMuted = resolveLightMutedText(
    shade600,
    shade700,
    shade800,
    surfaceCard,
    targetGamut
  );
  const textInverse = LIGHT_FALLBACKS.surfaceCard;

  const interactive = resolveLightInteractive(
    baseRgb,
    shade500,
    shade600,
    shade700,
    surfaceBase,
    targetGamut
  );

  return buildThemeTokenSet("light", {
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
