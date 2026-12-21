/**
 * Palette Studio v2.1 - Export Modal Component Orchestrator
 * Coordinates the Multi-Format Token & Code Export Hub dialog across all
 * categories defined in export-config.js (Web, Tokens, Mobile, Graphics,
 * and DataVis scales).
 */

import {
  generateExportCode,
  rgbToHex,
  store,
} from "../../../entities/palette/index.js";
import { renderCheckbox } from "../../../shared/ui/checkbox/index.js";
import { setupDialog } from "../../../shared/ui/dialog/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import {
  copyExportCode,
  copyExportSeed,
  downloadExportFile,
} from "./export-actions.js";
import { initExportTabs } from "./export-tabs.js";
import { buildExportModalMarkup } from "./export-template.js";

/**
 * Initializes the Export Modal dialog controller.
 * @returns {{ open: Function, close: Function, updateContent: Function, destroy: Function }|null}
 */
export const initExportModal = () => {
  const tpl = document.createElement("template");
  tpl.innerHTML = buildExportModalMarkup().trim();
  const exportModal = tpl.content.firstElementChild;
  if (!exportModal) {
    return null;
  }
  document.body.append(exportModal);

  const exportCodeWrap = exportModal.querySelector("#export-code-wrap");
  const exportCodeBox = exportModal.querySelector("#export-code-box");
  const exportWip = exportModal.querySelector("#export-wip");
  const exportColorsSection = exportModal.querySelector(
    "#export-colors-section"
  );
  const exportColorsList = exportModal.querySelector("#export-colors-list");
  const exportFormatsSection = exportModal.querySelector(
    "#export-formats-section"
  );
  const exportFormatSwitcherEl = exportModal.querySelector(
    "#export-format-switcher"
  );
  const exportSemanticSection = exportModal.querySelector(
    "#export-semantic-section"
  );
  const exportSemanticToggle = exportModal.querySelector(
    "#export-semantic-toggle"
  );
  const btnCloseExport = exportModal.querySelector("#btn-close-modal");
  const btnCopyExport = exportModal.querySelector("#btn-copy-code");
  const btnDownloadExport = exportModal.querySelector("#btn-download-file");
  const exportSeedValue = exportModal.querySelector("#export-seed-value");
  const btnCopyExportSeed = exportModal.querySelector("#btn-copy-export-seed");

  const abortController = new AbortController();
  const { signal } = abortController;
  let currentCode = "";
  let activeColorFormat = "oklch";
  const colorPrefs = new Map();

  const ensureColorPref = (idx) => {
    if (!colorPrefs.has(idx)) {
      colorPrefs.set(idx, { enabled: true, scale: true, accessible: false });
    }
    return colorPrefs.get(idx);
  };

  const renderColorOptionsList = (colors, colorNames) => {
    if (!exportColorsList) {
      return;
    }
    const rows = colors.map((rgb, i) => {
      const pref = ensureColorPref(i);
      const name = colorNames[i] || `Color ${i + 1}`;
      const hex = rgbToHex(rgb);
      const colorCheck = renderCheckbox({
        label: name,
        checked: pref.enabled,
        className: "export-color-check",
        prefixHtml: `<span aria-hidden="true" class="export-color-dot" style="--swatch-dot: ${hex}"></span>`,
        attrs: `data-color-idx="${i}" data-color-field="enabled"`,
      });
      const scaleCheck = renderCheckbox({
        checked: pref.scale,
        disabled: !pref.enabled,
        ariaLabel: `Include tonal scale for ${name}`,
        attrs: `data-color-idx="${i}" data-color-field="scale"`,
      });
      const a11yCheck = renderCheckbox({
        checked: pref.accessible,
        disabled: !pref.enabled,
        ariaLabel: `Include accessible tokens for ${name}`,
        attrs: `data-color-idx="${i}" data-color-field="accessible"`,
      });
      return `
        <div class="export-color-row">
          ${colorCheck}
          <div class="export-color-toggles">
            ${scaleCheck}
            ${a11yCheck}
          </div>
        </div>
      `;
    });
    exportColorsList.innerHTML = rows.join("");
  };

  const filterPaletteForExport = (colors, colorNames) => {
    const filteredColors = [];
    const filteredNames = [];
    const colorOptions = [];
    for (let i = 0; i < colors.length; i += 1) {
      const pref = ensureColorPref(i);
      if (!pref.enabled) {
        continue;
      }
      filteredColors.push(colors[i]);
      filteredNames.push(colorNames[i] || `Color ${i + 1}`);
      colorOptions.push({
        includeScale: pref.scale,
        includeAccessible: pref.accessible,
      });
    }
    return { filteredColors, filteredNames, colorOptions };
  };

  const dialog = setupDialog(exportModal, {
    onOpen: () => {
      btnCopyExport?.focus();
    },
  });

  const tabsController = initExportTabs(exportModal, {
    onTabChange: () => updateExportContent(),
  });

  const formatSwitcher = exportFormatSwitcherEl
    ? setupSlideSwitcher(exportFormatSwitcherEl, {
        defaultValue: activeColorFormat,
        ariaLabel: "Color format",
        role: "radiogroup",
        onChange: (val) => {
          if (val) {
            activeColorFormat = val;
            updateExportContent();
          }
        },
      })
    : null;

  const getExportContext = () => ({
    state: store.getState(),
    activeTab: tabsController.getActiveTab(),
    options: tabsController.getOptions(),
  });

  const updateExportContent = () => {
    const state = store.getState();
    tabsController.syncContext(state.settings?.contextOfUse);
    const { activeTab, options } = getExportContext();
    const isWip = activeTab === "brandbook";

    if (exportSeedValue) {
      exportSeedValue.value = state.settings?.seed ?? "";
    }
    exportCodeWrap?.classList.toggle("is-hidden", isWip);
    exportWip?.classList.toggle("is-hidden", !isWip);
    exportFormatsSection?.classList.toggle("is-hidden", activeTab !== "css");
    exportSemanticSection?.classList.toggle(
      "is-hidden",
      state.settings?.contextOfUse !== "digital"
    );
    if (btnCopyExport) {
      btnCopyExport.disabled = isWip;
    }
    if (btnDownloadExport) {
      btnDownloadExport.disabled = isWip;
    }

    renderColorOptionsList(state.colors, state.colorNames);

    if (isWip) {
      currentCode = "";
      return;
    }

    const { filteredColors, filteredNames, colorOptions } =
      filterPaletteForExport(state.colors, state.colorNames);

    const code = generateExportCode(activeTab, {
      colors: filteredColors,
      colorNames: filteredNames,
      colorOptions,
      settings: state.settings,
      semanticColors: state.semanticColors,
      includeSemantic: exportSemanticToggle?.checked ?? true,
      colorFormat: activeColorFormat,
      datavisFormat: options.datavisFormat,
      tailwindVersion: options.tailwindVersion,
    });

    currentCode = code;
    if (exportCodeBox) {
      exportCodeBox.value = code;
    }
  };

  const open = (tab) => {
    if (tab) {
      tabsController.setActiveTab(tab);
    }
    updateExportContent();
    dialog?.open();
  };

  const close = () => {
    dialog?.close();
  };

  btnCloseExport?.addEventListener("click", close, { signal });

  btnCopyExport?.addEventListener(
    "click",
    async () => {
      await copyExportCode(currentCode);
    },
    { signal }
  );

  btnDownloadExport?.addEventListener(
    "click",
    () => {
      const { state, activeTab, options } = getExportContext();
      downloadExportFile({
        tab: activeTab,
        format: options.rawFormat,
        code: currentCode,
        colors: state.colors,
        colorNames: state.colorNames,
        datavisFormat: options.datavisFormat,
      });
    },
    { signal }
  );

  btnCopyExportSeed?.addEventListener(
    "click",
    async () => {
      await copyExportSeed(exportSeedValue?.value ?? "");
    },
    { signal }
  );

  exportColorsList?.addEventListener(
    "change",
    (e) => {
      const { target } = e;
      if (!(target instanceof HTMLInputElement)) {
        return;
      }
      const idx = Number(target.dataset.colorIdx);
      const field = target.dataset.colorField;
      if (!(Number.isInteger(idx) && field)) {
        return;
      }
      const pref = ensureColorPref(idx);
      pref[field] = target.checked;
      updateExportContent();
    },
    { signal }
  );

  exportColorsSection?.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest?.("[data-toggle-col]");
      if (!btn) {
        return;
      }
      const field = btn.dataset.toggleCol;
      const count = store.getState().colors.length;
      if (!field || count === 0) {
        return;
      }
      const prefs = Array.from({ length: count }, (_, i) => ensureColorPref(i));
      const allOn = prefs.every((p) => p[field]);
      const next = !allOn;
      for (const pref of prefs) {
        pref[field] = next;
      }
      updateExportContent();
    },
    { signal }
  );

  exportSemanticToggle?.addEventListener(
    "change",
    () => {
      updateExportContent();
    },
    { signal }
  );

  return {
    open,
    close,
    updateContent: updateExportContent,
    destroy() {
      abortController.abort();
      formatSwitcher?.destroy();
      tabsController.destroy();
      dialog?.destroy();
      exportModal.remove();
    },
  };
};
