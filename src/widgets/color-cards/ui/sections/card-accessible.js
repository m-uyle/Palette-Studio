/**
 * Palette Studio - Card Accessible Tokens Component
 * Renders guaranteed WCAG & APCA contrast-safe design tokens
 * using in-place DOM patching and a delegated click listener.
 */

import {
  DESIGN_NEUTRALS,
  generateAccessibleTones,
  getWcagLevel,
  rgbToHex,
} from "../../../../entities/palette/index.js";
import { clipboardService } from "../../../../shared/platform/index.js";
import { showToast } from "../../../../shared/ui/toast/index.js";

const WHITE_HEX = rgbToHex(DESIGN_NEUTRALS.white);
const DARK_SURFACE_HEX = rgbToHex(DESIGN_NEUTRALS.darkSurface);

const formatTokenMetrics = (tok, isApca) => {
  const safeApca =
    typeof tok.apca === "number" && Number.isFinite(tok.apca) ? tok.apca : 0;
  const safeRatio =
    typeof tok.ratio === "number" && Number.isFinite(tok.ratio) ? tok.ratio : 0;
  const absLc = Math.round(Math.abs(safeApca));
  const tier = isApca ? `Lc ${absLc}` : getWcagLevel(safeRatio);
  const signedApca = safeApca > 0 ? `+${safeApca}` : String(safeApca);
  const metricDesc = isApca
    ? `APCA Lc ${signedApca} (${safeRatio.toFixed(1)}:1)`
    : `contrast ratio ${safeRatio.toFixed(1)}:1`;

  return { tier, metricDesc };
};

const ensureTokenButton = (wrap, key) => {
  let cell = wrap.querySelector(`[data-token-key="${key}"]`);
  if (!cell) {
    cell = document.createElement("button");
    cell.type = "button";
    cell.className = "accessible-token print-proof-surface";
    cell.dataset.tokenKey = key;
    const labelEl = document.createElement("span");
    labelEl.className = "accessible-token-label accessible-token-level";
    cell.appendChild(labelEl);
    wrap.appendChild(cell);
  }
  return cell;
};

/**
 * Updates dynamic contrast tokens (On-Light, On-Base, On-Dark) in place.
 * @param {HTMLElement} cardEl - Card DOM element.
 * @param {Object} [options={}]
 * @param {number[]} options.rgb - Color RGB triplet.
 * @param {string} options.hex - Color HEX string.
 * @param {string} [options.gamut='p3'] - Gamut profile.
 * @param {string} [options.contrastMode='wcag'] - Contrast algorithm ("wcag" | "apca").
 */
export const updateCardAccessible = (cardEl, options = {}) => {
  const { rgb, hex, gamut = "p3", contrastMode = "wcag" } = options;
  if (!(cardEl && rgb)) {
    return;
  }
  const accessibleWrap = cardEl.querySelector(".card-accessible");
  if (!accessibleWrap) {
    return;
  }

  const accTones = generateAccessibleTones(rgb, gamut);
  const isApca = contrastMode === "apca";

  const tokenConfigs = [
    {
      key: "onLight",
      name: "On-Light",
      rgb: accTones.onLight,
      bg: WHITE_HEX,
      ratio: accTones.onLightRatio,
      apca: accTones.onLightApca,
    },
    {
      key: "textOnBase",
      name: "On-Base",
      rgb: accTones.textOnBase,
      bg: hex,
      ratio: accTones.textOnBaseRatio,
      apca: accTones.textOnBaseApca,
    },
    {
      key: "onDark",
      name: "On-Dark",
      rgb: accTones.onDark,
      bg: DARK_SURFACE_HEX,
      ratio: accTones.onDarkRatio,
      apca: accTones.onDarkApca,
    },
  ];

  for (const tok of tokenConfigs) {
    const tokHex = rgbToHex(tok.rgb);
    const { tier, metricDesc } = formatTokenMetrics(tok, isApca);
    const cell = ensureTokenButton(accessibleWrap, tok.key);

    cell.dataset.tokenHex = tokHex;
    cell.dataset.tokenName = tok.name;
    cell.dataset.tokenTier = tier;
    cell.dataset.tokenDesc = metricDesc;
    cell.setAttribute(
      "aria-label",
      `${tier} — Copy ${tok.name} token: ${tokHex} (${metricDesc})`
    );
    cell.style.setProperty("--accessible-token-bg", tok.bg);
    cell.style.setProperty("--accessible-token-fg", tokHex);

    const labelEl = cell.querySelector(".accessible-token-label");
    if (labelEl) {
      labelEl.textContent = tier;
    }
  }
};

/**
 * Initializes accessible contrast tokens section with a delegated click listener.
 * @param {HTMLElement} cardEl - Card DOM element.
 * @param {Object} [options={}]
 * @param {number[]} options.rgb - Color RGB triplet.
 * @param {string} options.hex - Color HEX string.
 * @param {string} [options.gamut='p3'] - Gamut profile.
 * @param {string} [options.contrastMode='wcag'] - Contrast algorithm ("wcag" | "apca").
 * @returns {{ destroy: () => void }|null} Component controller.
 */
export const initCardAccessible = (cardEl, options = {}) => {
  if (!cardEl) {
    return null;
  }

  const accessibleWrap = cardEl.querySelector(".card-accessible");
  const controller = new AbortController();

  if (accessibleWrap) {
    accessibleWrap.addEventListener(
      "click",
      async (e) => {
        const cell = e.target?.closest?.(".accessible-token");
        if (!cell) {
          return;
        }
        e.stopPropagation();
        const { tokenHex, tokenName, tokenTier, tokenDesc } = cell.dataset;
        if (!tokenHex) {
          return;
        }
        const ok = await clipboardService.copy(tokenHex);
        if (!ok) {
          showToast("Failed to copy accessible token", "error");
          return;
        }
        showToast(
          `Copied ${tokenName} token: ${tokenHex} (${tokenTier}, ${tokenDesc})`
        );
      },
      { signal: controller.signal }
    );
  }

  updateCardAccessible(cardEl, options);

  return {
    destroy() {
      controller.abort();
    },
  };
};
