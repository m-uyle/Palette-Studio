/**
 * Palette Studio - Sidebar Undo & Redo Control
 * Timeline navigation for palette history states with dynamic button enablement.
 */

import {
  getHistoryCursor,
  redo,
  store,
  undo,
} from "../../../entities/palette/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

const HISTORY_BUTTON_SPECS = [
  { selector: "#btn-undo", action: undo, label: "Undo" },
  { selector: "#btn-redo", action: redo, label: "Redo" },
];

/**
 * Initializes Undo and Redo buttons in the sidebar.
 * @param {HTMLElement | null} railEl - Sidebar control rail element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initUndoRedo = (railEl) => {
  const btnUndo = railEl?.querySelector("#btn-undo") ?? null;
  const btnRedo = railEl?.querySelector("#btn-redo") ?? null;

  if (!(btnUndo || btnRedo)) {
    return null;
  }

  const controller = new AbortController();

  const syncUI = () => {
    const len = store.getState().history?.length || 0;
    const historyCursor = getHistoryCursor();

    if (btnUndo) {
      btnUndo.disabled = historyCursor + 1 >= len;
    }
    if (btnRedo) {
      btnRedo.disabled = historyCursor <= 0;
    }
  };

  for (const { selector, action, label } of HISTORY_BUTTON_SPECS) {
    const btn = railEl?.querySelector(selector);
    if (!btn) {
      continue;
    }
    btn.addEventListener(
      "click",
      () => {
        if (action()) {
          showToast(`${label}: Restored snapshot #${getHistoryCursor() + 1}`);
        }
      },
      { signal: controller.signal }
    );
  }

  const unsubscribe = store.subscribe(
    (s) => ({
      len: s.history?.length || 0,
      historyCursor: s.historyCursor,
    }),
    syncUI
  );

  syncUI();

  return {
    destroy() {
      unsubscribe();
      controller.abort();
    },
  };
};
