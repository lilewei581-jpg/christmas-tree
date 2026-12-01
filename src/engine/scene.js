import { THREE } from './three.js';
import { engineError } from './errors.js';
import { createCamera } from './camera.js';
import { createRenderer } from './renderer.js';
import { createControls } from './controls.js';
import { disposeScene } from './resources.js';

// Internal scene adapter; this is not the proposed public EngineController.
export function createSceneEngine({ canvas, windowRef = globalThis.window, onFatal } = {}) {
  if (!windowRef?.HTMLCanvasElement || !(canvas instanceof windowRef.HTMLCanvasElement) ||
      canvas.ownerDocument !== windowRef.document) {
    throw engineError('INVALID_ARGUMENT', 'A canvas from the supplied window is required.');
  }
  const scene = new THREE.Scene();
  const camera = createCamera(windowRef.innerWidth, windowRef.innerHeight);
  let renderer;
  let controls;
  let lifecycle = 'created';
  let followWindow = true;
  const readDpr = () => Math.min(windowRef.devicePixelRatio || 1, 2.5);

  function dispose() {
    if (lifecycle === 'disposed') return;
    lifecycle = 'disposed';
    canvas.removeEventListener('webglcontextlost', contextLost);
    controls?.dispose();
    disposeScene(scene);
    renderer?.dispose();
  }

  function fail(cause) {
    if (lifecycle === 'failed' || lifecycle === 'disposed') return;
    lifecycle = 'failed';
    controls?.setEnabled(false);
    const error = engineError('WEBGL_RUNTIME_FAILED', 'The WebGL scene cannot continue.', cause);
    try { onFatal?.(error); }
    finally { dispose(); }
    return error;
  }

  function contextLost(event) {
    event.preventDefault();
    fail(event);
  }

  try {
    renderer = createRenderer(canvas, windowRef);
    controls = createControls(camera, canvas);
    canvas.addEventListener('webglcontextlost', contextLost);
    lifecycle = 'running';
  } catch (cause) {
    dispose();
    throw engineError('WEBGL_INIT_FAILED', 'Could not initialize the WebGL scene.', cause);
  }

  function resize(size) {
    if (lifecycle !== 'running') return renderer.DPR;
    const next = size || { width: windowRef.innerWidth, height: windowRef.innerHeight,
      pixelRatio: windowRef.devicePixelRatio || 1 };
    const pixelRatio = renderer.resize(next);
    camera.aspect = next.width / next.height;
    camera.updateProjectionMatrix();
    followWindow = size === undefined;
    return pixelRatio;
  }

  return {
    scene, camera,
    get DPR() { return renderer.DPR; },
    get lifecycle() { return lifecycle; },
    setOrbitEnabled(enabled) {
      if (lifecycle === 'running') controls.setEnabled(enabled);
    },
    resize,
    cancelOrbitGesture() { if (lifecycle === 'running') controls.cancelGesture(); },
    update() {
      if (lifecycle !== 'running') return;
      if (followWindow && readDpr() !== renderer.DPR) resize();
      controls.update();
    },
    render() {
      if (lifecycle !== 'running') return;
      try { renderer.render(scene, camera); }
      catch (cause) { throw fail(cause); }
    },
    dispose
  };
}
