/**
 * Palette Studio v2.1 - Contrast Matrix DOM Renderer Subcomponent
 * Builds the full N×N cross-contrast grid with row/column headers,
 * WCAG/APCA metrics, Safe Only filter states, and crosshairs.
 */

import {
  getContrastPairMetrics,
  readableText,
  rgbToHex,
  simulatePrintColor,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/escape-html.js";
import { createEmptyState } from "../../../shared/ui/empty-state/index.js";
import { attachMatrixCrosshairs } from "./matrix-crosshair.js";

export const SAFE_TOGGLE_ID = "toggle-safe-only";

const MIN_MATRIX_COLORS = 2;
const COMPACT_THRESHOLD = 9;
const MIN_ROW_LABEL_CH = 4;
const ROW_LABEL_WIDTH_FACTOR = 1.05;

/**
 * Builds and renders the contrast matrix grid inside container.
 * @param {HTMLElement} containerEl - Matrix container (#contrast-matrix).
 * @param {Object} props
 * @param {Array<number[]>} props.colors - Palette sRGB triplets.
 * @param {string[]} props.colorNames - Swatch role names.
 * @param {boolean} props.contrastSafeOnly - Whether Safe Only filter is active.
 * @param {boolean} [props.softProof=false] - Whether CMYK print soft-proofing is active.
 * @returns {{ destroy: Function }|null} Crosshair cleanup controller.
 */
export function renderMatrixGrid(containerEl, props = {}) {
  if (!containerEl) {
    return null;
  }
  const {
    colors = [],
    colorNames = [],
    contrastSafeOnly = false,
    softProof = false,
  } = props || {};
  const safeColors = Array.isArray(colors) ? colors : [];
  const safeNames = Array.isArray(colorNames) ? colorNames : [];
  const n = safeColors.length;
  containerEl.style.setProperty("--columns", String(n + 1));
  containerEl.style.setProperty("--rows", String(n));
  if (!containerEl.getAttribute("role")) {
    containerEl.setAttribute("role", "region");
    containerEl.setAttribute(
      "aria-label",
      "Contrast matrix cross-comparison grid"
    );
  }

  if (n < MIN_MATRIX_COLORS) {
    containerEl.classList.remove("is-compact");
    containerEl.innerHTML = "";
    const emptyEl = createEmptyState({
      description: `At least ${MIN_MATRIX_COLORS} colors required for contrast matrix`,
      className: "matrix-empty-state",
    });
    if (emptyEl) {
      containerEl.appendChild(emptyEl);
    }
    return null;
  }

  containerEl.classList.toggle("is-compact", n >= COMPACT_THRESHOLD);

  const items = safeColors.map((rawRgb, i) => {
    const rgb = softProof ? simulatePrintColor(rawRgb) : rawRgb;
    return {
      role: safeNames[i] || `Color ${i + 1}`,
      rgb,
      hex: rgbToHex(rgb),
      readableFg: readableText(rgb),
    };
  });

  const maxRoleLen = Math.max(
    MIN_ROW_LABEL_CH,
    ...items.map((item) => item.role.length)
  );
  containerEl.style.setProperty(
    "--row-label-w",
    `${(maxRoleLen * ROW_LABEL_WIDTH_FACTOR).toFixed(2)}ch`
  );

  const renderBlockHeader = (item, colIndex = -1, rowIndex = -1) => {
    const colAttr = colIndex >= 0 ? ` data-col="${colIndex}"` : "";
    const rowAttr = rowIndex >= 0 ? ` data-row="${rowIndex}"` : "";
    const label = esc(item.role);
    return `<div class="matrix-cell header"${colAttr}${rowAttr} style="--cell-bg:${item.hex};--cell-fg:${item.readableFg};"><span>${label}</span></div>`;
  };

  const safePressed = contrastSafeOnly ? "true" : "false";
  const safeActiveClass = contrastSafeOnly ? " is-active" : "";
  const htmlParts = [
    `<button type="button" class="matrix-cell corner matrix-safe-toggle${safeActiveClass}" id="${SAFE_TOGGLE_ID}" aria-pressed="${safePressed}" title="Toggle Safe Only pairs"><span>Safe</span></button>`,
    ...items.map((item, i) => renderBlockHeader(item, i, -1)),
  ];

  const renderMatrixPairCell = (bgItem, txtItem, rIdx, cIdx) => {
    if (bgItem === txtItem) {
      const filterClass = contrastSafeOnly ? " matrix-filtered-out" : "";
      return `<div class="matrix-cell na${filterClass}" data-row="${rIdx}" data-col="${cIdx}" style="--cell-bg:${bgItem.hex};--cell-fg:${bgItem.readableFg};"><span class="matrix-na-dash">—</span></div>`;
    }

    const metrics = getContrastPairMetrics(bgItem.rgb, txtItem.rgb);
    const filterClass =
      contrastSafeOnly && !metrics.isSafeAny ? " matrix-filtered-out" : "";

    let wcagState = "";
    let apcaState = "";
    if (contrastSafeOnly) {
      wcagState = metrics.isWcagSafe ? " is-safe" : " is-dimmed";
      apcaState = metrics.isApcaSafe ? " is-safe" : " is-dimmed";
    }

    const bgRole = esc(bgItem.role);
    const txtRole = esc(txtItem.role);
    const ratioText = metrics.r.toFixed(1);
    const wcagLabel = metrics.isWcagSafe ? metrics.wcagLevel : ratioText;
    const wcagAria = metrics.isWcagSafe
      ? `${metrics.wcagLevel} (${ratioText}:1)`
      : `${ratioText}:1`;
    const apcaLabel = `Lc ${metrics.absLc}`;
    const accessibleLabel = `${bgRole} background with ${txtRole} text: WCAG ${wcagAria}, APCA ${apcaLabel}. Click to select ${bgRole}.`;

    return `
      <button type="button" class="matrix-cell pair${filterClass}" data-row="${rIdx}" data-col="${cIdx}" style="--cell-bg:${bgItem.hex};--cell-fg:${txtItem.hex};" aria-label="${accessibleLabel}">
        <span class="matrix-metric-val metric-wcag${wcagState}">${wcagLabel}</span>
        <span class="matrix-metric-val metric-apca${apcaState}">${apcaLabel}</span>
      </button>
    `;
  };

  for (const [rIdx, bgItem] of items.entries()) {
    htmlParts.push(renderBlockHeader(bgItem, -1, rIdx));
    for (let cIdx = 0; cIdx < items.length; cIdx += 1) {
      htmlParts.push(renderMatrixPairCell(bgItem, items[cIdx], rIdx, cIdx));
    }
  }

  containerEl.innerHTML = htmlParts.join("");
  return attachMatrixCrosshairs(containerEl, items);
}
