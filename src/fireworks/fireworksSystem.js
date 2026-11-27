import { createLifetime } from '../engine/lifetime.js';
import { engineError } from '../engine/errors.js';
import { createFireworkPalettes } from './palettes.js';
import { createBackgroundFirework } from './backgroundFirework.js';
import { launchSurroundGrandFireworks } from './surroundGrand.js';

// Private subsystem. The application owns the sole RAF and drives these updates.
export function createFireworksSystem({ scene, lifetime, windowRef = globalThis.window,
  onLaunch = () => {}, onBloom = () => {} }) {
  const tasks = createLifetime(windowRef);
  const palettes = createFireworkPalettes();
  const activeRockets = [];
  let disposed = false;
  let nextAmbientTime = null;

  function launchOne(targetX = null, targetY = null, sizeMode = 'grand', customZ = null) {
    if (disposed) return;
    const rocket = createBackgroundFirework({ scene, palettes, targetX, targetY,
      sizeMode, customZ, onBloom });
    activeRockets.push(rocket);
    if (rocket.isGrand) onLaunch();
  }

  function launch(request) {
    if (disposed) return;
    if (!request || typeof request !== 'object' ||
        Object.keys(request).some(key => key !== 'mode') ||
        !['ambient', 'surround-grand'].includes(request.mode)) {
      throw engineError('INVALID_ARGUMENT', 'Fireworks require mode ambient or surround-grand, without target.');
    }
    if (request.mode === 'ambient') launchOne(null, null, 'small');
    else launchSurroundGrandFireworks(launchOne, tasks.scheduleTimeout);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    nextAmbientTime = null;
    tasks.dispose();
    activeRockets.forEach(rocket => rocket.dispose());
    activeRockets.length = 0;
  }

  lifetime?.onDispose(dispose);

  return {
    launch,
    start(nowSec) {
      if (!disposed && nextAmbientTime === null) nextAmbientTime = nowSec + 3.5;
    },
    updateAmbient(nowSec) {
      if (disposed || nextAmbientTime === null || nowSec < nextAmbientTime) return;
      launch({ mode: 'ambient' });
      nextAmbientTime = nowSec + 3.8 + Math.random() * 2.8;
    },
    update(dt) {
      if (disposed) return;
      for (let idx = activeRockets.length - 1; idx >= 0; idx--) {
        const rocket = activeRockets[idx];
        if (rocket.update(dt)) {
          rocket.dispose();
          activeRockets.splice(idx, 1);
        }
      }
    },
    dispose
  };
}
