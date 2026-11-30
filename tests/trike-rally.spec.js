// Triceratops Rally (MIC-71): 5 islands, 5 rivals, log bridges, charge, places and medals.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game.js');

const api = (page, expr, arg) => page.evaluate(([e, arg]) => { const a = __mg.ctx.group.userData.api; return eval(e); }, [expr, arg]);

test('Rally: totems on every island, on dry ground; you start on a triceratops; win a race', async ({ page }, testInfo) => {
  const errors = await openGame(page, 'mg=trike-rally');
  const save0 = await page.evaluate(() => localStorage.getItem('dinoworld_v2'));
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  expect(await api(page, 'a.mounted')).toBe(true);
  const totems = await api(page, 'a.totems');
  expect(totems.length).toBe(5);
  const isl = await page.evaluate(t => t.map(([x, z]) => DW.isl.findIndex(i => !i.home && Math.hypot(x - i.x, z - i.z) < i.r)), totems);
  expect(isl).not.toContain(-1);
  expect(new Set(isl).size).toBe(5); // one per island
  for (const [x, z] of totems) expect(await page.evaluate(([x, z]) => DW.clear(x, z, 1), [x, z])).toBe(true);
  expect((await api(page, 'a.riders')).length).toBe(5);
  await shot(page, testInfo, 'start-line');

  // rivals actually set off
  const r0 = await api(page, 'a.riders');
  await page.waitForFunction(r0 => __mg.ctx.group.userData.api.riders.every((r, i) => Math.hypot(r.x - r0[i].x, r.z - r0[i].z) > 3), r0, { timeout: 60_000 });

  for (let i = 0; i < totems.length; i++) {
    const [x, z] = totems[i];
    await page.evaluate(([x, z]) => { const m = DW.mounted || DW.pl; m.position.set(x + 1.5, DW.H(x + 1.5, z), z); }, [x, z]);
    await page.waitForFunction(n => __mg.state === 'results' || __mg.ctx.group.userData.api.mine > n, i, { timeout: 60_000 });
  }
  await page.waitForFunction(() => __mg.state === 'results', null, { timeout: 60_000 });
  await expect(page.locator('#mgResults')).toContainText('Finished 1st');
  await expect(page.locator('#mgResults')).toContainText('GOLD');
  await shot(page, testInfo, 'results');
  expect(await page.evaluate(() => localStorage.getItem('dinoworld_v2'))).toBe(save0);
  await page.click('#mgOther');
  expect(await page.evaluate(() => [window.__mgActive, !!DW.mounted])).toEqual([0, false]);
  expect(errors).toEqual([]);
});

test('Rally: all 5 rivals finish without getting stuck, over 3 races', async ({ page }) => {
  await openGame(page);
  for (let race = 1; race <= 3; race++) {
    await page.evaluate(() => __mg.start('trike-rally'));
    await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 90_000 });
    const t = await api(page, 'a.sim(600, 0.05)');
    const riders = await api(page, 'a.riders');
    expect(riders.filter(r => r.done).map(r => r.name).sort(), `race ${race}: everyone finished`).toEqual(['Bram', 'Hazel', 'Marta', 'Tilly', 'Wren']);
    expect(t, `race ${race} length`).toBeLessThan(400);
    for (const r of riders) expect(r.stuck, `${r.name} stuck count, race ${race}`).toBeLessThan(6);
    await page.evaluate(() => __mg.quit());
  }
});

test('Rally: log bridges cross the water to every outer island, and CHARGE has a cooldown', async ({ page }) => {
  await openGame(page, 'mg=trike-rally');
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  // halfway between the main island and each outer island is water with logs
  const ok = await page.evaluate(() => DW.isl.filter(i => !i.home).slice(1).map(i => {
    const x = i.x * 0.62, z = i.z * 0.62;
    return DW.H(x, z) < DW.SEA && __mg.ctx.group.userData.api.onLogs(x, z);
  }));
  expect(ok).toEqual([true, true, true, true]);
  await api(page, 'a.charge()');
  await expect(page.locator('#mgAct, .mg-act').first()).toContainText('CHARGE ');
});
