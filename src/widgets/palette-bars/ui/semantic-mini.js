/**
 * Semantic Mini-Grid Renderer for Palette Bars Widget
 */

import {
  buildSemanticColors,
  resolveSemanticModes,
  resolveSwatchDisplayColor,
} from "../../../entities/palette/index.js";

const updateSemanticMiniCell = (
  btn,
  item,
  idx,
  { targetGamut, softProof, isActive }
) => {
  const { hex, css, textColor } = resolveSwatchDisplayColor(item.rgb, {
    softProof,
    gamutTarget: targetGamut,
  });

  btn.className = isActive
    ? "palette-bars-semantic-cell is-active"
    : "palette-bars-semantic-cell";
  btn.dataset.index = String(idx);
  btn.style.setProperty("--cell-bg", css);
  btn.style.setProperty("--cell-fg", textColor);
  btn.title = `${item.label} (${hex})`;
  btn.setAttribute("aria-label", `${item.label} semantic color (${hex})`);
  if (isActive) {
    btn.setAttribute("aria-current", "true");
  } else {
    btn.removeAttribute("aria-current");
  }
  return btn;
};

const createSemanticMiniCell = (item, idx, options) => {
  const btn = document.createElement("button");
  btn.type = "button";
  return updateSemanticMiniCell(btn, item, idx, options);
};

/**
 * Renders the 4-cell semantic mini strip when digital context is active.
 * @param {HTMLElement|null} semanticMiniEl
 * @param {Object} [state={}]
 */
export const renderSemanticMini = (semanticMiniEl, state = {}) => {
  if (!semanticMiniEl) {
    return;
  }

  const {
    colors = [],
    settings = {},
    semanticColors = {},
    activeSemanticIndex = 0,
    activeStudioTab = "cards",
    softProof = false,
  } = state;

  if (!colors.length || settings.contextOfUse !== "digital") {
    semanticMiniEl.replaceChildren();
    semanticMiniEl.classList.add("is-hidden");
    return;
  }
  semanticMiniEl.classList.remove("is-hidden");

  const targetGamut = settings.gamutTarget || "p3";
  const { chromaMode, lightnessMode } = resolveSemanticModes(settings);
  const overrides =
    semanticColors &&
    typeof semanticColors === "object" &&
    !Array.isArray(semanticColors)
      ? semanticColors
      : {};
  const semanticList = buildSemanticColors(colors[0], {
    targetGamut,
    chromaMode,
    lightnessMode,
    isUnified: Boolean(settings.unifiedTonalCurve),
    overrides,
  });

  const isSemanticTab = activeStudioTab === "semantic";
  if (semanticMiniEl.children.length === semanticList.length) {
    for (const [idx, item] of semanticList.entries()) {
      updateSemanticMiniCell(semanticMiniEl.children[idx], item, idx, {
        targetGamut,
        softProof,
        isActive: isSemanticTab && idx === activeSemanticIndex,
      });
    }
    return;
  }

  const cells = semanticList.map((item, idx) =>
    createSemanticMiniCell(item, idx, {
      targetGamut,
      softProof,
      isActive: isSemanticTab && idx === activeSemanticIndex,
    })
  );
  semanticMiniEl.replaceChildren(...cells);
};
