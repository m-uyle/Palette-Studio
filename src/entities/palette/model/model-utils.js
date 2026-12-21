/**
 * Parses and bounds-checks a numeric index against an array length.
 * @param {number|string} index
 * @param {number} length
 * @returns {number|null}
 */
export const parseValidIndex = (index, length) => {
  const idx = Number.parseInt(index, 10);
  if (Number.isNaN(idx) || idx < 0 || idx >= length) {
    return null;
  }
  return idx;
};

/**
 * Slices or pads an array to the exact target length using fillFn for missing slots.
 * @template T
 * @param {T[]|undefined|null} arr
 * @param {number} targetLen
 * @param {(index: number) => T} fillFn
 * @returns {T[]}
 */
export const padArrayToLength = (arr, targetLen, fillFn) => {
  const next = (arr || []).slice(0, targetLen);
  while (next.length < targetLen) {
    next.push(fillFn(next.length));
  }
  return next;
};

/**
 * Clamps a raw card index into [0, max(0, count - 1)].
 * @param {unknown} rawIndex
 * @param {number} count
 * @returns {number}
 */
export const clampActiveIndex = (rawIndex, count) => {
  const num = Number(rawIndex);
  const safe = Number.isFinite(num) ? Math.floor(num) : 0;
  return Math.max(0, Math.min(Math.max(0, count - 1), safe));
};

/**
 * Checks whether a value can be normalized as an RGB triplet or object.
 * @param {unknown} val
 * @returns {boolean}
 */
export const isColorInput = (val) =>
  Boolean(val) && (typeof val === "object" || Array.isArray(val));
