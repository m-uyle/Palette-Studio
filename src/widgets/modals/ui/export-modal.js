/**
 * Palette Studio v2.1 - Export Modal Component Orchestrator
 * Coordinates the Multi-Format Token & Code Export Hub dialog across all
 * categories defined in export-config.js (Web, Tokens, Mobile, Graphics,
 * Brandbook HTML preview/print, and DataVis scales).
 */

import { generateExportCode, store } from "../../../entities/palette/index.js";
import { setupDialog } from "../../../shared/ui/dialog/index.js";
import {
  copyExportCode,
  copyExportSeed,
  downloadExportFile,
  printBrandbookFrame,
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

  const exportCodeBox = exportModal.querySelector("#export-code-box");
  const brandbookFrame = exportModal.querySelector("#brandbook-preview-frame");
  const btnCloseExport = exportModal.querySelector("#btn-close-modal");
  const btnCopyExport = exportModal.querySelector("#btn-copy-code");
  const btnDownloadExport = exportModal.querySelector("#btn-download-file");
  const btnPrintBrandbook = exportModal.querySelector("#btn-print-brandbook");
  const exportSeedValue = exportModal.querySelector("#export-seed-value");
  const btnCopyExportSeed = exportModal.querySelector("#btn-copy-export-seed");

  const abortController = new AbortController();
  const { signal } = abortController;
  let currentCode = "";

  const clearBrandbookPreview = () => {
    if (brandbookFrame?.srcdoc) {
      brandbookFrame.srcdoc = "";
    }
  };

  const dialog = setupDialog(exportModal, {
    onOpen: () => {
      btnCopyExport?.focus();
    },
    onClose: () => {
      clearBrandbookPreview();
    },
  });

  const tabsController = initExportTabs(exportModal, {
    onTabChange: () => updateExportContent(),
  });

  const getExportContext = () => ({
    state: store.getState(),
    activeTab: tabsController.getActiveTab(),
    options: tabsController.getOptions(),
  });

  const updateExportContent = () => {
    const { state, activeTab, options } = getExportContext();
    const code = generateExportCode(activeTab, {
      colors: state.colors,
      colorNames: state.colorNames,
      settings: state.settings,
      datavisFormat: options.datavisFormat,
      tailwindVersion: options.tailwindVersion,
      includeLight: options.includeLight,
      includeDark: options.includeDark,
      includeAlpha: options.includeAlpha,
    });

    currentCode = code;
    if (exportSeedValue) {
      exportSeedValue.value = state.settings?.seed ?? "";
    }

    const isBrandbook = activeTab === "brandbook";
    exportCodeBox?.classList.toggle("is-hidden", isBrandbook);
    brandbookFrame?.classList.toggle("is-hidden", !isBrandbook);
    btnPrintBrandbook?.classList.toggle("is-hidden", !isBrandbook);

    if (isBrandbook) {
      if (brandbookFrame) {
        brandbookFrame.srcdoc = code;
      }
      return;
    }

    clearBrandbookPreview();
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

  btnPrintBrandbook?.addEventListener(
    "click",
    () => {
      printBrandbookFrame(brandbookFrame);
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

  return {
    open,
    close,
    updateContent: updateExportContent,
    destroy() {
      abortController.abort();
      clearBrandbookPreview();
      tabsController.destroy();
      dialog?.destroy();
      exportModal.remove();
    },
  };
};
