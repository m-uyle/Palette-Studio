/**
 * Palette Studio v2.0 - Sidebar History Rail Subcomponent
 * Displays interactive timeline snapshots with hover/focus preview, restore,
 * and clear actions, supporting CMYK soft proofing.
 */

import {
  clearHistory,
  clearPreviewColors,
  getHistoryCursor,
  getShares,
  restoreHistory,
  rgbToHex,
  setPreviewColors,
  simulatePrintColor,
  store,
} from "../../../entities/palette/index.js";
import { createButton } from "../../../shared/ui/buttons/index.js";
import { confirmAction } from "../../../shared/ui/dialog/index.js";
import { createEmptyState } from "../../../shared/ui/empty-state/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

/**
 * Initializes History Rail section in the sidebar.
 * @param {HTMLElement} [containerEl=document] - Parent container element.
 * @returns {{ render: Function, destroy: Function }|null} Component controller.
 */
export const initSidebarHistory = (containerEl = document) => {
  const historyListEl = containerEl.querySelector("#history-list");
  const btnClearHistory = containerEl.querySelector("#btn-clear-history");

  if (!historyListEl) {
    return null;
  }

  const lifecycleAbort = new AbortController();
  let renderAbort = new AbortController();

  const clearActiveButtons = () => {
    renderAbort.abort();
    renderAbort = new AbortController();
  };

  const onClearClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const confirmed = await confirmAction({
      title: "Clear History?",
      message:
        "All snapshots in your palette history will be permanently removed.",
      confirmLabel: "Clear History",
    });
    if (!confirmed) {
      return;
    }
    clearHistory();
    showToast("Cleared history");
  };

  btnClearHistory?.addEventListener("click", onClearClick, {
    signal: lifecycleAbort.signal,
  });

  const buildHistoryItemButton = (
    snap,
    i,
    { activeCursor, softProof, roleSystem, signal }
  ) => {
    const colors = Array.isArray(snap?.colors) ? snap.colors : [];
    const hexList = colors.map(rgbToHex).join(", ");
    const label = `Snapshot #${i + 1} (${hexList}) — Click to restore`;

    const itemBtn = createButton({
      className: `history-palette-item${i === activeCursor ? " is-active" : ""}`,
      title: label,
      ariaLabel: label,
      signal,
      onClick: () => {
        clearPreviewColors();
        restoreHistory(i);
        showToast(`Restored snapshot #${i + 1}`);
      },
    });

    const shares = getShares(colors.length, roleSystem);
    for (const [ci, col] of colors.entries()) {
      const seg = document.createElement("span");
      seg.className = "history-color-segment";
      seg.style.setProperty("--seg-flex", String(shares?.[ci] || 1));
      const displayCol = softProof ? simulatePrintColor(col) : col;
      seg.style.setProperty("--seg-bg", rgbToHex(displayCol));
      itemBtn.appendChild(seg);
    }

    const previewStart = () => setPreviewColors(colors);
    const previewEnd = () => clearPreviewColors();
    for (const evt of ["mouseenter", "focus"]) {
      itemBtn.addEventListener(evt, previewStart, { signal });
    }
    for (const evt of ["mouseleave", "blur"]) {
      itemBtn.addEventListener(evt, previewEnd, { signal });
    }

    return itemBtn;
  };

  const renderHistory = (history = [], softProof = false) => {
    clearActiveButtons();

    const isEmpty = !history || history.length === 0;
    if (btnClearHistory) {
      btnClearHistory.disabled = isEmpty;
    }

    if (isEmpty) {
      const emptyEl = createEmptyState({
        variant: "compact",
        description: "No history snapshots yet",
        className: "history-empty-state",
      });
      historyListEl.replaceChildren(...(emptyEl ? [emptyEl] : []));
      return;
    }

    const activeCursor = getHistoryCursor();
    const roleSystem = store.getState().settings?.roleSystem || "brand";
    const { signal } = renderAbort;

    const items = history.map((snap, i) =>
      buildHistoryItemButton(snap, i, {
        activeCursor,
        softProof,
        roleSystem,
        signal,
      })
    );
    historyListEl.replaceChildren(...items);
  };

  const curState = store.getState();
  renderHistory(curState.history, curState.softProof);

  return {
    render: renderHistory,
    destroy() {
      clearPreviewColors();
      clearActiveButtons();
      lifecycleAbort.abort();
      historyListEl.replaceChildren();
    },
  };
};
