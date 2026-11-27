import { THREE } from '../src/engine/three.js';
import { createLifetime } from '../src/engine/lifetime.js';
import { createFireworksSystem } from '../src/fireworks/fireworksSystem.js';
import { seededRandom, createTestClock, snapshotFireworks } from './fireworks-test-utils.js';

export async function runFireworksChecks() {
  const response = await fetch(new URL('./fixtures/fireworks-a3f4fb6.json', import.meta.url));
  if (!response.ok) throw new Error(`Could not load original firework baseline: ${response.status}`);
  const baseline = await response.json();
  const results = [];
  const check = (name, pass, detail) => results.push({ name, pass, detail });
  const originalRandom = Math.random;

  try {
    for (const mode of ['ambient', 'surround-grand']) {
      Math.random = seededRandom(baseline.seed);
      const scene = new THREE.Scene();
      const clock = createTestClock();
      let launches = 0, blooms = 0;
      const system = createFireworksSystem({ scene, windowRef: clock,
        onLaunch: () => launches++, onBloom: () => blooms++ });
      const geometries = new Map(), materials = new Map();
      function watchResources() {
        scene.traverse(object => {
          if (object.geometry && !geometries.has(object.geometry)) {
            geometries.set(object.geometry, 0);
            object.geometry.addEventListener('dispose', () =>
              geometries.set(object.geometry, geometries.get(object.geometry) + 1));
          }
          if (object.material && !materials.has(object.material)) {
            materials.set(object.material, 0);
            object.material.addEventListener('dispose', () =>
              materials.set(object.material, materials.get(object.material) + 1));
          }
        });
      }
      system.launch({ mode });
      const firstBurst = scene.children.find(object => object.isGroup);
      const rays = firstBurst.children.filter(object => object.isLine).length;
      watchResources();
      const hashes = [await snapshotFireworks(scene)];
      let maximumBursts = 1;
      for (let time = 50; time <= 5000; time += 50) {
        clock.advanceTo(time);
        watchResources();
        maximumBursts = Math.max(maximumBursts, scene.children.filter(object => object.isGroup).length);
        system.update(baseline.dtSeconds);
        if (baseline.checkpointsMs.includes(time)) hashes.push(await snapshotFireworks(scene));
      }
      const expected = baseline.modes[mode];
      check(`A3 ${mode} matches original geometry color trajectory and opacity`,
        hashes.every((hash, index) => hash === expected.hashes[index]) && hashes.length === expected.hashes.length,
        { referenceCommit: baseline.sourceCommit, checkpoints: baseline.checkpointsMs, hashes });
      check(`A3 ${mode} ray counts launch timing and audio phases`,
        rays === (mode === 'ambient' ? 30 : 142) && maximumBursts === (mode === 'ambient' ? 1 : 3) &&
        launches === expected.launches && blooms === expected.blooms &&
        JSON.stringify(clock.scheduledDelays) === JSON.stringify(expected.delays),
        { rays, maximumBursts, launches, blooms, delays: clock.scheduledDelays });
      system.dispose();
      system.dispose();
      const count = mode === 'ambient' ? 32 : 432;
      check(`A3 ${mode} natural completion frees every allocation once`,
        scene.children.length === 0 && clock.pending === 0 && clock.rafCalls === 0 &&
        geometries.size === count && materials.size === count &&
        [...geometries.values(), ...materials.values()].every(disposals => disposals === 1),
        { geometryCount: geometries.size, materialCount: materials.size, pending: clock.pending, rafCalls: clock.rafCalls });
    }

    // Exercise the original ambient clock separately from the controlled phase checks.
    Math.random = () => 0.5;
    const ambientScene = new THREE.Scene();
    const ambientClock = createTestClock();
    const ambient = createFireworksSystem({ scene: ambientScene, windowRef: ambientClock });
    ambient.start(0);
    ambient.start(10); // Repeated start must not postpone the original schedule.
    ambient.updateAmbient(3.49);
    const beforeFirst = ambientScene.children.length;
    ambient.updateAmbient(3.5);
    const first = ambientScene.children.length;
    ambient.updateAmbient(8.69);
    const beforeNext = ambientScene.children.length;
    ambient.updateAmbient(8.7);
    const second = ambientScene.children.length;
    ambient.dispose();
    check('A3 background clock preserves initial 3.5s and 3.8-6.6s interval',
      beforeFirst === 0 && first === 2 && beforeNext === 2 && second === 4,
      { beforeFirst, first, beforeNext, second });

    const scene = new THREE.Scene();
    const clock = createTestClock();
    const parent = createLifetime(clock);
    const system = createFireworksSystem({ scene, lifetime: parent, windowRef: clock });
    let invalid = 0;
    for (const request of [null, { mode: 'grand' }, { mode: 'surround-grand', target: { x: 0, y: 10 } }]) {
      try { system.launch(request); }
      catch (error) { if (error.code === 'INVALID_ARGUMENT') invalid++; }
    }
    check('A3 accepts surround-grand and rejects unknown modes or target without allocations',
      invalid === 3 && scene.children.length === 0, { invalid, children: scene.children.length });
    system.launch({ mode: 'surround-grand' });
    const pending = clock.pending;
    const allocated = scene.children.length;
    parent.dispose();
    system.dispose();
    clock.advanceTo(1000);
    system.update(0.05);
    check('A3 parent disposal cancels both pending grand launches without a second RAF',
      pending === 2 && allocated === 2 && clock.pending === 0 && scene.children.length === 0 && clock.rafCalls === 0,
      { pendingBefore: pending, pendingAfter: clock.pending, children: scene.children.length, rafCalls: clock.rafCalls });

    // Abort during ray creation, after the trail and some ray resources exist.
    const failureScene = new THREE.Scene();
    const failing = createFireworksSystem({ scene: failureScene, windowRef: createTestClock() });
    const originalMaterial = THREE.LineBasicMaterial;
    const geometryDispose = THREE.BufferGeometry.prototype.dispose;
    const materialDispose = THREE.Material.prototype.dispose;
    let allocations = 0, geometryDisposals = 0, materialDisposals = 0;
    let caught = false;
    try {
      THREE.LineBasicMaterial = class extends originalMaterial {
        constructor(...args) {
          if (++allocations === 4) throw new Error('Injected firework material allocation failure');
          super(...args);
        }
      };
      THREE.BufferGeometry.prototype.dispose = function () { geometryDisposals++; return geometryDispose.call(this); };
      THREE.Material.prototype.dispose = function () { materialDisposals++; return materialDispose.call(this); };
      try { failing.launch({ mode: 'ambient' }); }
      catch (error) { caught = error.message.includes('Injected firework'); }
      failing.dispose();
    } finally {
      THREE.LineBasicMaterial = originalMaterial;
      THREE.BufferGeometry.prototype.dispose = geometryDispose;
      THREE.Material.prototype.dispose = materialDispose;
    }
    check('A3 failed construction releases partial geometry material and scene objects',
      caught && failureScene.children.length === 0 && geometryDisposals === 4 && materialDisposals === 3,
      { caught, geometryDisposals, materialDisposals, children: failureScene.children.length });
  } finally {
    Math.random = originalRandom;
  }
  return results;
}
