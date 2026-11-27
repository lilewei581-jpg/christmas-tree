import { THREE } from '../engine/three.js';
import { STAR_TOP_Y, STAR_COUNT } from './constants.js';
import { createDiamondMaterial } from './material.js';

export function createStarParticles({ scene, palette: PALETTE, pixelRatio }) {
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starCol = new Float32Array(STAR_COUNT * 3);
  const starSize = new Float32Array(STAR_COUNT);
  const starAlpha = new Float32Array(STAR_COUNT);
  const starPhase = new Float32Array(STAR_COUNT);
  const starSpeed = new Float32Array(STAR_COUNT);

  const outerR = 1.45;
  const innerR = 0.58;
  const starVertices = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    starVertices.push(new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r));
  }

  for (let i = 0; i < STAR_COUNT; i++) {
    const i3 = i * 3;
    const seg = Math.floor(Math.random() * 10);
    const vA = starVertices[seg];
    const vB = starVertices[(seg + 1) % 10];
    const edgeT = Math.random();
    const isEdge = Math.random() < 0.78;

    let sx, sy, sz;
    if (isEdge) {
      sx = THREE.MathUtils.lerp(vA.x, vB.x, edgeT) + (Math.random() - 0.5) * 0.05;
      sy = THREE.MathUtils.lerp(vA.y, vB.y, edgeT) + (Math.random() - 0.5) * 0.05;
      sz = (Math.random() - 0.5) * 0.2;
    } else {
      const fill = Math.pow(Math.random(), 0.75);
      sx = THREE.MathUtils.lerp(vA.x, vB.x, edgeT) * fill;
      sy = THREE.MathUtils.lerp(vA.y, vB.y, edgeT) * fill;
      sz = (1 - fill) * (Math.random() > 0.5 ? 0.32 : -0.32);
    }

    starPos[i3] = sx;
    starPos[i3 + 1] = sy;
    starPos[i3 + 2] = sz;

    const c = PALETTE.goldCore.clone().lerp(PALETTE.goldWarm, Math.random() * 0.45);
    if (Math.random() > 0.85) c.lerp(PALETTE.diamondWhite, 0.5);
    starCol[i3] = c.r;
    starCol[i3 + 1] = c.g;
    starCol[i3 + 2] = c.b;

    starSize[i] = isEdge ? (0.36 + Math.random() * 0.26) : (0.25 + Math.random() * 0.22);
    starAlpha[i] = 0.92;
    starPhase[i] = Math.random() * Math.PI * 2;
    starSpeed[i] = 2.2 + Math.random() * 3.0;
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(starAlpha, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(starSpeed, 1));

  const starMat = createDiamondMaterial(pixelRatio);

  const starGroup = new THREE.Group();
  starGroup.position.set(0, STAR_TOP_Y, 0);
  starGroup.add(new THREE.Points(starGeo, starMat));
  scene.add(starGroup);

  return {
    isNear(worldPoint) { return worldPoint.distanceTo(starGroup.position) < 2.4; },
    update(nowSec) {
      starMat.uniforms.uTime.value = nowSec;
      starGroup.rotation.y = nowSec * 0.65;
    },
    setPixelRatio(value) { starMat.uniforms.uPixelRatio.value = value; }
  };
}
