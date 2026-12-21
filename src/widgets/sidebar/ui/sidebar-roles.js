/**
 * Palette Studio v2.0 - Sidebar Roles Subcomponent
 * Controls role assignment system (Brand Semantic Roles vs Free Indexed Names).
 */

import {
  getRoles,
  setPalette,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { buildFreeColorNames } from "../model/sidebar-config.js";

/**
 * Initializes Role System controls in the sidebar.
 * @param {HTMLElement} [containerEl=document] - Parent container element.
 * @returns {{ sync: Function, destroy: Function }|null} Component controller.
 */
export const initSidebarRoles = (containerEl = document) => {
  const switcherEl = containerEl.querySelector(
    '.slide-switcher[data-target="role-system"]'
  );

  if (!switcherEl) {
    return null;
  }

  const initialRole = store.getState().settings?.roleSystem || "brand";

  const applyRoleSystem = (role) => {
    const state = store.getState();
    const count = state.colors.length;
    const names =
      role === "free" ? buildFreeColorNames(count) : getRoles(count);

    updateSettings({ roleSystem: role });
    setPalette(state.colors, names, { skipHistory: true });
    syncUI(role);
    showToast(
      `Role System: ${role === "free" ? "Free (Numbered)" : "Brand (Semantic)"}`
    );
  };

  const switcher = setupSlideSwitcher(switcherEl, {
    defaultValue: initialRole,
    ariaLabel: "Role assignment system",
    onChange: (val) => {
      applyRoleSystem(val === "free" ? "free" : "brand");
    },
  });

  const syncUI = (activeRole) => {
    const role = activeRole || store.getState().settings?.roleSystem || "brand";
    switcher.setValue(role === "free" ? "free" : "brand", false);
  };

  return {
    sync: syncUI,
    destroy() {
      switcher.destroy();
    },
  };
};
