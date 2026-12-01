import { THREE } from './three.js';
import { engineError } from './errors.js';

export function createRenderer(canvas, windowRef) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: 'high-performance'
  });
  let pixelRatio;
  let disposed = false;

  function resize(size = {
    width: windowRef.innerWidth, height: windowRef.innerHeight,
    pixelRatio: windowRef.devicePixelRatio || 1
  }) {
    if (disposed) return pixelRatio;
    const { width, height, pixelRatio: requestedDpr } = size;
    if (![width, height, requestedDpr].every(value => Number.isFinite(value) && value > 0)) {
      throw engineError('INVALID_ARGUMENT', 'Viewport dimensions and DPR must be finite positive numbers.');
    }
    pixelRatio = Math.min(requestedDpr, 2.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    return pixelRatio;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    renderer.dispose();
  }

  try { resize(); }
  catch (error) { dispose(); throw error; }

  return {
    get DPR() { return pixelRatio; },
    resize,
    render(scene, camera) { if (!disposed) renderer.render(scene, camera); },
    dispose
  };
}
