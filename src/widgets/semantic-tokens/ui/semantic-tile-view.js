/**
 * Semantic Tile View
 * Creates and incrementally patches semantic color tile DOM nodes
 * without tearing down focus or active in-situ feedback.
 */

import {
  getHarmonicActivePillColors,
  readableText,
  rgbToHex,
  simulatePrintColor,
  toDisplayCss,
} from "../../../entities/palette/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { applySwatchEdge } from "../../../shared/ui/swatch-edge/index.js";

const ACTIVE_PILL_TEXT = "active";
const LOCK_LABEL = "Lock color";
const UNLOCK_LABEL = "Unlock color";
const EYEDROPPER_LABEL = "Sample color from screen";
const REROLL_LABEL = "Reroll semantic color";

const tileRefsCache = new WeakMap();

const getTileRefs = (tile) => {
  const cached = tileRefsCache.get(tile);
  if (cached) {
    return cached;
  }
  const refs = {
    selectBtn: tile.querySelector("[data-semantic-select]"),
    lockBtn: tile.querySelector('[data-semantic-action="lock"]'),
    indexActionBtns: tile.querySelectorAll(
      '[data-semantic-action="eyedropper"], [data-semantic-action="reroll"]'
    ),
    roleEl: tile.querySelector(".semantic-tile-role"),
    hexBtn: tile.querySelector("[data-copy-hex]"),
  };
  tileRefsCache.set(tile, refs);
  return refs;
};

/**
 * Creates a skeleton semantic tile element with stable child controls.
 * @param {number} index
 * @returns {HTMLElement}
 */
export const createSemanticTile = (index) => {
  const tile = document.createElement("article");
  tile.className = "semantic-tile";
  tile.innerHTML = `
    <button
      type="button"
      class="semantic-tile-select"
      data-semantic-select
      data-index="${index}"
      aria-pressed="false"
    ></button>
    <span class="active-pill-tag semantic-tile-active-pill" aria-hidden="true">${ACTIVE_PILL_TEXT}</span>
    <div class="semantic-tile-actions">
      <button
        type="button"
        class="semantic-tile-action-btn"
        data-semantic-action="lock"
        data-index="${index}"
        data-locked-state="false"
        aria-pressed="false"
        aria-label="${LOCK_LABEL}"
        title="${LOCK_LABEL}"
      >${renderIcon("lock-open", { size: "sm" })}</button>
      <button
        type="button"
        class="semantic-tile-action-btn"
        data-semantic-action="eyedropper"
        data-index="${index}"
        aria-label="${EYEDROPPER_LABEL}"
        title="${EYEDROPPER_LABEL}"
      >${renderIcon("eyedropper", { size: "sm" })}</button>
      <button
        type="button"
        class="semantic-tile-action-btn"
        data-semantic-action="reroll"
        data-index="${index}"
        aria-label="${REROLL_LABEL}"
        title="${REROLL_LABEL}"
      >${renderIcon("refresh", { size: "sm" })}</button>
    </div>
    <div class="semantic-tile-foot">
      <span class="semantic-tile-role"></span>
      <button
        type="button"
        class="semantic-tile-hex"
        data-feedback-target
        data-copy-hex=""
        data-index="${index}"
      ></button>
    </div>
  `;
  getTileRefs(tile);
  return tile;
};

const updateLockButton = (lockBtn, indexStr, isLocked) => {
  if (!lockBtn) {
    return;
  }
  lockBtn.dataset.index = indexStr;
  lockBtn.classList.toggle("is-locked", isLocked);
  lockBtn.setAttribute("aria-pressed", isLocked ? "true" : "false");
  const lockText = isLocked ? UNLOCK_LABEL : LOCK_LABEL;
  lockBtn.setAttribute("aria-label", lockText);
  lockBtn.setAttribute("title", lockText);
  if (lockBtn.dataset.lockedState !== String(isLocked)) {
    lockBtn.dataset.lockedState = String(isLocked);
    lockBtn.innerHTML = renderIcon(isLocked ? "lock-closed" : "lock-open", {
      size: "sm",
    });
  }
};

const updateHexButton = (hexBtn, indexStr, hex) => {
  if (!hexBtn) {
    return;
  }
  hexBtn.dataset.index = indexStr;
  if (hexBtn.dataset.copyHex !== hex) {
    hexBtn.dataset.copyHex = hex;
    hexBtn.textContent = hex;
  }
  const copyLabel = `Copy ${hex}`;
  hexBtn.setAttribute("aria-label", copyLabel);
  hexBtn.setAttribute("title", copyLabel);
};

/**
 * Patches an existing semantic tile element in-place with updated color and state.
 * @param {HTMLElement} tile
 * @param {{ key: string, label: string, rgb: number[] }} item
 * @param {number} index
 * @param {{ targetGamut: string, softProof: boolean, isActive: boolean, isLocked: boolean }} options
 */
export const updateSemanticTile = (
  tile,
  item,
  index,
  { targetGamut, softProof, isActive, isLocked }
) => {
  if (!(tile && item)) {
    return;
  }

  const displayRgb = softProof ? simulatePrintColor(item.rgb) : item.rgb;
  const hex = rgbToHex(displayRgb);
  const displayCss = softProof
    ? hex
    : toDisplayCss(item.rgb, targetGamut, false);
  const textColor = readableText(displayRgb);
  const pillColors = getHarmonicActivePillColors(displayRgb);
  const indexStr = String(index);

  tile.classList.toggle("is-active", isActive);
  tile.dataset.semanticIndex = indexStr;
  tile.dataset.semanticKey = item.key;
  tile.style.setProperty("--tile-bg", displayCss);
  tile.style.setProperty("--tile-fg", textColor);
  tile.style.setProperty("--active-pill-bg", pillColors.bg);
  tile.style.setProperty("--active-pill-fg", pillColors.fg);
  applySwatchEdge(tile, displayRgb);

  const { selectBtn, lockBtn, indexActionBtns, roleEl, hexBtn } =
    getTileRefs(tile);

  if (selectBtn) {
    selectBtn.dataset.index = indexStr;
    selectBtn.setAttribute("aria-pressed", isActive ? "true" : "false");
    selectBtn.setAttribute("aria-label", `${item.label} (${hex})`);
  }

  updateLockButton(lockBtn, indexStr, isLocked);

  for (const actionBtn of indexActionBtns) {
    actionBtn.dataset.index = indexStr;
  }

  if (roleEl) {
    roleEl.textContent = item.label;
  }

  updateHexButton(hexBtn, indexStr, hex);
};
