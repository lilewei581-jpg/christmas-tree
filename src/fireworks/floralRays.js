import { THREE } from '../engine/three.js';

export function buildFloralRays(resources, burstGroup, count, minLen, maxLen, droopBase, colStart, colEnd, segs = 14) {
  const rays = [];
  for (let i = 0; i < count; i++) {
    // 使用黄金螺旋球面均匀分布，让烟花形状圆润饱满、接近真实礼花弹
    const y = 1 - (i / (count - 1)) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const goldenAngle = i * 2.39996323 + (Math.random() - 0.5) * 0.25;
    const dir = new THREE.Vector3(
      Math.cos(goldenAngle) * rAtY + (Math.random() - 0.5) * 0.14,
      y + (Math.random() - 0.5) * 0.14,
      Math.sin(goldenAngle) * rAtY + (Math.random() - 0.5) * 0.14
    ).normalize();

    const len = minLen + Math.random() * (maxLen - minLen);
    const linePos = new Float32Array(segs * 3);
    const lineCol = new Float32Array(segs * 3);

    // 顶点色渐变：尾部融入夜空暗淡，中段饱满色彩，头部柔和提亮
    for (let s = 0; s < segs; s++) {
      const frac = s / (segs - 1);
      const c = colStart.clone().lerp(colEnd, frac);
      const fadeTail = Math.pow(frac, 0.85);
      lineCol[s * 3] = c.r * fadeTail;
      lineCol[s * 3 + 1] = c.g * fadeTail;
      lineCol[s * 3 + 2] = c.b * fadeTail;
    }

    const rGeo = resources.geometry(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    rGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
    const rMat = resources.material(new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.0
    }));
    const rLine = new THREE.Line(rGeo, rMat);
    burstGroup.add(rLine);

    rays.push({
      line: rLine,
      mat: rMat,
      dir,
      maxLen: len,
      segs,
      droop: droopBase * (0.75 + Math.random() * 0.55)
    });
  }
  return rays;
}
