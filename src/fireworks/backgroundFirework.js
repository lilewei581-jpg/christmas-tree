import { THREE } from '../engine/three.js';
import { buildFloralRays } from './floralRays.js';
import { createFireworkResources } from './resources.js';

export function createBackgroundFirework({ scene, palettes: FIREWORK_PALETTES,
  targetX = null, targetY = null, sizeMode = 'grand', customZ = null, onBloom = () => {} }) {
  const resources = createFireworkResources(scene);
  try {

    const isGrand = sizeMode === 'grand';
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    // 支持多方位纵深：树后远景 (-16~-26) 或 左右偏旁中前景 (-6~+6)
    const zDepth = customZ !== null
      ? customZ
      : (isGrand ? (-15 - Math.random() * 7) : (-18 - Math.random() * 8));
    const xPos = targetX !== null
      ? THREE.MathUtils.clamp(targetX, -24, 24)
      : (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 13);
    const startY = -12.5;
    const apexY = targetY !== null
      ? THREE.MathUtils.clamp(targetY, 5, 19)
      : (isGrand ? (9 + Math.random() * 7) : (7 + Math.random() * 9));

    // 1. 升空发射拖尾光丝 (顶点色渐变，头亮尾淡)
    const trailSegments = isGrand ? 22 : 16;
    const trailPositions = new Float32Array(trailSegments * 3);
    const trailColors = new Float32Array(trailSegments * 3);
    for (let i = 0; i < trailSegments; i++) {
      trailPositions[i * 3] = xPos;
      trailPositions[i * 3 + 1] = startY;
      trailPositions[i * 3 + 2] = zDepth;
      const frac = 1 - i / (trailSegments - 1);
      const c = palette.main.clone().lerp(palette.tip, frac * 0.65);
      const fade = Math.pow(frac, 1.3);
      trailColors[i * 3] = c.r * fade;
      trailColors[i * 3 + 1] = c.g * fade;
      trailColors[i * 3 + 2] = c.b * fade;
    }
    const trailGeo = resources.geometry(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    const trailMat = resources.material(new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: isGrand ? 0.78 : 0.60
    }));
    const trailLine = new THREE.Line(trailGeo, trailMat);
    resources.addObject(trailLine);

    // 2. 接近真实烟花的多层矢量花冠 (舒展但轻盈通透，绝不遮挡视野)
    const burstGroup = new THREE.Group();
    burstGroup.position.set(xPos, apexY, zDepth);
    burstGroup.visible = false;

    let rayData = [];
    if (isGrand) {
      // 外层：舒展垂柳主花冠 (76 根渐变弧线，尺寸精巧克制不挡树)
      rayData.push(...buildFloralRays(resources, burstGroup, 76, 5.6, 8.8, 2.8, palette.main, palette.tip, 14));
      // 中层：饱满菊花次花冠 (42 根对比色弧线)
      rayData.push(...buildFloralRays(resources, burstGroup, 42, 3.2, 5.2, 1.4, palette.mid, palette.main, 12));
      // 内层：精致花蕊 (24 根短弧)
      rayData.push(...buildFloralRays(resources, burstGroup, 24, 1.5, 2.5, 0.5, palette.tip, palette.mid, 8));
    } else {
      // 平时点缀夜空的小巧柔和烟花
      rayData.push(...buildFloralRays(resources, burstGroup, 30, 2.6, 4.2, 1.1, palette.main, palette.tip, 10));
    }

    // 极轻薄微光环 (不挡视野)
    const haloGeo = resources.geometry(new THREE.RingGeometry(0.12, 0.20, 48));
    const haloMat = resources.material(new THREE.MeshBasicMaterial({
      color: palette.main,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0
    }));
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    burstGroup.add(haloMesh);

    resources.addObject(burstGroup);

    const fw = {
      isGrand,
      phase: 'rising',
      t: 0,
      riseDuration: isGrand ? (0.78 + Math.random() * 0.22) : (0.65 + Math.random() * 0.2),
      bloomDuration: isGrand ? 2.4 : 1.6,
      xPos,
      startY,
      apexY,
      zDepth,
      swayFreq: 2.0 + Math.random() * 1.5,
      swayAmp: isGrand ? (0.25 + Math.random() * 0.2) : 0.18,
      trailLine,
      trailMat,
      trailSegments,
      burstGroup,
      rayData,
      haloMesh,
      haloMat
    };

    return { isGrand,
      update(dt) { return updateFirework(fw, dt, onBloom); },
      dispose: resources.dispose
    };
  } catch (error) {
    resources.dispose();
    throw error;
  }
}

function updateFirework(fw, dt, onBloom) {
  fw.t += dt;

  if (fw.phase === 'rising') {
    const p = Math.min(1, fw.t / fw.riseDuration);
    // 模拟真实烟花弹冲上高空时的重力减速
    const easeOut = 1 - Math.pow(1 - p, 2.8);
    const posAttr = fw.trailLine.geometry.attributes.position;
    const arr = posAttr.array;

    for (let s = 0; s < fw.trailSegments; s++) {
      const trailP = Math.max(0, easeOut - s * 0.015);
      const sy = THREE.MathUtils.lerp(fw.startY, fw.apexY, trailP);
      const sx = fw.xPos + Math.sin(trailP * Math.PI * fw.swayFreq) * fw.swayAmp;
      arr[s * 3] = sx;
      arr[s * 3 + 1] = sy;
      arr[s * 3 + 2] = fw.zDepth;
    }
    posAttr.needsUpdate = true;
    fw.trailMat.opacity = (1 - p * 0.25) * (fw.isGrand ? 0.9 : 0.65);

    if (p >= 1) {
      fw.phase = 'blooming';
      fw.t = 0;
      fw.trailLine.visible = false;
      fw.burstGroup.position.x = fw.xPos + Math.sin(Math.PI * fw.swayFreq) * fw.swayAmp;
      fw.burstGroup.visible = true;
      if (fw.isGrand) onBloom();
    }
  } else if (fw.phase === 'blooming') {
    const p = Math.min(1, fw.t / fw.bloomDuration);
    // 真实爆炸感：前 25% 迅速舒展冲出，后 75% 空气阻力减缓并优雅垂落消散
    const expand = 1 - Math.pow(1 - p, 3.6);
    const fadeOut = p < 0.15 ? (p / 0.15) : Math.pow(1 - (p - 0.15) / 0.85, 1.35);
    const maxOpacity = fw.isGrand ? 0.56 : 0.45;

    for (const ray of fw.rayData) {
      const pAttr = ray.line.geometry.attributes.position;
      const arr = pAttr.array;
      const headDist = expand * ray.maxLen;
      // 尾迹随着时间拉长后逐渐收缩熄灭
      const tailRatio = Math.max(0, (p - 0.22) / 0.78);
      const tailDist = headDist * Math.pow(tailRatio, 1.4) * 0.75;

      for (let s = 0; s < ray.segs; s++) {
        const frac = s / (ray.segs - 1);
        const d = THREE.MathUtils.lerp(tailDist, headDist, frac);
        const gravityDrop = Math.pow(p, 1.75) * ray.droop * (0.2 + 0.8 * frac);
        arr[s * 3] = ray.dir.x * d;
        arr[s * 3 + 1] = ray.dir.y * d - gravityDrop;
        arr[s * 3 + 2] = ray.dir.z * d;
      }
      pAttr.needsUpdate = true;
      ray.mat.opacity = fadeOut * maxOpacity;
    }

    const ringScale = 1 + expand * (fw.isGrand ? 14 : 9);
    fw.haloMesh.scale.set(ringScale, ringScale, 1);
    fw.haloMat.opacity = Math.max(0, (1 - p * 2.8) * (fw.isGrand ? 0.10 : 0.08));

    if (p >= 1) return true;
  }
  return false;
}
