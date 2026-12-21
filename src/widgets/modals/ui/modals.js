/**
 * Palette Studio v2.1 - Modals Widget Coordinator
 * Orchestrates the Export Hub modal with lazy chunk loading.
 */

import { showToast } from "../../../shared/ui/toast/index.js";

const createLazyModal = (loadFactory, isDestroyed) => {
  let instance = null;
  let pending = null;

  return {
    async ensure() {
      if (instance) {
        return instance;
      }
      if (!pending) {
        pending = loadFactory()
          .then((initFn) => {
            if (isDestroyed()) {
              return null;
            }
            const created = initFn();
            if (!created) {
              pending = null;
              return null;
            }
            if (isDestroyed()) {
              created.destroy?.();
              return null;
            }
            instance = created;
            return instance;
          })
          .catch((error) => {
            pending = null;
            throw error;
          });
      }
      return await pending;
    },
    get: () => instance,
    destroy() {
      pending = null;
      instance?.destroy();
      instance = null;
    },
  };
};

const openLazyModal = async (lazyModal, label, arg) => {
  try {
    const modal = await lazyModal.ensure();
    modal?.open(arg);
  } catch {
    showToast(`Failed to load ${label} dialog`, "error");
  }
};

/**
 * Initializes all modal controllers in the application with lazy chunk loading.
 * @returns {Object} Modals coordinator.
 */
export const initModals = () => {
  let destroyed = false;
  const isDestroyed = () => destroyed;

  const exportModal = createLazyModal(
    () => import("./export-modal.js").then((m) => m.initExportModal),
    isDestroyed
  );

  return {
    openExport: (tab) => openLazyModal(exportModal, "export", tab),
    closeExport: () => exportModal.get()?.close(),
    updateExport: () => exportModal.get()?.updateContent(),
    destroy() {
      destroyed = true;
      exportModal.destroy();
    },
  };
};
