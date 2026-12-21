/**
 * Palette Studio - Studio View Switcher
 * Manages tabs for Preview, Swatches, Tonal Scale, Gradients, Contrast, Semantic, and Data Scales views.
 * Conforms to WAI-ARIA APG Tabs pattern with roving tabindex and Arrow-key navigation.
 */

import { setActiveStudioTab, store } from "../../../entities/palette/index.js";
import { syncFolderTabsEdge } from "../../../shared/ui/folder-tabs/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";

const DEFAULT_STUDIO_TAB = "cards";

const CONTEXT_TAB_RULES = {
  semantic: "digital",
  datavis: "datavis",
};

/**
 * Initializes the studio view switcher navigation tabs.
 * @param {HTMLElement | null} rootEl - Studio app-shell or root container element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initViewSwitcher = (rootEl) => {
  const switcherEl = rootEl?.querySelector(
    ".studio-view-switcher, .studio-view-switcher-bar .slide-switcher"
  );
  if (!switcherEl) {
    return null;
  }

  const tabBtns = Array.from(switcherEl.querySelectorAll(".slide-option"));
  if (tabBtns.length === 0) {
    return null;
  }

  const centerCol = rootEl.querySelector(".stage-center-col");
  const stageGrid = rootEl.querySelector("#studio-stage-grid");

  const tabEntries = tabBtns
    .map((btn) => {
      const { view } = btn.dataset;
      const paneId = btn.getAttribute("aria-controls");
      return {
        view,
        btn,
        paneEl: paneId ? rootEl.querySelector(`#${paneId}`) : null,
      };
    })
    .filter(({ view }) => Boolean(view));

  const initialTab = store.getState().activeStudioTab || DEFAULT_STUDIO_TAB;
  const switcher = setupSlideSwitcher(switcherEl, {
    defaultValue: initialTab,
    ariaLabel: "Main View Mode",
    onChange: (view) => {
      if (view) {
        setActiveStudioTab(view);
      }
    },
  });

  const syncStageViewClass = (tab) => {
    if (!stageGrid) {
      return;
    }
    for (const cls of Array.from(stageGrid.classList)) {
      if (cls.startsWith("view-")) {
        stageGrid.classList.remove(cls);
      }
    }
    stageGrid.classList.add(`view-${tab}`);
  };

  const syncTabs = (slice) => {
    const activeTab = slice.tab || DEFAULT_STUDIO_TAB;
    const requiredContext = CONTEXT_TAB_RULES[activeTab];
    if (requiredContext && slice.contextOfUse !== requiredContext) {
      setActiveStudioTab(DEFAULT_STUDIO_TAB);
      return;
    }

    for (const { view, btn, paneEl } of tabEntries) {
      const ruleContext = CONTEXT_TAB_RULES[view];
      if (ruleContext) {
        btn.classList.toggle("is-hidden", slice.contextOfUse !== ruleContext);
      }
      if (paneEl) {
        paneEl.hidden = activeTab !== view;
      }
    }

    switcher.setValue(activeTab, false);
    syncFolderTabsEdge(
      centerCol,
      tabBtns,
      activeTab,
      (btn) => btn.dataset.view
    );
    syncStageViewClass(activeTab);
  };

  const unsubscribe = store.subscribe(
    (s) => ({
      tab: s.activeStudioTab,
      contextOfUse: s.settings?.contextOfUse,
    }),
    syncTabs
  );

  const initial = store.getState();
  syncTabs({
    tab: initial.activeStudioTab || DEFAULT_STUDIO_TAB,
    contextOfUse: initial.settings?.contextOfUse,
  });

  return {
    destroy() {
      unsubscribe();
      switcher.destroy();
    },
  };
};
