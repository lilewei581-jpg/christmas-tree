import { THREE, OrbitControls } from './three.js';

function engineError(code, message, cause) {
  return Object.assign(new Error(message, { cause }), { code });
}

// Internal scene adapter; this is not the proposed public EngineController.
export function createSceneEngine({ canvas, windowRef = globalThis.window, onFatal } = {}) {
  if (!windowRef?.HTMLCanvasElement || !(canvas instanceof windowRef.HTMLCanvasElement) ||
      canvas.ownerDocument !== windowRef.document) {
    throw engineError('INVALID_ARGUMENT', 'A canvas from the supplied window is required.');
  }
  const scene = new THREE.Scene();
  const aspect = windowRef.innerWidth / windowRef.innerHeight;
  const camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 400);
  camera.position.set(0, 2.8, aspect < 0.85 ? 45 : 32);
  let renderer;
  let controls;
  let lifecycle = 'created';
  let pixelRatio;
  const readDpr = () => Math.min(windowRef.devicePixelRatio || 1, 2.5);

  function dispose() {
    if (lifecycle === 'disposed') return;
    lifecycle = 'disposed';
    canvas.removeEventListener('webglcontextlost', contextLost);
    controls?.dispose();
    const geometries = new Set();
    const materials = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      for (const material of [].concat(object.material || [])) materials.add(material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    scene.clear();
    renderer?.dispose();
  }

  function fail(cause) {
    if (lifecycle === 'failed' || lifecycle === 'disposed') return;
    lifecycle = 'failed';
    if (controls) controls.enabled = false;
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
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true,
      powerPreference: 'high-performance' });
    pixelRatio = readDpr();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(windowRef.innerWidth, windowRef.innerHeight);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 12;
    controls.maxDistance = 68;
    controls.target.set(0, 1.0, 0);
    canvas.addEventListener('webglcontextlost', contextLost);
    lifecycle = 'running';
  } catch (cause) {
    dispose();
    throw engineError('WEBGL_INIT_FAILED', 'Could not initialize the WebGL scene.', cause);
  }

  function resize() {
    if (lifecycle !== 'running') return pixelRatio;
    camera.aspect = windowRef.innerWidth / windowRef.innerHeight;
    camera.updateProjectionMatrix();
    pixelRatio = readDpr();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(windowRef.innerWidth, windowRef.innerHeight);
    return pixelRatio;
  }

  return {
    scene, camera,
    get DPR() { return pixelRatio; },
    get lifecycle() { return lifecycle; },
    setOrbitEnabled(enabled) {
      if (lifecycle === 'running') controls.enabled = enabled;
    },
    resize,
    update() {
      if (lifecycle !== 'running') return;
      if (readDpr() !== pixelRatio) resize();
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
