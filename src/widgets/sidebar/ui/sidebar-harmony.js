/**
 * Palette Studio v2.0 - Sidebar Harmony Mode Subcomponent
 * Controls color harmony model (Auto, Analogous, Complementary, Split, Triadic, Tetradic, Monochrome),
 * synchronizes UI dropdown, and manages generation locks.
 */

import {
  generate,
  setPalette,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { setupDropdown } from "../../../shared/ui/dropdown-menu/index.js";
import { updateLockButtonUI } from "../../../shared/ui/lock-button/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  buildGenerateInput,
  HARMONY_KEYS,
  HARMONY_LABELS,
} from "../model/sidebar-config.js";
import { attachGenerationLock } from "./generation-lock.js";

const DROPDOWN_OFFSET_PX = 4;

const getHarmonyIndex = (key) => String(Math.max(HARMONY_KEYS.indexOf(key), 0));

/**
 * Initializes Harmony controls in the sidebar.
 * @param {HTMLElement} [containerEl=document] - Parent container element.
 * @param {Object} [options={}]
 * @param {Function} [options.onBeforeChange] - Hook before applying harmony change.
 * @param {Function} [options.onHarmonyChange] - Hook after applying harmony change.
 * @returns {{ sync: Function, close: Function, destroy: Function }|null} Component controller.
 */
export function initSidebarHarmony(containerEl = document, options = {}) {
  const dropdownEl = containerEl.querySelector(
    '.dropdown-menu-container[data-target="harmony-mode"]'
  );
  const lockBtn = containerEl.querySelector(
    '.param-lock[data-generation-lock="harmony"]'
  );

  if (!dropdownEl) {
    return null;
  }

  const labelEl = dropdownEl.querySelector(".dropdown-label");
  const initialKey = store.getState().settings?.harmony || "auto";

  const dropdown = setupDropdown(dropdownEl, {
    defaultValue: getHarmonyIndex(initialKey),
    offsetPx: DROPDOWN_OFFSET_PX,
    onChange: (val) => {
      applyHarmony(Number(val));
    },
  });

  if (!dropdown) {
    return null;
  }

  function applyHarmony(valIndex) {
    const key = HARMONY_KEYS[valIndex] || "auto";
    const state = store.getState();
    const locks = state.settings?.generationLocks || {};
    const lockHarmony = key !== "auto";

    options.onBeforeChange?.();

    const result = generate(
      buildGenerateInput(state, {
        harmony: key,
        resolvedHarmony: key,
      })
    );

    const nextResolved = result.resolvedHarmony || key;
    if (result.colors) {
      updateSettings({
        ...result.settingsPatch,
        harmony: key,
        resolvedHarmony: nextResolved,
        generationLocks: { ...locks, harmony: lockHarmony },
        seed: result.seed,
      });
      setPalette(result.colors, result.colorNames, { seed: result.seed });
    } else {
      updateSettings({
        harmony: key,
        resolvedHarmony: nextResolved,
        generationLocks: { ...locks, harmony: lockHarmony },
      });
    }

    options.onHarmonyChange?.(key);
    syncUI(key, nextResolved);
    showToast(
      key === "auto" && nextResolved !== "auto"
        ? `Harmony: Auto ${HARMONY_LABELS[nextResolved] || nextResolved}`
        : `Harmony: ${HARMONY_LABELS[key] || key}`
    );
  }

  const lockCtrl = attachGenerationLock(lockBtn, "harmony", "Harmony");

  function syncUI(activeKey, resolvedKey) {
    const state = store.getState();
    const key = activeKey || state.settings?.harmony || "auto";
    const resolved = resolvedKey || state.settings?.resolvedHarmony;

    dropdown.setValue(getHarmonyIndex(key), false);

    if (key === "auto" && resolved && resolved !== "auto" && labelEl) {
      const prefix = document.createElement("span");
      prefix.className = "harmony-auto-prefix";
      prefix.textContent = "Auto";
      labelEl.replaceChildren(
        prefix,
        ` ${HARMONY_LABELS[resolved] || resolved}`
      );
    }

    if (lockBtn) {
      updateLockButtonUI(
        lockBtn,
        Boolean(state.settings?.generationLocks?.harmony)
      );
    }
  }

  syncUI();

  return {
    sync: syncUI,
    close: () => {
      dropdown.close();
    },
    destroy() {
      dropdown.destroy();
      lockCtrl?.destroy();
    },
  };
}
