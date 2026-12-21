/**
 * Palette Studio - Swatch Board Widget (Master Panel for Color Cards tab)
 * Provides a calm, scannable table/list overview of all 2..12 swatches
 * synchronized with the single Active Color Inspector card on the right.
 */

import {
  hexToRgb,
  MAX_COLOR_NAME_LENGTH,
  pushHistory,
  removeSwatch,
  rerollSwatch,
  setActiveCardIndex,
  setColorName,
  store,
  toggleAllLocks,
  toggleLock,
  updateColor,
} from "../../../entities/palette/index.js";
import { syncOverflowFade } from "../../../shared/lib/index.js";
import {
  clipboardService,
  eyeDropperService,
} from "../../../shared/platform/index.js";
import { triggerInSituFeedback } from "../../../shared/ui/in-situ-feedback/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { startInlineRename } from "./inline-rename.js";
import {
  createSwatchRow,
  syncRowActiveState,
  syncRowLockState,
} from "./swatch-row-renderer.js";

const TILE_NAV_OFFSETS = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

const resolveTileNavIndex = (key, idx, total) => {
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return total - 1;
  }
  const offset = TILE_NAV_OFFSETS[key];
  if (offset === undefined) {
    return null;
  }
  return (idx + offset + total) % total;
};

const selectBoardSlice = (s) => ({
  colors: s.colors,
  colorNames: s.colorNames,
  locked: s.locked,
  settings: s.settings,
  activeCardIndex: s.activeCardIndex,
  activeStudioTab: s.activeStudioTab,
  softProof: s.softProof,
});

const needsFullRebuild = (prev, next) =>
  !prev ||
  prev.colors !== next.colors ||
  prev.colorNames !== next.colorNames ||
  prev.settings !== next.settings ||
  prev.softProof !== next.softProof ||
  prev.activeStudioTab !== next.activeStudioTab;

export function initSwatchBoard(rootEl = document) {
  const boardEl = rootEl?.querySelector?.("#swatch-board");
  if (!boardEl) {
    return null;
  }

  const controller = new AbortController();
  const { signal } = controller;
  let overflowRafId = 0;
  let lastRenderedSlice = null;

  const cancelOverflowSync = () => {
    if (overflowRafId) {
      cancelAnimationFrame(overflowRafId);
      overflowRafId = 0;
    }
  };

  const sampleSingleSwatch = async (index) => {
    const picked = await eyeDropperService.pickHex();
    if (!picked.supported) {
      showToast(
        "EyeDropper API is not supported in this browser (supported in Chromium browsers)"
      );
      return;
    }
    if (signal.aborted || picked.cancelled) {
      return;
    }
    const rgb = hexToRgb(picked.sRGBHex);
    if (rgb) {
      updateColor(index, rgb);
      pushHistory();
      showToast(`Sampled color ${picked.sRGBHex}`);
    }
  };

  const handleRerollAction = (idx) => {
    const result = rerollSwatch(idx);
    if (result.ok) {
      showToast(`Rerolled ${result.label}`);
    } else if (result.reason === "locked") {
      showToast("Unlock color to reroll");
    }
  };

  const boardActions = {
    lock: (idx, e) => {
      if (e.shiftKey) {
        toggleAllLocks();
      } else {
        toggleLock(idx);
      }
    },
    eyedropper: (idx) => sampleSingleSwatch(idx),
    reroll: (idx) => handleRerollAction(idx),
    remove: (idx) => removeSwatch(idx),
  };

  const handleBoardActionClick = async (actionBtn, e) => {
    e.stopPropagation();
    if (actionBtn.disabled) {
      return;
    }
    const action = actionBtn.dataset.boardAction;
    const idx = Number(actionBtn.dataset.index);
    const handler = action ? boardActions[action] : null;
    if (!(handler && Number.isInteger(idx))) {
      return;
    }
    await handler(idx, e);
  };

  const handleBoardCopyClick = async (copyBtn, e) => {
    e.stopPropagation();
    const val = copyBtn.dataset.copyValue;
    if (!val) {
      return;
    }
    const label = copyBtn.dataset.copyLabel || "Value";
    const ok = await clipboardService.copy(val);
    if (!ok) {
      showToast(`Failed to copy ${label}`, "error");
      return;
    }
    if (copyBtn.classList.contains("swatch-tile-hex")) {
      triggerInSituFeedback(copyBtn, "Copied");
    }
    showToast(copyBtn.dataset.copyToast || `Copied ${label}: ${val}`);
  };

  // Event delegation for tile selection, copy buttons, and row actions
  boardEl.addEventListener(
    "click",
    async (e) => {
      try {
        const actionBtn = e.target.closest("[data-board-action]");
        if (actionBtn) {
          await handleBoardActionClick(actionBtn, e);
          return;
        }
        const copyBtn = e.target.closest("[data-copy-value]");
        if (copyBtn) {
          await handleBoardCopyClick(copyBtn, e);
          return;
        }
        const tile = e.target.closest(".swatch-tile");
        const idx = Number(tile?.dataset.index);
        if (Number.isInteger(idx)) {
          setActiveCardIndex(idx);
        }
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Swatch action failed",
          "error"
        );
      }
    },
    { signal }
  );

  // Inline role rename on double-click
  boardEl.addEventListener(
    "dblclick",
    (e) => {
      const roleEl = e.target.closest(".swatch-tile-role");
      const tile = roleEl?.closest(".swatch-tile");
      const idx = Number(tile?.dataset.index);
      if (!(roleEl && Number.isInteger(idx))) {
        return;
      }
      e.stopPropagation();
      startInlineRename(roleEl, idx, {
        maxLength: MAX_COLOR_NAME_LENGTH,
        onCommit: setColorName,
        signal,
      });
    },
    { signal }
  );

  // Keyboard navigation and F2 rename across swatch tiles
  boardEl.addEventListener(
    "keydown",
    (e) => {
      const tile = e.target.closest(".swatch-tile");
      if (!tile || e.target !== tile) {
        return;
      }

      const idx = Number(tile.dataset.index);
      const total = store.getState().colors.length;
      if (!Number.isInteger(idx) || total === 0) {
        return;
      }

      if (e.key === "F2") {
        const roleEl = tile.querySelector(".swatch-tile-role");
        if (roleEl) {
          e.preventDefault();
          startInlineRename(roleEl, idx, {
            onCommit: setColorName,
            signal,
          });
        }
        return;
      }

      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setActiveCardIndex(idx);
        return;
      }

      const nextIdx = resolveTileNavIndex(e.key, idx, total);
      if (nextIdx !== null) {
        e.preventDefault();
        setActiveCardIndex(nextIdx);
        const nextTile = boardEl.querySelector(
          `.swatch-tile[data-index="${nextIdx}"]`
        );
        nextTile?.focus();
      }
    },
    { signal }
  );

  const renderFull = (state) => {
    const {
      colors = [],
      colorNames = [],
      locked = [],
      settings = {},
      activeCardIndex = 0,
      softProof = false,
    } = state;

    cancelOverflowSync();
    boardEl.dataset.count = String(colors.length);

    const isUnified = Boolean(settings.unifiedTonalCurve);
    const ctx = {
      colors,
      colorNames,
      locked,
      settings,
      activeCardIndex,
      softProof,
      gamut: settings.gamutTarget || "p3",
      tonalMode:
        settings.tonalCurveMode || (isUnified ? "unified" : "adaptive"),
    };

    const frag = document.createDocumentFragment();
    const overflowTargets = [];
    for (const [index, rgb] of colors.entries()) {
      const { row, roleEl, role } = createSwatchRow(rgb, index, ctx);
      frag.appendChild(row);
      if (roleEl) {
        overflowTargets.push([roleEl, role]);
      }
    }
    boardEl.replaceChildren(frag);

    if (overflowTargets.length > 0) {
      overflowRafId = requestAnimationFrame(() => {
        overflowRafId = 0;
        for (const [roleEl, role] of overflowTargets) {
          syncOverflowFade(roleEl, role);
        }
      });
    }
  };

  const syncIncremental = (prev, next) => {
    const rows = boardEl.children;
    if (prev.activeCardIndex !== next.activeCardIndex) {
      const prevRow = rows[prev.activeCardIndex];
      const nextRow = rows[next.activeCardIndex];
      if (prevRow) {
        syncRowActiveState(prevRow, false);
      }
      if (nextRow) {
        syncRowActiveState(nextRow, true);
      }
    }
    if (prev.locked !== next.locked) {
      for (let i = 0; i < rows.length; i += 1) {
        const wasLocked = Boolean(prev.locked?.[i]);
        const isLocked = Boolean(next.locked?.[i]);
        if (wasLocked !== isLocked) {
          syncRowLockState(rows[i], isLocked);
        }
      }
    }
  };

  const syncBoard = (slice) => {
    if (slice.activeStudioTab !== "cards") {
      return;
    }
    if (needsFullRebuild(lastRenderedSlice, slice)) {
      renderFull(slice);
    } else {
      syncIncremental(lastRenderedSlice, slice);
    }
    lastRenderedSlice = slice;
  };

  const unsubscribe = store.subscribe(selectBoardSlice, syncBoard);

  syncBoard(selectBoardSlice(store.getState()));

  return {
    destroy() {
      cancelOverflowSync();
      controller.abort();
      unsubscribe();
      boardEl.replaceChildren();
    },
  };
}
