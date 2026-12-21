/**
 * Palette Studio - Native Dialog Controller
 * Uses HTML5 <dialog> with closedby="any" when supported, falling back to
 * manual backdrop hit-testing when HTMLDialogElement.prototype.closedBy is unavailable.
 */

const HAS_HTML_DIALOG = typeof HTMLDialogElement !== "undefined";
const SUPPORTS_CLOSED_BY =
  HAS_HTML_DIALOG && "closedBy" in HTMLDialogElement.prototype;

const resolveDialogElement = (target) => {
  if (typeof target === "string") {
    return document.querySelector(target);
  }
  return HAS_HTML_DIALOG && target instanceof HTMLDialogElement ? target : null;
};

const isPointInsideRect = (rect, x, y) =>
  (rect.width > 0 || rect.height > 0) &&
  rect.top <= y &&
  y <= rect.top + rect.height &&
  rect.left <= x &&
  x <= rect.left + rect.width;

/**
 * Sets up a controller for a native HTML5 <dialog> element.
 *
 * @param {HTMLDialogElement|string} target - Dialog element or CSS selector string.
 * @param {Object} [options={}]
 * @param {(() => void)|null} [options.onOpen=null]
 * @param {(() => void)|null} [options.onClose=null]
 * @param {boolean} [options.closeOnBackdrop=true]
 * @param {boolean} [options.restoreFocus=true]
 * @returns {{ element: HTMLDialogElement, open: () => void, close: () => void, isOpen: () => boolean, destroy: () => void }|null}
 */
export const setupDialog = (target, options = {}) => {
  const dialogEl = resolveDialogElement(target);
  if (!(HAS_HTML_DIALOG && dialogEl instanceof HTMLDialogElement)) {
    return null;
  }

  const {
    onOpen = null,
    onClose = null,
    closeOnBackdrop = true,
    restoreFocus = true,
  } = options ?? {};

  const hadClosedBy = dialogEl.hasAttribute("closedby");
  if (closeOnBackdrop) {
    dialogEl.setAttribute("closedby", "any");
  }

  let previouslyFocused = null;
  let pointerDownOnBackdrop = false;
  const abortController = new AbortController();
  const { signal } = abortController;

  const isOpen = () => dialogEl.open;

  const handleNativeClose = () => {
    if (
      restoreFocus &&
      previouslyFocused?.isConnected &&
      typeof previouslyFocused.focus === "function"
    ) {
      previouslyFocused.focus();
    }
    previouslyFocused = null;
    onClose?.();
  };

  const open = () => {
    if (isOpen()) {
      return;
    }

    previouslyFocused = document.activeElement;
    dialogEl.showModal();
    onOpen?.();
  };

  const close = () => {
    if (!isOpen()) {
      return;
    }

    dialogEl.close();
  };

  if (closeOnBackdrop && !SUPPORTS_CLOSED_BY) {
    const handlePointerDown = (event) => {
      pointerDownOnBackdrop =
        event.target === dialogEl &&
        !isPointInsideRect(
          dialogEl.getBoundingClientRect(),
          event.clientX,
          event.clientY
        );
    };

    const handleClick = (event) => {
      const startedOnBackdrop = pointerDownOnBackdrop;
      pointerDownOnBackdrop = false;

      if (!startedOnBackdrop || event.target !== dialogEl) {
        return;
      }

      const rect = dialogEl.getBoundingClientRect();
      if (!isPointInsideRect(rect, event.clientX, event.clientY)) {
        close();
      }
    };

    dialogEl.addEventListener("pointerdown", handlePointerDown, { signal });
    dialogEl.addEventListener("click", handleClick, { signal });
  }

  dialogEl.addEventListener("close", handleNativeClose, { signal });

  const destroy = () => {
    abortController.abort();
    if (closeOnBackdrop && !hadClosedBy) {
      dialogEl.removeAttribute("closedby");
    }
    previouslyFocused = null;
  };

  return {
    element: dialogEl,
    open,
    close,
    isOpen,
    destroy,
  };
};
