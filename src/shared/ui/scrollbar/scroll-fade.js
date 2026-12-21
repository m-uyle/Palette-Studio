const SCROLL_FADE_THRESHOLD_PX = 2;

const EMPTY_CONTROLLER = Object.freeze({
  destroy: () => {
    /* noop */
  },
});

const SUPPORTS_SCROLL_TIMELINE =
  typeof CSS !== "undefined" &&
  typeof CSS.supports === "function" &&
  CSS.supports("animation-timeline", "scroll()");

/**
 * Attaches scroll-fade edge masks (`data-scroll-fade`) to a scrollable container.
 * Uses pure CSS scroll-driven animations when supported; falls back to
 * scroll/resize-synced `data-fade-top` and `data-fade-bottom` attributes otherwise.
 * @param {HTMLElement | null} scrollEl
 * @returns {{ destroy: () => void }} Controller with deterministic teardown.
 */
export const attachScrollFade = (scrollEl) => {
  if (!scrollEl) {
    return EMPTY_CONTROLLER;
  }

  scrollEl.dataset.scrollFade = "";

  if (SUPPORTS_SCROLL_TIMELINE) {
    return {
      destroy() {
        delete scrollEl.dataset.scrollFade;
      },
    };
  }

  let rafId = null;
  let lastTop = null;
  let lastBottom = null;

  const syncScrollFade = () => {
    rafId = null;
    const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
    const hasTop = scrollEl.scrollTop > SCROLL_FADE_THRESHOLD_PX;
    const hasBottom =
      maxScroll > SCROLL_FADE_THRESHOLD_PX &&
      scrollEl.scrollTop < maxScroll - SCROLL_FADE_THRESHOLD_PX;

    if (hasTop !== lastTop) {
      lastTop = hasTop;
      scrollEl.dataset.fadeTop = String(hasTop);
    }
    if (hasBottom !== lastBottom) {
      lastBottom = hasBottom;
      scrollEl.dataset.fadeBottom = String(hasBottom);
    }
  };

  const scheduleSync = () => {
    if (rafId !== null) {
      return;
    }
    rafId = requestAnimationFrame(syncScrollFade);
  };

  scrollEl.addEventListener("scroll", scheduleSync, { passive: true });

  const observedChildren = new Set();
  const resizeObs = new ResizeObserver(scheduleSync);
  resizeObs.observe(scrollEl);

  const observeDirectChildren = () => {
    for (const child of observedChildren) {
      if (child.parentElement !== scrollEl) {
        resizeObs.unobserve(child);
        observedChildren.delete(child);
      }
    }
    for (const child of scrollEl.children) {
      if (!observedChildren.has(child)) {
        resizeObs.observe(child);
        observedChildren.add(child);
      }
    }
  };

  observeDirectChildren();

  const mutationObs = new MutationObserver(() => {
    observeDirectChildren();
    scheduleSync();
  });
  mutationObs.observe(scrollEl, { childList: true });

  scheduleSync();

  return {
    destroy() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      scrollEl.removeEventListener("scroll", scheduleSync);
      resizeObs.disconnect();
      mutationObs.disconnect();
      observedChildren.clear();
      delete scrollEl.dataset.scrollFade;
      delete scrollEl.dataset.fadeTop;
      delete scrollEl.dataset.fadeBottom;
    },
  };
};
