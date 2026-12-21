/**
 * Palette Studio v2.1 - DataVis Sequential Ramps & Palette Spectrum Sections
 * Renders a unified Sequential Ramps section with an interactive Hue Shift scrubber
 * (0° = Single-Hue, >0° = Multi-Hue rotation) and the Palette Spectrum section.
 */

import {
  clamp,
  generateMultiHueScale,
  generateSingleHueScale,
  generateSpectrumSequential,
  rgbToHex,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/index.js";
import { createStepScrubber } from "../../../shared/ui/scrubber/index.js";
import { setupSlideSwitcher } from "../../../shared/ui/slide-switcher/index.js";
import {
  cleanColorName,
  DEFAULT_SCALE_STEPS,
  MAX_SCALE_STEPS,
  MIN_SCALE_STEPS,
} from "./datavis-helpers.js";
import { createScaleStepChip } from "./datavis-step-chip.js";

const MIN_HUE_SHIFT = 0;
const MAX_HUE_SHIFT = 120;
const HUE_SHIFT_STEP = 5;
const HUE_SHIFT_PIXELS_PER_STEP = 8;
const STEPS_PIXELS_PER_STEP = 12;
const SPECTRUM_SPACES = [
  ["oklch", "OKLCH"],
  ["oklab", "Oklab"],
  ["srgb", "sRGB"],
  ["lch", "LCH"],
  ["hsl", "HSL"],
  ["okhsv", "OKHSV"],
];

function appendRampRow(stack, roleName, dotHex, scale) {
  const row = document.createElement("div");
  row.className = "datavis-seq-row";

  row.innerHTML = `
    <span class="datavis-seq-dot" data-tooltip="${esc(roleName)} (${esc(dotHex)})" style="--swatch-bg:${esc(dotHex)};"></span>
    <div class="datavis-scale-strip"></div>
  `;

  const strip = row.querySelector(".datavis-scale-strip");
  for (const [idx, step] of scale.entries()) {
    const stepEl = createScaleStepChip({
      hex: step.hex,
      rgb: step.rgb,
      title: `${roleName} Step ${idx + 1}: ${step.hex} (L ${step.l}%, C ${step.c})`,
      label: step.hex,
      copyMessage: `${roleName} Step ${idx + 1} (${step.hex}) copied!`,
    });
    strip.appendChild(stepEl);
  }

  stack.appendChild(row);
}

/**
 * Builds the unified Sequential Ramps section (Single-Hue at 0°, Multi-Hue when Hue Shift > 0).
 * @returns {HTMLDivElement & { destroy: () => void }}
 */
export function createSequentialCard(props = {}) {
  const {
    colors = [],
    colorNames = [],
    steps = DEFAULT_SCALE_STEPS,
    hueShift = 0,
    gamutTarget = "p3",
    softProof = false,
    onStepsChange = null,
    onHueShiftChange = null,
  } = props;
  let curShift = clamp(
    Math.round((Number(hueShift) || 0) / HUE_SHIFT_STEP) * HUE_SHIFT_STEP,
    MIN_HUE_SHIFT,
    MAX_HUE_SHIFT
  );
  let curSteps = clamp(
    Math.round(Number(steps) || DEFAULT_SCALE_STEPS),
    MIN_SCALE_STEPS,
    MAX_SCALE_STEPS
  );

  const card = document.createElement("div");
  card.className = "datavis-card";
  card.id = "datavis-seq-section";

  const cardTop = document.createElement("div");
  cardTop.className = "datavis-card-top";
  cardTop.innerHTML = `
    <div class="datavis-card-meta">
      <div class="datavis-card-title">
        <span>Sequential Ramps</span>
      </div>
    </div>
    <div class="datavis-controls">
      <div class="datavis-classes-group" data-ctrl="hue-shift">
        <span class="datavis-ctrl-label">Hue Shift</span>
      </div>
      <div class="datavis-classes-group" data-ctrl="steps">
        <span class="datavis-ctrl-label">Steps</span>
      </div>
    </div>
  `;
  card.appendChild(cardTop);

  const stack = document.createElement("div");
  stack.className = "datavis-seq-stack";
  card.appendChild(stack);

  const rebuildRamps = (shiftVal, stepCount) => {
    stack.replaceChildren();
    for (const [i, c] of colors.entries()) {
      const name = cleanColorName(colorNames[i], i);
      const scale =
        shiftVal > 0
          ? generateMultiHueScale(c, stepCount, {
              deltaH: shiftVal,
              targetGamut: gamutTarget,
              softProof,
            })
          : generateSingleHueScale(c, stepCount, {
              targetGamut: gamutTarget,
              softProof,
            });
      appendRampRow(stack, name, rgbToHex(c), scale);
    }
  };

  const hueScrubber = createStepScrubber({
    value: curShift,
    min: MIN_HUE_SHIFT,
    max: MAX_HUE_SHIFT,
    step: HUE_SHIFT_STEP,
    resetValue: 0,
    resetToast: "Hue Shift reset to 0°",
    formatValue: (v) => `${v}°`,
    formatDelta: (d) => `${d > 0 ? "+" : ""}${Math.round(d)}°`,
    ariaLabel: "Sequential hue shift degrees",
    decAriaLabel: "Decrease hue shift",
    incAriaLabel: "Increase hue shift",
    pixelsPerStep: HUE_SHIFT_PIXELS_PER_STEP,
    onChange: (nextShift) => {
      curShift = nextShift;
      rebuildRamps(curShift, curSteps);
      onHueShiftChange?.(nextShift);
    },
  });

  const stepsScrubber = createStepScrubber({
    value: curSteps,
    min: MIN_SCALE_STEPS,
    max: MAX_SCALE_STEPS,
    step: 1,
    pixelsPerStep: STEPS_PIXELS_PER_STEP,
    ariaLabel: "Sequential ramp steps",
    decAriaLabel: "Decrease sequential steps",
    incAriaLabel: "Increase sequential steps",
    onChange: (nextSteps) => {
      curSteps = nextSteps;
      rebuildRamps(curShift, curSteps);
      onStepsChange?.(nextSteps);
    },
  });

  cardTop
    .querySelector('[data-ctrl="hue-shift"]')
    ?.appendChild(hueScrubber.element);
  cardTop
    .querySelector('[data-ctrl="steps"]')
    ?.appendChild(stepsScrubber.element);
  rebuildRamps(curShift, curSteps);

  card.destroy = () => {
    hueScrubber.destroy();
    stepsScrubber.destroy();
  };

  return card;
}

/**
 * Builds the Palette Spectrum section across all active swatches in palette order,
 * matching the current Steps count.
 * @returns {HTMLDivElement & { destroy: () => void }}
 */
export function createSpectrumCard(props = {}) {
  const {
    colors = [],
    steps = DEFAULT_SCALE_STEPS,
    space = "oklch",
    gamutTarget = "p3",
    softProof = false,
    onStepsChange = null,
    onSpaceChange = null,
  } = props;
  let curSpace = SPECTRUM_SPACES.some(([id]) => id === space) ? space : "oklch";
  let curSteps = clamp(
    Math.round(Number(steps) || DEFAULT_SCALE_STEPS),
    MIN_SCALE_STEPS,
    MAX_SCALE_STEPS
  );
  const spaceButtonsHtml = SPECTRUM_SPACES.map(([id, label]) => {
    const active = curSpace === id;
    return `<button aria-selected="${active}" class="slide-option${active ? " is-selected" : ""}" data-val="${id}" role="tab" tabindex="${active ? "0" : "-1"}" type="button">${label}</button>`;
  }).join("");

  const card = document.createElement("div");
  card.className = "datavis-card";
  card.id = "datavis-spectrum-section";
  card.innerHTML = `
    <div class="datavis-card-top">
      <div class="datavis-card-meta">
        <div class="datavis-card-title">
          <span>Palette Spectrum</span>
        </div>
      </div>
      <div class="datavis-classes-group" data-ctrl="steps">
        <span class="datavis-ctrl-label">Steps</span>
      </div>
    </div>
    <div
      aria-label="Spectrum interpolation space"
      class="slide-switcher slide-switcher--lg"
      id="datavis-spectrum-space"
      role="tablist"
    >${spaceButtonsHtml}</div>
    <div class="datavis-seq-stack"></div>
  `;

  const stack = card.querySelector(".datavis-seq-stack");

  const rebuildSpectrum = (nextSpace, stepCount) => {
    stack.replaceChildren();
    const spectrum = generateSpectrumSequential(colors, stepCount, {
      space: nextSpace,
      targetGamut: gamutTarget,
      softProof,
    });
    const strip = document.createElement("div");
    strip.className = "datavis-scale-strip";
    for (const [idx, step] of spectrum.entries()) {
      strip.appendChild(
        createScaleStepChip({
          hex: step.hex,
          rgb: step.rgb,
          title: `Palette Spectrum Step ${idx + 1}: ${step.hex} (L ${step.l}%, C ${step.c})`,
          label: step.hex,
          copyMessage: `Palette Spectrum Step ${idx + 1} (${step.hex}) copied!`,
        })
      );
    }
    stack.appendChild(strip);
  };

  const stepsScrubber = createStepScrubber({
    value: curSteps,
    min: MIN_SCALE_STEPS,
    max: MAX_SCALE_STEPS,
    step: 1,
    pixelsPerStep: STEPS_PIXELS_PER_STEP,
    ariaLabel: "Palette spectrum steps",
    decAriaLabel: "Decrease spectrum steps",
    incAriaLabel: "Increase spectrum steps",
    onChange: (nextSteps) => {
      curSteps = nextSteps;
      rebuildSpectrum(curSpace, curSteps);
      onStepsChange?.(nextSteps);
    },
  });
  card.querySelector('[data-ctrl="steps"]')?.appendChild(stepsScrubber.element);

  rebuildSpectrum(curSpace, curSteps);

  const switcher = setupSlideSwitcher(
    card.querySelector("#datavis-spectrum-space"),
    {
      defaultValue: curSpace,
      onChange: (nextSpace) => {
        curSpace = nextSpace;
        rebuildSpectrum(curSpace, curSteps);
        onSpaceChange?.(nextSpace);
      },
    }
  );

  card.destroy = () => {
    stepsScrubber.destroy();
    switcher.destroy();
  };

  return card;
}
