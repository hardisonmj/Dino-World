// Sky Rings (MIC-73): pteranodon flight course, rings score and build a combo, geysers cost hearts.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game.js');

const api = (page, expr, arg) => page.evaluate(([e, arg]) => { const a = __mg.ctx.group.userData.api; return eval(e); }, [expr, arg]);

test('Sky Rings: fly the whole course to results, the pteranodon goes home afterwards', async ({ page }, testInfo) => {
  const errors = await openGame(page, 'mg=sky-rings');
  const save0 = await page.evaluate(() => localStorage.getItem('dinoworld_v2'));
  const yaw0 = await page.evaluate(() => DW.yaw);
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  expect(await api(page, 'a.mounted')).toBe(true);
  const rings = await api(page, 'a.rings');
  expect(rings.length).toBe(26);
  for (const r of rings) expect(await page.evaluate(([x, y, z]) => y - Math.max(DW.H(x, z), DW.SEA), r.c)).toBeGreaterThan(3); // never in the ground

  // auto-forward flight actually moves you
  const s0 = await api(page, 'a.state');
  await page.waitForFunction(s => { const n = __mg.ctx.group.userData.api.state; return Math.hypot(n.x - s.x, n.z - s.z) > 5; }, s0, { timeout: 60_000 });
  await shot(page, testInfo, 'flying');

  // line up 4 m before each ring and let the flight carry you through it
  for (let i = 0; i < rings.length; i++) {
    const { c, t } = rings[i];
    await api(page, 'a.teleport(arg[0], arg[1], arg[2], arg[3])', [c[0] - t[0] * 4, c[1] - t[1] * 4, c[2] - t[2] * 4, Math.atan2(-t[0], -t[2])]);
    await page.waitForFunction(n => __mg.state === 'results' || __mg.ctx.group.userData.api.got > n, i, { timeout: 60_000 });
  }
  await page.waitForFunction(() => __mg.state === 'results', null, { timeout: 60_000 });
  await expect(page.locator('#mgResults')).toContainText('26 of 26 rings');
  await expect(page.locator('#mgResults')).toContainText('GOLD');
  await shot(page, testInfo, 'results');
  expect(await page.evaluate(() => localStorage.getItem('dinoworld_v2'))).toBe(save0);

  await page.click('#mgOther');
  expect(await page.evaluate(() => DW.yaw)).toBeCloseTo(yaw0, 3);
  expect(await page.evaluate(() => [window.__mgActive, window.__mgNoMove, !!DW.mounted, !!document.getElementById('mgInvert')])).toEqual([0, 0, false, false]);
  // the borrowed pteranodon is back near its own roost, not left wherever the course ended
  expect(await page.evaluate(() => { const d = DW.dinos.find(d => d.userData.d.fly && !d.userData.baby), u = d.userData; return Math.hypot(d.position.x - u.hx, d.position.z - u.hz); })).toBeLessThan(20);
  expect(errors).toEqual([]);
});

test('Sky Rings: missing a ring breaks the combo; geysers take hearts; three hits ends the run', async ({ page }) => {
  await openGame(page, 'mg=sky-rings');
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  const rings = await api(page, 'a.rings');
  // fly past ring 0 well outside it
  const { c, t } = rings[0];
  await api(page, 'a.teleport(arg[0], arg[1], arg[2], arg[3])', [c[0] - t[0] * 4 + 8 * t[2], c[1], c[2] - t[2] * 4 - 8 * t[0], Math.atan2(-t[0], -t[2])]);
  await page.waitForFunction(() => __mg.ctx.group.userData.api.rings[0].done, null, { timeout: 60_000 });
  expect(await api(page, 'a.got')).toBe(0);

  // hover over a geyser until it has hit you 3 times
  const [gx, gz] = (await api(page, 'a.geysers()'))[0];
  // CI's software GPU advances game time slowly, so keep hovering until a real-time deadline, not a fixed number of rounds (MIC-117).
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    if (await page.evaluate(() => __mg.state) === 'results') break;
    await api(page, 'a.teleport(arg[0], DW.H(arg[0], arg[1]) + 5, arg[1])', [gx, gz]);
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(() => __mg.state === 'results', null, { timeout: 60_000 });
  await expect(page.locator('#mgResults')).toContainText('OUT OF HEARTS');
});

test('Sky Rings: invert setting flips climb and is remembered', async ({ page }) => {
  await openGame(page, 'mg=sky-rings');
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  const y0 = (await api(page, 'a.state')).y;
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(y => __mg.ctx.group.userData.api.state.y > y + 2, y0, { timeout: 60_000 });
  await page.keyboard.up('ArrowUp');
  await page.click('#mgInvert');
  expect(await api(page, 'a.invert')).toBe(true);
  const y1 = (await api(page, 'a.state')).y;
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(y => __mg.ctx.group.userData.api.state.y < y - 1, y1, { timeout: 60_000 });
  await page.keyboard.up('ArrowUp');
  expect(await page.evaluate(() => localStorage.getItem('dinoworld_mg_invert'))).toBe('1');
});
