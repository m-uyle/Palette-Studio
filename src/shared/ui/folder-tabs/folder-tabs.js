/**
 * Updates the active tab edge indicator (`data-active-edge`) on a `.folder-tabs-shell`
 * container so outer tabs keep a straight join while inner tabs render concave fillets.
 *
 * @param {HTMLElement|null} shellEl - Container with `.folder-tabs-shell`.
 * @param {Iterable<HTMLElement>|null|undefined} tabBtns - Tab button elements inside the tablist.
 * @param {string|null|undefined} activeVal - Active tab identifier (falls back to `"start"` if not found among visible tabs).
 * @param {(btn: HTMLElement) => string|undefined} [getVal] - Value extractor for a tab button.
 * @returns {"only"|"start"|"end"|"middle"|null} Computed edge state.
 */
export const syncFolderTabsEdge = (
  shellEl,
  tabBtns,
  activeVal,
  getVal = (btn) => btn.dataset.val ?? btn.dataset.view
) => {
  if (!shellEl) {
    return null;
  }

  const visibleTabs = Array.from(tabBtns ?? []).filter(
    (btn) => !btn.classList.contains("is-hidden")
  );
  const activeIdx = visibleTabs.findIndex(
    (btn) => getVal(btn) === String(activeVal ?? "")
  );

  let edge = "middle";
  if (visibleTabs.length <= 1) {
    edge = "only";
  } else if (activeIdx <= 0) {
    edge = "start";
  } else if (activeIdx === visibleTabs.length - 1) {
    edge = "end";
  }

  shellEl.dataset.activeEdge = edge;
  return edge;
};
