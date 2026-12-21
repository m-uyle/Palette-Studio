/**
 * Palette Studio - Sidebar Display Properties Control
 * Manages Color Gamut (Display P3 / sRGB), Canvas View Mode (Normal, Print Proof CMYK, Monochrome),
 * and Color Vision Deficiency (CVD) simulation from the sidebar View menu.
 */

import {
  CVD_KEYS,
  getCvdLabel,
  setCvdMode,
  setViewMode,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { setupAnchoredPopover } from "../../../shared/ui/popover/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";

const VIEW_LABEL_MAP = {
  normal: "Normal",
  proof: "CMYK Proof",
  mono: "Monochrome",
};

const VIEW_COMPACT_MAP = {
  proof: "CMYK",
  mono: "Mono",
};

const VIEW_TOAST_MAP = {
  normal: "Normal Canvas",
  proof: "Print Proof (CMYK FOGRA39)",
  mono: "Monochrome",
};

const CVD_SHORT_MAP = {
  1: "Protanopia",
  2: "Deuteranopia",
  3: "Tritanopia",
};

const TARGET_HANDLERS = {
  "view-mode": (val) => {
    setViewMode(val);
    showToast(`View: ${VIEW_TOAST_MAP[val] || val}`);
  },
  "cvd-mode": (val) => {
    const modeNum = Number(val);
    setCvdMode(modeNum);
    showToast(`Vision: ${getCvdLabel(modeNum)}`);
  },
  "gamut-target": (val) => {
    const next = val === "srgb" ? "srgb" : "p3";
    updateSettings({ gamutTarget: next });
    showToast(
      `Color Profile: ${next === "p3" ? "Display P3 (Wide Gamut)" : "sRGB (Standard)"}`
    );
  },
};

const resolveViewMode = (viewMode, softProof) => {
  const curView = viewMode || "normal";
  if (curView === "proof" || softProof) {
    return "proof";
  }
  if (curView === "mono") {
    return "mono";
  }
  return "normal";
};

const formatInspectorLabel = ({ resolvedView, cvdVal, isSrgb }) => {
  const hasView = resolvedView !== "normal";
  const hasCvd = cvdVal !== 0;
  const parts = [];

  if (hasView) {
    parts.push(
      hasCvd ? VIEW_COMPACT_MAP[resolvedView] : VIEW_LABEL_MAP[resolvedView]
    );
  }
  if (hasCvd) {
    parts.push(CVD_SHORT_MAP[cvdVal] || "");
  }
  if (parts.length === 0) {
    parts.push(VIEW_LABEL_MAP.normal);
  }

  // Omit gamut suffix when both canvas view and CVD labels are active to keep the trigger compact
  if (!(hasView && hasCvd)) {
    let gamutLabel = "Display P3";
    if (isSrgb) {
      gamutLabel = "sRGB";
    } else if (hasView || hasCvd) {
      gamutLabel = "P3";
    }
    parts.push(gamutLabel);
  }

  return parts.filter(Boolean).join(", ");
};

/**
 * Initializes display properties controls (Gamut, View Inspector, CVD) in the sidebar.
 * @param {HTMLElement | null} railEl - Sidebar control rail element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initDisplayProperties = (railEl) => {
  const dropdown = railEl?.querySelector("#view-inspector-dropdown") ?? null;
  const trigger = dropdown?.querySelector("#btn-view-inspector") ?? null;
  const menu = dropdown?.querySelector("#view-inspector-menu") ?? null;
  const labelEl = dropdown?.querySelector("#view-inspector-label") ?? null;

  if (!(dropdown && trigger && menu)) {
    return null;
  }

  const controller = new AbortController();
  const menuItems = Array.from(menu.querySelectorAll(".view-inspector-item"));

  const syncMenuGroup = (targetName, isMatch) => {
    for (const btn of menuItems) {
      if (btn.closest(".view-inspector-group")?.dataset.target !== targetName) {
        continue;
      }
      const selected = isMatch(btn);
      btn.classList.toggle("is-selected", selected);
      btn.setAttribute("aria-checked", String(selected));
    }
  };

  const syncUI = (slice) => {
    const resolvedView = resolveViewMode(slice.viewMode, slice.softProof);
    const cvdVal = slice.cvdMode || 0;
    const activeGamut = slice.gamut === "srgb" ? "srgb" : "p3";
    const isSrgb = activeGamut === "srgb";

    document.body.classList.toggle("print-proof-on", resolvedView === "proof");
    document.body.classList.toggle("monochrome-on", resolvedView === "mono");
    document.body.setAttribute("data-cvd", CVD_KEYS[cvdVal] || "normal");

    syncMenuGroup("view-mode", (btn) => btn.dataset.val === resolvedView);
    syncMenuGroup("cvd-mode", (btn) => Number(btn.dataset.val) === cvdVal);
    syncMenuGroup("gamut-target", (btn) => btn.dataset.val === activeGamut);

    const isFiltering = resolvedView !== "normal" || cvdVal !== 0;
    trigger.classList.toggle("is-filtering", isFiltering);
    if (labelEl) {
      labelEl.textContent = formatInspectorLabel({
        resolvedView,
        cvdVal,
        isSrgb,
      });
    }
  };

  const popoverCtrl = setupAnchoredPopover(trigger, menu, {
    stateContainer: dropdown,
    align: "start",
    offsetPx: 4,
  });

  const onDropdownClick = (e) => {
    const item = e.target.closest(".view-inspector-item");
    const target = item?.closest(".view-inspector-group")?.dataset.target;
    if (!(item && target)) {
      return;
    }
    TARGET_HANDLERS[target]?.(item.dataset.val);
  };

  const onMenuKeyDown = (e) => {
    if (menuItems.length === 0) {
      return;
    }
    const currentIndex = menuItems.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      menuItems[(currentIndex + 1) % menuItems.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      menuItems[
        (currentIndex - 1 + menuItems.length) % menuItems.length
      ]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      menuItems[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      menuItems.at(-1)?.focus();
    }
  };

  menu.addEventListener("click", onDropdownClick, {
    signal: controller.signal,
  });
  menu.addEventListener("keydown", onMenuKeyDown, {
    signal: controller.signal,
  });

  const unsubscribe = store.subscribe(
    (s) => ({
      gamut: s.settings?.gamutTarget,
      viewMode: s.viewMode,
      softProof: s.softProof,
      cvdMode: s.cvdMode,
    }),
    syncUI
  );

  const initial = store.getState();
  syncUI({
    gamut: initial.settings?.gamutTarget,
    viewMode: initial.viewMode,
    softProof: initial.softProof,
    cvdMode: initial.cvdMode,
  });

  return {
    destroy() {
      unsubscribe();
      popoverCtrl?.destroy();
      controller.abort();
      document.body.classList.remove("print-proof-on", "monochrome-on");
      document.body.removeAttribute("data-cvd");
    },
  };
};
