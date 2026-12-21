import { clamp, rgbToHex } from "../../color/conversions.js";
import { generateBivariateMatrix } from "../../datavis/bivariate.js";
import { generateCyclicScale } from "../../datavis/cyclic.js";
import {
  findBestOpposingPairs,
  generateDivergingScale,
} from "../../datavis/diverging.js";
import { generateSingleHueScale } from "../../datavis/sequential.js";
import { toTokenSlug } from "./slug.js";

const QGIS_SAFE_NAME_RE = /[^a-zA-Z0-9_]/gu;

const extractValidSeries = (colors, colorNames) => {
  const rawColors = Array.isArray(colors) ? colors : [];
  const rawNames = Array.isArray(colorNames) ? colorNames : [];
  const validPairs = [];
  for (const [i, c] of rawColors.entries()) {
    if (
      Array.isArray(c) &&
      c.length >= 3 &&
      !Number.isNaN(c[0]) &&
      !Number.isNaN(c[1]) &&
      !Number.isNaN(c[2])
    ) {
      validPairs.push({
        color: [Number(c[0]) || 0, Number(c[1]) || 0, Number(c[2]) || 0],
        name: String(rawNames[i] || `Series ${i + 1}`),
      });
    }
  }
  return validPairs;
};

const formatDataVisD3 = ({
  categorical,
  sequential,
  diverging,
  cyclic,
  bivariate,
  namePoleA,
  namePoleB,
}) => {
  let out = "// D3.js Color Scales (OKLCH)\n";
  out += "import * as d3 from 'd3';\n\n";
  out +=
    "// Categorical Scale\nexport const categoricalScale = d3.scaleOrdinal()\n";
  out += `  .range(${JSON.stringify(
    categorical.map((c) => c.hex),
    null,
    2
  )});\n\n`;
  out += "// Sequential Color Scales\nexport const sequentialScales = {\n";
  for (const s of sequential) {
    out += `  ${JSON.stringify(s.name)}: d3.interpolateRgbBasis(${JSON.stringify(s.hexes)}),\n`;
  }
  out += "};\n\n";
  out += `// Diverging Scale (${namePoleA} ↔ ${namePoleB})\nexport const divergingScale = d3.scaleDiverging()\n`;
  out += `  .interpolator(d3.interpolateRgbBasis(${JSON.stringify(diverging.hexes)}))\n  .domain([-1, 0, 1]);\n\n`;
  out +=
    "// Cyclic Angular Scale (0° ↔ 360° closed loop)\nexport const cyclicScales = {\n";
  for (const c of cyclic) {
    out += `  ${JSON.stringify(c.name)}: d3.interpolateRgbBasisClosed(${JSON.stringify(c.hexes)}),\n`;
  }
  out += "};\n\n";
  out += `// Bivariate 3x3 Choropleth Matrix (${namePoleA} × ${namePoleB})\nexport const bivariateMatrix = ${JSON.stringify(bivariate.matrix, null, 2)};\n`;
  return out;
};

const formatDataVisPython = ({
  categorical,
  sequential,
  diverging,
  bivariate,
  namePoleA,
  namePoleB,
}) => {
  let out =
    "# Python Data Visualization Scales (Matplotlib, Seaborn, GeoPandas)\n";
  out += "from matplotlib.colors import ListedColormap\n\n";
  out += `# Categorical Palette\ncategorical_palette = ${JSON.stringify(
    categorical.map((c) => c.hex),
    null,
    4
  )}\n\n`;
  out += "# Sequential Colormaps\nsequential_colormaps = {\n";
  for (const s of sequential) {
    out += `    ${JSON.stringify(s.name)}: ListedColormap(${JSON.stringify(s.hexes)}, name=${JSON.stringify(s.name)}),\n`;
  }
  out += "}\n\n";
  out += `# Diverging Colormap (${namePoleA} ↔ ${namePoleB})\ndiverging_cmap = ListedColormap(${JSON.stringify(diverging.hexes)}, name="diverging")\n\n`;
  out += `# Bivariate 3x3 Matrix\nbivariate_matrix = ${JSON.stringify(bivariate.matrix, null, 4)}\n`;
  return out;
};

const buildQgisRamp = (name, hexes) => {
  if (hexes.length < 2) {
    return "";
  }
  const stops = hexes
    .slice(1, -1)
    .map((h, i) => `${((i + 1) / (hexes.length - 1)).toFixed(4)};${h}`)
    .join(":");
  let xml = `  <colorramp type="gradient" name="${name}">\n`;
  xml += `    <prop k="color1" v="${hexes[0]}"/>\n`;
  xml += `    <prop k="color2" v="${hexes.at(-1)}"/>\n`;
  xml += `    <prop k="discrete" v="0"/>\n`;
  xml += `    <prop k="rampType" v="gradient"/>\n`;
  if (stops) {
    xml += `    <prop k="stops" v="${stops}"/>\n`;
  }
  xml += "  </colorramp>\n";
  return xml;
};

const formatDataVisQgis = ({ sequential, diverging }) => {
  let xml = `<!DOCTYPE qgis_colorramps>\n<qgis_colorramps version="1.0">\n`;
  for (const s of sequential) {
    const safeName = s.name.replace(QGIS_SAFE_NAME_RE, "_");
    xml += buildQgisRamp(`PS_Seq_${safeName}`, s.hexes);
  }
  xml += buildQgisRamp("PS_Diverging", diverging.hexes);
  xml += "</qgis_colorramps>\n";
  return xml;
};

const formatDataVisCss = ({
  categorical,
  sequential,
  diverging,
  bivariate,
}) => {
  let css = "/* Data Visualization Scales */\n:root {\n";
  css += "  /* Categorical Series */\n";
  for (const [idx, c] of categorical.entries()) {
    css += `  --datavis-cat-${idx + 1}: ${c.hex}; /* ${c.name} */\n`;
  }
  css += "\n  /* Sequential Ramps */\n";
  for (const [sIdx, s] of sequential.entries()) {
    const slug = toTokenSlug(s.name, sIdx);
    for (const [idx, hex] of s.hexes.entries()) {
      css += `  --datavis-seq-${slug}-${idx + 1}: ${hex};\n`;
    }
    css += "\n";
  }
  css += "  /* Diverging Scale */\n";
  for (const [idx, hex] of diverging.hexes.entries()) {
    css += `  --datavis-div-${idx + 1}: ${hex};\n`;
  }
  css += "\n  /* Bivariate 3x3 Choropleth Matrix */\n";
  for (const [rIdx, row] of bivariate.matrix.entries()) {
    const y = 3 - rIdx;
    for (const [cIdx, hex] of row.entries()) {
      css += `  --datavis-biv-x${cIdx + 1}y${y}: ${hex};\n`;
    }
  }
  css += "}\n";
  return css;
};

const DATAVIS_FORMATTERS = {
  d3: formatDataVisD3,
  python: formatDataVisPython,
  qgis: formatDataVisQgis,
  json: ({ categorical, sequential, diverging, cyclic, bivariate }) =>
    JSON.stringify(
      { categorical, sequential, diverging, cyclic, bivariate },
      null,
      2
    ),
  css: formatDataVisCss,
};

/**
 * Formats DataVis export code for D3.js, Python, QGIS XML, JSON, and CSS.
 * @param {Array<[number, number, number]>} [colors=[]]
 * @param {Array<string>} [colorNames=[]]
 * @param {"d3"|"python"|"qgis"|"json"|"css"} [format="d3"]
 * @param {number} [steps=7]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @returns {string}
 */
export function generateDataVisExport(
  colors = [],
  colorNames = [],
  format = "d3",
  steps = 7,
  targetGamut = "p3"
) {
  const formatter = DATAVIS_FORMATTERS[format];
  if (!formatter) {
    return "";
  }

  const validPairs = extractValidSeries(colors, colorNames);
  if (validPairs.length === 0) {
    return "";
  }

  const safeColors = validPairs.map((p) => p.color);
  const safeNames = validPairs.map((p) => p.name);
  const safeSteps = clamp(Math.floor(Number(steps) || 7), 3, 21);

  const opposingPairs = findBestOpposingPairs(safeColors, safeNames);
  const poleA = opposingPairs[0]?.idxA ?? 0;
  const poleB = opposingPairs[0]?.idxB ?? Math.max(0, safeColors.length - 1);
  const namePoleA = safeNames[poleA];
  const namePoleB = safeNames[poleB];

  const sequential = validPairs.map((p) => ({
    name: p.name,
    hexes: generateSingleHueScale(p.color, safeSteps, { targetGamut }).map(
      (s) => s.hex
    ),
  }));

  const divScale = generateDivergingScale(
    safeColors[poleA],
    safeColors[poleB],
    safeSteps,
    { targetGamut }
  );
  const diverging = {
    name: `${namePoleA} to ${namePoleB}`,
    poleA: namePoleA,
    poleB: namePoleB,
    hexes: divScale.map((s) => s.hex),
  };

  const categorical =
    format === "qgis"
      ? []
      : validPairs.map((p) => ({ name: p.name, hex: rgbToHex(p.color) }));

  const cyclic =
    format === "d3" || format === "json"
      ? [
          {
            name: "Harmonic Wheel",
            hexes: generateCyclicScale(safeColors, 12, "harmonic-wheel", {
              targetGamut,
            }).map((s) => s.hex),
          },
        ]
      : [];

  const bivariate =
    format === "qgis"
      ? null
      : {
          name: `${namePoleA} x ${namePoleB}`,
          poleX: namePoleA,
          poleY: namePoleB,
          matrix: generateBivariateMatrix(
            safeColors[poleA],
            safeColors[poleB],
            3,
            { targetGamut }
          ).rows.map((r) => r.map((c) => c.hex)),
        };

  return formatter({
    categorical,
    sequential,
    diverging,
    cyclic,
    bivariate,
    namePoleA,
    namePoleB,
  });
}
