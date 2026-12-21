/**
 * Palette Studio - Lock Button UI Primitive
 * Synchronizes lock button state, accessibility attributes, and icon display
 * with AbortController-managed click handling.
 */

import { renderIcon } from "../icons/icons.js";

const attachedControllers = new WeakMap();

const syncLockIcons = (btn, locked) => {
  const openIcon = btn.querySelector(".lock-open-icon");
  const closedIcon = btn.querySelector(".lock-closed-icon");

  if (openIcon && closedIcon) {
    openIcon.classList.toggle("is-hidden", locked);
    closedIcon.classList.toggle("is-hidden", !locked);
    return;
  }

  btn.innerHTML = locked
    ? renderIcon("lock-closed", { className: "lock-closed-icon" })
    : renderIcon("lock-open", { className: "lock-open-icon" });
};

/**
 * Updates an existing lock button's visual state, icon, and accessibility attributes.
 * Preserves any custom aria-label already set on the element.
 * @param {HTMLElement|null} btn - Button element.
 * @param {boolean} isLocked - Current locked status.
 */
export const updateLockButtonUI = (btn, isLocked) => {
  if (!btn) {
    return;
  }

  const locked = Boolean(isLocked);

  btn.classList.toggle("is-locked", locked);
  btn.setAttribute("aria-pressed", String(locked));

  if (
    !btn.hasAttribute("aria-label") ||
    btn.dataset.lockDefaultLabel === "true"
  ) {
    btn.dataset.lockDefaultLabel = "true";
    btn.setAttribute("aria-label", locked ? "Unlock" : "Lock");
  }

  syncLockIcons(btn, locked);
};

/**
 * Attaches lock button behavior and click handling to an element.
 * Re-attaching to the same element aborts the previous listener to prevent leaks.
 * @param {HTMLElement|null} btn - Target button element.
 * @param {Object} [options={}]
 * @param {boolean} [options.isLocked=false]
 * @param {string} [options.title] - Native tooltip attribute (also fallback for aria-label if none exists).
 * @param {string} [options.ariaLabel] - Explicit accessible label for the button.
 * @param {boolean} [options.stopPropagation=true] - Whether to stop click event propagation.
 * @param {() => void} [options.onToggle] - Callback invoked on click.
 * @param {AbortSignal} [options.signal] - Optional external AbortSignal for teardown.
 * @returns {{ destroy: () => void }|null} Controller handle for cleanup.
 */
export const attachLockButton = (btn, options = {}) => {
  if (!btn) {
    return null;
  }

  attachedControllers.get(btn)?.abort();

  const {
    isLocked = false,
    title,
    ariaLabel,
    stopPropagation = true,
    onToggle,
    signal: externalSignal,
  } = options;

  if (title !== undefined) {
    btn.setAttribute("title", title);
  }

  if (ariaLabel) {
    delete btn.dataset.lockDefaultLabel;
    btn.setAttribute("aria-label", ariaLabel);
  } else if (title && !btn.hasAttribute("aria-label")) {
    delete btn.dataset.lockDefaultLabel;
    btn.setAttribute("aria-label", title);
  }

  updateLockButtonUI(btn, isLocked);

  const controller = new AbortController();
  const signal = externalSignal
    ? AbortSignal.any([controller.signal, externalSignal])
    : controller.signal;

  attachedControllers.set(btn, controller);

  const handleClick = (event) => {
    if (stopPropagation) {
      event.stopPropagation();
    }
    if (typeof onToggle === "function") {
      onToggle();
    }
  };

  btn.addEventListener("click", handleClick, { signal });

  return {
    destroy: () => {
      controller.abort();
      if (attachedControllers.get(btn) === controller) {
        attachedControllers.delete(btn);
      }
    },
  };
};
