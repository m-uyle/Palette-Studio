/**
 * Palette Studio v2.1 - Export Modal Markup Template
 * Builds the static HTML structure for the Export Hub dialog from export-config.js.
 */

import { renderCheckbox } from "../../../shared/ui/checkbox/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { EXPORT_SUBTAB_GROUPS, EXPORT_TABS } from "./export-config.js";

const renderTabButton = ({ className, dataAttr, value, label, isActive }) =>
  `<button aria-selected="${isActive}" class="${className} slide-option${isActive ? " is-active" : ""}" ${dataAttr}="${value}" data-val="${value}" role="tab" tabindex="${isActive ? "0" : "-1"}" type="button">${label}</button>`;

const renderExportSubtabGroup = (group, index) => {
  const hiddenClass = index === 0 ? "" : " is-hidden";
  const optionsHtml = group.options
    .map((opt, optIdx) =>
      renderTabButton({
        className: "modal-subtab",
        dataAttr: "data-subfmt",
        value: opt.value,
        label: opt.label,
        isActive: optIdx === 0,
      })
    )
    .join("");

  return `
    <div aria-label="${group.ariaLabel}" class="slide-switcher slide-switcher--lg modal-subtabs${hiddenClass}" data-subtabs-for="${group.forTab}" role="tablist">
      ${optionsHtml}
    </div>
  `;
};

/**
 * Builds the Export Hub `<dialog>` HTML markup string.
 * @returns {string}
 */
export const buildExportModalMarkup = () => `
  <dialog aria-label="Export Design Tokens & Code" class="modal-dialog" id="export-modal">
    <div class="export-modal-frame">
      <div class="export-modal-layout">
        <div class="modal-window export-modal-window folder-tabs-shell" data-active-edge="start">
          <div class="folder-tabs-bar">
            <div aria-label="Export category tabs" class="folder-tabs modal-tabs" role="tablist">
              ${EXPORT_TABS.map((tab, index) =>
                renderTabButton({
                  className: "modal-tab",
                  dataAttr: "data-tab",
                  value: tab.id,
                  label: tab.label,
                  isActive: index === 0,
                })
              ).join("")}
            </div>
          </div>
          <div class="folder-tabs-panel export-modal-panel">
            <div class="modal-body">
              ${EXPORT_SUBTAB_GROUPS.map(renderExportSubtabGroup).join("")}
              <div class="export-code-wrap" id="export-code-wrap">
                <textarea aria-label="Exported code" class="code-view" id="export-code-box" readonly spellcheck="false"></textarea>
              </div>
              <div class="export-wip is-hidden" id="export-wip" role="status">WIP</div>
            </div>
            <div class="modal-footer">
              <div class="ui-flex-row-sm">
                <button class="action-btn" id="btn-download-file" type="button">Download File</button>
                <button class="action-btn action-btn-primary" id="btn-copy-code" type="button">Copy Code</button>
              </div>
            </div>
          </div>
        </div>
        <div class="export-side-col">
          <div class="export-side-header">
            <button aria-label="Close export dialog" class="action-btn action-btn-icon export-modal-close" id="btn-close-modal" type="button">
              ${renderIcon("close")}
            </button>
          </div>
          <aside aria-label="Export options" class="export-options-window" id="export-options-window">
            <div class="export-options-section" id="export-formats-section">
              <div aria-label="Color format" class="slide-switcher slide-switcher--lg export-format-switcher" data-tooltip="Color format" id="export-format-switcher" role="radiogroup">
                <button aria-checked="true" class="slide-option is-selected" data-val="oklch" role="radio" tabindex="0" type="button">OKLCH</button>
                <button aria-checked="false" class="slide-option" data-val="hex" role="radio" tabindex="-1" type="button">HEX</button>
                <button aria-checked="false" class="slide-option" data-val="p3" role="radio" tabindex="-1" type="button">P3</button>
              </div>
            </div>
            <div class="export-options-section export-options-colors-section" id="export-colors-section">
              <div class="export-options-head-row">
                <button class="export-col-toggle export-col-toggle-title" data-toggle-col="enabled" title="Toggle all colors" type="button">Tokens</button>
                <div class="export-options-cols">
                  <button class="export-col-toggle" data-toggle-col="scale" title="Toggle all tonal scales" type="button">Scale</button>
                  <button class="export-col-toggle" data-toggle-col="accessible" title="Toggle all accessible tokens" type="button">A11y</button>
                </div>
              </div>
              <div class="export-colors-list" id="export-colors-list"></div>
            </div>
            <div class="export-options-section is-hidden" id="export-semantic-section">
              <div class="export-options-head-row">
                <span class="export-options-heading">UI / Digital</span>
              </div>
              <div class="export-semantic-row">
                ${renderCheckbox({
                  label: "Semantic Colors",
                  checked: true,
                  attrs: 'id="export-semantic-toggle"',
                })}
              </div>
            </div>
          </aside>
          <div class="export-seed-window">
            <div class="export-seed-pill">
              <label class="export-seed-label" for="export-seed-value">Seed</label>
              <input
                aria-label="Palette seed"
                autocomplete="off"
                class="modal-seed-input"
                id="export-seed-value"
                readonly
                spellcheck="false"
                type="text"
              >
              <button
                aria-label="Copy Seed"
                class="action-btn action-btn-xs action-btn-icon export-seed-copy"
                id="btn-copy-export-seed"
                type="button"
              >
                ${renderIcon("copy")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </dialog>
`;
