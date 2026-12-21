/**
 * Palette Studio v2.1 - Export Hub Configuration
 * Normalized, immutable registry for export categories, format subtabs,
 * theme support, legacy tab aliases, and download file metadata.
 */

/**
 * @typedef {{ id: string, label: string }} ExportTab
 * @typedef {{ key: string, label: string }} ExportTheme
 * @typedef {{
 *   value: string,
 *   label: string,
 *   ext: string,
 *   mime: string,
 *   supportsThemes?: boolean,
 *   effectiveTab?: string
 * }} ExportFormat
 * @typedef {{
 *   forTab: string,
 *   ariaLabel: string,
 *   options: readonly ExportFormat[]
 * }} ExportSubtabGroup
 */

const freezeDeep = (value) => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      freezeDeep(value[key]);
    }
  }
  return value;
};

/** @type {readonly ExportTab[]} */
export const EXPORT_TABS = freezeDeep([
  { id: "web", label: "Web" },
  { id: "tokens", label: "Tokens" },
  { id: "mobile", label: "Mobile" },
  { id: "graphics", label: "Graphics" },
  { id: "brandbook", label: "Brandbook" },
  { id: "datavis", label: "Data Scales" },
]);

/** @type {readonly ExportTheme[]} */
export const EXPORT_THEMES = freezeDeep([
  { key: "light", label: "Light Theme" },
  { key: "dark", label: "Dark Theme" },
  { key: "alpha", label: "Alpha Scales" },
]);

/** @type {readonly ExportSubtabGroup[]} */
export const EXPORT_SUBTAB_GROUPS = freezeDeep([
  {
    forTab: "web",
    ariaLabel: "Web export format",
    options: [
      {
        value: "css",
        label: "CSS Variables",
        ext: "css",
        mime: "text/css",
        supportsThemes: true,
      },
      {
        value: "scss",
        label: "SCSS",
        ext: "scss",
        mime: "text/x-scss",
        supportsThemes: true,
      },
      {
        value: "tailwind-v4",
        label: "Tailwind v4",
        ext: "css",
        mime: "text/css",
        supportsThemes: true,
        effectiveTab: "tailwind",
      },
      {
        value: "tailwind-v3",
        label: "Tailwind v3",
        ext: "js",
        mime: "text/plain",
        supportsThemes: true,
        effectiveTab: "tailwind",
      },
    ],
  },
  {
    forTab: "tokens",
    ariaLabel: "Tokens export format",
    options: [
      {
        value: "dtcg",
        label: "DTCG JSON",
        ext: "json",
        mime: "application/json",
        supportsThemes: true,
      },
      {
        value: "figma",
        label: "Figma Variables",
        ext: "json",
        mime: "application/json",
        supportsThemes: true,
      },
      {
        value: "style-dictionary",
        label: "Style Dictionary",
        ext: "json",
        mime: "application/json",
        supportsThemes: true,
      },
    ],
  },
  {
    forTab: "mobile",
    ariaLabel: "Mobile export format",
    options: [
      {
        value: "swiftui",
        label: "SwiftUI",
        ext: "swift",
        mime: "text/plain",
        supportsThemes: true,
      },
      {
        value: "compose",
        label: "Compose Color.kt",
        ext: "kt",
        mime: "text/plain",
        supportsThemes: true,
      },
      {
        value: "flutter",
        label: "Flutter",
        ext: "dart",
        mime: "text/plain",
        supportsThemes: true,
      },
    ],
  },
  {
    forTab: "graphics",
    ariaLabel: "Graphics export format",
    options: [
      {
        value: "svg",
        label: "SVG Palette",
        ext: "svg",
        mime: "image/svg+xml",
      },
      {
        value: "gradients",
        label: "Gradients",
        ext: "css",
        mime: "text/css",
      },
      {
        value: "ase",
        label: "Adobe (.ase)",
        ext: "ase",
        mime: "application/octet-stream",
      },
      {
        value: "gpl",
        label: "GIMP / Aseprite (.gpl)",
        ext: "gpl",
        mime: "text/plain",
      },
    ],
  },
  {
    forTab: "datavis",
    ariaLabel: "DataVis export format",
    options: [
      { value: "d3", label: "D3.js", ext: "js", mime: "text/plain" },
      { value: "python", label: "Python", ext: "py", mime: "text/plain" },
      { value: "qgis", label: "QGIS XML", ext: "xml", mime: "application/xml" },
      { value: "json", label: "JSON", ext: "json", mime: "application/json" },
      { value: "css", label: "CSS Variables", ext: "css", mime: "text/css" },
    ],
  },
]);

export const EXPORT_FILE_BASENAME = "palette-studio-tokens";
export const BRANDBOOK_FILE_NAME = "palette-studio-brandbook.html";
export const DEFAULT_EXPORT_META = Object.freeze({
  ext: "txt",
  mime: "text/plain",
});

const defaultFormats = {};
const legacyTabMap = { tailwind: { category: "web", subfmt: "tailwind-v4" } };
const effectiveTabMap = {};
const themeSupported = [];
const extensionMap = {
  brandbook: { ext: "html", mime: "text/html" },
};
const datavisMetaMap = {};

for (const group of EXPORT_SUBTAB_GROUPS) {
  if (group.options.length > 0) {
    defaultFormats[group.forTab] = group.options[0].value;
  }

  for (const opt of group.options) {
    const meta = { ext: opt.ext, mime: opt.mime };

    if (group.forTab === "datavis") {
      datavisMetaMap[opt.value] = meta;
      continue;
    }

    legacyTabMap[opt.value] = { category: group.forTab, subfmt: opt.value };
    extensionMap[opt.value] = meta;

    if (opt.effectiveTab) {
      effectiveTabMap[opt.value] = opt.effectiveTab;
    }
    if (opt.supportsThemes) {
      themeSupported.push(opt.value);
    }
  }
}

export const DEFAULT_CATEGORY_FORMATS = freezeDeep(defaultFormats);
export const LEGACY_TAB_MAP = freezeDeep(legacyTabMap);
export const EFFECTIVE_TAB_MAP = freezeDeep(effectiveTabMap);
export const THEME_SUPPORTED_FORMATS = new Set(themeSupported);
export const EXTENSION_MAP = freezeDeep(extensionMap);
export const DATAVIS_FMT_META_MAP = freezeDeep(datavisMetaMap);
