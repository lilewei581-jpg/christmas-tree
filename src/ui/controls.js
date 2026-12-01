import { createToastController } from './toast.js';

function createMissingElementError(selector) {
  const err = new Error(`Missing required UI element: ${selector}`);
  err.code = 'UI_MISSING_ELEMENT';
  err.missingSelector = selector;
  return err;
}

function normalizeErrorInfo(err, fallbackCode = 'INTERNAL_ERROR') {
  if (err && typeof err === 'object' && typeof err.id === 'string' && typeof err.code === 'string') {
    return err;
  }
  return {
    id: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    code: err?.code || fallbackCode,
    message: err?.message || String(err || 'Unknown UI error'),
    recoverable: true
  };
}

/**
 * 挂载 HUD 控件与 Toast，按 API_CONTRACT.md v0.2-r2 同步引擎状态与用户操作。
 */
export function mountUi({ root = document, initialState, bindings, onError } = {}) {
  if (!root || typeof root.querySelector !== 'function') {
    const err = new Error('A valid Document root is required for mountUi.');
    err.code = 'INVALID_ARGUMENT';
    throw err;
  }

  const requiredSelectors = [
    ['btnTouchMode', '#btn-touch-mode'],
    ['btnRegrow', '#btn-regrow'],
    ['btnAutoHeal', '#btn-auto-heal'],
    ['btnMusic', '#btn-music'],
    ['btnHideUi', '#btn-hide-ui'],
    ['btnRestoreUi', '#btn-restore-ui'],
    ['toastEl', '#gesture-toast']
  ];

  const els = {};
  for (const [key, selector] of requiredSelectors) {
    const node = root.querySelector(selector);
    if (!node) {
      throw createMissingElementError(selector);
    }
    els[key] = node;
  }

  const toast = createToastController({ element: els.toastEl });
  const cleanups = [];
  let disposed = false;
  let currentState = initialState;

  function reportError(err) {
    if (disposed) return;
    const info = normalizeErrorInfo(err);
    if (typeof onError === 'function') {
      onError(info);
    } else {
      console.error(info);
    }
  }

  function isEngineBlocked() {
    return currentState?.lifecycle === 'failed' || currentState?.lifecycle === 'disposed';
  }

  function applyState(state) {
    if (!state) return;
    currentState = state;

    const locked = state.touchMode === 'locked';
    els.btnTouchMode.classList.toggle('active', locked);
    els.btnTouchMode.innerText = locked ? '🔒 锁定视角互动' : '🖐️ 智能触控';

    const autoHeal = Boolean(state.autoHeal);
    els.btnAutoHeal.classList.toggle('active', autoHeal);
    els.btnAutoHeal.innerText = autoHeal ? '♻️ 自动重生: 开' : '♻️ 自动重生: 关';

    const musicStatus = state.music?.status || 'paused';
    const isPlaying = musicStatus === 'playing';
    els.btnMusic.classList.toggle('active', isPlaying);
    els.btnMusic.innerText = isPlaying ? '🎵 音乐播放中' : '🎵 主题音乐';
  }

  function bindClick(element, handler) {
    const wrapped = (event) => {
      if (disposed) return;
      try {
        const maybePromise = handler(event);
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.catch((err) => reportError(err));
        }
      } catch (err) {
        reportError(err);
      }
    };
    element.addEventListener('click', wrapped);
    cleanups.push(() => element.removeEventListener('click', wrapped));
  }

  bindClick(els.btnTouchMode, () => {
    if (isEngineBlocked()) return;
    const nextMode = currentState?.touchMode === 'locked' ? 'smart' : 'locked';
    bindings?.onTouchModeChange?.(nextMode);
  });

  bindClick(els.btnRegrow, () => {
    if (isEngineBlocked()) return;
    bindings?.onRegrow?.();
  });

  bindClick(els.btnAutoHeal, () => {
    if (isEngineBlocked()) return;
    bindings?.onAutoHealChange?.(!currentState?.autoHeal);
  });

  bindClick(els.btnMusic, () => {
    if (isEngineBlocked()) return;
    const status = currentState?.music?.status;
    const nextEnabled = !(status === 'playing' || status === 'starting');
    return bindings?.onMusicChange?.(nextEnabled);
  });

  bindClick(els.btnHideUi, () => {
    root.body?.classList.toggle('ui-hidden');
    bindings?.onHideUi?.();
  });

  bindClick(els.btnRestoreUi, (event) => {
    event.stopPropagation();
    root.body?.classList.remove('ui-hidden');
    bindings?.onRestoreUi?.();
  });

  applyState(initialState);

  return {
    setState(state) {
      if (disposed) return;
      applyState(state);
    },
    showToast(message, durationMs) {
      if (disposed) return;
      toast.showToast(message, durationMs);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cleanups.splice(0).reverse().forEach((fn) => fn());
      toast.dispose();
    }
  };
}
