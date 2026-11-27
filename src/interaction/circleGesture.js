/**
 * 纯画圈手势识别器：保持 650ms 时间窗、最多 48 点、至少 14 点、半径 18–280 CSS px、累计转角 > 1.6π 与 450ms 冷却。
 */
export function createCircleGestureDetector({
  windowMs = 650,
  maxPoints = 48,
  minPoints = 14,
  minRadius = 18,
  maxRadius = 280,
  minAngle = Math.PI * 1.6,
  cooldownMs = 450
} = {}) {
  const trail = [];
  let lastTriggerTime = 0;

  function reset() {
    trail.length = 0;
  }

  function push(clientX, clientY, timestampMs = performance.now()) {
    trail.push({ x: clientX, y: clientY, t: timestampMs });
    while (trail.length > 0 && timestampMs - trail[0].t > windowMs) {
      trail.shift();
    }
    if (trail.length > maxPoints) {
      trail.shift();
    }

    if (timestampMs - lastTriggerTime < cooldownMs) return null;
    if (trail.length < minPoints) return null;

    let cx = 0;
    let cy = 0;
    for (const p of trail) {
      cx += p.x;
      cy += p.y;
    }
    cx /= trail.length;
    cy /= trail.length;

    let avgRadius = 0;
    for (const p of trail) {
      avgRadius += Math.hypot(p.x - cx, p.y - cy);
    }
    avgRadius /= trail.length;
    if (avgRadius < minRadius || avgRadius > maxRadius) return null;

    let totalAngle = 0;
    for (let i = 1; i < trail.length; i++) {
      const a1 = Math.atan2(trail[i - 1].y - cy, trail[i - 1].x - cx);
      const a2 = Math.atan2(trail[i].y - cy, trail[i].x - cx);
      let diff = a2 - a1;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      totalAngle += diff;
    }

    if (Math.abs(totalAngle) > minAngle) {
      lastTriggerTime = timestampMs;
      trail.length = 0;
      return { x: cx, y: cy };
    }
    return null;
  }

  return {
    push,
    reset
  };
}
