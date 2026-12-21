/**
 * Palette Studio - Mobile Export Generators
 * Generates SwiftUI (Color extension), Jetpack Compose (Color.kt), and Flutter (app_colors.dart).
 */

import { rgbToHex } from "../../color/conversions.js";
import { resolveThemeTokens } from "../mapping/theme-mapping.js";
import { toTokenSlug } from "./slug.js";

const NON_ALNUM_RE = /[^a-zA-Z0-9]+/u;
const LEADING_HASH_RE = /^#/u;

const toIdentifier = (slug, pascal = false) => {
  const parts = String(slug || "color")
    .split(NON_ALNUM_RE)
    .filter(Boolean);
  if (parts.length === 0) {
    return pascal ? "ColorToken" : "colorToken";
  }
  return parts
    .map((part, idx) => {
      const lower = part.toLowerCase();
      if (idx === 0 && !pascal) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
};

const toRgbBytes = (rgb) => {
  if (!Array.isArray(rgb) || rgb.length < 3) {
    return [0, 0, 0];
  }
  const scale = rgb[0] > 1.05 || rgb[1] > 1.05 || rgb[2] > 1.05 ? 1 : 255;
  return [
    Math.round(Math.max(0, Math.min(255, rgb[0] * scale))),
    Math.round(Math.max(0, Math.min(255, rgb[1] * scale))),
    Math.round(Math.max(0, Math.min(255, rgb[2] * scale))),
  ];
};

const hexToArgbLiteral = (hex) =>
  `0xFF${String(hex || "#000000")
    .replace(LEADING_HASH_RE, "")
    .toUpperCase()}`;

/**
 * Generates a SwiftUI `Color` extension with tonal scale steps.
 * @param {Array<object>} [tokens=[]]
 * @param {"srgb"|"p3"|"rec2020"} [targetGamut="p3"]
 * @param {{ includeLight?: boolean, includeDark?: boolean }} [options={}]
 * @returns {string}
 */
const formatSwiftColor = (space, rgb) => {
  const [r, g, b] = toRgbBytes(rgb);
  return `Color(${space}, red: ${(r / 255).toFixed(4)}, green: ${(g / 255).toFixed(4)}, blue: ${(b / 255).toFixed(4)}, opacity: 1.0)`;
};

const appendSwiftUiToken = (
  lines,
  item,
  i,
  targetGamut,
  includeLight,
  includeDark
) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const id = toIdentifier(slug, false);
  const space = targetGamut === "p3" ? ".displayP3" : ".sRGB";
  lines.push(`  static let ${id} = ${formatSwiftColor(space, item.rgb)}`);

  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      lines.push(
        `  static let ${id}${s.step} = ${formatSwiftColor(space, s.rgb)}`
      );
    }
  }

  const resolved = resolveThemeTokens(item, "both", targetGamut);
  if (includeLight && resolved?.light) {
    lines.push(
      `  static let ${id}LightSurface = ${formatSwiftColor(space, resolved.light.surfaceBaseRgb)}`
    );
  }
  if (includeDark && resolved?.dark) {
    lines.push(
      `  static let ${id}DarkSurface = ${formatSwiftColor(space, resolved.dark.surfaceBaseRgb)}`
    );
  }
};

export function generateSwiftUI(tokens = [], targetGamut = "p3", options = {}) {
  const safeTokens = Array.isArray(tokens) ? tokens : [];
  const { includeLight = true, includeDark = true } = options || {};
  const lines = [
    "// Palette Studio - SwiftUI Color Tokens",
    "import SwiftUI",
    "",
    "extension Color {",
  ];

  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendSwiftUiToken(
        lines,
        item,
        i,
        targetGamut,
        includeLight,
        includeDark
      );
    }
  }

  lines.push("}");
  return `${lines.join("\n")}\n`;
}

const appendComposeToken = (
  lines,
  item,
  i,
  targetGamut,
  includeLight,
  includeDark
) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const id = toIdentifier(slug, true);
  const hex = item.hex || (item.rgb ? rgbToHex(item.rgb) : "#000000");
  lines.push(`val ${id} = Color(${hexToArgbLiteral(hex)})`);

  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      lines.push(
        `val ${id}${s.step} = Color(${hexToArgbLiteral(rgbToHex(s.rgb))})`
      );
    }
  }

  const resolved = resolveThemeTokens(item, "both", targetGamut);
  if (includeLight && resolved?.light) {
    lines.push(
      `val ${id}LightSurface = Color(${hexToArgbLiteral(resolved.light.surfaceBaseHex)})`
    );
  }
  if (includeDark && resolved?.dark) {
    lines.push(
      `val ${id}DarkSurface = Color(${hexToArgbLiteral(resolved.dark.surfaceBaseHex)})`
    );
  }
  lines.push("");
};

export function generateCompose(tokens = [], targetGamut = "p3", options = {}) {
  const safeTokens = Array.isArray(tokens) ? tokens : [];
  const { includeLight = true, includeDark = true } = options || {};
  const lines = [
    "// Palette Studio - Jetpack Compose Color.kt",
    "package com.palettestudio.theme",
    "",
    "import androidx.compose.ui.graphics.Color",
    "",
  ];

  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendComposeToken(
        lines,
        item,
        i,
        targetGamut,
        includeLight,
        includeDark
      );
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

const appendFlutterToken = (lines, item, i) => {
  const slug = toTokenSlug(item.name || item.role, i);
  const id = toIdentifier(slug, false);
  const hex = item.hex || (item.rgb ? rgbToHex(item.rgb) : "#000000");
  lines.push(`  static const Color ${id} = Color(${hexToArgbLiteral(hex)});`);

  for (const s of item.shades || []) {
    if (s?.step && s.rgb) {
      lines.push(
        `  static const Color ${id}${s.step} = Color(${hexToArgbLiteral(rgbToHex(s.rgb))});`
      );
    }
  }
};

const resolveTokenHex = (item, fallback) =>
  item?.hex || (item?.rgb ? rgbToHex(item.rgb) : fallback);

const appendFlutterScheme = (
  lines,
  label,
  ctor,
  primaryHex,
  secondaryHex,
  surface
) => {
  lines.push("");
  lines.push(`  static final ColorScheme ${label} = ${ctor}(`);
  lines.push(`    primary: Color(${hexToArgbLiteral(primaryHex)}),`);
  lines.push(`    secondary: Color(${hexToArgbLiteral(secondaryHex)}),`);
  lines.push(`    surface: Color(${hexToArgbLiteral(surface)}),`);
  lines.push("  );");
};

export function generateFlutter(tokens = [], targetGamut = "p3", options = {}) {
  const safeTokens = Array.isArray(tokens) ? tokens : [];
  const { includeLight = true, includeDark = true } = options || {};
  const lines = [
    "// Palette Studio - Flutter Color Tokens",
    "import 'package:flutter/material.dart';",
    "",
    "abstract final class AppColors {",
  ];

  for (const [i, item] of safeTokens.entries()) {
    if (item) {
      appendFlutterToken(lines, item, i);
    }
  }

  const primaryHex = resolveTokenHex(safeTokens[0], "#3B82F6");
  const secondaryHex = resolveTokenHex(safeTokens[1], primaryHex);
  const primaryResolved = safeTokens[0]
    ? resolveThemeTokens(safeTokens[0], "both", targetGamut)
    : null;

  if (includeLight) {
    appendFlutterScheme(
      lines,
      "lightScheme",
      "ColorScheme.light",
      primaryHex,
      secondaryHex,
      primaryResolved?.light?.surfaceBaseHex || "#FFFFFF"
    );
  }

  if (includeDark) {
    appendFlutterScheme(
      lines,
      "darkScheme",
      "ColorScheme.dark",
      primaryHex,
      secondaryHex,
      primaryResolved?.dark?.surfaceBaseHex || "#121318"
    );
  }

  lines.push("}");
  return `${lines.join("\n")}\n`;
}
