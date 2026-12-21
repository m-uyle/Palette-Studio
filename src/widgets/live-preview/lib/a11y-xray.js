/**
 * A11y X-Ray Contrast Overlay Stub
 * Computes WCAG / APCA contrast badges for foreground/background pairs in Live Preview.
 */

/**
 * Evaluates contrast X-Ray annotations for active preview pairs.
 * @param {Object} roleMap
 * @returns {{ enabled: boolean, pairs: Array<Object> }}
 */
export function evaluatePreviewXray(roleMap = {}) {
  return {
    enabled: false,
    pairs: [],
    roleMap,
  };
}
