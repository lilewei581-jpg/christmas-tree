export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function createTestClock() {
  let now = 0;
  let nextId = 0;
  let rafCalls = 0;
  const timers = new Map();
  const scheduledDelays = [];
  return {
    scheduledDelays,
    get pending() { return timers.size; },
    get rafCalls() { return rafCalls; },
    setTimeout(callback, delay) {
      const id = ++nextId;
      scheduledDelays.push(delay);
      timers.set(id, { due: now + delay, callback });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame() { rafCalls++; throw new Error('Fireworks must use the application RAF.'); },
    cancelAnimationFrame() {},
    advanceTo(target) {
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
        if (!next || next[1].due > target) break;
        now = next[1].due;
        timers.delete(next[0]);
        next[1].callback();
      }
      now = target;
    }
  };
}

// Exclude UUIDs; compare all geometry buffers, topology, placement and material values.
export async function snapshotFireworks(scene) {
  function serialize(object) {
    const geometry = object.geometry;
    const material = object.material;
    return {
      type: object.type, visible: object.visible,
      position: object.position.toArray(), scale: object.scale.toArray(),
      geometry: geometry ? {
        type: geometry.type,
        index: geometry.index ? Array.from(geometry.index.array) : null,
        attributes: Object.fromEntries(Object.entries(geometry.attributes).map(([name, attr]) =>
          [name, { itemSize: attr.itemSize, values: Array.from(attr.array) }]))
      } : null,
      material: material ? {
        type: material.type, opacity: material.opacity, transparent: material.transparent,
        blending: material.blending, side: material.side, depthWrite: material.depthWrite,
        vertexColors: material.vertexColors, color: material.color?.toArray()
      } : null,
      children: object.children.map(serialize)
    };
  }
  const bytes = new TextEncoder().encode(JSON.stringify(scene.children.map(serialize)));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}
