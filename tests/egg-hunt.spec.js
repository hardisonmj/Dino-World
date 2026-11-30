// Egg Hunt (MIC-72): 3 rounds, safe spawns, a hot/cold meter that works with sound off, one sniff per round.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game.js');

const api = (page, expr) => page.evaluate(e => { const a = __mg.ctx.group.userData.api; return eval(e); }, expr);

test('Egg Hunt: three rounds to results, spawns are safe, glow heats up, Explore save untouched', async ({ page }, testInfo) => {
  const errors = await openGame(page, 'mg=egg-hunt');
  const save0 = await page.evaluate(() => localStorage.getItem('dinoworld_v2'));
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });

  for (let r = 1; r <= 3; r++) {
    await page.waitForFunction(n => __mg.state === 'playing' && __mg.ctx.group.userData.api.round === n, r, { timeout: 60_000 });
    const [x, z] = await api(page, 'a.target');
    // never in the water, never inside a tree/rock/building
    expect(await page.evaluate(([x, z]) => DW.H(x, z), [x, z])).toBeGreaterThan(0.5);
    expect(await page.evaluate(([x, z]) => DW.clear(x, z, 0.2), [x, z])).toBe(true);

    // hot/cold: the meter (and the on-screen glow) rises as you get closer
    const far = await api(page, 'a.heat()');
    await page.evaluate(([x, z]) => { const p = DW.pl.position; const k = 12 / Math.hypot(p.x - x, p.z - z); DW.pl.position.set(x + (p.x - x) * k, DW.H(x, z) + 0.1, z + (p.z - z) * k); }, [x, z]);
    const near = await api(page, 'a.heat()');
    expect(near).toBeGreaterThan(far);
    await page.waitForFunction(() => getComputedStyle(document.getElementById('mgEggGlow')).boxShadow !== 'none', null, { timeout: 30_000 });
    if (r === 1) await shot(page, testInfo, 'warm-glow');

    // one sniff per round
    await api(page, 'a.sniff()'); await api(page, 'a.sniff()');
    expect(await api(page, 'a.sniffUsed')).toBe(true);

    // grab it (round 3 is a baby dino: land right on it so it can't scurry first)
    const [tx, tz] = await api(page, 'a.target');
    await page.evaluate(([x, z]) => DW.pl.position.set(x + 0.5, DW.H(x, z) + 0.1, z), [tx, tz]);
    await page.waitForFunction(n => __mg.state === 'results' || __mg.ctx.group.userData.api.round > n, r, { timeout: 60_000 });
  }
  await page.waitForFunction(() => __mg.state === 'results', null, { timeout: 60_000 });
  await expect(page.locator('#mgResults')).toContainText('Found both eggs and the baby dino');
  await shot(page, testInfo, 'results');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('mgEggGlow')).boxShadow)).toBe('none'); // glow off on the results screen
  const scores = JSON.parse(await page.evaluate(() => localStorage.getItem('dinoworld_minigames_v1')));
  expect(scores['egg-hunt'].best).toBeGreaterThan(0);
  expect(await page.evaluate(() => localStorage.getItem('dinoworld_v2'))).toBe(save0);
  expect(errors).toEqual([]);
});

test('Egg Hunt: the baby dino scurries away if you get close without grabbing it', async ({ page }) => {
  await openGame(page, 'mg=egg-hunt');
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  for (let r = 1; r <= 2; r++) {
    const [x, z] = await api(page, 'a.target');
    await page.evaluate(([x, z]) => DW.pl.position.set(x + 0.5, DW.H(x, z) + 0.1, z), [x, z]);
    await page.waitForFunction(n => __mg.ctx.group.userData.api.round > n, r, { timeout: 60_000 });
  }
  const [bx, bz] = await api(page, 'a.target');
  // stand 5 m away: close enough to spook it, too far to grab
  await page.evaluate(([x, z]) => { const a = Math.atan2(-z, -x); const px = x + Math.cos(a) * 5, pz = z + Math.sin(a) * 5; DW.pl.position.set(px, DW.H(px, pz) + 0.1, pz); }, [bx, bz]);
  await page.waitForFunction(() => __mg.ctx.group.userData.api.scurries >= 1, null, { timeout: 60_000 });
  // put the player far away so it doesn't flee again, then wait for it to reach its new hiding spot
  await page.evaluate(() => DW.pl.position.set(0, DW.H(0, 14) + 0.1, 14));
  await page.waitForFunction(() => !__mg.ctx.group.userData.api.running, null, { timeout: 240_000 }); // game time runs slowly on software GPUs
  const [nx, nz] = await api(page, 'a.target');
  expect(Math.hypot(nx - bx, nz - bz)).toBeGreaterThan(10);
  expect(await page.evaluate(([x, z]) => DW.clear(x, z, 1), [nx, nz])).toBe(true);
});
