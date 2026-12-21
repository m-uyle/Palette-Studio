/**
 * Palette Studio - Slide Switcher Controller
 * Segmented option controller with click delegation, roving tabindex,
 * and ArrowLeft / ArrowRight / ArrowUp / ArrowDown / Home / End keyboard navigation.
 */

const createPillObserver = (containerEl, buttons, onResize) => {
  if (typeof ResizeObserver !== "function") {
    return null;
  }
  const observer = new ResizeObserver(onResize);
  observer.observe(containerEl);
  for (const btn of buttons) {
    observer.observe(btn);
  }
  return observer;
};

const attachHoverPill = (containerEl, pillEl, signal) => {
  let hoverEl = containerEl.querySelector(":scope > .slide-switcher-hover");
  if (!hoverEl) {
    hoverEl = document.createElement("span");
    hoverEl.className = "slide-switcher-hover";
    hoverEl.setAttribute("aria-hidden", "true");
    pillEl.before(hoverEl);
  }

  const hideHover = () => {
    delete hoverEl.dataset.visible;
  };

  containerEl.addEventListener(
    "pointerover",
    (e) => {
      const btn = e.target.closest?.(".slide-option") ?? null;
      const isInactive =
        btn &&
        btn.parentElement === containerEl &&
        !btn.classList.contains("is-selected") &&
        !btn.disabled &&
        btn.getAttribute("aria-disabled") !== "true";
      if (!isInactive) {
        hideHover();
        return;
      }
      const maxExtend = btn.offsetHeight / 2;
      const prevBtn = btn.previousElementSibling;
      const nextBtn = btn.nextElementSibling;
      const extendLeft = prevBtn?.classList.contains("is-selected")
        ? Math.min(maxExtend, prevBtn.offsetWidth / 2)
        : 0;
      const extendRight = nextBtn?.classList.contains("is-selected")
        ? Math.min(maxExtend, nextBtn.offsetWidth / 2)
        : 0;
      hoverEl.toggleAttribute("data-flat-left", extendLeft > 0);
      hoverEl.toggleAttribute("data-flat-right", extendRight > 0);
      hoverEl.style.setProperty(
        "--hover-x",
        `${btn.offsetLeft - extendLeft}px`
      );
      hoverEl.style.setProperty(
        "--hover-w",
        `${btn.offsetWidth + extendLeft + extendRight}px`
      );
      hoverEl.dataset.visible = "true";
    },
    { signal }
  );

  containerEl.addEventListener("pointerleave", hideHover, { signal });
  return hideHover;
};

const attachFolderCornerSync = (containerEl, pillEl, signal) => {
  const shellEl = containerEl.closest(".folder-tabs-shell");
  if (!shellEl) {
    return null;
  }

  let rafId = 0;
  let startedAt = 0;
  let cachedTabR = 16;
  let cachedLeft = 0;
  let cachedRight = 0;
  let cachedIsRtl = false;
  let lastStartR = "";
  let lastEndR = "";

  const stop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const refreshMetrics = () => {
    cachedTabR = Math.max(containerEl.offsetHeight / 2, 1);
    const containerRect = containerEl.getBoundingClientRect();
    cachedLeft = containerRect.left;
    cachedRight = containerRect.right;
    cachedIsRtl = getComputedStyle(containerEl).direction === "rtl";
    return containerRect.width > 0;
  };

  const syncFrame = () => {
    const pillRect = pillEl.getBoundingClientRect();
    if (pillRect.width <= 0) {
      return;
    }
    const leftDist = Math.max(0, pillRect.left - cachedLeft);
    const rightDist = Math.max(0, cachedRight - pillRect.right);
    const startDist = cachedIsRtl ? rightDist : leftDist;
    const endDist = cachedIsRtl ? leftDist : rightDist;
    const startR = `${Math.min(startDist, cachedTabR).toFixed(1)}px`;
    const endR = `${Math.min(endDist, cachedTabR).toFixed(1)}px`;

    if (startR !== lastStartR) {
      lastStartR = startR;
      shellEl.style.setProperty("--panel-r-start", startR);
      pillEl.style.setProperty(
        "--fillet-start-opacity",
        String(Math.min(1, startDist / cachedTabR))
      );
    }
    if (endR !== lastEndR) {
      lastEndR = endR;
      shellEl.style.setProperty("--panel-r-end", endR);
      pillEl.style.setProperty(
        "--fillet-end-opacity",
        String(Math.min(1, endDist / cachedTabR))
      );
    }
  };

  const tick = () => {
    syncFrame();
    if (performance.now() - startedAt < 260) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
    }
  };

  const onEnd = (e) => {
    if (e.target === pillEl && e.propertyName === "transform") {
      stop();
      if (refreshMetrics()) {
        syncFrame();
      }
    }
  };

  pillEl.addEventListener("transitionend", onEnd, { signal });
  pillEl.addEventListener("transitioncancel", onEnd, { signal });
  signal.addEventListener("abort", stop, { once: true });

  return () => {
    if (!refreshMetrics()) {
      return;
    }
    syncFrame();
    if (
      containerEl.hasAttribute("data-pill-ready") &&
      typeof requestAnimationFrame === "function"
    ) {
      stop();
      startedAt = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };
};

/**
 * Enhances an existing .slide-switcher DOM container.
 *
 * @param {HTMLElement|null} containerEl - Container element (.slide-switcher).
 * @param {Object} [options={}]
 * @param {string|number|null} [options.defaultValue=null] - Initial active value.
 * @param {((value: string|null) => void)|null} [options.onChange=null] - Fired when user selects a new option.
 * @param {string} [options.ariaLabel=""] - Optional accessible label for the container.
 * @param {"tablist"|"radiogroup"} [options.role] - Explicit ARIA role override for the group and its options.
 * @returns {{ element: HTMLElement|null, getValue: () => string|null, setValue: (val: string|number|null, triggerChange?: boolean) => void, destroy: () => void }}
 */
const markPillReady = (containerEl, signal) => {
  if (typeof requestAnimationFrame !== "function") {
    containerEl.setAttribute("data-pill-ready", "true");
    return;
  }
  requestAnimationFrame(() => {
    if (!signal.aborted) {
      containerEl.setAttribute("data-pill-ready", "true");
    }
  });
};

export const setupSlideSwitcher = (
  containerEl,
  { defaultValue = null, onChange = null, ariaLabel = "", role } = {}
) => {
  if (!containerEl) {
    const noop = () => undefined;
    return {
      element: null,
      getValue: () => null,
      setValue: noop,
      destroy: noop,
    };
  }

  const abortController = new AbortController();
  const { signal } = abortController;
  const effectiveRole = role ?? containerEl.getAttribute("role") ?? "tablist";
  const isRadioGroup = effectiveRole === "radiogroup";
  const optionRole = isRadioGroup ? "radio" : "tab";
  const checkedAttr = isRadioGroup ? "aria-checked" : "aria-selected";
  const staleCheckedAttr = isRadioGroup ? "aria-selected" : "aria-checked";

  if (containerEl.getAttribute("role") !== effectiveRole) {
    containerEl.setAttribute("role", effectiveRole);
  }
  if (ariaLabel && !containerEl.getAttribute("aria-label")) {
    containerEl.setAttribute("aria-label", ariaLabel);
  }

  const enabledOptionSelector =
    '.slide-option:not([disabled]):not([aria-disabled="true"]):not(.is-hidden)';
  const getAllButtons = () =>
    Array.from(containerEl.querySelectorAll(".slide-option"));
  const getEnabledButtons = () =>
    Array.from(containerEl.querySelectorAll(enabledOptionSelector));
  const readVal = (btn) =>
    btn.dataset.val ?? btn.dataset.value ?? btn.dataset.view ?? null;
  const normalizeValue = (val) =>
    val === null || val === undefined ? null : String(val);
  const isSelectedValue = (val) =>
    val !== null && activeValue !== null && val === activeValue;

  let activeValue = normalizeValue(defaultValue);

  if (activeValue === null) {
    const selectedBtn = containerEl.querySelector(
      '.slide-option.is-selected:not([disabled]):not([aria-disabled="true"]):not(.is-hidden)'
    );
    if (selectedBtn) {
      activeValue = readVal(selectedBtn);
    } else {
      const [firstBtn] = getEnabledButtons();
      if (firstBtn) {
        activeValue = readVal(firstBtn);
      }
    }
  }

  const isFolderTabs = containerEl.classList.contains("folder-tabs");
  const pillClass = isFolderTabs ? "folder-tabs-pill" : "slide-switcher-pill";
  let pillEl = containerEl.querySelector(`:scope > .${pillClass}`);
  if (!pillEl) {
    pillEl = document.createElement("span");
    pillEl.className = pillClass;
    pillEl.setAttribute("aria-hidden", "true");
    containerEl.prepend(pillEl);
  }
  const hideHover = isFolderTabs
    ? null
    : attachHoverPill(containerEl, pillEl, signal);
  const syncFolderCorners = isFolderTabs
    ? attachFolderCornerSync(containerEl, pillEl, signal)
    : null;

  const syncPill = () => {
    const selectedBtn = getEnabledButtons().find((btn) =>
      btn.classList.contains("is-selected")
    );
    if (!selectedBtn || selectedBtn.offsetWidth <= 0) {
      pillEl.hidden = true;
      return;
    }
    pillEl.hidden = false;
    pillEl.style.setProperty("--pill-x", `${selectedBtn.offsetLeft}px`);
    pillEl.style.setProperty("--pill-w", `${selectedBtn.offsetWidth}px`);
    syncFolderCorners?.();
  };

  const syncDOM = () => {
    const enabledBtns = getEnabledButtons();
    let hasFocusable = false;

    for (const btn of getAllButtons()) {
      if (btn.getAttribute("role") !== optionRole) {
        btn.setAttribute("role", optionRole);
      }
      const val = readVal(btn);
      const isSelected = isSelectedValue(val);
      btn.classList.toggle("is-selected", isSelected);
      btn.removeAttribute(staleCheckedAttr);
      btn.setAttribute(checkedAttr, String(isSelected));
      const isFocusable = isSelected && enabledBtns.includes(btn);
      if (isFocusable) {
        hasFocusable = true;
      }
      btn.tabIndex = isFocusable ? 0 : -1;
    }

    if (!hasFocusable && enabledBtns.length > 0) {
      enabledBtns[0].tabIndex = 0;
    }
    syncPill();
    hideHover?.();
  };

  const setValue = (val, triggerChange = false) => {
    const nextVal = normalizeValue(val);
    const changed = activeValue !== nextVal;
    activeValue = nextVal;
    syncDOM();
    if (changed && triggerChange && typeof onChange === "function") {
      onChange(activeValue);
    }
  };

  containerEl.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest?.(".slide-option") ?? null;
      const isDisabled =
        !btn ||
        btn.disabled ||
        btn.getAttribute("aria-disabled") === "true" ||
        btn.classList.contains("is-hidden");
      if (isDisabled || btn.parentElement !== containerEl) {
        return;
      }
      const val = readVal(btn);
      if (val === null) {
        return;
      }
      setValue(val, true);
    },
    { signal }
  );

  // Roving tabindex & keyboard navigation
  containerEl.addEventListener(
    "keydown",
    (e) => {
      const enabledBtns = getEnabledButtons();
      if (!enabledBtns.length) {
        return;
      }

      const activeEl = containerEl.ownerDocument?.activeElement ?? null;
      const focusedIdx = enabledBtns.indexOf(activeEl);
      const activeIdx =
        focusedIdx >= 0
          ? focusedIdx
          : enabledBtns.findIndex((btn) => isSelectedValue(readVal(btn)));
      const baseIdx = Math.max(activeIdx, 0);

      let targetBtn = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        targetBtn = enabledBtns[(baseIdx + 1) % enabledBtns.length];
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        targetBtn =
          enabledBtns[(baseIdx - 1 + enabledBtns.length) % enabledBtns.length];
      } else if (e.key === "Home") {
        e.preventDefault();
        [targetBtn] = enabledBtns;
      } else if (e.key === "End") {
        e.preventDefault();
        targetBtn = enabledBtns.at(-1);
      }

      if (targetBtn) {
        targetBtn.focus();
        const val = readVal(targetBtn);
        if (val !== null) {
          setValue(val, true);
        }
      }
    },
    { signal }
  );

  const resizeObserver = createPillObserver(
    containerEl,
    getAllButtons(),
    syncPill
  );

  syncDOM();
  markPillReady(containerEl, signal);

  return {
    element: containerEl,
    getValue: () => activeValue,
    setValue,
    destroy: () => {
      resizeObserver?.disconnect();
      abortController.abort();
      pillEl.remove();
    },
  };
};
