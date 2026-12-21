/**
 * Palette Studio v2.0 - Sidebar Harmony Improvement Subcomponent
 * Locally refines palette color relationships via Coordinate Descent,
 * anchoring to the first locked swatch (or Primary hue when unlocked),
 * syncing resolvedHarmony & seed, and managing disabled state when locked.
 */

import {
  improvePaletteWithMeta,
  setPalette,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  areAllSwatchesLocked,
  HARMONY_LABELS,
} from "../model/sidebar-config.js";

const DEFAULT_HARMONY_LABEL = "Optical";

/**
 * Initializes harmony refinement button inside the sidebar rail.
 * @param {HTMLElement} [containerEl=document] - Parent sidebar rail container element.
 * @returns {{ improve: Function, destroy: Function }|null} Component controller.
 */
export const initSidebarHarmonyImprove = (containerEl = document) => {
  const btnImprove = containerEl.querySelector("#improve-palette-button");
  if (!btnImprove) {
    return null;
  }

  const syncDisabled = (colors = [], locked = []) => {
    const isEmpty = !colors.length;
    const allLocked = areAllSwatchesLocked({ colors, locked });
    btnImprove.disabled = isEmpty || allLocked;
  };

  const handleImprove = () => {
    const state = store.getState();
    if (!state.colors.length) {
      return;
    }
    if (areAllSwatchesLocked(state)) {
      syncDisabled(state.colors, state.locked);
      showToast("All colors are locked (unlock swatches to improve harmony)");
      return;
    }

    const {
      colors: improved,
      resolvedHarmony,
      changed,
    } = improvePaletteWithMeta(
      state.colors,
      {
        ...state.settings,
        activeTheme: state.activeTheme,
        parameterLocks: state.parameterLocks,
        contrastMode: state.contrastMode,
      },
      state.locked
    );

    const harmonyLabel =
      HARMONY_LABELS[resolvedHarmony] || DEFAULT_HARMONY_LABEL;
    if (changed && improved?.length) {
      updateSettings({ resolvedHarmony });
      setPalette(improved, state.colorNames, { seed: "" });
      showToast(`Balanced to ${harmonyLabel} harmony`);
    } else {
      showToast(`Palette is already balanced (${harmonyLabel})`);
    }
  };

  const ac = new AbortController();
  btnImprove.addEventListener("click", handleImprove, { signal: ac.signal });

  const initialState = store.getState();
  syncDisabled(initialState.colors, initialState.locked);

  const unsubscribe = store.subscribe(
    (s) => ({ colors: s.colors, locked: s.locked }),
    ({ colors, locked }) => {
      syncDisabled(colors, locked);
    }
  );

  return {
    improve: handleImprove,
    destroy() {
      unsubscribe();
      ac.abort();
    },
  };
};
