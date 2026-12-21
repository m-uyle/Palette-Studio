/**
 * Palette Studio v2.0 - Palette Bars DOM Renderer Subcomponent
 * Builds and updates Tier 1 & Tier 2 bar button elements with gamut-aware colors and lock indicators.
 */

import {
  gamutSafe,
  resolveSwatchDisplayColor,
  rgbToHex,
  rgbToOklch,
} from "../../../entities/palette/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";

const LOCK_L_THRESHOLD = 0.48;
const LOCK_L_DELTA = 0.22;

const resolveLockTintColor = (rgb, gamutTarget) => {
  const [l, c, h] = rgbToOklch(rgb);
  const nextL =
    l < LOCK_L_THRESHOLD
      ? Math.min(0.95, l + LOCK_L_DELTA)
      : Math.max(0.08, l - LOCK_L_DELTA);
  return rgbToHex(gamutSafe(nextL, c * 0.85, h, gamutTarget));
};

/**
 * Updates an existing palette bar button element in place.
 * @param {HTMLButtonElement} bar - Target palette bar element.
 * @param {Object} props
 * @param {number[]} props.rgb - Swatch sRGB triplet.
 * @param {number} props.index - Swatch index in active palette.
 * @param {string} props.roleName - Label/role name.
 * @param {number} props.flexShare - Flex share weight.
 * @param {boolean} props.isLocked - Whether swatch is locked.
 * @param {boolean} props.isActive - Whether this swatch is currently focused.
 * @param {boolean} props.softProof - Whether print simulation is active.
 * @param {string} [props.gamutTarget="p3"] - Gamut profile.
 * @param {boolean} props.isTier2 - Whether this bar belongs to Tier 2.
 * @returns {HTMLButtonElement} Updated palette bar DOM element.
 */
export const updatePaletteBarElement = (
  bar,
  {
    rgb,
    index,
    roleName,
    flexShare,
    isLocked,
    isActive,
    softProof,
    gamutTarget = "p3",
    isTier2,
  }
) => {
  const { hex, css, textColor } = resolveSwatchDisplayColor(rgb, {
    softProof,
    gamutTarget,
  });
  const safeFlex = Number.isFinite(flexShare) && flexShare > 0 ? flexShare : 1;
  const barTitle = `${roleName} (${hex})${isLocked ? " — Locked" : ""}`;

  bar.className = isTier2
    ? "palette-bar print-proof-surface palette-bar-tier2"
    : "palette-bar print-proof-surface";
  bar.title = barTitle;
  bar.setAttribute("aria-label", barTitle);
  if (isActive) {
    bar.setAttribute("aria-current", "true");
  } else {
    bar.removeAttribute("aria-current");
  }
  bar.dataset.index = String(index);
  bar.style.setProperty("--bar-flex", String(safeFlex));
  bar.style.setProperty("--bar-bg", css);
  bar.style.setProperty("--bar-fg", textColor);
  if (isLocked) {
    bar.style.setProperty(
      "--bar-lock-fg",
      resolveLockTintColor(rgb, gamutTarget)
    );
  } else {
    bar.style.removeProperty("--bar-lock-fg");
  }

  const hasLockIcon = Boolean(bar.querySelector(".palette-bar-lock"));
  if (isLocked && !hasLockIcon) {
    bar.innerHTML = renderIcon("lock-closed", {
      className: "palette-bar-lock",
    });
  } else if (!isLocked && hasLockIcon) {
    bar.replaceChildren();
  }

  return bar;
};

/**
 * Builds an individual palette bar segment element.
 * @param {Object} props
 * @param {number[]} props.rgb - Swatch sRGB triplet.
 * @param {number} props.index - Swatch index in active palette.
 * @param {string} props.roleName - Label/role name.
 * @param {number} props.flexShare - Flex share weight.
 * @param {boolean} props.isLocked - Whether swatch is locked.
 * @param {boolean} props.isActive - Whether this swatch is currently focused.
 * @param {boolean} props.softProof - Whether print simulation is active.
 * @param {string} [props.gamutTarget="p3"] - Gamut profile.
 * @param {boolean} props.isTier2 - Whether this bar belongs to Tier 2.
 * @returns {HTMLButtonElement} Palette bar DOM element.
 */
export const createPaletteBarElement = (props) => {
  const bar = document.createElement("button");
  bar.type = "button";
  return updatePaletteBarElement(bar, props);
};
