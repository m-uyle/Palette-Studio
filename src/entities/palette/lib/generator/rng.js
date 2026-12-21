/**
 * Deterministic Seeded PRNG & Low-Discrepancy Sequences
 * Provides xmur3 hashing, Mulberry32 PRNG, Dual-Stream (:params / :palette) isolation,
 * self-describing v2 seed packing, and Martin Roberts R3 quasirandom sampling.
 */

const SEED_V2_HARMONIES = [
  "auto",
  "analogous",
  "complementary",
  "split",
  "triadic",
  "tetradic",
  "mono",
];

// 3D Martin Roberts R3 quasirandom step vector (root phi_3 of x^4 = x + 1)
const R3_PHI = 1.220_744_084_605_759_6;
const R3_ALPHA_1 = 1 / R3_PHI;
const R3_ALPHA_2 = 1 / R3_PHI ** 2;
const R3_ALPHA_3 = 1 / R3_PHI ** 3;
const SEED_V2_RE = /^v2\.(?<base>[0-9a-zA-Z_-]+)\.(?<packed>[0-9a-fA-F]{8})$/u;
const NON_ASCII_TOKEN_RE = /[^0-9a-zA-Z_-]/gu;

const frac = (x) => x - Math.floor(x);

const encodeTune = (val) =>
  Math.max(0, Math.min(200, Math.round((Number(val) || 0) + 100)));

const xmur3Hash = (str) => {
  // biome-ignore lint/suspicious/noBitwiseOperators: xmur3 initial seed mix
  let h = 1_779_033_703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    // biome-ignore lint/suspicious/noBitwiseOperators: xmur3 avalanche mixing
    h = Math.imul(h ^ str.charCodeAt(i), 3_432_918_353);
    // biome-ignore lint/suspicious/noBitwiseOperators: xmur3 bit rotation
    h = (h << 13) | (h >>> 19);
  }
  // biome-ignore lint/suspicious/noBitwiseOperators: xmur3 finalizer step 1
  h = Math.imul(h ^ (h >>> 16), 2_246_822_507);
  // biome-ignore lint/suspicious/noBitwiseOperators: xmur3 finalizer step 2
  h = Math.imul(h ^ (h >>> 13), 3_266_489_909);
  // biome-ignore lint/suspicious/noBitwiseOperators: unsigned 32-bit return
  return (h ^ (h >>> 16)) >>> 0 || 1;
};

/**
 * Creates a deterministic seeded random number generator (Mulberry32).
 * @param {number|string} seed
 * @returns {() => number} Returns float in range [0..1)
 */
export function createSeededRng(seed) {
  let sVal = 1;
  if (typeof seed === "number" && Number.isFinite(seed)) {
    // biome-ignore lint/suspicious/noBitwiseOperators: 32-bit unsigned seed cast
    sVal = seed >>> 0;
  } else if (typeof seed === "string" && seed.trim()) {
    const trimmed = seed.trim();
    const num = Number(trimmed);
    const isUint32 = Number.isInteger(num) && num >= 0 && num <= 0xff_ff_ff_ff;
    // biome-ignore lint/suspicious/noBitwiseOperators: 32-bit unsigned seed cast
    sVal = isUint32 ? num >>> 0 : xmur3Hash(trimmed);
  }

  let t = sVal;
  return () => {
    t += 0x6d_2b_79_f5;
    let x = t;
    // biome-ignore lint/suspicious/noBitwiseOperators: Mulberry32 step 1
    x = Math.imul(x ^ (x >>> 15), x | 1);
    // biome-ignore lint/suspicious/noBitwiseOperators: Mulberry32 step 2
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    // biome-ignore lint/suspicious/noBitwiseOperators: Mulberry32 final 32-bit float output
    return ((x ^ (x >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Creates isolated PRNG streams for parameter randomization and palette synthesis.
 * Ensures changing or bypassing parameter randomization never perturbs palette RNG.
 * @param {string|number} baseSeed
 * @returns {{ baseSeed: string, rngParams: () => number, rngPalette: () => number }}
 */
export function createDualPrng(baseSeed) {
  const safeSeed = String(baseSeed ?? "1").trim() || "1";
  return {
    baseSeed: safeSeed,
    rngParams: createSeededRng(xmur3Hash(`${safeSeed}:params`)),
    rngPalette: createSeededRng(xmur3Hash(`${safeSeed}:palette`)),
  };
}

/**
 * Normalizes a base seed into an unambiguous ASCII token safe for v2 seed strings
 * without re-encoding decimal digits into base-36 (prevents "36" <-> "10" double encoding).
 * @param {string|number} baseSeed
 * @returns {string}
 */
export function normalizeSeedToken(baseSeed) {
  const rawBase = String(baseSeed ?? "").trim();
  const sanitized = rawBase.replace(NON_ASCII_TOKEN_RE, "");
  if (sanitized.length > 0) {
    return sanitized;
  }
  return xmur3Hash(rawBase || "1").toString(36);
}

/**
 * Encodes baseSeed and active colorimetry parameters into compact self-describing v2 format:
 * `v2.<baseToken>.<8hexParams>`
 * @param {string|number} baseSeed
 * @param {object} [params={}]
 * @returns {string}
 */
export function encodeSeedV2(baseSeed, params = {}) {
  const baseToken = normalizeSeedToken(baseSeed);

  const harmonyKey = params.harmony || "auto";
  const hIdx = Math.max(0, SEED_V2_HARMONIES.indexOf(harmonyKey));
  const cEnc = encodeTune(params.chromaTune);
  const lEnc = encodeTune(params.lightnessTune);
  const tEnc = encodeTune(params.temperatureTune);
  const aIdx = Math.max(
    0,
    Math.min(2, Math.round(Number(params.accentStrength ?? 1)))
  );
  const cntIdx = Math.max(
    0,
    Math.min(11, Math.round((Number(params.colorCount) || 3) - 1))
  );

  let packed = hIdx;
  packed = packed * 201 + cEnc;
  packed = packed * 201 + lEnc;
  packed = packed * 201 + tEnc;
  packed = packed * 3 + aIdx;
  packed = packed * 12 + cntIdx;

  // biome-ignore lint/suspicious/noBitwiseOperators: unsigned 32-bit hex formatting
  const hex = (packed >>> 0).toString(16).padStart(8, "0");
  return `v2.${baseToken}.${hex}`;
}

/**
 * Parses a v2 self-describing seed into its base seed token and colorimetry parameters.
 * Returns null if the seed is not a valid v2 token.
 * @param {string} rawSeed
 * @returns {{ baseSeed: string, params: { harmony: string, chromaTune: number, lightnessTune: number, temperatureTune: number, accentStrength: number, colorCount: number } } | null}
 */
export function parseSeedV2(rawSeed) {
  if (typeof rawSeed !== "string") {
    return null;
  }
  const match = SEED_V2_RE.exec(rawSeed.trim());
  if (!match) {
    return null;
  }

  const baseToken = match.groups?.base || match[1];
  let packed = Number.parseInt(match.groups?.packed || match[2], 16);
  if (!Number.isFinite(packed) || packed < 0) {
    return null;
  }

  const cntIdx = packed % 12;
  packed = Math.floor(packed / 12);
  const aIdx = packed % 3;
  packed = Math.floor(packed / 3);
  const tEnc = packed % 201;
  packed = Math.floor(packed / 201);
  const lEnc = packed % 201;
  packed = Math.floor(packed / 201);
  const cEnc = packed % 201;
  packed = Math.floor(packed / 201);
  const hIdx = packed;

  if (hIdx < 0 || hIdx >= SEED_V2_HARMONIES.length) {
    return null;
  }

  return {
    baseSeed: baseToken,
    params: {
      harmony: SEED_V2_HARMONIES[hIdx],
      chromaTune: cEnc - 100,
      lightnessTune: lEnc - 100,
      temperatureTune: tEnc - 100,
      accentStrength: aIdx,
      colorCount: cntIdx + 1,
    },
  };
}

/**
 * Evaluates 3D Martin Roberts R3 quasirandom vector in [0, 1)^3 for sample index n >= 1.
 * @param {number} n - 1-based sample index
 * @param {[number, number, number]} [offset=[0, 0, 0]] - Random start offset in [0, 1)^3
 * @returns {[number, number, number]}
 */
export function robertsR3(n, offset = [0, 0, 0]) {
  return [
    frac((offset[0] || 0) + n * R3_ALPHA_1),
    frac((offset[1] || 0) + n * R3_ALPHA_2),
    frac((offset[2] || 0) + n * R3_ALPHA_3),
  ];
}

/**
 * Generates a base36 seed string using Web Crypto CSPRNG when available.
 * @returns {string}
 */
export function makeRandomSeed() {
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return ((buf[0] % 4_294_967_295) + 1).toString(36);
  }
  return (Math.floor(Math.random() * 4_294_967_295) + 1).toString(36);
}

/**
 * Generates float in range [a, b] using supplied generator or Math.random.
 * @param {number} a
 * @param {number} b
 * @param {(() => number)|null} [rng=null]
 * @returns {number}
 */
export function rand(a, b, rng = null) {
  const r = typeof rng === "function" ? rng() : Math.random();
  return a + r * (b - a);
}
