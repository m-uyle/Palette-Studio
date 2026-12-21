/**
 * Palette Studio v2.1 - Export Actions Subcomponent
 * Handles clipboard copying and file downloads (including binary Adobe Swatch Exchange .ase).
 */

import {
  clipboardService,
  fileService,
} from "../../../shared/platform/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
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
  datavisFormat = "d3",
}) => {
  if (!code) {
    showToast("Nothing to download — export content is empty", "warning");
    return false;
  }

  const { ext, mime } = resolveExportMeta(tab, format, datavisFormat);
  const fileName = `${EXPORT_FILE_BASENAME}.${ext}`;
  const ok = fileService.downloadFile(fileName, code, mime);
  if (!ok) {
    showToast(`Failed to download ${fileName}`, "error");
    return false;
  }
  showToast(`Downloaded ${fileName}`);
  return true;
};
