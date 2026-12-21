/**
 * Inline role-name editor for a swatch row.
 * Supports Enter to commit, Escape to cancel, blur to commit (only while connected),
 * IME composition safety, keyboard focus restoration, and AbortSignal teardown.
 */

const DEFAULT_MAX_ROLE_LENGTH = 32;

/**
 * Replaces a role label element with a temporary text input for inline renaming.
 * @param {HTMLElement} roleEl
 * @param {number} index
 * @param {{ onCommit: (index: number, nextName: string) => void, signal?: AbortSignal, maxLength?: number }} options
 */
export function startInlineRename(
  roleEl,
  index,
  { onCommit, signal, maxLength = DEFAULT_MAX_ROLE_LENGTH }
) {
  if (!roleEl?.isConnected || signal?.aborted) {
    return;
  }

  const returnFocusEl = roleEl.closest("[tabindex]");
  const currentName = roleEl.textContent || "";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "swatch-tile-role-input";
  input.maxLength = maxLength;
  input.spellcheck = false;
  input.value = currentName;
  input.setAttribute("aria-label", "Rename color");

  const renameController = new AbortController();
  const { signal: renameSignal } = renameController;
  let finished = false;

  const finish = (commit, restoreFocus = false) => {
    if (finished) {
      return;
    }
    finished = true;
    renameController.abort();

    if (!input.isConnected) {
      return;
    }

    const nextName = input.value.trim();
    if (commit && nextName && nextName !== currentName) {
      onCommit(index, nextName);
    } else {
      input.replaceWith(roleEl);
    }

    if (restoreFocus && returnFocusEl?.isConnected) {
      returnFocusEl.focus();
    }
  };

  if (signal) {
    signal.addEventListener("abort", () => finish(false), {
      once: true,
      signal: renameSignal,
    });
  }

  input.addEventListener("click", (ev) => ev.stopPropagation(), {
    signal: renameSignal,
  });
  input.addEventListener(
    "keydown",
    (ev) => {
      if (ev.isComposing) {
        return;
      }
      ev.stopPropagation();
      if (ev.key === "Enter") {
        ev.preventDefault();
        finish(true, true);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        finish(false, true);
      }
    },
    { signal: renameSignal }
  );
  input.addEventListener("blur", () => finish(true, false), {
    signal: renameSignal,
  });

  roleEl.replaceWith(input);
  input.focus();
  input.select();
}
