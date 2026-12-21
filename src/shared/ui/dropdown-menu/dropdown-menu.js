/**
 * Palette Studio - Accessible Dropdown Controller
 * Combines setupAnchoredPopover with full keyboard navigation
 * (ArrowDown / ArrowUp / Home / End / Enter / Escape) and state syncing.
 */

import { setupAnchoredPopover } from "../popover/anchored-popover.js";

const ALL_OPTIONS_SELECTOR =
  '.dropdown-option, [role="option"], [role="menuitem"]';

const OPTION_SELECTOR =
  '.dropdown-option:not(:disabled):not([aria-disabled="true"]), [role="option"]:not(:disabled):not([aria-disabled="true"]), [role="menuitem"]:not(:disabled):not([aria-disabled="true"])';

const resolveContainerEl = (target) => {
  if (typeof target === "string" && typeof document !== "undefined") {
    return document.querySelector(target);
  }
  if (target && typeof target === "object" && "nodeType" in target) {
    return target;
  }
  return null;
};

const ensureDropdownAria = (trigger, menu) => {
  if (!trigger.hasAttribute("aria-haspopup")) {
    trigger.setAttribute("aria-haspopup", "listbox");
  }
  if (!trigger.hasAttribute("aria-expanded")) {
    trigger.setAttribute("aria-expanded", "false");
  }
  if (!menu.hasAttribute("role")) {
    menu.setAttribute("role", "listbox");
  }
};

const resolveInitialDropdownValue = (
  defaultValue,
  menu,
  getOptions,
  readVal
) => {
  if (defaultValue !== null && defaultValue !== undefined) {
    return String(defaultValue);
  }
  const selected = menu.querySelector(".is-selected, [aria-selected='true']");
  if (selected) {
    return readVal(selected);
  }
  const [first] = getOptions();
  return first ? readVal(first) : null;
};

const resolveMenuKeyIndex = (key, currentIdx, count) => {
  if (key === "ArrowDown") {
    return currentIdx < count - 1 ? currentIdx + 1 : 0;
  }
  if (key === "ArrowUp") {
    return currentIdx > 0 ? currentIdx - 1 : count - 1;
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return count - 1;
  }
  return -1;
};

const isItemDisabled = (item) =>
  !item ||
  Boolean(item.disabled) ||
  item.getAttribute("aria-disabled") === "true";

/**
 * Sets up an accessible dropdown menu controller on an existing DOM container.
 *
 * @param {HTMLElement|string|null} target - Container element or CSS selector.
 * @param {Object} [options={}]
 * @param {string|number|null} [options.defaultValue=null] - Initial selected value.
 * @param {((value: string, item: Element) => void)|null} [options.onChange=null] - Fired when selection changes.
 * @param {'start'|'end'} [options.align='start'] - Popover fallback alignment.
 * @param {number} [options.offsetPx=6] - Popover fallback vertical offset.
 * @returns {{ element: HTMLElement, trigger: HTMLElement, menu: HTMLElement, open: () => void, close: () => void, toggle: () => void, isOpen: () => boolean, getValue: () => string|null, setValue: (val: string|number|null, triggerChange?: boolean) => void, destroy: () => void }|null}
 */
export const setupDropdown = (target, options = {}) => {
  const containerEl = resolveContainerEl(target);
  if (!containerEl) {
    return null;
  }

  const trigger =
    containerEl.querySelector(".dropdown-trigger") ||
    containerEl.firstElementChild;
  const menu =
    containerEl.querySelector(".dropdown-panel") ||
    containerEl.lastElementChild;

  if (!(trigger && menu) || trigger === menu) {
    return null;
  }

  const {
    defaultValue = null,
    onChange = null,
    align = "start",
    offsetPx = 6,
  } = options ?? {};

  const labelEl = trigger.querySelector(".dropdown-label");
  ensureDropdownAria(trigger, menu);

  const itemRole = menu.getAttribute("role") === "menu" ? "menuitem" : "option";
  const getAllOptions = () =>
    Array.from(menu.querySelectorAll(ALL_OPTIONS_SELECTOR));
  const getOptions = () => Array.from(menu.querySelectorAll(OPTION_SELECTOR));
  const readVal = (item) =>
    item.dataset.val ?? item.dataset.value ?? item.textContent?.trim() ?? "";

  let activeValue = resolveInitialDropdownValue(
    defaultValue,
    menu,
    getOptions,
    readVal
  );

  const syncDOM = () => {
    let selectedOption = null;
    for (const opt of getAllOptions()) {
      if (!opt.getAttribute("role")) {
        opt.setAttribute("role", itemRole);
      }
      const isSelected =
        !isItemDisabled(opt) &&
        activeValue !== null &&
        String(readVal(opt)) === activeValue;
      opt.classList.toggle("is-selected", isSelected);
      if (itemRole === "option") {
        opt.setAttribute("aria-selected", String(isSelected));
      }
      if (isSelected) {
        selectedOption = opt;
      }
    }
    if (labelEl && selectedOption) {
      labelEl.textContent = selectedOption.textContent?.trim() ?? "";
    }
    return selectedOption;
  };

  const focusSelectedOrFirst = (preferLast = false) => {
    const items = getOptions();
    if (!items.length) {
      return;
    }
    const selected =
      activeValue === null
        ? null
        : items.find((opt) => String(readVal(opt)) === activeValue);
    const targetItem = preferLast ? items.at(-1) : selected || items[0];
    targetItem?.focus();
  };

  const popoverCtrl = setupAnchoredPopover(trigger, menu, {
    stateContainer: containerEl,
    align,
    offsetPx,
  });

  if (!popoverCtrl) {
    return null;
  }

  const setValue = (val, triggerChange = false) => {
    const nextVal = val === null || val === undefined ? null : String(val);
    const changed = activeValue !== nextVal;
    activeValue = nextVal;
    const selectedOption = syncDOM();
    if (changed && triggerChange && typeof onChange === "function") {
      onChange(activeValue, selectedOption);
    }
  };

  const selectItem = (item, restoreFocus = false) => {
    if (isItemDisabled(item)) {
      return;
    }
    const val = readVal(item);
    popoverCtrl.close();
    setValue(val, true);
    if (restoreFocus && typeof trigger.focus === "function") {
      trigger.focus();
    }
  };

  const abortController = new AbortController();
  const { signal } = abortController;

  trigger.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!popoverCtrl.isOpen()) {
          popoverCtrl.open();
        }
        focusSelectedOrFirst(e.key === "ArrowUp");
      }
    },
    { signal }
  );

  menu.addEventListener(
    "click",
    (e) => {
      if (!(e.target instanceof Element)) {
        return;
      }
      const item = e.target.closest(OPTION_SELECTOR);
      if (!(item && menu.contains(item))) {
        return;
      }
      selectItem(item, false);
    },
    { signal }
  );

  menu.addEventListener(
    "keydown",
    (e) => {
      const items = getOptions();
      if (!items.length) {
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        popoverCtrl.close();
        if (typeof trigger.focus === "function") {
          trigger.focus();
        }
        return;
      }

      if (e.key === "Enter" || e.key === " ") {
        const focused = document.activeElement;
        if (
          focused &&
          menu.contains(focused) &&
          focused.matches(OPTION_SELECTOR)
        ) {
          e.preventDefault();
          selectItem(focused, true);
        }
        return;
      }

      const currentIdx = items.indexOf(document.activeElement);
      const nextIdx = resolveMenuKeyIndex(e.key, currentIdx, items.length);
      if (nextIdx >= 0) {
        e.preventDefault();
        items[nextIdx]?.focus();
      }
    },
    { signal }
  );

  syncDOM();

  return {
    element: containerEl,
    trigger,
    menu,
    open: popoverCtrl.open,
    close: popoverCtrl.close,
    toggle: popoverCtrl.toggle,
    isOpen: popoverCtrl.isOpen,
    getValue: () => activeValue,
    setValue,
    destroy() {
      abortController.abort();
      popoverCtrl.destroy();
    },
  };
};
