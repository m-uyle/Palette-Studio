/**
 * Shared generation-lock button wiring for Sidebar controls.
 */

import { store, updateSettings } from "../../../entities/palette/index.js";
import {
  attachLockButton,
  updateLockButtonUI,
} from "../../../shared/ui/lock-button/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

/**
 * Attaches a generation-lock toggle button to store settings.
 * @param {HTMLElement|null} lockBtn
 * @param {string} paramKey
 * @param {string} label
 * @returns {{ destroy: Function }|null}
 */
export const attachGenerationLock = (lockBtn, paramKey, label) => {
  if (!lockBtn) {
    return null;
  }

  return attachLockButton(lockBtn, {
    isLocked: Boolean(store.getState().settings?.generationLocks?.[paramKey]),
    onToggle: () => {
      const locks = store.getState().settings?.generationLocks || {};
      const nextVal = !locks[paramKey];
      updateSettings({ generationLocks: { ...locks, [paramKey]: nextVal } });
      updateLockButtonUI(lockBtn, nextVal);
      showToast(
        nextVal ? `${label} locked during generate` : `${label} unlocked`
      );
    },
  });
};
