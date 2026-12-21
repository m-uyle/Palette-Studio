/**
 * Palette Studio - Color Card Item Controller
 * Coordinates swatch copy, HEX editing, role input,
 * section modules (Metrics, Accessible Tokens, Adaptive Tonal Scale), and HLC sliders.
 */

import {
  gamutSafe,
  gamutSafeInfo,
  hexToRgb,
  pushHistory,
  readableText,
  rgbToHex,
  rgbToOklch,
  setColorName,
  simulatePrintColor,
  toggleParameterLock,
  updateColor,
} from "../../../entities/palette/index.js";
import {
  createScheduler,
  syncOverflowFade,
} from "../../../shared/lib/index.js";
import { clipboardService } from "../../../shared/platform/index.js";
import { triggerInSituFeedback } from "../../../shared/ui/in-situ-feedback/index.js";
import { applySwatchEdge } from "../../../shared/ui/swatch-edge/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { getCardTemplateNode } from "./card-template.js";
import { setupCardSliders } from "./hlc-sliders/hlc-sliders.js";
import {
  initCardAccessible,
  updateCardAccessible,
} from "./sections/card-accessible.js";
import { initCardMetrics, updateCardMetrics } from "./sections/card-metrics.js";
import { initCardTonal, updateCardTonal } from "./sections/card-tonal.js";

const HEX_LIVE_REGEX = /^#?[0-9a-f]{6}$/iu;
const DEFAULT_GAMUT_TARGET = "p3";
const DEFAULT_CONTRAST_MODE = "wcag";
const RGB_EPSILON = 1e-6;
const RESET_OKLCH_DEFAULTS = Object.freeze({
  l: 0.55,
  c: 0.15,
  h: 200,
});

const isSameRgb = (a, b) =>
  Array.isArray(a) &&
  Array.isArray(b) &&
  a.length >= 3 &&
  b.length >= 3 &&
  Math.abs(a[0] - b[0]) < RGB_EPSILON &&
  Math.abs(a[1] - b[1]) < RGB_EPSILON &&
  Math.abs(a[2] - b[2]) < RGB_EPSILON;

const resolveDisplayCss = (nextRgb, nextSoftProof, gamut, fallbackHex) => {
  if (nextSoftProof || gamut !== DEFAULT_GAMUT_TARGET) {
    return fallbackHex;
  }
  const [lVal, cVal, hVal] = rgbToOklch(nextRgb);
  return (
    gamutSafeInfo(lVal, cVal, hVal, DEFAULT_GAMUT_TARGET).css || fallbackHex
  );
};

const applyOklchParam = (currentOklch, paramKey, value) => {
  const [l, c, h] = currentOklch;
  if (paramKey === "l") {
    return [value / 100, c, h];
  }
  if (paramKey === "c") {
    return [l, value, h];
  }
  if (paramKey === "h") {
    return [l, c, value];
  }
  return currentOklch;
};

const resetOklchParam = (currentOklch, paramKey) => {
  const [l, c, h] = currentOklch;
  if (paramKey === "l") {
    return [RESET_OKLCH_DEFAULTS.l, c, h];
  }
  if (paramKey === "c") {
    return [l, RESET_OKLCH_DEFAULTS.c, h];
  }
  if (paramKey === "h") {
    return [l, c, RESET_OKLCH_DEFAULTS.h];
  }
  return currentOklch;
};

const copySwatchHex = async ({ rgb, name, feedbackTarget, signal }) => {
  const actualHex = rgbToHex(rgb);
  const ok = await clipboardService.copy(actualHex);
  if (!ok) {
    showToast("Failed to copy HEX to clipboard", "error");
    return;
  }
  if (feedbackTarget) {
    triggerInSituFeedback(feedbackTarget, undefined, undefined, { signal });
  }
  showToast(`${name} HEX (${actualHex}) copied!`);
};

const bindHexField = ({
  swatchHexInput,
  hexGroup,
  getRgb,
  onApplyRgb,
  signal,
}) => {
  if (!swatchHexInput) {
    return;
  }
  let committedHex = rgbToHex(getRgb());

  const commitHex = () => {
    const parsed = hexToRgb(swatchHexInput.value);
    if (parsed) {
      const nextHex = rgbToHex(parsed);
      onApplyRgb(parsed);
      swatchHexInput.value = nextHex;
      if (nextHex !== committedHex) {
        committedHex = nextHex;
        pushHistory();
      }
      return;
    }
    swatchHexInput.value = rgbToHex(getRgb());
  };

  if (hexGroup) {
    hexGroup.addEventListener(
      "click",
      (e) => {
        if (
          e.target !== swatchHexInput &&
          !e.target.closest(".swatch-copy-btn")
        ) {
          swatchHexInput.focus();
        }
      },
      { signal }
    );
  }

  swatchHexInput.addEventListener(
    "focus",
    () => {
      committedHex = rgbToHex(getRgb());
    },
    { signal }
  );
  swatchHexInput.addEventListener("click", (e) => e.stopPropagation(), {
    signal,
  });
  swatchHexInput.addEventListener(
    "input",
    () => {
      const trimmed = swatchHexInput.value.trim();
      if (!HEX_LIVE_REGEX.test(trimmed)) {
        return;
      }
      const parsed = hexToRgb(trimmed);
      if (parsed) {
        onApplyRgb(parsed);
      }
    },
    { signal }
  );
  swatchHexInput.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitHex();
        swatchHexInput.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        const revertRgb = hexToRgb(committedHex);
        if (revertRgb) {
          onApplyRgb(revertRgb);
        }
        swatchHexInput.value = rgbToHex(getRgb());
        swatchHexInput.blur();
      }
    },
    { signal }
  );
  swatchHexInput.addEventListener("change", commitHex, { signal });
};

/**
 * Renders and wires an individual color card item with in-place reactive patching.
 * @param {Object} initialProps
 * @param {number[]} initialProps.rgb - Swatch sRGB triplet [r, g, b].
 * @param {number} initialProps.index - Card index in the palette [0..N-1].
 * @param {string[]} [initialProps.colorNames=[]] - Swatch role names array.
 * @param {Object[]} [initialProps.parameterLocks=[]] - Per-swatch parameter lock maps.
 * @param {Object} [initialProps.settings={}] - Global studio settings.
 * @param {number} [initialProps.activeCardIndex=0] - Currently focused card index.
 * @param {boolean} [initialProps.softProof=false] - Whether CMYK print proofing is active.
 * @param {string} [initialProps.contrastMode='wcag'] - Contrast algorithm ("wcag" | "apca").
 * @param {Array<number[]>} [initialProps.colors=[]] - Active color list for duplicate checks.
 * @param {boolean} [initialProps.isSemantic=false] - Whether semantic token mode is active.
 * @param {((nextRgb: number[], props: Object) => void)|null} [initialProps.onColorChange] - Optional override handler.
 * @returns {{ el: HTMLElement, update: (nextProps: Object) => void, destroy: () => void }}
 */
export const renderColorCardItem = (initialProps) => {
  const cardEl = getCardTemplateNode();
  let currentProps = { ...initialProps };
  const {
    rgb,
    index,
    colorNames = [],
    parameterLocks = [],
    settings = {},
  } = initialProps;

  let currentRgb = rgb;
  let currentGamut = settings.gamutTarget ?? DEFAULT_GAMUT_TARGET;

  const swatchWrap = cardEl.querySelector(".swatch-picker-wrap");
  const detailDot = cardEl.querySelector(".detail-dot");
  const swatchHexInput = cardEl.querySelector(".swatch-hex-input");
  const swatchCopyBtn = cardEl.querySelector(".swatch-copy-btn");
  const hexGroup = cardEl.querySelector(".hex-field-group");
  const roleInput = cardEl.querySelector(".color-role-input");

  const abortController = new AbortController();
  const { signal } = abortController;

  const getCurrentName = () =>
    currentProps.colorNames?.[currentProps.index] ||
    `Color ${currentProps.index + 1}`;

  const commitColorChange = (nextRgb) => {
    if (typeof currentProps.onColorChange === "function") {
      currentProps.onColorChange(nextRgb, currentProps);
      return;
    }
    updateColor(currentProps.index, nextRgb);
  };

  const scheduleColorUpdate = createScheduler((nextRgb) => {
    commitColorChange(nextRgb);
  });

  // 1. HEX input & copy button
  bindHexField({
    swatchHexInput,
    hexGroup,
    getRgb: () => currentRgb,
    onApplyRgb: (nextRgb) => {
      currentRgb = nextRgb;
      commitColorChange(nextRgb);
    },
    signal,
  });

  if (swatchCopyBtn) {
    swatchCopyBtn.addEventListener(
      "click",
      async (e) => {
        e.stopPropagation();
        await copySwatchHex({
          rgb: currentRgb,
          name: getCurrentName(),
          feedbackTarget: hexGroup,
          signal,
        });
        if (e.detail > 0) {
          swatchCopyBtn.blur();
        }
      },
      { signal }
    );
  }

  // 3. Role name input
  const roleEditBtn = cardEl.querySelector(".role-edit-btn");
  if (roleEditBtn && roleInput) {
    roleEditBtn.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        if (currentProps.isSemantic) {
          return;
        }
        roleInput.focus();
        roleInput.select();
      },
      { signal }
    );
  }
  if (roleInput) {
    roleInput.addEventListener("click", (e) => e.stopPropagation(), { signal });
    roleInput.addEventListener(
      "keydown",
      (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          roleInput.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          roleInput.value = getCurrentName();
          roleInput.blur();
        }
      },
      { signal }
    );
    roleInput.addEventListener(
      "blur",
      () => {
        syncOverflowFade(roleInput, roleInput.value.trim());
      },
      { signal }
    );
    roleInput.addEventListener(
      "change",
      () => {
        if (currentProps.isSemantic) {
          return;
        }
        setColorName(currentProps.index, roleInput.value.trim());
      },
      { signal }
    );
  }

  // 4. Card sections (Metrics, Adaptive Tonal Scale, Accessible Tokens)
  const metricsCtrl = initCardMetrics(cardEl, {
    rgb,
    index,
    allColors: initialProps.colors ?? [],
  });

  const tonalCtrl = initCardTonal(cardEl, {
    rgb,
    index,
    name: colorNames[index] || `Color ${index + 1}`,
    gamut: currentGamut,
    unifiedTonalCurve: Boolean(settings.unifiedTonalCurve),
    tonalCurveMode: settings.tonalCurveMode,
    tonalScaleFormat: settings.tonalScaleFormat,
    customTonalCurve: settings.customTonalCurve,
  });

  const accessibleCtrl = initCardAccessible(cardEl, {
    rgb,
    hex: rgbToHex(rgb),
    gamut: currentGamut,
    contrastMode: initialProps.contrastMode ?? DEFAULT_CONTRAST_MODE,
  });

  // 5. HLC Sliders (keep user-desired OKLCH separate from gamut-mapped RGB)
  let desiredOklch = rgbToOklch(rgb);
  let lastMappedRgb = null;

  const slidersCtrl = setupCardSliders(cardEl, {
    rgb,
    locks: parameterLocks[index] ?? {},
    gamut: currentGamut,
    onParamChange: (paramKey, value) => {
      desiredOklch = applyOklchParam(desiredOklch, paramKey, value);
      const nextRgb = gamutSafe(...desiredOklch, currentGamut);
      lastMappedRgb = nextRgb;
      currentRgb = nextRgb;
      scheduleColorUpdate(nextRgb);
    },
    onParamCommit: () => {
      scheduleColorUpdate.flush();
      pushHistory();
    },
    onToggleLock: (paramKey) => {
      if (currentProps.isSemantic) {
        return;
      }
      toggleParameterLock(currentProps.index, paramKey);
    },
    onResetParam: (paramKey) => {
      desiredOklch = resetOklchParam(desiredOklch, paramKey);
      const nextRgb = gamutSafe(...desiredOklch, currentGamut);
      lastMappedRgb = nextRgb;
      currentRgb = nextRgb;
      commitColorChange(nextRgb);
      pushHistory();
      showToast(`Reset ${paramKey.toUpperCase()} parameter`);
    },
  });

  const syncHeaderInputs = (actualHex, nextName, isSemantic) => {
    if (swatchHexInput && document.activeElement !== swatchHexInput) {
      swatchHexInput.value = actualHex;
    }
    if (roleInput) {
      roleInput.readOnly = Boolean(isSemantic);
      if (document.activeElement !== roleInput) {
        roleInput.value = nextName;
      }
      requestAnimationFrame(() => {
        syncOverflowFade(roleInput, nextName);
      });
    }
  };

  // 6. In-place reactive update
  const update = (nextProps, { syncSections = true } = {}) => {
    currentProps = { ...nextProps };
    const {
      rgb: nextRgb,
      index: nextIndex,
      colorNames: nextNames = [],
      parameterLocks: nextParamLocks = [],
      settings: nextSettings = {},
      activeCardIndex: nextActiveIndex = 0,
      softProof: nextSoftProof = false,
      contrastMode: nextContrastMode = DEFAULT_CONTRAST_MODE,
    } = nextProps;

    currentRgb = nextRgb;
    currentGamut = nextSettings.gamutTarget ?? DEFAULT_GAMUT_TARGET;
    const nextName = nextNames[nextIndex] || `Color ${nextIndex + 1}`;
    const nextCardLocks = nextParamLocks[nextIndex] ?? {};
    const isCardActive = nextIndex === nextActiveIndex;

    const displayRgb = nextSoftProof ? simulatePrintColor(nextRgb) : nextRgb;
    const hex = rgbToHex(displayRgb);
    const actualHex = rgbToHex(nextRgb);
    const displayCss = resolveDisplayCss(
      nextRgb,
      nextSoftProof,
      currentGamut,
      hex
    );

    cardEl.dataset.index = String(nextIndex);
    cardEl.classList.toggle("is-active-inspector", isCardActive);
    cardEl.classList.toggle(
      "is-semantic-inspector",
      Boolean(nextProps.isSemantic)
    );
    cardEl.style.setProperty("--card-swatch-color", displayCss);
    cardEl.style.setProperty("--card-readable-text", readableText(displayRgb));

    if (swatchWrap) {
      swatchWrap.style.setProperty("--swatch-wrap-fg", readableText(nextRgb));
    }

    if (detailDot) {
      detailDot.style.setProperty("--detail-dot-bg", displayCss);
      applySwatchEdge(detailDot, displayRgb);
    }

    syncHeaderInputs(actualHex, nextName, nextProps.isSemantic);

    if (syncSections) {
      updateCardMetrics(cardEl, {
        rgb: nextRgb,
        index: nextIndex,
        allColors: nextProps.colors ?? [],
      });

      updateCardTonal(cardEl, {
        rgb: nextRgb,
        index: nextIndex,
        name: nextName,
        gamut: currentGamut,
        unifiedTonalCurve: Boolean(nextSettings.unifiedTonalCurve),
        tonalCurveMode: nextSettings.tonalCurveMode,
        tonalScaleFormat: nextSettings.tonalScaleFormat,
        customTonalCurve: nextSettings.customTonalCurve,
      });

      updateCardAccessible(cardEl, {
        rgb: nextRgb,
        hex: actualHex,
        gamut: currentGamut,
        contrastMode: nextContrastMode,
      });
    }

    const isEchoFromSliders = isSameRgb(nextRgb, lastMappedRgb);
    if (!isEchoFromSliders) {
      lastMappedRgb = null;
      desiredOklch = rgbToOklch(nextRgb);
    }

    slidersCtrl?.update(
      nextRgb,
      nextCardLocks,
      currentGamut,
      isEchoFromSliders ? desiredOklch : null
    );
  };

  const destroy = () => {
    scheduleColorUpdate.cancel();
    abortController.abort();
    metricsCtrl?.destroy();
    tonalCtrl?.destroy();
    accessibleCtrl?.destroy();
    slidersCtrl?.destroy();
  };

  update(initialProps, { syncSections: false });

  return { el: cardEl, update, destroy };
};
