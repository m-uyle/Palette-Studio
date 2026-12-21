/**
 * Shared UI Primitive: Circular Checkbox
 * Renders an accessible circular checkbox with an animated checkmark.
 */

import { esc } from "../../lib/escape-html.js";

const CHECK_ICON =
  '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4.75 8.25 7 10.5 11.25 5.75" /></svg>';

/**
 * Renders a circular checkbox markup string.
 * @param {Object} [options={}]
 * @param {string} [options.label=""] - Optional visible label text.
 * @param {boolean} [options.checked=false] - Initial checked state.
 * @param {boolean} [options.disabled=false] - Disabled state.
 * @param {string} [options.ariaLabel=""] - Accessible label when no visible text is rendered.
 * @param {string} [options.attrs=""] - Extra HTML attributes for `<input>`.
 * @param {string} [options.className=""] - Extra classes for `<label>`.
 * @param {string} [options.prefixHtml=""] - Optional trusted HTML placed between box and label.
 * @returns {string} HTML markup string.
 */
export const renderCheckbox = ({
  label = "",
  checked = false,
  disabled = false,
  ariaLabel = "",
  attrs = "",
  className = "",
  prefixHtml = "",
} = {}) => {
  const checkedAttr = checked ? " checked" : "";
  const disabledAttr = disabled ? " disabled" : "";
  const ariaAttr = ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : "";
  const extraClass = className ? ` ${className}` : "";
  const labelHtml = label
    ? `<span class="ui-checkbox-label">${esc(label)}</span>`
    : "";

  return `
    <label class="ui-checkbox${extraClass}">
      <input class="ui-checkbox-input" type="checkbox"${checkedAttr}${disabledAttr}${ariaAttr}${attrs ? ` ${attrs}` : ""}>
      <span aria-hidden="true" class="ui-checkbox-box">${CHECK_ICON}</span>
      ${prefixHtml}
      ${labelHtml}
    </label>
  `.trim();
};
