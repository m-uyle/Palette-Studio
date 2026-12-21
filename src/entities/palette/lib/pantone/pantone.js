/**
 * Pantone Spot Color Matching Engine
 * Lazy-loads Pantone & Spot catalogs on demand and runs vectorized CIEDE2000 matching.
 */

import { ciede2000Sq, srgbToLabD50 } from "./pantone-math.js";

const PMS_PREFIX_REGEX = /^PMS\s+/u;

const CATEGORY_CODE = {
  coated: 0,
  pastel_neon: 1,
  metallic: 2,
  uncoated: 3,
  ral: 4,
};

const ALL_CATEGORIES_CODE = 255;
const PANTONE_CACHE_MAX_SIZE = 512;
const DELTA_L_PRUNE_FACTOR = 1.75;
const DELTA_L_PRUNE_EPS = 1e-4;

let _spotCatalog = [];
let _totalColors = 0;
let _labD50Buffer = new Float64Array(0);
let _chromaBuffer = new Float64Array(0);
let _categoryBuffer = new Uint8Array(0);
let _catalogReady = false;
let _catalogPromise = null;

const decodeHexRgb = (hex) => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const initCatalogBuffers = (catalog) => {
  _spotCatalog = catalog;
  _totalColors = catalog.length;
  _labD50Buffer = new Float64Array(_totalColors * 3);
  _chromaBuffer = new Float64Array(_totalColors);
  _categoryBuffer = new Uint8Array(_totalColors);

  for (let i = 0; i < _totalColors; i += 1) {
    const entry = catalog[i];
    const lab = srgbToLabD50([
      entry.rgb[0] / 255,
      entry.rgb[1] / 255,
      entry.rgb[2] / 255,
    ]);
    const offset = i * 3;
    _labD50Buffer[offset] = lab[0];
    _labD50Buffer[offset + 1] = lab[1];
    _labD50Buffer[offset + 2] = lab[2];
    _chromaBuffer[i] = Math.hypot(lab[1], lab[2]);
    _categoryBuffer[i] = Object.hasOwn(CATEGORY_CODE, entry.cat)
      ? CATEGORY_CODE[entry.cat]
      : ALL_CATEGORIES_CODE;
  }
  _catalogReady = true;
};

/**
 * Lazily loads Pantone and RAL/Uncoated spot catalogs into memory.
 * @returns {Promise<void>}
 */
export function preloadPantoneCatalog() {
  if (_catalogReady) {
    return Promise.resolve();
  }
  if (_catalogPromise) {
    return _catalogPromise;
  }
  _catalogPromise = Promise.all([
    import("./pantone-data.js"),
    import("./spot-catalog-extra.js"),
  ]).then(([pantoneMod, extraMod]) => {
    const unpacked = pantoneMod.PANTONE_CATALOG.map(([code, hex, catIdx]) => ({
      code,
      hex,
      rgb: decodeHexRgb(hex),
      cat: pantoneMod.PANTONE_CATEGORIES[catIdx],
    }));
    initCatalogBuffers([
      ...unpacked,
      ...extraMod.UNCOATED_CATALOG,
      ...extraMod.RAL_CATALOG,
    ]);
  });
  return _catalogPromise;
}

const normalizeRgbInput = (rgb) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return null;
  }
  const [r, g, b] = rgb;
  if (
    typeof r !== "number" ||
    typeof g !== "number" ||
    typeof b !== "number" ||
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b)
  ) {
    return null;
  }

  const maxVal = Math.max(r, g, b);
  const allInt =
    Number.isInteger(r) && Number.isInteger(g) && Number.isInteger(b);
  const is255 = maxVal > 1 && (allInt || maxVal > 2);

  const nr = is255 ? r / 255 : r;
  const ng = is255 ? g / 255 : g;
  const nb = is255 ? b / 255 : b;

  return [
    Math.min(1, Math.max(0, nr)),
    Math.min(1, Math.max(0, ng)),
    Math.min(1, Math.max(0, nb)),
  ];
};

const resolveCategory = (options) => {
  const opts = options && typeof options === "object" ? options : {};
  const raw = opts.category;
  if (raw === undefined || raw === null || raw === "") {
    return "coated";
  }
  if (raw === "all") {
    return "all";
  }
  if (typeof raw === "string" && Object.hasOwn(CATEGORY_CODE, raw)) {
    return raw;
  }
  return null;
};

const _pantoneLruCache = new Map();

const clonePantoneResult = (entry) => ({
  ...entry,
  rgb: [...entry.rgb],
  trust: { ...entry.trust },
});

const buildTrustInfo = (deltaE) => {
  if (deltaE <= 1.5) {
    return {
      level: "exact",
      label: "Exact",
      desc: `Exact match (ΔE ${deltaE} ≤ 1.5) — visually indistinguishable for spot print`,
    };
  }
  if (deltaE <= 3.5) {
    return {
      level: "close",
      label: "Close",
      desc: `Close match (ΔE ${deltaE} ≤ 3.5) — standard commercial spot color tolerance`,
    };
  }
  return {
    level: "approx",
    label: "Approx",
    desc: `Approximate match (ΔE ${deltaE} > 3.5) — noticeable shift in spot ink appearance`,
  };
};

const findCie76SeedIndex = (L1, a1, b1, targetCatCode) => {
  let seedIdx = -1;
  let minD76Sq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < _totalColors; i += 1) {
    if (
      targetCatCode !== ALL_CATEGORIES_CODE &&
      _categoryBuffer[i] !== targetCatCode
    ) {
      continue;
    }
    const offset = i * 3;
    const dL = L1 - _labD50Buffer[offset];
    const da = a1 - _labD50Buffer[offset + 1];
    const db = b1 - _labD50Buffer[offset + 2];
    const d76Sq = dL * dL + da * da + db * db;
    if (d76Sq < minD76Sq) {
      minD76Sq = d76Sq;
      seedIdx = i;
    }
  }
  return seedIdx;
};

const findBestPantonePass2 = (L1, a1, b1, C1, targetCatCode, seedIdx) => {
  let bestIdx = seedIdx;
  const seedOff = seedIdx * 3;
  let minDe2 = ciede2000Sq(
    L1,
    a1,
    b1,
    C1,
    _labD50Buffer[seedOff],
    _labD50Buffer[seedOff + 1],
    _labD50Buffer[seedOff + 2],
    _chromaBuffer[seedIdx],
    1,
    1,
    1
  );
  let maxDL =
    DELTA_L_PRUNE_FACTOR * Math.sqrt(Math.max(0, minDe2)) + DELTA_L_PRUNE_EPS;

  for (let i = 0; i < _totalColors; i += 1) {
    if (
      targetCatCode !== ALL_CATEGORIES_CODE &&
      _categoryBuffer[i] !== targetCatCode
    ) {
      continue;
    }
    const offset = i * 3;
    const L2 = _labD50Buffer[offset];
    if (Math.abs(L1 - L2) > maxDL) {
      continue;
    }
    const de2 = ciede2000Sq(
      L1,
      a1,
      b1,
      C1,
      L2,
      _labD50Buffer[offset + 1],
      _labD50Buffer[offset + 2],
      _chromaBuffer[i],
      1,
      1,
      1
    );
    if (de2 < minDe2 || (de2 === minDe2 && i < bestIdx)) {
      minDe2 = de2;
      bestIdx = i;
      maxDL =
        DELTA_L_PRUNE_FACTOR * Math.sqrt(Math.max(0, minDe2)) +
        DELTA_L_PRUNE_EPS;
    }
  }
  return { bestIdx, minDe2 };
};

/**
 * Finds the closest Pantone spot color for a given RGB color using CIEDE2000 (D50).
 * Triggers lazy catalog loading if not yet ready and returns null until loaded.
 * @param {number[]} rgb - RGB color triplet [r, g, b] (either 0..1 or 0..255).
 * @param {Object} [options={}] - Search criteria.
 * @param {'coated'|'pastel_neon'|'metallic'|'uncoated'|'ral'|'all'|null} [options.category='coated']
 * @returns {Object|null}
 */
export function findClosestPantone(rgb, options = {}) {
  if (!_catalogReady) {
    preloadPantoneCatalog().catch(() => {
      // Ignore lazy-load errors; caller receives null
    });
    return null;
  }

  const norm = normalizeRgbInput(rgb);
  if (!norm) {
    return null;
  }

  const resolvedCategory = resolveCategory(options);
  if (!resolvedCategory) {
    return null;
  }

  const filterCategory = resolvedCategory === "all" ? null : resolvedCategory;
  const targetCatCode = filterCategory
    ? CATEGORY_CODE[filterCategory]
    : ALL_CATEGORIES_CODE;

  const [nr, ng, nb] = norm;
  const cacheKey = `${nr === 0 ? 0 : nr},${ng === 0 ? 0 : ng},${nb === 0 ? 0 : nb}:${filterCategory ?? "all"}`;
  const cached = _pantoneLruCache.get(cacheKey);
  if (cached) {
    _pantoneLruCache.delete(cacheKey);
    _pantoneLruCache.set(cacheKey, cached);
    return clonePantoneResult(cached);
  }

  const [L1, a1, b1] = srgbToLabD50(norm);
  const C1 = Math.hypot(a1, b1);

  const seedIdx = findCie76SeedIndex(L1, a1, b1, targetCatCode);
  if (seedIdx < 0) {
    return null;
  }

  const { bestIdx, minDe2 } = findBestPantonePass2(
    L1,
    a1,
    b1,
    C1,
    targetCatCode,
    seedIdx
  );
  const best = _spotCatalog[bestIdx];
  const rawDe = Math.sqrt(Math.max(0, minDe2));
  const deltaE =
    rawDe < 1e-6 ? 0 : Math.max(0.01, Math.round(rawDe * 100) / 100);

  const result = {
    code: best.code,
    cleanCode: best.code.replace(PMS_PREFIX_REGEX, ""),
    name: best.name || null,
    hex: best.hex,
    rgb: [best.rgb[0], best.rgb[1], best.rgb[2]],
    category: best.cat,
    deltaE,
    trust: buildTrustInfo(deltaE),
  };

  if (_pantoneLruCache.size >= PANTONE_CACHE_MAX_SIZE) {
    const oldestKey = _pantoneLruCache.keys().next().value;
    _pantoneLruCache.delete(oldestKey);
  }
  _pantoneLruCache.set(cacheKey, result);

  return clonePantoneResult(result);
}
