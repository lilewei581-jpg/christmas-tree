import { OrbitControls } from './three.js';

export function createControls(camera, canvas) {
  let controls;
  let disposed = false;

  function build(target) {
    const next = new OrbitControls(camera, canvas);
    next.enableDamping = true;
    next.dampingFactor = 0.06;
    next.minDistance = 12;
    next.maxDistance = 68;
    next.target.copy(target);
    return next;
  }

  // Avoid a frame-time camera update here: match the original initialization order.
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 12;
  controls.maxDistance = 68;
  controls.target.set(0, 1.0, 0);

  return {
    setEnabled(enabled) { if (!disposed) controls.enabled = enabled; },
    update() { if (!disposed) controls.update(); },
    cancelGesture() {
      if (disposed) return;
      const target = controls.target.clone();
      const position = camera.position.clone();
      const enabled = controls.enabled;
      // r128 has no public cancellation method; replacing controls removes its
      // temporary document listeners and damping deltas without editing vendor code.
      controls.dispose();
      controls = build(target);
      camera.position.copy(position);
      controls.enabled = enabled;
      controls.update();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      controls.dispose();
    }
  };
}
