/**
 * Standalone HTML / PDF Brandbook Spec Generator.
 * Produces a self-contained HTML specification with @media print A4 support.
 */

import { esc } from "../../../../../shared/lib/escape-html.js";
import { rgbToHex, rgbToOklch } from "../../color/conversions.js";
import { getContrastPairMetrics } from "../../contrast/matrix-calc.js";
import { readableText } from "../../contrast/readability.js";
import { findClosestPantone } from "../../pantone/pantone.js";
import { resolveThemeTokens } from "../mapping/theme-mapping.js";

const BRANDBOOK_CSS = `
    :root { color-scheme: light; font-family: Inter, system-ui, -apple-system, sans-serif; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px; background: #f5f6f8; color: #111318; line-height: 1.45; }
    .page { max-width: 1040px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 36px; box-shadow: 0 2px 16px rgba(0,0,0,0.06); }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 20px; border-bottom: 1px solid #e5e7eb; margin-bottom: 28px; }
    .doc-header h1 { margin: 0 0 6px; font-size: 24px; }
    .doc-meta { font-size: 13px; color: #6b7280; }
    .print-btn { padding: 8px 16px; border-radius: 999px; border: 0; background: #111318; color: #fff; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
    section { margin-bottom: 32px; }
    h2 { font-size: 15px; text-transform: uppercase; color: #6b7280; margin: 0 0 14px; }
    .swatches-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
    .swatch-card { border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; break-inside: avoid; }
    .swatch-hero { padding: 18px 16px; display: flex; justify-content: space-between; align-items: baseline; font-weight: 600; }
    .swatch-hex { font-size: 13px; opacity: 0.9; font-variant-numeric: tabular-nums; }
    .swatch-meta { margin: 0; padding: 12px 16px; display: grid; gap: 6px; font-size: 12px; }
    .swatch-meta div { display: flex; justify-content: space-between; gap: 8px; }
    .swatch-meta dt { color: #6b7280; }
    .swatch-meta dd { margin: 0; font-weight: 500; font-variant-numeric: tabular-nums; text-align: right; }
    .tone-group { margin-bottom: 14px; break-inside: avoid; }
    .tone-title { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    .tone-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); border-radius: 10px; overflow: hidden; border: 1px solid rgba(0,0,0,0.08); }
    .tone-chip { padding: 10px 6px; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 11px; font-variant-numeric: tabular-nums; }
    .tone-chip span { font-size: 10px; opacity: 0.85; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
    th, td { border: 1px solid #e5e7eb; padding: 8px; text-align: center; }
    th { background: #f9fafb; font-weight: 600; }
    td strong { display: block; }
    td span { font-size: 11px; color: #6b7280; }
    .cell-diag { background: #f9fafb; color: #9ca3af; }
    .themes-grid { display: grid; gap: 10px; }
    .theme-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; break-inside: avoid; }
    .theme-box { padding: 14px 16px; border-radius: 10px; border: 1px solid; display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
    .theme-tag { font-size: 11px; font-weight: 600; text-transform: uppercase; opacity: 0.7; }
    @page { size: A4; margin: 14mm; }
    @media print {
      body { background: #ffffff; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page { box-shadow: none; padding: 0; max-width: none; }
      .no-print { display: none !important; }
    }
`;

const formatSwatchName = (item, idx) =>
  esc(item?.name || item?.role || `Color ${idx + 1}`);

const renderSwatchCards = (tokens, spotCatalog) =>
  tokens
    .map((item, idx) => {
      if (!item?.rgb) {
        return "";
      }
      const name = formatSwatchName(item, idx);
      const safeHex = esc(item.hex || rgbToHex(item.rgb));
      const textOn = readableText(item.rgb);
      const [l, c, h] = rgbToOklch(item.rgb);
      const oklchStr = `${Math.round(l * 100)}% ${c.toFixed(3)} ${Math.round(h)}°`;
      const cmyk = item.cmykData;
      const cmykStr = cmyk
        ? `${cmyk.c} ${cmyk.m} ${cmyk.y} ${cmyk.k} (TAC ${cmyk.tac}%)`
        : "—";
      const spot = findClosestPantone(item.rgb, { category: spotCatalog });
      const spotStr = spot
        ? esc(
            `${spot.code}${spot.name ? ` (${spot.name})` : ""} (ΔE ${spot.deltaE})`
          )
        : "—";

      return `
        <article class="swatch-card">
          <div class="swatch-hero" style="background:${safeHex};color:${textOn}">
            <span class="swatch-name">${name}</span>
            <span class="swatch-hex">${safeHex}</span>
          </div>
          <dl class="swatch-meta">
            <div><dt>OKLCH</dt><dd>${oklchStr}</dd></div>
            <div><dt>CMYK</dt><dd>${esc(cmykStr)}</dd></div>
            <div><dt>Spot</dt><dd>${spotStr}</dd></div>
          </dl>
        </article>
      `;
    })
    .join("");

const renderTonalRows = (tokens) =>
  tokens
    .map((item, idx) => {
      if (!Array.isArray(item?.shades) || item.shades.length === 0) {
        return "";
      }
      const name = formatSwatchName(item, idx);
      const chips = item.shades
        .map((s) => {
          const hex = rgbToHex(s.rgb);
          const txt = readableText(s.rgb);
          return `<div class="tone-chip" style="background:${hex};color:${txt}"><strong>${esc(s.step)}</strong><span>${hex}</span></div>`;
        })
        .join("");
      return `
        <div class="tone-group">
          <div class="tone-title">${name}</div>
          <div class="tone-strip">${chips}</div>
        </div>
      `;
    })
    .join("");

const renderContrastTable = (tokens) => {
  const headers = tokens
    .map(
      (item, idx) =>
        `<th>${esc(item?.name || item?.role || `C${idx + 1}`)}</th>`
    )
    .join("");

  const rows = tokens
    .map((rowItem, rIdx) => {
      const rowName = formatSwatchName(rowItem, rIdx);
      const cells = tokens
        .map((colItem, cIdx) => {
          if (rIdx === cIdx || !rowItem?.rgb || !colItem?.rgb) {
            return '<td class="cell-diag">—</td>';
          }
          const { r, absLc, wcagLevel } = getContrastPairMetrics(
            colItem.rgb,
            rowItem.rgb
          );
          return `<td><strong>${r.toFixed(2)}:1</strong><span>Lc ${absLc}, ${wcagLevel}</span></td>`;
        })
        .join("");
      return `<tr><th>${rowName}</th>${cells}</tr>`;
    })
    .join("");

  return `<thead><tr><th></th>${headers}</tr></thead><tbody>${rows}</tbody>`;
};

const renderThemeBox = (label, themeTokens, name) => {
  const bg = esc(themeTokens.surfaceBaseHex);
  const fg = esc(themeTokens.textMainHex);
  const border = esc(themeTokens.surfaceCardHex);
  return `
    <div class="theme-box" style="background:${bg};color:${fg};border-color:${border}">
      <span class="theme-tag">${label}</span>
      <strong>${name}</strong>
      <span>Surface ${bg}</span>
    </div>
  `;
};

const renderThemePreviews = (tokens, targetGamut) =>
  tokens
    .slice(0, 3)
    .map((item, idx) => {
      if (!item) {
        return "";
      }
      const resolved = resolveThemeTokens(item, "both", targetGamut);
      if (!(resolved?.light && resolved?.dark)) {
        return "";
      }
      const name = formatSwatchName(item, idx);
      return `
        <div class="theme-pair">
          ${renderThemeBox("Light", resolved.light, name)}
          ${renderThemeBox("Dark", resolved.dark, name)}
        </div>
      `;
    })
    .join("");

/**
 * Generates a self-contained HTML brandbook specification with `@media print` A4 rules.
 * @param {Array<object>} [tokens=[]]
 * @param {object} [settings={}]
 * @returns {string}
 */
export function generateBrandbookHtml(tokens = [], settings = {}) {
  const safeTokens = Array.isArray(tokens) ? tokens : [];
  const targetGamut = settings?.gamutTarget || "p3";
  const spotCatalog = settings?.spotCatalog || "coated";
  const contextOfUse = settings?.contextOfUse || "brand";
  const dateStr = new Date().toISOString().slice(0, 10);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Palette Studio — Color Specification (${dateStr})</title>
  <style>${BRANDBOOK_CSS}</style>
</head>
<body>
  <main class="page">
    <header class="doc-header">
      <div>
        <h1>Color System Brandbook</h1>
        <div class="doc-meta">Generated ${dateStr}, ${safeTokens.length} swatches, Gamut ${esc(targetGamut.toUpperCase())}, Context ${esc(contextOfUse)}</div>
      </div>
      <button class="print-btn no-print" onclick="window.print()" type="button">Print / Save PDF</button>
    </header>
    <section>
      <h2>Core Palette</h2>
      <div class="swatches-grid">${renderSwatchCards(safeTokens, spotCatalog)}</div>
    </section>
    <section>
      <h2>Tonal Scales</h2>
      ${renderTonalRows(safeTokens)}
    </section>
    <section>
      <h2>Contrast Matrix</h2>
      <table>${renderContrastTable(safeTokens)}</table>
    </section>
    <section>
      <h2>Light &amp; Dark Surface Preview</h2>
      <div class="themes-grid">${renderThemePreviews(safeTokens, targetGamut)}</div>
    </section>
  </main>
</body>
</html>
`;
}
