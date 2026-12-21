/**
 * Palette Studio - Sidebar Help Popovers
 * Anchored explanatory popovers for System section controls.
 */

import { setupAnchoredPopover } from "../../../shared/ui/popover/index.js";

const POPOVER_OFFSET_PX = 4;

/**
 * Initializes anchored "?" help popovers inside the sidebar.
 * @param {HTMLElement | null} railEl
 * @returns {{ destroy: () => void } | null}
 */
export const initSidebarHelp = (railEl) => {
  if (!railEl) {
    return null;
  }

  const anchors = Array.from(railEl.querySelectorAll(".rail-help-anchor"));
  if (anchors.length === 0) {
    return null;
  }

  const popovers = [];

  for (const anchor of anchors) {
    const trigger = anchor.querySelector("[data-help-trigger]");
    const panel = anchor.querySelector("[data-help-panel]");
    if (!(trigger && panel)) {
      continue;
    }

    const ctrl = setupAnchoredPopover(trigger, panel, {
      stateContainer: anchor,
      align: "end",
      offsetPx: POPOVER_OFFSET_PX,
    });
    if (ctrl) {
      popovers.push(ctrl);
    }
  }

  return {
    destroy() {
      for (const ctrl of popovers) {
        ctrl.destroy();
      }
    },
  };
};
