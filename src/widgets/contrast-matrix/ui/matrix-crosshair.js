/**
 * Palette Studio v2.1 - Contrast Matrix Crosshairs Subcomponent
 * Interactive row and column hover highlighting and swatch inspector selection.
 */

import { setActiveCardIndex } from "../../../entities/palette/index.js";

/**
 * Attaches row/col crosshair hover and click selection listeners to matrix container.
 * @param {HTMLElement} containerEl - Matrix grid element.
 * @param {Array<{ role: string, rgb: number[], index: number }>} items - Palette items.
 * @returns {{ destroy: Function }|null} Cleanup controller.
 */
export function attachMatrixCrosshairs(containerEl, items) {
  if (!containerEl) {
    return null;
  }

  const controller = new AbortController();
  const { signal } = controller;
  let activeCell = null;

  const clearCrosshairs = () => {
    activeCell = null;
    containerEl.classList.remove("matrix-has-hover");
    for (const c of containerEl.querySelectorAll(
      ".matrix-cell.matrix-crosshair"
    )) {
      c.classList.remove("matrix-crosshair");
    }
  };

  const updateCrosshairs = (cell) => {
    if (cell === activeCell) {
      return;
    }
    clearCrosshairs();
    if (!cell || cell.classList.contains("corner")) {
      return;
    }

    activeCell = cell;
    const { row, col } = cell.dataset;
    containerEl.classList.add("matrix-has-hover");

    if (row !== undefined) {
      for (const c of containerEl.querySelectorAll(
        `.matrix-cell[data-row="${row}"]`
      )) {
        c.classList.add("matrix-crosshair");
      }
    }
    if (col !== undefined) {
      for (const c of containerEl.querySelectorAll(
        `.matrix-cell[data-col="${col}"]`
      )) {
        c.classList.add("matrix-crosshair");
      }
    }
  };

  const onCellEnter = (e) => {
    const cell = e.target.closest(".matrix-cell");
    if (cell) {
      updateCrosshairs(cell);
    }
  };

  const onMouseLeave = () => {
    clearCrosshairs();
  };

  const onFocusOut = (e) => {
    if (!containerEl.contains(e.relatedTarget)) {
      clearCrosshairs();
    }
  };

  const onClick = (e) => {
    const cell = e.target.closest(".matrix-cell.pair");
    const rawRow = cell?.dataset.row;
    const rawCol = cell?.dataset.col;
    if (rawRow === undefined || rawRow === "" || rawCol === undefined) {
      return;
    }
    const r = Number(rawRow);
    if (
      Array.isArray(items) &&
      Number.isInteger(r) &&
      r >= 0 &&
      r < items.length
    ) {
      setActiveCardIndex(r);
    }
  };

  containerEl.addEventListener("mouseover", onCellEnter, { signal });
  containerEl.addEventListener("mouseleave", onMouseLeave, { signal });
  containerEl.addEventListener("focusin", onCellEnter, { signal });
  containerEl.addEventListener("focusout", onFocusOut, { signal });
  containerEl.addEventListener("click", onClick, { signal });

  return {
    destroy() {
      clearCrosshairs();
      controller.abort();
    },
  };
}
