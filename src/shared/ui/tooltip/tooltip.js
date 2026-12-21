/**
 * Palette Studio - Unified Top-Layer Tooltip Component
 * Renders a high-contrast pill using semantic theme tokens for [data-tooltip] and [title] elements.
 */

import {
  closeManualPopover,
  openManualPopover,
} from "../../lib/manual-popover.js";
import { SUPPORTS_POPOVER } from "../../lib/supports-popover.js";

const SHOW_DELAY_MS = 200;
const WARM_WINDOW_MS = 350;
// Aligned with --space-2 (8px) spacing grid token.
const VIEWPORT_MARGIN_PX = 8;
const ANCHOR_GAP_PX = 8;
const WHITESPACE_RE = /\s+/u;

let tooltipIdCounter = 0;

const syncNativeTitleToDataTooltip = (el) => {
  if (!(el instanceof HTMLElement)) {
    return;
  }
  const nativeTitle = el.getAttribute("title");
  if (!nativeTitle) {
    return;
  }
  el.setAttribute("data-tooltip", nativeTitle);
  if (!(el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby"))) {
    el.setAttribute("aria-label", nativeTitle);
  }
  el.removeAttribute("title");
};

const findTooltipAnchor = (startEl) => {
  let node = startEl instanceof Element ? startEl : null;
  while (node && node !== document.documentElement) {
    if (node instanceof HTMLElement) {
      syncNativeTitleToDataTooltip(node);
    }
    const text = node.getAttribute("data-tooltip");
    if (text) {
      return { anchor: node, text };
    }
    node = node.parentElement;
  }
  return null;
};

const positionTooltip = (
  anchorEl,
  tipEl,
  rect = anchorEl.getBoundingClientRect()
) => {
  if (rect.width === 0 && rect.height === 0) {
    return false;
  }

  const tipRect = tipEl.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const maxLeft = Math.max(
    VIEWPORT_MARGIN_PX,
    window.innerWidth - tipRect.width - VIEWPORT_MARGIN_PX
  );
  const left = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(maxLeft, centerX - tipRect.width / 2)
  );

  let top = rect.top - tipRect.height - ANCHOR_GAP_PX;
  if (top < VIEWPORT_MARGIN_PX) {
    top = rect.bottom + ANCHOR_GAP_PX;
  }
  const maxTop = Math.max(
    VIEWPORT_MARGIN_PX,
    window.innerHeight - tipRect.height - VIEWPORT_MARGIN_PX
  );
  top = Math.max(VIEWPORT_MARGIN_PX, Math.min(maxTop, top));

  tipEl.style.setProperty("--tooltip-inline", `${Math.round(left)}px`);
  tipEl.style.setProperty("--tooltip-block", `${Math.round(top)}px`);
  return true;
};

const addDescribedBy = (anchorEl, tooltipId) => {
  const existing = anchorEl.getAttribute("aria-describedby") ?? "";
  const tokens = existing ? existing.split(WHITESPACE_RE).filter(Boolean) : [];
  if (!tokens.includes(tooltipId)) {
    tokens.push(tooltipId);
    anchorEl.setAttribute("aria-describedby", tokens.join(" "));
  }
};

const removeDescribedBy = (anchorEl, tooltipId) => {
  if (!anchorEl) {
    return;
  }
  const existing = anchorEl.getAttribute("aria-describedby");
  if (!existing) {
    return;
  }
  const next = existing
    .split(WHITESPACE_RE)
    .filter((token) => token && token !== tooltipId);
  if (next.length > 0) {
    anchorEl.setAttribute("aria-describedby", next.join(" "));
  } else {
    anchorEl.removeAttribute("aria-describedby");
  }
};

/**
 * Initializes delegated tooltip handling for [data-tooltip] and [title].
 * State is scoped per instance so multiple roots do not collide.
 * @param {Document|HTMLElement} [rootEl=document]
 * @returns {{ destroy: () => void }}
 */
export const initTooltips = (rootEl = document) => {
  if (typeof document === "undefined" || !rootEl) {
    return {
      destroy: () => {
        /* noop */
      },
    };
  }

  tooltipIdCounter += 1;
  const tooltipId = `ui-tooltip-${tooltipIdCounter}`;

  let tooltipEl = null;
  let currentAnchorEl = null;
  let pendingAnchorEl = null;
  let currentText = "";
  let showTimer = null;
  let lastHideAt = 0;

  const abortController = new AbortController();
  const { signal } = abortController;

  const ensureTooltipEl = () => {
    if (tooltipEl?.isConnected) {
      return tooltipEl;
    }
    const el = document.createElement("div");
    el.id = tooltipId;
    el.className = "ui-overlay-pill ui-tooltip";
    el.setAttribute("role", "tooltip");
    if (SUPPORTS_POPOVER) {
      el.setAttribute("popover", "manual");
    }
    document.body.appendChild(el);
    tooltipEl = el;
    return el;
  };

  const clearPendingTimer = () => {
    if (showTimer !== null) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    pendingAnchorEl = null;
  };

  const showTooltip = (anchorEl, text) => {
    if (!(anchorEl && text)) {
      return;
    }
    const anchorRect = anchorEl.getBoundingClientRect();
    if (anchorRect.width === 0 && anchorRect.height === 0) {
      hideTooltip();
      return;
    }
    clearPendingTimer();
    if (currentAnchorEl && currentAnchorEl !== anchorEl) {
      removeDescribedBy(currentAnchorEl, tooltipId);
    }
    currentAnchorEl = anchorEl;
    currentText = text;
    const tipEl = ensureTooltipEl();
    tipEl.textContent = text;
    if (anchorEl.getAttribute("aria-label") !== text) {
      addDescribedBy(anchorEl, tooltipId);
    }
    openManualPopover(tipEl);
    positionTooltip(anchorEl, tipEl, anchorRect);
  };

  const hideTooltip = () => {
    clearPendingTimer();
    if (currentAnchorEl) {
      removeDescribedBy(currentAnchorEl, tooltipId);
      lastHideAt = Date.now();
    }
    currentAnchorEl = null;
    currentText = "";
    closeManualPopover(tooltipEl);
  };

  const scheduleShow = (anchor, text, immediate = false) => {
    if (currentAnchorEl === anchor) {
      if (text !== currentText) {
        showTooltip(anchor, text);
      }
      return;
    }
    if (!immediate && pendingAnchorEl === anchor) {
      return;
    }
    clearPendingTimer();
    const isWarm = Date.now() - lastHideAt < WARM_WINDOW_MS;
    if (immediate || isWarm) {
      showTooltip(anchor, text);
      return;
    }
    pendingAnchorEl = anchor;
    showTimer = setTimeout(() => {
      if (pendingAnchorEl === anchor && anchor.isConnected) {
        syncNativeTitleToDataTooltip(anchor);
        const freshText = anchor.getAttribute("data-tooltip") ?? text;
        showTooltip(anchor, freshText);
      }
    }, SHOW_DELAY_MS);
  };

  const handleLeave = (related) => {
    const activeAnchor = currentAnchorEl ?? pendingAnchorEl;
    if (!activeAnchor) {
      return;
    }
    if (related instanceof Node && activeAnchor.contains(related)) {
      return;
    }
    hideTooltip();
  };

  rootEl.addEventListener(
    "pointerover",
    (e) => {
      const hit = findTooltipAnchor(e.target);
      if (!hit) {
        return;
      }
      scheduleShow(hit.anchor, hit.text, false);
    },
    { signal }
  );

  rootEl.addEventListener("pointerout", (e) => handleLeave(e.relatedTarget), {
    signal,
  });

  rootEl.addEventListener(
    "focusin",
    (e) => {
      const hit = findTooltipAnchor(e.target);
      if (!hit) {
        return;
      }
      scheduleShow(hit.anchor, hit.text, true);
    },
    { signal }
  );

  rootEl.addEventListener("focusout", (e) => handleLeave(e.relatedTarget), {
    signal,
  });

  rootEl.addEventListener("pointerdown", hideTooltip, { signal });
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && (currentAnchorEl || pendingAnchorEl)) {
        hideTooltip();
      }
    },
    { signal }
  );
  window.addEventListener("scroll", hideTooltip, {
    capture: true,
    passive: true,
    signal,
  });

  return {
    destroy: () => {
      hideTooltip();
      abortController.abort();
      tooltipEl?.remove();
      tooltipEl = null;
    },
  };
};
