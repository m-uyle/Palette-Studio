/**
 * Tonal Shade Strip Preview component.
 * Renders clickable shade chips with anchor highlight, optional contrast scores,
 * and click-to-copy HEX feedback.
 */

import {
  getHarmonicActivePillColors,
  readableText,
  rgbToHex,
} from "../../../entities/palette/index.js";
import { esc } from "../../../shared/lib/escape-html.js";
import { clipboardService } from "../../../shared/platform/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import { WCAG_METRIC } from "../model/gamut-constants.js";

const formatShadeScore = (shade, isContrast, metric) => {
  if (!(isContrast && Number.isFinite(shade.actualContrast))) {
    return "";
  }
  const prefix = shade.reachable === false ? "max " : "";
  if (metric === WCAG_METRIC) {
    return `${prefix}${shade.actualContrast.toFixed(1)}:1`;
  }
  return `${prefix || "Lc "}${Math.round(shade.actualContrast)}`;
};

const renderShadeChipHtml = (it, activeName) => {
  const pillVars = it.pill
    ? `--anchor-pill-bg:${it.pill.bg};--anchor-pill-fg:${it.pill.fg};`
    : "";
  const sub = it.score ? `<small>${it.score}</small>` : "";
  const warnCls = it.unreachable ? " is-unreachable" : "";
  const warnTitle = it.unreachable
    ? " (target contrast unreachable on this background)"
    : "";
  const stepEsc = esc(it.step);
  return `<button class="gamut-shade-chip${it.isAnchor ? " is-anchor" : ""}${warnCls}" data-copy-hex="${it.hex}" data-copy-label="${esc(activeName)} ${stepEsc}" style="background-color:${it.hex};color:${it.txt};${pillVars}" title="${stepEsc} (${it.hex})${it.score ? `, ${it.score}` : ""}${warnTitle}" type="button"><span>${stepEsc}</span>${sub}</button>`;
};

/**
 * Wires the tonal shade strip preview inside `stripEl`.
 * @param {HTMLElement|null} stripEl
 * @returns {{ sync: Function, destroy: Function }}
 */
export const createShadeStrip = (stripEl) => {
  let prevSig = "";

  const onStripClick = async (e) => {
    const chip = e.target.closest("[data-copy-hex]");
    if (!chip) {
      return;
    }
    const hex = chip.dataset.copyHex;
    const label = chip.dataset.copyLabel || "Shade";
    const ok = await clipboardService.copy(hex);
    if (ok) {
      showToast(`Copied ${label} (${hex})`);
    }
  };

  stripEl?.addEventListener("click", onStripClick);

  return {
    sync(shades, activeName, isContrast, metric) {
      if (!stripEl) {
        return;
      }
      stripEl.classList.toggle("is-contrast", isContrast);
      const items = shades.map((s) => ({
        step: s.step,
        hex: rgbToHex(s.rgb),
        txt: readableText(s.rgb),
        pill: s.isAnchor ? getHarmonicActivePillColors(s.rgb) : null,
        isAnchor: s.isAnchor,
        score: formatShadeScore(s, isContrast, metric),
        unreachable: isContrast && s.reachable === false,
      }));
      const sig = `${activeName}|${items
        .map(
          (it) =>
            `${it.step}:${it.hex}:${it.score}:${it.unreachable ? 1 : 0}:${it.isAnchor ? `${it.pill.bg}/${it.pill.fg}` : 0}`
        )
        .join("|")}`;
      if (sig !== prevSig) {
        prevSig = sig;
        stripEl.innerHTML = items
          .map((it) => renderShadeChipHtml(it, activeName))
          .join("");
      }
    },
    destroy() {
      stripEl?.removeEventListener("click", onStripClick);
    },
  };
};
