/**
 * Palette Studio - In-Situ Micro-Interaction Feedback Primitive
 * Stores active timers and original text/value in a WeakMap (zero DOM expandos).
 */

const DEFAULT_FEEDBACK_TEXT = "Copied!";
const DEFAULT_FEEDBACK_DURATION_MS = 700;
const FEEDBACK_TARGET_SELECTOR = "[data-feedback-target]";

const noop = () => {
  /* no-op */
};

/**
 * @typedef {Object} FeedbackState
 * @property {ReturnType<typeof setTimeout>|null} timer
 * @property {string|undefined} [origText]
 * @property {string|undefined} [origVal]
 * @property {AbortController|null} [inputAbort]
 */

/** @type {WeakMap<HTMLElement, FeedbackState>} */
const feedbackState = new WeakMap();

/**
 * Checks whether a DOM node is a text-bearing form control.
 * @param {Element|null} node
 * @returns {node is HTMLInputElement|HTMLTextAreaElement}
 */
const isEditableControl = (node) =>
  node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement;

/**
 * Resolves the target node whose text/value should temporarily show feedback.
 * @param {HTMLElement} el
 * @returns {HTMLElement|null}
 */
const resolveFeedbackTarget = (el) => {
  if (el.matches(FEEDBACK_TARGET_SELECTOR)) {
    return el;
  }
  return el.querySelector(FEEDBACK_TARGET_SELECTOR);
};

/**
 * Clears any pending timer and aborts active listeners for a feedback entry.
 * @param {FeedbackState} state
 */
const resetFeedbackTimers = (state) => {
  if (state.timer !== null) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  if (state.inputAbort) {
    state.inputAbort.abort();
    state.inputAbort = null;
  }
};

/**
 * Triggers in-situ micro-interaction feedback on an interactive element.
 * Temporarily replaces `[data-feedback-target]` text/value or flashes the element.
 *
 * @param {HTMLElement} el - Target container or control element.
 * @param {string} [customText="Copied!"] - Temporary label to display.
 * @param {number} [durationMs=700] - Duration in milliseconds.
 * @param {Object} [options={}]
 * @param {AbortSignal} [options.signal] - Optional signal to cancel feedback on teardown.
 * @returns {() => void} Cleanup/cancel function.
 */
export const triggerInSituFeedback = (
  el,
  customText = DEFAULT_FEEDBACK_TEXT,
  durationMs = DEFAULT_FEEDBACK_DURATION_MS,
  options = {}
) => {
  if (!(el instanceof HTMLElement) || options?.signal?.aborted) {
    return noop;
  }

  const safeDurationMs =
    Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : DEFAULT_FEEDBACK_DURATION_MS;

  let state = feedbackState.get(el);
  if (state) {
    resetFeedbackTimers(state);
  } else {
    state = { timer: null, inputAbort: null };
    feedbackState.set(el, state);
  }

  el.classList.remove("in-situ-flash");
  el.classList.add("in-situ-copied");

  const targetEl = resolveFeedbackTarget(el);
  const targetIsInput = isEditableControl(targetEl);
  const listenerAbort = new AbortController();
  state.inputAbort = listenerAbort;

  const cancel = () => {
    const current = feedbackState.get(el);
    if (!current || current.inputAbort !== listenerAbort) {
      return;
    }

    resetFeedbackTimers(current);
    el.classList.remove("in-situ-copied", "in-situ-flash");

    if (targetEl && !targetIsInput && current.origText !== undefined) {
      if (targetEl.textContent === customText) {
        targetEl.textContent = current.origText;
      }
      current.origText = undefined;
    }

    if (targetEl && targetIsInput && current.origVal !== undefined) {
      if (targetEl.value === customText) {
        targetEl.value = current.origVal;
      }
      current.origVal = undefined;
    }
  };

  if (options?.signal) {
    options.signal.addEventListener("abort", cancel, {
      once: true,
      signal: listenerAbort.signal,
    });
  }

  if (targetEl && targetIsInput && document.activeElement !== targetEl) {
    if (state.origVal === undefined && targetEl.value !== customText) {
      state.origVal = targetEl.value;
    }
    targetEl.value = customText;
    targetEl.addEventListener("focus", cancel, {
      once: true,
      signal: listenerAbort.signal,
    });
    targetEl.addEventListener("input", cancel, {
      once: true,
      signal: listenerAbort.signal,
    });
  } else if (targetEl && !targetIsInput) {
    if (state.origText === undefined && targetEl.textContent !== customText) {
      state.origText = targetEl.textContent;
    }
    targetEl.textContent = customText;
  } else {
    el.classList.add("in-situ-flash");
  }

  state.timer = setTimeout(cancel, safeDurationMs);
  return cancel;
};
