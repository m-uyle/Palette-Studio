/**
 * Tonal Scale Formats
 * Reference lightness (Lr) and chroma envelope presets for standard tonal scale systems.
 */

export const TONAL_SCALE_FORMATS = Object.freeze({
  "50-950": Object.freeze({
    id: "50-950",
    label: "50–950",
    steps: [
      "50",
      "100",
      "200",
      "300",
      "400",
      "500",
      "600",
      "700",
      "800",
      "900",
      "950",
    ],
    refLr: [0.965, 0.92, 0.84, 0.75, 0.65, 0.56, 0.46, 0.37, 0.28, 0.19, 0.12],
    stepEnvelope: [
      0.28, 0.44, 0.64, 0.82, 0.94, 1.0, 0.96, 0.88, 0.76, 0.62, 0.46,
    ],
  }),
  "100-900": Object.freeze({
    id: "100-900",
    label: "100–900",
    steps: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
    refLr: [0.92, 0.84, 0.75, 0.65, 0.56, 0.46, 0.37, 0.28, 0.19],
    stepEnvelope: [0.44, 0.64, 0.82, 0.94, 1.0, 0.96, 0.88, 0.76, 0.62],
  }),
  "radix-12": Object.freeze({
    id: "radix-12",
    label: "Radix 1–12",
    steps: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
    refLr: [
      0.985, 0.965, 0.93, 0.885, 0.835, 0.775, 0.705, 0.62, 0.54, 0.48, 0.36,
      0.17,
    ],
    stepEnvelope: [
      0.16, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.94, 1.0, 0.96, 0.82, 0.56,
    ],
  }),
  "md3-13": Object.freeze({
    id: "md3-13",
    label: "MD3 0–100",
    steps: [
      "100",
      "99",
      "95",
      "90",
      "80",
      "70",
      "60",
      "50",
      "40",
      "30",
      "20",
      "10",
      "0",
    ],
    refLr: [
      0.995, 0.985, 0.955, 0.91, 0.825, 0.73, 0.63, 0.53, 0.43, 0.33, 0.225,
      0.125, 0.03,
    ],
    stepEnvelope: [
      0.06, 0.14, 0.28, 0.44, 0.68, 0.86, 0.96, 1.0, 0.96, 0.88, 0.74, 0.52,
      0.18,
    ],
  }),
});

/**
 * Resolves a tonal scale format definition, falling back to `50-950`.
 * @param {string} [format="50-950"]
 * @returns {typeof TONAL_SCALE_FORMATS["50-950"]}
 */
export const resolveTonalFormat = (format) =>
  TONAL_SCALE_FORMATS[format] ?? TONAL_SCALE_FORMATS["50-950"];
