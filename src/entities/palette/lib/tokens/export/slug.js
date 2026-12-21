/**
 * Converts a raw name into a lowercase URL/CSS slug identifier.
 * @param {string} [name=""]
 * @param {number} [index=0]
 * @returns {string}
 */
export function toTokenSlug(name, index = 0) {
  const safeIdx = Math.max(0, Math.floor(Number(index) || 0)) + 1;
  const clean = String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0400-\u04ff]+/giu, "-")
    .replace(/^-+|-+$/gu, "");
  return clean || `color-${safeIdx}`;
}
