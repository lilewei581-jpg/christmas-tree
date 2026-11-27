import { THREE } from '../engine/three.js';
import { STAR_TOP_Y, TREE_HEIGHT, RING_COUNT } from './constants.js';

export function createRingParticles({ parent, material: treeMat, palette: PALETTE }) {
  // 地面精致极光倒影光环 (增加立体站立感)
  const ringGeo = new THREE.BufferGeometry();
  const rPos = new Float32Array(RING_COUNT * 3);
  const rCol = new Float32Array(RING_COUNT * 3);
  const rSize = new Float32Array(RING_COUNT);
  const rAlpha = new Float32Array(RING_COUNT);
  const rPhase = new Float32Array(RING_COUNT);
  const rSpeed = new Float32Array(RING_COUNT);
  for (let i = 0; i < RING_COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 2.0 + Math.pow(Math.random(), 0.7) * 7.2;
    rPos[i * 3] = Math.cos(a) * rad;
    rPos[i * 3 + 1] = STAR_TOP_Y - 0.85 - TREE_HEIGHT - 0.35;
    rPos[i * 3 + 2] = Math.sin(a) * rad;
    const c = Math.random() > 0.5 ? PALETTE.iceBlue : PALETTE.violet;
    rCol[i * 3] = c.r; rCol[i * 3 + 1] = c.g; rCol[i * 3 + 2] = c.b;
    rSize[i] = 0.16 + Math.random() * 0.2;
    rAlpha[i] = 0.35 * (1 - (rad - 2.0) / 7.5);
    rPhase[i] = Math.random() * 6.28;
    rSpeed[i] = 1.5 + Math.random() * 2.0;
  }
  ringGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  ringGeo.setAttribute('aColor', new THREE.BufferAttribute(rCol, 3));
  ringGeo.setAttribute('aSize', new THREE.BufferAttribute(rSize, 1));
  ringGeo.setAttribute('aAlpha', new THREE.BufferAttribute(rAlpha, 1));
  ringGeo.setAttribute('aPhase', new THREE.BufferAttribute(rPhase, 1));
  ringGeo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(rSpeed, 1));
  parent.add(new THREE.Points(ringGeo, treeMat));

}
