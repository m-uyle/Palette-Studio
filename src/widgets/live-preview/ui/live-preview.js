/**
 * Palette Studio v2.0 - Live Preview Widget (WIP Stub)
 * Multi-context preview orchestrator with template switching, role shuffle,
 * surface theme toggle (Light / Dark / Brand), and A11y X-Ray support.
 */

import { store } from "../../../entities/palette/index.js";
import { evaluatePreviewXray } from "../lib/a11y-xray.js";
import {
  PREVIEW_SURFACES,
  PREVIEW_TEMPLATES,
  resolvePreviewRoleMap,
} from "../model/preview-templates.js";

const TEMPLATE_IDS = new Set(PREVIEW_TEMPLATES.map((t) => t.id));
const SURFACE_IDS = new Set(PREVIEW_SURFACES);

/**
 * Initializes the Live Preview widget inside the stage pane.
 * @param {HTMLElement} containerEl - DOM container (#live-preview).
 * @returns {{
 *   render: () => void,
 *   setTemplate: (id: string) => void,
 *   setSurface: (surface: string) => void,
 *   shuffleRoles: () => void,
 *   toggleXray: (next: boolean) => void,
 *   destroy: () => void,
 * } | null}
 */
export function initLivePreview(containerEl) {
  if (!containerEl) {
    return null;
  }

  let activeTemplate = PREVIEW_TEMPLATES[0].id;
  let [activeSurface] = PREVIEW_SURFACES;
  let shuffleOffset = 0;
  let xrayEnabled = false;
  let hasRenderedPlaceholder = false;

  function render(state = store.getState()) {
    const roleMap = resolvePreviewRoleMap(
      state.colors,
      state.colorNames,
      shuffleOffset
    );
    if (xrayEnabled) {
      evaluatePreviewXray(roleMap);
    }
    containerEl.dataset.template = activeTemplate;
    containerEl.dataset.surface = activeSurface;
    if (!hasRenderedPlaceholder) {
      containerEl.innerHTML = `<p class="live-preview-wip">WIP</p>`;
      hasRenderedPlaceholder = true;
    }
  }

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      colorNames: s.colorNames,
      activeStudioTab: s.activeStudioTab,
    }),
    (slice) => {
      if (slice.activeStudioTab === "preview") {
        render(slice);
      }
    }
  );

  render(store.getState());

  return {
    render: () => render(store.getState()),
    setTemplate(id) {
      if (!TEMPLATE_IDS.has(id)) {
        return;
      }
      activeTemplate = id;
      render();
    },
    setSurface(surface) {
      if (!SURFACE_IDS.has(surface)) {
        return;
      }
      activeSurface = surface;
      render();
    },
    shuffleRoles() {
      shuffleOffset += 1;
      render();
    },
    toggleXray(next) {
      xrayEnabled = Boolean(next);
      render();
    },
    destroy() {
      unsubscribe();
      delete containerEl.dataset.template;
      delete containerEl.dataset.surface;
      containerEl.innerHTML = "";
      hasRenderedPlaceholder = false;
    },
  };
}
