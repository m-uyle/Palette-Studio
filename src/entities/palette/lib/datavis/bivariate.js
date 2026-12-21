/**
 * DataVis Bivariate Choropleth Matrix (2×2 .. 7×7 in OKLab)
 */

import { clamp, mod, rgbToOklch, toeInv } from "../color/conversions.js";
import { gamutSafe } from "../gamut/mapping.js";
import { mapAndFormatStep, oklabToOklch, rgbToToeOklab } from "./shared.js";

const bilerp = (v00, v10, v01, v11, u, v) =>
  (1 - u) * (1 - v) * v00 + u * (1 - v) * v10 + (1 - u) * v * v01 + u * v * v11;

/**
 * Generates a Bivariate Choropleth Color Matrix for spatial analysis in OKLab.
 *
 * @param {number[]} rgbX Pole color for Variable X [r, g, b]
 * @param {number[]} rgbY Pole color for Variable Y [r, g, b]
 * @param {number} [gridSize=3] Matrix dimension in [2..7] (e.g., 2 for 2×2, 3 for 3×3, up to 7×7)
 * @param {object} [options={}] Configuration options
 * @returns {{
 *   gridSize: number,
 *   rows: Array<Array<{ x: number, y: number, hex: string, rgb: number[], label: string }>>,
 *   cells: Array<{ x: number, y: number, row: number, col: number, hex: string, rgb: number[], label: string, isCorner: boolean }>,
 *   flatHexes: string[]
 * }}
 */
export function generateBivariateMatrix(
  rgbX,
  rgbY,
  gridSize = 3,
  options = {}
) {
  const targetGamut = options.targetGamut || "p3";
  const isDark = Boolean(options.isDark);
  const softProof = Boolean(options.softProof);
  const n = clamp(Math.round(Number(gridSize) || 3), 2, 7);

  const [lX, cX, hX] = rgbToOklch(rgbX || [0.2, 0.5, 0.8]);
  const [lY, cY, hY] = rgbToOklch(rgbY || [0.8, 0.3, 0.5]);

  // Neutral anchor at (0, 0)
  const neutralL = isDark ? 0.28 : 0.94;
  const neutralC = 0.012;
  const neutralH = mod(hX + (mod(hY - hX + 540, 360) - 180) * 0.5, 360);
  const lab00 = rgbToToeOklab(
    gamutSafe(neutralL, neutralC, neutralH, targetGamut)
  );

  // Pole X anchor at (n-1, 0)
  const poleXL = isDark ? Math.max(0.6, lX) : Math.min(0.62, lX);
  const poleXC = Math.max(0.12, Math.min(0.24, cX));
  const lab10 = rgbToToeOklab(gamutSafe(poleXL, poleXC, hX, targetGamut));

  // Pole Y anchor at (0, n-1)
  const poleYL = isDark ? Math.max(0.6, lY) : Math.min(0.62, lY);
  const poleYC = Math.max(0.12, Math.min(0.24, cY));
  const lab01 = rgbToToeOklab(gamutSafe(poleYL, poleYC, hY, targetGamut));

  // Corner (n-1, n-1): additive chroma blend of poles X and Y
  const blendL = Math.max(
    0.25,
    Math.min(poleXL, poleYL) - (isDark ? -0.1 : 0.18)
  );
  const blendA = (lab10[1] + lab01[1]) * 0.65;
  const blendB = (lab10[2] + lab01[2]) * 0.65;
  const [, blendC, blendH] = oklabToOklch(blendL, blendA, blendB);
  const lab11 = rgbToToeOklab(
    gamutSafe(blendL, Math.max(0.08, blendC), blendH, targetGamut)
  );

  const rows = [];
  const cells = [];
  const flatHexes = [];

  for (let r = 0; r < n; r += 1) {
    const yVal = n - 1 - r;
    const v = yVal / (n - 1);
    const rowList = [];

    for (let c = 0; c < n; c += 1) {
      const xVal = c;
      const u = xVal / (n - 1);

      const lr = bilerp(lab00[0], lab10[0], lab01[0], lab11[0], u, v);
      const l = toeInv(lr);
      const a = bilerp(lab00[1], lab10[1], lab01[1], lab11[1], u, v);
      const b = bilerp(lab00[2], lab10[2], lab01[2], lab11[2], u, v);
      const [, cellC, cellH] = oklabToOklch(l, a, b);

      const isCorner =
        (xVal === 0 || xVal === n - 1) && (yVal === 0 || yVal === n - 1);
      const step = mapAndFormatStep(
        clamp(l, 0.18, 0.98),
        cellC,
        cellH,
        targetGamut,
        softProof,
        {
          x: xVal,
          y: yVal,
          row: r,
          col: c,
          l: Math.round(l * 100),
          c: Number(cellC.toFixed(3)),
          h: Math.round(cellH),
          label: `X${xVal + 1}Y${yVal + 1}`,
          isCorner,
        }
      );

      rowList.push(step);
      cells.push(step);
      flatHexes.push(step.hex);
    }
    rows.push(rowList);
  }

  return {
    gridSize: n,
    rows,
    cells,
    flatHexes,
  };
}
