/**
 * Palette Studio - Color Cards Widget
 * Orchestrates palette inspector cards, active inspector state, and reactive subscriptions.
 *
 * Performance architecture:
 *  - In-place DOM patching: card elements are created once and reused across renders.
 *    Only additions / removals and value changes cause real DOM work.
 *  - When values change, cardEl._update(props) patches existing DOM nodes in-place —
 *    never replacing the card container or range inputs, ensuring pointer capture
 *    and smooth 60–120 FPS slider dragging without interrupting user interaction.
 *  - Active-card toggling is done directly on existing nodes — no full re-render.
 */

import { store, updateSemanticColor } from "../../../entities/palette/index.js";
import {
  buildCardKey,
  resolveInspectorPayload,
} from "../model/inspector-state.js";
import { renderColorCardItem } from "./color-card-item.js";
import { updateCardMetrics } from "./sections/card-metrics.js";

export function initColorCards(containerEl) {
  if (!containerEl) {
    return null;
  }

  // Cache of rendered card elements keyed by card index.
  // Each entry: { el: HTMLElement, key: string | null }
  const cardCache = [];

  // Last known activeCardIndex so we can patch only the two affected cards.
  let prevActiveIndex = -1;
  let prevColorsSignature = "";

  const trimExcessCards = (targetCount) => {
    while (cardCache.length > targetCount) {
      const removed = cardCache.pop();
      removed?.destroy?.();
      if (removed?.el?.parentNode === containerEl) {
        containerEl.removeChild(removed.el);
      }
    }
  };

  const syncCachedCard = (
    cached,
    props,
    key,
    isActive,
    paletteColorsChanged
  ) => {
    if (!isActive) {
      if (cached.key !== key || paletteColorsChanged) {
        cached.key = null;
      }
    } else if (cached.key !== key) {
      cached.update?.(props);
      cached.key = key;
    } else if (paletteColorsChanged) {
      updateCardMetrics(cached.el, {
        rgb: props.rgb,
        index: props.index,
        allColors: props.colors,
      });
    }
    if (!cached.el.parentNode) {
      containerEl.appendChild(cached.el);
    }
  };

  function render(state) {
    const {
      isSemantic,
      displayColors,
      displayNames,
      displayLocked,
      displayParamLocks,
      activeIndex,
      settings,
      softProof,
      contrastMode,
      onColorChange,
    } = resolveInspectorPayload(state, {
      onSemanticColorChange: updateSemanticColor,
    });

    const n = displayColors.length;
    const colorsSignature = JSON.stringify(displayColors);
    const paletteColorsChanged = colorsSignature !== prevColorsSignature;
    prevColorsSignature = colorsSignature;

    trimExcessCards(n);

    for (const [index, rgb] of displayColors.entries()) {
      const key = buildCardKey({
        rgb,
        index,
        totalCount: n,
        colorNames: displayNames,
        locked: displayLocked,
        parameterLocks: displayParamLocks,
        settings,
        softProof,
        contrastMode,
        isSemantic,
      });
      const cached = cardCache[index];
      const props = {
        rgb,
        index,
        totalCount: n,
        colorNames: displayNames,
        locked: displayLocked,
        parameterLocks: displayParamLocks,
        settings,
        activeCardIndex: activeIndex,
        softProof,
        contrastMode,
        containerEl,
        colors: displayColors,
        isSemantic,
        onColorChange,
      };

      if (cached) {
        syncCachedCard(
          cached,
          props,
          key,
          index === activeIndex,
          paletteColorsChanged
        );
      } else {
        const card = renderColorCardItem(props);
        containerEl.appendChild(card.el);
        cardCache[index] = { ...card, key };
      }
    }

    if (prevActiveIndex !== activeIndex) {
      if (prevActiveIndex >= 0 && cardCache[prevActiveIndex]) {
        cardCache[prevActiveIndex].el.classList.remove("is-active-inspector");
      }
      if (cardCache[activeIndex]) {
        cardCache[activeIndex].el.classList.add("is-active-inspector");
      }
    }
    prevActiveIndex = activeIndex;
  }

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      colorNames: s.colorNames,
      locked: s.locked,
      parameterLocks: s.parameterLocks,
      settings: s.settings,
      activeCardIndex: s.activeCardIndex,
      activeSemanticIndex: s.activeSemanticIndex,
      semanticColors: s.semanticColors,
      semanticLocks: s.semanticLocks,
      activeStudioTab: s.activeStudioTab,
      softProof: s.softProof,
      contrastMode: s.contrastMode,
    }),
    (slice) => render(slice)
  );

  render(store.getState());

  return {
    scrollToIndex(index) {
      containerEl
        .querySelector(`.detail-card[data-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" });
    },
    destroy() {
      unsubscribe();
      for (const entry of cardCache) {
        entry?.destroy?.();
      }
      cardCache.length = 0;
      containerEl.innerHTML = "";
    },
  };
}
