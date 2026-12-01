// Internal task ownership; independent of the public EngineController contract.
export function createLifetime(windowRef = globalThis.window) {
  let disposed = false;
  const frames = new Set();
  const timeouts = new Set();
  const cleanups = [];

  function onDispose(cleanup) {
    if (disposed) cleanup();
    else cleanups.push(cleanup);
  }

  function listen(target, type, callback, options) {
    if (disposed) return;
    const guarded = event => { if (!disposed) callback(event); };
    target.addEventListener(type, guarded, options);
    onDispose(() => target.removeEventListener(type, guarded, options));
  }

  function requestFrame(callback) {
    if (disposed) return null;
    const id = windowRef.requestAnimationFrame(time => {
      frames.delete(id);
      if (!disposed) callback(time);
    });
    frames.add(id);
    return id;
  }

  function scheduleTimeout(callback, delay) {
    if (disposed) return null;
    const id = windowRef.setTimeout(() => {
      timeouts.delete(id);
      if (!disposed) callback();
    }, delay);
    timeouts.add(id);
    return id;
  }

  function cancelTimeout(id) {
    windowRef.clearTimeout(id);
    timeouts.delete(id);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    frames.forEach(id => windowRef.cancelAnimationFrame(id));
    frames.clear();
    timeouts.forEach(id => windowRef.clearTimeout(id));
    timeouts.clear();
    const errors = [];
    for (const cleanup of cleanups.splice(0).reverse()) {
      try { cleanup(); } catch (error) { errors.push(error); }
    }
    if (errors.length) console.error(new AggregateError(errors, 'Lifetime cleanup failed.'));
  }

  return { get disposed() { return disposed; }, listen, onDispose,
    requestFrame, scheduleTimeout, cancelTimeout, dispose };
}
