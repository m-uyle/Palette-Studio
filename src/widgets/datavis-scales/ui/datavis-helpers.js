/**
 * Palette Studio v2.1 - DataVis Scales Shared Helpers
 * Internal utilities and pole dropdown markup builders shared across
 * sequential, diverging, cyclic, and bivariate cards.
 */

import { readableText, rgbToHex } from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/index.js";
import { setupDropdown } from "../../../shared/ui/dropdown-menu/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";

export const MIN_SCALE_STEPS = 2;
export const MAX_SCALE_STEPS = 15;
export const DEFAULT_SCALE_STEPS = 7;
const DROPDOWN_OFFSET_PX = 4;

const HEX_SUFFIX_RE = /\s*#[0-9a-f]{3,8}\b/giu;

export const cleanColorName = (rawName, index) => {
  const stripped = String(rawName ?? "")
    .replace(HEX_SUFFIX_RE, "")
    .trim();
  return stripped || `Color ${index + 1}`;
};

export const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);

const updateScaleRow = (list, idx, nextRow) =>
  list.map((row, i) => (i === idx ? nextRow : row));

const removeScaleRow = (list, idx) => list.filter((_, i) => i !== idx);

/**
 * Manages immutable row updates/removals for multi-scale cards.
 */
export const createRowListController = (initialList, onScalesChange) => {
  let scalesList = [...initialList];
  return {
    getList: () => scalesList,
    get canRemove() {
      return scalesList.length > 1;
    },
    updateRow: (idx, nextRow, shouldRerender = false) => {
      scalesList = updateScaleRow(scalesList, idx, nextRow);
      onScalesChange?.(scalesList, shouldRerender);
    },
    removeRow: (idx) => {
      if (scalesList.length <= 1) {
        return;
      }
      scalesList = removeScaleRow(scalesList, idx);
      onScalesChange?.(scalesList, true);
    },
    appendRow: (nextRow) => {
      scalesList = [...scalesList, nextRow];
      onScalesChange?.(scalesList, true);
    },
  };
};

const buildPoleOptionsHtml = ({
  colors,
  colorNames,
  selectedIndex,
  disabledIndices = null,
}) =>
  colors
    .map((c, i) => {
      const hex = rgbToHex(c);
      const label = colorNames[i] || `Color ${i + 1}`;
      const isSelected = i === selectedIndex;
      const isDisabled = disabledIndices?.has(i) ?? false;
      return `
        <button
          aria-selected="${isSelected ? "true" : "false"}"
          ${isDisabled ? 'aria-disabled="true" disabled' : ""}
          class="dropdown-option${isSelected ? " is-selected" : ""}"
          data-val="${i}"
          role="option"
          type="button"
        >
          <span class="datavis-pole-option-main">
            <span class="datavis-pole-dot" style="--swatch-bg:${esc(hex)};"></span>
            <span>${esc(label)}</span>
          </span>
          <span class="datavis-pole-option-hex">${esc(hex)}</span>
        </button>
      `;
    })
    .join("");

const wrapPoleDropdownShell = ({
  id,
  containerClass,
  ariaLabel,
  triggerHtml,
  optionsHtml,
}) => `
  <div class="dropdown-menu-container ${containerClass}" id="${esc(id)}">
    ${triggerHtml}
    <div
      aria-label="${esc(ariaLabel)}"
      class="dropdown-panel"
      popover="auto"
      role="listbox"
    >
      ${optionsHtml}
    </div>
  </div>
`;

/**
 * Builds compact circular swatch dropdown markup for pole/stop pickers.
 */
export function buildPoleCircleDropdownHtml({
  id,
  ariaLabel,
  tooltip,
  selectedIndex,
  selectedHex,
  selectedRgb,
  colors,
  colorNames,
  disabledIndices = null,
}) {
  const optionsHtml = buildPoleOptionsHtml({
    colors,
    colorNames,
    selectedIndex,
    disabledIndices,
  });
  const fg = readableText(selectedRgb);
  const triggerHtml = `
    <button
      aria-expanded="false"
      aria-haspopup="listbox"
      aria-label="${esc(ariaLabel)}"
      class="dropdown-trigger datavis-pole-circle-trigger"
      data-tooltip="${esc(tooltip)}"
      style="--swatch-bg:${esc(selectedHex)};--swatch-fg:${esc(fg)};"
      type="button"
    >
      ${renderIcon("chevron-down", { className: "dropdown-chevron" })}
    </button>
  `;

  return wrapPoleDropdownShell({
    id,
    containerClass: "datavis-pole-circle-dropdown",
    ariaLabel,
    triggerHtml,
    optionsHtml,
  });
}

/**
 * Builds labeled dropdown markup with color swatch dot for pole pickers.
 */
export function buildPoleDropdownHtml({
  id,
  ariaLabel,
  prefix = "",
  selectedIndex,
  selectedName,
  selectedHex,
  colors,
  colorNames,
  disabledIndices = null,
}) {
  const optionsHtml = buildPoleOptionsHtml({
    colors,
    colorNames,
    selectedIndex,
    disabledIndices,
  });
  const triggerHtml = `
    <button
      aria-expanded="false"
      aria-haspopup="listbox"
      aria-label="${esc(ariaLabel)}"
      class="dropdown-trigger"
      type="button"
    >
      <span class="datavis-pole-dot" style="--swatch-bg:${esc(selectedHex)};"></span>
      <span class="dropdown-label">${prefix ? `${esc(prefix)}: ` : ""}${esc(selectedName)}</span>
      ${renderIcon("chevron-down", { className: "dropdown-chevron" })}
    </button>
  `;

  return wrapPoleDropdownShell({
    id,
    containerClass: "datavis-pole-dropdown",
    ariaLabel,
    triggerHtml,
    optionsHtml,
  });
}

/**
 * Wires a pole/stop dropdown with integer index bounds validation.
 */
export function wirePoleDropdown({
  el,
  key,
  defaultValue,
  align = "start",
  maxIndex,
  onSelect,
}) {
  return setupDropdown(el, {
    defaultValue: String(defaultValue),
    align,
    offsetPx: DROPDOWN_OFFSET_PX,
    onChange: (val) => {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed >= maxIndex) {
        return;
      }
      onSelect(key, parsed);
    },
  });
}
