/**
 * requestAnimationFrame throttler that coalesces rapid updates onto display frames.
 */

/**
 * Creates an rAF-throttled function that coalesces rapid calls into screen refresh ticks.
 * Falls back to microtask scheduling in environments without requestAnimationFrame.
 * @param {Function} fn - Target callback to schedule.
 * @returns {Function & { cancel: () => void, flush: () => void, isPending: () => boolean }}
 */
export const createScheduler = (fn) => {
  if (typeof fn !== "function") {
    throw new TypeError("createScheduler expects a function callback.");
  }

  let rafId = null;
  let microtaskPending = false;
  let microtaskToken = 0;
  let latestArgs = null;

  const isPending = () => rafId !== null || microtaskPending;

  const cancel = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (microtaskPending) {
      microtaskToken += 1;
      microtaskPending = false;
    }
    latestArgs = null;
  };

  const runLatest = () => {
    const args = latestArgs;
    latestArgs = null;
    if (args !== null) {
      fn(...args);
    }
  };

  const flush = () => {
    if (!isPending()) {
      return;
    }
    const args = latestArgs;
    cancel();
    if (args !== null) {
      fn(...args);
    }
  };

  const scheduled = (...args) => {
    latestArgs = args;
    if (isPending()) {
      return;
    }

    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        runLatest();
      });
    } else {
      microtaskPending = true;
      const token = microtaskToken + 1;
      microtaskToken = token;
      queueMicrotask(() => {
        if (token !== microtaskToken) {
          return;
        }
        microtaskPending = false;
        runLatest();
      });
    }
  };

  scheduled.cancel = cancel;
  scheduled.flush = flush;
  scheduled.isPending = isPending;

  return scheduled;
};
