/**
 * Palette Studio v2.1 - Gamut & Curves Widget
 * Combines the 2D OKLCH Gamut Slice Canvas with Tonal Curve & Step Format controls.
 */

import {
  individualShades,
  rgbToHex,
  store,
  updateColor,
} from "../../../entities/palette/index.js";
import {
  CONTRAST_BASES,
  colorsDiffer,
  resolveCurveSettings,
} from "../model/gamut-constants.js";
import { createCurveControls } from "./curve-controls.js";
import { createGamutSliceCanvas } from "./gamut-slice-canvas.js";

/**
 * Initializes the Gamut & Curves stage widget.
 * @param {HTMLElement} containerEl - DOM container (#gamut-curves).
 * @returns {{ render: Function, destroy: Function }|null}
 */
export function initGamutCurves(containerEl) {
  if (!containerEl) {
    return null;
  }

  containerEl.innerHTML = `
    <div class="gamut-controls-pane" id="gamut-controls-pane"></div>
    <div class="gamut-slice-pane">
      <div class="gamut-slice-header">
        <div class="gamut-slice-legend" id="gamut-slice-legend">
          <span class="gamut-legend-item"><span class="gamut-legend-line"></span>sRGB</span>
          <span class="gamut-legend-item is-hidden" id="gamut-legend-print"><span class="gamut-legend-line is-print"></span>Print</span>
        </div>
      </div>
      <div class="gamut-canvas-wrap" id="gamut-canvas-wrap"></div>
    </div>
    <div class="gamut-shades-footer">
      <div class="gamut-shades-stage" id="gamut-shades-stage">
        <div class="gamut-shades-strip swatch-edge-overlay" id="gamut-shades-strip"></div>
      </div>
      <div class="gamut-shades-format" id="gamut-shades-format"></div>
    </div>
  `;

  const canvasWrap = containerEl.querySelector("#gamut-canvas-wrap");
  const controlsPane = containerEl.querySelector("#gamut-controls-pane");
  const stageEl = containerEl.querySelector("#gamut-shades-stage");
  const stripEl = containerEl.querySelector("#gamut-shades-strip");
  const formatWrapEl = containerEl.querySelector("#gamut-shades-format");
  const printLegendEl = containerEl.querySelector("#gamut-legend-print");

  let triangleBaseline = null;

  const sliceCanvas = createGamutSliceCanvas(canvasWrap, {
    onBeforeAnchorEdit: (index, rgb) => {
      if (!triangleBaseline || triangleBaseline.index !== index) {
        triangleBaseline = { index, rgb: [...rgb] };
      }
    },
  });
  const curveControls = createCurveControls(
    controlsPane,
    stripEl,
    formatWrapEl,
    {
      onReset: () => {
        if (triangleBaseline) {
          const { index, rgb } = triangleBaseline;
          triangleBaseline = null;
          updateColor(index, rgb, { autoLock: false });
        }
      },
    }
  );

  const syncContrastStage = (isContrast, bgRgb) => {
    if (!stageEl) {
      return;
    }
    stageEl.classList.toggle("is-contrast", isContrast);
    if (!isContrast) {
      stageEl.style.removeProperty("--contrast-base-bg");
      return;
    }
    const bgHex = Array.isArray(bgRgb)
      ? rgbToHex(bgRgb)
      : CONTRAST_BASES.light.hex;
    stageEl.style.setProperty("--contrast-base-bg", bgHex);
  };

  function render(state = store.getState()) {
    const colors = state.colors || [];
    if (colors.length === 0) {
      return;
    }
    const idx = Math.max(
      0,
      Math.min(colors.length - 1, state.activeCardIndex || 0)
    );
    const activeRgb = colors[idx];
    const activeName = state.colorNames?.[idx] || `Color ${idx + 1}`;
    const settings = state.settings || {};
    const { gamutTarget, mode, format, customCurve, contrastScale, bgRgb } =
      resolveCurveSettings(settings, colors, idx);
    const showPrint =
      settings.contextOfUse === "print" || Boolean(state.softProof);

    const shades = individualShades(activeRgb, gamutTarget, {
      mode,
      format,
      customCurve,
      contrastScale: { ...contrastScale, bgRgb },
    });

    printLegendEl?.classList.toggle("is-hidden", !showPrint);
    syncContrastStage(mode === "contrast", bgRgb);

    sliceCanvas.render({
      activeIndex: idx,
      activeRgb,
      shades,
      gamutTarget,
      showPrint,
      hueDrift: mode === "custom" ? (customCurve.hueDrift ?? 1) : 1,
      locks: state.parameterLocks?.[idx] || {},
    });

    if (triangleBaseline && triangleBaseline.index !== idx) {
      triangleBaseline = null;
    }
    const canResetColor =
      triangleBaseline?.index === idx &&
      colorsDiffer(activeRgb, triangleBaseline.rgb);

    curveControls.sync({
      mode,
      format,
      customCurve,
      contrastScale: { ...contrastScale, bgRgb },
      colors,
      colorNames: state.colorNames || [],
      shades,
      activeName,
      activeIndex: idx,
      canResetColor,
    });
  }

  const unsubscribe = store.subscribe(
    (s) => ({
      colors: s.colors,
      colorNames: s.colorNames,
      activeCardIndex: s.activeCardIndex,
      // Subscribed to trigger canvas theme-token refresh on theme switch.
      activeTheme: s.activeTheme,
      softProof: s.softProof,
      parameterLocks: s.parameterLocks,
      settings: s.settings,
      activeStudioTab: s.activeStudioTab,
    }),
    (slice) => {
      if (slice.activeStudioTab === "gamut") {
        render(slice);
      }
    }
  );

  render(store.getState());

  return {
    render: () => render(store.getState()),
    destroy() {
      unsubscribe();
      sliceCanvas.destroy();
      curveControls.destroy();
      containerEl.innerHTML = "";
    },
  };
}
