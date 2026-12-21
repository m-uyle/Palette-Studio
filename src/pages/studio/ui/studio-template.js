/**
 * Palette Studio - Studio Page HTML Template
 * Builds the main app-shell layout, proportional bars header, stage tabs/panes,
 * and the right-hand swatch details & I/O panel.
 */

import { renderIcon } from "../../../shared/ui/icons/index.js";

const SWATCH_BOARD_COLUMNS = [
  { cls: "swatch-col-swatch", label: "" },
  { cls: "swatch-col-name", label: "Color" },
  { cls: "swatch-col-hex", label: "HEX" },
  { cls: "swatch-col-oklch", label: "OKLCH" },
  { cls: "swatch-col-cmyk", label: "CMYK" },
  { cls: "swatch-col-pantone", label: "Pantone" },
  { cls: "swatch-col-scale", label: "Scale" },
];

const renderSwatchBoardHeader = () => `
  <div class="swatch-board-header" aria-hidden="true">
    ${SWATCH_BOARD_COLUMNS.map(
      ({ cls, label }) => `<span class="${cls}">${label}</span>`
    ).join("")}
  </div>
`;

const STAGE_VIEWS = [
  {
    view: "cards",
    label: "Swatches",
    tabId: "tab-btn-cards",
    paneId: "pane-color-cards",
    paneClass: "view-pane-cards",
    inner: `
      <div class="swatch-board-stage">
        ${renderSwatchBoardHeader()}
        <div aria-label="Palette swatches" class="swatch-board" id="swatch-board" role="list"></div>
      </div>
    `.trim(),
  },
  {
    view: "preview",
    label: "Preview",
    tabId: "tab-btn-preview",
    paneId: "pane-live-preview",
    paneClass: "view-pane-preview",
    inner: '<div class="live-preview-stage" id="live-preview"></div>',
  },
  {
    view: "gamut",
    label: "Tonal Scale",
    tabId: "tab-btn-gamut",
    paneId: "pane-gamut-curves",
    paneClass: "view-pane-gamut",
    inner: '<div class="gamut-curves-stage" id="gamut-curves"></div>',
  },
  {
    view: "gradients",
    label: "Gradients",
    tabId: "tab-btn-gradients",
    paneId: "pane-brand-gradients",
    paneClass: "view-pane-gradients",
    inner:
      '<div class="brand-gradients-stage"><div aria-label="Gradient interpolation space" class="slide-switcher slide-switcher--lg gradients-space-switcher" id="gradients-space-switcher" role="radiogroup"></div><section aria-label="Brand Gradients" class="stage-gradients-groups" id="brand-gradients-grid"></section></div>',
  },
  {
    view: "matrix",
    label: "Contrast",
    tabId: "tab-btn-matrix",
    paneId: "pane-contrast-matrix",
    paneClass: "view-pane-matrix",
    inner:
      '<div class="stage-matrix-stage"><div class="contrast-matrix" id="contrast-matrix"></div></div>',
  },
  {
    view: "semantic",
    label: "Semantic",
    tabId: "tab-btn-semantic",
    paneId: "pane-semantic-colors",
    paneClass: "view-pane-semantic",
    hidden: true,
    inner:
      '<section aria-label="Semantic Colors" aria-live="polite" class="semantic-colors-grid" id="semantic-colors"></section>',
  },
  {
    view: "datavis",
    label: "Data Scales",
    tabId: "tab-btn-datavis",
    paneId: "pane-datavis-scales",
    paneClass: "view-pane-datavis",
    hidden: true,
    inner:
      '<div class="datavis-scales-grid" id="datavis-scales-container"></div>',
  },
];

const renderStageTab = (item, index) => {
  const isFirst = index === 0;
  const classes = [
    "slide-option",
    isFirst ? "is-selected" : "",
    item.hidden ? "is-hidden" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <button
      aria-controls="${item.paneId}"
      aria-selected="${isFirst}"
      class="${classes}"
      data-view="${item.view}"
      id="${item.tabId}"
      role="tab"
      tabindex="${isFirst ? "0" : "-1"}"
      type="button"
    >
      ${item.label}
    </button>
  `;
};

const renderStagePane = (item, index) => {
  const hiddenAttr = index === 0 ? "" : " hidden";
  return `
    <div
      aria-labelledby="${item.tabId}"
      class="stage-view-pane ${item.paneClass}"${hiddenAttr}
      id="${item.paneId}"
      role="tabpanel"
    >
      ${item.inner}
    </div>
  `;
};

const stageTemplate = `
  <header class="studio-hero-header">
    <div class="palette-bars-row">
      <section
        aria-label="Palette proportional bars"
        aria-live="polite"
        class="palette-bars"
        id="palette-bars"
      ></section>
      <div
        aria-label="Semantic colors"
        class="palette-bars-semantic is-hidden"
        id="palette-bars-semantic"
        role="group"
      ></div>
      <button
        aria-label="Add color to palette"
        class="action-btn action-btn-primary action-btn-icon palette-bars-add-btn"
        id="btn-swatch-board-add"
        title="Add color to palette"
        type="button"
      >${renderIcon("plus")}</button>
    </div>
  </header>

  <section
    aria-label="Palette and Active Views"
    class="palette-section"
    id="palette-section"
  >
    <div class="studio-stage-grid view-preview" id="studio-stage-grid">
      <div class="stage-center-col folder-tabs-shell" data-active-edge="start">
        <nav aria-label="Main View Mode" class="studio-view-switcher-bar folder-tabs-bar">
          <div class="slide-switcher folder-tabs studio-view-switcher" role="tablist">
            ${STAGE_VIEWS.map(renderStageTab).join("")}
          </div>
        </nav>
        <div class="stage-hero-panel folder-tabs-panel" id="stage-hero-panel">
          <div class="stage-hero-body">
            ${STAGE_VIEWS.map(renderStagePane).join("")}
          </div>
        </div>
      </div>

      <div class="stage-cards-panel" id="stage-cards-panel">
        <div class="palette-details" id="palette"></div>
        <footer class="cards-io-panel" id="cards-io-panel">
          <button
            class="action-btn action-btn-primary cards-io-export"
            id="btn-export-hub"
            type="button"
          >
            Export
          </button>
        </footer>
      </div>
    </div>
  </section>
`.trim();

export const studioTemplate = `
<main class="app-shell">
  <div class="studio-layout">
    <aside aria-label="Generator Controls" class="control-rail"></aside>
    <section aria-label="Palette workspace" class="studio-main">
${stageTemplate}
    </section>
  </div>
</main>
`.trim();
