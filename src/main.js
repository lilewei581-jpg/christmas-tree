import { THREE } from './engine/three.js';
import { createSceneEngine } from './engine/scene.js';
import { createLifetime } from './engine/lifetime.js';
import { createParticleSystem } from './particles/particleSystem.js';
import { createFireworksSystem } from './fireworks/fireworksSystem.js';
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

    const fireworks = createFireworksSystem({
      scene, lifetime, onLaunch: playLaunchSound, onBloom: playBloomSound
    });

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
        fireworks.launch({ mode: 'surround-grand' });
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
    fireworks.start(lastTime);

    function animate() {
      if (disposed) return;
      lifetime.requestFrame(frame);

      const nowSec = performance.now() * 0.001;
      const dt = Math.min(0.05, nowSec - lastTime);
      lastTime = nowSec;

      fireworks.updateAmbient(nowSec);

      particles.updateTree(nowSec, dt, autoHeal);

      // --- 3. 更新树背后升空烟花 ---
      fireworks.update(dt);

      particles.updateBackground(nowSec, dt);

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
