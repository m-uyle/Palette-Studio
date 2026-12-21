/**
 * Palette Studio v2.1 - DataVis Bivariate Matrix Subcomponent
 * Renders 2D bilinear OKLab color matrices (2×2 to 7×7) with multi-matrix stacking,
 * single-row pole/size controls, and full-width square grids.
 */

import {
  clamp,
  findBestOpposingPairs,
  generateBivariateMatrix,
  rgbToHex,
} from "../../../entities/palette/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { createStepScrubber } from "../../../shared/ui/scrubber/index.js";
import {
  buildPoleDropdownHtml,
  cleanColorName,
  createRowListController,
  pairKey,
  wirePoleDropdown,
} from "./datavis-helpers.js";
import { createScaleStepChip } from "./datavis-step-chip.js";

const MIN_BIV_SIZE = 2;
const DEFAULT_BIV_SIZE = 3;
const MAX_BIV_SIZE = 7;
const SCRUBBER_PIXELS_PER_STEP = 12;

const resolveMatrixPoles = (colors, opposingPairs, scaleState) => {
  const n = colors.length;
  let curPoleX = scaleState.poleX ?? 0;
  let curPoleY = scaleState.poleY ?? Math.min(1, Math.max(0, n - 1));

  if (!scaleState.userSelected || curPoleX >= n || curPoleY >= n) {
    if (opposingPairs.length > 0) {
      curPoleX = opposingPairs[0].idxA;
      curPoleY = opposingPairs[0].idxB;
    } else {
      curPoleX = 0;
      curPoleY = Math.min(1, Math.max(0, n - 1));
    }
  }

  if (n >= 2 && curPoleX === curPoleY) {
    curPoleY = (curPoleX + 1) % n;
  }

  return { curPoleX, curPoleY };
};

const pickNextBivariatePreset = (colors, opposingPairs, existingScales) => {
  const n = colors.length;
  const usedKeys = new Set(
    existingScales.map((s) => pairKey(s.poleX ?? 0, s.poleY ?? 1))
  );
  for (const pair of opposingPairs) {
    if (!usedKeys.has(pairKey(pair.idxA, pair.idxB))) {
      return {
        poleX: pair.idxA,
        poleY: pair.idxB,
        gridSize: DEFAULT_BIV_SIZE,
        userSelected: true,
      };
    }
  }
  const offset = existingScales.length % Math.max(1, n);
  const poleY = n >= 2 ? (offset + 1) % n : 0;
  return {
    poleX: offset,
    poleY,
    gridSize: DEFAULT_BIV_SIZE,
    userSelected: true,
  };
};

const renderMatrixCells = (gridContainer, matrix) => {
  if (!gridContainer) {
    return;
  }
  gridContainer.style.setProperty("--biv-grid-size", String(matrix.gridSize));
  gridContainer.replaceChildren();

  for (const cell of matrix.cells) {
    const cellEl = createScaleStepChip({
      hex: cell.hex,
      rgb: cell.rgb,
      title: `${cell.label}: ${cell.hex} (L ${cell.l}%, C ${cell.c})`,
      label: cell.label,
      ariaLabel: `Copy matrix cell ${cell.label}: ${cell.hex}`,
      copyMessage: `Matrix ${cell.label} (${cell.hex}) copied!`,
      className: "datavis-biv-cell",
      labelClassName: "datavis-biv-cell-lbl",
    });
    gridContainer.appendChild(cellEl);
  }
};

const buildBivariateItemHtml = ({
  dropXId,
  dropYId,
  curPoleX,
  curPoleY,
  namePoleX,
  namePoleY,
  hexPoleX,
  hexPoleY,
  colors,
  cleanNames,
  canRemove,
}) => `
  <div class="datavis-biv-toolbar">
    ${buildPoleDropdownHtml({
      id: dropXId,
      ariaLabel: "Variable X color",
      selectedIndex: curPoleX,
      selectedName: namePoleX,
      selectedHex: hexPoleX,
      colors,
      colorNames: cleanNames,
    })}
    <button
      type="button"
      class="datavis-pole-swap-btn"
      aria-label="Swap X and Y colors"
      title="Swap X and Y"
    >
      ${renderIcon("swap", { size: "sm", strokeWidth: 2.2 })}
    </button>
    ${buildPoleDropdownHtml({
      id: dropYId,
      ariaLabel: "Variable Y color",
      selectedIndex: curPoleY,
      selectedName: namePoleY,
      selectedHex: hexPoleY,
      colors,
      colorNames: cleanNames,
    })}
    <div class="datavis-biv-scrubber-host"></div>
    ${
      canRemove
        ? `<button type="button" class="datavis-row-remove-btn" aria-label="Remove bivariate matrix" title="Remove matrix">${renderIcon("close", { size: "sm" })}</button>`
        : ""
    }
  </div>
  <div class="datavis-biv-grid"></div>
`;

const createBivariateItem = (ctx) => {
  const {
    rowIdx,
    scaleState,
    canRemove,
    colors,
    cleanNames,
    opposingPairs,
    gamutTarget,
    softProof,
    isDark,
    onUpdateRow,
    onRemoveRow,
  } = ctx;

  const n = colors.length;
  const { curPoleX, curPoleY } = resolveMatrixPoles(
    colors,
    opposingPairs,
    scaleState
  );
  const rgbPoleX = colors[curPoleX] || colors[0];
  const rgbPoleY = colors[curPoleY] || colors[Math.min(1, n - 1)] || colors[0];
  const namePoleX = cleanNames[curPoleX] || `Color ${curPoleX + 1}`;
  const namePoleY = cleanNames[curPoleY] || `Color ${curPoleY + 1}`;
  const hexPoleX = rgbToHex(rgbPoleX);
  const hexPoleY = rgbToHex(rgbPoleY);

  let curGridSize = clamp(
    Math.round(Number(scaleState.gridSize) || DEFAULT_BIV_SIZE),
    MIN_BIV_SIZE,
    MAX_BIV_SIZE
  );

  const itemEl = document.createElement("div");
  itemEl.className = "datavis-biv-item";
  const dropXId = `datavis-biv-x-${rowIdx}`;
  const dropYId = `datavis-biv-y-${rowIdx}`;

  itemEl.innerHTML = buildBivariateItemHtml({
    dropXId,
    dropYId,
    curPoleX,
    curPoleY,
    namePoleX,
    namePoleY,
    hexPoleX,
    hexPoleY,
    colors,
    cleanNames,
    canRemove,
  });

  const gridEl = itemEl.querySelector(".datavis-biv-grid");
  const rebuildMatrix = (nextSize) => {
    const matrix = generateBivariateMatrix(rgbPoleX, rgbPoleY, nextSize, {
      targetGamut: gamutTarget,
      softProof,
      isDark,
    });
    renderMatrixCells(gridEl, matrix);
  };
  rebuildMatrix(curGridSize);

  const handlePoleSelect = (axis, nextIdx) => {
    let nextX = curPoleX;
    let nextY = curPoleY;
    if (axis === "x") {
      nextX = nextIdx;
      if (n >= 2 && nextIdx === curPoleY) {
        nextY = curPoleX;
      }
    } else {
      nextY = nextIdx;
      if (n >= 2 && nextIdx === curPoleX) {
        nextX = curPoleY;
      }
    }
    onUpdateRow(
      rowIdx,
      {
        poleX: nextX,
        poleY: nextY,
        gridSize: curGridSize,
        userSelected: true,
      },
      true
    );
  };

  const dropX = wirePoleDropdown({
    el: itemEl.querySelector(`#${dropXId}`),
    key: "x",
    defaultValue: curPoleX,
    maxIndex: n,
    onSelect: handlePoleSelect,
  });

  const dropY = wirePoleDropdown({
    el: itemEl.querySelector(`#${dropYId}`),
    key: "y",
    defaultValue: curPoleY,
    align: "end",
    maxIndex: n,
    onSelect: handlePoleSelect,
  });

  const abortController = new AbortController();
  const { signal } = abortController;

  itemEl.querySelector(".datavis-pole-swap-btn")?.addEventListener(
    "click",
    () => {
      onUpdateRow(
        rowIdx,
        {
          poleX: curPoleY,
          poleY: curPoleX,
          gridSize: curGridSize,
          userSelected: true,
        },
        true
      );
    },
    { signal }
  );

  const scrubberHost = itemEl.querySelector(".datavis-biv-scrubber-host");
  const scrubber = createStepScrubber({
    value: curGridSize,
    min: MIN_BIV_SIZE,
    max: MAX_BIV_SIZE,
    step: 1,
    pixelsPerStep: SCRUBBER_PIXELS_PER_STEP,
    ariaLabel: "Matrix grid size",
    decAriaLabel: "Decrease matrix size",
    incAriaLabel: "Increase matrix size",
    formatValue: (v) => `${v}×${v}`,
    onChange: (nextSize) => {
      curGridSize = nextSize;
      rebuildMatrix(nextSize);
      onUpdateRow(
        rowIdx,
        {
          poleX: curPoleX,
          poleY: curPoleY,
          gridSize: nextSize,
          userSelected: scaleState.userSelected ?? true,
        },
        false
      );
    },
  });
  if (scrubberHost) {
    scrubberHost.replaceWith(scrubber.element);
  }

  itemEl.querySelector(".datavis-row-remove-btn")?.addEventListener(
    "click",
    () => {
      onRemoveRow(rowIdx);
    },
    { signal }
  );

  return {
    element: itemEl,
    destroy: () => {
      dropX?.destroy();
      dropY?.destroy();
      scrubber.destroy();
      abortController.abort();
    },
  };
};

/**
 * Builds the Bivariate Matrix card supporting multiple 2D grids.
 * @param {Object} props
 * @param {Array<number[]>} props.colors - Palette sRGB triplets.
 * @param {string[]} [props.colorNames=[]] - Swatch role names.
 * @param {string} props.gamutTarget - Gamut target ('srgb' or 'p3').
 * @param {boolean} props.softProof - Print proof simulation active.
 * @param {boolean} props.isDark - Theme context.
 * @param {Array<Object>} [props.bivariateScales] - Array of matrix states.
 * @param {Function} [props.onScalesChange] - Callback on matrices change.
 * @returns {HTMLDivElement & { destroy: () => void }} Bivariate card element.
 */
export function createBivariateCard(props = {}) {
  const {
    colors = [],
    colorNames = [],
    gamutTarget = "p3",
    softProof = false,
    isDark = false,
    bivariateScales = [],
    onScalesChange = null,
  } = props;
  const card = document.createElement("div");
  card.className = "datavis-card";
  card.id = "datavis-biv-section";
  const abortController = new AbortController();

  if (colors.length === 0) {
    card.destroy = () => abortController.abort();
    return card;
  }

  const cleanNames = colors.map((_, i) => cleanColorName(colorNames[i], i));
  const opposingPairs = findBestOpposingPairs(colors, cleanNames);
  const initialList =
    Array.isArray(bivariateScales) && bivariateScales.length > 0
      ? bivariateScales
      : [
          {
            poleX: 0,
            poleY: 1,
            gridSize: DEFAULT_BIV_SIZE,
            userSelected: false,
          },
        ];
  const rowList = createRowListController(initialList, onScalesChange);

  card.innerHTML = `
    <div class="datavis-card-top">
      <div class="datavis-card-meta">
        <div class="datavis-card-title">
          <span>Bivariate Matrix</span>
        </div>
      </div>
    </div>

    <div class="datavis-biv-container"></div>
  `;

  const containerEl = card.querySelector(".datavis-biv-container");
  const itemCleanups = [];

  for (const [rowIdx, scaleState] of rowList.getList().entries()) {
    const item = createBivariateItem({
      rowIdx,
      scaleState,
      canRemove: rowList.canRemove,
      colors,
      cleanNames,
      opposingPairs,
      gamutTarget,
      softProof,
      isDark,
      onUpdateRow: rowList.updateRow,
      onRemoveRow: rowList.removeRow,
    });
    itemCleanups.push(item.destroy);
    containerEl.appendChild(item.element);
  }

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "action-btn action-btn-secondary datavis-row-add-btn";
  addBtn.id = "datavis-biv-add";
  addBtn.setAttribute("aria-label", "Add bivariate matrix");
  addBtn.setAttribute("title", "Add another bivariate matrix");
  addBtn.innerHTML = renderIcon("plus", { size: "sm" });
  addBtn.addEventListener(
    "click",
    () => {
      const nextPreset = pickNextBivariatePreset(
        colors,
        opposingPairs,
        rowList.getList()
      );
      rowList.appendRow(nextPreset);
    },
    { signal: abortController.signal }
  );
  containerEl.appendChild(addBtn);

  card.destroy = () => {
    abortController.abort();
    for (const cleanup of itemCleanups) {
      cleanup();
    }
  };

  return card;
}
