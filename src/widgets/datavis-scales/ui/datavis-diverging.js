/**
 * Palette Studio v2.1 - DataVis Diverging Scale Studio Subcomponent
 * Features Cynthia Brewer optical weight balancing, custom pole pickers,
 * unique pair enforcement, and multi-scale stacking.
 */

import {
  clamp,
  findBestOpposingPairs,
  generateDivergingScale,
  rgbToHex,
} from "../../../entities/palette/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { createStepScrubber } from "../../../shared/ui/scrubber/index.js";
import {
  buildPoleCircleDropdownHtml,
  cleanColorName,
  DEFAULT_SCALE_STEPS,
  MAX_SCALE_STEPS,
  MIN_SCALE_STEPS,
  pairKey,
  wirePoleDropdown,
} from "./datavis-helpers.js";
import { createScaleStepChip } from "./datavis-step-chip.js";

const SCRUBBER_PIXELS_PER_STEP = 12;

const findFirstUnusedPair = (n, opposingPairs, usedKeys) => {
  for (const pair of opposingPairs) {
    if (!usedKeys.has(pairKey(pair.idxA, pair.idxB))) {
      return { poleA: pair.idxA, poleB: pair.idxB };
    }
  }
  for (let a = 0; a < n; a += 1) {
    for (let b = a + 1; b < n; b += 1) {
      if (!usedKeys.has(pairKey(a, b))) {
        return { poleA: a, poleB: b };
      }
    }
  }
  return null;
};

const resolveAllDivergingRows = (colors, opposingPairs, scalesList) => {
  const n = colors.length;
  const takenEarlier = new Set();
  const resolved = [];

  for (const [idx, scaleState] of scalesList.entries()) {
    let curPoleA = scaleState.poleA ?? 0;
    let curPoleB = scaleState.poleB ?? Math.max(0, n - 1);
    const invalidBounds =
      !scaleState.userSelected || curPoleA >= n || curPoleB >= n;
    const isDuplicate =
      idx > 0 && n >= 2 && takenEarlier.has(pairKey(curPoleA, curPoleB));

    if (invalidBounds || isDuplicate) {
      const fallback = findFirstUnusedPair(n, opposingPairs, takenEarlier);
      if (fallback) {
        curPoleA = fallback.poleA;
        curPoleB = fallback.poleB;
      } else {
        curPoleA = 0;
        curPoleB = Math.max(0, n - 1);
      }
    }

    if (n >= 2 && curPoleA === curPoleB) {
      curPoleB = (curPoleA + 1) % n;
    }

    takenEarlier.add(pairKey(curPoleA, curPoleB));
    resolved.push({ poleA: curPoleA, poleB: curPoleB });
  }

  return resolved;
};

const buildDisabledIndicesForPole = (n, fixedPole, otherUsedKeys) => {
  const disabled = new Set();
  for (let i = 0; i < n; i += 1) {
    if (i !== fixedPole && otherUsedKeys.has(pairKey(i, fixedPole))) {
      disabled.add(i);
    }
  }
  return disabled;
};

const buildDivergingItemHtml = ({
  dropAId,
  dropBId,
  curPoleA,
  curPoleB,
  namePoleA,
  namePoleB,
  hexPoleA,
  hexPoleB,
  rgbPoleA,
  rgbPoleB,
  colors,
  colorNames,
  disabledForA,
  disabledForB,
  showAutoBest,
  isGrouped,
}) => `
  <div class="datavis-div-row">
    ${buildPoleCircleDropdownHtml({
      id: dropAId,
      ariaLabel: `Pole A color (${namePoleA})`,
      tooltip: `Pole A: ${namePoleA} ${hexPoleA}`,
      selectedIndex: curPoleA,
      selectedHex: hexPoleA,
      selectedRgb: rgbPoleA,
      colors,
      colorNames,
      disabledIndices: disabledForA,
    })}
    <div class="datavis-div-strip-wrap">
      <div class="datavis-scale-strip datavis-diverging-strip"></div>
      ${
        showAutoBest
          ? '<button type="button" class="datavis-auto-best-btn datavis-div-center-match" title="Select best unused opposing pair">Auto Match</button>'
          : ""
      }
    </div>
    ${buildPoleCircleDropdownHtml({
      id: dropBId,
      ariaLabel: `Pole B color (${namePoleB})`,
      tooltip: `Pole B: ${namePoleB} ${hexPoleB}`,
      selectedIndex: curPoleB,
      selectedHex: hexPoleB,
      selectedRgb: rgbPoleB,
      colors,
      colorNames,
      disabledIndices: disabledForB,
    })}
    ${
      isGrouped
        ? `<button type="button" class="datavis-row-remove-btn" aria-label="Remove diverging scale" title="Remove scale">${renderIcon("close", { size: "sm" })}</button>`
        : ""
    }
  </div>
`;

const createDivergingItem = (ctx) => {
  const {
    rowIdx,
    curPoleA,
    curPoleB,
    isGrouped,
    otherUsedKeys,
    colors,
    colorNames,
    steps,
    gamutTarget,
    softProof,
    isDark,
    opposingPairs,
    onUpdateRow,
    onRemoveRow,
  } = ctx;

  const n = colors.length;
  const rgbPoleA = colors[curPoleA] || colors[0];
  const rgbPoleB = colors[curPoleB] || colors[n - 1] || colors[0];
  const namePoleA = colorNames[curPoleA] || `Series ${curPoleA + 1}`;
  const namePoleB = colorNames[curPoleB] || `Series ${curPoleB + 1}`;
  const hexPoleA = rgbToHex(rgbPoleA);
  const hexPoleB = rgbToHex(rgbPoleB);

  const bestPair = findFirstUnusedPair(n, opposingPairs, otherUsedKeys);
  const isAutoBestActive =
    bestPair !== null &&
    pairKey(curPoleA, curPoleB) === pairKey(bestPair.poleA, bestPair.poleB);

  const disabledForA = buildDisabledIndicesForPole(n, curPoleB, otherUsedKeys);
  const disabledForB = buildDisabledIndicesForPole(n, curPoleA, otherUsedKeys);

  const itemEl = document.createElement("div");
  itemEl.className = "datavis-div-item";
  const dropAId = `datavis-pole-a-dropdown-${rowIdx}`;
  const dropBId = `datavis-pole-b-dropdown-${rowIdx}`;

  itemEl.innerHTML = buildDivergingItemHtml({
    dropAId,
    dropBId,
    curPoleA,
    curPoleB,
    namePoleA,
    namePoleB,
    hexPoleA,
    hexPoleB,
    rgbPoleA,
    rgbPoleB,
    colors,
    colorNames,
    disabledForA,
    disabledForB,
    showAutoBest: Boolean(bestPair && !isAutoBestActive),
    isGrouped,
  });

  const strip = itemEl.querySelector(".datavis-diverging-strip");
  const rebuildStrip = (stepCount) => {
    const nextSteps = generateDivergingScale(rgbPoleA, rgbPoleB, stepCount, {
      balanceWeight: true,
      midStyle: "neutral",
      targetGamut: gamutTarget,
      softProof,
      isDark,
    });
    strip.replaceChildren();
    for (const step of nextSteps) {
      strip.appendChild(
        createScaleStepChip({
          hex: step.hex,
          rgb: step.rgb,
          title: `${step.stepLabel}: ${step.hex} (L ${step.l}%, C ${step.c})`,
          label: step.hex,
          copyMessage: `${step.stepLabel} (${step.hex}) copied!`,
        })
      );
    }
  };
  rebuildStrip(steps);

  const handlePoleSelect = (pole, nextIdx) => {
    let nextA = curPoleA;
    let nextB = curPoleB;
    if (pole === "a") {
      nextA = nextIdx;
      if (n >= 2 && nextIdx === curPoleB) {
        nextB = curPoleA;
      }
    } else {
      nextB = nextIdx;
      if (n >= 2 && nextIdx === curPoleA) {
        nextA = curPoleB;
      }
    }
    onUpdateRow(rowIdx, { poleA: nextA, poleB: nextB, userSelected: true });
  };

  const dropA = wirePoleDropdown({
    el: itemEl.querySelector(`#${dropAId}`),
    key: "a",
    defaultValue: curPoleA,
    maxIndex: n,
    onSelect: handlePoleSelect,
  });

  const dropB = wirePoleDropdown({
    el: itemEl.querySelector(`#${dropBId}`),
    key: "b",
    defaultValue: curPoleB,
    align: "end",
    maxIndex: n,
    onSelect: handlePoleSelect,
  });

  const abortController = new AbortController();
  const { signal } = abortController;

  const autoBestBtn = itemEl.querySelector(".datavis-auto-best-btn");
  if (autoBestBtn && bestPair && !isAutoBestActive) {
    autoBestBtn.addEventListener(
      "click",
      () => {
        onUpdateRow(rowIdx, {
          poleA: bestPair.poleA,
          poleB: bestPair.poleB,
          userSelected: true,
        });
      },
      { signal }
    );
  }

  itemEl.querySelector(".datavis-row-remove-btn")?.addEventListener(
    "click",
    () => {
      onRemoveRow(rowIdx);
    },
    { signal }
  );

  return {
    element: itemEl,
    rebuildStrip,
    destroy: () => {
      dropA?.destroy();
      dropB?.destroy();
      abortController.abort();
    },
  };
};

/**
 * Builds the Diverging Scale card supporting multiple stacked scales.
 * @param {Object} [props={}]
 * @param {Array<number[]>} [props.colors=[]] - Palette sRGB triplets.
 * @param {string[]} [props.colorNames=[]] - Swatch role names.
 * @param {number} [props.steps=7] - Number of steps per diverging scale.
 * @param {string} [props.gamutTarget="p3"] - Gamut target ('srgb' or 'p3').
 * @param {boolean} [props.softProof=false] - Print proof simulation active.
 * @param {boolean} [props.isDark=false] - Theme context.
 * @param {Array<Object>} [props.divergingScales=[]] - Array of diverging scale states.
 * @param {Function|null} [props.onStepsChange=null] - Callback when step count changes.
 * @param {Function|null} [props.onScalesChange=null] - Callback when scales array changes.
 * @returns {HTMLDivElement & { destroy: () => void }}
 */
export function createDivergingCard(props = {}) {
  const {
    colors = [],
    colorNames = [],
    steps = DEFAULT_SCALE_STEPS,
    gamutTarget = "p3",
    softProof = false,
    isDark = false,
    divergingScales = [],
    onStepsChange = null,
    onScalesChange = null,
  } = props;
  let curSteps = clamp(
    Math.round(Number(steps) || DEFAULT_SCALE_STEPS),
    MIN_SCALE_STEPS,
    MAX_SCALE_STEPS
  );
  const card = document.createElement("div");
  card.className = "datavis-card";
  const abortController = new AbortController();

  if (colors.length === 0) {
    card.destroy = () => abortController.abort();
    return card;
  }

  const scalesList =
    Array.isArray(divergingScales) && divergingScales.length > 0
      ? [...divergingScales]
      : [{ poleA: 0, poleB: 1, userSelected: false }];
  const normalizedNames = colors.map((_, i) =>
    cleanColorName(colorNames[i], i)
  );
  const opposingPairs = findBestOpposingPairs(colors, normalizedNames);
  const resolvedRows = resolveAllDivergingRows(
    colors,
    opposingPairs,
    scalesList
  );
  const isGrouped = resolvedRows.length > 1;

  card.innerHTML = `
    <div class="datavis-card-top">
      <div class="datavis-card-meta">
        <div class="datavis-card-title">
          <span>Diverging Scale</span>
        </div>
      </div>
      <div class="datavis-classes-group" data-ctrl="steps">
        <span class="datavis-ctrl-label">Steps</span>
      </div>
    </div>

    <div class="datavis-div-body"></div>
  `;

  const bodyEl = card.querySelector(".datavis-div-body");
  const itemCleanups = [];
  const itemRebuilders = [];

  const emitScales = (nextScales) => {
    onScalesChange?.(nextScales);
  };

  const onUpdateRow = (idx, nextRow) => {
    const next = resolvedRows.map((row, i) =>
      i === idx
        ? nextRow
        : { ...row, userSelected: scalesList[i]?.userSelected ?? true }
    );
    emitScales(next);
  };

  const onRemoveRow = (idx) => {
    if (resolvedRows.length <= 1) {
      return;
    }
    const next = resolvedRows
      .filter((_, i) => i !== idx)
      .map((row, newIdx) => ({
        ...row,
        userSelected:
          scalesList[newIdx >= idx ? newIdx + 1 : newIdx]?.userSelected ?? true,
      }));
    emitScales(next);
  };

  for (const [rowIdx, row] of resolvedRows.entries()) {
    const otherUsedKeys = new Set(
      resolvedRows
        .filter((_, i) => i !== rowIdx)
        .map((r) => pairKey(r.poleA, r.poleB))
    );
    const item = createDivergingItem({
      rowIdx,
      curPoleA: row.poleA,
      curPoleB: row.poleB,
      isGrouped,
      otherUsedKeys,
      colors,
      colorNames: normalizedNames,
      steps: curSteps,
      gamutTarget,
      softProof,
      isDark,
      opposingPairs,
      onUpdateRow,
      onRemoveRow,
    });
    itemCleanups.push(item.destroy);
    itemRebuilders.push(item.rebuildStrip);
    bodyEl.appendChild(item.element);
  }

  const stepsScrubber = createStepScrubber({
    value: curSteps,
    min: MIN_SCALE_STEPS,
    max: MAX_SCALE_STEPS,
    step: 1,
    pixelsPerStep: SCRUBBER_PIXELS_PER_STEP,
    ariaLabel: "Diverging scale steps",
    decAriaLabel: "Decrease diverging steps",
    incAriaLabel: "Increase diverging steps",
    onChange: (nextSteps) => {
      curSteps = nextSteps;
      for (const rebuild of itemRebuilders) {
        rebuild(curSteps);
      }
      onStepsChange?.(nextSteps);
    },
  });
  card.querySelector('[data-ctrl="steps"]')?.appendChild(stepsScrubber.element);

  const allUsedKeys = new Set(
    resolvedRows.map((r) => pairKey(r.poleA, r.poleB))
  );
  const nextAvailablePair = findFirstUnusedPair(
    colors.length,
    opposingPairs,
    allUsedKeys
  );

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "action-btn action-btn-secondary datavis-row-add-btn";
  addBtn.id = "datavis-div-add";
  addBtn.setAttribute("aria-label", "Add diverging scale");
  addBtn.setAttribute(
    "title",
    nextAvailablePair
      ? "Add another diverging scale"
      : "All unique color pairs are already in use"
  );
  if (!nextAvailablePair) {
    addBtn.disabled = true;
  }
  addBtn.innerHTML = renderIcon("plus", { size: "sm" });
  addBtn.addEventListener(
    "click",
    () => {
      if (!nextAvailablePair) {
        return;
      }
      const base = resolvedRows.map((row, i) => ({
        ...row,
        userSelected: scalesList[i]?.userSelected ?? true,
      }));
      emitScales([...base, { ...nextAvailablePair, userSelected: true }]);
    },
    { signal: abortController.signal }
  );
  bodyEl.appendChild(addBtn);

  card.destroy = () => {
    stepsScrubber.destroy();
    abortController.abort();
    for (const cleanup of itemCleanups) {
      cleanup();
    }
  };

  return card;
}
