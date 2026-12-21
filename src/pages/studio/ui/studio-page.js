/**
 * Palette Studio - Studio Page Mount & Orchestrator
 * Renders the main workspace template, wires page-level controls, and exposes DOM refs.
 */

import {
  addPaletteSwatch,
  MAX_PALETTE_SWATCHES,
  store,
} from "../../../entities/palette/index.js";
import { attachScrollFade } from "../../../shared/ui/scrollbar/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { initTooltips } from "../../../shared/ui/tooltip/index.js";
import { studioTemplate } from "./studio-template.js";
import { initViewSwitcher } from "./view-switcher.js";

const MAX_SWATCHES_MSG = `Maximum ${MAX_PALETTE_SWATCHES} swatches reached`;
const ADD_SWATCH_LABEL = "Add color to palette";

const parseTemplateFragment = (html) => {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content.cloneNode(true);
};

/**
 * Mounts the Studio page shell into the root container.
 * @param {HTMLElement | null} rootEl
 * @param {Object} [callbacks={}]
 * @param {Function} [callbacks.onOpenExport]
 * @returns {{ refs: Object | null, destroy: () => void }}
 */
export const mountStudioPage = (rootEl, callbacks = {}) => {
  if (!rootEl) {
    return {
      refs: null,
      destroy() {
        /* noop */
      },
    };
  }

  rootEl.replaceChildren(parseTemplateFragment(studioTemplate));
  const tooltipsCtrl = initTooltips(rootEl);

  const stageHeroBody = rootEl.querySelector(".stage-hero-body");
  const gradientsGrid = rootEl.querySelector("#brand-gradients-grid");
  const datavisContainer = rootEl.querySelector("#datavis-scales-container");

  const stageFadeCtrl = attachScrollFade(stageHeroBody);
  const gradientsFadeCtrl = attachScrollFade(gradientsGrid);
  const datavisFadeCtrl = attachScrollFade(datavisContainer);

  const abortController = new AbortController();
  const tabBtnCards = rootEl.querySelector("#tab-btn-cards");
  const addSwatchBtn = rootEl.querySelector("#btn-swatch-board-add");

  const syncSwatchCountControls = (total) => {
    if (tabBtnCards) {
      tabBtnCards.textContent = `${total} ${total === 1 ? "Swatch" : "Swatches"}`;
    }
    if (!addSwatchBtn) {
      return;
    }
    const isMax = total >= MAX_PALETTE_SWATCHES;
    addSwatchBtn.disabled = isMax;
    const msg = isMax ? MAX_SWATCHES_MSG : ADD_SWATCH_LABEL;
    addSwatchBtn.setAttribute("aria-label", msg);
    addSwatchBtn.setAttribute("title", msg);
  };

  if (addSwatchBtn) {
    addSwatchBtn.addEventListener(
      "click",
      () => {
        const result = addPaletteSwatch();
        if (result.ok) {
          showToast(`Added swatch (${result.count}/${MAX_PALETTE_SWATCHES})`);
        } else if (result.reason === "max") {
          showToast(MAX_SWATCHES_MSG);
        }
      },
      { signal: abortController.signal }
    );
  }

  const unsubSwatchCount = store.subscribe(
    (s) => s.colors.length,
    syncSwatchCountControls
  );
  syncSwatchCountControls(store.getState().colors.length);

  const stageRoot = rootEl.querySelector(".app-shell") ?? rootEl;
  const viewSwitcherCtrl = initViewSwitcher(stageRoot);

  const ioTriggers = [["#btn-export-hub", callbacks.onOpenExport]];
  for (const [selector, handler] of ioTriggers) {
    if (typeof handler !== "function") {
      continue;
    }
    stageRoot
      .querySelector(selector)
      ?.addEventListener("click", () => handler(), {
        signal: abortController.signal,
      });
  }

  const controllers = [
    viewSwitcherCtrl,
    tooltipsCtrl,
    stageFadeCtrl,
    gradientsFadeCtrl,
    datavisFadeCtrl,
  ];

  const refs = {
    sidebarEl: rootEl.querySelector(".control-rail"),
    paletteBarsEl: rootEl.querySelector("#palette-bars"),
    paletteBarsSemanticEl: rootEl.querySelector("#palette-bars-semantic"),
    colorCardsEl: rootEl.querySelector("#palette"),
    tabContainers: {
      preview: rootEl.querySelector("#live-preview"),
      gamut: rootEl.querySelector("#gamut-curves"),
      gradients: gradientsGrid,
      matrix: rootEl.querySelector("#contrast-matrix"),
      semantic: rootEl.querySelector("#semantic-colors"),
      datavis: datavisContainer,
    },
  };

  return {
    refs,
    destroy() {
      abortController.abort();
      unsubSwatchCount();
      for (const ctrl of controllers) {
        ctrl?.destroy?.();
      }
      rootEl.replaceChildren();
    },
  };
};
