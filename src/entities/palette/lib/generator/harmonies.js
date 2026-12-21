/**
 * Harmonic Formulas & Angular Corridors.
 * Computes hue distances, signed diffs, and soft angular corridors for palette harmonies.
 */

import { mod } from "../color/conversions.js";

const DEFAULT_TOLERANCE = 20;
const EXTENDED_TOLERANCE_DELTA = 4;
const MONO_TOLERANCE = 8;

const TOLERANCE_BY_MODE = {
  analogous: 18,
  complementary: 22,
  split: 20,
  triadic: 22,
  tetradic: 20,
};

const POLE_MAP = {
  split: [0, 150, 210],
  triadic: [0, 120, 240],
  tetradic: [0, 90, 180, 270],
};

const ANALOGOUS_EXT_OFFSETS = [-16, 14, -22, 34, -38, 20, -28, 36, -42];
const COMPLEMENTARY_BASE_SUBS = [16, -16, 26, -26];
const COMPLEMENTARY_COMP_SUBS = [168, 192, 158, 202];

const makeCorridorEntry = (offsetDeg, tolerance, cluster) => ({
  offset: mod(Math.round(offsetDeg), 360),
  tolerance,
  cluster,
});

const buildDatavisCorridors = (count) => {
  const tolerance = Math.max(
    14,
    Math.min(26, Math.round(140 / Math.max(3, count)))
  );
  return Array.from({ length: count }, (_, idx) =>
    makeCorridorEntry((idx * 360) / count, tolerance, idx)
  );
};

const buildAnalogousCorridors = (count, baseTol) =>
  Array.from({ length: count }, (_, idx) => {
    if (idx === 0) {
      return makeCorridorEntry(0, baseTol, 0);
    }
    if (idx === 1) {
      return makeCorridorEntry(24, baseTol, 1);
    }
    if (idx === 2) {
      return makeCorridorEntry(-32, baseTol, 1);
    }
    const sub = ANALOGOUS_EXT_OFFSETS[(idx - 3) % ANALOGOUS_EXT_OFFSETS.length];
    return makeCorridorEntry(
      sub,
      baseTol + EXTENDED_TOLERANCE_DELTA,
      sub >= 0 ? 0 : 1
    );
  });

const buildComplementaryCorridors = (count, baseTol) =>
  Array.from({ length: count }, (_, idx) => {
    if (idx === 0) {
      return makeCorridorEntry(0, baseTol, 0);
    }
    if (count === 2 && idx === 1) {
      return makeCorridorEntry(180, baseTol, 1);
    }
    if (idx === 1) {
      return makeCorridorEntry(20, baseTol, 0);
    }
    if (idx === 2) {
      return makeCorridorEntry(180, baseTol, 1);
    }
    const extIdx = idx - 3;
    const useComp = idx === 5 || extIdx % 2 === 1;
    const table = useComp ? COMPLEMENTARY_COMP_SUBS : COMPLEMENTARY_BASE_SUBS;
    const sub = table[Math.floor(extIdx / 2) % table.length];
    return makeCorridorEntry(
      sub,
      baseTol + EXTENDED_TOLERANCE_DELTA,
      useComp ? 1 : 0
    );
  });

const buildPoleCorridors = (count, poles, baseTol) => {
  const poleCount = poles.length;
  return Array.from({ length: count }, (_, idx) => {
    const cluster = idx % poleCount;
    const cycle = Math.floor(idx / poleCount);
    const subSpread =
      cycle === 0 ? 0 : (cycle % 2 === 1 ? 10 : -10) * Math.ceil(cycle / 2);
    const tol = cycle === 0 ? baseTol : baseTol + EXTENDED_TOLERANCE_DELTA;
    return makeCorridorEntry(poles[cluster] + subSpread, tol, cluster);
  });
};

/**
 * Resolves harmony mode; returns null if 'auto' to trigger automatic selection.
 * @param {string} mode
 * @returns {string|null}
 */
export function resolveHarmony(mode) {
  return mode === "auto" ? null : mode;
}

/**
 * Circular angular distance between two hues [0..180].
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export function hueDistance(a, b) {
  if (!(Number.isFinite(a) && Number.isFinite(b))) {
    return 0;
  }
  const d = Math.abs(mod(a - b, 360));
  return Math.min(d, 360 - d);
}

/**
 * Signed shortest circular angle from `fromH` to `toH` in [-180, 180].
 * @param {number} fromH
 * @param {number} toH
 * @returns {number}
 */
export function signedHueDiff(fromH, toH) {
  return ((((toH - fromH) % 360) + 540) % 360) - 180;
}

/**
 * Computes soft angular corridors { offset, tolerance, cluster } for each palette index.
 * Controls hue entropy to 2-3 coherent clusters for brand/UI palettes while allowing
 * full sector spacing for DataVis categorical series.
 * @param {number} count
 * @param {string} mode
 * @param {object} [opts={}]
 * @returns {Array<{ offset: number, tolerance: number, cluster: number }>}
 */
export function getHarmonyCorridors(count, mode, opts = {}) {
  const n = Math.max(1, Number(count) || 1);
  if (mode === "mono") {
    return Array.from({ length: n }, () => ({
      offset: 0,
      tolerance: MONO_TOLERANCE,
      cluster: 0,
    }));
  }

  if (opts.contextOfUse === "datavis") {
    return buildDatavisCorridors(n);
  }

  const baseTol = TOLERANCE_BY_MODE[mode] ?? DEFAULT_TOLERANCE;
  if (mode === "analogous") {
    return buildAnalogousCorridors(n, baseTol);
  }
  if (mode === "complementary") {
    return buildComplementaryCorridors(n, baseTol);
  }
  return buildPoleCorridors(n, POLE_MAP[mode] ?? POLE_MAP.triadic, baseTol);
}
