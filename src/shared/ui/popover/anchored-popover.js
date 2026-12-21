/**
 * Palette Studio - Native Top Layer Popover & CSS Anchor Positioning Helper
 * Delegates positioning to CSS Anchor Positioning (position-area) when supported,
 * and computes fallback coordinates via custom properties in unsupported browsers.
 */

import { SUPPORTS_POPOVER } from "../../lib/supports-popover.js";

const FALLBACK_WIDTH_PX = 220;
const FALLBACK_HEIGHT_PX = 180;
const VIEWPORT_MARGIN_PX = 8;
const DEFAULT_OFFSET_PX = 8;

let anchorCounter = 0;

const SUPPORTS_ANCHOR =
  typeof CSS !== "undefined" &&
  typeof CSS.supports === "function" &&
  CSS.supports("position-area", "block-end");

/**
 * Computes fallback fixed coordinates only when CSS Anchor Positioning is unavailable.
 * @param {HTMLElement} triggerEl
 * @param {HTMLElement} popoverEl
 * @param {'start'|'end'} align
 * @param {number} offsetPx
 */
const positionFallback = (triggerEl, popoverEl, align, offsetPx) => {
  if (
    typeof window === "undefined" ||
    typeof triggerEl.getBoundingClientRect !== "function"
  ) {
    return;
  }

  const triggerRect = triggerEl.getBoundingClientRect();
  const popRect = popoverEl.getBoundingClientRect();
  const popWidth = popRect.width || triggerRect.width || FALLBACK_WIDTH_PX;
  const popHeight = popRect.height || FALLBACK_HEIGHT_PX;

  let top = triggerRect.bottom + offsetPx;
  if (
    top + popHeight > window.innerHeight - VIEWPORT_MARGIN_PX &&
    triggerRect.top > popHeight
  ) {
    top = triggerRect.top - popHeight - offsetPx;
  }

  let left = align === "end" ? triggerRect.right - popWidth : triggerRect.left;
  const maxLeft = window.innerWidth - popWidth - VIEWPORT_MARGIN_PX;
  left = Math.max(VIEWPORT_MARGIN_PX, Math.min(maxLeft, left));

  popoverEl.style.setProperty("--popover-inset-block", `${Math.round(top)}px`);
  popoverEl.style.setProperty(
    "--popover-inset-inline",
    `${Math.round(left)}px`
  );
  popoverEl.dataset.popoverFallback = "true";
};

const clearFallbackPosition = (popoverEl) => {
  popoverEl.style.removeProperty("--popover-inset-block");
  popoverEl.style.removeProperty("--popover-inset-inline");
  delete popoverEl.dataset.popoverFallback;
};

/**
 * Attaches native Top Layer popover behavior with CSS Anchor Positioning.
 *
 * @param {HTMLElement|null} triggerEl - Trigger button element.
 * @param {HTMLElement|null} popoverEl - Popover panel element.
 * @param {Object} [options={}]
 * @param {'auto'|'manual'} [options.popoverMode='auto']
 * @param {HTMLElement|null} [options.stateContainer=null] - Element receiving .is-open state class.
 * @param {'start'|'end'} [options.align='start'] - Horizontal alignment for legacy fallback.
 * @param {number} [options.offsetPx=8] - Gap between trigger and popover in legacy fallback.
 * @param {((isOpen: boolean) => void)|null} [options.onOpenChange=null]
 * @returns {{ open: () => void, close: () => void, toggle: () => void, isOpen: () => boolean, destroy: () => void }|null}
 */
export const setupAnchoredPopover = (triggerEl, popoverEl, options = {}) => {
  if (!(triggerEl && popoverEl)) {
    return null;
  }

  const {
    popoverMode = "auto",
    stateContainer = null,
    align = "start",
    offsetPx = DEFAULT_OFFSET_PX,
    onOpenChange = null,
  } = options;

  const prevPopoverAttr = popoverEl.getAttribute("popover");
  popoverEl.setAttribute("popover", popoverMode);

  if (SUPPORTS_ANCHOR) {
    anchorCounter += 1;
    const anchorId = `--ps-anchor-${anchorCounter}`;
    triggerEl.style.anchorName = anchorId;
    popoverEl.style.positionAnchor = anchorId;
  }

  const abortController = new AbortController();
  const { signal } = abortController;

  const isOpen = () => {
    if (SUPPORTS_POPOVER) {
      return popoverEl.matches(":popover-open");
    }
    return popoverEl.classList.contains("is-open");
  };

  let fallbackListenersAbort = null;
  const bindFallbackPositioning = () => {
    if (SUPPORTS_ANCHOR) {
      return;
    }
    positionFallback(triggerEl, popoverEl, align, offsetPx);
    fallbackListenersAbort?.abort();
    fallbackListenersAbort = new AbortController();
    const reposition = () =>
      positionFallback(triggerEl, popoverEl, align, offsetPx);
    window.addEventListener("resize", reposition, {
      passive: true,
      signal: fallbackListenersAbort.signal,
    });
    window.addEventListener("scroll", reposition, {
      capture: true,
      passive: true,
      signal: fallbackListenersAbort.signal,
    });
  };

  const unbindFallbackPositioning = () => {
    fallbackListenersAbort?.abort();
    fallbackListenersAbort = null;
  };

  const syncState = (nextOpen) => {
    stateContainer?.classList.toggle("is-open", nextOpen);
    triggerEl.setAttribute("aria-expanded", String(nextOpen));
    if (nextOpen) {
      bindFallbackPositioning();
    } else {
      unbindFallbackPositioning();
    }
    onOpenChange?.(nextOpen);
  };

  const open = () => {
    if (isOpen()) {
      return;
    }
    if (SUPPORTS_POPOVER && typeof popoverEl.showPopover === "function") {
      popoverEl.showPopover();
    } else {
      popoverEl.classList.add("is-open");
      syncState(true);
    }
  };

  const close = () => {
    if (!isOpen()) {
      return;
    }
    if (SUPPORTS_POPOVER && typeof popoverEl.hidePopover === "function") {
      popoverEl.hidePopover();
    } else {
      popoverEl.classList.remove("is-open");
      syncState(false);
    }
  };

  const toggle = () => {
    if (SUPPORTS_POPOVER && typeof popoverEl.togglePopover === "function") {
      popoverEl.togglePopover();
    } else if (isOpen()) {
      close();
    } else {
      open();
    }
  };

  if (SUPPORTS_POPOVER) {
    popoverEl.addEventListener(
      "toggle",
      (event) => {
        syncState(event.newState === "open");
      },
      { signal }
    );
  } else {
    document.addEventListener(
      "click",
      (event) => {
        if (
          isOpen() &&
          !popoverEl.contains(event.target) &&
          !triggerEl.contains(event.target)
        ) {
          close();
        }
      },
      { signal }
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && isOpen()) {
          event.stopPropagation();
          close();
          triggerEl.focus();
        }
      },
      { signal }
    );
  }

  triggerEl.setAttribute("aria-expanded", String(isOpen()));

  // Track open state on pointerdown so popover="auto" light-dismiss
  // doesn't close and immediately re-open the popover on the same click.
  let wasOpenOnPointerDown = false;
  triggerEl.addEventListener(
    "pointerdown",
    () => {
      wasOpenOnPointerDown = isOpen();
    },
    { signal }
  );

  triggerEl.addEventListener(
    "click",
    (event) => {
      if (event.detail > 0 && wasOpenOnPointerDown) {
        wasOpenOnPointerDown = false;
        close();
        return;
      }
      wasOpenOnPointerDown = false;
      toggle();
    },
    { signal }
  );

  return {
    open,
    close,
    toggle,
    isOpen,
    destroy() {
      close();
      unbindFallbackPositioning();
      clearFallbackPosition(popoverEl);
      abortController.abort();
      if (SUPPORTS_ANCHOR) {
        triggerEl.style.anchorName = "";
        popoverEl.style.positionAnchor = "";
      }
      if (prevPopoverAttr === null) {
        popoverEl.removeAttribute("popover");
      } else {
        popoverEl.setAttribute("popover", prevPopoverAttr);
      }
    },
  };
};
