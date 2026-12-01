// Every rocket owns its GPU allocations, including partially constructed ones.
export function createFireworkResources(scene) {
  let disposed = false;
  const geometries = new Set();
  const materials = new Set();
  const objects = new Set();
  return {
    geometry(value) { geometries.add(value); return value; },
    material(value) { materials.add(value); return value; },
    addObject(object) { objects.add(object); scene.add(object); },
    dispose() {
      if (disposed) return;
      disposed = true;
      objects.forEach(object => object.parent?.remove(object));
      objects.clear();
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      geometries.clear();
      materials.clear();
    }
  };
}
