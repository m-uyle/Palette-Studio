/**
 * Palette Studio v2.0 - Paired Gradient Item Subcomponent
 * Renders an individual paired gradient capsule with interactive target anchor
 * and copy action buttons (handled via container event delegation).
 */

import {
  getGradientCss,
  normalizeGradientSpace,
  rgbToHex,
  SPACE_LABELS,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/escape-html.js";

export const DEFAULT_FALLBACK_HEX = "#000000";

const COPY_BUTTONS = [
  {
    action: "copy-css",
    className: "btn-copy-css",
    label: "CSS",
    buildAriaLabel: (spaceLabel, roleA, roleB) =>
      `Copy ${spaceLabel} gradient CSS for ${roleA} to ${roleB}`,
  },
  {
    action: "copy-svg",
    className: "btn-copy-svg",
    label: "SVG",
    buildAriaLabel: (_spaceLabel, roleA, roleB) =>
      `Copy standalone vector SVG for ${roleA} to ${roleB}`,
  },
];

/**
 * Creates a single paired gradient item card.
 * @param {Object} props
 * @param {number[]} props.cA - Source sRGB triplet.
 * @param {number[]} props.cB - Target sRGB triplet.
 * @param {number} [props.idxA=0] - Source color index.
 * @param {number} props.idxB - Target color index.
 * @param {string} props.roleA - Source role name.
 * @param {string} props.roleB - Target role name.
 * @param {string} [props.gradientSpace="oklch"] - Interpolation space id.
 * @returns {HTMLElement} Gradient item DOM element.
 */
export const createGradientItemElement = ({
  cA,
  cB,
  idxA = 0,
  idxB,
  roleA,
  roleB,
  gradientSpace = "oklch",
}) => {
  const safeRoleA = roleA || "Source";
  const safeRoleB = roleB || "Target";
  const space = normalizeGradientSpace(gradientSpace);
  const spaceLabel = SPACE_LABELS[space] || SPACE_LABELS.oklch;
  const hexA = Array.isArray(cA) ? rgbToHex(cA) : DEFAULT_FALLBACK_HEX;
  const hexB = Array.isArray(cB) ? rgbToHex(cB) : DEFAULT_FALLBACK_HEX;

  const gradientCss = getGradientCss(cA, cB, space);
  const needsSrgbFallback = space !== "srgb" && space !== "okhsv";
  const capsuleStyle = needsSrgbFallback
    ? `background-image:linear-gradient(90deg, ${hexA}, ${hexB});background-image:${gradientCss};`
    : `background-image:${gradientCss};`;

  const actionsMarkup = COPY_BUTTONS.map(
    (btn) => `
      <button
        type="button"
        class="gradient-action-btn ${btn.className}"
        data-gradient-action="${btn.action}"
        aria-label="${esc(btn.buildAriaLabel(spaceLabel, safeRoleA, safeRoleB))}"
      >
        <span data-feedback-target>${btn.label}</span>
      </button>
    `
  ).join("");

  const item = document.createElement("div");
  item.className = "gradient-item";
  item.dataset.idxA = String(idxA);
  item.dataset.idxB = String(idxB);
  item.innerHTML = `
    <div class="gradient-capsule" style="${capsuleStyle}"></div>
    <div class="gradient-item-footer">
      <div class="gradient-item-actions">${actionsMarkup}</div>
      <button
        type="button"
        class="gradient-target-anchor"
        data-gradient-action="inspect"
        aria-label="Inspect ${esc(safeRoleB)} (${hexB})"
      >
        <span class="gradient-target-dot" style="--dot-bg:${hexB}"></span>
        <span>${esc(safeRoleB)}</span>
      </button>
    </div>
  `;

  return item;
};
