/**
 * Palette Studio v2.1 - DataVis Header Controls Subcomponent
 * Manages:
 * - Categorical distinguishability ΔE badge (OKLab)
 * - Separate Colors repulsion optimizer trigger (#btn-repulse-wanthue)
 */

import {
  evaluateCategoricalDistances,
  optimizeCategoricalPalette,
} from "../../../entities/palette/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

const OPTIMIZE_ITERATIONS = 60;
const DEFAULT_GAMUT = "p3";

/**
 * Initializes DataVis header controls and synchronization.
 * @param {Object} [props={}]
 * @param {HTMLElement|null} [props.badgeEl] - Distinguishability badge element.
 * @param {HTMLButtonElement|null} [props.repulseBtnEl] - Separate Colors button element.
 * @param {Function} [props.onPaletteOptimized] - Callback when Separate Colors optimizes colors (newColors).
 * @returns {{ syncBadge: Function, destroy: Function }}
 */
export function initDataVisControls({
  badgeEl = null,
  repulseBtnEl = null,
  onPaletteOptimized,
} = {}) {
  const distBadge = badgeEl ?? document.querySelector("#datavis-dist-badge");
  const repulseBtn =
    repulseBtnEl ?? document.querySelector("#btn-repulse-wanthue");
  const abortController = new AbortController();

  let currentColors = [];
  let currentLocked = [];
  let currentGamut = DEFAULT_GAMUT;

  // Separate Colors Optimizer Trigger
  const onRepulse = () => {
    if (!currentColors || currentColors.length < 2) {
      return;
    }
    const opt = optimizeCategoricalPalette(currentColors, currentLocked, {
      targetGamut: currentGamut,
      iterations: OPTIMIZE_ITERATIONS,
    });

    if (opt.improved || opt.afterMinDist > opt.beforeMinDist) {
      if (typeof onPaletteOptimized === "function") {
        onPaletteOptimized(opt.colors);
      }
      showToast(
        `Separated series colors (min ΔE ${opt.beforeMinDist.toFixed(3)} → ${opt.afterMinDist.toFixed(3)})`
      );
      return;
    }

    if (opt.isSafe) {
      showToast(
        `Series distinction already optimal (min ΔE ${opt.beforeMinDist.toFixed(3)})`
      );
      return;
    }

    const unlockedCount = currentColors.filter(
      (_, i) => !currentLocked?.[i]
    ).length;
    if (unlockedCount < 2) {
      showToast("Unlock swatches to separate series colors", "warning");
      return;
    }

    showToast(
      `Max separation reached for ${currentColors.length} swatches (min ΔE ${opt.beforeMinDist.toFixed(3)})`
    );
  };

  if (repulseBtn) {
    repulseBtn.addEventListener("click", onRepulse, {
      signal: abortController.signal,
    });
  }

  const syncRepulseButton = (colorCount, isSafe) => {
    if (!repulseBtn) {
      return;
    }
    const hasEnoughColors = colorCount >= 2;
    const isOptimal = hasEnoughColors && isSafe;
    repulseBtn.disabled = !hasEnoughColors || isOptimal;
    repulseBtn.textContent = isOptimal ? "Colors Separated" : "Separate Colors";
    let ariaLabel = "Separate series colors for distinction";
    if (!hasEnoughColors) {
      ariaLabel = "Add at least two colors to separate series";
    } else if (isOptimal) {
      ariaLabel = "Series colors are already separated";
    }
    repulseBtn.setAttribute("aria-label", ariaLabel);
  };

  // Sync State
  function syncBadge(colors = [], locked = [], gamut = DEFAULT_GAMUT) {
    const safeColors = Array.isArray(colors) ? colors : [];
    currentColors = safeColors;
    currentLocked = Array.isArray(locked) ? locked : [];
    currentGamut = gamut;

    const { isSafe } = evaluateCategoricalDistances(safeColors);

    if (distBadge) {
      distBadge.classList.add("datavis-metric-pill");
      distBadge.classList.toggle("safe", isSafe);
      distBadge.classList.toggle("warning", !isSafe);
      distBadge.textContent = isSafe ? "Distinguishable" : "Low Distinction";
    }

    syncRepulseButton(safeColors.length, isSafe);
  }

  return {
    syncBadge,
    destroy() {
      abortController.abort();
    },
  };
}
