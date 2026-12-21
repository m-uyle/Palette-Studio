/**
 * Pure DOM row renderer and O(1) incremental state updaters for Swatch Board.
 */

import {
  calculatePrintCMYK,
  findClosestPantone,
  formatOklch,
  individualShades,
  MIN_PALETTE_SWATCHES,
  resolveRoleName,
  rgbToHex,
  rgbToOklch,
  simulatePrintColor,
  toDisplayCss,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { getSwatchEdgeColor } from "../../../shared/ui/swatch-edge/index.js";

const getTileColor = (rgb, softProof) =>
  softProof ? simulatePrintColor(rgb) : rgb;

const formatCompactOklch = ([l, c, h]) =>
  `${Math.round(l * 100)}% ${c.toFixed(2)} ${Math.round(h)}°`;

const getLockMeta = (isLocked) => ({
  icon: renderIcon(isLocked ? "lock-closed" : "lock-open"),
  pressed: isLocked ? "true" : "false",
  label: isLocked ? "Unlock color" : "Lock color",
  title: isLocked ? "Unlock (Shift+Click all)" : "Lock (Shift+Click all)",
});

const getRerollMeta = (isLocked) => ({
  title: isLocked ? "Unlock color to reroll" : "Reroll color",
});

const buildLockButtonHtml = (index, isLocked) => {
  const meta = getLockMeta(isLocked);
  return `
    <button
      type="button"
      class="swatch-row-lock-btn${isLocked ? " is-locked" : ""}"
      data-board-action="lock"
      data-index="${index}"
      aria-pressed="${meta.pressed}"
      aria-label="${meta.label}"
      title="${meta.title}"
    >${meta.icon}</button>
  `;
};

const buildRerollButtonHtml = (index, isLocked) => {
  const meta = getRerollMeta(isLocked);
  const disabledAttr = isLocked ? " disabled" : "";
  return `
    <button
      type="button"
      class="swatch-row-reroll-btn"
      data-board-action="reroll"
      data-index="${index}"
      aria-label="Reroll color"
      title="${meta.title}"${disabledAttr}
    >${renderIcon("refresh-pair")}</button>
  `;
};

const buildRemoveButtonHtml = (index, totalCount) => {
  const isMin = totalCount <= MIN_PALETTE_SWATCHES;
  const removeDisabled = isMin ? " disabled" : "";
  return `
    <button
      type="button"
      class="swatch-row-remove-btn"
      data-board-action="remove"
      data-index="${index}"
      aria-label="Remove swatch"
      title="${isMin ? `Minimum ${MIN_PALETTE_SWATCHES} swatches` : "Remove swatch"}"${removeDisabled}
    >${renderIcon("close")}</button>
  `;
};

const buildPantoneButtonAttrs = (pantone) => {
  if (!pantone) {
    return { text: "—", copy: "", toast: "", title: "Pantone" };
  }
  const copy = pantone.code.startsWith("PMS")
    ? pantone.code
    : `PMS ${pantone.code}`;
  return {
    text: pantone.cleanCode,
    copy,
    toast: `Copied Pantone: ${copy} (ΔE: ${pantone.deltaE})`,
    title: `${pantone.code} (ΔE ${pantone.deltaE})`,
  };
};

const buildSwatchTileHtml = (meta) => {
  const cmykAttrs = meta.cmykCopy
    ? `data-copy-value="${meta.cmykCopy}" data-copy-label="CMYK"`
    : "disabled";
  const cmykAria = meta.cmykCopy ? `Copy ${meta.cmykCopy}` : "CMYK unavailable";
  const cmykTitle = meta.cmykCopy ? `Copy ${meta.cmykCopy}` : "CMYK";
  const cmykWarn = meta.inPrintGamut
    ? ""
    : '<span class="swatch-tile-pill is-warn" title="Outside CMYK print gamut">!</span>';
  const pantoneCopy = esc(meta.pantoneMeta.copy);
  const pantoneToast = esc(meta.pantoneMeta.toast);
  const pantoneTitle = esc(meta.pantoneMeta.title);
  const pantoneText = esc(meta.pantoneMeta.text);
  const pantoneAttrs = meta.pantoneMeta.copy
    ? `data-copy-value="${pantoneCopy}" data-copy-label="Pantone" data-copy-toast="${pantoneToast}"`
    : "disabled";
  const pantoneAria = meta.pantoneMeta.copy
    ? `Copy ${pantoneCopy}`
    : "Pantone unavailable";

  return `
    <div class="swatch-tile-color print-proof-surface">
      <button
        type="button"
        class="swatch-tile-eyedropper-btn"
        data-board-action="eyedropper"
        data-index="${meta.index}"
        aria-label="Sample color from screen"
        title="Sample color from screen"
      >${renderIcon("eyedropper", { size: "sm" })}</button>
    </div>
    <span class="swatch-tile-role"></span>
    <button
      type="button"
      class="swatch-tile-hex"
      data-feedback-target
      data-copy-value="${meta.hex}"
      data-copy-label="HEX"
      aria-label="Copy ${meta.hex}"
      title="Copy ${meta.hex}"
    >${meta.hex}</button>
    <button
      type="button"
      class="swatch-tile-oklch"
      data-copy-value="${meta.oklchCss}"
      data-copy-label="OKLCH"
      aria-label="Copy ${meta.oklchCss}"
      title="Copy ${meta.oklchCss}"
    >${meta.compactOklch}</button>
    <button
      type="button"
      class="swatch-tile-cmyk"
      ${cmykAttrs}
      aria-label="${cmykAria}"
      title="${cmykTitle}"
    >${meta.cmykText}${cmykWarn}</button>
    <button
      type="button"
      class="swatch-tile-pantone"
      ${pantoneAttrs}
      aria-label="${pantoneAria}"
      title="${pantoneTitle}"
    >${pantoneText}</button>
    <div class="swatch-tile-tonal swatch-edge-overlay" aria-hidden="true"></div>
  `;
};

/**
 * Builds a complete `.swatch-row` element and returns it alongside overflow-fade metadata.
 * @param {number[]} rgb
 * @param {number} index
 * @param {Object} ctx
 * @returns {{ row: HTMLDivElement, roleEl: HTMLElement | null, role: string }}
 */
export function createSwatchRow(rgb, index, ctx) {
  const {
    colors,
    colorNames,
    locked,
    settings,
    activeCardIndex,
    softProof,
    gamut,
    tonalMode,
  } = ctx;

  const displayRgb = getTileColor(rgb, softProof);
  const hex = rgbToHex(displayRgb);
  const tileCss = toDisplayCss(rgb, gamut, softProof);
  const role = resolveRoleName(
    colorNames[index],
    index,
    settings.contextOfUse === "datavis"
  );
  const isActive = index === activeCardIndex;
  const isLocked = Boolean(locked[index]);

  const shades = individualShades(rgb, gamut, {
    mode: tonalMode,
    format: settings.tonalScaleFormat || "50-950",
    customCurve: settings.customTonalCurve,
  });

  const oklch = rgbToOklch(rgb);
  const cmyk = calculatePrintCMYK(rgb, oklch);
  const cmykText = `${cmyk.c} ${cmyk.m} ${cmyk.y} ${cmyk.k}`;
  const cmykCopy = `device-cmyk(${cmyk.c}% ${cmyk.m}% ${cmyk.y}% ${cmyk.k}%)`;
  const pantoneMeta = buildPantoneButtonAttrs(findClosestPantone(rgb));

  const row = document.createElement("div");
  row.className = "swatch-row";
  row.setAttribute("role", "listitem");

  const tile = document.createElement("div");
  tile.className = `swatch-tile${isActive ? " is-active" : ""}${isLocked ? " is-locked" : ""}`;
  tile.dataset.index = String(index);
  tile.setAttribute("aria-current", isActive ? "true" : "false");
  tile.setAttribute("aria-label", `${role}, ${hex}`);
  tile.tabIndex = isActive ? 0 : -1;
  tile.style.setProperty("--swatch-tile-bg", tileCss);

  tile.innerHTML = buildSwatchTileHtml({
    index,
    hex,
    oklchCss: formatOklch(rgb),
    compactOklch: formatCompactOklch(oklch),
    cmykCopy,
    cmykText,
    inPrintGamut: cmyk.inPrintGamut,
    pantoneMeta,
  });

  const colorPreviewEl = tile.querySelector(".swatch-tile-color");
  colorPreviewEl?.style.setProperty(
    "--swatch-edge-color",
    getSwatchEdgeColor(displayRgb)
  );

  const tonalEl = tile.querySelector(".swatch-tile-tonal");
  if (tonalEl) {
    const toneFrag = document.createDocumentFragment();
    for (const shade of shades) {
      const toneEl = document.createElement("span");
      toneEl.className = "swatch-tile-tone";
      toneEl.style.setProperty(
        "--swatch-tone-bg",
        toDisplayCss(shade.rgb, gamut, softProof)
      );
      toneFrag.appendChild(toneEl);
    }
    tonalEl.appendChild(toneFrag);
  }

  const roleEl = tile.querySelector(".swatch-tile-role");
  if (roleEl) {
    roleEl.textContent = role;
  }

  row.insertAdjacentHTML("beforeend", buildLockButtonHtml(index, isLocked));
  row.appendChild(tile);
  row.insertAdjacentHTML("beforeend", buildRerollButtonHtml(index, isLocked));
  row.insertAdjacentHTML(
    "beforeend",
    buildRemoveButtonHtml(index, colors.length)
  );

  return { row, roleEl, role };
}

/**
 * Updates active selection state on an existing row without rebuilding DOM.
 * @param {HTMLElement} row
 * @param {boolean} isActive
 */
export function syncRowActiveState(row, isActive) {
  const tile = row.querySelector(".swatch-tile");
  if (!tile) {
    return;
  }
  tile.classList.toggle("is-active", isActive);
  tile.setAttribute("aria-current", isActive ? "true" : "false");
  tile.tabIndex = isActive ? 0 : -1;
}

/**
 * Updates lock & reroll controls on an existing row without rebuilding DOM.
 * @param {HTMLElement} row
 * @param {boolean} isLocked
 */
export function syncRowLockState(row, isLocked) {
  const tile = row.querySelector(".swatch-tile");
  tile?.classList.toggle("is-locked", isLocked);

  const lockBtn = row.querySelector(".swatch-row-lock-btn");
  if (lockBtn) {
    const lockMeta = getLockMeta(isLocked);
    lockBtn.classList.toggle("is-locked", isLocked);
    lockBtn.setAttribute("aria-pressed", lockMeta.pressed);
    lockBtn.setAttribute("aria-label", lockMeta.label);
    lockBtn.title = lockMeta.title;
    lockBtn.innerHTML = lockMeta.icon;
  }

  const rerollBtn = row.querySelector(".swatch-row-reroll-btn");
  if (rerollBtn) {
    rerollBtn.disabled = isLocked;
    rerollBtn.title = getRerollMeta(isLocked).title;
  }
}
