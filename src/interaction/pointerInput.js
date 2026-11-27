import { createCircleGestureDetector } from './circleGesture.js';

function createInvalidArgError(message) {
  const err = new Error(message);
  err.code = 'INVALID_ARGUMENT';
  return err;
}

function normalizeErrorInfo(err, fallbackCode = 'INTERNAL_ERROR') {
  if (err && typeof err === 'object' && typeof err.id === 'string' && typeof err.code === 'string') {
    return err;
  }
  return {
    id: `interaction-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    code: err?.code || fallbackCode,
    message: err?.message || String(err || 'Unknown interaction error'),
    recoverable: true
  };
}

function isHudNode(node) {
  if (!node || typeof node.closest !== 'function') return false;
  return Boolean(node.closest('.hud-controls, #btn-restore-ui'));
}

function isHudEvent(event) {
  if (typeof event.composedPath === 'function') {
    const path = event.composedPath();
    for (const node of path) {
      if (node && typeof node.matches === 'function' && node.matches('.hud-controls, #btn-restore-ui')) {
        return true;
      }
    }
    return false;
  }
  return isHudNode(event.target);
}

function isInteractiveControl(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.isContentEditable) return true;
  if (typeof node.closest === 'function') {
    if (node.closest('.hud-controls, #btn-restore-ui, button, input, select, textarea, [contenteditable]')) {
      return true;
    }
  }
  return false;
}

/**
 * 挂载输入与手势仲裁器，按 API_CONTRACT.md v0.2-r2 协调鼠标、触控分区、OrbitControls 与快捷键。
 */
export function mountInteraction({ root, canvas, engine, initialState, onEvent, onError } = {}) {
  const inputTarget = root?.defaultView ?? null;
  if (!root || !inputTarget || !canvas || canvas.ownerDocument !== root || !engine) {
    throw createInvalidArgError('mountInteraction requires a valid Document root, matching canvas, and engine.');
  }

  let engineState = initialState || engine.getState();
  let disposed = false;
  let isTouchInteracting = false;
  let multiTouchActive = false;
  let pointerDownCandidate = null;
  let clickAccumulate = 0;
  let songTriggeredByClicks = false;
  const circleGesture = createCircleGestureDetector();
  const cleanups = [];

  function reportError(err) {
    if (disposed) return;
    const info = normalizeErrorInfo(err);
    if (typeof onError === 'function') {
      onError(info);
    } else {
      console.error(info);
    }
  }

  function emitToast(message, durationMs = 1800) {
    if (disposed) return;
    onEvent?.({ type: 'toast', message, durationMs });
  }

  function isEngineBlocked() {
    return engineState?.lifecycle === 'failed' || engineState?.lifecycle === 'disposed';
  }

  function clearSessionState() {
    isTouchInteracting = false;
    multiTouchActive = false;
    pointerDownCandidate = null;
    circleGesture.reset();
  }

  function makeSample(clientX, clientY, pointerType, timestampMs = performance.now()) {
    return { clientX, clientY, pointerType, timestampMs };
  }

  function handleMove(sample) {
    if (disposed || isEngineBlocked()) return;
    try {
      engine.interactAt(sample, 'move');
    } catch (err) {
      reportError(err);
      return;
    }
    const circle = circleGesture.push(sample.clientX, sample.clientY, sample.timestampMs);
    if (circle) {
      try {
        engine.launchFireworks({ mode: 'surround-grand' });
        emitToast('🎆 画圈触发 · 3D 环绕烟花盛大绽放！', 1800);
      } catch (err) {
        reportError(err);
      }
    }
  }

  function listen(type, handler, options) {
    const wrapped = (event) => {
      if (disposed) return;
      handler(event);
    };
    inputTarget.addEventListener(type, wrapped, options);
    cleanups.push(() => inputTarget.removeEventListener(type, wrapped, options));
  }

  listen('mousemove', (event) => {
    if (isEngineBlocked()) return;
    if (event.sourceCapabilities && event.sourceCapabilities.firesTouchEvents) return;
    handleMove(makeSample(event.clientX, event.clientY, 'mouse', performance.now()));
  });

  listen('touchstart', (event) => {
    if (isEngineBlocked() || isHudEvent(event)) return;

    if (event.touches.length === 1 && !multiTouchActive) {
      const t = event.touches[0];
      const sample = makeSample(t.clientX, t.clientY, 'touch', performance.now());
      try {
        const isLocked = engineState?.touchMode === 'locked';
        const onTree = !isLocked && engine.hitTest(sample).region === 'tree';
        if (isLocked || onTree) {
          isTouchInteracting = true;
          engine.setOrbitEnabled(false);
          circleGesture.reset();
          handleMove(sample);
        } else {
          isTouchInteracting = false;
          engine.setOrbitEnabled(true);
        }
      } catch (err) {
        reportError(err);
      }
      return;
    }

    // 第二指介入：两模式均交由 OrbitControls，终止单指画圈并失效点击候选
    multiTouchActive = true;
    isTouchInteracting = false;
    pointerDownCandidate = null;
    circleGesture.reset();
    try {
      engine.setOrbitEnabled(true);
    } catch (err) {
      reportError(err);
    }
  }, { capture: true, passive: true });

  listen('touchmove', (event) => {
    if (isEngineBlocked()) return;
    if (isTouchInteracting && !multiTouchActive && event.touches.length === 1) {
      const t = event.touches[0];
      handleMove(makeSample(t.clientX, t.clientY, 'touch', performance.now()));
    }
  }, { capture: true, passive: true });

  listen('touchend', (event) => {
    if (isEngineBlocked()) return;
    if (event.touches.length === 0) {
      isTouchInteracting = false;
      multiTouchActive = false;
      try {
        engine.setOrbitEnabled(engineState?.touchMode !== 'locked');
      } catch (err) {
        reportError(err);
      }
    }
  }, { capture: true, passive: true });

  function cancelTouchSession(remainingTouches) {
    const hadSession = isTouchInteracting || multiTouchActive || pointerDownCandidate !== null;
    isTouchInteracting = false;
    pointerDownCandidate = null;
    circleGesture.reset();
    if (isEngineBlocked() || !hadSession) return;
    try {
      engine.cancelOrbitGesture();
      if (remainingTouches === 0) {
        multiTouchActive = false;
        engine.setOrbitEnabled(engineState?.touchMode !== 'locked');
      } else {
        multiTouchActive = true;
        engine.setOrbitEnabled(false);
      }
    } catch (err) {
      reportError(err);
    }
  }

  listen('touchcancel', (event) => {
    cancelTouchSession(event.touches.length);
  }, { capture: true, passive: true });

  listen('pointerdown', (event) => {
    if (isEngineBlocked() || isHudEvent(event) || multiTouchActive || event.isPrimary === false) return;
    pointerDownCandidate = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY
    };
  }, { capture: true });

  listen('pointerup', (event) => {
    if (!pointerDownCandidate || event.pointerId !== pointerDownCandidate.pointerId) return;
    const candidate = pointerDownCandidate;
    pointerDownCandidate = null;
    if (isEngineBlocked() || isHudEvent(event) || multiTouchActive) return;

    const moveDist = Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y);
    if (moveDist < 8) {
      if (!songTriggeredByClicks) {
        clickAccumulate += 1;
        if (clickAccumulate >= 3) {
          songTriggeredByClicks = true;
          const status = engineState?.music?.status;
          if (status !== 'playing' && status !== 'starting') {
            Promise.resolve()
              .then(() => engine.setMusicEnabled(true))
              .then((res) => {
                if (!disposed && res?.status === 'playing') {
                  emitToast('🎵 累计点击 3 次 · 已自动播放专属圣诞主题曲！', 1800);
                }
              })
              .catch((err) => reportError(err));
          }
        }
      }

      const pointerType = event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse';
      const sample = makeSample(event.clientX, event.clientY, pointerType, performance.now());
      try {
        const res = engine.interactAt(sample, 'click');
        if (res?.effects?.includes('regrown')) {
          emitToast('🌟 黄色五角星倾泻粒子流 · 重新形成圣诞树', 1800);
        }
      } catch (err) {
        reportError(err);
      }
    }
  }, { capture: true });

  listen('pointercancel', (event) => {
    if (!pointerDownCandidate || event.pointerId !== pointerDownCandidate.pointerId) return;
    pointerDownCandidate = null;
    circleGesture.reset();
    if (!isEngineBlocked()) {
      try {
        engine.cancelOrbitGesture();
      } catch (err) {
        reportError(err);
      }
    }
  }, { capture: true });

  listen('blur', () => {
    const hadSession = isTouchInteracting || multiTouchActive || pointerDownCandidate !== null;
    clearSessionState();
    if (!isEngineBlocked() && hadSession) {
      try {
        engine.cancelOrbitGesture();
        engine.setOrbitEnabled(engineState?.touchMode !== 'locked');
      } catch (err) {
        reportError(err);
      }
    }
  }, { capture: true });

  listen('keydown', (event) => {
    if (isInteractiveControl(root.activeElement) || isInteractiveControl(event.target) || isHudEvent(event)) {
      return;
    }

    if (event.code === 'KeyH') {
      root.body?.classList.toggle('ui-hidden');
      return;
    }

    if (isEngineBlocked()) return;

    if (event.code === 'Space') {
      event.preventDefault();
      try {
        engine.regrow();
      } catch (err) {
        reportError(err);
      }
    } else if (event.code === 'KeyM') {
      const status = engineState?.music?.status;
      const nextEnabled = !(status === 'playing' || status === 'starting');
      Promise.resolve()
        .then(() => engine.setMusicEnabled(nextEnabled))
        .catch((err) => reportError(err));
    }
  }, { capture: true });

  return {
    setState(state) {
      if (disposed || !state) return;
      const prevTouchMode = engineState?.touchMode;
      engineState = state;

      if (state.lifecycle === 'failed' || state.lifecycle === 'disposed') {
        clearSessionState();
        return;
      }

      if (prevTouchMode && state.touchMode !== prevTouchMode) {
        const hadSession = isTouchInteracting || multiTouchActive || pointerDownCandidate !== null;
        clearSessionState();
        if (hadSession) {
          try {
            engine.cancelOrbitGesture();
            engine.setOrbitEnabled(state.touchMode !== 'locked');
          } catch (err) {
            reportError(err);
          }
        }
      }
    },
    dispose() {
      if (disposed) return;
      const hadSession = isTouchInteracting || multiTouchActive || pointerDownCandidate !== null;
      disposed = true;
      clearSessionState();
      if (!isEngineBlocked() && hadSession) {
        try {
          engine.cancelOrbitGesture();
          engine.setOrbitEnabled(engineState?.touchMode !== 'locked');
        } catch (_) {
          // 卸载阶段忽略引擎清理异常
        }
      }
      cleanups.splice(0).reverse().forEach((fn) => fn());
    }
  };
}
