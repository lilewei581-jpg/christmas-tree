import { THREE } from '../engine/three.js';

export function createPalette() {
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

  return { palette: PALETTE, pickTreeColor };
}
