import { THREE } from './engine/three.js';
import { createSceneEngine } from './engine/scene.js';
import { diamondVertexShader, diamondFragmentShader } from './shaders/diamondShaders.js';

// The entry owns RAF, timers, DOM listeners and audio; the scene owns GPU resources.
export function createChristmasTreeApp() {
  let disposed = false;
  let rafId = 0;
  let engine;
  let audioCtx = null;
  let musicOn = false;
  const bgmAudio = document.getElementById('bgm-audio');
  const cleanups = [];
  const pendingTimeouts = new Set();
  const audioVoices = new Set();

  function listen(target, type, callback, options) {
    const guarded = event => { if (!disposed) callback(event); };
    target.addEventListener(type, guarded, options);
    cleanups.push(() => target.removeEventListener(type, guarded, options));
  }

  function scheduleTimeout(callback, delay) {
    const id = window.setTimeout(() => {
      pendingTimeouts.delete(id);
      if (!disposed) callback();
    }, delay);
    pendingTimeouts.add(id);
    return id;
  }

  function cancelTimeout(id) {
    window.clearTimeout(id);
    pendingTimeouts.delete(id);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    pendingTimeouts.forEach(id => window.clearTimeout(id));
    pendingTimeouts.clear();
    cleanups.splice(0).reverse().forEach(cleanup => cleanup());
    bgmAudio?.pause();
    musicOn = false;
    for (const { osc, gain } of audioVoices) {
      osc.onended = null;
      try { osc.stop(); } catch (_) { /* A voice may already have ended. */ }
      osc.disconnect();
      gain.disconnect();
    }
    audioVoices.clear();
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(error => console.warn('AudioContext close failed:', error));
    }
    document.getElementById('gesture-toast')?.classList.remove('show');
    engine?.dispose();
  }

  function reportFatal(error) {
    if (disposed) return;
    console.error(error);
    dispose();
  }

  let animateFrame;
  function frame() {
    if (disposed) return;
    try { animateFrame(); } catch (error) { reportFatal(error); }
  }

  try {
    const canvas = document.getElementById('webgl-canvas');
    engine = createSceneEngine({ canvas, onFatal: reportFatal });
    const { scene, camera } = engine;
    // =========================================================================
    // 2. 高清碎钻星芒 GLSL 着色器 (锐利、闪耀、色彩通透不发白糊团)
    // =========================================================================
    // Shader source is defined in src/shaders/diamondShaders.js.

    // =========================================================================
    // 3. 梦幻极光粉蓝色彩体系
    // =========================================================================
    const PALETTE = {
      goldCore: new THREE.Color('#fde047'),
      goldWarm: new THREE.Color('#f59e0b'),
      iceBlue: new THREE.Color('#38bdf8'),
      cyanSpark: new THREE.Color('#67e8f9'),
      auroraPink: new THREE.Color('#f472b6'),
      violet: new THREE.Color('#a855f7'),
      magenta: new THREE.Color('#e879f9'),
      diamondWhite: new THREE.Color('#f8fafc')
    };

    function pickTreeColor(isRibbon) {
      const r = Math.random();
      if (isRibbon) {
        if (r < 0.4) return PALETTE.diamondWhite.clone();
        if (r < 0.72) return PALETTE.cyanSpark.clone();
        return PALETTE.magenta.clone();
      }
      if (r < 0.42) return PALETTE.iceBlue.clone().lerp(PALETTE.cyanSpark, Math.random() * 0.7);
      if (r < 0.76) return PALETTE.violet.clone().lerp(PALETTE.auroraPink, Math.random() * 0.8);
      if (r < 0.90) return PALETTE.magenta.clone();
      return PALETTE.diamondWhite.clone();
    }

    // =========================================================================
    // 4. 树顶黄色粒子五角星
    // =========================================================================
    const STAR_TOP_Y = 12.2;
    const STAR_COUNT = 1200;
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

    const starMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: engine.DPR } },
      vertexShader: diamondVertexShader,
      fragmentShader: diamondFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const starGroup = new THREE.Group();
    starGroup.position.set(0, STAR_TOP_Y, 0);
    starGroup.add(new THREE.Points(starGeo, starMat));
    scene.add(starGroup);

    // =========================================================================
    // 5. 精致塔松造型圣诞树粒子系统 (告别葫芦形状：挺拔 A 字圆锥 + 8 层锯齿松枝)
    // =========================================================================
    const TREE_COUNT = 18000;
    const TREE_HEIGHT = 20.8;
    const TREE_MAX_RADIUS = 7.4;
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

    const treeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: engine.DPR } },
      vertexShader: diamondVertexShader,
      fragmentShader: diamondFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const treeGroup = new THREE.Group();
    treeGroup.add(new THREE.Points(treeGeo, treeMat));

    // 地面精致极光倒影光环 (增加立体站立感)
    const ringGeo = new THREE.BufferGeometry();
    const RING_COUNT = 900;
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
    treeGroup.add(new THREE.Points(ringGeo, treeMat));

    scene.add(treeGroup);

    // =========================================================================
    // 6. 开场仪式：由五角星化出的“连续拖尾粒子流束”由上往下盘旋编织圣诞树
    // =========================================================================
    const STREAM_BUNDLES = 5; // 对应五角星的五个角，放出 5 束丝滑流体光束
    const STREAM_TAIL_LEN = 220; // 每束光束包含密集拖尾粒子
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
    treeGroup.add(streamPoints);

    // =========================================================================
    // 7. 飘雪背景
    // =========================================================================
    const SNOW_COUNT = 750;
    const snowGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(SNOW_COUNT * 3);
    const sCol = new Float32Array(SNOW_COUNT * 3);
    const sSize = new Float32Array(SNOW_COUNT);
    const sAlpha = new Float32Array(SNOW_COUNT);
    const sPhase = new Float32Array(SNOW_COUNT);
    const sSpeed = new Float32Array(SNOW_COUNT);
    const sVelY = new Float32Array(SNOW_COUNT);

    for (let i = 0; i < SNOW_COUNT; i++) {
      const i3 = i * 3;
      sPos[i3] = (Math.random() - 0.5) * 65;
      sPos[i3 + 1] = (Math.random() - 0.5) * 45;
      sPos[i3 + 2] = (Math.random() - 0.5) * 65;
      const sc = Math.random() > 0.35 ? PALETTE.diamondWhite : PALETTE.cyanSpark;
      sCol[i3] = sc.r; sCol[i3 + 1] = sc.g; sCol[i3 + 2] = sc.b;
      sSize[i] = 0.14 + Math.random() * 0.2;
      sAlpha[i] = 0.35 + Math.random() * 0.35;
      sPhase[i] = Math.random() * 6.28;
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

    // =========================================================================
    // 8. 树背后升空的非粒子真实感矢量烟花 (平时自动小烟花 + 画圈超大绚烂烟花)
    // =========================================================================
    const activeRockets = [];
    cleanups.push(() => { activeRockets.length = 0; });
    // 与极光粉蓝树形成高级冷暖对比的烟花配色：香槟金、珊瑚红、琥珀橙、翡翠金、玫瑰霞
    const FIREWORK_PALETTES = [
      { main: new THREE.Color(0xffb703), mid: new THREE.Color(0xfb8500), tip: new THREE.Color(0xffedd5) }, // 香槟暖金
      { main: new THREE.Color(0xff5e7e), mid: new THREE.Color(0xffb703), tip: new THREE.Color(0xffe4e6) }, // 珊瑚玫瑰金
      { main: new THREE.Color(0x34d399), mid: new THREE.Color(0xfde047), tip: new THREE.Color(0xd1fae5) }, // 翡翠薄荷金
      { main: new THREE.Color(0xf97316), mid: new THREE.Color(0xf43f5e), tip: new THREE.Color(0xfef3c7) }  // 落日琥珀红
    ];

    function buildFloralRays(burstGroup, count, minLen, maxLen, droopBase, colStart, colEnd, segs = 14) {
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

        const rGeo = new THREE.BufferGeometry();
        rGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
        rGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
        const rMat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.0
        });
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

    function launchBackgroundFirework(targetX = null, targetY = null, sizeMode = 'grand', customZ = null) {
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
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
      const trailMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: isGrand ? 0.78 : 0.60
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      scene.add(trailLine);

      // 2. 接近真实烟花的多层矢量花冠 (舒展但轻盈通透，绝不遮挡视野)
      const burstGroup = new THREE.Group();
      burstGroup.position.set(xPos, apexY, zDepth);
      burstGroup.visible = false;

      let rayData = [];
      if (isGrand) {
        // 外层：舒展垂柳主花冠 (76 根渐变弧线，尺寸精巧克制不挡树)
        rayData.push(...buildFloralRays(burstGroup, 76, 5.6, 8.8, 2.8, palette.main, palette.tip, 14));
        // 中层：饱满菊花次花冠 (42 根对比色弧线)
        rayData.push(...buildFloralRays(burstGroup, 42, 3.2, 5.2, 1.4, palette.mid, palette.main, 12));
        // 内层：精致花蕊 (24 根短弧)
        rayData.push(...buildFloralRays(burstGroup, 24, 1.5, 2.5, 0.5, palette.tip, palette.mid, 8));
      } else {
        // 平时点缀夜空的小巧柔和烟花
        rayData.push(...buildFloralRays(burstGroup, 30, 2.6, 4.2, 1.1, palette.main, palette.tip, 10));
      }

      // 极轻薄微光环 (不挡视野)
      const haloGeo = new THREE.RingGeometry(0.12, 0.20, 48);
      const haloMat = new THREE.MeshBasicMaterial({
        color: palette.main,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      burstGroup.add(haloMesh);

      scene.add(burstGroup);

      activeRockets.push({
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
      });

      if (isGrand) playLaunchSound();
    }

    // 3D 环绕立体齐放：左前偏旁 + 右侧中景 + 树后高空，避开树身正中核心视野
    function launchSurroundGrandFireworks() {
      const flip = Math.random() > 0.5 ? 1 : -1;
      // 第 1 束：左侧/右侧偏前外围
      launchBackgroundFirework(flip * -(10 + Math.random() * 5), 8.5 + Math.random() * 4.5, 'grand', 1.5 + Math.random() * 4.5);
      // 第 2 束：另一侧中景
      scheduleTimeout(() => {
        launchBackgroundFirework(flip * (10 + Math.random() * 5), 7.5 + Math.random() * 4.5, 'grand', -5.0 - Math.random() * 4.0);
      }, 150);
      // 第 3 束：树后正上方高空 (高于五角星，完全不挡树身)
      scheduleTimeout(() => {
        launchBackgroundFirework((Math.random() - 0.5) * 6, 15.0 + Math.random() * 3.0, 'grand', -16.0 - Math.random() * 6.0);
      }, 300);
    }

    function updateBackgroundFireworks(dt) {
      for (let idx = activeRockets.length - 1; idx >= 0; idx--) {
        const fw = activeRockets[idx];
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
            if (fw.isGrand) playBloomSound();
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

          if (p >= 1) {
            scene.remove(fw.trailLine);
            scene.remove(fw.burstGroup);
            fw.trailLine.geometry.dispose();
            fw.trailMat.dispose();
            fw.rayData.forEach(r => { r.line.geometry.dispose(); r.mat.dispose(); });
            fw.haloMesh.geometry.dispose();
            fw.haloMat.dispose();
            activeRockets.splice(idx, 1);
          }
        }
      }
    }

    // =========================================================================
    // 9. 鼠标指针星尘微光拖尾
    // =========================================================================
    const TRAIL_MAX = 140;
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

    // =========================================================================
    // 10. Web Audio 合成器：八音盒 + 烟花升空/绽放音效
    // =========================================================================

    function ensureAudio() {
      if (disposed) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(error => {
          if (!disposed) console.warn('AudioContext resume failed:', error);
        });
      } catch (error) {
        console.warn('Web Audio unavailable:', error);
      }
    }

    function playLaunchSound() {
      if (!musicOn && !audioCtx) return;
      try {
        ensureAudio();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(680, now + 0.55);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        const voice = { osc, gain };
        audioVoices.add(voice);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
          audioVoices.delete(voice);
        };
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.56);
      } catch (_) {}
    }

    function playBloomSound() {
      if (!musicOn && !audioCtx) return;
      try {
        ensureAudio();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.45);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        const voice = { osc, gain };
        audioVoices.add(voice);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
          audioVoices.delete(voice);
        };
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.46);
      } catch (_) {}
    }

    let clickAccumulate = 0;
    let songTriggeredByClicks = false;

    function updateMusicButtonUI() {
      const btn = document.getElementById('btn-music');
      btn.classList.toggle('active', musicOn);
      btn.innerText = musicOn ? '🎵 音乐播放中' : '🎵 主题音乐';
    }

    function startBgmMusic() {
      ensureAudio();
      bgmAudio.volume = 0.85;
      const playPromise = bgmAudio.play();
      if (playPromise !== undefined) {
        playPromise.then(() => {
          if (disposed) { bgmAudio.pause(); return; }
          musicOn = true;
          updateMusicButtonUI();
        }).catch(() => {});
      } else {
        musicOn = true;
        updateMusicButtonUI();
      }
    }

    function toggleMusic() {
      ensureAudio();
      if (musicOn) {
        bgmAudio.pause();
        musicOn = false;
      } else {
        bgmAudio.play().then(() => { if (disposed) bgmAudio.pause(); }).catch(() => {});
        musicOn = true;
      }
      updateMusicButtonUI();
    }

    // =========================================================================
    // 11. 生长动画控制 & 鼠标互动（划过树身炸裂 + 画圈升空烟花）
    // =========================================================================
    let growStartTime = performance.now() * 0.001;
    let autoHeal = true;
    const STREAM_FALL_DURATION = 3.8; // 五角星倾泻流光扫描整棵树的时间(秒)

    function triggerRegrow() {
      growStartTime = performance.now() * 0.001;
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

    const raycaster = new THREE.Raycaster();
    const trailScreen = [];
    let lastCircleFireTime = 0;
    let pointerDownPos = null;

    function showToast(msg) {
      const toast = document.getElementById('gesture-toast');
      toast.innerText = msg;
      toast.classList.add('show');
      cancelTimeout(toast._t);
      toast._t = scheduleTimeout(() => toast.classList.remove('show'), 1800);
    }

    function explodeTreeParticlesNear(worldPoint, radius, power = 1.0) {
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

    function detectCircleGesture() {
      const now = performance.now();
      if (now - lastCircleFireTime < 450) return null;
      if (trailScreen.length < 14) return null;

      let cx = 0, cy = 0;
      for (const p of trailScreen) { cx += p.x; cy += p.y; }
      cx /= trailScreen.length;
      cy /= trailScreen.length;

      let avgRadius = 0;
      for (const p of trailScreen) avgRadius += Math.hypot(p.x - cx, p.y - cy);
      avgRadius /= trailScreen.length;
      if (avgRadius < 18 || avgRadius > 280) return null;

      let totalAngle = 0;
      for (let i = 1; i < trailScreen.length; i++) {
        const a1 = Math.atan2(trailScreen[i - 1].y - cy, trailScreen[i - 1].x - cx);
        const a2 = Math.atan2(trailScreen[i].y - cy, trailScreen[i].x - cx);
        let diff = a2 - a1;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        totalAngle += diff;
      }

      if (Math.abs(totalAngle) > Math.PI * 1.6) {
        lastCircleFireTime = now;
        trailScreen.length = 0;
        return { x: cx, y: cy };
      }
      return null;
    }

    function screenToTreePlaneWorld(clientX, clientY) {
      const ndc = new THREE.Vector2(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const treePlane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(0, 1.0, 0));
      const hit = new THREE.Vector3();
      raycaster.ray.intersectPlane(treePlane, hit);
      return hit;
    }

    let lockViewForInteract = false; // false = 智能分区(树上互动/空白旋转), true = 锁定视角纯互动
    let isTouchInteracting = false;

    function isPointOnTreeArea(worldPt) {
      if (!worldPt) return false;
      if (worldPt.y < -11.0 || worldPt.y > 14.5) return false;
      const u = THREE.MathUtils.clamp((STAR_TOP_Y - worldPt.y) / TREE_HEIGHT, 0, 1);
      const approxRadius = u * TREE_MAX_RADIUS + 2.4;
      const horizDist = Math.hypot(worldPt.x, worldPt.z);
      return horizDist <= approxRadius;
    }

    function handleMoveInteraction(clientX, clientY) {
      const now = performance.now();
      const worldPt = screenToTreePlaneWorld(clientX, clientY);
      if (worldPt) {
        spawnCursorSpark(worldPt);
        explodeTreeParticlesNear(worldPt, 1.75, 0.85);
      }

      trailScreen.push({ x: clientX, y: clientY, t: now });
      while (trailScreen.length > 0 && now - trailScreen[0].t > 650) trailScreen.shift();
      if (trailScreen.length > 48) trailScreen.shift();

      const circle = detectCircleGesture();
      if (circle) {
        // 画圈时：3D 环绕立体齐放（左右偏旁不同纵深 + 树后高空），避开正中视野
        launchSurroundGrandFireworks();
        showToast('🎆 画圈触发 · 3D 环绕烟花盛大绽放！');
      }
    }

    // 电脑端鼠标悬停/画圈
    listen(window, 'mousemove', (e) => {
      if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;
      handleMoveInteraction(e.clientX, e.clientY);
    });

    // 手机端智能分区手势：单指在树上划过=炸粒子/画圈烟花；单指在空白=旋转；双指=缩放
    listen(window, 'touchstart', (e) => {
      if (e.target.closest('.hud-controls, #btn-restore-ui')) return;
      if (e.touches.length === 1) {
        const t = e.touches[0];
        const worldPt = screenToTreePlaneWorld(t.clientX, t.clientY);
        if (lockViewForInteract || isPointOnTreeArea(worldPt)) {
          isTouchInteracting = true;
          engine.setOrbitEnabled(false);
          trailScreen.length = 0;
          handleMoveInteraction(t.clientX, t.clientY);
        } else {
          isTouchInteracting = false;
          engine.setOrbitEnabled(true);
        }
      } else {
        // 双指缩放/旋转
        isTouchInteracting = false;
        engine.setOrbitEnabled(true);
      }
    }, { passive: true });

    listen(window, 'touchmove', (e) => {
      if (isTouchInteracting && e.touches.length === 1) {
        const t = e.touches[0];
        handleMoveInteraction(t.clientX, t.clientY);
      }
    }, { passive: true });

    listen(window, 'touchend', (e) => {
      if (e.touches.length === 0) {
        isTouchInteracting = false;
        engine.setOrbitEnabled(!lockViewForInteract);
      }
    }, { passive: true });

    listen(window, 'pointerdown', (e) => {
      if (e.target.closest('.hud-controls, #btn-restore-ui')) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    listen(window, 'pointerup', (e) => {
      if (!pointerDownPos) return;
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (e.target.closest('.hud-controls, #btn-restore-ui')) return;

      if (moveDist < 8) {
        // 累计有效点击 3 下（不限时），自动触发播放上传的主题歌曲
        if (!songTriggeredByClicks) {
          clickAccumulate++;
          if (clickAccumulate >= 3) {
            songTriggeredByClicks = true;
            if (!musicOn) {
              startBgmMusic();
              showToast('🎵 累计点击 3 次 · 已自动播放专属圣诞主题曲！');
            }
          }
        }

        const worldPt = screenToTreePlaneWorld(e.clientX, e.clientY);
        if (worldPt && worldPt.distanceTo(starGroup.position) < 2.4) {
          triggerRegrow();
          showToast('🌟 黄色五角星倾泻粒子流 · 重新形成圣诞树');
        } else if (worldPt) {
          // 点击触发中度粒子炸开，与之前一致
          explodeTreeParticlesNear(worldPt, 3.2, 1.18);
        }
      }
    });

    // =========================================================================
    // 12. 按钮与快捷键
    // =========================================================================
    const btnTouchMode = document.getElementById('btn-touch-mode');
    listen(btnTouchMode, 'click', () => {
      lockViewForInteract = !lockViewForInteract;
      engine.setOrbitEnabled(!lockViewForInteract);
      btnTouchMode.classList.toggle('active', lockViewForInteract);
      btnTouchMode.innerText = lockViewForInteract ? '🔒 锁定视角互动' : '🖐️ 智能触控';
      showToast(lockViewForInteract ? '🔒 已锁定视角：单指全屏可划树与画圈' : '🖐️ 已开启智能触控：树上互动 / 空白旋转');
    });
    listen(document.getElementById('btn-regrow'), 'click', triggerRegrow);
    const btnAutoHeal = document.getElementById('btn-auto-heal');
    listen(btnAutoHeal, 'click', () => {
      autoHeal = !autoHeal;
      btnAutoHeal.classList.toggle('active', autoHeal);
      btnAutoHeal.innerText = autoHeal ? '♻️ 自动重生: 开' : '♻️ 自动重生: 关';
    });
    listen(document.getElementById('btn-music'), 'click', toggleMusic);
    listen(document.getElementById('btn-hide-ui'), 'click', () => {
      document.body.classList.toggle('ui-hidden');
    });
    listen(document.getElementById('btn-restore-ui'), 'click', (e) => {
      e.stopPropagation();
      document.body.classList.remove('ui-hidden');
    });
    listen(window, 'keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); triggerRegrow(); }
      else if (e.code === 'KeyM') toggleMusic();
      else if (e.code === 'KeyH') document.body.classList.toggle('ui-hidden');
    });

    listen(window, 'resize', () => {
      const newDpr = engine.resize();
      starMat.uniforms.uPixelRatio.value = newDpr;
      treeMat.uniforms.uPixelRatio.value = newDpr;
    });

    // =========================================================================
    // 13. 主动画循环
    // =========================================================================
    let lastTime = performance.now() * 0.001;
    let nextAmbientFwTime = lastTime + 3.5;

    function animate() {
      if (disposed) return;
      rafId = requestAnimationFrame(frame);

      const nowSec = performance.now() * 0.001;
      const dt = Math.min(0.05, nowSec - lastTime);
      lastTime = nowSec;

      // 平时保留偶尔的树后小烟花点缀夜空
      if (nowSec >= nextAmbientFwTime) {
        launchBackgroundFirework(null, null, 'small');
        nextAmbientFwTime = nowSec + 3.8 + Math.random() * 2.8;
      }

      const elapsedGrow = nowSec - growStartTime;
      const growHeadU = Math.min(1.18, elapsedGrow / STREAM_FALL_DURATION); // 粒子流扫描前沿高度 (0->1.18)

      starMat.uniforms.uTime.value = nowSec;
      treeMat.uniforms.uTime.value = nowSec;

      starGroup.rotation.y = nowSec * 0.65;
      treeGroup.rotation.y = nowSec * 0.14;

      // --- 1. 更新顶部五角星倾泻出的 5 束丝滑螺旋粒子流 ---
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

      // --- 2. 更新圣诞树主体粒子：被光束扫过顺次由上往下点亮 + 鼠标炸裂物理 ---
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

      // --- 3. 更新树背后升空烟花 ---
      updateBackgroundFireworks(dt);

      // --- 4. 更新鼠标微光拖尾 ---
      const trAlphaAttr = trailGeo.attributes.aAlpha;
      for (let i = 0; i < TRAIL_MAX; i++) {
        if (trLife[i] > 0) {
          trLife[i] -= 0.05;
          trAlpha[i] = Math.max(0, trLife[i] * 0.7);
        }
      }
      trAlphaAttr.needsUpdate = true;

      // --- 5. 更新飘雪 ---
      const snowPosAttr = snowGeo.attributes.position;
      for (let i = 0; i < SNOW_COUNT; i++) {
        const i3 = i * 3;
        sPos[i3 + 1] -= sVelY[i];
        sPos[i3] += Math.sin(nowSec * 0.8 + i) * 0.008;
        if (sPos[i3 + 1] < -20) {
          sPos[i3 + 1] = 24;
          sPos[i3] = (Math.random() - 0.5) * 65;
          sPos[i3 + 2] = (Math.random() - 0.5) * 65;
        }
      }
      snowPosAttr.needsUpdate = true;

      engine.update();
      starMat.uniforms.uPixelRatio.value = engine.DPR;
      treeMat.uniforms.uPixelRatio.value = engine.DPR;
      engine.render();
    }

    listen(window, 'pagehide', event => {
      if (!event.persisted) dispose();
    });
    animateFrame = animate;
    frame();
    return { dispose, get lifecycle() { return disposed ? 'disposed' : engine.lifecycle; } };
  } catch (error) {
    dispose();
    throw error;
  }
}

export const app = createChristmasTreeApp();
