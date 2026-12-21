/**
 * TAC & Print Gamut Badge Presenter
 * Maps FOGRA39L CMYK metrics to UI badge descriptors (data-tone matching status-badges.css).
 */

const DEFAULT_MAX_TAC = 300;
const HEAVY_TAC_THRESHOLD = 285;

const UNKNOWN_INK_BADGE = Object.freeze({
  label: "Unknown Ink",
  tone: "warning",
  title: "Total ink coverage unavailable (invalid input)",
});

/**
 * Returns UI badge descriptor based on print viability and ink coverage.
 * @param {{ tac: number, inPrintGamut?: boolean, maxTAC?: number }} cmykData
 * @returns {{ label: string, tone: "safe" | "warning" | "critical", title: string }}
 */
export const getTacBadgeInfo = (cmykData) => {
  if (!cmykData || typeof cmykData !== "object" || Array.isArray(cmykData)) {
    return { ...UNKNOWN_INK_BADGE };
  }

  const rawTac = cmykData.tac;
  if (typeof rawTac !== "number" || !Number.isFinite(rawTac)) {
    return { ...UNKNOWN_INK_BADGE };
  }

  const tac = Math.max(0, Math.round(rawTac));
  const rawMaxTac = cmykData.maxTAC;
  const maxTac =
    typeof rawMaxTac === "number" && Number.isFinite(rawMaxTac) && rawMaxTac > 0
      ? Math.round(rawMaxTac)
      : DEFAULT_MAX_TAC;
  const inPrintGamut = cmykData.inPrintGamut !== false;

  if (!inPrintGamut) {
    return {
      visible: true,
      label: "Out of gamut!",
      tone: "critical",
      title: `Exceeds FOGRA39 print gamut (Ink ${tac}%, limit ${maxTac}%). Click to clamp Chroma`,
    };
  }
  if (tac > maxTac) {
    return {
      visible: true,
      label: `Over ${tac}%`,
      tone: "critical",
      title: `Exceeds ${maxTac}% Total Ink Limit (${tac}%)`,
    };
  }
  if (tac > HEAVY_TAC_THRESHOLD) {
    return {
      visible: true,
      label: `Heavy ${tac}%`,
      tone: "warning",
      title: `Heavy ink coverage: ${tac}% (limit ${maxTac}%)`,
    };
  }
  return {
    visible: false,
    label: "",
    tone: "safe",
    title: `FOGRA39 print safe (Total Ink ${tac}%, limit ${maxTac}%)`,
  };
};
