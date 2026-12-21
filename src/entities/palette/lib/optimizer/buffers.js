/**
 * Preallocated flat Float64Array buffers for hot scoring and optimization loops.
 */

import {
  clamp,
  hkLightness,
  rgbToOklab,
  rgbToOklch,
  toe,
} from "../color/conversions.js";
import { simulateCvd } from "../color/cvd.js";
import { relativeChroma } from "../gamut/mapping.js";
import { getRoleClass, getRoles } from "../generator/roles.js";

export const BUF_CAP = 16;
export const BUF_L = new Float64Array(BUF_CAP);
export const BUF_LR = new Float64Array(BUF_CAP);
export const BUF_C = new Float64Array(BUF_CAP);
export const BUF_H = new Float64Array(BUF_CAP);
export const BUF_A = new Float64Array(BUF_CAP);
export const BUF_B = new Float64Array(BUF_CAP);
export const BUF_CREL = new Float64Array(BUF_CAP);
export const BUF_LVIS = new Float64Array(BUF_CAP);
export const BUF_R = new Float64Array(BUF_CAP);
export const BUF_G = new Float64Array(BUF_CAP);
export const BUF_BL = new Float64Array(BUF_CAP);
export const BUF_PROTAN_A = new Float64Array(BUF_CAP);
export const BUF_PROTAN_B = new Float64Array(BUF_CAP);
export const BUF_PROTAN_L = new Float64Array(BUF_CAP);
export const BUF_DEUTAN_A = new Float64Array(BUF_CAP);
export const BUF_DEUTAN_B = new Float64Array(BUF_CAP);
export const BUF_DEUTAN_L = new Float64Array(BUF_CAP);
export const HUE_BINS = new Float64Array(12);
export const ROLE_CLASSES = Array.from({ length: BUF_CAP });
export const ROLE_NAMES = Array.from({ length: BUF_CAP });

const SAVED_SLOT = new Float64Array(17);

export const cvdTracking = {
  worstI: -1,
  worstJ: -1,
  minDist: 1,
};

/**
 * Populates scalar and optional CVD buffer columns for a single palette index.
 * @param {number} i
 * @param {number[]} rgb
 * @param {"srgb"|"p3"} targetGamut
 * @param {boolean} needCvd
 */
export function fillSlotBuffer(i, rgb, targetGamut, needCvd) {
  BUF_R[i] = clamp(rgb[0]);
  BUF_G[i] = clamp(rgb[1]);
  BUF_BL[i] = clamp(rgb[2]);

  const [l, c, h] = rgbToOklch(rgb);
  const rad = (h * Math.PI) / 180;
  BUF_L[i] = l;
  BUF_LR[i] = toe(l);
  BUF_C[i] = c;
  BUF_H[i] = h;
  BUF_A[i] = c * Math.cos(rad);
  BUF_B[i] = c * Math.sin(rad);
  BUF_CREL[i] = relativeChroma(l, c, h, targetGamut);
  BUF_LVIS[i] = hkLightness(l, c, h);

  if (needCvd) {
    const pSim = simulateCvd(rgb, "protanopia");
    const dSim = simulateCvd(rgb, "deuteranopia");
    const [pl, pa, pb] = rgbToOklab(pSim);
    const [dl, da, db] = rgbToOklab(dSim);
    BUF_PROTAN_L[i] = pl;
    BUF_PROTAN_A[i] = pa;
    BUF_PROTAN_B[i] = pb;
    BUF_DEUTAN_L[i] = dl;
    BUF_DEUTAN_A[i] = da;
    BUF_DEUTAN_B[i] = db;
  }
}

/**
 * Snapshots buffer slot i into flat SAVED_SLOT without allocation.
 * @param {number} i
 */
export function saveSlotBuffer(i) {
  SAVED_SLOT[0] = BUF_R[i];
  SAVED_SLOT[1] = BUF_G[i];
  SAVED_SLOT[2] = BUF_BL[i];
  SAVED_SLOT[3] = BUF_L[i];
  SAVED_SLOT[4] = BUF_LR[i];
  SAVED_SLOT[5] = BUF_C[i];
  SAVED_SLOT[6] = BUF_H[i];
  SAVED_SLOT[7] = BUF_A[i];
  SAVED_SLOT[8] = BUF_B[i];
  SAVED_SLOT[9] = BUF_CREL[i];
  SAVED_SLOT[10] = BUF_LVIS[i];
  SAVED_SLOT[11] = BUF_PROTAN_L[i];
  SAVED_SLOT[12] = BUF_PROTAN_A[i];
  SAVED_SLOT[13] = BUF_PROTAN_B[i];
  SAVED_SLOT[14] = BUF_DEUTAN_L[i];
  SAVED_SLOT[15] = BUF_DEUTAN_A[i];
  SAVED_SLOT[16] = BUF_DEUTAN_B[i];
}

/**
 * Restores buffer slot i from flat SAVED_SLOT without allocation.
 * @param {number} i
 */
export function restoreSlotBuffer(i) {
  BUF_R[i] = SAVED_SLOT[0];
  BUF_G[i] = SAVED_SLOT[1];
  BUF_BL[i] = SAVED_SLOT[2];
  BUF_L[i] = SAVED_SLOT[3];
  BUF_LR[i] = SAVED_SLOT[4];
  BUF_C[i] = SAVED_SLOT[5];
  BUF_H[i] = SAVED_SLOT[6];
  BUF_A[i] = SAVED_SLOT[7];
  BUF_B[i] = SAVED_SLOT[8];
  BUF_CREL[i] = SAVED_SLOT[9];
  BUF_LVIS[i] = SAVED_SLOT[10];
  BUF_PROTAN_L[i] = SAVED_SLOT[11];
  BUF_PROTAN_A[i] = SAVED_SLOT[12];
  BUF_PROTAN_B[i] = SAVED_SLOT[13];
  BUF_DEUTAN_L[i] = SAVED_SLOT[14];
  BUF_DEUTAN_A[i] = SAVED_SLOT[15];
  BUF_DEUTAN_B[i] = SAVED_SLOT[16];
}

/**
 * Populates ROLE_NAMES / ROLE_CLASSES metadata for n slots.
 * @param {number} n
 * @param {object} settings
 */
export function initRoleBuffers(n, settings) {
  const roleSystem = settings.roleSystem || "brand";
  const systemRoles = getRoles(n);
  for (let i = 0; i < n; i += 1) {
    const rName =
      roleSystem === "free"
        ? `Color ${i + 1}`
        : systemRoles[i] || `Color ${i + 1}`;
    ROLE_NAMES[i] = rName;
    ROLE_CLASSES[i] = getRoleClass(rName, i);
  }
}
