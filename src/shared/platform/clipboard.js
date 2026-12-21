export const clipboardService = {
  /**
   * Copies plain text to the system clipboard.
   * @param {string} text - Content to copy.
   * @returns {Promise<boolean>} True if content was successfully copied.
   */
  async copy(text) {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      return false;
    }

    try {
      await navigator.clipboard.writeText(String(text ?? ""));
      return true;
    } catch {
      return false;
    }
  },
};
