/**
 * Live Preview Template Registry & Role Mapping Stub
 * Defines the 6 multi-context interactive templates and surface theme modes.
 */

export const PREVIEW_TEMPLATES = Object.freeze([
  { id: "brand-landing", label: "Brand Landing", context: "digital" },
  { id: "saas-ui-kit", label: "SaaS UI Kit", context: "digital" },
  { id: "bi-dashboard", label: "BI Data Dashboard", context: "datavis" },
  { id: "editorial-article", label: "Editorial Article", context: "digital" },
  { id: "presentation-deck", label: "Presentation Deck", context: "digital" },
  { id: "print-packaging", label: "Print Packaging", context: "print" },
]);

export const PREVIEW_SURFACES = Object.freeze(["light", "dark", "brand"]);

/**
 * Resolves palette colors to semantic preview slots (supports Free-mode auto-mapping).
 * @param {Array<number[]>} colors
 * @param {string[]} colorNames
 * @param {number} [shuffleOffset=0]
 * @returns {Object}
 */
export function resolvePreviewRoleMap(
  colors = [],
  colorNames = [],
  shuffleOffset = 0
) {
  return {
    colors,
    colorNames,
    shuffleOffset,
  };
}
