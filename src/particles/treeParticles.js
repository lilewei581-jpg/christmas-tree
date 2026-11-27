import { THREE } from '../engine/three.js';
import { STAR_TOP_Y, TREE_COUNT, TREE_HEIGHT, TREE_MAX_RADIUS } from './constants.js';
import { createDiamondMaterial } from './material.js';
import { createRingParticles } from './ringParticles.js';

export function createTreeParticles({ scene, palette: PALETTE, pickTreeColor, pixelRatio }) {
  const TIER_COUNT = 8; // 8 层分明、优雅下垂外挑的树冠层

  const treeGeo = new THREE.BufferGeometry();
  const tPos = new Float32Array(TREE_COUNT * 3);
  const tCol = new Float32Array(TREE_COUNT * 3);
  const tSize = new Float32Array(TREE_COUNT);
  const tAlpha = new Float32Array(TREE_COUNT);
  const tPhase = new Float32Array(TREE_COUNT);
  const tSpeed = new Float32Array(TREE_COUNT);

  const targetPos = new Float32Array(TREE_COUNT * 3);
  const targetCol = new Float32Array(TREE_COUNT * 3);
  const baseSizes = new Float32Array(TREE_COUNT);
  const heightRatio = new Float32Array(TREE_COUNT);

  // 物理状态: 0 = 树上正常闪烁 / 尚未点亮, 1 = 鼠标划过炸开飞散中
  const pState = new Uint8Array(TREE_COUNT);
  const pLit = new Uint8Array(TREE_COUNT); // 0 = 尚未被流光点亮, 1 = 已被粒子流点亮
  const pVel = new Float32Array(TREE_COUNT * 3);
  const pLife = new Float32Array(TREE_COUNT);
  const pMaxLife = new Float32Array(TREE_COUNT);

  for (let i = 0; i < TREE_COUNT; i++) {
    const i3 = i * 3;
    // u: 0(树顶) -> 1(树底)，用 pow(random, 0.65) 让底部有足够密度但顶部依然挺拔尖锐
    const u = Math.pow(Math.random(), 0.65);
    heightRatio[i] = u;

    // 锯齿状松枝轮廓：每一层从上往下逐渐张开到枝尖，再收窄进入下一层
    const tierFloat = u * TIER_COUNT;
    const tierLocal = tierFloat - Math.floor(tierFloat); // 0(层顶内收) -> 1(层底枝尖)
    // 整体 A 字锥形基底 + 分层锯齿外扩 (绝不会变成圆鼓鼓的葫芦)
    const coneBaseR = Math.pow(u, 0.92) * TREE_MAX_RADIUS;
    const branchProfile = 0.62 + 0.44 * Math.pow(tierLocal, 0.85);
    const maxRAtU = coneBaseR * branchProfile;

    // 枝尖微微下垂的精致弧度
    const branchDroop = Math.pow(tierLocal, 2.0) * 0.35 * u;
    const y = (STAR_TOP_Y - 0.85) - u * TREE_HEIGHT - branchDroop;

    const isRibbon = Math.random() < 0.22;
    let tx, tz;

    if (isRibbon) {
      // 3 条纤细优雅的螺旋灯带，贴合树冠外缘盘旋
      const strand = i % 3;
      const spiralTurns = 4.5;
      const angle = u * Math.PI * 2 * spiralTurns + (strand * Math.PI * 2 / 3) + (Math.random() - 0.5) * 0.1;
      const r = coneBaseR * 1.04 + (Math.random() - 0.5) * 0.14;
      tx = Math.cos(angle) * r;
      tz = Math.sin(angle) * r;
    } else {
      // 分簇放射状松枝纹理 (每层约 9~12 簇分支，让树看起来有真实枝桠质感)
      const branchesPerTier = 10 + Math.floor(u * 4);
      const branchIdx = Math.floor(Math.random() * branchesPerTier);
      const baseAngle = (branchIdx / branchesPerTier) * Math.PI * 2 + Math.floor(tierFloat) * 0.45;
      const angleSpread = (Math.random() - 0.5) * (0.38 - u * 0.08);
      const angle = baseAngle + angleSpread;

      // 粒子更多集中在树枝中段到枝尖，形成清晰立体剪影
      const radialDist = 0.22 + 0.78 * Math.pow(Math.random(), 0.52);
      const r = maxRAtU * radialDist;
      tx = Math.cos(angle) * r;
      tz = Math.sin(angle) * r;
    }

    targetPos[i3] = tx;
    targetPos[i3 + 1] = y;
    targetPos[i3 + 2] = tz;

    const col = pickTreeColor(isRibbon);
    targetCol[i3] = col.r;
    targetCol[i3 + 1] = col.g;
    targetCol[i3 + 2] = col.b;

    tPos[i3] = tx;
    tPos[i3 + 1] = y;
    tPos[i3 + 2] = tz;

    tCol[i3] = col.r;
    tCol[i3 + 1] = col.g;
    tCol[i3 + 2] = col.b;

    const sz = isRibbon ? (0.34 + Math.random() * 0.28) : (0.18 + Math.random() * 0.30);
    baseSizes[i] = sz;
    tSize[i] = sz;
    tAlpha[i] = 0.0;
    tPhase[i] = Math.random() * Math.PI * 2;
    tSpeed[i] = 1.8 + Math.random() * 4.2;
  }

  treeGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  treeGeo.setAttribute('aColor', new THREE.BufferAttribute(tCol, 3));
  treeGeo.setAttribute('aSize', new THREE.BufferAttribute(tSize, 1));
  treeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(tAlpha, 1));
  treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(tPhase, 1));
  treeGeo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(tSpeed, 1));

  const treeMat = createDiamondMaterial(pixelRatio);

  const treeGroup = new THREE.Group();
  treeGroup.add(new THREE.Points(treeGeo, treeMat));

  createRingParticles({ parent: treeGroup, material: treeMat, palette: PALETTE });

  scene.add(treeGroup);

  function regrow() {
    for (let i = 0; i < TREE_COUNT; i++) {
      pState[i] = 0;
      pLit[i] = 0;
      tAlpha[i] = 0;
      tSize[i] = baseSizes[i];
      const i3 = i * 3;
      tPos[i3] = targetPos[i3];
      tPos[i3 + 1] = targetPos[i3 + 1];
      tPos[i3 + 2] = targetPos[i3 + 2];
    }
  }
  function explodeNear(worldPoint, radius, power = 1.0) {
    const localPt = treeGroup.worldToLocal(worldPoint.clone());
    const rSq = radius * radius;
    for (let i = 0; i < TREE_COUNT; i++) {
      if (pState[i] !== 0 || tAlpha[i] < 0.2) continue;
      const i3 = i * 3;
      const dx = tPos[i3] - localPt.x;
      const dy = tPos[i3 + 1] - localPt.y;
      const dz = tPos[i3 + 2] - localPt.z;
      const dSq = dx * dx + dy * dy + dz * dz;

      if (dSq < rSq) {
        pState[i] = 1;
        pLife[i] = 0;
        pMaxLife[i] = 1.3 + Math.random() * 1.4;
        const dist = Math.sqrt(dSq) + 0.05;
        const spd = (0.06 + Math.random() * 0.16) * power;
        pVel[i3] = (dx / dist + (Math.random() - 0.5) * 0.8) * spd;
        pVel[i3 + 1] = (dy / dist + (Math.random() - 0.2) * 0.8) * spd + 0.04 * power;
        pVel[i3 + 2] = (dz / dist + (Math.random() - 0.5) * 0.8) * spd;
        // 炸开成大小不一的粒子
        tSize[i] = baseSizes[i] * (0.65 + Math.pow(Math.random(), 1.3) * 2.1);
      }
    }
  }
  function update(nowSec, dt, growHeadU, autoHeal) {
    treeMat.uniforms.uTime.value = nowSec;
    treeGroup.rotation.y = nowSec * 0.14;
    const posAttr = treeGeo.attributes.position;
    const colAttr = treeGeo.attributes.aColor;
    const sizeAttr = treeGeo.attributes.aSize;
    const alphaAttr = treeGeo.attributes.aAlpha;

    for (let i = 0; i < TREE_COUNT; i++) {
      const i3 = i * 3;
      const u = heightRatio[i];

      if (pState[i] === 0) {
        if (pLit[i] === 0) {
          // 随粒子流前缘由上往下依次显现并过渡颜色
          const diff = growHeadU - u;
          if (diff <= 0) {
            tAlpha[i] = 0;
          } else if (diff < 0.16) {
            const p = diff / 0.16;
            // 刚被粒子流点亮的瞬间带有金色高光余晖，迅速过渡为对应极光碎钻色
            tCol[i3] = THREE.MathUtils.lerp(PALETTE.goldCore.r, targetCol[i3], p);
            tCol[i3 + 1] = THREE.MathUtils.lerp(PALETTE.goldCore.g, targetCol[i3 + 1], p);
            tCol[i3 + 2] = THREE.MathUtils.lerp(PALETTE.goldCore.b, targetCol[i3 + 2], p);
            tAlpha[i] = p * 0.92;
            tSize[i] = baseSizes[i] * (1.35 - 0.35 * p);
          } else {
            pLit[i] = 1;
            tCol[i3] = targetCol[i3];
            tCol[i3 + 1] = targetCol[i3 + 1];
            tCol[i3 + 2] = targetCol[i3 + 2];
            tAlpha[i] = 0.92;
            tSize[i] = baseSizes[i];
          }
        }
      } else {
        // 鼠标划过炸开成大小不一的粒子
        pLife[i] += dt;
        pVel[i3] *= 0.965;
        pVel[i3 + 1] = pVel[i3 + 1] * 0.965 - 0.004;
        pVel[i3 + 2] *= 0.965;

        tPos[i3] += pVel[i3];
        tPos[i3 + 1] += pVel[i3 + 1];
        tPos[i3 + 2] += pVel[i3 + 2];

        const lifeRatio = pLife[i] / pMaxLife[i];
        tAlpha[i] = Math.max(0, 1.0 - Math.pow(lifeRatio, 1.5));

        if (lifeRatio >= 1.0) {
          if (autoHeal) {
            pState[i] = 0;
            tPos[i3] = targetPos[i3];
            tPos[i3 + 1] = targetPos[i3 + 1];
            tPos[i3 + 2] = targetPos[i3 + 2];
            tSize[i] = baseSizes[i];
            tAlpha[i] = 0.92;
          } else {
            tAlpha[i] = 0;
          }
        }
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;

  }
  return { group: treeGroup, material: treeMat, regrow, explodeNear, update,
    setPixelRatio(value) { treeMat.uniforms.uPixelRatio.value = value; } };
}
