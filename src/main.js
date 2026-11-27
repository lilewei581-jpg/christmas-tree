import { THREE } from './engine/three.js';
import { createSceneEngine } from './engine/scene.js';
import { createLifetime } from './engine/lifetime.js';
import { createParticleSystem } from './particles/particleSystem.js';
import { STAR_TOP_Y, TREE_HEIGHT, TREE_MAX_RADIUS } from './particles/constants.js';

// The engine lifetime owns tasks/listeners; the entry still owns audio until A4.
export function createChristmasTreeApp() {
  let disposed = false;
  const lifetime = createLifetime();
  const { listen, scheduleTimeout, cancelTimeout } = lifetime;
  let engine;
  let audioCtx = null;
  let musicOn = false;
  const bgmAudio = document.getElementById('bgm-audio');
  const audioVoices = new Set();

  function dispose() {
    if (disposed) return;
    disposed = true;
    lifetime.dispose();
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

    const particles = createParticleSystem({ scene, pixelRatio: engine.DPR });
    const triggerRegrow = particles.regrow;

    // =========================================================================
    // 8. 树背后升空的非粒子真实感矢量烟花 (平时自动小烟花 + 画圈超大绚烂烟花)
    // =========================================================================
    const activeRockets = [];
    lifetime.onDispose(() => { activeRockets.length = 0; });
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
    let autoHeal = true;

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
        particles.spawnCursorSpark(worldPt);
        particles.explodeNear(worldPt, 1.75, 0.85);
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
        if (worldPt && particles.isOnStar(worldPt)) {
          triggerRegrow();
          showToast('🌟 黄色五角星倾泻粒子流 · 重新形成圣诞树');
        } else if (worldPt) {
          // 点击触发中度粒子炸开，与之前一致
          particles.explodeNear(worldPt, 3.2, 1.18);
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
      particles.setPixelRatio(newDpr);
    });

    // =========================================================================
    // 13. 主动画循环
    // =========================================================================
    let lastTime = performance.now() * 0.001;
    let nextAmbientFwTime = lastTime + 3.5;

    function animate() {
      if (disposed) return;
      lifetime.requestFrame(frame);

      const nowSec = performance.now() * 0.001;
      const dt = Math.min(0.05, nowSec - lastTime);
      lastTime = nowSec;

      // 平时保留偶尔的树后小烟花点缀夜空
      if (nowSec >= nextAmbientFwTime) {
        launchBackgroundFirework(null, null, 'small');
        nextAmbientFwTime = nowSec + 3.8 + Math.random() * 2.8;
      }

      particles.updateTree(nowSec, dt, autoHeal);

      // --- 3. 更新树背后升空烟花 ---
      updateBackgroundFireworks(dt);

      particles.updateBackground(nowSec);

      engine.update();
      particles.setPixelRatio(engine.DPR);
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
