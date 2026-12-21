/**
 * Palette Studio - Universal Drag-to-Scrub Utility
 * Horizontal pointer scrubbing with floating delta badge, keyboard accessibility,
 * and optional double-click inline numeric input.
 */

import { SUPPORTS_POPOVER } from "../../lib/supports-popover.js";

const NON_NUM_RE = /[^\d.-]/gu;
const UNICODE_MINUS_RE = /\u2212/gu;

const NOOP = () => {
  /* no-op */
};
NOOP.destroy = NOOP;

export const clamp = (val, min, max) => Math.min(max, Math.max(min, val));

export const snapToStep = (val, step) => {
  if (!Number.isFinite(step) || step <= 0 || Number.isInteger(step)) {
    return Math.round(val);
  }
  const snapped = Math.round(val / step) * step;
  const stepStr = step.toString();
  let decimals = 0;
  if (stepStr.includes("e-")) {
    decimals = Number.parseInt(stepStr.split("e-")[1], 10);
  } else {
    decimals = (stepStr.split(".")[1] ?? "").length;
  }
  return Number(snapped.toFixed(decimals));
};

export const defaultScrubParser = (str) => {
  const normalized = String(str ?? "").replace(UNICODE_MINUS_RE, "-");
  const parsed = Number.parseFloat(normalized.replace(NON_NUM_RE, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const showBadgePopover = (badge) => {
  if (!badge) {
    return;
  }
  if (!badge.getAttribute("popover")) {
    badge.setAttribute("popover", "manual");
  }
  if (SUPPORTS_POPOVER) {
    try {
      if (!badge.matches(":popover-open")) {
        badge.showPopover();
      }
      return;
    } catch {
      // Fallback to class toggle if popover fails
    }
  }
  badge.classList.add("visible");
};

const hideBadgePopover = (badge) => {
  if (!badge) {
    return;
  }
  if (SUPPORTS_POPOVER) {
    try {
      if (badge.matches(":popover-open")) {
        badge.hidePopover();
      }
    } catch {
      // Ignore detached element
    }
  }
  badge.classList.remove("visible");
};

const setBadgePosition = (badge, x, y) => {
  badge.style.setProperty("--scrub-x", `${x}px`);
  badge.style.setProperty("--scrub-y", `${y}px`);
};

const getScrubBadge = (badgeElement, createIfMissing = true) => {
  if (badgeElement) {
    return badgeElement;
  }
  if (typeof document === "undefined" || !document.body) {
    return null;
  }
  let badge = document.querySelector("#scrub-badge");
  if (!badge && createIfMissing) {
    badge = document.createElement("div");
    badge.id = "scrub-badge";
    badge.className = "scrub-floating-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.setAttribute("popover", "manual");
    document.body.appendChild(badge);
  }
  return badge;
};

const parseFiniteNumber = (raw) => {
  if (raw === "" || raw === null || raw === undefined) {
    return null;
  }
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
};

const resolveAdapter = (slider, adapter) => {
  if (adapter) {
    return adapter;
  }
  if (!slider) {
    return null;
  }
  return {
    getValue: () => parseFiniteNumber(slider.value),
    getMax: () => parseFiniteNumber(slider.max),
    getAriaLabel: () => slider.getAttribute("aria-label"),
    setValue: (snapped) => {
      slider.value = String(snapped);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    },
  };
};

const ADJUST_KEYS = new Set([
  "ArrowUp",
  "ArrowRight",
  "ArrowDown",
  "ArrowLeft",
  "PageUp",
  "PageDown",
  "Home",
  "End",
]);
const INCREMENT_KEYS = new Set(["ArrowUp", "ArrowRight", "PageUp"]);

const resolveMultiplier = (e) => {
  if (e.key === "PageUp" || e.key === "PageDown" || e.shiftKey) {
    return 10;
  }
  return e.altKey ? 0.1 : 1;
};

/**
 * Attaches drag-to-scrub, optional double-click inline input, and keyboard spinbutton
 * behavior to an existing target element.
 *
 * @param {HTMLElement} targetSpan - The element that triggers scrubbing and displays the value.
 * @param {HTMLInputElement | null} slider - Associated range slider to synchronize (or null if `options.adapter` is provided).
 * @param {Object} [options={}]
 * @param {number} [options.min=0]
 * @param {number} [options.max=100]
 * @param {number} [options.step=1]
 * @param {Function} [options.parser]
 * @param {Function} [options.formatForInput]
 * @param {Function} [options.parseFromInput]
 * @param {Function} [options.deltaFormatter]
 * @param {Function} [options.onCommit] - Called when the value actually changes and commits.
 * @param {Function | null} [options.onInput]
 * @param {HTMLElement | null} [options.badgeElement]
 * @param {boolean} [options.enableKeyboard=true]
 * @param {boolean} [options.enableInlineEdit=true]
 * @param {{ getValue: () => number | null, setValue: (val: number) => void, getMax?: () => number | null, getAriaLabel?: () => string | null } | null} [options.adapter]
 * @returns {Function & { destroy: Function }} Cleanup teardown function.
 */
export function setupScrubber(targetSpan, slider, options = {}) {
  const {
    min = 0,
    max = 100,
    step = 1,
    parser = defaultScrubParser,
    formatForInput = (val) => String(val),
    parseFromInput = (str) => Number.parseFloat(str),
    deltaFormatter = (d) => (d > 0 ? `+${Math.round(d)}` : `${Math.round(d)}`),
    onCommit = NOOP,
    onInput = null,
    badgeElement = null,
    enableKeyboard = true,
    enableInlineEdit = true,
    adapter = null,
  } = options;

  const valueAdapter = resolveAdapter(slider, adapter);
  if (!(targetSpan && valueAdapter)) {
    return NOOP;
  }

  const abortController = new AbortController();
  const { signal } = abortController;

  const getLimitMax = () => valueAdapter.getMax?.() ?? max;

  const getCurrentValue = () => {
    const fromAdapter = valueAdapter.getValue();
    return fromAdapter ?? parser(targetSpan.textContent);
  };

  const updateAria = (val) => {
    targetSpan.setAttribute("aria-valuemax", String(getLimitMax()));
    targetSpan.setAttribute("aria-valuenow", String(val));
  };

  const applyValue = (rawVal, { emitCommit = false } = {}) => {
    const prevVal = getCurrentValue();
    const clamped = clamp(rawVal, min, getLimitMax());
    const snapped = snapToStep(clamped, step);
    valueAdapter.setValue(snapped);
    const syncedVal = valueAdapter.getValue() ?? snapped;
    if (typeof onInput === "function") {
      onInput(syncedVal);
    }
    updateAria(syncedVal);
    if (emitCommit && syncedVal !== prevVal) {
      onCommit();
    }
    return syncedVal;
  };

  // Initial ARIA spinbutton attributes
  if (!targetSpan.getAttribute("role")) {
    targetSpan.setAttribute("role", "spinbutton");
  }
  if (
    !(
      targetSpan.getAttribute("aria-label") ||
      targetSpan.getAttribute("aria-labelledby")
    )
  ) {
    const propLabel =
      targetSpan.dataset.prop || valueAdapter.getAriaLabel?.() || "Value";
    targetSpan.setAttribute("aria-label", propLabel);
  }
  if (!targetSpan.hasAttribute("tabindex")) {
    targetSpan.setAttribute("tabindex", "0");
  }
  targetSpan.setAttribute("aria-valuemin", String(min));
  updateAria(getCurrentValue());

  let activeInlineInput = null;
  let activeInputAbort = null;

  // 1. Pointer Drag-to-Scrub
  const onPointerDown = (e) => {
    if (e.target.tagName === "INPUT" || e.button !== 0) {
      return;
    }
    const activePointerId = e.pointerId;
    const startX = e.clientX;
    const startVal = getCurrentValue();
    let lastAppliedVal = startVal;
    let didChange = false;

    try {
      targetSpan.setPointerCapture(activePointerId);
    } catch {
      /* ignore pointer capture error */
    }

    const scrubBadge = getScrubBadge(badgeElement, true);
    if (scrubBadge) {
      showBadgePopover(scrubBadge);
      setBadgePosition(scrubBadge, e.clientX, e.clientY);
      scrubBadge.textContent = deltaFormatter(0);
    }

    const onMove = (moveE) => {
      if (moveE.pointerId !== activePointerId) {
        return;
      }
      const fine = resolveMultiplier(moveE);
      const deltaX = moveE.clientX - startX;
      const nextVal = applyValue(startVal + deltaX * (step * fine));
      if (nextVal !== lastAppliedVal) {
        lastAppliedVal = nextVal;
        didChange = true;
      }
      if (scrubBadge) {
        setBadgePosition(scrubBadge, moveE.clientX, moveE.clientY);
        scrubBadge.textContent = deltaFormatter(nextVal - startVal);
      }
    };

    const onUp = (upE) => {
      if (upE?.pointerId !== undefined && upE.pointerId !== activePointerId) {
        return;
      }
      if (scrubBadge) {
        hideBadgePopover(scrubBadge);
      }
      try {
        targetSpan.releasePointerCapture(activePointerId);
      } catch {
        /* ignore pointer release error */
      }
      targetSpan.removeEventListener("pointermove", onMove);
      targetSpan.removeEventListener("pointerup", onUp);
      targetSpan.removeEventListener("pointercancel", onUp);
      if (didChange) {
        onCommit();
      }
    };

    targetSpan.addEventListener("pointermove", onMove, { signal });
    targetSpan.addEventListener("pointerup", onUp, { signal });
    targetSpan.addEventListener("pointercancel", onUp, { signal });
  };

  targetSpan.addEventListener("pointerdown", onPointerDown, { signal });

  // 2. Optional Double-Click Inline Input
  const openInlineInput = () => {
    const curNum = getCurrentValue();
    const input = document.createElement("input");
    input.type = "text";
    input.className = "inline-num-input";
    input.setAttribute("aria-label", "Edit value");
    input.value = String(formatForInput(curNum));

    const inputAbort = new AbortController();
    activeInputAbort = inputAbort;
    activeInlineInput = input;
    targetSpan.replaceWith(input);
    input.focus();
    input.select();

    let finished = false;
    const restoreTarget = () => {
      inputAbort.abort();
      if (activeInputAbort === inputAbort) {
        activeInputAbort = null;
      }
      if (input.parentNode) {
        input.replaceWith(targetSpan);
      }
      activeInlineInput = null;
      try {
        targetSpan.focus();
      } catch {
        /* ignore focus error */
      }
    };

    const commitInput = () => {
      if (finished) {
        return;
      }
      finished = true;
      const parsed = parseFromInput(input.value);
      if (Number.isFinite(parsed)) {
        applyValue(parsed, { emitCommit: true });
      }
      restoreTarget();
    };

    input.addEventListener("blur", commitInput, {
      once: true,
      signal: inputAbort.signal,
    });
    input.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitInput();
        } else if (e.key === "Escape") {
          finished = true;
          restoreTarget();
        }
      },
      { signal: inputAbort.signal }
    );
  };

  if (enableInlineEdit) {
    targetSpan.addEventListener("dblclick", openInlineInput, { signal });
  }

  // 3. Accessible Keyboard Navigation
  const onKeyDown = (e) => {
    if (!ADJUST_KEYS.has(e.key)) {
      return;
    }
    e.preventDefault();

    if (e.key === "Home") {
      applyValue(min, { emitCommit: true });
      return;
    }
    if (e.key === "End") {
      applyValue(getLimitMax(), { emitCommit: true });
      return;
    }

    const curVal = getCurrentValue();
    const multiplier = resolveMultiplier(e);
    const sign = INCREMENT_KEYS.has(e.key) ? 1 : -1;
    applyValue(curVal + step * multiplier * sign, { emitCommit: true });
  };

  if (enableKeyboard) {
    targetSpan.addEventListener("keydown", onKeyDown, { signal });
  }

  // 4. Teardown / Cleanup
  const cleanup = () => {
    abortController.abort();
    activeInputAbort?.abort();
    activeInputAbort = null;
    const scrubBadge = getScrubBadge(badgeElement, false);
    if (scrubBadge) {
      hideBadgePopover(scrubBadge);
    }
    if (activeInlineInput?.parentNode) {
      activeInlineInput.replaceWith(targetSpan);
      activeInlineInput = null;
    }
  };
  cleanup.destroy = cleanup;

  return cleanup;
}
