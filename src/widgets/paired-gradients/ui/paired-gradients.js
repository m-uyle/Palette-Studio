/**
 * Palette Studio v2.0 - Paired Gradients Feature Orchestrator
 * Coordinates directed pairwise gradients, collapsible swatch groups (all expanded by default),
 * interpolation space switching, delegated card actions, and reactive store subscriptions.
 */

import {
  GRADIENT_SPACES,
  getGradientCss,
  getGradientSvgCode,
  normalizeGradientSpace,
  rgbToHex,
  SPACE_LABELS,
  setActiveCardIndex,
  store,
  updateSettings,
} from "../../../entities/palette/index.js";
import { clipboardService } from "../../../shared/platform/index.js";
import { createEmptyState } from "../../../shared/ui/empty-state/index.js";
import { triggerInSituFeedback } from "../../../shared/ui/in-situ-feedback/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { createGradientGroupElement } from "./gradient-group.js";
import { DEFAULT_FALLBACK_HEX } from "./gradient-item.js";

const SWITCHER_ARIA_LABEL = "Gradient interpolation space";
const SWITCHER_ROLE = "radiogroup";
const EMPTY_STATE_DESCRIPTION =
  "At least 2 colors required for paired gradients";
const GRADIENTS_TAB_ID = "gradients";

const buildSpaceOptionsMarkup = () =>
  GRADIENT_SPACES.map(
    (space) =>
      `<button class="slide-option" data-val="${space}" type="button">${SPACE_LABELS[space] || space}</button>`
  ).join("");

const createFallbackSpaceSwitcherEl = () => {
  const el = document.createElement("div");
  el.className = "slide-switcher slide-switcher--lg gradients-space-switcher";
  el.id = "gradients-space-switcher";
  el.setAttribute("role", SWITCHER_ROLE);
  el.setAttribute("aria-label", SWITCHER_ARIA_LABEL);
  return el;
};

const resolveCopyPayload = (
  action,
  { cA, cB, roleA, roleB, space, spaceLabel }
) => {
  if (action === "copy-css") {
    return {
      text: getGradientCss(cA, cB, space),
      successMsg: `${roleA} → ${roleB} ${spaceLabel} Gradient copied!`,
      errorMsg: `Failed to copy ${spaceLabel} gradient`,
    };
  }
  const hexA = Array.isArray(cA) ? rgbToHex(cA) : DEFAULT_FALLBACK_HEX;
  const hexB = Array.isArray(cB) ? rgbToHex(cB) : DEFAULT_FALLBACK_HEX;
  return {
    text: getGradientSvgCode(roleA, roleB, hexA, hexB, {
      rgbA: cA,
      rgbB: cB,
      space,
    }),
    successMsg: `${roleA} → ${roleB} SVG Gradient copied!`,
    errorMsg: "Failed to copy SVG gradient",
  };
};

const executeCopyAction = async (actionBtn, action, idxA, idxB, signal) => {
  const state = store.getState() || {};
  const colors = Array.isArray(state.colors) ? state.colors : [];
  const colorNames = Array.isArray(state.colorNames) ? state.colorNames : [];
  const roleA = colorNames[idxA] || `Color ${idxA + 1}`;
  const roleB = colorNames[idxB] || `Color ${idxB + 1}`;
  const space = normalizeGradientSpace(state.settings?.gradientSpace);
  const spaceLabel = SPACE_LABELS[space] || SPACE_LABELS.oklch;

  const { text, successMsg, errorMsg } = resolveCopyPayload(action, {
    cA: colors[idxA],
    cB: colors[idxB],
    roleA,
    roleB,
    space,
    spaceLabel,
  });

  try {
    const ok = await clipboardService.copy(text);
    if (!ok) {
      showToast(errorMsg, "error");
      return;
    }
    triggerInSituFeedback(actionBtn, undefined, undefined, { signal });
    showToast(successMsg);
  } catch {
    showToast(errorMsg, "error");
  }
};

/**
 * Initializes the Paired Gradients feature in the workspace stage pane.
 * @param {HTMLElement} containerEl - DOM container element (#brand-gradients-grid).
 * @returns {{ render: Function, destroy: Function }|null} Component controller.
 */
export const initPairedGradients = (containerEl) => {
  if (!containerEl) {
    return null;
  }

  if (!containerEl.getAttribute("role")) {
    containerEl.setAttribute("role", "region");
  }
  if (!containerEl.getAttribute("aria-label")) {
    containerEl.setAttribute("aria-label", "Paired brand gradients");
  }

  const userCollapsedState = new Map();
  const lifecycleAbortController = new AbortController();
  let renderAbortController = null;
  let isDirty = false;
  let lastRenderedKey = "";

  let spaceSwitcherEl =
    containerEl.parentElement?.querySelector("#gradients-space-switcher") ??
    null;
  let ownsSpaceSwitcher = false;
  if (!spaceSwitcherEl) {
    spaceSwitcherEl = createFallbackSpaceSwitcherEl();
    containerEl.appendChild(spaceSwitcherEl);
    ownsSpaceSwitcher = true;
  }
  if (spaceSwitcherEl.children.length === 0) {
    spaceSwitcherEl.innerHTML = buildSpaceOptionsMarkup();
  }

  const initialSpace = normalizeGradientSpace(
    store.getState()?.settings?.gradientSpace
  );
  const spaceSwitcher = setupSlideSwitcher(spaceSwitcherEl, {
    defaultValue: initialSpace,
    ariaLabel: SWITCHER_ARIA_LABEL,
    role: SWITCHER_ROLE,
    onChange: (val) => {
      const nextSpace = normalizeGradientSpace(val);
      updateSettings({ gradientSpace: nextSpace });
    },
  });

  containerEl.addEventListener(
    "click",
    (e) => {
      const actionBtn = e.target.closest?.("[data-gradient-action]");
      if (!(actionBtn && containerEl.contains(actionBtn))) {
        return;
      }
      const itemEl = actionBtn.closest(".gradient-item");
      if (!itemEl) {
        return;
      }

      const idxA = Number(itemEl.dataset.idxA);
      const idxB = Number(itemEl.dataset.idxB);
      if (!(Number.isInteger(idxA) && Number.isInteger(idxB))) {
        return;
      }

      const action = actionBtn.dataset.gradientAction;
      if (action === "inspect") {
        setActiveCardIndex(idxB);
        return;
      }

      executeCopyAction(
        actionBtn,
        action,
        idxA,
        idxB,
        renderAbortController?.signal
      );
    },
    { signal: lifecycleAbortController.signal }
  );

  const clearGroupNodes = () => {
    for (const child of Array.from(containerEl.childNodes)) {
      if (child !== spaceSwitcherEl) {
        child.remove();
      }
    }
  };

  const render = (state) => {
    renderAbortController?.abort();
    renderAbortController = new AbortController();
    const { signal } = renderAbortController;

    const { colors = [], colorNames = [], settings } = state || {};
    const gradientSpace = normalizeGradientSpace(
      state?.gradientSpace ?? settings?.gradientSpace
    );
    spaceSwitcher.setValue(gradientSpace, false);
    isDirty = false;
    lastRenderedKey = JSON.stringify([colors, colorNames, gradientSpace]);
    const n = colors.length;

    for (const key of userCollapsedState.keys()) {
      if (key >= n) {
        userCollapsedState.delete(key);
      }
    }

    clearGroupNodes();

    if (n < 2) {
      const emptyEl = createEmptyState({
        variant: "compact",
        description: EMPTY_STATE_DESCRIPTION,
      });
      if (emptyEl) {
        containerEl.appendChild(emptyEl);
      }
      return;
    }

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < n; i += 1) {
      const cA = colors[i];
      const isCollapsed = userCollapsedState.get(i) ?? false;

      const groupEl = createGradientGroupElement({
        idxA: i,
        cA,
        roleA: colorNames[i],
        colors,
        colorNames,
        gradientSpace,
        isCollapsed,
        signal,
        onToggle: (idx, collapsed) => {
          userCollapsedState.set(idx, collapsed);
        },
      });

      fragment.appendChild(groupEl);
    }

    containerEl.appendChild(fragment);
  };

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      colorNames: s.colorNames,
      gradientSpace: s.settings?.gradientSpace,
      activeStudioTab: s.activeStudioTab,
    }),
    (slice) => {
      const normalizedSpace = normalizeGradientSpace(slice.gradientSpace);
      const nextKey = JSON.stringify([
        slice.colors,
        slice.colorNames,
        normalizedSpace,
      ]);

      if (nextKey !== lastRenderedKey) {
        isDirty = true;
      }

      if (slice.activeStudioTab === GRADIENTS_TAB_ID) {
        if (isDirty) {
          render(slice);
        }
      } else {
        spaceSwitcher.setValue(normalizedSpace, false);
      }
    }
  );

  render(store.getState());

  return {
    render: () => render(store.getState()),
    destroy() {
      lifecycleAbortController.abort();
      renderAbortController?.abort();
      renderAbortController = null;
      unsubscribe();
      spaceSwitcher.destroy();
      if (ownsSpaceSwitcher) {
        spaceSwitcherEl.remove();
      } else {
        spaceSwitcherEl.innerHTML = "";
      }
      containerEl.innerHTML = "";
      userCollapsedState.clear();
    },
  };
};
