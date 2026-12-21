/**
 * Browser EyeDropper API wrapper with graceful capability and cancellation handling.
 */
export const eyeDropperService = {
  isSupported: () => typeof window.EyeDropper === "function",

  /**
   * Opens the native screen color picker.
   * @returns {Promise<{ supported: boolean, cancelled?: boolean, sRGBHex?: string }>}
   */
  async pickHex() {
    if (!this.isSupported()) {
      return { supported: false };
    }
    try {
      const eyeDropper = new window.EyeDropper();
      const result = await eyeDropper.open();
      return {
        supported: true,
        cancelled: !result?.sRGBHex,
        sRGBHex: result?.sRGBHex,
      };
    } catch {
      return { supported: true, cancelled: true };
    }
  },
};
