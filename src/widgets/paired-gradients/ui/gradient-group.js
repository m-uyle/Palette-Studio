/**
 * Palette Studio v2.0 - Paired Gradient Group Subcomponent
 * Renders a collapsible color group section for a specific source swatch,
 * containing its pairwise gradients against all other palette colors.
 */

import { rgbToHex } from "../../../entities/palette/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import {
  createGradientItemElement,
  DEFAULT_FALLBACK_HEX,
} from "./gradient-item.js";

/**
 * Resolves the responsive grid layout mode based on pair count.
 * @param {number} pairCount - Number of gradient pairs in the group.
 * @returns {"2x2"|"lead-1"|"lead-2"|"cols-3"} Layout token for data-layout.
 */
const resolveGroupLayout = (pairCount) => {
  if (pairCount === 4) {
    return "2x2";
  }
  if (pairCount % 3 === 1) {
    return "lead-1";
  }
  if (pairCount % 3 === 2) {
    return "lead-2";
  }
  return "cols-3";
};

/**
 * Creates a collapsible gradient group section.
 * @param {Object} props
 * @param {number} props.idxA - Source color index.
 * @param {number[]} props.cA - Source sRGB triplet.
 * @param {string} props.roleA - Source role name.
 * @param {Array<number[]>} props.colors - Full colors array.
 * @param {string[]} props.colorNames - Full color names array.
 * @param {string} [props.gradientSpace="oklch"] - Interpolation space id.
 * @param {boolean} [props.isCollapsed=false] - Whether this group is initially collapsed.
 * @param {Function} [props.onToggle] - Callback on toggle (idxA, isCollapsed).
 * @param {AbortSignal} [props.signal] - Optional abort signal for listeners and feedback.
 * @returns {HTMLElement} Gradient color group DOM element.
 */
export const createGradientGroupElement = ({
  idxA,
  cA,
  roleA,
  colors,
  colorNames,
  gradientSpace = "oklch",
  isCollapsed = false,
  onToggle,
  signal,
}) => {
  const safeIdxA = idxA ?? 0;
  const safeRoleA = roleA || `Color ${safeIdxA + 1}`;
  const hexA = Array.isArray(cA) ? rgbToHex(cA) : DEFAULT_FALLBACK_HEX;
  const safeColors = Array.isArray(colors) ? colors : [];
  const safeNames = Array.isArray(colorNames) ? colorNames : [];
  const n = safeColors.length;

  const groupEl = document.createElement("details");
  groupEl.className = "gradient-color-group";
  groupEl.open = !isCollapsed;
  groupEl.dataset.colorIndex = String(safeIdxA);

  const headerEl = document.createElement("summary");
  headerEl.className = "gradient-group-header";

  const updateSummaryLabels = (open) => {
    headerEl.setAttribute(
      "aria-label",
      `${open ? "Collapse" : "Expand"} ${safeRoleA} gradients`
    );
  };
  updateSummaryLabels(groupEl.open);

  const leadEl = document.createElement("div");
  leadEl.className = "gradient-group-header-lead";

  const dotEl = document.createElement("span");
  dotEl.className = "gradient-group-dot";
  dotEl.style.setProperty("--dot-bg", hexA);

  const titleEl = document.createElement("span");
  titleEl.className = "gradient-group-title";
  titleEl.textContent = safeRoleA;

  leadEl.append(dotEl, titleEl);

  const toggleBtnEl = document.createElement("span");
  toggleBtnEl.className = "gradient-group-toggle-btn";
  toggleBtnEl.setAttribute("aria-hidden", "true");
  toggleBtnEl.innerHTML = renderIcon("chevron-down");

  headerEl.append(leadEl, toggleBtnEl);

  groupEl.addEventListener(
    "toggle",
    () => {
      updateSummaryLabels(groupEl.open);
      if (typeof onToggle === "function") {
        onToggle(idxA, !groupEl.open);
      }
    },
    { signal }
  );

  const itemsGrid = document.createElement("div");
  itemsGrid.className = "gradient-group-items";
  itemsGrid.dataset.layout = resolveGroupLayout(Math.max(0, n - 1));

  for (let j = 0; j < n; j += 1) {
    if (j === idxA) {
      continue;
    }
    const cB = safeColors[j];
    const roleB = safeNames[j] || `Color ${j + 1}`;

    const itemEl = createGradientItemElement({
      cA,
      cB,
      idxA: safeIdxA,
      idxB: j,
      roleA: safeRoleA,
      roleB,
      gradientSpace,
    });

    itemsGrid.appendChild(itemEl);
  }

  groupEl.append(headerEl, itemsGrid);

  return groupEl;
};
