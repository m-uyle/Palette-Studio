/**
 * Palette Studio - Manual Popover API Helpers
 * Shared show/hide helpers for Top Layer manual popovers (tooltip, toast)
 * with graceful fallback to the .is-visible state class.
 */

import { SUPPORTS_POPOVER } from "./supports-popover.js";

/**
 * Shows a manual popover element in the Top Layer, falling back to .is-visible.
 * @param {HTMLElement|null} el
 */
export const openManualPopover = (el) => {
  if (!el) {
    return;
  }
  if (!SUPPORTS_POPOVER) {
    el.classList.add("is-visible");
    return;
  }
  try {
    if (!el.matches(":popover-open")) {
      el.showPopover();
    }
  } catch {
    el.classList.add("is-visible");
  }
};

/**
 * Hides a manual popover element and clears the .is-visible fallback class.
 * @param {HTMLElement|null} el
 */
export const closeManualPopover = (el) => {
  if (!el) {
    return;
  }
  if (SUPPORTS_POPOVER) {
    try {
      if (el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch {
      /* ignore detached element */
    }
  }
  el.classList.remove("is-visible");
};
