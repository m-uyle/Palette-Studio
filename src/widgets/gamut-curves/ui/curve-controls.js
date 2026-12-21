/**
 * Tonal Curve & Step Format Controls Panel
 * Hosts Adaptive/Unified/Custom/Contrast mode switcher, scale step formats,
 * Custom curve & Contrast parameter sliders (via shared pill-slider primitive),
 * and delegates the tonal shade strip preview to `createShadeStrip`.
 */

import {
  rgbToHex,
  store,
  TONAL_SCALE_FORMATS,
  updateSettings,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/escape-html.js";
import { createScheduler } from "../../../shared/lib/scheduler.js";
import { setupDropdown } from "../../../shared/ui/dropdown-menu/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import {
  initPillSliders,
  renderPillSliderRow,
  syncPillSliderControl,
  syncPillSliderPercent,
} from "../../../shared/ui/pill-slider/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  buildContrastSliderSpecs,
  CONTRAST_BASES,
  CONTRAST_DEFAULTS,
  CONTRAST_METRIC_RANGES,
  CURVE_DEFAULTS,
  CURVE_KEYS,
  CURVE_SLIDER_SPECS,
  DEFAULT_FORMAT,
  DEFAULT_METRIC,
  DEFAULT_MODE,
  formatContrastVal,
  isContrastScaleDefault,
  WCAG_METRIC,
} from "../model/gamut-constants.js";
import { createShadeStrip } from "./shade-strip.js";

const FORMAT_KEYS = Object.keys(TONAL_SCALE_FORMATS);

const buildContrastBaseOption = (val, label, isSelected) =>
  `<button aria-selected="${isSelected ? "true" : "false"}" class="dropdown-option${isSelected ? " is-selected" : ""}" data-val="${val}" role="option" type="button">${label}</button>`;

const buildContrastBaseMenuHtml = (baseKey, colors, colorNames) => {
  const swatchOpts = colors
    .map((c, i) => {
      const val = `swatch:${i}`;
      const label = `${esc(colorNames[i] || `Color ${i + 1}`)} (${rgbToHex(c)})`;
      return buildContrastBaseOption(val, label, baseKey === val);
    })
    .join("");
  return [
    buildContrastBaseOption(
      CONTRAST_BASES.light.key,
      CONTRAST_BASES.light.label,
      baseKey === CONTRAST_BASES.light.key
    ),
    buildContrastBaseOption(
      CONTRAST_BASES.dark.key,
      CONTRAST_BASES.dark.label,
      baseKey === CONTRAST_BASES.dark.key
    ),
    swatchOpts,
  ].join("");
};

const renderCurveSliderRow = (key) => {
  const spec = CURVE_SLIDER_SPECS[key];
  return renderPillSliderRow({
    label: spec.label,
    attr: "curve",
    key,
    min: spec.min,
    max: spec.max,
    step: spec.step,
    value: spec.fallback,
    text: spec.fallback.toFixed(2),
  });
};

const renderContrastSliderRow = (label, key, metric = DEFAULT_METRIC) => {
  const range = CONTRAST_METRIC_RANGES[key];
  const spec = range[metric] ?? range;
  return renderPillSliderRow({
    label,
    attr: "contrast",
    key,
    min: spec.min,
    max: spec.max,
    step: spec.step,
    value: spec.fallback,
    text: formatContrastVal(key, spec.fallback, metric),
  });
};

/**
 * Renders and wires the Tonal Curve & Step Format controls panel.
 * @param {HTMLElement} panelEl - Container element.
 * @param {HTMLElement|null} [externalStripEl=null] - Host for shade chips.
 * @param {HTMLElement|null} [externalFormatEl=null] - Host for format switcher.
 * @param {{ onReset?: Function }} [options]
 * @returns {{ sync: Function, destroy: Function }}
 */
export function createCurveControls(
  panelEl,
  externalStripEl = null,
  externalFormatEl = null,
  { onReset } = {}
) {
  panelEl.innerHTML = `
    <div class="gamut-ctrl-group">
      <div class="gamut-ctrl-row">
        <div class="slide-switcher slide-switcher--lg" data-target="gamut-curve-mode" id="gamut-curve-mode-switcher" role="tablist">
          <button aria-selected="true" class="slide-option is-selected" data-val="${DEFAULT_MODE}" role="tab" tabindex="0" type="button">Adaptive</button>
          <button aria-selected="false" class="slide-option" data-val="unified" role="tab" tabindex="-1" type="button">Unified</button>
          <button aria-selected="false" class="slide-option" data-val="custom" role="tab" tabindex="-1" type="button">Custom</button>
          <button aria-selected="false" class="slide-option" data-val="contrast" role="tab" tabindex="-1" type="button">Contrast</button>
        </div>
        <button
          aria-label="Reset tonal curve"
          class="action-btn action-btn-icon gamut-reset-btn"
          disabled
          id="btn-gamut-curve-reset"
          title="Reset tonal curve"
          type="button"
        >${renderIcon("reset")}</button>
      </div>
    </div>

    <div class="gamut-custom-sliders is-hidden" id="gamut-custom-sliders">
      ${CURVE_KEYS.map(renderCurveSliderRow).join("")}
    </div>

    <div class="gamut-contrast-controls is-hidden" id="gamut-contrast-controls">
      <div class="gamut-contrast-bar">
        <div aria-label="Contrast metric" class="slide-switcher slide-switcher--lg" id="gamut-contrast-metric" role="tablist">
          <button aria-selected="true" class="slide-option is-selected" data-val="${DEFAULT_METRIC}" role="tab" tabindex="0" type="button">APCA Lc</button>
          <button aria-selected="false" class="slide-option" data-val="${WCAG_METRIC}" role="tab" tabindex="-1" type="button">WCAG</button>
        </div>
        <div class="gamut-contrast-base" data-tooltip="Reference background used to solve each step's APCA / WCAG contrast">
          <span class="gamut-contrast-base-label">Contrast vs</span>
          <div class="dropdown-menu-container gamut-base-dropdown" id="gamut-contrast-base">
            <button aria-expanded="false" aria-haspopup="listbox" aria-label="Contrast reference background" class="dropdown-trigger" type="button">
              <span aria-hidden="true" class="gamut-base-dot" id="gamut-contrast-base-dot"></span>
              <span class="dropdown-label">${CONTRAST_BASES.light.label}</span>
              ${renderIcon("chevron-down", { className: "dropdown-chevron" })}
            </button>
            <div aria-label="Contrast reference background" class="dropdown-panel" id="gamut-contrast-base-menu" popover="auto" role="listbox">
              ${buildContrastBaseOption(CONTRAST_BASES.light.key, CONTRAST_BASES.light.label, true)}
              ${buildContrastBaseOption(CONTRAST_BASES.dark.key, CONTRAST_BASES.dark.label, false)}
            </div>
          </div>
        </div>
      </div>
      <div class="gamut-custom-sliders">
        <div class="gamut-contrast-range-grid">
          ${renderContrastSliderRow("Start", "start")}
          ${renderContrastSliderRow("End", "end")}
        </div>
        ${renderContrastSliderRow("Midtone Bias", "bias")}
      </div>
    </div>
  `;

  const formatMarkup = `
    <div class="slide-switcher slide-switcher--lg" data-target="gamut-scale-format" id="gamut-scale-format-switcher" role="tablist">
      ${FORMAT_KEYS.map(
        (key, i) => `
        <button
          aria-selected="${i === 0 ? "true" : "false"}"
          class="slide-option${i === 0 ? " is-selected" : ""}"
          data-val="${key}"
          role="tab"
          tabindex="${i === 0 ? "0" : "-1"}"
          type="button"
        >${TONAL_SCALE_FORMATS[key].label}</button>
      `
      ).join("")}
    </div>
  `;
  const formatHost = externalFormatEl || panelEl;
  if (externalFormatEl) {
    externalFormatEl.innerHTML = formatMarkup;
  } else {
    panelEl.insertAdjacentHTML("beforeend", formatMarkup);
  }

  initPillSliders(panelEl);

  const modeEl = panelEl.querySelector("#gamut-curve-mode-switcher");
  const formatEl = formatHost.querySelector("#gamut-scale-format-switcher");
  const customWrap = panelEl.querySelector("#gamut-custom-sliders");
  const contrastWrap = panelEl.querySelector("#gamut-contrast-controls");
  const contrastBaseEl = panelEl.querySelector("#gamut-contrast-base");
  const contrastBaseMenuEl = panelEl.querySelector("#gamut-contrast-base-menu");
  const contrastBaseDot = panelEl.querySelector("#gamut-contrast-base-dot");
  const resetBtn = panelEl.querySelector("#btn-gamut-curve-reset");
  const shadeStrip = createShadeStrip(
    externalStripEl || panelEl.querySelector("#gamut-shades-strip")
  );

  const modeSwitcher = setupSlideSwitcher(modeEl, {
    defaultValue: DEFAULT_MODE,
    ariaLabel: "Tonal curve mode",
    onChange: (mode) => {
      updateSettings({ tonalCurveMode: mode });
      showToast(`Tonal Scale: ${mode}`);
    },
  });

  const metricSwitcher = setupSlideSwitcher(
    panelEl.querySelector("#gamut-contrast-metric"),
    {
      defaultValue: DEFAULT_METRIC,
      ariaLabel: "Target contrast metric",
      onChange: (metric) => {
        const key = metric === WCAG_METRIC ? WCAG_METRIC : DEFAULT_METRIC;
        updateSettings({
          contrastScale: {
            metric: key,
            start: CONTRAST_METRIC_RANGES.start[key].fallback,
            end: CONTRAST_METRIC_RANGES.end[key].fallback,
          },
        });
      },
    }
  );

  const formatSwitcher = setupSlideSwitcher(formatEl, {
    defaultValue: DEFAULT_FORMAT,
    ariaLabel: "Tonal scale step format",
    onChange: (format) => {
      updateSettings({ tonalScaleFormat: format });
      const label = TONAL_SCALE_FORMATS[format]?.label || format;
      showToast(`Scale Format: ${label}`);
    },
  });

  let pendingCurvePatch = {};
  const scheduleCurveUpdate = createScheduler(() => {
    const patch = pendingCurvePatch;
    pendingCurvePatch = {};
    updateSettings({ tonalCurveMode: "custom", customTonalCurve: patch });
  });

  let currentActiveIndex = 0;
  let currentMetric = DEFAULT_METRIC;
  let pendingContrastPatch = {};
  const scheduleContrastUpdate = createScheduler(() => {
    const patch = pendingContrastPatch;
    pendingContrastPatch = {};
    updateSettings({ contrastScale: patch });
  });

  const handleRangeInput = (e, attr, formatFn, pendingPatch, scheduleFn) => {
    const input = e.target.closest(`input[data-${attr}-key]`);
    if (!input) {
      return;
    }
    const key = input.dataset[`${attr}Key`];
    const val = Number(input.value);
    const formatted = formatFn(key, val);
    const valEl = panelEl.querySelector(`[data-${attr}-val="${key}"]`);
    if (valEl) {
      valEl.textContent = formatted;
    }
    syncPillSliderPercent(input, formatted);
    pendingPatch[key] = val;
    scheduleFn();
  };

  const onCurveSliderInput = (e) =>
    handleRangeInput(
      e,
      "curve",
      (_key, val) => val.toFixed(2),
      pendingCurvePatch,
      scheduleCurveUpdate
    );

  const onContrastSliderInput = (e) =>
    handleRangeInput(
      e,
      "contrast",
      (key, val) => formatContrastVal(key, val, currentMetric),
      pendingContrastPatch,
      scheduleContrastUpdate
    );

  const onResetClick = () => {
    scheduleCurveUpdate.cancel();
    scheduleContrastUpdate.cancel();
    pendingCurvePatch = {};
    pendingContrastPatch = {};
    onReset?.();
    updateSettings({
      tonalCurveMode: DEFAULT_MODE,
      tonalScaleFormat: DEFAULT_FORMAT,
      customTonalCurve: { ...CURVE_DEFAULTS },
      contrastScale: { ...CONTRAST_DEFAULTS, bases: {} },
    });
    showToast("Tonal scale reset");
  };

  const baseDropdown = setupDropdown(contrastBaseEl, {
    defaultValue: CONTRAST_BASES.light.key,
    align: "end",
    onChange: (val) => {
      const currentBases =
        store.getState().settings?.contrastScale?.bases || {};
      updateSettings({
        contrastScale: {
          bases: { ...currentBases, [currentActiveIndex]: val },
        },
      });
    },
  });

  customWrap?.addEventListener("input", onCurveSliderInput);
  contrastWrap?.addEventListener("input", onContrastSliderInput);
  resetBtn?.addEventListener("click", onResetClick);

  let prevBaseSig = "";

  const syncContrastControls = (contrastScale, metric, colors, colorNames) => {
    metricSwitcher.setValue(metric, false);
    const specs = buildContrastSliderSpecs(contrastScale, metric);
    for (const [key, spec] of Object.entries(specs)) {
      syncPillSliderControl(
        contrastWrap,
        "contrast",
        key,
        spec,
        formatContrastVal(key, spec.val, metric)
      );
    }

    const baseKey = contrastScale.base || CONTRAST_BASES.light.key;
    const baseSig = `${baseKey}|${colorNames.join(",")}|${colors.map((c) => rgbToHex(c)).join(",")}`;
    if (contrastBaseMenuEl && baseSig !== prevBaseSig) {
      prevBaseSig = baseSig;
      contrastBaseMenuEl.innerHTML = buildContrastBaseMenuHtml(
        baseKey,
        colors,
        colorNames
      );
      baseDropdown?.setValue(baseKey, false);
    }
    if (contrastBaseDot) {
      contrastBaseDot.style.background = Array.isArray(contrastScale.bgRgb)
        ? rgbToHex(contrastScale.bgRgb)
        : CONTRAST_BASES.light.hex;
    }
  };

  return {
    sync({
      mode,
      format,
      customCurve = {},
      contrastScale = {},
      colors = [],
      colorNames = [],
      shades = [],
      activeName = "",
      activeIndex = 0,
      canResetColor = false,
    }) {
      currentActiveIndex = activeIndex;
      modeSwitcher.setValue(mode, false);
      formatSwitcher.setValue(format, false);

      const isCustom = mode === "custom";
      const isContrast = mode === "contrast";
      customWrap?.classList.toggle("is-hidden", !isCustom);
      contrastWrap?.classList.toggle("is-hidden", !isContrast);

      if (resetBtn) {
        resetBtn.disabled =
          !canResetColor &&
          mode === DEFAULT_MODE &&
          format === DEFAULT_FORMAT &&
          CURVE_KEYS.every(
            (key) => Math.abs((customCurve[key] ?? 1) - 1) < 0.001
          ) &&
          isContrastScaleDefault(contrastScale);
      }

      for (const key of CURVE_KEYS) {
        const val = Number(customCurve[key] ?? 1);
        syncPillSliderControl(panelEl, "curve", key, { val }, val.toFixed(2));
      }

      const metric =
        contrastScale.metric === WCAG_METRIC ? WCAG_METRIC : DEFAULT_METRIC;
      currentMetric = metric;
      if (isContrast) {
        syncContrastControls(contrastScale, metric, colors, colorNames);
      }
      shadeStrip.sync(shades, activeName, isContrast, metric);
    },
    destroy() {
      scheduleCurveUpdate.cancel();
      scheduleContrastUpdate.cancel();
      customWrap?.removeEventListener("input", onCurveSliderInput);
      contrastWrap?.removeEventListener("input", onContrastSliderInput);
      resetBtn?.removeEventListener("click", onResetClick);
      shadeStrip.destroy();
      baseDropdown?.destroy();
      modeSwitcher.destroy();
      metricSwitcher.destroy();
      formatSwitcher.destroy();
      if (externalFormatEl) {
        externalFormatEl.innerHTML = "";
      }
      panelEl.innerHTML = "";
    },
  };
}
