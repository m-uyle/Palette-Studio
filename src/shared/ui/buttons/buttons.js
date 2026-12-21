/**
 * Creates a standardized `.action-btn` element with ARIA attributes and optional `AbortSignal` click handling.
 */

const VALID_VARIANTS = new Set([
  "primary",
  "secondary",
  "brand",
  "ghost",
  "danger",
]);

const applyButtonAria = (btn, options) => {
  if (options.title) {
    btn.title = options.title;
  }

  if (options.ariaLabel) {
    btn.setAttribute("aria-label", options.ariaLabel);
  } else if (options.iconOnly && options.title) {
    btn.setAttribute("aria-label", options.title);
  }

  const ariaAttrs = [
    ["aria-pressed", options.ariaPressed],
    ["aria-expanded", options.ariaExpanded],
    ["aria-haspopup", options.ariaHasPopup],
    ["aria-controls", options.ariaControls],
  ];

  for (const [attr, val] of ariaAttrs) {
    if (val !== undefined) {
      btn.setAttribute(attr, String(val));
    }
  }
};

/**
 * Creates a native `<button>` styled with `.action-btn` modifiers.
 * @param {Object} [options={}]
 * @param {'button'|'submit'|'reset'} [options.type='button']
 * @param {'default'|'primary'|'secondary'|'brand'|'ghost'|'danger'} [options.variant='default']
 * @param {'sm'|'md'} [options.size='md']
 * @param {boolean} [options.iconOnly=false]
 * @param {string} [options.className]
 * @param {string} [options.id]
 * @param {string} [options.title]
 * @param {string} [options.ariaLabel]
 * @param {boolean|'true'|'false'} [options.ariaPressed]
 * @param {boolean|'true'|'false'} [options.ariaExpanded]
 * @param {string|boolean} [options.ariaHasPopup]
 * @param {string} [options.ariaControls]
 * @param {boolean} [options.disabled=false]
 * @param {(e: MouseEvent) => void} [options.onClick]
 * @param {AbortSignal} [options.signal]
 * @returns {HTMLButtonElement}
 */
export const createButton = (options = {}) => {
  const btn = document.createElement("button");
  btn.type =
    options.type === "submit" || options.type === "reset"
      ? options.type
      : "button";

  const classes = ["action-btn"];
  if (options.variant && VALID_VARIANTS.has(options.variant)) {
    classes.push(`action-btn-${options.variant}`);
  }
  if (options.size === "sm") {
    classes.push("action-btn-sm");
  }
  if (options.iconOnly) {
    classes.push("action-btn-icon");
  }
  if (typeof options.className === "string" && options.className.trim()) {
    classes.push(options.className.trim());
  }
  btn.className = classes.join(" ");

  if (options.id) {
    btn.id = options.id;
  }
  if (options.disabled) {
    btn.disabled = true;
  }

  applyButtonAria(btn, options);

  if (typeof options.onClick === "function") {
    btn.addEventListener("click", options.onClick, { signal: options.signal });
  }

  return btn;
};
