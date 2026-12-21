/**
 * Palette Studio v2.1 - Export Tabs & Subtabs Subcomponent
 * Manages grouped category tabs (Web, Tokens, Mobile, Graphics, Brandbook, DataVis),
 * format subtabs, and theme options (Light / Dark / Alpha).
 */

import { syncFolderTabsEdge } from "../../../shared/ui/folder-tabs/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import {
  DEFAULT_CATEGORY_FORMATS,
  EFFECTIVE_TAB_MAP,
  EXPORT_TABS,
  LEGACY_TAB_MAP,
} from "./export-config.js";

const syncActiveButtons = (buttons, dataKey, activeValue) => {
  for (const btn of buttons) {
    const isCurrent = btn.dataset[dataKey] === activeValue;
    btn.classList.toggle("is-active", isCurrent);
    btn.setAttribute("aria-selected", String(isCurrent));
    btn.setAttribute("tabindex", isCurrent ? "0" : "-1");
  }
};

/**
 * Initializes the export modal category tabs and format switchers.
 * @param {HTMLElement} modalEl - Export modal dialog element.
 * @param {{ onTabChange?: Function }} callbacks - Change callback.
 * @returns {{ getActiveTab: Function, setActiveTab: Function, getOptions: Function, destroy: Function }|null}
 */
export const initExportTabs = (modalEl, callbacks = {}) => {
  if (!modalEl) {
    return null;
  }

  const { onTabChange } = callbacks;

  let activeCategory = EXPORT_TABS[0].id;
  const categoryFormat = { ...DEFAULT_CATEGORY_FORMATS };

  const tabsShell = modalEl.querySelector(".folder-tabs-shell");
  const tabsContainer = modalEl.querySelector(".modal-tabs");
  const tabBtns = modalEl.querySelectorAll(".modal-tab");
  const datavisTabBtn = modalEl.querySelector('.modal-tab[data-tab="datavis"]');
  const subtabGroups = Array.from(
    modalEl.querySelectorAll("[data-subtabs-for]")
  );

  const resolveRawFormat = () =>
    categoryFormat[activeCategory] ?? activeCategory;

  const resolveEffectiveTab = () => {
    const raw = resolveRawFormat();
    return Object.hasOwn(EFFECTIVE_TAB_MAP, raw) ? EFFECTIVE_TAB_MAP[raw] : raw;
  };

  const syncSubtabsVisibility = () => {
    for (const group of subtabGroups) {
      group.classList.toggle(
        "is-hidden",
        group.dataset.subtabsFor !== activeCategory
      );
    }
  };

  const notifyChange = () => {
    syncSubtabsVisibility();
    if (typeof onTabChange === "function") {
      onTabChange(resolveEffectiveTab());
    }
  };

  const syncTabEdge = () => {
    syncFolderTabsEdge(
      tabsShell,
      tabBtns,
      activeCategory,
      (btn) => btn.dataset.tab
    );
  };

  const mainTabsCtrl = tabsContainer
    ? setupSlideSwitcher(tabsContainer, {
        defaultValue: activeCategory,
        ariaLabel: "Export category tabs",
        onChange: (cat) => {
          activeCategory = cat;
          syncActiveButtons(tabBtns, "tab", activeCategory);
          syncTabEdge();
          notifyChange();
        },
      })
    : null;

  const subtabControllers = new Map();
  for (const group of subtabGroups) {
    const catKey = group.dataset.subtabsFor;
    const buttons = group.querySelectorAll("[data-subfmt]");
    const ctrl = setupSlideSwitcher(group, {
      defaultValue: categoryFormat[catKey],
      ariaLabel: group.getAttribute("aria-label") || `${catKey} format`,
      onChange: (val) => {
        categoryFormat[catKey] = val;
        syncActiveButtons(buttons, "subfmt", val);
        notifyChange();
      },
    });
    subtabControllers.set(catKey, { buttons, ctrl });
  }

  syncActiveButtons(tabBtns, "tab", activeCategory);
  syncTabEdge();
  syncSubtabsVisibility();

  return {
    getActiveTab: resolveEffectiveTab,
    setActiveTab: (tab) => {
      if (!tab) {
        return;
      }
      const mapped = Object.hasOwn(LEGACY_TAB_MAP, tab)
        ? LEGACY_TAB_MAP[tab]
        : null;
      if (mapped) {
        activeCategory = mapped.category;
        categoryFormat[mapped.category] = mapped.subfmt;
        const subEntry = subtabControllers.get(mapped.category);
        if (subEntry) {
          subEntry.ctrl.setValue(mapped.subfmt, false);
          syncActiveButtons(subEntry.buttons, "subfmt", mapped.subfmt);
        }
      } else if (EXPORT_TABS.some((item) => item.id === tab)) {
        activeCategory = tab;
      } else {
        return;
      }
      mainTabsCtrl?.setValue(activeCategory, false);
      syncActiveButtons(tabBtns, "tab", activeCategory);
      syncTabEdge();
      syncSubtabsVisibility();
    },
    syncContext: (contextOfUse) => {
      const isDatavis = contextOfUse === "datavis";
      datavisTabBtn?.classList.toggle("is-hidden", !isDatavis);
      if (!isDatavis && activeCategory === "datavis") {
        activeCategory = EXPORT_TABS[0].id;
        mainTabsCtrl?.setValue(activeCategory, false);
        syncActiveButtons(tabBtns, "tab", activeCategory);
        syncSubtabsVisibility();
      }
      syncTabEdge();
    },
    getOptions: () => ({
      rawFormat: resolveRawFormat(),
      datavisFormat: categoryFormat.datavis,
      tailwindVersion: categoryFormat.web === "tailwind-v3" ? "v3" : "v4",
    }),
    destroy() {
      mainTabsCtrl?.destroy();
      for (const entry of subtabControllers.values()) {
        entry.ctrl.destroy();
      }
    },
  };
};
