/**
 * Palette Studio v2.0 - Palette Bars Widget
 * Coordinates continuous proportional/uniform palette strips, Tier 1 & Tier 2 splitting,
 * semantic mini-grid, and reactive store subscriptions.
 */

import {
  getTieredShares,
  resolveRoleName,
  setActiveCardIndex,
  setActiveSemanticIndex,
  setActiveStudioTab,
  store,
} from "../../../entities/palette/index.js";
import {
  createPaletteBarElement,
  updatePaletteBarElement,
} from "./bars-renderer.js";
import { renderSemanticMini } from "./semantic-mini.js";

const bindIndexedClick = (rootEl, selector, signal, onSelect) => {
  if (!rootEl) {
    return;
  }
  rootEl.addEventListener(
    "click",
    (e) => {
      const target = e.target.closest?.(selector);
      if (!target) {
        return;
      }
      const index = Number(target.dataset.index);
      if (!Number.isInteger(index) || index < 0) {
        return;
      }
      e.stopPropagation();
      onSelect(index);
    },
    { signal }
  );
};

const syncTierRow = ({
  existingRow,
  className,
  ariaLabel,
  startIdx,
  endIdx,
  shares,
  isTier2,
  displayColors,
  colorNames,
  locked,
  activeCardIndex,
  softProof,
  gamutTarget,
  isDatavis,
}) => {
  const barPropsList = [];
  for (let i = startIdx; i < endIdx; i += 1) {
    const rgb = displayColors[i];
    if (!rgb) {
      continue;
    }
    barPropsList.push({
      rgb,
      index: i,
      roleName: resolveRoleName(colorNames[i], i, isDatavis),
      flexShare: shares[i - startIdx] ?? 1,
      isLocked: Boolean(locked[i]),
      isActive: i === activeCardIndex,
      softProof,
      gamutTarget,
      isTier2,
    });
  }

  if (existingRow?.classList.contains(className)) {
    const existingCount = existingRow.children.length;
    const targetCount = barPropsList.length;
    const sharedCount = Math.min(existingCount, targetCount);

    for (let idx = 0; idx < sharedCount; idx += 1) {
      updatePaletteBarElement(existingRow.children[idx], barPropsList[idx]);
    }
    for (let idx = sharedCount; idx < targetCount; idx += 1) {
      existingRow.append(createPaletteBarElement(barPropsList[idx]));
    }
    while (existingRow.children.length > targetCount) {
      existingRow.lastElementChild?.remove();
    }
    return existingRow;
  }

  const rowEl = document.createElement("div");
  rowEl.className = `palette-bars-tier ${className}`;
  rowEl.setAttribute("role", "group");
  rowEl.setAttribute("aria-label", ariaLabel);
  rowEl.replaceChildren(...barPropsList.map(createPaletteBarElement));
  return rowEl;
};

const syncTierContainer = (containerEl, rows) => {
  if (containerEl.children[0] !== rows[0]) {
    containerEl.replaceChildren(...rows);
    return;
  }
  if (rows.length === 2 && containerEl.children.length === 1) {
    containerEl.append(rows[1]);
  } else if (rows.length === 1 && containerEl.children.length === 2) {
    containerEl.children[1].remove();
  } else if (containerEl.children.length !== rows.length) {
    containerEl.replaceChildren(...rows);
  }
};

/**
 * Initializes the Palette Bars widget in the sticky header.
 * @param {HTMLElement} containerEl - DOM container element (#palette-bars).
 * @param {Object} [options]
 * @param {HTMLElement|null} [options.semanticMiniEl] - Optional semantic mini strip container.
 * @param {(index: number, activeStudioTab: string) => void} [options.onSelectSwatch] - Optional callback after bar selection.
 * @returns {{ render: Function, destroy: Function }|null} Component controller.
 */
export const initPaletteBars = (containerEl, options = {}) => {
  if (!containerEl) {
    return null;
  }

  const {
    semanticMiniEl = containerEl
      .closest(".palette-bars-row")
      ?.querySelector("#palette-bars-semantic") ?? null,
    onSelectSwatch,
  } = options;

  containerEl.setAttribute("role", "region");
  containerEl.setAttribute("aria-label", "Palette proportional bars");

  const abortController = new AbortController();

  bindIndexedClick(
    containerEl,
    ".palette-bar[data-index]",
    abortController.signal,
    (index) => {
      setActiveCardIndex(index);
      onSelectSwatch?.(index, store.getState().activeStudioTab);
    }
  );

  bindIndexedClick(
    semanticMiniEl,
    ".palette-bars-semantic-cell[data-index]",
    abortController.signal,
    (idx) => {
      setActiveSemanticIndex(idx);
      setActiveStudioTab("semantic");
    }
  );

  const render = (state) => {
    const {
      colors = [],
      previewColors = null,
      colorNames = [],
      locked = [],
      settings = {},
      activeStudioTab = "cards",
      activeCardIndex = 0,
      softProof = false,
    } = state;

    const displayColors = previewColors || colors;
    const n = displayColors.length;

    if (n === 0) {
      containerEl.replaceChildren();
      containerEl.classList.remove("has-tier2");
      renderSemanticMini(semanticMiniEl, state);
      return;
    }

    const roleSystem = settings.roleSystem || "brand";
    const isDatavis =
      activeStudioTab === "datavis" || settings.contextOfUse === "datavis";
    const tiered = getTieredShares(n, roleSystem, isDatavis);

    containerEl.classList.toggle("has-tier2", tiered.hasTier2);

    const isMainSwatchActive = activeStudioTab !== "semantic";
    const sharedCtx = {
      displayColors,
      colorNames,
      locked,
      activeCardIndex: isMainSwatchActive ? activeCardIndex : -1,
      softProof,
      gamutTarget: settings.gamutTarget || "p3",
      isDatavis,
    };

    const tier1Count = tiered.tier1.length;
    const rows = [
      syncTierRow({
        ...sharedCtx,
        existingRow: containerEl.children[0],
        className: "palette-bars-tier1",
        ariaLabel: "Primary swatches",
        startIdx: 0,
        endIdx: tier1Count,
        shares: tiered.tier1,
        isTier2: false,
      }),
    ];

    if (tiered.hasTier2) {
      rows.push(
        syncTierRow({
          ...sharedCtx,
          existingRow: containerEl.children[1],
          className: "palette-bars-tier2",
          ariaLabel: "Secondary swatches",
          startIdx: tier1Count,
          endIdx: n,
          shares: tiered.tier2,
          isTier2: true,
        })
      );
    }

    syncTierContainer(containerEl, rows);
    renderSemanticMini(semanticMiniEl, state);
  };

  // Subscribe to reactive store slices (ignore unrelated settings like customTonalCurve)
  const unsubscribe = store.subscribe(
    (s) => {
      const isDigital = s.settings?.contextOfUse === "digital";
      return {
        colors: s.colors,
        previewColors: s.previewColors,
        colorNames: s.colorNames,
        locked: s.locked,
        gamutTarget: s.settings?.gamutTarget,
        contextOfUse: s.settings?.contextOfUse,
        roleSystem: s.settings?.roleSystem,
        unifiedTonalCurve: s.settings?.unifiedTonalCurve,
        chroma: isDigital ? s.settings?.chroma : null,
        lightness: isDigital ? s.settings?.lightness : null,
        chromaTune: isDigital ? s.settings?.chromaTune : null,
        lightnessTune: isDigital ? s.settings?.lightnessTune : null,
        semanticColors: isDigital ? s.semanticColors : null,
        activeSemanticIndex: isDigital ? s.activeSemanticIndex : null,
        activeStudioTab: s.activeStudioTab,
        activeCardIndex: s.activeCardIndex,
        softProof: s.softProof,
      };
    },
    () => render(store.getState())
  );

  render(store.getState());

  return {
    render: () => render(store.getState()),
    destroy() {
      abortController.abort();
      unsubscribe();
      containerEl.replaceChildren();
      containerEl.classList.remove("has-tier2");
      containerEl.removeAttribute("role");
      containerEl.removeAttribute("aria-label");
      if (semanticMiniEl) {
        semanticMiniEl.replaceChildren();
        semanticMiniEl.classList.add("is-hidden");
      }
    },
  };
};
