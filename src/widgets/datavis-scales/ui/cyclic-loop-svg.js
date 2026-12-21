/**
 * Palette Studio v2.1 - Closed-loop stadium track SVG renderer for cyclic scales.
 */

import { esc } from "../../../shared/lib/index.js";

export const DEFAULT_LOOP_WIDTH = 720;
export const DEFAULT_LOOP_HEIGHT = 96;
const MIN_LOOP_WIDTH = 120;
const MIN_LOOP_HEIGHT = 64;
const TRACK_THICKNESS = 26;
const MIN_INNER_RADIUS = 12;
const SEGMENT_STROKE_WIDTH = 1.2;
const OUTLINE_INSET = 1; // Reserves half-stroke padding so 1px outer outline isn't clipped by viewBox.

let cyclicClipSeq = 0;

const isStrictlyBetween = (value, a, b) => {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return value > lo && value < hi;
};

const clampDimension = (value, fallback, min) => {
  const safe = Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.round(safe));
};

const pointOnStadium = (dist, radius, dims) => {
  const { cxL, cxR, cy, rMid, b1, b2, b3 } = dims;
  if (dist <= b1) {
    return { x: cxL + dist, y: cy - radius };
  }
  // Parameterize angles by rMid so outer/inner edges share radial cuts without skew.
  if (dist <= b2) {
    const a = -Math.PI / 2 + (dist - b1) / rMid;
    return {
      x: cxR + radius * Math.cos(a),
      y: cy + radius * Math.sin(a),
    };
  }
  if (dist <= b3) {
    return { x: cxR - (dist - b2), y: cy + radius };
  }
  const a = Math.PI / 2 + (dist - b3) / rMid;
  return {
    x: cxL + radius * Math.cos(a),
    y: cy + radius * Math.sin(a),
  };
};

const traceStadiumEdge = (d0, d1, radius, sweep, dims) => {
  const { b1, b2, b3 } = dims;
  const forward = d1 >= d0;
  const breaks = forward ? [b1, b2, b3] : [b3, b2, b1];
  const stops = [
    d0,
    ...breaks.filter((br) => isStrictlyBetween(br, d0, d1)),
    d1,
  ];

  let cmd = "";
  for (let i = 0; i < stops.length - 1; i += 1) {
    const lo = Math.min(stops[i], stops[i + 1]);
    const hi = Math.max(stops[i], stops[i + 1]);
    const p = pointOnStadium(stops[i + 1], radius, dims);
    const isStraight = hi <= b1 || (lo >= b2 && hi <= b3);
    cmd += isStraight
      ? ` L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`
      : ` A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweep} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  }
  return cmd;
};

const stadiumPathD = (cxL, cxR, cy, r) => {
  const topY = (cy - r).toFixed(2);
  const botY = (cy + r).toFixed(2);
  const xL = cxL.toFixed(2);
  const xR = cxR.toFixed(2);
  const rad = r.toFixed(2);
  return `M ${xL} ${topY} L ${xR} ${topY} A ${rad} ${rad} 0 0 1 ${xR} ${botY} L ${xL} ${botY} A ${rad} ${rad} 0 0 1 ${xL} ${topY} Z`;
};

/**
 * Generates a full-width closed-loop stadium track SVG for a cyclic scale.
 * @param {Array<Object>} steps - Cyclic scale step entries.
 * @param {number} [width=720] - SVG viewport width in px.
 * @param {number} [height=96] - SVG viewport height in px.
 * @returns {string} SVG markup string.
 */
export function generateCyclicLoopSvg(
  steps,
  width = DEFAULT_LOOP_WIDTH,
  height = DEFAULT_LOOP_HEIGHT
) {
  const list = Array.isArray(steps) ? steps : [];
  const n = list.length;
  const w = clampDimension(width, DEFAULT_LOOP_WIDTH, MIN_LOOP_WIDTH);
  const h = clampDimension(height, DEFAULT_LOOP_HEIGHT, MIN_LOOP_HEIGHT);
  const scale = h / DEFAULT_LOOP_HEIGHT;
  const trackThickness = Math.round(TRACK_THICKNESS * scale);
  const rOut = h / 2 - OUTLINE_INSET;
  const rIn = Math.max(MIN_INNER_RADIUS * scale, rOut - trackThickness);
  const cxL = rOut + OUTLINE_INSET;
  const cxR = Math.max(cxL, w - rOut - OUTLINE_INSET);
  const cy = h / 2;
  const straight = Math.max(0, cxR - cxL);
  const rMid = (rOut + rIn) / 2;
  const b1 = straight;
  const b2 = straight + Math.PI * rMid;
  const b3 = 2 * straight + Math.PI * rMid;
  const totalLen = 2 * straight + 2 * Math.PI * rMid;
  const dims = { cxL, cxR, cy, rMid, b1, b2, b3 };

  let paths = "";
  for (let i = 0; i < n; i += 1) {
    const step = list[i];
    const d0 = (i / n) * totalLen;
    const d1 = ((i + 1) / n) * totalLen;
    const pOutStart = pointOnStadium(d0, rOut, dims);
    const pInEnd = pointOnStadium(d1, rIn, dims);
    const outerCmd = traceStadiumEdge(d0, d1, rOut, 1, dims);
    const innerCmd = traceStadiumEdge(d1, d0, rIn, 0, dims);
    const d = `M ${pOutStart.x.toFixed(2)} ${pOutStart.y.toFixed(2)}${outerCmd} L ${pInEnd.x.toFixed(2)} ${pInEnd.y.toFixed(2)}${innerCmd} Z`;
    const safeHex = esc(step.hex);
    const safeAngle = esc(String(step.angle));
    const tip = esc(`${step.angle}°: ${step.hex} (L ${step.l}%, C ${step.c})`);
    // Matching stroke hides anti-aliasing hairlines between segments; the evenodd clipPath trims bleed.
    paths += `<path d="${d}" fill="${safeHex}" stroke="${safeHex}" stroke-width="${SEGMENT_STROKE_WIDTH}" stroke-linejoin="round" class="datavis-cyclic-seg" data-hex="${safeHex}" data-angle="${safeAngle}" data-tooltip="${tip}" />`;
  }

  cyclicClipSeq += 1;
  const clipId = `datavis-cyclic-clip-${cyclicClipSeq}`;
  const ringClipD = `${stadiumPathD(cxL, cxR, cy, rOut)} ${stadiumPathD(cxL, cxR, cy, rIn)}`;
  const defs = `<defs><clipPath id="${clipId}" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" d="${ringClipD}" /></clipPath></defs>`;
  const outerOutline = `<rect x="${OUTLINE_INSET}" y="${OUTLINE_INSET}" width="${w - OUTLINE_INSET * 2}" height="${h - OUTLINE_INSET * 2}" rx="${rOut}" ry="${rOut}" class="datavis-cyclic-outline" />`;
  const innerOutline = `<rect x="${(cxL - rIn).toFixed(2)}" y="${(cy - rIn).toFixed(2)}" width="${(straight + 2 * rIn).toFixed(2)}" height="${(2 * rIn).toFixed(2)}" rx="${rIn}" ry="${rIn}" class="datavis-cyclic-outline" />`;

  return `<svg class="datavis-cyclic-loop-svg" viewBox="0 0 ${w} ${h}" role="group" aria-label="Cyclic scale loop">${defs}<g clip-path="url(#${clipId})">${paths}</g>${outerOutline}${innerOutline}</svg>`;
}
