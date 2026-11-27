const THREE = globalThis.THREE;

if (!THREE || THREE.REVISION !== '128' || typeof THREE.OrbitControls !== 'function') {
  const error = new Error('The page must load the bundled Three.js r128 and OrbitControls before the application modules.');
  error.code = 'THREE_BRIDGE_UNAVAILABLE';
  throw error;
}

const OrbitControls = THREE.OrbitControls;

export { THREE, OrbitControls };