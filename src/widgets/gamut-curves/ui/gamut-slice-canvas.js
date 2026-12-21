/**
 * 2D OKLCH Gamut Slice Canvas (X: Lightness 100%..0%, Y: Chroma 0..maxC)
 * Manages DOM lifecycle, theme-token caching, ResizeObserver, hover tooltips,
 * pointer dragging, and keyboard nudging; delegates drawing to gamut-canvas-draw.js.
 */

import {
  clamp,
  gamutSafe,
  rgbToOklch,
  updateColor,
} from "../../../entities/palette/index.js";
import { clipboardService } from "../../../shared/platform/index.js";
import { showToast } from "../../../shared/ui/toast/index.js";
import {
  ANCHOR_HIT_RADIUS,
  CUSP_HIT_RADIUS,
  drawAnchorNode,
  drawGridLines,
  drawP3Field,
  drawPrintBoundaryCurve,
  drawSrgbBoundaryCurve,
  drawTonalNodes,
  getPlotRect,
  NODE_HIT_RADIUS,
  resolveRenderedCusp,
  toChroma,
  toLightness,
} from "./gamut-canvas-draw.js";
import { createGamutFieldCache } from "./gamut-field-cache.js";

const KEY_STEP_L = 0.01;
const KEY_STEP_C = 0.005;
const KEY_SHIFT_MULT = 5;

const readCssVar = (styles, name, fallback) =>
  styles.getPropertyValue(name).trim() || fallback;

/**
 * Creates and manages the interactive 2D OKLCH Gamut Slice canvas.
 * @param {HTMLElement} mountEl - Container element for the canvas.
 * @param {{ onBeforeAnchorEdit?: Function }} [options]
 * @returns {{ render: Function, destroy: Function }}
 */
export function createGamutSliceCanvas(mountEl, { onBeforeAnchorEdit } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "gamut-slice-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "2D OKLCH Gamut Slice: Lightness vs Chroma for active hue. Use arrow keys to adjust anchor."
  );
  canvas.textContent =
    "Interactive 2D OKLCH Gamut Slice showing Lightness versus Chroma.";
  mountEl.appendChild(canvas);

  const tooltip = document.createElement("div");
  tooltip.className = "gamut-canvas-tooltip";
  tooltip.setAttribute("role", "status");
  tooltip.setAttribute("aria-live", "polite");
  mountEl.appendChild(tooltip);

  const fieldCache = createGamutFieldCache();
  let cachedTokens = null;
  let cachedThemeKey = "";

  const ctx = canvas.getContext("2d");
  let latestState = null;
  let renderedNodes = [];
  let renderedCusp = null;
  let dragging = false;
  let activePointerId = null;
  let pendingPointer = null;
  let rafId = 0;

  const readThemeTokens = (themeKey) => {
    if (cachedTokens && themeKey === cachedThemeKey) {
      return cachedTokens;
    }
    cachedThemeKey = themeKey;
    const styles = getComputedStyle(mountEl);
    cachedTokens = {
      fontFamily: styles.fontFamily || "system-ui, sans-serif",
      borderSubtle: readCssVar(styles, "--border-subtle", "GrayText"),
      brand: readCssVar(styles, "--color-brand", "Highlight"),
    };
    return cachedTokens;
  };

  const draw = () => {
    if (!(ctx && latestState)) {
      return;
    }
    const width = mountEl.clientWidth || 360;
    const height = mountEl.clientHeight || 280;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (
      canvas.width !== Math.round(width * dpr) ||
      canvas.height !== Math.round(height * dpr)
    ) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const themeKey = document.documentElement?.dataset?.theme || "light";
    const tokens = readThemeTokens(themeKey);
    const rect = getPlotRect(width, height);
    const {
      activeRgb,
      shades = [],
      gamutTarget = "p3",
      showPrint = false,
      hueDrift = 1,
    } = latestState;

    const [anchorL, anchorC, anchorH] = rgbToOklch(activeRgb);
    fieldCache.ensure(anchorH, anchorL, anchorC, hueDrift);
    const maxC = fieldCache.axisMaxC;

    drawGridLines(ctx, rect, maxC, tokens.borderSubtle);
    drawP3Field(ctx, fieldCache, rect, maxC);
    drawSrgbBoundaryCurve(ctx, fieldCache, rect, maxC);
    if (showPrint) {
      drawPrintBoundaryCurve(
        ctx,
        rect,
        anchorH,
        anchorL,
        anchorC,
        hueDrift,
        maxC,
        tokens.brand
      );
    }
    renderedCusp = resolveRenderedCusp(rect, anchorH, gamutTarget, maxC);

    const { points, anchorStep } = drawTonalNodes(ctx, shades, rect, maxC);
    renderedNodes = points;
    drawAnchorNode(
      ctx,
      activeRgb,
      anchorL,
      anchorC,
      anchorStep,
      rect,
      maxC,
      tokens.fontFamily
    );
  };

  const hideTooltip = () => {
    tooltip.classList.remove("is-visible");
  };

  const findHitNode = (px, py) => {
    let hitNode = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const pt of renderedNodes) {
      const limit = pt.isAnchor ? ANCHOR_HIT_RADIUS : NODE_HIT_RADIUS;
      const dist = Math.hypot(px - pt.x, py - pt.y);
      if (dist <= limit && dist < bestDist) {
        bestDist = dist;
        hitNode = pt;
      }
    }
    return hitNode;
  };

  const showTooltipAt = (x, y, text) => {
    tooltip.textContent = text;
    tooltip.style.left = `${Math.round(x)}px`;
    tooltip.style.top = `${Math.round(y)}px`;
    tooltip.classList.add("is-visible");
  };

  const updateHoverFeedback = (clientX, clientY) => {
    const bounds = canvas.getBoundingClientRect();
    const px = clientX - bounds.left;
    const py = clientY - bounds.top;

    const hitNode = findHitNode(px, py);
    if (hitNode) {
      canvas.style.cursor = hitNode.isAnchor ? "grab" : "pointer";
      showTooltipAt(
        hitNode.x,
        hitNode.y,
        `${hitNode.step} (${hitNode.hex}) — L ${Math.round(hitNode.l * 100)}%, C ${hitNode.c.toFixed(3)}`
      );
      return;
    }

    if (
      renderedCusp &&
      Math.hypot(px - renderedCusp.x, py - renderedCusp.y) < CUSP_HIT_RADIUS
    ) {
      canvas.style.cursor = "help";
      showTooltipAt(
        renderedCusp.x,
        renderedCusp.y,
        `Max Chroma at L ${Math.round(renderedCusp.l * 100)}%, C ${renderedCusp.c.toFixed(3)}`
      );
      return;
    }

    canvas.style.cursor = "crosshair";
    hideTooltip();
  };

  const commitAnchorLC = (computeTarget, notifyBefore = false) => {
    if (!latestState) {
      return;
    }
    const {
      activeIndex,
      activeRgb,
      gamutTarget = "p3",
      locks = {},
    } = latestState;
    const [curL, curC, curH] = rgbToOklch(activeRgb);
    const target = computeTarget(curL, curC);
    const nextL = locks.l ? curL : clamp(target.l, 0.01, 0.99);
    const nextC = locks.c ? curC : clamp(target.c, 0, fieldCache.axisMaxC);
    if (notifyBefore) {
      onBeforeAnchorEdit?.(activeIndex, activeRgb);
    }
    updateColor(activeIndex, gamutSafe(nextL, nextC, curH, gamutTarget), {
      autoLock: false,
    });
  };

  const applyAnchorDelta = (deltaL, deltaC) =>
    commitAnchorLC(
      (curL, curC) => ({ l: curL + deltaL, c: curC + deltaC }),
      true
    );

  const applyPointerPosition = (clientX, clientY) => {
    const bounds = canvas.getBoundingClientRect();
    const rect = getPlotRect(bounds.width, bounds.height);
    const px = clientX - bounds.left;
    const py = clientY - bounds.top;
    commitAnchorLC(() => ({
      l: toLightness(px, rect),
      c: toChroma(py, rect, fieldCache.axisMaxC),
    }));
  };

  const schedulePointerApply = (clientX, clientY) => {
    pendingPointer = { clientX, clientY };
    if (rafId) {
      return;
    }
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (pendingPointer) {
        const { clientX: cx, clientY: cy } = pendingPointer;
        pendingPointer = null;
        applyPointerPosition(cx, cy);
      }
    });
  };

  const onPointerDown = async (e) => {
    if (e.button !== 0 || !latestState) {
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const hitNode = findHitNode(
      e.clientX - bounds.left,
      e.clientY - bounds.top
    );
    if (hitNode && !hitNode.isAnchor) {
      const ok = await clipboardService.copy(hitNode.hex);
      if (ok) {
        showToast(`Copied ${hitNode.step} (${hitNode.hex})`);
      }
      return;
    }
    onBeforeAnchorEdit?.(latestState.activeIndex, latestState.activeRgb);
    dragging = true;
    activePointerId = e.pointerId;
    canvas.style.cursor = "grabbing";
    hideTooltip();
    canvas.setPointerCapture?.(e.pointerId);
    applyPointerPosition(e.clientX, e.clientY);
  };

  const onPointerMove = (e) => {
    if (dragging && e.pointerId === activePointerId) {
      schedulePointerApply(e.clientX, e.clientY);
      return;
    }
    updateHoverFeedback(e.clientX, e.clientY);
  };

  const onPointerEnd = (e) => {
    if (!dragging || e.pointerId !== activePointerId) {
      return;
    }
    dragging = false;
    activePointerId = null;
    pendingPointer = null;
    canvas.style.cursor = "crosshair";
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const onPointerLeave = () => {
    if (!dragging) {
      hideTooltip();
    }
  };

  const onKeyDown = (e) => {
    const mult = e.shiftKey ? KEY_SHIFT_MULT : 1;
    // X-axis goes Light (left) -> Dark (right), matching tonal scale strip
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      applyAnchorDelta(KEY_STEP_L * mult, 0);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      applyAnchorDelta(-KEY_STEP_L * mult, 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      applyAnchorDelta(0, KEY_STEP_C * mult);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      applyAnchorDelta(0, -KEY_STEP_C * mult);
    }
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("keydown", onKeyDown);

  let resizeObs = null;
  if (typeof ResizeObserver === "function") {
    resizeObs = new ResizeObserver(() => draw());
    resizeObs.observe(mountEl);
  }

  return {
    render(nextState) {
      latestState = nextState;
      draw();
    },
    destroy() {
      resizeObs?.disconnect();
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("keydown", onKeyDown);
      tooltip.remove();
      canvas.remove();
    },
  };
}
