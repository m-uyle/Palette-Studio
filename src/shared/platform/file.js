const DEFAULT_TEXT_MIME = "text/plain;charset=utf-8";
const DEFAULT_BINARY_MIME = "application/octet-stream";
const DEFAULT_FILENAME = "download";
const OBJECT_URL_REVOKE_DELAY_MS = 1000;

const downloadBlob = (filename, blob) => {
  if (typeof document === "undefined" || !blob) {
    return false;
  }

  let url = "";
  const a = document.createElement("a");
  try {
    url = URL.createObjectURL(blob);
    a.href = url;
    a.download = String(filename || DEFAULT_FILENAME);
    document.body.appendChild(a);
    a.click();
    return true;
  } catch {
    return false;
  } finally {
    a.remove();
    if (url) {
      setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_REVOKE_DELAY_MS);
    }
  }
};

/**
 * Downloads a Blob, binary buffer, or text payload as a file.
 * @param {string} filename - Target file name.
 * @param {string|Uint8Array|ArrayBuffer|Blob} content - File payload.
 * @param {string} [mimeType] - Optional MIME type.
 * @returns {boolean} True if download was initiated.
 */
const downloadFile = (filename, content, mimeType) => {
  if (typeof Blob !== "undefined" && content instanceof Blob) {
    return downloadBlob(filename, content);
  }
  if (content instanceof Uint8Array || content instanceof ArrayBuffer) {
    const blob = new Blob([content], {
      type: mimeType || DEFAULT_BINARY_MIME,
    });
    return downloadBlob(filename || `${DEFAULT_FILENAME}.bin`, blob);
  }
  const blob = new Blob([String(content ?? "")], {
    type: mimeType || DEFAULT_TEXT_MIME,
  });
  return downloadBlob(filename || `${DEFAULT_FILENAME}.txt`, blob);
};

/**
 * Reads a DOM File or Blob as UTF-8 text.
 * @param {File|Blob} file - Uploaded file.
 * @returns {Promise<string>} File text content.
 */
const readTextFile = async (file) => {
  if (!file || typeof file.text !== "function") {
    return "";
  }
  return await file.text();
};

export const fileService = {
  downloadFile,
  readTextFile,
};
