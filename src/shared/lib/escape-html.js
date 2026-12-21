/**
 * HTML escaping utility for safe string interpolation into innerHTML.
 */

const ESC_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const ESC_REGEX = /[&<>"']/gu;

/**
 * Escapes unsafe HTML characters in a value before HTML insertion to prevent XSS.
 * @param {string|number|null|undefined} str - Untrusted input value.
 * @returns {string} Safe HTML string.
 */
export const esc = (str) =>
  String(str ?? "").replace(ESC_REGEX, (m) => ESC_MAP[m]);
