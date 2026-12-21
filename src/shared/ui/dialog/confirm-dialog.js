/**
 * Palette Studio - Confirmation Dialog
 * Resolves true on confirmation, false on cancel, backdrop click, or Escape.
 */

import { esc } from "../../lib/escape-html.js";
import { setupDialog } from "./dialog.js";

let confirmIdCounter = 0;

/**
 * Opens an accessible modal confirmation dialog for destructive actions.
 * @param {Object} options
 * @param {string} options.title - Dialog heading.
 * @param {string} options.message - Descriptive warning text.
 * @param {string} [options.confirmLabel="Confirm"] - Destructive action button label.
 * @param {string} [options.cancelLabel="Cancel"] - Cancel button label.
 * @returns {Promise<boolean>}
 */
export const confirmAction = ({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
} = {}) =>
  new Promise((resolve) => {
    confirmIdCounter += 1;
    const titleId = `confirm-dialog-title-${confirmIdCounter}`;
    const messageId = `confirm-dialog-message-${confirmIdCounter}`;

    const dialogEl = document.createElement("dialog");
    dialogEl.className = "modal-dialog";
    dialogEl.setAttribute("aria-labelledby", titleId);
    dialogEl.setAttribute("aria-describedby", messageId);
    dialogEl.innerHTML = `
      <div class="confirm-dialog-panel">
        <div class="confirm-dialog-copy">
          <h3 class="confirm-dialog-title" id="${titleId}">${esc(title)}</h3>
          <p class="confirm-dialog-message" id="${messageId}">${esc(message)}</p>
        </div>
        <div class="confirm-dialog-actions">
          <button type="button" class="action-btn action-btn-secondary" data-confirm-cancel>${esc(cancelLabel)}</button>
          <button type="button" class="action-btn action-btn-danger" data-confirm-ok>${esc(confirmLabel)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(dialogEl);

    let settled = false;
    let closing = false;
    let pendingResult = false;
    let ctrl = null;
    const abortController = new AbortController();
    const { signal } = abortController;

    const finish = (accepted) => {
      if (settled) {
        return;
      }
      settled = true;
      abortController.abort();
      ctrl.destroy();
      dialogEl.remove();
      resolve(accepted);
    };

    ctrl = setupDialog(dialogEl, {
      closeOnBackdrop: true,
      restoreFocus: true,
      onClose: () => finish(pendingResult),
    });

    const closeWithResult = (accepted) => {
      if (closing) {
        return;
      }
      closing = true;
      pendingResult = accepted;
      if (ctrl.isOpen()) {
        ctrl.close();
      } else {
        finish(accepted);
      }
    };

    const cancelBtn = dialogEl.querySelector("[data-confirm-cancel]");
    const confirmBtn = dialogEl.querySelector("[data-confirm-ok]");

    cancelBtn.addEventListener("click", () => closeWithResult(false), {
      signal,
    });
    confirmBtn.addEventListener("click", () => closeWithResult(true), {
      signal,
    });

    ctrl.open();
    cancelBtn.focus();
  });
