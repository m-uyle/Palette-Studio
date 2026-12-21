/**
 * Palette Studio v2.1 - DataVis Scale Step Chip Primitive
 * Internal UI helper for rendering interactive scale step swatches across
 * sequential, diverging, and bivariate color displays.
 */

import { readableText } from "../../../entities/palette/index.js";
import { clipboardService } from "../../../shared/platform/index.js";
import { createButton } from "../../../shared/ui/buttons/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

/**
 * Creates an interactive scale step button element with copy-on-click interaction.
 *
 * @param {Object} options
 * @param {string} options.hex - Color in 6-digit hex format (e.g. #3B82F6).
 * @param {number[]} options.rgb - Color in sRGB triplet [0..1].
 * @param {string} options.title - Tooltip title text.
 * @param {string} options.label - Visible label on hover (e.g. hex code or cell label).
 * @param {string} [options.copyMessage] - Feedback toast message on click.
 * @param {string} [options.ariaLabel] - Custom accessible label.
 * @param {string} [options.className="datavis-scale-step"] - Base CSS class name.
 * @param {string} [options.labelClassName="datavis-step-label"] - Inner label span class.
 * @returns {HTMLButtonElement} Scale step DOM button element.
 */
export function createScaleStepChip({
  hex = "#000000",
  rgb = [0, 0, 0],
  title = "",
  label = "",
  copyMessage = "",
  ariaLabel = "",
  className = "datavis-scale-step",
  labelClassName = "datavis-step-label",
} = {}) {
  const chipTitle = title || hex;
  const chipAriaLabel =
    ariaLabel || `Copy scale step ${label || hex}: ${chipTitle}`;

  const chip = createButton({
    className,
    title: chipTitle,
    ariaLabel: chipAriaLabel,
    onClick: async (e) => {
      e.stopPropagation();
      const ok = await clipboardService.copy(hex);
      if (!ok) {
        showToast("Failed to copy scale step color", "error");
        return;
      }
      showToast(copyMessage || `${hex} copied!`);
    },
  });

  chip.dataset.hex = hex;
  chip.style.setProperty("--swatch-bg", hex);
  chip.style.setProperty("--swatch-fg", readableText(rgb));
  const labelEl = document.createElement("span");
  labelEl.className = labelClassName;
  labelEl.textContent = label || hex;
  chip.appendChild(labelEl);

  return chip;
}
