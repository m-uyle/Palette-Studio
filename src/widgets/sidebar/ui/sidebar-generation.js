/**
 * Palette Studio - Sidebar Generation Control
 * Handles random palette generation from the sidebar Generate button.
 */

import {
  generate,
  setPalette,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { areAllSwatchesLocked } from "../model/sidebar-config.js";

const LOCKED_GENERATE_MSG =
  "All colors are locked (unlock swatches to generate)";

/**
 * Initializes the sidebar Generate button controller.
 * @param {HTMLElement | null} railEl - Sidebar control rail element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initGenerationControl = (railEl) => {
  const btnGenerate = railEl?.querySelector("#generate-random-button");
  if (!btnGenerate) {
    return null;
  }

  const controller = new AbortController();

  const handleGenerateRandom = () => {
    const state = store.getState();
    if (areAllSwatchesLocked(state)) {
      showToast(LOCKED_GENERATE_MSG);
      return;
    }

    const result = generate({
      colors: state.colors,
      locked: state.locked,
      settings: {
        ...state.settings,
        activeTheme: state.activeTheme,
        parameterLocks: state.parameterLocks,
        contrastMode: state.contrastMode,
        seed: undefined,
      },
      explicitSeed: null,
      randomizeParams: true,
    });

    if (result.colors) {
      updateSettings(result.settingsPatch);
      setPalette(result.colors, result.colorNames, { seed: result.seed });
    }
  };

  btnGenerate.addEventListener("click", handleGenerateRandom, {
    signal: controller.signal,
  });

  return {
    destroy() {
      controller.abort();
    },
  };
};
