/**
 * Palette Studio v2.1 - DataVis Scales Widget Orchestrator
 * Coordinates:
 * 1. Header controls (distinguishability badge, Separate Colors repulsion optimizer).
 * 2. Sequential Ramps (Hue Shift 0° = Single-Hue, >0° = Multi-Hue) + Palette Spectrum.
 * 3. Diverging Scales (Cynthia Brewer optical balance, pole pickers, multi-scale stack).
 * 4. Cyclic Scale Loops (closed-loop stadium track SVG, multi-scale stack).
 * 5. Bivariate Matrices (2×2–7×7 bilinear OKLab grids, multi-scale stack).
 */

import { setPalette, store } from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/index.js";
import { storageService } from "../../../shared/platform/index.js";
import { createEmptyState } from "../../../shared/ui/empty-state/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { createBivariateCard } from "./datavis-bivariate.js";
import { initDataVisControls } from "./datavis-controls.js";
import { createCyclicCard } from "./datavis-cyclic.js";
import { createDivergingCard } from "./datavis-diverging.js";
import { DEFAULT_SCALE_STEPS } from "./datavis-helpers.js";
import {
  createSequentialCard,
  createSpectrumCard,
} from "./datavis-sequential.js";

const COLLAPSED_KEY = "ps_datavis_collapsed_sections_v1";

const createDataVisHeaderEl = () => {
  const header = document.createElement("div");
  header.className = "datavis-header";
  header.innerHTML = `
    <div class="datavis-title-group">
      <span class="datavis-metric-pill safe" id="datavis-dist-badge">Distinguishable</span>
      <button
        aria-label="Separate series colors for distinction"
        class="action-btn action-btn-secondary"
        id="btn-repulse-wanthue"
        title="Separate series colors in OKLab"
        type="button"
      >
        Separate Colors
      </button>
    </div>
  `;
  return header;
};

/**
 * Initializes the DataVis Scales widget inside container element.
 * @param {HTMLElement} containerEl - Container DOM element (#datavis-scales-container).
 * @returns {{ render: Function, destroy: Function }|null} Component controller.
 */
export function initDataVisScales(containerEl) {
  if (!containerEl) {
    return null;
  }

  let headerEl = null;
  let badgeEl = null;
  let repulseBtnEl = null;
  const existingHeader =
    containerEl.parentElement?.querySelector(".datavis-header");
  if (existingHeader) {
    badgeEl = existingHeader.querySelector("#datavis-dist-badge");
    repulseBtnEl = existingHeader.querySelector("#btn-repulse-wanthue");
  } else if (containerEl.parentElement) {
    headerEl = createDataVisHeaderEl();
    badgeEl = headerEl.querySelector("#datavis-dist-badge");
    repulseBtnEl = headerEl.querySelector("#btn-repulse-wanthue");
    containerEl.parentElement.insertBefore(headerEl, containerEl);
  }

  if (!containerEl.getAttribute("role")) {
    containerEl.setAttribute("role", "region");
    containerEl.setAttribute("aria-label", "Data visualization scales studio");
  }

  let sequentialSteps = DEFAULT_SCALE_STEPS;
  let spectrumSteps = DEFAULT_SCALE_STEPS;
  let divergingSteps = DEFAULT_SCALE_STEPS;
  let sequentialHueShift = 0; // 0..120 degrees
  let spectrumSpace = "oklch";

  let divergingScales = [{ poleA: 0, poleB: 1, userSelected: false }];
  let cyclicScales = [{ count: null, stops: [], between: 1 }];
  let bivariateScales = [
    { poleX: 0, poleY: 1, gridSize: 3, userSelected: false },
  ];
  const savedCollapsed = storageService.getJSON(COLLAPSED_KEY, []);
  const collapsedSections = new Set(
    Array.isArray(savedCollapsed) ? savedCollapsed : []
  );
  let activeCardCleanups = [];
  let collapseAbortController = new AbortController();

  const attachSectionCollapse = (cardEl, sectionId) => {
    const titleEl = cardEl?.querySelector(".datavis-card-title");
    if (!titleEl) {
      return;
    }
    const labelText = titleEl.textContent?.trim() || "";
    const isCollapsed = collapsedSections.has(sectionId);
    cardEl.classList.toggle("is-collapsed", isCollapsed);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "datavis-section-toggle";
    btn.setAttribute("aria-expanded", String(!isCollapsed));
    btn.setAttribute(
      "aria-label",
      `${isCollapsed ? "Expand" : "Collapse"} ${labelText}`
    );
    btn.innerHTML = `<span>${esc(labelText)}</span><span class="datavis-section-toggle-icon" aria-hidden="true">${renderIcon("chevron-down")}</span>`;
    btn.addEventListener(
      "click",
      () => {
        const nextCollapsed = !cardEl.classList.contains("is-collapsed");
        cardEl.classList.toggle("is-collapsed", nextCollapsed);
        btn.setAttribute("aria-expanded", String(!nextCollapsed));
        btn.setAttribute(
          "aria-label",
          `${nextCollapsed ? "Expand" : "Collapse"} ${labelText}`
        );
        if (nextCollapsed) {
          collapsedSections.add(sectionId);
        } else {
          collapsedSections.delete(sectionId);
        }
        storageService.setJSON(COLLAPSED_KEY, [...collapsedSections]);
      },
      { signal: collapseAbortController.signal }
    );

    titleEl.replaceChildren(btn);
  };

  function cleanupCards() {
    collapseAbortController.abort();
    collapseAbortController = new AbortController();
    for (const destroyCard of activeCardCleanups) {
      destroyCard?.();
    }
    activeCardCleanups = [];
  }

  function render(state = store.getState()) {
    const {
      colors = [],
      colorNames = [],
      locked = [],
      settings = {},
      softProof = false,
      activeTheme,
    } = state;
    cleanupCards();
    containerEl.innerHTML = "";

    const gamutTarget = settings.gamutTarget || "p3";

    if (colors.length === 0) {
      controls.syncBadge([], [], gamutTarget);
      const emptyEl = createEmptyState({
        variant: "compact",
        description:
          "Add or generate a palette to preview data visualization scales",
      });
      if (emptyEl) {
        containerEl.appendChild(emptyEl);
      }
      return;
    }

    const isDark =
      activeTheme === "dark" ||
      document?.documentElement?.getAttribute("data-theme") === "dark";

    controls.syncBadge(colors, locked, gamutTarget);

    const mountCard = (cardEl, sectionId) => {
      if (typeof cardEl.destroy === "function") {
        activeCardCleanups.push(cardEl.destroy);
      }
      attachSectionCollapse(cardEl, sectionId);
      containerEl.appendChild(cardEl);
    };

    mountCard(
      createSequentialCard({
        colors,
        colorNames,
        steps: sequentialSteps,
        hueShift: sequentialHueShift,
        gamutTarget,
        softProof,
        onStepsChange: (nextSteps) => {
          sequentialSteps = nextSteps;
        },
        onHueShiftChange: (nextShift) => {
          sequentialHueShift = nextShift;
        },
      }),
      "sequential"
    );

    mountCard(
      createSpectrumCard({
        colors,
        steps: spectrumSteps,
        space: spectrumSpace,
        gamutTarget,
        softProof,
        onStepsChange: (nextSteps) => {
          spectrumSteps = nextSteps;
        },
        onSpaceChange: (nextSpace) => {
          spectrumSpace = nextSpace;
        },
      }),
      "spectrum"
    );

    mountCard(
      createDivergingCard({
        colors,
        colorNames,
        steps: divergingSteps,
        gamutTarget,
        softProof,
        isDark,
        divergingScales,
        onStepsChange: (nextSteps) => {
          divergingSteps = nextSteps;
        },
        onScalesChange: (nextScales) => {
          divergingScales = nextScales;
          render(store.getState());
        },
      }),
      "diverging"
    );

    mountCard(
      createCyclicCard({
        colors,
        colorNames,
        gamutTarget,
        softProof,
        cyclicScales,
        onScalesChange: (nextScales, shouldRerender) => {
          cyclicScales = nextScales;
          if (shouldRerender) {
            render(store.getState());
          }
        },
      }),
      "cyclic"
    );

    mountCard(
      createBivariateCard({
        colors,
        colorNames,
        gamutTarget,
        softProof,
        isDark,
        bivariateScales,
        onScalesChange: (nextScales, shouldRerender) => {
          bivariateScales = nextScales;
          if (shouldRerender) {
            render(store.getState());
          }
        },
      }),
      "bivariate"
    );
  }

  const controls = initDataVisControls({
    badgeEl,
    repulseBtnEl,
    onPaletteOptimized: (newColors) => {
      setPalette(newColors);
    },
  });

  // Reactive store subscription
  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      colorNames: s.colorNames,
      locked: s.locked,
      gamutTarget: s.settings?.gamutTarget,
      softProof: s.softProof,
      activeTheme: s.activeTheme,
      activeStudioTab: s.activeStudioTab,
    }),
    (slice) => {
      if (slice.activeStudioTab === "datavis") {
        render(store.getState());
      }
    }
  );

  // Initial render
  render(store.getState());

  return {
    render: () => render(store.getState()),
    destroy() {
      cleanupCards();
      unsubscribe();
      controls.destroy();
      headerEl?.remove();
      containerEl.innerHTML = "";
    },
  };
}
