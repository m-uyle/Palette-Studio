/**
 * Palette Studio - GIMP / Aseprite (.gpl) Palette Generator
 */

const toByte = (v) =>
  Math.round(Math.max(0, Math.min(255, v * (v > 1.05 ? 1 : 255))));

/**
 * Generates a GIMP / Aseprite `.gpl` palette file.
 * @param {Array<number[]>} [colors=[]]
 * @param {string[]} [colorNames=[]]
 * @param {Array<object>} [tokens=[]] - Optional enriched tokens (includes tonal shades).
 * @returns {string}
 */
const formatGplLine = (rgb, label) => {
  const pad = (n) => String(n).padStart(3, " ");
  const [r, g, b] = rgb.map(toByte);
  return `${pad(r)} ${pad(g)} ${pad(b)}\t${label}`;
};

const appendGplTokenLines = (lines, item, i, colorNames) => {
  if (!item?.rgb) {
    return;
  }
  const label = item.name || colorNames[i] || `Color ${i + 1}`;
  lines.push(formatGplLine(item.rgb, label));
  for (const s of item.shades || []) {
    if (s?.rgb) {
      lines.push(formatGplLine(s.rgb, `${label} ${s.step}`));
    }
  }
};

export function generateGplPalette(colors = [], colorNames = [], tokens = []) {
  const safeColors = Array.isArray(colors) ? colors : [];
  const lines = [
    "GIMP Palette",
    "Name: Palette Studio",
    `Columns: ${Math.max(1, Math.min(8, safeColors.length || 4))}`,
    "#",
  ];

  if (Array.isArray(tokens) && tokens.length > 0) {
    for (const [i, item] of tokens.entries()) {
      appendGplTokenLines(lines, item, i, colorNames);
    }
  } else {
    for (const [i, rgb] of safeColors.entries()) {
      if (Array.isArray(rgb) && rgb.length >= 3) {
        lines.push(formatGplLine(rgb, colorNames[i] || `Color ${i + 1}`));
      }
    }
  }

  return `${lines.join("\n")}\n`;
}
