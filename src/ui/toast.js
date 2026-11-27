/**
 * 独立 Toast 提示控制器，负责提示文案展示与定时器生命周期清理。
 */
export function createToastController({ element, defaultDurationMs = 1800 } = {}) {
  if (!element) {
    const err = new Error('Missing required toast element: #gesture-toast');
    err.code = 'UI_MISSING_ELEMENT';
    err.missingSelector = '#gesture-toast';
    throw err;
  }

  let timerId = null;
  let disposed = false;

  function clearTimer() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function showToast(message, durationMs = defaultDurationMs) {
    if (disposed) return;
    element.innerText = String(message ?? '');
    element.classList.add('show');
    clearTimer();
    const delay = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : defaultDurationMs;
    timerId = setTimeout(() => {
      timerId = null;
      if (!disposed) {
        element.classList.remove('show');
      }
    }, delay);
  }

  function hide() {
    clearTimer();
    element.classList.remove('show');
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    hide();
  }

  return {
    showToast,
    hide,
    dispose
  };
}
