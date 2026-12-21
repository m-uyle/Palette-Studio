/**
 * Palette Studio - Empty State Placeholder Primitive
 * Builds empty-state containers without innerHTML.
 */

/**
 * Creates an empty-state placeholder container.
 *
 * @param {Object} [options={}]
 * @param {string} [options.description] - Explanatory message.
 * @param {'default'|'compact'} [options.variant='default'] - Density variant.
 * @param {string} [options.className] - Extra class names.
 * @returns {HTMLDivElement|null}
 */
export const createEmptyState = (options = {}) => {
  if (typeof document === "undefined") {
    return null;
  }

  const {
    description = "",
    variant = "default",
    className = "",
  } = options ?? {};

  const classes = ["empty-state"];
  if (variant === "compact") {
    classes.push("empty-state--compact");
  }
  const extraClass = typeof className === "string" ? className.trim() : "";
  if (extraClass) {
    classes.push(extraClass);
  }

  const container = document.createElement("div");
  container.className = classes.join(" ");

  const text = typeof description === "string" ? description.trim() : "";
  if (text) {
    const descEl = document.createElement("p");
    descEl.className = "empty-state-desc";
    descEl.textContent = text;
    container.appendChild(descEl);
  }

  return container;
};
