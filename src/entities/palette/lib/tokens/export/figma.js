import { resolveThemeTokens } from "../mapping/theme-mapping.js";
import { normalizeExportInputs } from "./shared.js";
import { toTokenSlug } from "./slug.js";

function toFigmaRgb(rgb) {
  const safe = Array.isArray(rgb) ? rgb : [];
  const r =
    typeof safe[0] === "number" && !Number.isNaN(safe[0])
      ? Math.max(0, Math.min(1, safe[0]))
      : 0;
  const g =
    typeof safe[1] === "number" && !Number.isNaN(safe[1])
      ? Math.max(0, Math.min(1, safe[1]))
      : 0;
  const b =
    typeof safe[2] === "number" && !Number.isNaN(safe[2])
      ? Math.max(0, Math.min(1, safe[2]))
      : 0;
  return {
    r: Number(r.toFixed(4)),
    g: Number(g.toFixed(4)),
    b: Number(b.toFixed(4)),
    a: 1,
  };
}

/**
 * Generates Figma Variables JSON format with Light and Dark modes.
 * @param {Array<object>} [tokens=[]]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
const buildFigmaModeValues = (lightRgb, darkRgb, includeLight, includeDark) => {
  const valuesByMode = {};
  if (includeLight) {
    valuesByMode["mode-light"] = toFigmaRgb(lightRgb);
  }
  if (includeDark) {
    valuesByMode["mode-dark"] = toFigmaRgb(darkRgb);
  }
  if (Object.keys(valuesByMode).length === 0) {
    valuesByMode["mode-light"] = toFigmaRgb(lightRgb);
  }
  return valuesByMode;
};

const appendFigmaTokenVariables = (
  vars,
  item,
  i,
  targetGamut,
  includeLight,
  includeDark
) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const resolved = resolveThemeTokens(item, "both", targetGamut);
  const validItemRgb =
    Array.isArray(item.rgb) && item.rgb.length >= 3 ? item.rgb : null;
  const lightRgb = validItemRgb || resolved?.light?.interactive || [0, 0, 0];
  const darkRgb = resolved?.dark?.interactive || item.rgb || [0, 0, 0];
  const label = item.name || item.role || `Color ${i + 1}`;

  vars.push({
    id: `var-color-${slug}`,
    name: `Color/${label}`,
    type: "COLOR",
    resolvedType: "COLOR",
    valuesByMode: buildFigmaModeValues(
      lightRgb,
      darkRgb,
      includeLight,
      includeDark
    ),
    description: `${item.name || item.role} with Light & Dark mode mapping`,
  });

  for (const s of item.shades || []) {
    if (!(s?.step && s.rgb)) {
      continue;
    }
    vars.push({
      id: `var-color-${slug}-${s.step}`,
      name: `${item.name || item.role}/${s.step}`,
      type: "COLOR",
      resolvedType: "COLOR",
      valuesByMode: buildFigmaModeValues(
        s.rgb,
        s.rgb,
        includeLight,
        includeDark
      ),
    });
  }
};

export function generateFigmaVariablesJson(
  tokens = [],
  targetGamut = "p3",
  options = {}
) {
  const { safeTokens, includeLight, includeDark } = normalizeExportInputs(
    tokens,
    options
  );

  const modes = {};
  if (includeLight) {
    modes["mode-light"] = "Light Mode";
  }
  if (includeDark) {
    modes["mode-dark"] = "Dark Mode";
  }
  if (Object.keys(modes).length === 0) {
    modes["mode-light"] = "Light Mode";
  }

  const vars = [];
  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendFigmaTokenVariables(
        vars,
        item,
        i,
        targetGamut,
        includeLight,
        includeDark
      );
    }
  }
  return JSON.stringify(
    {
      version: "1.0",
      modes,
      variables: vars,
    },
    null,
    2
  );
}
