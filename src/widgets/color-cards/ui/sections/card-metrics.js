/**
 * Palette Studio - Card Color Metrics Component
 * Displays OKLCH, CMYK & TAC check, spot-color matching (Pantone C / U / RAL Classic),
 * and perceptual near-duplicate warnings.
 */

import {
  calculatePrintCMYK,
  findClosestPantone,
  formatOklch,
  gamutSafe,
  getNearDuplicateInfo,
  maxPrintChroma,
  preloadPantoneCatalog,
  rgbToOklch,
  store,
  updateColor,
  updateSettings,
} from "../../../../entities/palette/index.js";
import { clipboardService } from "../../../../shared/platform/index.js";
import { setupDropdown } from "../../../../shared/ui/dropdown-menu/index.js";
import { showToast } from "../../../../shared/ui/toast/index.js";
import { getTacBadgeInfo } from "../../model/tac-badge.js";

const DEFAULT_SPOT_CATALOG = "coated";
const RAL_CATALOG = "ral";
const DEFAULT_GAMUT_TARGET = "p3";
const SPOT_SNAP_MIN_DELTA_E = 0.5;

const SPOT_TRUST_TONE = Object.freeze({
  exact: "safe",
  close: "warning",
  approx: "critical",
});

const cardMetricsState = new WeakMap();

/**
 * @param {HTMLElement} cardEl
 * @returns {{
 *   currentRgb: number[]|null,
 *   colorIndex: number,
 *   currentCmyk: Object|null,
 *   closestSpotMatch: Object|null,
 *   spotCatalogDropdown: Object|null
 * }}
 */
const getCardState = (cardEl) => {
  if (!cardMetricsState.has(cardEl)) {
    cardMetricsState.set(cardEl, {
      currentRgb: null,
      colorIndex: 0,
      currentCmyk: null,
      closestSpotMatch: null,
      spotCatalogDropdown: null,
    });
  }
  return cardMetricsState.get(cardEl);
};

const formatSpotCode = (pMatch, catalog) =>
  catalog === RAL_CATALOG || pMatch.code.startsWith("PMS")
    ? pMatch.code
    : `PMS ${pMatch.code}`;

const syncSpotTrustBadge = (pantoneTrustEl, pMatch, pCode) => {
  if (!pantoneTrustEl) {
    return;
  }
  const isSnapAvailable = Boolean(
    pMatch && pMatch.deltaE > SPOT_SNAP_MIN_DELTA_E
  );
  if (!isSnapAvailable) {
    pantoneTrustEl.classList.add("is-hidden");
    pantoneTrustEl.textContent = "";
    delete pantoneTrustEl.dataset.tone;
    pantoneTrustEl.title = pMatch?.trust?.desc || "";
    pantoneTrustEl.setAttribute("aria-disabled", "true");
    return;
  }
  pantoneTrustEl.classList.remove("is-hidden");
  pantoneTrustEl.textContent = pMatch.trust.label || "Close";
  pantoneTrustEl.dataset.tone =
    SPOT_TRUST_TONE[pMatch.trust.level] ?? "warning";
  pantoneTrustEl.removeAttribute("aria-disabled");
  const namePart = pMatch.name ? ` (${pMatch.name})` : "";
  pantoneTrustEl.title = `Snap to ${pCode}${namePart} (ΔE ${pMatch.deltaE})`;
};

const updateSpotColorMetric = (cardEl, state, rgb) => {
  const catalog =
    store.getState().settings?.spotCatalog ?? DEFAULT_SPOT_CATALOG;
  state.spotCatalogDropdown?.setValue?.(catalog, false);
  const pantoneValEl = cardEl.querySelector(".data-val.pantone-code");
  const pantoneTrustEl = cardEl.querySelector(".pantone-trust");
  const pMatch = findClosestPantone(rgb, { category: catalog });

  if (!pMatch) {
    state.closestSpotMatch = null;
    if (pantoneValEl) {
      pantoneValEl.textContent = "—";
      pantoneValEl.title = "";
    }
    syncSpotTrustBadge(pantoneTrustEl, null, "");
    return;
  }

  const pCode = formatSpotCode(pMatch, catalog);
  state.closestSpotMatch = { ...pMatch, displayCode: pCode };

  if (pantoneValEl) {
    pantoneValEl.textContent = pCode;
    pantoneValEl.title = pMatch.name ? `${pCode} — ${pMatch.name}` : pCode;
  }
  syncSpotTrustBadge(pantoneTrustEl, pMatch, pCode);
};

const updateDuplicateWarningMetric = (cardEl, rgb, index, allColors) => {
  const dupWarning = cardEl.querySelector(".duplicate-warning");
  if (!dupWarning) {
    return;
  }
  const dup =
    allColors.length > 1 ? getNearDuplicateInfo(rgb, index, allColors) : null;
  if (!dup?.isDuplicate) {
    dupWarning.classList.remove("is-visible");
    return;
  }
  const names = store.getState().colorNames ?? [];
  const otherName = names[dup.otherIndex] || `Color ${dup.otherIndex + 1}`;
  const deltaText = Number.isFinite(dup.deltaHlc)
    ? ` (ΔHLC ${dup.deltaHlc.toFixed(1)})`
    : "";
  dupWarning.classList.add("is-visible");
  dupWarning.textContent = `Similar to ${otherName}!`;
  dupWarning.title = `Near-duplicate color${deltaText}`;
};

const bindCopyRow = ({ targetEl, title, errorLabel, getCopyInfo, signal }) => {
  if (!targetEl) {
    return;
  }
  targetEl.setAttribute("role", "button");
  targetEl.setAttribute("tabindex", "0");
  if (title) {
    targetEl.setAttribute("title", title);
  }

  const handleCopy = async () => {
    const info = getCopyInfo();
    if (!info?.text) {
      return;
    }
    const ok = await clipboardService.copy(info.text);
    if (!ok) {
      showToast(`Failed to copy ${errorLabel}`, "error");
      return;
    }
    showToast(info.toast);
  };

  targetEl.addEventListener("click", handleCopy, { signal });
  targetEl.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleCopy();
      }
    },
    { signal }
  );
};

/**
 * Updates dynamic metric values (OKLCH, CMYK, TAC, Spot Color, Duplicate).
 * @param {HTMLElement} cardEl - Card DOM element.
 * @param {Object} [options={}]
 * @param {number[]} options.rgb - Color RGB triplet.
 * @param {number} options.index - Swatch index.
 * @param {Array<number[]>} [options.allColors=[]] - Palette colors.
 */
export const updateCardMetrics = (cardEl, options = {}) => {
  const { rgb, index, allColors = [] } = options;
  if (!(cardEl && rgb)) {
    return;
  }
  const state = getCardState(cardEl);
  state.currentRgb = rgb;
  if (Number.isInteger(index)) {
    state.colorIndex = index;
  }

  const oklch = rgbToOklch(rgb);
  const [l, c, h] = oklch;

  const oklchValEl = cardEl.querySelector(".data-val.oklch");
  if (oklchValEl) {
    oklchValEl.textContent = `${Math.round(l * 100)}% ${c.toFixed(3)} ${Math.round(h)}°`;
  }

  const cmykValEl = cardEl.querySelector(".data-val.cmyk");
  const tacBadge = cardEl.querySelector(".tac-badge");
  const cmyk = calculatePrintCMYK(rgb, oklch);
  state.currentCmyk = cmyk;

  if (cmykValEl) {
    cmykValEl.textContent = `${cmyk.c} ${cmyk.m} ${cmyk.y} ${cmyk.k}`;
  }

  const cmykRowEl = cardEl.querySelector(".data-row.row-cmyk");
  if (cmykRowEl) {
    cmykRowEl.title = getTacBadgeInfo(cmyk).title || "";
  }

  if (tacBadge) {
    const tacInfo = getTacBadgeInfo(cmyk);
    tacBadge.classList.toggle("is-hidden", !tacInfo.visible);
    tacBadge.textContent = tacInfo.label;
    tacBadge.dataset.tone = tacInfo.tone;
    tacBadge.title = tacInfo.title || "";
    if (cmyk.inPrintGamut) {
      tacBadge.setAttribute("aria-disabled", "true");
    } else {
      tacBadge.removeAttribute("aria-disabled");
    }
  }

  updateSpotColorMetric(cardEl, state, rgb);
  updateDuplicateWarningMetric(cardEl, rgb, index, allColors);
};

/**
 * Initializes metrics section on a color card with copy, clamp, and snap handlers.
 * @param {HTMLElement} cardEl - Card DOM element.
 * @param {Object} [options={}]
 * @param {number[]} options.rgb - Color RGB triplet.
 * @param {number} options.index - Swatch index.
 * @param {Array<number[]>} [options.allColors=[]] - Palette colors.
 * @returns {{ destroy: () => void }|null} Component controller.
 */
export const initCardMetrics = (cardEl, options = {}) => {
  const { rgb, index, allColors = [] } = options;
  if (!cardEl) {
    return null;
  }

  const state = getCardState(cardEl);
  updateCardMetrics(cardEl, { rgb, index, allColors });

  const abortController = new AbortController();
  const { signal } = abortController;

  bindCopyRow({
    targetEl: cardEl.querySelector(".data-row.row-oklch"),
    errorLabel: "OKLCH value",
    signal,
    getCopyInfo: () => {
      const curRgb = state.currentRgb ?? rgb;
      const oklchCss = formatOklch(curRgb);
      return { text: oklchCss, toast: `Copied OKLCH: ${oklchCss}` };
    },
  });

  bindCopyRow({
    targetEl: cardEl.querySelector(".data-row.row-cmyk"),
    errorLabel: "CMYK value",
    signal,
    getCopyInfo: () => {
      const curRgb = state.currentRgb ?? rgb;
      const cmyk = calculatePrintCMYK(curRgb, rgbToOklch(curRgb));
      const cmykStr = `device-cmyk(${cmyk.c}% ${cmyk.m}% ${cmyk.y}% ${cmyk.k}%)`;
      return { text: cmykStr, toast: `Copied CMYK: ${cmykStr}` };
    },
  });

  const tacBadgeEl = cardEl.querySelector(".tac-badge");
  if (tacBadgeEl) {
    tacBadgeEl.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        const curCmyk = state.currentCmyk;
        if (!curCmyk || curCmyk.inPrintGamut) {
          return;
        }
        const curRgb = state.currentRgb ?? rgb;
        const [l, c, h] = rgbToOklch(curRgb);
        const safeChroma = Math.max(0, Math.min(c, maxPrintChroma(l, h)));
        const targetGamut =
          store.getState().settings?.gamutTarget ?? DEFAULT_GAMUT_TARGET;
        const clampedRgb = gamutSafe(l, safeChroma, h, targetGamut);
        const targetIndex = Number.isInteger(state.colorIndex)
          ? state.colorIndex
          : index;
        updateColor(targetIndex, clampedRgb);
        const nextCmyk = calculatePrintCMYK(clampedRgb);
        showToast(`Clamped Chroma to print gamut (Ink ${nextCmyk.tac}%)`);
      },
      { signal }
    );
  }

  const catalogDropdownEl = cardEl.querySelector(".spot-catalog-dropdown");
  let catalogDropdownCtrl = null;
  if (catalogDropdownEl) {
    const stopRowBubble = (e) => e.stopPropagation();
    catalogDropdownEl.addEventListener("click", stopRowBubble, { signal });
    catalogDropdownEl.addEventListener("keydown", stopRowBubble, { signal });
    catalogDropdownCtrl = setupDropdown(catalogDropdownEl, {
      defaultValue:
        store.getState().settings?.spotCatalog ?? DEFAULT_SPOT_CATALOG,
      onChange: (val) => {
        updateSettings({ spotCatalog: val });
      },
    });
    state.spotCatalogDropdown = catalogDropdownCtrl;
  }

  const pantoneRow = cardEl.querySelector(".data-row.row-pantone");
  bindCopyRow({
    targetEl: pantoneRow?.querySelector(".data-value-group") ?? pantoneRow,
    errorLabel: "spot color code",
    signal,
    getCopyInfo: () => {
      const spot = state.closestSpotMatch;
      if (!spot) {
        return null;
      }
      const namePart = spot.name ? ` (${spot.name})` : "";
      return {
        text: spot.displayCode,
        toast: `Copied ${spot.displayCode}${namePart} (ΔE: ${spot.deltaE})`,
      };
    },
  });

  const pantoneTrustBtn = cardEl.querySelector(".pantone-trust");
  if (pantoneTrustBtn) {
    pantoneTrustBtn.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        const spot = state.closestSpotMatch;
        if (
          !spot ||
          spot.deltaE <= SPOT_SNAP_MIN_DELTA_E ||
          !Array.isArray(spot.rgb)
        ) {
          return;
        }
        const targetIndex = Number.isInteger(state.colorIndex)
          ? state.colorIndex
          : index;
        updateColor(targetIndex, spot.rgb);
        const namePart = spot.name ? ` (${spot.name})` : "";
        showToast(`Snapped to ${spot.displayCode}${namePart}`);
      },
      { signal }
    );
  }

  preloadPantoneCatalog()
    .then(() => {
      if (!signal.aborted && state.currentRgb) {
        updateSpotColorMetric(cardEl, state, state.currentRgb);
      }
    })
    .catch(() => {
      /* catalog load failure keeps fallback dash */
    });

  return {
    destroy() {
      catalogDropdownCtrl?.destroy?.();
      cardMetricsState.delete(cardEl);
      abortController.abort();
    },
  };
};
