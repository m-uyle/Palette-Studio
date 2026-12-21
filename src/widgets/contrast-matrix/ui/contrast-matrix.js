/**
 * Palette Studio v2.1 - Contrast Matrix Orchestrator
 * Full-width N×N cross-contrast matrix with WCAG levels/ratios and APCA Lc values.
 */

import {
  store,
  toggleContrastSafeOnly,
} from "../../../entities/palette/index.js";
import { renderMatrixGrid, SAFE_TOGGLE_ID } from "./matrix-renderer.js";

const SAFE_TOGGLE_SELECTOR = `#${SAFE_TOGGLE_ID}`;

/**
 * Initializes the Contrast Matrix feature in the stage pane.
 * @param {HTMLElement} containerEl - DOM container element (#contrast-matrix).
 * @returns {{ render: Function, destroy: Function }|null} Component controller.
 */
export function initContrastMatrix(containerEl) {
  if (!containerEl) {
    return null;
  }

  const onSafeToggleClick = (e) => {
    const toggleBtn = e.target.closest(SAFE_TOGGLE_SELECTOR);
    if (toggleBtn) {
      toggleContrastSafeOnly();
    }
  };

  containerEl.addEventListener("click", onSafeToggleClick);

  let crosshairCtrl = null;

  const render = (state) => {
    const { activeElement } = document;
    const shouldRestoreSafeFocus =
      containerEl.contains(activeElement) &&
      activeElement?.id === SAFE_TOGGLE_ID &&
      activeElement?.matches?.(":focus-visible");
    crosshairCtrl?.destroy?.();
    crosshairCtrl = renderMatrixGrid(containerEl, {
      colors: state?.colors ?? [],
      colorNames: state?.colorNames ?? [],
      contrastSafeOnly: Boolean(state?.contrastSafeOnly),
      softProof: Boolean(state?.softProof),
    });
    if (shouldRestoreSafeFocus) {
      containerEl.querySelector(SAFE_TOGGLE_SELECTOR)?.focus();
    }
  };

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      colorNames: s.colorNames,
      contrastSafeOnly: s.contrastSafeOnly,
      softProof: s.softProof,
      activeStudioTab: s.activeStudioTab,
    }),
    () => {
      const state = store.getState();
      if (state.activeStudioTab === "matrix") {
        render(state);
      }
    }
  );

  render(store.getState());

  return {
    render: () => render(store.getState()),
    destroy() {
      unsubscribe();
      crosshairCtrl?.destroy?.();
      containerEl.removeEventListener("click", onSafeToggleClick);
      containerEl.innerHTML = "";
    },
  };
}
