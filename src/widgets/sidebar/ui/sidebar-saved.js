/**
 * Palette Studio v2.0 - Saved Palettes Sidebar Subcomponent
 * Manages saved palette library, inline renaming, hover/focus preview,
 * JSON import/export, and LocalStorage persistence.
 */

import {
  clearPreviewColors,
  rgbToHex,
  setPalette,
  setPreviewColors,
  store,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/index.js";
import { fileService } from "../../../shared/platform/index.js";
import { confirmAction } from "../../../shared/ui/dialog/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  createSavedPaletteRecord,
  deleteSavedPaletteById,
  getSavedPalettes,
  mergeImportedPalettes,
  renameSavedPaletteById,
  sanitizeImportedPalette,
  setSavedPalettes,
} from "../model/saved-library.js";

const LIBRARY_EXPORT_FILENAME = "palette-studio-library.json";

/**
 * Initializes the Saved Palettes section in the sidebar.
 * @param {HTMLElement} [containerEl=document] - Parent container element.
 * @returns {{ render: Function, destroy: Function }|null} Component controller.
 */
export const initSidebarSaved = (containerEl = document) => {
  const listEl = containerEl.querySelector("#saved-palettes-list");
  const savedTabEl = containerEl.querySelector('[data-val="saved"]');
  const inputName = containerEl.querySelector("#input-save-palette-name");
  const btnSave = containerEl.querySelector("#btn-save-current-palette");
  const btnExportJson = containerEl.querySelector("#btn-export-library-json");
  const btnImportJson = containerEl.querySelector("#btn-import-library-json");
  const inputImportJson = containerEl.querySelector(
    "#input-import-library-json"
  );

  if (!listEl) {
    return null;
  }

  const lifecycleAbort = new AbortController();
  let renderAbort = new AbortController();

  const clearCardListeners = () => {
    renderAbort.abort();
    renderAbort = new AbortController();
  };

  const attachInlineRename = (titleEl, item, signal) => {
    titleEl.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        const currentName = item.name;
        const input = document.createElement("input");
        input.type = "text";
        input.value = currentName;
        input.className = "saved-palette-title-input";
        input.setAttribute("aria-label", `Rename palette ${currentName}`);

        let finished = false;
        const commit = () => {
          if (finished) {
            return;
          }
          finished = true;
          const nextName = input.value.trim() || currentName;
          renameSavedPaletteById(item.id, nextName);
          renderList();
        };

        input.addEventListener(
          "keydown",
          (evt) => {
            if (evt.key === "Enter") {
              evt.preventDefault();
              commit();
            } else if (evt.key === "Escape") {
              evt.preventDefault();
              finished = true;
              renderList();
            }
          },
          { signal }
        );

        input.addEventListener("blur", commit, { signal });
        titleEl.replaceWith(input);
        input.focus();
        input.select();
      },
      { signal }
    );
  };

  const buildSavedPaletteCard = (item, signal) => {
    const card = document.createElement("div");
    card.className = "saved-palette-card";

    card.innerHTML = `
      <div class="saved-palette-row-top">
        <div class="saved-palette-info">
          <button class="saved-palette-title" type="button" aria-label="Rename palette: ${esc(item.name)}">${esc(item.name)}</button>
        </div>
        <div class="saved-palette-tools">
          <button class="saved-palette-btn delete" type="button" aria-label="Delete palette">
            ${renderIcon("close", { size: "sm" })}
          </button>
        </div>
      </div>
      <button class="saved-palette-preview" type="button" aria-label="Load palette: ${esc(item.name)}"></button>
    `;

    const previewEl = card.querySelector(".saved-palette-preview");
    if (Array.isArray(item.colors)) {
      for (const rgb of item.colors) {
        const swatch = document.createElement("div");
        swatch.className = "saved-swatch-item";
        swatch.setAttribute("aria-hidden", "true");
        swatch.style.setProperty("--swatch-bg", rgbToHex(rgb));
        previewEl.appendChild(swatch);
      }
    }

    const previewStart = () => setPreviewColors(item.colors);
    const previewEnd = () => clearPreviewColors();
    for (const evt of ["mouseenter", "focus"]) {
      previewEl.addEventListener(evt, previewStart, { signal });
    }
    for (const evt of ["mouseleave", "blur"]) {
      previewEl.addEventListener(evt, previewEnd, { signal });
    }
    previewEl.addEventListener(
      "click",
      () => {
        clearPreviewColors();
        setPalette(item.colors, item.colorNames, { seed: item.seed });
        showToast(`Loaded palette "${item.name}"`);
      },
      { signal }
    );

    const titleEl = card.querySelector(".saved-palette-title");
    attachInlineRename(titleEl, item, signal);

    const delBtn = card.querySelector(".saved-palette-btn.delete");
    delBtn.addEventListener(
      "click",
      async (e) => {
        e.stopPropagation();
        clearPreviewColors();
        const confirmed = await confirmAction({
          title: `Delete "${item.name}"?`,
          message:
            "This saved palette will be permanently removed from your library.",
          confirmLabel: "Delete",
        });
        if (!confirmed) {
          return;
        }
        deleteSavedPaletteById(item.id);
        renderList();
        showToast(`Deleted "${item.name}"`);
      },
      { signal }
    );

    return card;
  };

  const renderList = () => {
    clearCardListeners();
    const list = getSavedPalettes();
    if (savedTabEl) {
      savedTabEl.textContent =
        list.length > 0 ? `${list.length} Saved` : "Saved";
    }

    if (list.length === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "saved-palettes-empty";
      emptyEl.textContent = "Name and save a palette above to keep it here.";
      listEl.replaceChildren(emptyEl);
      return;
    }

    const { signal } = renderAbort;
    const cards = list.map((item) => buildSavedPaletteCard(item, signal));
    listEl.replaceChildren(...cards);
  };

  const handleSaveCurrent = () => {
    const state = store.getState();
    const record = createSavedPaletteRecord({
      name: inputName?.value ?? "",
      colors: state.colors,
      colorNames: state.colorNames,
      seed: state.settings?.seed || "",
    });

    const list = getSavedPalettes();
    list.unshift(record);
    setSavedPalettes(list);

    if (inputName) {
      inputName.value = "";
    }
    renderList();
    showToast(`Saved palette "${record.name}"!`);
  };

  const onInputKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSaveCurrent();
    }
  };

  const onExportJson = () => {
    const list = getSavedPalettes();
    const json = JSON.stringify(list, null, 2);
    const ok = fileService.downloadFile(
      LIBRARY_EXPORT_FILENAME,
      json,
      "application/json"
    );
    if (!ok) {
      showToast("Failed to export library", "error");
      return;
    }
    showToast(`Exported library (${list.length} palettes)`);
  };

  const onImportJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        showToast("Invalid JSON format: expected array of palettes", "error");
        return;
      }

      const validPalettes = parsed.map(sanitizeImportedPalette).filter(Boolean);
      if (validPalettes.length === 0) {
        showToast("No valid palettes found in JSON file", "error");
        return;
      }

      mergeImportedPalettes(validPalettes);
      renderList();
      showToast(`Imported ${validPalettes.length} palettes!`);
    } catch {
      showToast("Failed to parse JSON file", "error");
    } finally {
      if (inputImportJson) {
        inputImportJson.value = "";
      }
    }
  };

  const { signal: lifecycleSignal } = lifecycleAbort;
  btnSave?.addEventListener("click", handleSaveCurrent, {
    signal: lifecycleSignal,
  });
  inputName?.addEventListener("keydown", onInputKeyDown, {
    signal: lifecycleSignal,
  });
  btnExportJson?.addEventListener("click", onExportJson, {
    signal: lifecycleSignal,
  });
  btnImportJson?.addEventListener("click", () => inputImportJson?.click(), {
    signal: lifecycleSignal,
  });
  inputImportJson?.addEventListener("change", onImportJson, {
    signal: lifecycleSignal,
  });

  renderList();

  return {
    render: renderList,
    destroy() {
      clearPreviewColors();
      clearCardListeners();
      lifecycleAbort.abort();
      listEl.replaceChildren();
    },
  };
};
