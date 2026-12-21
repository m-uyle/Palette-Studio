/**
 * Palette Studio v2.0 - Sidebar Context of Use Subcomponent
 * Controls design context preset (Brand, Digital, Datavis, Editorial, Presentation, Print CMYK)
 * and synchronizes the UI dropdown with palette generation.
 */

import {
  generate,
  setPalette,
  setViewMode,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { setupDropdown } from "../../../shared/ui/dropdown-menu/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  buildFreeColorNames,
  buildGenerateInput,
  CONTEXT_KEYS,
  CONTEXT_LABELS,
  resolveRoleSystemForContext,
} from "../model/sidebar-config.js";

const DROPDOWN_OFFSET_PX = 4;

const getContextIndex = (key) => String(Math.max(CONTEXT_KEYS.indexOf(key), 0));

/**
 * Initializes Context of Use controls in the sidebar.
 * @param {HTMLElement} [containerEl=document] - Parent container element.
 * @param {Object} [options={}]
 * @param {Function} [options.onBeforeChange] - Hook before applying context change.
 * @param {Function} [options.onContextChange] - Hook after applying context change.
 * @returns {{ sync: Function, close: Function, destroy: Function }|null} Component controller.
 */
export function initSidebarContext(containerEl = document, options = {}) {
  const dropdownEl = containerEl.querySelector(
    '.dropdown-menu-container[data-target="context-of-use"]'
  );

  if (!dropdownEl) {
    return null;
  }

  const initialKey = store.getState().settings?.contextOfUse || "free";

  const dropdown = setupDropdown(dropdownEl, {
    defaultValue: getContextIndex(initialKey),
    offsetPx: DROPDOWN_OFFSET_PX,
    onChange: (val) => {
      applyContext(Number(val));
    },
  });

  if (!dropdown) {
    return null;
  }

  function applyContext(valIndex) {
    const key = CONTEXT_KEYS[valIndex] || "free";
    const state = store.getState();

    options.onBeforeChange?.();

    const nextRoleSystem = resolveRoleSystemForContext(
      key,
      state.settings?.contextOfUse || "brand",
      state.settings?.roleSystem || "brand"
    );

    if (key === "print") {
      setViewMode("proof");
    } else if (state.viewMode === "proof") {
      setViewMode("normal");
    }

    const result = generate(
      buildGenerateInput(state, {
        roleSystem: nextRoleSystem,
        contextOfUse: key,
      })
    );

    if (result.colors) {
      const nextNames =
        nextRoleSystem === "free"
          ? buildFreeColorNames(result.colors.length)
          : result.colorNames;
      updateSettings({
        ...result.settingsPatch,
        roleSystem: nextRoleSystem,
        contextOfUse: key,
        seed: result.seed,
      });
      setPalette(result.colors, nextNames, { seed: result.seed });
    } else {
      updateSettings({
        roleSystem: nextRoleSystem,
        contextOfUse: key,
      });
    }

    options.onContextChange?.(key);
    syncUI(key);
    showToast(`Context: ${CONTEXT_LABELS[key] || key}`);
  }

  function syncUI(activeKey) {
    const key = activeKey || store.getState().settings?.contextOfUse || "brand";
    dropdown.setValue(getContextIndex(key), false);
  }

  return {
    sync: syncUI,
    close: () => {
      dropdown.close();
    },
    destroy() {
      dropdown.destroy();
    },
  };
}
