/**
 * Palette Studio v2.1 - Export Modal Markup Template
 * Builds the static HTML structure for the Export Hub dialog from export-config.js.
 */

import { renderIcon } from "../../../shared/ui/icons/index.js";
import {
  EXPORT_SUBTAB_GROUPS,
  EXPORT_TABS,
  EXPORT_THEMES,
} from "./export-config.js";

const renderTabButton = ({ className, dataAttr, value, label, isActive }) =>
  `<button aria-selected="${isActive}" class="${className} slide-option${isActive ? " is-active" : ""}" ${dataAttr}="${value}" data-val="${value}" role="tab" tabindex="${isActive ? "0" : "-1"}" type="button">${label}</button>`;

const renderExportTheme = (theme) => `
  <label class="export-checkbox-label">
    <input checked data-theme="${theme.key}" name="export-theme-${theme.key}" type="checkbox">
    <span>${theme.label}</span>
  </label>
`;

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
    <div aria-label="${group.ariaLabel}" class="modal-subtabs${hiddenClass}" data-subtabs-for="${group.forTab}" role="tablist">
      ${optionsHtml}
    </div>
  `;
};

/**
 * Builds the Export Hub `<dialog>` HTML markup string.
 * @returns {string}
 */
export const buildExportModalMarkup = () => `
  <dialog aria-labelledby="export-title" class="modal-dialog" id="export-modal">
    <div class="modal-window">
      <div class="modal-header">
        <h3 id="export-title">Export Design Tokens & Code</h3>
        <button aria-label="Close export dialog" class="action-btn action-btn-icon" id="btn-close-modal" type="button">
          ${renderIcon("close")}
        </button>
      </div>
      <div aria-label="Export category tabs" class="modal-tabs" role="tablist">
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
      <div class="modal-body">
        <div class="export-theme-selection" id="export-theme-selection">
          <span class="export-theme-label">Include Themes:</span>
          ${EXPORT_THEMES.map(renderExportTheme).join("")}
        </div>
        ${EXPORT_SUBTAB_GROUPS.map(renderExportSubtabGroup).join("")}
        <textarea aria-label="Exported code" class="code-view" id="export-code-box" readonly spellcheck="false"></textarea>
        <iframe class="brandbook-preview is-hidden" id="brandbook-preview-frame" sandbox="allow-scripts allow-modals" title="Brandbook preview"></iframe>
      </div>
      <div class="modal-footer">
        <div class="modal-seed-control">
          <label class="ui-text-secondary-sm" for="export-seed-value">Seed</label>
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
            class="action-btn action-btn-sm action-btn-icon"
            id="btn-copy-export-seed"
            type="button"
          >
            ${renderIcon("copy")}
          </button>
        </div>
        <div class="ui-flex-row-sm">
          <button class="action-btn is-hidden" id="btn-print-brandbook" type="button">Print / Save PDF</button>
          <button class="action-btn" id="btn-download-file" type="button">Download File</button>
          <button class="action-btn action-btn-brand" id="btn-copy-code" type="button">Copy Code</button>
        </div>
      </div>
    </div>
  </dialog>
`;
