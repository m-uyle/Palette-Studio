/**
 * Role Definitions & Share Distributions.
 * Palette semantic roles, classes, OKLrCH specs, and proportion math.
 */

import { clamp, lerp } from "../color/conversions.js";

const BRAND_ROLE_NAMES = [
  "Primary",
  "Secondary",
  "Accent",
  "Support",
  "Neutral",
  "Accent 2",
  "Decorative 1",
  "Decorative 2",
  "Highlight",
  "Sub-accent",
  "Border",
  "Canvas",
];

const BRAND_ROLE_SET = new Set(BRAND_ROLE_NAMES);
const GENERIC_COLOR_NAME_REGEX = /^Color \d+$/iu;

/**
 * Resolves semantic or series role label for a swatch at the given index.
 * @param {string|undefined} rawName - User-assigned or preset role name.
 * @param {number} index - Zero-based swatch index.
 * @param {boolean} [isDatavis=false] - Whether datavis chart mode is active.
 * @returns {string} Formatted display role name.
 */
export function resolveRoleName(rawName, index, isDatavis = false) {
  const isGenericOrBrand =
    !rawName ||
    BRAND_ROLE_SET.has(rawName) ||
    GENERIC_COLOR_NAME_REGEX.test(rawName);
  if (isDatavis) {
    return isGenericOrBrand ? `Series ${index + 1}` : rawName;
  }
  return rawName || `Color ${index + 1}`;
}

/** @type {Record<string, "anchor"|"companion"|"focal"|"support"|"surface">} */
const ROLE_CLASS_MAP = {
  Primary: "anchor",
  Secondary: "companion",
  Accent: "focal",
  "Accent 2": "focal",
  Highlight: "focal",
  Support: "support",
  "Sub-accent": "support",
  "Decorative 1": "support",
  "Decorative 2": "support",
  Neutral: "surface",
  Border: "surface",
  Canvas: "surface",
};

const SURFACE_LR_BOUNDS = {
  Canvas: [0.95, 0.14, 0.98, 0.19, [0.02, 0.06], 0, "auto"],
  Neutral: [0.85, 0.215, 0.91, 0.272, [0.025, 0.08], 8, "auto"],
  Border: [0.8, 0.34, 0.86, 0.42, [0.025, 0.08], 20, null],
};

const SUPPORT_ROLE_ORDER = [
  "Support",
  "Sub-accent",
  "Decorative 1",
  "Decorative 2",
];

const BRAND_SHARES = {
  2: [65, 35],
  3: [60, 30, 10],
  4: [55, 25, 12, 8],
  5: [50, 24, 14, 8, 4],
};

const FREE_SHARES = {
  2: [50, 50],
  3: [34, 33, 33],
  4: [25, 25, 25, 25],
  5: [20, 20, 20, 20, 20],
};

/**
 * Resolves the functional role class for a role label and swatch index.
 * @param {string} roleName
 * @param {number} [index=0]
 * @returns {"anchor"|"companion"|"focal"|"support"|"surface"}
 */
export function getRoleClass(roleName, index = 0) {
  if (ROLE_CLASS_MAP[roleName]) {
    return ROLE_CLASS_MAP[roleName];
  }
  if (index === 0) {
    return "anchor";
  }
  if (index === 1) {
    return "companion";
  }
  if (index === 2) {
    return "focal";
  }
  return "support";
}

/**
 * Computes smooth dark-theme blend factor in [0..1] from normalized lightnessTune and activeTheme.
 * @param {number} [tL=0] - Normalized lightnessTune in [-1..1]
 * @param {string} [activeTheme="light"]
 * @returns {number}
 */
export function getDarkSurfaceBlend(tL = 0, activeTheme = "light") {
  const safeTL = clamp(Number(tL) || 0, -1, 1);
  const rawTune = clamp((-safeTL - 0.25) / 0.3, 0, 1);
  const tuneBlend = rawTune * rawTune * (3 - 2 * rawTune);
  if (activeTheme === "dark") {
    const rawTheme = clamp((0.25 - safeTL) / 0.35, 0, 1);
    const themeBlend = rawTheme * rawTheme * (3 - 2 * rawTheme);
    return Math.max(tuneBlend, themeBlend);
  }
  return tuneBlend;
}

const getNamedRoleSpec = (roleName, darkBlend, accentNorm) => {
  const surface = SURFACE_LR_BOUNDS[roleName];
  if (surface) {
    const [l0, d0, l1, d1, cRelRange, apcaTarget, dir] = surface;
    const lrMin = lerp(l0, d0, darkBlend);
    const lrMax = lerp(l1, d1, darkBlend);
    return {
      roleClass: "surface",
      lrRange: [Math.min(lrMin, lrMax), Math.max(lrMin, lrMax)],
      cRelRange,
      apcaTarget,
      tempWeight: 0.45,
      preferDirection: dir ?? (darkBlend > 0.5 ? "lighter" : "darker"),
    };
  }
  if (roleName === "Highlight") {
    return {
      roleClass: "focal",
      lrRange: [lerp(0.78, 0.85, darkBlend), lerp(0.88, 0.94, darkBlend)],
      cRelRange: [0.55 + 0.15 * accentNorm, 0.88 + 0.08 * accentNorm],
      apcaTarget: 35,
      tempWeight: 0,
      preferDirection: darkBlend > 0.5 ? "lighter" : "auto",
    };
  }
  return null;
};

const buildFocalSpec = (roleName, tL, tC, baseCRel, darkBlend, accentNorm) => {
  const shift = tL * 0.11;
  const minC = clamp(baseCRel * (0.85 + 0.25 * accentNorm), 0.32, 0.94);
  const maxC = Math.max(
    minC + 0.06,
    Math.min(0.99, 0.72 + 0.26 * accentNorm + tC * 0.12)
  );
  return {
    roleClass: "focal",
    lrRange: [
      Math.max(0.28, lerp(0.46, 0.68, darkBlend) + shift),
      Math.min(0.9, lerp(0.64, 0.84, darkBlend) + shift),
    ],
    cRelRange: [minC, maxC],
    apcaTarget: roleName === "Accent" ? 55 : 50,
    tempWeight: 0,
    preferDirection: darkBlend > 0.5 ? "lighter" : "darker",
  };
};

const buildCompanionSpec = (tL, baseCRel, darkBlend) => {
  const shift = tL * 0.12;
  return {
    roleClass: "companion",
    lrRange: [
      Math.max(0.24, lerp(0.34, 0.54, darkBlend) + shift),
      Math.min(0.88, lerp(0.7, 0.84, darkBlend) + shift),
    ],
    cRelRange: [
      Math.max(0.2, baseCRel * 0.68),
      Math.min(0.94, baseCRel * 0.95),
    ],
    apcaTarget: 45,
    tempWeight: 0.25,
    preferDirection: darkBlend > 0.5 ? "lighter" : "darker",
  };
};

const buildSupportSpec = (roleName, tL, baseCRel, darkBlend) => {
  const supportRank = Math.max(0, SUPPORT_ROLE_ORDER.indexOf(roleName));
  const step = (supportRank % 4) * 0.035;
  const shift = tL * 0.1;
  return {
    roleClass: "support",
    lrRange: [
      Math.max(0.24, lerp(0.66 - step, 0.34 + step, darkBlend) + shift),
      Math.min(0.88, lerp(0.82 - step, 0.56 + step, darkBlend) + shift),
    ],
    cRelRange: [
      Math.max(0.18, baseCRel * 0.38),
      Math.min(0.86, baseCRel * 0.68),
    ],
    apcaTarget: 32,
    tempWeight: 0.45,
    preferDirection: "auto",
  };
};

const buildAnchorSpec = (tL, baseCRel, darkBlend) => {
  const shift = tL * 0.13;
  return {
    roleClass: "anchor",
    lrRange: [
      Math.max(0.24, lerp(0.42, 0.66, darkBlend) + shift),
      Math.min(0.86, lerp(0.58, 0.8, darkBlend) + shift),
    ],
    cRelRange: [
      Math.max(0.24, baseCRel - 0.1),
      Math.min(0.94, baseCRel + 0.12),
    ],
    apcaTarget: 65,
    tempWeight: 0.25,
    preferDirection: darkBlend > 0.5 ? "lighter" : "darker",
  };
};

/**
 * Builds continuous OKLrCH and relative chroma specification for a palette role.
 * @param {string} roleName
 * @param {number} index
 * @param {number} _totalCount - Unused legacy parameter kept for positional opts compatibility.
 * @param {object} [opts={}]
 * @returns {{
 *   roleClass: "anchor"|"companion"|"focal"|"support"|"surface",
 *   lrRange: [number, number],
 *   cRelRange: [number, number],
 *   apcaTarget: number,
 *   tempWeight: number,
 *   preferDirection: "darker"|"lighter"|"auto"
 * }}
 */
export function getRoleSpec(roleName, index, _totalCount, opts = {}) {
  const tL = clamp(Number(opts.tL) || 0, -1, 1);
  const tC = clamp(Number(opts.tC) || 0, -1, 1);
  const darkBlend = getDarkSurfaceBlend(tL, opts.activeTheme || "light");
  const accentLevel = Number.isFinite(+opts.accentStrength)
    ? clamp(+opts.accentStrength, 0, 2)
    : 1;
  const accentNorm = accentLevel / 2;
  const isEditorial = opts.contextOfUse === "editorial";

  const baseCRel = isEditorial
    ? 0.45 + 0.2 * tC
    : clamp(0.58 + 0.3 * tC, 0.24, 0.92);

  if (opts.contextOfUse === "datavis") {
    const lMin = lerp(0.46, 0.56, darkBlend) + tL * 0.1;
    const lMax = lerp(0.72, 0.82, darkBlend) + tL * 0.1;
    return {
      roleClass: index === 0 ? "anchor" : "support",
      lrRange: [Math.max(0.26, lMin), Math.min(0.88, lMax)],
      cRelRange: [
        Math.max(0.35, baseCRel - 0.1),
        Math.min(0.95, baseCRel + 0.16),
      ],
      apcaTarget: 55,
      tempWeight: 0.25,
      preferDirection: "auto",
    };
  }

  const namedSpec = getNamedRoleSpec(roleName, darkBlend, accentNorm);
  if (namedSpec) {
    return namedSpec;
  }

  const roleClass = getRoleClass(roleName, index);
  if (roleClass === "focal") {
    return buildFocalSpec(roleName, tL, tC, baseCRel, darkBlend, accentNorm);
  }
  if (roleClass === "companion") {
    return buildCompanionSpec(tL, baseCRel, darkBlend);
  }
  if (roleClass === "support") {
    return buildSupportSpec(roleName, tL, baseCRel, darkBlend);
  }
  return buildAnchorSpec(tL, baseCRel, darkBlend);
}

/**
 * Returns role names for a given palette size.
 * @param {number} count
 * @returns {string[]}
 */
export function getRoles(count) {
  if (!Number.isFinite(count) || count <= 0) {
    return [];
  }
  const roles = BRAND_ROLE_NAMES.slice(0, count);
  while (roles.length < count) {
    roles.push(`Color ${roles.length + 1}`);
  }
  return roles;
}

/**
 * Returns percentage share distribution for palette swatches.
 * @param {number} count
 * @param {"brand"|"free"} [roleSystem="brand"]
 * @returns {number[]}
 */
export function getShares(count, roleSystem = "brand") {
  if (!Number.isFinite(count) || count <= 0) {
    return [];
  }
  const map = roleSystem === "free" ? FREE_SHARES : BRAND_SHARES;
  return (
    map[count] || Array.from({ length: count }, () => Math.round(100 / count))
  );
}

/**
 * Returns tiered share allocations for multi-tier display in UI bars.
 * @param {number} totalCount
 * @param {"brand"|"free"} [roleSystem="brand"]
 * @param {boolean} [isDatavis=false]
 * @returns {{ tier1: number[], tier2: number[], showPercentages: boolean, hasTier2: boolean }}
 */
export function getTieredShares(
  totalCount,
  roleSystem = "brand",
  isDatavis = false
) {
  if (!Number.isFinite(totalCount) || totalCount <= 0) {
    return { tier1: [], tier2: [], showPercentages: false, hasTier2: false };
  }

  const isUniform = roleSystem === "free";
  if (isDatavis || (totalCount <= 5 && isUniform)) {
    return {
      tier1: Array.from({ length: totalCount }, () => 1),
      tier2: [],
      showPercentages: false,
      hasTier2: false,
    };
  }

  if (totalCount <= 5) {
    const shares =
      BRAND_SHARES[totalCount] ||
      Array.from({ length: totalCount }, () => Math.round(100 / totalCount));
    return {
      tier1: shares,
      tier2: [],
      showPercentages: true,
      hasTier2: false,
    };
  }

  const tier1Count = 5;
  const tier2Count = totalCount - 5;
  return {
    tier1: isUniform
      ? Array.from({ length: tier1Count }, () => 1)
      : BRAND_SHARES[5],
    tier2: Array.from({ length: tier2Count }, () => 1),
    showPercentages: !isUniform,
    hasTier2: true,
  };
}
