/**
 * Palette Studio v2.0 - Sidebar HTML Template Builder
 * Renders the static bento control rail markup (System/Colorimetry cards,
 * History/Saved tabs, and footer actions).
 */

import { esc } from "../../../shared/lib/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import {
  CONTEXT_OPTIONS,
  HARMONY_OPTIONS,
  POLAR_SLIDERS,
  VIEW_INSPECTOR_SECTIONS,
} from "../model/sidebar-config.js";

const SAVE_ICON_STROKE_WIDTH = 2.2;

const LOCK_ICONS = `${renderIcon("lock-open", { className: "lock-open-icon" })}${renderIcon("lock-closed", { className: "lock-closed-icon is-hidden" })}`;

const renderLockButton = ({ param, label, title }) => `
  <button
    aria-label="${esc(label)}"
    aria-pressed="false"
    class="param-lock rail-lock-btn"
    data-generation-lock="${esc(param)}"
    title="${esc(title)}"
    type="button"
  >
    ${LOCK_ICONS}
  </button>
`;

const renderDropdown = ({ target, ariaLabel, options }) => {
  const optionsHtml = options
    .map((label, idx) => {
      const selected = idx === 0;
      const cls = selected ? "dropdown-option is-selected" : "dropdown-option";
      return `<button aria-selected="${selected}" class="${cls}" data-val="${idx}" role="option" type="button">${esc(label)}</button>`;
    })
    .join("");

  return `
    <div class="dropdown-menu-container" data-target="${esc(target)}">
      <button
        aria-expanded="false"
        aria-haspopup="listbox"
        class="dropdown-trigger"
        type="button"
      >
        <span class="dropdown-label">${esc(options[0])}</span>
        ${renderIcon("chevron-down", { className: "dropdown-chevron" })}
      </button>
      <div
        aria-label="${esc(ariaLabel)}"
        class="dropdown-panel"
        popover="auto"
        role="listbox"
      >
        ${optionsHtml}
      </div>
    </div>
  `;
};

const renderPolarSlider = (slider) => `
  <div class="rail-group has-lock" data-param="${esc(slider.param)}">
    ${renderLockButton({
      param: slider.param,
      label: slider.lockLabel,
      title: slider.lockTitle,
    })}
    <div class="polar-slider" data-polar-state="center">
      <span aria-hidden="true" class="polar-slider-track">
        <span class="polar-slider-fill"></span>
      </span>
      <span class="polar-slider-poles">
        <span class="polar-slider-pole">
          <button
            aria-label="${esc(slider.minAriaLabel)}"
            class="polar-slider-nudge"
            data-polar-dir="-1"
            type="button"
          >${renderIcon("chevron-left", { size: "sm" })}</button>
          <span>${esc(slider.minLabel)}</span>
        </span>
        <span class="scrub-target polar-slider-val" id="${esc(slider.valId)}">Balance</span>
        <span class="polar-slider-pole">
          <span>${esc(slider.maxLabel)}</span>
          <button
            aria-label="${esc(slider.maxAriaLabel)}"
            class="polar-slider-nudge"
            data-polar-dir="1"
            type="button"
          >${renderIcon("chevron-right", { size: "sm" })}</button>
        </span>
      </span>
      <input
        aria-label="${esc(slider.inputAriaLabel)}"
        class="polar-slider-input"
        id="${esc(slider.inputId)}"
        max="100"
        min="-100"
        step="1"
        type="range"
        value="0"
      >
    </div>
  </div>
`;

const renderViewMenuItem = (item, index) => {
  const isFirst = index === 0;
  return `
    <button
      aria-checked="${isFirst}"
      class="dropdown-option view-inspector-item${isFirst ? " is-selected" : ""}"
      data-val="${esc(item.val)}"
      role="menuitemradio"
      type="button"
    >
      <span class="view-item-text">${esc(item.label)}</span>
    </button>
  `;
};

const renderViewInspectorSection = (section) => `
  <div class="view-inspector-section" role="none">
    <div class="view-inspector-section-label" role="presentation">
      ${esc(section.label)}
    </div>
    <div class="view-inspector-group" data-target="${esc(section.target)}">
      ${section.items.map(renderViewMenuItem).join("")}
    </div>
  </div>
`;

const buildViewInspectorMarkup = () => `
  <div class="view-inspector-dropdown" id="view-inspector-dropdown">
    <button
      aria-expanded="false"
      aria-haspopup="menu"
      aria-label="View options"
      class="action-btn view-inspector-trigger"
      id="btn-view-inspector"
      type="button"
    >
      <span class="view-inspector-prefix">View</span>
      <span class="view-inspector-label" id="view-inspector-label">Normal, Display P3</span>
      ${renderIcon("chevron-down", { className: "view-inspector-chevron" })}
    </button>
    <div
      class="dropdown-panel view-inspector-menu"
      id="view-inspector-menu"
      popover="auto"
      role="menu"
    >
      ${VIEW_INSPECTOR_SECTIONS.map(renderViewInspectorSection).join('<hr class="view-inspector-divider">')}
    </div>
  </div>
`;

const renderControlSection = (label, bodyHtml) => `
  <details class="rail-controls-section" open>
    <summary class="rail-controls-section-summary">
      <span class="rail-controls-section-label">${esc(label)}</span>
      ${renderIcon("chevron-down", { className: "rail-toggle-arrow" })}
    </summary>
    <div class="rail-controls-section-body">
      ${bodyHtml}
    </div>
  </details>
`;

const renderHelpControl = ({ id, label, text }) => `
  <div class="rail-help-anchor">
    <button
      aria-expanded="false"
      aria-label="Explain ${esc(label)}"
      class="action-btn action-btn-icon rail-help-btn"
      data-help-trigger="${esc(id)}"
      type="button"
    >?</button>
    <div
      class="dropdown-panel rail-help-panel"
      data-help-panel="${esc(id)}"
      popover="auto"
      role="note"
    >
      <div class="rail-help-title">${esc(label)}</div>
      <p class="rail-help-text">${esc(text)}</p>
    </div>
  </div>
`;

const buildControlsCard = () => `
  <div class="rail-card rail-card-controls rail-card-standalone">
    <div class="rail-gen-cta-row rail-gen-top-row">
      <button
        aria-label="Generate New Palette"
        class="action-btn action-btn-primary rail-generate-btn"
        id="generate-random-button"
        type="button"
      >
        Generate
      </button>
      <button
        aria-label="Improve Harmony"
        class="action-btn action-btn-icon rail-harmony-btn"
        id="improve-palette-button"
        title="Improve Harmony"
        type="button"
      >
        ${renderIcon("sparkle")}
      </button>
    </div>

    <div class="rail-card-body">
      <div class="rail-controls-stack">
        ${renderControlSection(
          "System",
          `
            <div class="rail-group has-help">
              ${renderDropdown({
                target: "context-of-use",
                ariaLabel: "Context of Use",
                options: CONTEXT_OPTIONS,
              })}
              ${renderHelpControl({
                id: "context",
                label: "Context Preset",
                text: "Tunes palette scoring weights and unlocks context tools: UI / Digital adds Semantic colors, Data Visualization adds Data Scales, Print optimizes for CMYK ink limits.",
              })}
            </div>

            <div class="rail-group has-help">
              <div
                aria-label="Studio Theme Mode"
                class="theme-mode-switch rail-theme-switch"
                id="theme-mode-switch"
                role="radiogroup"
              >
                <button
                  aria-checked="true"
                  class="theme-switch-btn is-active"
                  data-theme-val="light"
                  id="theme-btn-light"
                  role="radio"
                  type="button"
                >
                  <span>Light Theme</span>
                </button>
                <button
                  aria-checked="false"
                  class="theme-switch-btn"
                  data-theme-val="dark"
                  id="theme-btn-dark"
                  role="radio"
                  type="button"
                >
                  <span>Dark Theme</span>
                </button>
              </div>
              ${renderHelpControl({
                id: "theme",
                label: "Theme Surface",
                text: "Switches the studio UI between Light and Dark mode AND shifts palette generation lightness so neutrals and accents match light or dark surfaces.",
              })}
            </div>

            <div class="rail-group has-help">
              <div
                aria-label="Role assignment system"
                class="slide-switcher"
                data-target="role-system"
                role="tablist"
              >
                <button aria-selected="true" class="slide-option is-selected" data-val="free" role="tab" tabindex="0" type="button">Free Roles</button>
                <button aria-selected="false" class="slide-option" data-val="brand" role="tab" tabindex="-1" type="button">Brand Roles</button>
              </div>
              ${renderHelpControl({
                id: "roles",
                label: "Role System",
                text: "Brand Roles assigns semantic hierarchy (Primary, Secondary, Accent, Neutral) with dedicated contrast/lightness rules. Free Roles treats all swatches equally.",
              })}
            </div>

            <div class="rail-group has-help">
              <div class="rail-view-slot">${buildViewInspectorMarkup()}</div>
              ${renderHelpControl({
                id: "view",
                label: "View & Gamut",
                text: "Simulates CMYK print proofing, monochrome luminance, or color vision deficiency (Protanopia, Deuteranopia, Tritanopia), and switches gamut mapping between Display P3 and sRGB.",
              })}
            </div>
          `
        )}

        ${renderControlSection(
          "Colorimetry",
          `
            <div class="rail-group has-lock">
              ${renderLockButton({
                param: "harmony",
                label: "Lock Harmony during Generate",
                title: "Lock Harmony",
              })}
              ${renderDropdown({
                target: "harmony-mode",
                ariaLabel: "Harmony mode",
                options: HARMONY_OPTIONS,
              })}
            </div>
            ${POLAR_SLIDERS.map(renderPolarSlider).join("")}
          `
        )}
      </div>
    </div>
  </div>
`;

const buildHistoryCard = () => `
  <div class="folder-tabs-shell rail-card-shell" data-active-edge="start">
    <div class="folder-tabs-bar">
      <div
        aria-label="History and Library"
        class="slide-switcher folder-tabs rail-card-tabs"
        id="rail-history-tabs"
        role="tablist"
      >
        <button
          aria-controls="rail-pane-history"
          aria-selected="true"
          class="slide-option is-selected"
          data-val="history"
          id="rail-tab-history"
          role="tab"
          tabindex="0"
          type="button"
        >
          History
        </button>
        <button
          aria-controls="rail-pane-saved"
          aria-selected="false"
          class="slide-option"
          data-val="saved"
          id="rail-tab-saved"
          role="tab"
          tabindex="-1"
          type="button"
        >
          Saved
        </button>
      </div>
    </div>

    <div class="rail-card rail-card-history folder-tabs-panel">
      <div class="rail-card-body">
        <div
          aria-labelledby="rail-tab-history"
          class="rail-tab-pane is-active"
          data-rail-pane="history"
          id="rail-pane-history"
          role="tabpanel"
        >
          <section
            aria-label="Palette History"
            class="history-list"
            id="history-list"
          ></section>
        </div>

        <div
          aria-labelledby="rail-tab-saved"
          class="rail-tab-pane"
          data-rail-pane="saved"
          id="rail-pane-saved"
          role="tabpanel"
        >
          <div class="saved-header-row">
            <div class="saved-input-capsule">
              <input
                aria-label="Palette name to save"
                class="saved-name-input"
                id="input-save-palette-name"
                placeholder="Name this palette..."
                type="text"
              >
              <button
                aria-label="Save current palette"
                class="saved-add-btn"
                id="btn-save-current-palette"
                title="Save current palette"
                type="button"
              >
                ${renderIcon("plus", { size: "lg", strokeWidth: SAVE_ICON_STROKE_WIDTH })}
              </button>
            </div>
            <div class="saved-footer-actions">
              <button
                aria-label="Export library to JSON"
                class="saved-footer-icon-btn"
                id="btn-export-library-json"
                title="Export library (JSON)"
                type="button"
              >
                ${renderIcon("download")}
              </button>
              <button
                aria-label="Import library from JSON"
                class="saved-footer-icon-btn"
                id="btn-import-library-json"
                title="Import library (JSON)"
                type="button"
              >
                ${renderIcon("upload")}
              </button>
              <input
                accept=".json,application/json"
                aria-label="Import library from JSON file"
                class="is-hidden"
                id="input-import-library-json"
                tabindex="-1"
                type="file"
              >
            </div>
          </div>
          <section
            aria-label="Saved Palettes"
            class="saved-palettes-list"
            id="saved-palettes-list"
          ></section>
        </div>
      </div>

      <div class="rail-card-footer rail-history-footer">
        <div class="rail-footer-group">
          <button
            aria-label="Reset Palette & Settings to Defaults"
            class="action-btn action-btn-icon rail-reset-btn"
            id="btn-reset-all"
            title="Reset all"
            type="button"
          >
            ${renderIcon("reset")}
          </button>
          <button
            aria-label="Clear history"
            class="action-btn action-btn-icon rail-clear-history-btn"
            id="btn-clear-history"
            title="Clear history"
            type="button"
          >
            ${renderIcon("trash")}
          </button>
        </div>
        <div class="toolbar-capsule rail-undo-capsule">
          <button
            aria-label="Undo"
            class="action-btn action-btn-icon"
            disabled
            id="btn-undo"
            title="Undo"
            type="button"
          >
            ${renderIcon("undo")}
          </button>
          <button
            aria-label="Redo"
            class="action-btn action-btn-icon"
            disabled
            id="btn-redo"
            title="Redo"
            type="button"
          >
            ${renderIcon("redo")}
          </button>
        </div>
      </div>
    </div>
  </div>
`;

/**
 * Builds the complete HTML markup for the sidebar control rail.
 * @returns {string}
 */
export const buildSidebarMarkup = () =>
  `${buildControlsCard()}${buildHistoryCard()}`.trim();
