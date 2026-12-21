/**
 * Palette Studio v2.0 - Toast Notifications Service
 * Displays a lightweight non-intrusive notification pill at the top of the workspace.
 */

import {
  closeManualPopover,
  openManualPopover,
} from "../../lib/manual-popover.js";

const DEFAULT_TOAST_DURATION_MS = 2200;
const TOAST_TYPES = new Set(["info", "warning", "error"]);
const TOAST_MODIFIER_CLASSES = ["toast-notice--warning", "toast-notice--error"];

let toastTimeout = null;
let announceFrame = null;

const noop = () => {
  /* intentionally empty */
};

const hasDocument = () =>
  typeof document !== "undefined" && Boolean(document.body);

const normalizeToastType = (value, fallback = "info") =>
  typeof value === "string" && TOAST_TYPES.has(value) ? value : fallback;

const resolveDurationMs = (rawDuration) =>
  typeof rawDuration === "number" &&
  Number.isFinite(rawDuration) &&
  rawDuration >= 0
    ? rawDuration
    : DEFAULT_TOAST_DURATION_MS;

const getLiveRegion = (isError) => {
  if (!hasDocument()) {
    return null;
  }
  const id = isError ? "toast-live-assertive" : "toast-live-polite";
  let region = document.querySelector(`#${id}`);
  if (!region) {
    region = document.createElement("div");
    region.id = id;
    region.className = "toast-sr-only";
    region.setAttribute("role", isError ? "alert" : "status");
    region.setAttribute("aria-live", isError ? "assertive" : "polite");
    region.setAttribute("aria-atomic", "true");
    document.body.appendChild(region);
  }
  return region;
};

const clearAnnounceFrame = () => {
  if (announceFrame !== null && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(announceFrame);
    announceFrame = null;
  }
};

const announceMessage = (message, type) => {
  clearAnnounceFrame();
  const region = getLiveRegion(type === "error");
  if (!region) {
    return;
  }
  region.textContent = "";
  if (typeof requestAnimationFrame === "function") {
    announceFrame = requestAnimationFrame(() => {
      region.textContent = message;
      announceFrame = null;
    });
  } else {
    region.textContent = message;
  }
};

const getToastElement = () => {
  if (!hasDocument()) {
    return null;
  }

  let toast = document.querySelector("#toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "ui-overlay-pill toast-notice";
    toast.setAttribute("popover", "manual");
    toast.setAttribute("aria-hidden", "true");
    document.body.appendChild(toast);
  }
  return toast;
};

const clearToastTimer = () => {
  if (toastTimeout) {
    clearTimeout(toastTimeout);
    toastTimeout = null;
  }
};

const dismissToast = () => {
  clearToastTimer();
  clearAnnounceFrame();
  if (!hasDocument()) {
    return;
  }
  const toast = document.querySelector("#toast");
  if (!toast) {
    return;
  }
  closeManualPopover(toast);
};

const parseToastOptions = (messageOrOptions, maybeType) => {
  const fallbackType = normalizeToastType(maybeType);
  if (typeof messageOrOptions === "object" && messageOrOptions !== null) {
    return {
      message: String(messageOrOptions.message ?? ""),
      type: normalizeToastType(messageOrOptions.type, fallbackType),
      durationMs: resolveDurationMs(messageOrOptions.durationMs),
    };
  }
  return {
    message: String(messageOrOptions ?? ""),
    type: fallbackType,
    durationMs: DEFAULT_TOAST_DURATION_MS,
  };
};

/**
 * Displays a temporary toast notification message.
 * @param {string|Object} messageOrOptions - Notification text or options object
 * @param {'info'|'warning'|'error'} [maybeType] - Semantic tone when passing string message
 * @returns {Function} Function to dismiss this toast early
 */
export const showToast = (messageOrOptions, maybeType) => {
  const toast = getToastElement();
  if (!toast) {
    return noop;
  }

  const { message, type, durationMs } = parseToastOptions(
    messageOrOptions,
    maybeType
  );

  toast.textContent = message;
  toast.classList.remove(...TOAST_MODIFIER_CLASSES);
  if (type !== "info") {
    toast.classList.add(`toast-notice--${type}`);
  }

  openManualPopover(toast);
  announceMessage(message, type);
  clearToastTimer();

  if (durationMs > 0) {
    toastTimeout = setTimeout(dismissToast, durationMs);
  }

  return dismissToast;
};
