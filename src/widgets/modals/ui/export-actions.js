/**
 * Palette Studio v2.1 - Export Actions Subcomponent
 * Handles clipboard copying and file downloads (including binary Adobe Swatch Exchange .ase).
 */

import { generateAse } from "../../../entities/palette/index.js";
import {
  clipboardService,
  fileService,
} from "../../../shared/platform/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  BRANDBOOK_FILE_NAME,
  DATAVIS_FMT_META_MAP,
  DEFAULT_EXPORT_META,
  EXPORT_FILE_BASENAME,
  EXTENSION_MAP,
} from "./export-config.js";

/**
 * Copies generated export code to clipboard.
 * @param {string} code - Code string.
 * @returns {Promise<boolean>} Success boolean.
 */
export const copyExportCode = async (code) => {
  if (!code) {
    return false;
  }
  const success = await clipboardService.copy(code);
  if (success) {
    showToast("Exported code copied to clipboard!");
  } else {
    showToast("Failed to copy exported code to clipboard", "error");
  }
  return success;
};

/**
 * Copies a palette seed string to clipboard with feedback toast.
 * @param {string} rawSeed - Seed string.
 * @returns {Promise<boolean>} Success boolean.
 */
export const copyExportSeed = async (rawSeed) => {
  const seed = String(rawSeed ?? "").trim();
  if (!seed) {
    showToast("No seed available for current palette", "warning");
    return false;
  }
  const ok = await clipboardService.copy(seed);
  if (!ok) {
    showToast("Failed to copy seed", "error");
    return false;
  }
  showToast(`Copied Seed #${seed}`);
  return true;
};

/**
 * Triggers printing for the sandboxed Brandbook preview iframe.
 * @param {HTMLIFrameElement|null} frame - Preview iframe element.
 * @returns {boolean} Whether printing was initiated.
 */
export const printBrandbookFrame = (frame) => {
  if (!frame?.contentWindow) {
    return false;
  }
  try {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    return true;
  } catch {
    showToast("Unable to print Brandbook preview in this browser", "error");
    return false;
  }
};

const exportAseFile = (colors, colorNames) => {
  if (!Array.isArray(colors) || colors.length === 0) {
    showToast("Palette is empty — nothing to export as ASE", "warning");
    return false;
  }

  let buffer;
  try {
    buffer = generateAse(colors, colorNames);
  } catch {
    showToast("Failed to generate ASE file", "error");
    return false;
  }

  const { ext, mime } = EXTENSION_MAP.ase;
  const fileName = `${EXPORT_FILE_BASENAME}.${ext}`;
  const ok = fileService.downloadFile(fileName, buffer, mime);
  if (!ok) {
    showToast("Failed to download ASE file", "error");
    return false;
  }
  showToast(`Downloaded ${fileName} (Binary ASE format)`);
  return true;
};

const resolveExportMeta = (tab, format, datavisFormat) => {
  if (tab === "datavis") {
    return DATAVIS_FMT_META_MAP[datavisFormat] ?? DEFAULT_EXPORT_META;
  }
  return EXTENSION_MAP[format] ?? EXTENSION_MAP[tab] ?? DEFAULT_EXPORT_META;
};

/**
 * Downloads generated export file with matching extension and MIME type.
 * @param {Object} params
 * @param {string} params.tab - Active export tab.
 * @param {string} [params.format] - Specific format identifier (e.g. 'tailwind-v4').
 * @param {string} params.code - Generated code string.
 * @param {Array<number[]>} [params.colors=[]] - Palette RGB colors.
 * @param {string[]} [params.colorNames=[]] - Swatch role names.
 * @param {string} [params.datavisFormat='d3'] - DataVis format.
 * @returns {boolean} Whether the download succeeded.
 */
export const downloadExportFile = ({
  tab,
  format,
  code,
  colors = [],
  colorNames = [],
  datavisFormat = "d3",
}) => {
  if (tab === "ase") {
    return exportAseFile(colors, colorNames);
  }

  if (!code) {
    showToast("Nothing to download — export content is empty", "warning");
    return false;
  }

  const { ext, mime } = resolveExportMeta(tab, format, datavisFormat);
  const fileName =
    tab === "brandbook"
      ? BRANDBOOK_FILE_NAME
      : `${EXPORT_FILE_BASENAME}.${ext}`;
  const ok = fileService.downloadFile(fileName, code, mime);
  if (!ok) {
    showToast(`Failed to download ${fileName}`, "error");
    return false;
  }
  showToast(`Downloaded ${fileName}`);
  return true;
};
