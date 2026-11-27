import { THREE } from '../engine/three.js';
import { STAR_TOP_Y, TREE_HEIGHT, TREE_MAX_RADIUS, STREAM_BUNDLES, STREAM_TAIL_LEN } from './constants.js';

export function createStreamParticles({ parent, material: treeMat, palette: PALETTE }) {
  const STREAM_TOTAL = STREAM_BUNDLES * STREAM_TAIL_LEN;

  const streamGeo = new THREE.BufferGeometry();
  const stPos = new Float32Array(STREAM_TOTAL * 3);
  const stCol = new Float32Array(STREAM_TOTAL * 3);
  const stSize = new Float32Array(STREAM_TOTAL);
  const stAlpha = new Float32Array(STREAM_TOTAL);
  const stPhase = new Float32Array(STREAM_TOTAL);
  const stSpeed = new Float32Array(STREAM_TOTAL);

  for (let i = 0; i < STREAM_TOTAL; i++) {
    stAlpha[i] = 0;
    stPhase[i] = i * 0.2;
    stSpeed[i] = 6.0;
  }
  streamGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
  streamGeo.setAttribute('aColor', new THREE.BufferAttribute(stCol, 3));
  streamGeo.setAttribute('aSize', new THREE.BufferAttribute(stSize, 1));
  streamGeo.setAttribute('aAlpha', new THREE.BufferAttribute(stAlpha, 1));
  streamGeo.setAttribute('aPhase', new THREE.BufferAttribute(stPhase, 1));
  streamGeo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(stSpeed, 1));

  const streamPoints = new THREE.Points(streamGeo, treeMat);
  parent.add(streamPoints);

  return { update(growHeadU) {
    const stPosAttr = streamGeo.attributes.position;
    const stColAttr = streamGeo.attributes.aColor;
    const stSizeAttr = streamGeo.attributes.aSize;
    const stAlphaAttr = streamGeo.attributes.aAlpha;

    for (let b = 0; b < STREAM_BUNDLES; b++) {
      const baseAngle = (b / STREAM_BUNDLES) * Math.PI * 2;
      for (let k = 0; k < STREAM_TAIL_LEN; k++) {
        const idx = b * STREAM_TAIL_LEN + k;
        const i3 = idx * 3;
        const tailLag = (k / STREAM_TAIL_LEN) * 0.34;
        const u = growHeadU - tailLag;

        if (u <= 0 || u >= 1.05 || growHeadU >= 1.18) {
          stAlpha[idx] = 0;
          continue;
        }

        const clampedU = THREE.MathUtils.clamp(u, 0, 1);
        const angle = baseAngle + clampedU * Math.PI * 2 * 4.2;
        const r = Math.pow(clampedU, 0.9) * TREE_MAX_RADIUS * 1.06 + Math.sin(k * 0.4) * 0.12;
        const y = (STAR_TOP_Y - 0.5) - clampedU * TREE_HEIGHT;

        stPos[i3] = Math.cos(angle) * r;
        stPos[i3 + 1] = y;
        stPos[i3 + 2] = Math.sin(angle) * r;

        // 颜色从顶部黄色，由上往下流淌渐变为极光冰蓝/粉紫
        const colorT = THREE.MathUtils.smoothstep(clampedU, 0.08, 0.85);
        const endCol = (b % 2 === 0) ? PALETTE.iceBlue : PALETTE.auroraPink;
        stCol[i3] = THREE.MathUtils.lerp(PALETTE.goldCore.r, endCol.r, colorT);
        stCol[i3 + 1] = THREE.MathUtils.lerp(PALETTE.goldCore.g, endCol.g, colorT);
        stCol[i3 + 2] = THREE.MathUtils.lerp(PALETTE.goldCore.b, endCol.b, colorT);

        const headFade = 1.0 - (k / STREAM_TAIL_LEN);
        const endFade = growHeadU > 0.92 ? Math.max(0, 1.0 - (growHeadU - 0.92) / 0.26) : 1.0;
        stAlpha[idx] = headFade * 0.9 * endFade;
        stSize[idx] = (0.22 + headFade * 0.38);
      }
    }
    stPosAttr.needsUpdate = true;
    stColAttr.needsUpdate = true;
    stSizeAttr.needsUpdate = true;
    stAlphaAttr.needsUpdate = true;

  } };
}
