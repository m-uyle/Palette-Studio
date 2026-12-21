/**
 * Toggles the `.is-overflow-fade` utility class and sets a native tooltip
 * with the full text whenever an element's single-line content overflows.
 * @param {HTMLElement|null} el
 * @param {string} fullText
 */
export const syncOverflowFade = (el, fullText) => {
  if (!el) {
    return;
  }
  const text = typeof fullText === "string" ? fullText : "";
  const isOverflowing = el.scrollWidth > el.clientWidth + 1;
  el.classList.toggle("is-overflow-fade", isOverflowing);
  if (isOverflowing && text) {
    el.setAttribute("data-tooltip", text);
    el.removeAttribute("title");
  } else {
    el.removeAttribute("data-tooltip");
    el.removeAttribute("title");
  }
};
