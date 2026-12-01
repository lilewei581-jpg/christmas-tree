import { THREE } from '../engine/three.js';
import { SNOW_COUNT } from './constants.js';

export function createSnowParticles({ scene, material: treeMat, palette: PALETTE }) {
  const snowGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SNOW_COUNT * 3);
  const sCol = new Float32Array(SNOW_COUNT * 3);
  const sSize = new Float32Array(SNOW_COUNT);
  const sAlpha = new Float32Array(SNOW_COUNT);
  const sPhase = new Float32Array(SNOW_COUNT);
  const sSpeed = new Float32Array(SNOW_COUNT);
  const sVelY = new Float32Array(SNOW_COUNT);
  const sBaseX = new Float32Array(SNOW_COUNT);
  const sDriftPhase = new Float32Array(SNOW_COUNT);

  for (let i = 0; i < SNOW_COUNT; i++) {
    const i3 = i * 3;
    sPos[i3] = (Math.random() - 0.5) * 65;
    sBaseX[i] = sPos[i3];
    sPos[i3 + 1] = (Math.random() - 0.5) * 45;
    sPos[i3 + 2] = (Math.random() - 0.5) * 65;
    const sc = Math.random() > 0.35 ? PALETTE.diamondWhite : PALETTE.cyanSpark;
    sCol[i3] = sc.r; sCol[i3 + 1] = sc.g; sCol[i3 + 2] = sc.b;
    sSize[i] = 0.14 + Math.random() * 0.2;
    sAlpha[i] = 0.35 + Math.random() * 0.35;
    sPhase[i] = Math.random() * 6.28;
    sDriftPhase[i] = Math.random() * 6.28;
    sSpeed[i] = 1.2 + Math.random() * 2.0;
    sVelY[i] = 0.02 + Math.random() * 0.04;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  snowGeo.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  snowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
  snowGeo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(sSpeed, 1));
  scene.add(new THREE.Points(snowGeo, treeMat));

  return { update(nowSec, dt) {
    const snowPosAttr = snowGeo.attributes.position;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const i3 = i * 3;
      sPos[i3 + 1] -= sVelY[i] * dt * 60;
      if (sPos[i3 + 1] < -20) {
        sPos[i3 + 1] = 24;
        sPos[i3] = (Math.random() - 0.5) * 65;
        sBaseX[i] = sPos[i3];
        sPos[i3 + 2] = (Math.random() - 0.5) * 65;
      }
      sPos[i3] = sBaseX[i] + Math.sin(nowSec * 0.8 + sDriftPhase[i]) * 0.6;
    }
    snowPosAttr.needsUpdate = true;

  } };
}
