/**
 * Palette Studio v2.1 - Main Application Entry (App Layer)
 * Orchestrates modular widgets, state store, and shared services.
 */

import {
  generate,
  setPalette,
  store,
  updateSettings,
} from "../entities/palette/index.js";
import { mountStudioPage } from "../pages/studio/index.js";
import { storageService } from "../shared/platform/index.js";
import { CVD_FILTERS_SVG } from "../shared/ui/cvd-filters/index.js";
import { ICON_SPRITE_SVG } from "../shared/ui/icons/index.js";
import { showToast } from "../shared/ui/toast/index.js";
import { initColorCards } from "../widgets/color-cards/index.js";
import { initModals } from "../widgets/modals/index.js";
import { initPaletteBars } from "../widgets/palette-bars/index.js";
import { initSidebar } from "../widgets/sidebar/index.js";
import { initSwatchBoard } from "../widgets/swatch-board/index.js";

/**
 * @typedef {Object} AppInstance
 * @property {Object | null} modals
 * @property {Object | null} paletteBars
 * @property {Object | null} swatchBoard
 * @property {Object | null} colorCards
 * @property {Object | null} livePreview
 * @property {Object | null} gamutCurves
 * @property {Object | null} pairedGradients
 * @property {Object | null} contrastMatrix
 * @property {Object | null} semanticTokens
 * @property {Object | null} dataVisScales
 * @property {Object | null} sidebar
 * @property {() => void} destroy
 */

let activeAppInstance = null;

const TAB_SPECS = {
  preview: {
    key: "livePreview",
    load: async (el) => {
      const { initLivePreview } = await import(
        "../widgets/live-preview/index.js"
      );
      return initLivePreview(el);
    },
  },
  gamut: {
    key: "gamutCurves",
    load: async (el) => {
      const { initGamutCurves } = await import(
        "../widgets/gamut-curves/index.js"
      );
      return initGamutCurves(el);
    },
  },
  gradients: {
    key: "pairedGradients",
    load: async (el) => {
      const { initPairedGradients } = await import(
        "../widgets/paired-gradients/index.js"
      );
      return initPairedGradients(el);
    },
  },
  matrix: {
    key: "contrastMatrix",
    load: async (el) => {
      const { initContrastMatrix } = await import(
        "../widgets/contrast-matrix/index.js"
      );
      return initContrastMatrix(el);
    },
  },
  semantic: {
    key: "semanticTokens",
    load: async (el) => {
      const { initSemanticTokens } = await import(
        "../widgets/semantic-tokens/index.js"
      );
      return initSemanticTokens(el);
    },
  },
  datavis: {
    key: "dataVisScales",
    load: async (el) => {
      const { initDataVisScales } = await import(
        "../widgets/datavis-scales/index.js"
      );
      return initDataVisScales(el);
    },
  },
};

const applyTheme = (theme) => {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.setAttribute("data-theme", theme);
  }
};

const resolveInitialTheme = () => {
  const rawStoredTheme = storageService.get("ps_theme");
  if (rawStoredTheme === "dark" || rawStoredTheme === "light") {
    return rawStoredTheme;
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches
    ? "dark"
    : "light";
};

const ensureGlobalSvgDefs = () => {
  if (typeof document === "undefined" || !document.body) {
    return;
  }
  const mountSvg = (selector, markup) => {
    if (document.querySelector(selector)) {
      return;
    }
    const template = document.createElement("template");
    template.innerHTML = markup;
    document.body.prepend(template.content.cloneNode(true));
  };
  mountSvg("#cvd-svg-filters", CVD_FILTERS_SVG);
  mountSvg(".icon-sprite-defs", ICON_SPRITE_SVG);
};

/**
 * Initializes the full Palette Studio application orchestrator.
 * @returns {AppInstance}
 */
export function initApp() {
  if (activeAppInstance) {
    return activeAppInstance;
  }

  ensureGlobalSvgDefs();
  let isDestroyed = false;
  const modals = initModals();
  const studioPage = mountStudioPage(document.querySelector("#app"), {
    onOpenExport: () => modals.openExport(),
  });
  const { refs } = studioPage;

  const sidebar = initSidebar(refs?.sidebarEl ?? null);
  const colorCards = initColorCards(refs?.colorCardsEl ?? null);
  const paletteBars = initPaletteBars(refs?.paletteBarsEl ?? null, {
    semanticMiniEl: refs?.paletteBarsSemanticEl ?? null,
    onSelectSwatch: (index, activeStudioTab) => {
      if (activeStudioTab === "cards") {
        colorCards?.scrollToIndex(index);
      }
    },
  });
  const swatchBoard = initSwatchBoard(document);

  store.setState({ activeTheme: resolveInitialTheme() });

  const initialState = store.getState();
  const initialResult = generate({
    colors: [],
    locked: [],
    settings: {
      ...initialState.settings,
      activeTheme: initialState.activeTheme,
      parameterLocks: initialState.parameterLocks,
      contrastMode: initialState.contrastMode,
    },
    randomizeParams: true,
  });

  if (initialResult.colors) {
    updateSettings(initialResult.settingsPatch);
    setPalette(initialResult.colors, initialResult.colorNames, {
      seed: initialResult.seed,
    });
  }

  const unsubTheme = store.subscribe(
    (s) => s.activeTheme,
    (theme) => {
      applyTheme(theme);
      storageService.set("ps_theme", theme);
    }
  );
  applyTheme(store.getState().activeTheme);

  const loadedTabs = new Set();
  const ensureTabWidget = async (tab) => {
    const spec = TAB_SPECS[tab];
    if (!spec || loadedTabs.has(tab)) {
      return;
    }
    loadedTabs.add(tab);
    try {
      const widget = await spec.load(refs?.tabContainers?.[tab] ?? null);
      if (isDestroyed) {
        widget?.destroy?.();
        return;
      }
      instance[spec.key] = widget;
    } catch (error) {
      loadedTabs.delete(tab);
      showToast("Failed to load tab view", "error");
      throw error;
    }
  };

  const loadTabSafely = (tab) => {
    ensureTabWidget(tab).catch(() => {
      /* handled via toast inside ensureTabWidget */
    });
  };

  const unsubTab = store.subscribe(
    (s) => s.activeStudioTab,
    (tab) => {
      loadTabSafely(tab);
    }
  );

  const instance = {
    modals,
    paletteBars,
    swatchBoard,
    colorCards,
    livePreview: null,
    gamutCurves: null,
    pairedGradients: null,
    contrastMatrix: null,
    semanticTokens: null,
    dataVisScales: null,
    sidebar,
    destroy() {
      isDestroyed = true;
      sidebar?.destroy?.();
      instance.dataVisScales?.destroy?.();
      instance.semanticTokens?.destroy?.();
      instance.contrastMatrix?.destroy?.();
      instance.pairedGradients?.destroy?.();
      instance.gamutCurves?.destroy?.();
      instance.livePreview?.destroy?.();
      colorCards?.destroy?.();
      swatchBoard?.destroy?.();
      paletteBars?.destroy?.();
      modals.destroy();
      unsubTab?.();
      unsubTheme?.();
      studioPage.destroy();
      if (activeAppInstance === instance) {
        activeAppInstance = null;
      }
    },
  };

  loadTabSafely(store.getState().activeStudioTab);

  activeAppInstance = instance;
  return instance;
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        initApp();
      },
      { once: true }
    );
  } else {
    initApp();
  }
}
