// MIC-119: looking down must never drop the follow camera onto the player's legs.
// Before the fix, a look angle of about -0.6 or lower made the camera snap from 8.5 m behind to about 2 m, aimed at the ground.
const { test } = require('@playwright/test');
const { expect, openGame, qa, waitGame, shot } = require('./game');

test('on foot outdoors: the camera keeps its distance when you look down', async ({ page }, info) => {
  const errors = await openGame(page, 'scene=village&hour=14');
  const read = () => page.evaluate(() => {
    const q = __qaDump();
    return { dist: Math.hypot(q.cam[0] - q.pl[0], q.cam[1] - q.pl[1]), view: q.view };
  });
  await waitGame(page, 2);
  const base = await read();
  expect(base.view).toBe('third');
  for (const pitch of [-0.6, -1]) {
    await page.evaluate(p => __qa.look(__qa.cam().yaw, p), pitch);
    await waitGame(page, 1.5);
    const now = await read();
    await shot(page, info, 'pitch ' + pitch);
    expect(now.dist, 'camera distance at pitch ' + pitch).toBeGreaterThan(base.dist * 0.8);
    // MIC-123: outdoors a too-low (or bad saved) look angle snaps up so the camera stays above head height.
    expect(await page.evaluate(() => __qa.cam().pitch), 'outdoor look angle at ' + pitch).toBeGreaterThanOrEqual(0);
  }
  // MIC-123 scope: the on-foot floor does not apply while riding (the look angle there is left alone).
  expect(await qa(page, 'ride')).toBe(true);
  await page.evaluate(() => __qa.look(__qa.cam().yaw, -1));
  await waitGame(page, 1.5);
  expect(await page.evaluate(() => __qa.cam().pitch), 'riding keeps its own look angle').toBeLessThan(0);
  expect(errors).toEqual([]);
});
