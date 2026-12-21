/**
 * Unipolar Pill Fill Slider Primitive
 * Reusable horizontal pill-shaped range slider with left-to-right fill bar,
 * accessible focus ring, tabular value badge, and aria-valuetext syncing.
 */

const clampPct = (pct) => Math.max(0, Math.min(100, pct));

/**
 * Computes and applies the left-to-right fill percentage (`--slider-pct`)
 * and optional `aria-valuetext` on a pill slider input.
 * @param {HTMLInputElement|null} input
 * @param {string} [valueText]
 */
export const syncPillSliderPercent = (input, valueText) => {
  if (!input) {
    return;
  }
  const min = Number(input.min || 0);
  const max = Number(input.max || 1);
  const val = Number(input.value);
  const pct = clampPct(max > min ? ((val - min) / (max - min)) * 100 : 50);
  input.closest(".pill-slider")?.style.setProperty("--slider-pct", `${pct}%`);
  if (valueText !== undefined) {
    input.setAttribute("aria-valuetext", valueText);
  }
};

/**
 * Initializes fill percentages for all `.pill-slider-input` elements in `root`.
 * @param {ParentNode|null} root
 */
export const initPillSliders = (root) => {
  if (!root) {
    return;
  }
  for (const input of root.querySelectorAll(".pill-slider-input")) {
    syncPillSliderPercent(input);
  }
};

/**
 * Renders HTML markup for a labeled unipolar pill fill slider row.
 * @param {{ label: string, attr: string, key: string, min: number, max: number, step: number, value: number, text: string, rowClass?: string, labelClass?: string }} config
 * @returns {string}
 */
export const renderPillSliderRow = ({
  label,
  attr,
  key,
  min,
  max,
  step,
  value,
  text,
  rowClass = "pill-slider-row",
  labelClass = "pill-slider-label",
}) => `
  <label class="${rowClass}">
    <span class="${labelClass}">${label}</span>
    <span class="pill-slider">
      <span aria-hidden="true" class="pill-slider-fill"></span>
      <input aria-valuetext="${text}" class="pill-slider-input" data-${attr}-key="${key}" max="${max}" min="${min}" name="pill-${attr}-${key}" step="${step}" type="range" value="${value}">
      <span class="pill-slider-val" data-${attr}-val="${key}">${text}</span>
    </span>
  </label>
`;

/**
 * Syncs a rendered pill slider's bounds, value, fill bar, and text readout
 * without disrupting the user while the input has focus.
 * @param {ParentNode|null} root
 * @param {string} attr
 * @param {string} key
 * @param {{ min?: number, max?: number, step?: number, val: number }} spec
 * @param {string} formattedText
 */
export const syncPillSliderControl = (root, attr, key, spec, formattedText) => {
  const input = root?.querySelector(`input[data-${attr}-key="${key}"]`);
  const valEl = root?.querySelector(`[data-${attr}-val="${key}"]`);
  if (!input || document.activeElement === input) {
    return;
  }
  if (spec.min !== undefined) {
    input.min = String(spec.min);
  }
  if (spec.max !== undefined) {
    input.max = String(spec.max);
  }
  if (spec.step !== undefined) {
    input.step = String(spec.step);
  }
  input.value = String(spec.val);
  syncPillSliderPercent(input, formattedText);
  if (valEl) {
    valEl.textContent = formattedText;
  }
};
