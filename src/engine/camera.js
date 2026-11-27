import { THREE } from './three.js';

export function createCamera(width, height) {
  const aspect = width / height;
  const camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 400);
  camera.position.set(0, 2.8, aspect < 0.85 ? 45 : 32);
  return camera;
}
