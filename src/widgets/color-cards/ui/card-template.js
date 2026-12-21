/**
 * Palette Studio - Color Card HTML Template Provider
 * Builds and caches a local <template> element inside the color-cards widget.
 */

import { renderIcon } from "../../../shared/ui/icons/index.js";

const HLC_SLIDERS = [
  {
    key: "h",
    prop: "hue",
    label: "Hue",
    sliderClass: "slider-hue",
    valClass: "card-h-val",
    min: 0,
    max: 360,
    value: 0,
    initialText: "0°",
    decLabel: "Decrease Hue",
    incLabel: "Increase Hue",
    sliderLabel: "Hue slider",
  },
  {
    key: "l",
    prop: "lightness",
    label: "Lightness",
    rowClass: "row-lightness",
    trackClass: "lightness-track-wrap",
    sliderClass: "slider-lightness",
    valClass: "card-l-val",
    min: 0,
    max: 100,
    value: 50,
    initialText: "50%",
    decLabel: "Decrease Lightness",
    incLabel: "Increase Lightness",
    sliderLabel: "Lightness slider",
  },
  {
    key: "c",
    prop: "chroma",
    label: "Chroma",
    sliderClass: "slider-chroma",
    valClass: "card-c-val",
    min: 0,
    max: 380,
    value: 150,
    initialText: "0.150",
    decLabel: "Decrease Chroma",
    incLabel: "Increase Chroma",
    sliderLabel: "Chroma slider",
    hasGamutStatus: true,
  },
];

const renderSliderRow = (slider) => {
  const rowClass = slider.rowClass
    ? `card-slider-row ${slider.rowClass}`
    : "card-slider-row";
  const trackClass = slider.trackClass
    ? `slider-track-wrap ${slider.trackClass}`
    : "slider-track-wrap";
  const statusMarkup = slider.hasGamutStatus
    ? ' <span class="gamut-status"></span>'
    : "";

  return `
    <div class="${rowClass}">
      <div class="card-slider-header">
        <span>${slider.label}${statusMarkup}</span>
        <span class="parameter-value-wrap">
          <span
            class="scrub-target ${slider.valClass}"
            data-prop="${slider.prop}"
          >${slider.initialText}</span>
        </span>
      </div>
      <div class="slider-track-row">
        <button
          aria-label="${slider.decLabel}"
          class="parameter-nudge-btn"
          data-direction="-1"
          data-nudge="${slider.key}"
          type="button"
        >${renderIcon("chevron-left")}</button>
        <div class="${trackClass}">
          <input
            aria-label="${slider.sliderLabel}"
            class="card-slider-input ${slider.sliderClass}"
            max="${slider.max}"
            min="${slider.min}"
            name="card-slider-${slider.key}"
            step="1"
            type="range"
            value="${slider.value}"
          >
        </div>
        <button
          aria-label="${slider.incLabel}"
          class="parameter-nudge-btn"
          data-direction="1"
          data-nudge="${slider.key}"
          type="button"
        >${renderIcon("chevron-right")}</button>
      </div>
    </div>
  `;
};

const buildCardMarkup = () => `
  <article class="detail-card">
    <div class="detail-header">
      <div class="swatch-picker-wrap">
        <div aria-hidden="true" class="detail-dot print-proof-surface"></div>
        <span aria-live="polite" class="status-badge duplicate-warning" data-tone="critical" role="status"></span>
      </div>
      <div class="detail-title-row">
        <div class="role-field-group">
          <input
            aria-label="Color token role"
            class="color-role-input"
            maxlength="64"
            name="color-role"
            placeholder="Role Name"
            spellcheck="false"
            type="text"
          >
          <button
            aria-label="Edit color name"
            class="role-edit-btn"
            tabindex="-1"
            type="button"
          >
            ${renderIcon("pencil", { size: "sm" })}
          </button>
        </div>
        <div class="hex-field-group">
          <button
            aria-label="Copy HEX"
            class="swatch-copy-btn"
            type="button"
          >
            ${renderIcon("copy")}
          </button>
          <input
            aria-label="HEX color value"
            class="swatch-hex-input"
            data-feedback-target
            maxlength="16"
            name="color-hex"
            spellcheck="false"
            type="text"
          >
        </div>
      </div>
    </div>

    <section aria-label="Color metrics" class="card-analysis-section card-metrics-section" data-section-id="metrics">
      <div class="detail-data card-section-body">
        <div class="data-row row-oklch">
          <span class="data-key">OKLCH</span>
          <span class="data-val oklch"></span>
        </div>
        <div class="data-row row-cmyk">
          <span class="data-key">CMYK</span>
          <div class="data-value-group">
            <button aria-disabled="true" class="metric-inline-status is-hidden tac-badge" data-tone="safe" type="button"></button>
            <span class="data-val cmyk"></span>
          </div>
        </div>
        <div class="data-row row-pantone">
          <div class="dropdown-menu-container spot-catalog-dropdown" data-spot-catalog>
            <button
              aria-expanded="false"
              aria-haspopup="listbox"
              class="spot-catalog-trigger"
              title="Spot color catalog"
              type="button"
            >
              <span class="dropdown-label">Pantone C</span>
              ${renderIcon("chevron-down", { size: "xs" })}
            </button>
            <div class="dropdown-panel spot-catalog-menu" popover="auto" role="listbox">
              <button aria-selected="true" class="dropdown-option is-selected" data-val="coated" role="option" type="button">Pantone C</button>
              <button aria-selected="false" class="dropdown-option" data-val="uncoated" role="option" type="button">Pantone U</button>
              <button aria-selected="false" class="dropdown-option" data-val="ral" role="option" type="button">RAL Classic</button>
            </div>
          </div>
          <div class="data-value-group">
            <button aria-disabled="true" class="metric-inline-status is-hidden pantone-trust" data-tone="safe" type="button"></button>
            <span class="data-val pantone-code">—</span>
          </div>
        </div>
      </div>
    </section>

    <section class="card-analysis-section" data-section-id="accessible">
      <div class="card-analysis-header">
        <h3 class="card-analysis-title">Accessible Tokens</h3>
      </div>
      <div class="card-section-body">
        <div class="card-accessible swatch-edge-overlay"></div>
      </div>
    </section>

    <section class="card-analysis-section" data-section-id="tonal">
      <div class="card-analysis-header">
        <h3 class="card-analysis-title tonal-title">Adaptive Tonal Scale</h3>
      </div>
      <div class="card-section-body">
        <div class="card-tonal">
          <div class="shades-breakdown swatch-edge-overlay print-proof-surface"></div>
        </div>
      </div>
    </section>

    <section class="card-analysis-section card-sliders-section" data-section-id="sliders">
      <div class="card-sliders">
        ${HLC_SLIDERS.map(renderSliderRow).join("")}
      </div>
    </section>
  </article>
`;

let cachedTemplate = null;

/**
 * Clones and returns a fresh color card DOM element from the cached template.
 * @returns {HTMLElement}
 */
export const getCardTemplateNode = () => {
  if (!cachedTemplate) {
    cachedTemplate = document.createElement("template");
    cachedTemplate.innerHTML = buildCardMarkup().trim();
  }
  return cachedTemplate.content.firstElementChild.cloneNode(true);
};
