/**
 * Palette Studio v2.1 - DataVis Cyclic Scale Subcomponent (Palette Loop)
 * Renders stacked closed-loop stadium tracks framing inner step scrubbers
 * and compact circle color pickers, with multi-scale add/remove support.
 */

import {
  clamp,
  findBestOpposingPairs,
  generateCyclicScale,
  rgbToHex,
} from "../../../entities/palette/index.js";
import { clipboardService } from "../../../shared/platform/index.js";
import { renderIcon } from "../../../shared/ui/icons/index.js";
import { createStepScrubber } from "../../../shared/ui/scrubber/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  DEFAULT_LOOP_HEIGHT,
  DEFAULT_LOOP_WIDTH,
  generateCyclicLoopSvg,
} from "./cyclic-loop-svg.js";
import {
  buildPoleCircleDropdownHtml,
  cleanColorName,
  createRowListController,
  pairKey,
  wirePoleDropdown,
} from "./datavis-helpers.js";

const ALL_VALUE = 1;
const MIN_BETWEEN = 0;
const MAX_BETWEEN = 8;
const DEFAULT_BETWEEN = 1;
const MIN_RENDER_WIDTH = 240;
const SCRUBBER_PIXELS_PER_STEP = 14;

const buildCyclicItemHtml = (canRemove) => `
  <div class="datavis-cyclic-svg-host"></div>
  <div class="datavis-cyclic-inner">
    <div class="datavis-cyclic-stops"></div>
    <div class="datavis-cyclic-right-controls">
      <div class="datavis-cyclic-between-host"></div>
      <div class="datavis-cyclic-count-host"></div>
      ${
        canRemove
          ? `<button type="button" class="datavis-row-remove-btn" aria-label="Remove cyclic scale" title="Remove scale">${renderIcon("close", { size: "sm" })}</button>`
          : ""
      }
    </div>
  </div>
`;

const normalizeStops = (colors, rawStops = [], count = 2) => {
  const n = colors.length;
  if (n === 0) {
    return [0];
  }
  const targetLen = Math.max(2, count);
  const result = [];
  for (let i = 0; i < targetLen; i += 1) {
    const candidate = rawStops[i];
    if (Number.isInteger(candidate) && candidate >= 0 && candidate < n) {
      result.push(candidate);
    } else {
      const nextUnused = Array.from({ length: n }, (_, k) => k).find(
        (k) => !result.includes(k)
      );
      result.push(nextUnused ?? i % n);
    }
  }
  return result;
};

const computeStopIndices = (colors, count, stops) => {
  const n = colors.length;
  if (n === 0) {
    return [0];
  }
  if (count <= ALL_VALUE) {
    return Array.from({ length: n }, (_, i) => i);
  }
  return stops.slice(0, count).map((idx) => idx % n);
};

const buildPickersHtml = (rowIdx, count, stops, colors, colorNames) => {
  if (count <= ALL_VALUE) {
    return "";
  }
  const circles = [];
  for (let i = 0; i < count; i += 1) {
    const idx = stops[i] ?? i % colors.length;
    const rgb = colors[idx] || colors[0];
    const hex = rgbToHex(rgb);
    const name = colorNames[idx] || `Series ${idx + 1}`;
    circles.push(
      buildPoleCircleDropdownHtml({
        id: `datavis-cyclic-${rowIdx}-stop-${i}`,
        ariaLabel: `Loop color ${i + 1} (${name})`,
        tooltip: `Color ${i + 1}: ${name} ${hex}`,
        selectedIndex: idx,
        selectedHex: hex,
        selectedRgb: rgb,
        colors,
        colorNames,
      })
    );
  }
  return circles.join("");
};

const wireCyclicSegments = (svgHost, signal) => {
  const segs = svgHost.querySelectorAll(".datavis-cyclic-seg");
  for (const seg of segs) {
    const { hex, angle } = seg.dataset;
    seg.setAttribute("role", "button");
    seg.setAttribute("tabindex", "0");
    seg.setAttribute("aria-label", `Copy cyclic ${angle}° ${hex || ""}`);

    const copySlice = async () => {
      if (!hex) {
        return;
      }
      const ok = await clipboardService.copy(hex);
      if (!ok) {
        showToast("Failed to copy cyclic color", "error");
        return;
      }
      showToast(`Cyclic ${angle}° (${hex}) copied!`);
    };

    seg.addEventListener("click", copySlice, { signal });
    seg.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          copySlice();
        }
      },
      { signal }
    );
  }
};

const pickNextCyclicPreset = (colors, colorNames, existingScales) => {
  const n = colors.length;
  if (n < 2) {
    return { count: null, stops: [0], between: 1 };
  }
  const opposingPairs = findBestOpposingPairs(colors, colorNames);
  const usedPairs = new Set(
    existingScales
      .filter(
        (s) => s.count === 2 && Array.isArray(s.stops) && s.stops.length >= 2
      )
      .map((s) => pairKey(s.stops[0], s.stops[1]))
  );

  for (const pair of opposingPairs) {
    if (!usedPairs.has(pairKey(pair.idxA, pair.idxB))) {
      return { count: 2, stops: [pair.idxA, pair.idxB], between: 1 };
    }
  }

  const offset = existingScales.length % n;
  return { count: 2, stops: [offset, (offset + 1) % n], between: 1 };
};

const createCyclicItem = (ctx) => {
  const {
    rowIdx,
    scaleState,
    canRemove,
    colors,
    colorNames,
    gamutTarget,
    softProof,
    onUpdateRow,
    onRemoveRow,
  } = ctx;

  const maxCount = Math.max(ALL_VALUE, colors.length);
  let curCount =
    scaleState.count === null || scaleState.count <= ALL_VALUE
      ? ALL_VALUE
      : clamp(scaleState.count, ALL_VALUE, maxCount);
  const rawBetween = Number(scaleState.between);
  let curBetween = clamp(
    Math.round(Number.isFinite(rawBetween) ? rawBetween : DEFAULT_BETWEEN),
    MIN_BETWEEN,
    MAX_BETWEEN
  );
  let curStops = normalizeStops(colors, scaleState.stops, curCount);

  const rowEl = document.createElement("div");
  rowEl.className = "datavis-cyclic-loop-box";
  rowEl.innerHTML = buildCyclicItemHtml(canRemove);

  const loopBox = rowEl;
  const svgHost = rowEl.querySelector(".datavis-cyclic-svg-host");
  const pickersEl = rowEl.querySelector(".datavis-cyclic-stops");
  let pickerCleanups = [];
  let segAbortController = new AbortController();
  const itemAbortController = new AbortController();
  let currentWidth = DEFAULT_LOOP_WIDTH;
  let currentHeight = DEFAULT_LOOP_HEIGHT;

  const cleanupPickers = () => {
    for (const destroyPicker of pickerCleanups) {
      destroyPicker?.();
    }
    pickerCleanups = [];
  };

  const renderLoop = (force = false) => {
    const safeWidth = Math.max(
      MIN_RENDER_WIDTH,
      Math.round(currentWidth || DEFAULT_LOOP_WIDTH)
    );
    const safeHeight = Math.round(currentHeight || DEFAULT_LOOP_HEIGHT);
    const sizeKey = `${safeWidth}x${safeHeight}`;
    if (!force && svgHost.dataset.renderedSize === sizeKey) {
      return;
    }
    const stopIndices = computeStopIndices(colors, curCount, curStops);
    const totalSteps = Math.max(2, stopIndices.length * (curBetween + 1));
    const cyclicSteps = generateCyclicScale(
      colors,
      totalSteps,
      "palette-loop",
      {
        targetGamut: gamutTarget,
        softProof,
        stopIndices,
      }
    );
    segAbortController.abort();
    segAbortController = new AbortController();
    svgHost.dataset.renderedSize = sizeKey;
    svgHost.innerHTML = generateCyclicLoopSvg(
      cyclicSteps,
      safeWidth,
      safeHeight
    );
    wireCyclicSegments(svgHost, segAbortController.signal);
  };

  const emitRow = () => {
    onUpdateRow(rowIdx, {
      count: curCount <= ALL_VALUE ? null : curCount,
      stops: [...curStops],
      between: curBetween,
    });
  };

  const wireStopDropdown = (stopIndex) => {
    const dropEl = pickersEl.querySelector(
      `#datavis-cyclic-${rowIdx}-stop-${stopIndex}`
    );
    const ctrl = wirePoleDropdown({
      el: dropEl,
      key: stopIndex,
      defaultValue: curStops[stopIndex],
      maxIndex: colors.length,
      onSelect: (idx, parsed) => {
        const nextStops = [...curStops];
        nextStops[idx] = parsed;
        curStops = nextStops;
        emitRow();
        renderPickers();
        renderLoop(true);
      },
    });
    if (ctrl) {
      pickerCleanups.push(() => ctrl.destroy());
    }
  };

  const renderPickers = () => {
    cleanupPickers();
    pickersEl.innerHTML = buildPickersHtml(
      rowIdx,
      curCount,
      curStops,
      colors,
      colorNames
    );

    if (curCount > ALL_VALUE) {
      for (let i = 0; i < curCount; i += 1) {
        wireStopDropdown(i);
      }
    }
  };

  const countHost = rowEl.querySelector(".datavis-cyclic-count-host");
  const countScrubber = createStepScrubber({
    value: curCount,
    min: ALL_VALUE,
    max: maxCount,
    step: 1,
    pixelsPerStep: SCRUBBER_PIXELS_PER_STEP,
    ariaLabel: "Cyclic loop color count",
    decAriaLabel: "Decrease loop colors",
    incAriaLabel: "Increase loop colors",
    formatValue: (v) => (v <= ALL_VALUE ? "All" : `${v} Colors`),
    onChange: (nextCount) => {
      curCount = nextCount;
      curStops = normalizeStops(colors, curStops, curCount);
      emitRow();
      renderPickers();
      renderLoop(true);
    },
  });
  if (countHost) {
    countHost.replaceWith(countScrubber.element);
  }

  const betweenHost = rowEl.querySelector(".datavis-cyclic-between-host");
  const betweenScrubber = createStepScrubber({
    value: curBetween,
    min: MIN_BETWEEN,
    max: MAX_BETWEEN,
    step: 1,
    pixelsPerStep: SCRUBBER_PIXELS_PER_STEP,
    ariaLabel: "Intermediate steps between cyclic colors",
    decAriaLabel: "Decrease intermediate steps",
    incAriaLabel: "Increase intermediate steps",
    formatValue: (v) => (v === 1 ? "1 Step" : `${v} Steps`),
    onChange: (nextBetween) => {
      curBetween = nextBetween;
      emitRow();
      renderLoop(true);
    },
  });
  if (betweenHost) {
    betweenHost.replaceWith(betweenScrubber.element);
  }

  rowEl.querySelector(".datavis-row-remove-btn")?.addEventListener(
    "click",
    () => {
      onRemoveRow(rowIdx);
    },
    { signal: itemAbortController.signal }
  );

  renderPickers();
  renderLoop(true);

  let resizeObs = null;
  if (typeof ResizeObserver === "function") {
    resizeObs = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const nextWidth = Math.round(rect?.width ?? 0);
      const nextHeight = Math.round(rect?.height ?? 0);
      if (
        nextWidth > 0 &&
        nextHeight > 0 &&
        (nextWidth !== currentWidth || nextHeight !== currentHeight)
      ) {
        currentWidth = nextWidth;
        currentHeight = nextHeight;
        renderLoop(false);
      }
    });
    resizeObs.observe(loopBox);
  }

  return {
    element: rowEl,
    destroy: () => {
      cleanupPickers();
      segAbortController.abort();
      itemAbortController.abort();
      countScrubber.destroy();
      betweenScrubber.destroy();
      resizeObs?.disconnect();
    },
  };
};

/**
 * Builds the Cyclic Scale card element supporting multiple stacked loops.
 * @param {Object} props
 * @param {Array<number[]>} props.colors - Palette sRGB triplets.
 * @param {string[]} [props.colorNames=[]] - Swatch role names.
 * @param {string} props.gamutTarget - Gamut target ('srgb' or 'p3').
 * @param {boolean} props.softProof - Print proof simulation active.
 * @param {Array<Object>} [props.cyclicScales] - Array of cyclic loop states.
 * @param {Function} [props.onScalesChange] - Callback when scales array changes.
 * @returns {HTMLDivElement & { destroy: () => void }} Cyclic card element.
 */
export function createCyclicCard(props = {}) {
  const {
    colors = [],
    colorNames = [],
    gamutTarget = "p3",
    softProof = false,
    cyclicScales = [],
    onScalesChange = null,
  } = props;
  const card = document.createElement("div");
  card.className = "datavis-card";
  card.id = "datavis-cyclic-section";
  const abortController = new AbortController();

  if (colors.length === 0) {
    card.destroy = () => abortController.abort();
    return card;
  }

  const normalizedNames = colors.map((_, i) =>
    cleanColorName(colorNames[i], i)
  );
  const initialList =
    Array.isArray(cyclicScales) && cyclicScales.length > 0
      ? cyclicScales
      : [{ count: null, stops: [], between: DEFAULT_BETWEEN }];
  const rowList = createRowListController(initialList, onScalesChange);

  card.innerHTML = `
    <div class="datavis-card-top">
      <div class="datavis-card-meta">
        <div class="datavis-card-title">
          <span>Cyclic Scale (0° ↔ 360°)</span>
        </div>
      </div>
    </div>

    <div class="datavis-cyclic-wrap"></div>
  `;

  const wrapEl = card.querySelector(".datavis-cyclic-wrap");
  const itemCleanups = [];

  for (const [rowIdx, scaleState] of rowList.getList().entries()) {
    const item = createCyclicItem({
      rowIdx,
      scaleState,
      canRemove: rowList.canRemove,
      colors,
      colorNames: normalizedNames,
      gamutTarget,
      softProof,
      onUpdateRow: rowList.updateRow,
      onRemoveRow: rowList.removeRow,
    });
    itemCleanups.push(item.destroy);
    wrapEl.appendChild(item.element);
  }

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "action-btn action-btn-secondary datavis-row-add-btn";
  addBtn.id = "datavis-cyclic-add";
  addBtn.setAttribute("aria-label", "Add cyclic scale");
  addBtn.setAttribute("title", "Add another cyclic scale");
  addBtn.innerHTML = renderIcon("plus", { size: "sm" });
  addBtn.addEventListener(
    "click",
    () => {
      const nextLoop = pickNextCyclicPreset(
        colors,
        normalizedNames,
        rowList.getList()
      );
      rowList.appendRow(nextLoop);
    },
    { signal: abortController.signal }
  );
  wrapEl.appendChild(addBtn);

  card.destroy = () => {
    abortController.abort();
    for (const cleanup of itemCleanups) {
      cleanup();
    }
  };

  return card;
}
