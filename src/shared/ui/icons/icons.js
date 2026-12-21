/**
 * Palette Studio - Unified SVG Icon Sprite (Tier 0 — Shared)
 * Single hidden <svg><defs><symbol> sprite + renderIcon helper.
 */

import { esc } from "../../lib/escape-html.js";

const SIZE_CLASSES = new Set(["xs", "sm", "md", "lg", "xl"]);

const ICON_SYMBOLS = Object.freeze({
  "lock-open":
    '<rect x="4" y="10" width="16" height="11" rx="3.5"/><path d="M8 10V7a4 4 0 0 1 7.8-1.2"/>',
  "lock-closed":
    '<rect x="4" y="10" width="16" height="11" rx="3.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  reset:
    '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  trash:
    '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  download:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyedropper:
    '<path d="M10.66 7.12 14.62 3.16a4.4 4.4 0 0 1 6.22 6.22l-3.96 3.96ZM11.65 8.11 5.28 14.47 3.16 20.84l6.37-2.12 6.36-6.37"/>',
  sparkle:
    '<path stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="M12 3c0 5-4 9-9 9 5 0 9 4 9 9 0-5 4-9 9-9-5 0-9-4-9-9Z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5 5.5 5.5 0 0 0 9.5 20H13"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
  "file-plus":
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6m-3 3h6"/>',
  pin: '<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  refresh:
    '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  blend: '<circle cx="9" cy="9" r="7"/><circle cx="15" cy="15" r="7"/>',
  grid: '<g fill="currentcolor" stroke="none"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></g>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  pencil:
    '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  "refresh-pair":
    '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M8 16H3v5"/>',
});

const SYMBOL_DEFS = Object.entries(ICON_SYMBOLS)
  .map(
    ([id, body]) => `<symbol id="i-${id}" viewBox="0 0 24 24">${body}</symbol>`
  )
  .join("");

/**
 * Single hidden SVG sprite containing all geometric icon <symbol> definitions.
 * Inject once at the root of the studio template.
 */
const SPARKLE_GRADIENT_DEF =
  '<linearGradient id="sparkle-hover-grad" x1="0%" y1="0%" x2="100%" y2="100%">' +
  '<stop offset="0%" stop-color="#8b5cf6"/>' +
  '<stop offset="35%" stop-color="#ec4899"/>' +
  '<stop offset="70%" stop-color="#f59e0b"/>' +
  '<stop offset="100%" stop-color="#3b82f6"/>' +
  '<animateTransform attributeName="gradientTransform" type="rotate" from="0 0.5 0.5" to="360 0.5 0.5" dur="3s" repeatCount="indefinite"/>' +
  "</linearGradient>";

export const ICON_SPRITE_SVG = `<svg class="icon-sprite-defs" aria-hidden="true"><defs>${SPARKLE_GRADIENT_DEF}${SYMBOL_DEFS}</defs></svg>`;

/**
 * Resolves unified CSS class list and optional --icon-stroke override for an icon.
 * @param {Object} [options={}]
 * @returns {{ classList: string, strokeWidth: string|null }}
 */
const resolveIconMeta = (options = {}) => {
  const { className = "", size, strokeWidth } = options;
  const classes = ["ui-icon"];

  if (typeof size === "string" && SIZE_CLASSES.has(size)) {
    classes.push(`ui-icon--${size}`);
  }

  if (className) {
    classes.push(className);
  }

  const hasStrokeWidth =
    strokeWidth !== undefined && strokeWidth !== null && strokeWidth !== "";

  return {
    classList: classes.join(" "),
    strokeWidth: hasStrokeWidth ? String(strokeWidth) : null,
  };
};

/**
 * Renders a minified inline SVG <use> markup string referencing the unified sprite.
 * @param {keyof typeof ICON_SYMBOLS} name - Icon symbol name (without "i-" prefix).
 * @param {Object} [options={}]
 * @param {string} [options.className] - Additional CSS class(es).
 * @param {'xs'|'sm'|'md'|'lg'|'xl'} [options.size] - Token size key.
 * @param {number|string} [options.strokeWidth] - Optional --icon-stroke override.
 * @returns {string}
 */
export const renderIcon = (name, options = {}) => {
  if (import.meta.env?.DEV && !Object.hasOwn(ICON_SYMBOLS, name)) {
    throw new Error(`Unknown icon symbol: "${String(name)}"`);
  }
  const { classList, strokeWidth } = resolveIconMeta(options);
  const attrs = [`class="${esc(classList)}"`, 'aria-hidden="true"'];
  if (strokeWidth) {
    attrs.push(`style="--icon-stroke: ${esc(strokeWidth)}"`);
  }
  return `<svg ${attrs.join(" ")}><use href="#i-${esc(name)}"></use></svg>`;
};
