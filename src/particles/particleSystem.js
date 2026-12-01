import { createPalette } from './palette.js';
import { createStarParticles } from './starParticles.js';
import { createTreeParticles } from './treeParticles.js';
import { createStreamParticles } from './streamParticles.js';
import { createSnowParticles } from './snowParticles.js';
import { createCursorTrail } from './cursorTrail.js';
import { STREAM_FALL_DURATION } from './constants.js';

// Private engine subsystem: UI/interaction must use the public engine contract.
// GPU resources are owned and disposed by the containing scene engine.
export function createParticleSystem({ scene, pixelRatio }) {
  const { palette, pickTreeColor } = createPalette();
  const star = createStarParticles({ scene, palette, pixelRatio });
  const tree = createTreeParticles({ scene, palette, pickTreeColor, pixelRatio });
  const streams = createStreamParticles({ parent: tree.group, material: tree.material, palette });
  const snow = createSnowParticles({ scene, material: tree.material, palette });
  const trail = createCursorTrail({ scene, material: tree.material, palette });
  let growStartTime = performance.now() * 0.001;

  return {
    regrow() {
      growStartTime = performance.now() * 0.001;
      tree.regrow();
    },
    explodeNear: tree.explodeNear,
    spawnCursorSpark: trail.spawn,
    isOnStar: star.isNear,
    updateTree(nowSec, dt, autoHeal) {
      const elapsedGrow = nowSec - growStartTime;
      const growHeadU = Math.min(1.18, elapsedGrow / STREAM_FALL_DURATION);
      star.update(nowSec);
      streams.update(growHeadU);
      tree.update(nowSec, dt, growHeadU, autoHeal);
    },
    updateBackground(nowSec, dt) {
      trail.update();
      snow.update(nowSec, dt);
    },
    setPixelRatio(value) {
      star.setPixelRatio(value);
      tree.setPixelRatio(value);
    }
  };
}
