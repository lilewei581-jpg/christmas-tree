// Preserve the original layout and 0/150/300 ms launch sequence.
export function launchSurroundGrandFireworks(launchBackgroundFirework, scheduleTimeout) {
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
