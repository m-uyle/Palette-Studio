import { clamp } from "../../color/conversions.js";

const ASE_HEADER_BYTES = 12;
const ASE_BLOCK_HEADER_BYTES = 6;
const ASE_COLOR_BLOCK_TYPE = 0x00_01;

const extractRgbChannels = (raw) => {
  if (Array.isArray(raw)) {
    return [Number(raw[0]) || 0, Number(raw[1]) || 0, Number(raw[2]) || 0];
  }
  if (raw && typeof raw === "object") {
    return [Number(raw.r) || 0, Number(raw.g) || 0, Number(raw.b) || 0];
  }
  return [0.5, 0.5, 0.5];
};

const normalizeAseSwatches = (colors, names) => {
  const safeColors = Array.isArray(colors) ? colors : [];
  const safeNames = Array.isArray(names) ? names : [];

  return safeColors.map((raw, i) => {
    const [r, g, b] = extractRgbChannels(raw);
    const factor = r > 1 || g > 1 || b > 1 ? 255 : 1;
    const normRgb = [clamp(r / factor), clamp(g / factor), clamp(b / factor)];
    const name = String(safeNames[i] || `Color ${i + 1}`);
    const nameChars = name.length + 1;
    // 2B nameChars + UTF-16BE chars + 4B 'RGB ' + 12B float32 RGB + 2B swatchType
    const blockDataLen = 2 + nameChars * 2 + 4 + 12 + 2;
    return { name, nameChars, blockDataLen, rgb: normRgb };
  });
};

const writeAscii4 = (view, pos, ascii) => {
  for (let i = 0; i < 4; i += 1) {
    view.setUint8(pos + i, ascii.charCodeAt(i));
  }
  return pos + 4;
};

const writeSwatchBlock = (view, startPos, item, swatchType) => {
  let pos = startPos;
  view.setUint16(pos, ASE_COLOR_BLOCK_TYPE, false);
  pos += 2;
  view.setUint32(pos, item.blockDataLen, false);
  pos += 4;
  view.setUint16(pos, item.nameChars, false);
  pos += 2;

  for (let c = 0; c < item.name.length; c += 1) {
    view.setUint16(pos, item.name.charCodeAt(c), false);
    pos += 2;
  }
  view.setUint16(pos, 0x00_00, false);
  pos += 2;

  pos = writeAscii4(view, pos, "RGB ");
  view.setFloat32(pos, item.rgb[0], false);
  pos += 4;
  view.setFloat32(pos, item.rgb[1], false);
  pos += 4;
  view.setFloat32(pos, item.rgb[2], false);
  pos += 4;

  view.setUint16(pos, swatchType, false);
  return pos + 2;
};

/**
 * Encodes an array of sRGB colors into Adobe Swatch Exchange (ASE) binary buffer.
 * Compatible with Adobe Illustrator, Photoshop, and InDesign swatches panel.
 * @param {Array<number[]|object>} colors - Array of sRGB triplets [r, g, b] or { r, g, b }.
 * @param {string[]} [names=[]] - Optional swatch labels.
 * @param {{ swatchType?: 0 | 1 | 2 }} [options={}] - 0 = Global (default), 1 = Spot, 2 = Process.
 * @returns {Uint8Array} Binary ASE file buffer.
 */
export function generateAse(colors, names = [], options = {}) {
  const rawType = Number(options?.swatchType);
  const swatchType = rawType === 1 || rawType === 2 ? rawType : 0;
  const normalized = normalizeAseSwatches(colors, names);

  let totalLength = ASE_HEADER_BYTES;
  for (const item of normalized) {
    totalLength += ASE_BLOCK_HEADER_BYTES + item.blockDataLen;
  }

  const buffer = new ArrayBuffer(totalLength);
  const view = new DataView(buffer);
  let pos = writeAscii4(view, 0, "ASEF");
  view.setUint16(pos, 1, false);
  pos += 2;
  view.setUint16(pos, 0, false);
  pos += 2;
  view.setUint32(pos, normalized.length, false);
  pos += 4;

  for (const item of normalized) {
    pos = writeSwatchBlock(view, pos, item, swatchType);
  }

  return new Uint8Array(buffer);
}
