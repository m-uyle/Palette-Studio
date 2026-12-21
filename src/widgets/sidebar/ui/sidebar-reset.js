/**
 * Palette Studio - Sidebar Reset Control
 * Resets active palette, locks, colorimetry parameters, and studio view to default state.
 */

import {
  generate,
  resetStudio,
  setPalette,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { confirmAction } from "../../../shared/ui/dialog/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

const RESET_CONFIRM_OPTIONS = {
  title: "Reset Studio?",
  message:
    "This resets the active palette, locks, and all studio settings to their defaults.",
  confirmLabel: "Reset Studio",
};

const RESET_TOAST_MSG = "Studio palette and settings reset to defaults";

/**
 * Initializes the studio reset button in the sidebar.
 * @param {HTMLElement | null} railEl - Sidebar control rail element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initResetControl = (railEl) => {
  const btnReset = railEl?.querySelector("#btn-reset-all") ?? null;
  if (!btnReset) {
    return null;
  }

  const controller = new AbortController();

  const handleReset = () => {
    resetStudio();

    const { settings, locked, activeTheme, parameterLocks, contrastMode } =
      store.getState();
    const result = generate({
      colors: [],
      locked,
      settings: {
        ...settings,
        activeTheme,
        parameterLocks,
        contrastMode,
      },
      explicitSeed: null,
    });

    if (result.colors) {
      updateSettings(result.settingsPatch);
      setPalette(result.colors, result.colorNames, { seed: result.seed });
    }

    showToast(RESET_TOAST_MSG);
  };

  const onClick = async () => {
    const confirmed = await confirmAction(RESET_CONFIRM_OPTIONS);
    if (!confirmed || controller.signal.aborted) {
      return;
    }
    handleReset();
  };

  btnReset.addEventListener("click", onClick, { signal: controller.signal });

  return {
    destroy() {
      controller.abort();
    },
  };
};
