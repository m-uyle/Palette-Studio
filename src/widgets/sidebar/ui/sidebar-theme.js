/**
 * Palette Studio - Sidebar Theme Switcher
 * Switches studio UI theme between Light and Dark surfaces.
 * Conforms to WAI-ARIA APG Radio Group pattern with roving tabindex and Arrow-key navigation.
 */

import { setActiveTheme, store } from "../../../entities/palette/index.js";

const ARROW_KEYS = new Set(["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]);

const THEME_CONTROLS = [
  { selector: "#theme-btn-light", theme: "light" },
  { selector: "#theme-btn-dark", theme: "dark" },
];

/**
 * Initializes light and dark theme mode toggle buttons in the sidebar.
 * @param {HTMLElement | null} railEl - Sidebar control rail element.
 * @returns {{ destroy: () => void } | null} Component controller.
 */
export const initThemeSwitcher = (railEl) => {
  const buttons = THEME_CONTROLS.map(({ selector, theme }) => ({
    btn: railEl?.querySelector(selector) ?? null,
    theme,
  })).filter(({ btn }) => Boolean(btn));

  if (buttons.length === 0) {
    return null;
  }

  const controller = new AbortController();

  const syncUI = (activeTheme) => {
    const resolvedTheme = activeTheme === "dark" ? "dark" : "light";
    for (const { btn, theme } of buttons) {
      const isActive = theme === resolvedTheme;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-checked", String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    }
  };

  const onKeyDown = (e) => {
    if (!ARROW_KEYS.has(e.key)) {
      return;
    }
    e.preventDefault();
    const nextTheme =
      store.getState().activeTheme === "dark" ? "light" : "dark";
    setActiveTheme(nextTheme);
    const nextControl = buttons.find(({ theme }) => theme === nextTheme);
    nextControl?.btn.focus();
  };

  for (const { btn, theme } of buttons) {
    btn.addEventListener("click", () => setActiveTheme(theme), {
      signal: controller.signal,
    });
    btn.addEventListener("keydown", onKeyDown, { signal: controller.signal });
  }

  const unsubscribe = store.subscribe((s) => s.activeTheme, syncUI);
  syncUI(store.getState().activeTheme);

  return {
    destroy() {
      unsubscribe();
      controller.abort();
    },
  };
};
