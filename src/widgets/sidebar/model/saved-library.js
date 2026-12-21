/**
 * Saved Palettes Library storage, validation, and record helpers.
 */

import { storageService } from "../../../shared/platform/index.js";

const SAVED_PALETTES_KEY = "ps_saved_palettes_v1";
const MAX_PALETTE_COLORS = 12;
const MAX_PALETTE_NAME_LENGTH = 64;

/**
 * @typedef {Object} SavedPaletteRecord
 * @property {string} id
 * @property {string} name
 * @property {Array<[number, number, number]>} colors
 * @property {string[]} colorNames
 * @property {string} seed
 * @property {string} date
 */

const generateSavedId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `saved_${crypto.randomUUID()}`
    : `saved_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const formatSavedDate = () =>
  new Date().toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

const normalizePaletteName = (name, fallback) => {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return trimmed ? trimmed.slice(0, MAX_PALETTE_NAME_LENGTH) : fallback;
};

/**
 * Validates and normalizes an imported saved-palette record.
 * @param {*} entry
 * @returns {SavedPaletteRecord|null}
 */
export const sanitizeImportedPalette = (entry) => {
  if (!entry || typeof entry !== "object") {
    return null;
  }
  if (
    !Array.isArray(entry.colors) ||
    entry.colors.length < 1 ||
    entry.colors.length > MAX_PALETTE_COLORS
  ) {
    return null;
  }

  const validColors = [];
  for (const rgb of entry.colors) {
    if (
      !Array.isArray(rgb) ||
      rgb.length !== 3 ||
      !rgb.every(
        (ch) =>
          typeof ch === "number" && Number.isFinite(ch) && ch >= 0 && ch <= 1
      )
    ) {
      return null;
    }
    validColors.push([rgb[0], rgb[1], rgb[2]]);
  }

  const rawNames = Array.isArray(entry.colorNames) ? entry.colorNames : [];
  const colorNames = validColors.map((_, i) =>
    typeof rawNames[i] === "string" && rawNames[i].trim()
      ? rawNames[i].trim()
      : `Color ${i + 1}`
  );

  return {
    id:
      typeof entry.id === "string" && entry.id.trim()
        ? entry.id.trim()
        : generateSavedId(),
    name: normalizePaletteName(entry.name, "Imported Palette"),
    colors: validColors,
    colorNames,
    seed: typeof entry.seed === "string" ? entry.seed : "",
    date: typeof entry.date === "string" ? entry.date : formatSavedDate(),
  };
};

/**
 * Creates a new saved-palette record from current studio state.
 * @param {{ name: string, colors: Array<[number, number, number]>, colorNames: string[], seed?: string }} params
 * @returns {SavedPaletteRecord}
 */
export const createSavedPaletteRecord = ({
  name,
  colors,
  colorNames,
  seed = "",
}) => ({
  id: generateSavedId(),
  name: normalizePaletteName(
    name,
    `Palette ${new Date().toLocaleDateString()}`
  ),
  colors: colors.map((c) => [...c]),
  colorNames: [...colorNames],
  seed,
  date: formatSavedDate(),
});

/**
 * Retrieves saved palettes list from storage.
 * @returns {SavedPaletteRecord[]}
 */
export const getSavedPalettes = () => {
  const data = storageService.getJSON(SAVED_PALETTES_KEY, []);
  return Array.isArray(data) ? data : [];
};

/**
 * Persists saved palettes list to storage.
 * @param {SavedPaletteRecord[]} list
 */
export const setSavedPalettes = (list) => {
  storageService.setJSON(SAVED_PALETTES_KEY, list);
};

/**
 * Prepends imported palettes to storage while regenerating any colliding IDs.
 * @param {SavedPaletteRecord[]} imported
 * @returns {SavedPaletteRecord[]}
 */
export const mergeImportedPalettes = (imported) => {
  const currentList = getSavedPalettes();
  const seenIds = new Set(currentList.map((entry) => entry.id));
  const uniqueImported = imported.map((entry) => {
    const id = seenIds.has(entry.id) ? generateSavedId() : entry.id;
    seenIds.add(id);
    return id === entry.id ? entry : { ...entry, id };
  });
  const merged = [...uniqueImported, ...currentList];
  setSavedPalettes(merged);
  return merged;
};

/**
 * Updates a saved palette's name by ID in storage.
 * @param {string} id
 * @param {string} nextName
 */
export const renameSavedPaletteById = (id, nextName) => {
  const list = getSavedPalettes();
  const updated = list.map((entry) =>
    entry.id === id
      ? { ...entry, name: normalizePaletteName(nextName, entry.name) }
      : entry
  );
  setSavedPalettes(updated);
};

/**
 * Removes a saved palette by ID from storage.
 * @param {string} id
 */
export const deleteSavedPaletteById = (id) => {
  const list = getSavedPalettes();
  setSavedPalettes(list.filter((entry) => entry.id !== id));
};
