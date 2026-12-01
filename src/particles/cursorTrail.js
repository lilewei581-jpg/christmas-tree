import { THREE } from '../engine/three.js';
import { TRAIL_MAX } from './constants.js';

export function createCursorTrail({ scene, material: treeMat, palette: PALETTE }) {
  const trailGeo = new THREE.BufferGeometry();
  const trPos = new Float32Array(TRAIL_MAX * 3);
  const trCol = new Float32Array(TRAIL_MAX * 3);
  const trSize = new Float32Array(TRAIL_MAX);
  const trAlpha = new Float32Array(TRAIL_MAX);
  const trPhase = new Float32Array(TRAIL_MAX);
  const trSpeed = new Float32Array(TRAIL_MAX);
  const trLife = new Float32Array(TRAIL_MAX);
  let trCursor = 0;

  for (let i = 0; i < TRAIL_MAX; i++) {
    trAlpha[i] = 0; trPhase[i] = i; trSpeed[i] = 4.0;
  }
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
  trailGeo.setAttribute('aColor', new THREE.BufferAttribute(trCol, 3));
  trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trSize, 1));
  trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trAlpha, 1));
  trailGeo.setAttribute('aPhase', new THREE.BufferAttribute(trPhase, 1));
  trailGeo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(trSpeed, 1));
  scene.add(new THREE.Points(trailGeo, treeMat));

  function spawnCursorSpark(worldPt) {
    const idx = trCursor;
    trCursor = (trCursor + 1) % TRAIL_MAX;
    const i3 = idx * 3;
    trPos[i3] = worldPt.x + (Math.random() - 0.5) * 0.1;
    trPos[i3 + 1] = worldPt.y + (Math.random() - 0.5) * 0.1;
    trPos[i3 + 2] = worldPt.z + (Math.random() - 0.5) * 0.1;
    const c = Math.random() > 0.5 ? PALETTE.cyanSpark : PALETTE.auroraPink;
    trCol[i3] = c.r; trCol[i3 + 1] = c.g; trCol[i3 + 2] = c.b;
    trSize[idx] = 0.2 + Math.random() * 0.18;
    trAlpha[idx] = 0.7;
    trLife[idx] = 1.0;
  }

  return { spawn: spawnCursorSpark, update() {
    const trAlphaAttr = trailGeo.attributes.aAlpha;
    for (let i = 0; i < TRAIL_MAX; i++) {
      if (trLife[i] > 0) {
        trLife[i] -= 0.05;
        trAlpha[i] = Math.max(0, trLife[i] * 0.7);
      }
    }
    trAlphaAttr.needsUpdate = true;

  } };
}
