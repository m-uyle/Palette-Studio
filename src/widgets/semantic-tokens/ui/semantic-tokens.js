/**
 * Palette Studio v2.1 - Semantic Tokens Widget
 * Swatch-board-style 2x2 interactive tiles (Success, Warning, Error, Info)
 * with adaptive edge protection, active pill indicator, lock/eyedropper/reroll controls,
 * and right-hand inspector synchronization.
 */

import {
  buildSemanticColors,
  hexToRgb,
  rerollSemanticColor,
  resolveSemanticModes,
  rgbToHex,
  setActiveSemanticIndex,
  store,
  toggleSemanticLock,
  updateSemanticColor,
} from "../../../entities/palette/index.js";
import {
  clipboardService,
  eyeDropperService,
} from "../../../shared/platform/index.js";
import { createEmptyState } from "../../../shared/ui/empty-state/index.js";
import { triggerInSituFeedback } from "../../../shared/ui/in-situ-feedback/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  createSemanticTile,
  updateSemanticTile,
} from "./semantic-tile-view.js";

const DEFAULT_GAMUT = "p3";
const REGION_LABEL = "Semantic color tokens";
const COPIED_LABEL = "Copied";
const EMPTY_DESCRIPTION =
  "Add or generate a palette to preview harmonized semantic tokens";
const MSG_UNLOCK_SAMPLE = "Unlock color to sample";
const MSG_UNLOCK_REROLL = "Unlock color to reroll";
const MSG_EYEDROPPER_UNSUPPORTED =
  "EyeDropper is not supported in this browser";

const parseIndex = (rawValue) => {
  if (rawValue === undefined || rawValue === "") {
    return Number.NaN;
  }
  const parsed = Number(rawValue);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
};

const normalizeOverrides = (semanticColors) => {
  if (
    semanticColors &&
    typeof semanticColors === "object" &&
    !Array.isArray(semanticColors)
  ) {
    return semanticColors;
  }
  return {};
};

const syncSemanticTiles = (
  containerEl,
  semanticList,
  { targetGamut, softProof, activeSemanticIndex, semanticLocks }
) => {
  const existingTiles = containerEl.querySelectorAll(":scope > .semantic-tile");
  if (existingTiles.length !== semanticList.length) {
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < semanticList.length; i += 1) {
      fragment.appendChild(createSemanticTile(i));
    }
    containerEl.replaceChildren(fragment);
  }

  const tiles = containerEl.querySelectorAll(":scope > .semantic-tile");
  const activeIdx = Math.max(
    0,
    Math.min(semanticList.length - 1, Number(activeSemanticIndex) || 0)
  );

  for (const [index, item] of semanticList.entries()) {
    const tile = tiles[index];
    if (!tile) {
      continue;
    }
    updateSemanticTile(tile, item, index, {
      targetGamut,
      softProof,
      isActive: index === activeIdx,
      isLocked: Boolean(semanticLocks?.[item.key]),
    });
  }
};

/**
 * Initializes the Semantic Tokens widget inside `containerEl`.
 * @param {HTMLElement|null} containerEl
 * @returns {{ render: () => void, destroy: () => void } | null}
 */
export function initSemanticTokens(containerEl) {
  if (!containerEl) {
    return null;
  }

  if (containerEl.tagName !== "SECTION" && !containerEl.hasAttribute("role")) {
    containerEl.setAttribute("role", "region");
  }
  if (!containerEl.hasAttribute("aria-label")) {
    containerEl.setAttribute("aria-label", REGION_LABEL);
  }

  let isDestroyed = false;
  let currentSemanticList = [];
  const abortController = new AbortController();

  const sampleSemanticColor = async (item) => {
    const { semanticLocks = {} } = store.getState();
    if (semanticLocks[item.key]) {
      showToast(MSG_UNLOCK_SAMPLE);
      return;
    }
    const picked = await eyeDropperService.pickHex();
    if (!picked.supported) {
      showToast(MSG_EYEDROPPER_UNSUPPORTED, "warning");
      return;
    }
    if (isDestroyed || picked.cancelled) {
      return;
    }
    const parsed = hexToRgb(picked.sRGBHex);
    if (parsed) {
      updateSemanticColor(item.key, parsed);
      showToast(`${item.label} sampled (${rgbToHex(parsed)})`);
    }
  };

  const rerollSingleSemantic = (item) => {
    const { settings = {}, semanticLocks = {} } = store.getState();
    if (semanticLocks[item.key]) {
      showToast(MSG_UNLOCK_REROLL);
      return;
    }
    const targetGamut = settings.gamutTarget || DEFAULT_GAMUT;
    const nextRgb = rerollSemanticColor(item.key, targetGamut, item.rgb);
    if (nextRgb) {
      updateSemanticColor(item.key, nextRgb);
      showToast(`Rerolled ${item.label}`);
    }
  };

  const actionHandlers = {
    lock: (item) => toggleSemanticLock(item.key, item.rgb),
    eyedropper: (item) => sampleSemanticColor(item),
    reroll: (item) => rerollSingleSemantic(item),
  };

  const handleSemanticAction = async (actionBtn) => {
    const idx = parseIndex(actionBtn.dataset.index);
    const item = currentSemanticList[idx];
    const handler = actionHandlers[actionBtn.dataset.semanticAction];
    if (item && handler) {
      await handler(item);
    }
  };

  const onGridClick = async (e) => {
    const actionBtn = e.target.closest("[data-semantic-action]");
    if (actionBtn) {
      e.stopPropagation();
      await handleSemanticAction(actionBtn);
      return;
    }

    const hexBtn = e.target.closest("[data-copy-hex]");
    if (hexBtn) {
      e.stopPropagation();
      const hex = hexBtn.dataset.copyHex;
      const idx = parseIndex(hexBtn.dataset.index);
      if (Number.isInteger(idx)) {
        setActiveSemanticIndex(idx);
      }
      if (
        hex &&
        (await clipboardService.copy(hex)) &&
        !isDestroyed &&
        hexBtn.isConnected
      ) {
        triggerInSituFeedback(hexBtn, COPIED_LABEL);
        showToast(`Copied HEX: ${hex}`);
      }
      return;
    }

    const selectBtn = e.target.closest("[data-semantic-select]");
    if (selectBtn) {
      const idx = parseIndex(selectBtn.dataset.index);
      if (Number.isInteger(idx)) {
        setActiveSemanticIndex(idx);
      }
    }
  };

  containerEl.addEventListener("click", onGridClick, {
    signal: abortController.signal,
  });

  function render(state) {
    if (isDestroyed) {
      return;
    }

    const {
      colors = [],
      settings = {},
      softProof = false,
      activeSemanticIndex = 0,
      semanticColors = {},
      semanticLocks = {},
    } = state;

    if (!colors.length) {
      currentSemanticList = [];
      if (!containerEl.querySelector(":scope > .empty-state")) {
        const emptyEl = createEmptyState({
          variant: "compact",
          description: EMPTY_DESCRIPTION,
        });
        containerEl.replaceChildren(...(emptyEl ? [emptyEl] : []));
      }
      return;
    }

    const targetGamut = settings.gamutTarget || DEFAULT_GAMUT;
    const { chromaMode, lightnessMode } = resolveSemanticModes(settings);
    const [primaryRgb] = colors;
    const semanticList = buildSemanticColors(primaryRgb, {
      targetGamut,
      chromaMode,
      lightnessMode,
      isUnified: Boolean(settings.unifiedTonalCurve),
      overrides: normalizeOverrides(semanticColors),
    });
    currentSemanticList = semanticList;

    syncSemanticTiles(containerEl, semanticList, {
      targetGamut,
      softProof,
      activeSemanticIndex,
      semanticLocks,
    });
  }

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      settings: s.settings,
      // Triggers re-render so applySwatchEdge recomputes contrast on theme change
      activeTheme: s.activeTheme,
      softProof: s.softProof,
      activeStudioTab: s.activeStudioTab,
      activeSemanticIndex: s.activeSemanticIndex,
      semanticColors: s.semanticColors,
      semanticLocks: s.semanticLocks,
    }),
    (slice) => {
      if (slice.activeStudioTab === "semantic") {
        render(slice);
      }
    }
  );

  render(store.getState());

  return {
    render: () => render(store.getState()),
    destroy() {
      isDestroyed = true;
      unsubscribe();
      abortController.abort();
      containerEl.replaceChildren();
      currentSemanticList = [];
    },
  };
}
