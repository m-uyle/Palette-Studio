/**
 * Palette Studio - Sidebar Feature Orchestrator
 * Coordinates Generation, Theme, Display Properties, System parameters,
 * Colorimetry controls, Saved Palettes, History Timeline, and Undo/Redo.
 */

import { store } from "../../../entities/palette/index.js";
import { syncFolderTabsEdge } from "../../../shared/ui/folder-tabs/index.js";
import { attachScrollFade } from "../../../shared/ui/scrollbar/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import { createFineTuneSession } from "../model/fine-tune-session.js";
import { POLAR_SLIDERS } from "../model/sidebar-config.js";
import { initSidebarContext } from "./sidebar-context.js";
import { initDisplayProperties } from "./sidebar-display-properties.js";
import { initSidebarFineTune } from "./sidebar-fine-tune.js";
import { initGenerationControl } from "./sidebar-generation.js";
import { initSidebarHarmony } from "./sidebar-harmony.js";
import { initSidebarHarmonyImprove } from "./sidebar-harmony-improve.js";
import { initSidebarHelp } from "./sidebar-help.js";
import { initSidebarHistory } from "./sidebar-history.js";
import { initResetControl } from "./sidebar-reset.js";
import { initSidebarRoles } from "./sidebar-roles.js";
import { initSidebarSaved } from "./sidebar-saved.js";
import { buildSidebarMarkup } from "./sidebar-template.js";
import { initThemeSwitcher } from "./sidebar-theme.js";
import { initUndoRedo } from "./sidebar-undo-redo.js";

const initHistoryTabs = (railEl) => {
  const tabsEl = railEl.querySelector("#rail-history-tabs");
  const shellEl = tabsEl?.closest(".folder-tabs-shell");
  if (!(tabsEl && shellEl)) {
    return null;
  }

  const clearHistoryBtn = railEl.querySelector("#btn-clear-history");
  const tabBtns = Array.from(tabsEl.querySelectorAll(".slide-option"));
  const panes = Array.from(shellEl.querySelectorAll("[data-rail-pane]"));

  const activate = (val) => {
    for (const pane of panes) {
      pane.classList.toggle("is-active", pane.dataset.railPane === val);
    }
    syncFolderTabsEdge(shellEl, tabBtns, val, (btn) => btn.dataset.val);
    clearHistoryBtn?.classList.toggle("is-hidden", val !== "history");
  };

  const ctrl = setupSlideSwitcher(tabsEl, {
    defaultValue: "history",
    onChange: activate,
  });
  activate("history");
  return ctrl;
};

/**
 * Initializes the entire control rail sidebar.
 * @param {HTMLElement | null} railEl - Control rail DOM element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initSidebar = (railEl) => {
  if (!railEl) {
    return null;
  }

  if (railEl.childElementCount === 0) {
    railEl.innerHTML = buildSidebarMarkup();
  }

  const fineTuneSession = createFineTuneSession();
  let lastSeenColors = store.getState().colors;

  const historyTabsCtrl = initHistoryTabs(railEl);
  const generationCtrl = initGenerationControl(railEl);
  const themeCtrl = initThemeSwitcher(railEl);
  const displayPropertiesCtrl = initDisplayProperties(railEl);
  const undoRedoCtrl = initUndoRedo(railEl);
  const resetCtrl = initResetControl(railEl);
  const savedCtrl = initSidebarSaved(railEl);
  const contextCtrl = initSidebarContext(railEl, {
    onBeforeChange: fineTuneSession.resetBaselines,
  });
  const rolesCtrl = initSidebarRoles(railEl);
  const harmonyCtrl = initSidebarHarmony(railEl, {
    onBeforeChange: fineTuneSession.resetBaselines,
  });
  const harmonyImproveCtrl = initSidebarHarmonyImprove(railEl);
  const helpCtrl = initSidebarHelp(railEl);
  const historyCtrl = initSidebarHistory(railEl);
  const historyFadeCtrl = attachScrollFade(
    railEl.querySelector(".rail-card-history .rail-card-body")
  );
  const savedFadeCtrl = attachScrollFade(
    railEl.querySelector("#saved-palettes-list")
  );

  let fineTuneCtrls = {};
  const syncFineTuneControl = (type, settings) => {
    fineTuneCtrls[type]?.sync(settings?.[`${type}Tune`]);
  };

  const fineTuneOptions = {
    onApplyFineTune: (type, tuneVal) =>
      fineTuneSession.apply(type, tuneVal, syncFineTuneControl),
    onCommitFineTune: (type, tuneVal) =>
      fineTuneSession.commit(type, tuneVal, syncFineTuneControl),
  };

  fineTuneCtrls = Object.fromEntries(
    POLAR_SLIDERS.map((cfg) => [
      cfg.param,
      initSidebarFineTune(cfg, railEl, fineTuneOptions),
    ])
  );

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      settings: s.settings,
      history: s.history,
      softProof: s.softProof,
    }),
    ({ colors, settings, history, softProof }) => {
      if (colors !== lastSeenColors) {
        lastSeenColors = colors;
        if (!fineTuneSession.isInternalUpdate()) {
          fineTuneSession.resetBaselines();
        }
      }
      rolesCtrl?.sync(settings?.roleSystem);
      contextCtrl?.sync(settings?.contextOfUse);
      harmonyCtrl?.sync(settings?.harmony, settings?.resolvedHarmony);
      for (const { param } of POLAR_SLIDERS) {
        syncFineTuneControl(param, settings);
      }
      historyCtrl?.render(history, softProof);
    }
  );

  const controllers = [
    generationCtrl,
    themeCtrl,
    displayPropertiesCtrl,
    undoRedoCtrl,
    resetCtrl,
    savedCtrl,
    contextCtrl,
    rolesCtrl,
    harmonyCtrl,
    harmonyImproveCtrl,
    helpCtrl,
    ...Object.values(fineTuneCtrls),
    historyFadeCtrl,
    savedFadeCtrl,
    historyCtrl,
    historyTabsCtrl,
  ];

  return {
    destroy() {
      unsubscribe();
      fineTuneSession.cancel();
      for (const ctrl of controllers) {
        ctrl?.destroy?.();
      }
      railEl.replaceChildren();
    },
  };
};
