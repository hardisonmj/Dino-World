// Mini Games mode (MIC-70): title screen, picker, a full Totem Dash round, results, and Explore left untouched.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game.js');

test('title screen shows on a normal visit and opens the picker', async ({ page }, testInfo) => {
  await page.goto('/index.html?title&qa');
  await page.waitForFunction(() => window.__mg && window.__w20, null, { timeout: 60_000 });
  await expect(page.locator('#mgTitle')).toBeVisible();
  await page.click('#mgMini');
  await expect(page.locator('#mgPicker')).toBeVisible();
  await expect(page.locator('.mg-card')).toHaveCount(9);
  await shot(page, testInfo, 'picker');
  await page.click('.mg-back');
  await page.click('#mgExplore');
  await expect(page.locator('#mgTitle')).toBeHidden();
});

test('?qa links skip the title screen so other tests are unaffected', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#mgTitle')).toBeHidden();
});

test('Totem Dash: play a round to results, save a best score, leave the Explore save alone', async ({ page }, testInfo) => {
  const errors = await openGame(page, 'mg=totem-dash');
  const save0 = await page.evaluate(() => localStorage.getItem('dinoworld_v2'));
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  await expect(page.locator('#mgHud')).toBeVisible();
  await expect(page.locator('#top')).toBeHidden();

  // Touch each totem by placing the player next to it (this tests the game logic, not walking).
  const totems = await page.evaluate(() => __mg.ctx.group.children.map(g => [g.position.x, g.position.z]));
  expect(totems.length).toBe(5);
  for (let i = 0; i < totems.length; i++) {
    const [x, z] = totems[i];
    expect(await page.evaluate(([x, z]) => DW.H(x, z), [x, z])).toBeGreaterThan(0.5); // never in the water
    await page.evaluate(([x, z]) => DW.pl.position.set(x + 1, DW.H(x, z) + 0.1, z), [x, z]);
    await page.waitForFunction(n => __mg.state === 'results' || __mg.ctx.group.children.filter(g => g.userData.done).length >= n,
      i + 1, { timeout: 60_000 });
  }
  await page.waitForFunction(() => __mg.state === 'results', null, { timeout: 60_000 });
  await expect(page.locator('#mgResults')).toContainText('All 5 totems touched');
  await shot(page, testInfo, 'results');

  const scores = JSON.parse(await page.evaluate(() => localStorage.getItem('dinoworld_minigames_v1')));
  expect(scores['totem-dash'].best).toBeGreaterThan(0);
  expect(await page.evaluate(() => localStorage.getItem('dinoworld_v2'))).toBe(save0);

  await page.click('#mgOther');
  await expect(page.locator('.mg-card[data-game="totem-dash"] .s')).toContainText('Best');
  expect(await page.evaluate(() => [window.__mgActive, !!DW.sc.getObjectByName('minigame')])).toEqual([0, false]);
  expect(errors).toEqual([]);
});

test('Quit asks first, pauses, and returns to the picker', async ({ page }) => {
  await openGame(page, 'mg=totem-dash');
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 60_000 });
  await page.click('#mgQuit');
  await expect(page.locator('#mgQuitAsk')).toBeVisible();
  expect(await page.evaluate(() => DW.paused)).toBe(true);
  await page.click('#mgQuitAsk .mg-btn:not(.pri)');
  await expect(page.locator('#mgPicker')).toBeVisible();
  expect(await page.evaluate(() => [DW.paused, __mg.state])).toEqual([false, 'menu']);
});

// MIC-88/89: anything earned during a round (stars, eggs, bonds, journal, discoveries) stays out of Explore.
test('a mini game round leaves Explore progress exactly as it was, after returning and after a reload', async ({ page }) => {
  await openGame(page, 'hour=10');
  await page.evaluate(() => __qa.save());
  const p0 = await page.evaluate(() => __qa.progress());
  const at0 = await page.evaluate(() => __qa.state());
  await page.evaluate(() => __mg.start('totem-dash'));
  await page.waitForFunction(() => __mg.state === 'playing', null, { timeout: 90_000 });

  // Earn Explore progress mid-round: pet a dino (bond), which the round must undo.
  await page.evaluate(() => {
    const d = DW.dinos.find(x => !x.userData.baby && !x.userData.d.fly);
    const x = d.position.x + 1.5, z = d.position.z;
    DW.pl.position.set(x, DW.H(x, z) + 0.1, z);
    document.getElementById('int20').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  await page.waitForFunction(b => __qa.progress().bond > b, p0.bond, { timeout: 90_000 });

  // Room discoveries don't count during a round at all.
  const [room] = await page.evaluate(() => __qa.rooms());
  await page.evaluate(id => __qa.enter(id), room.id);
  await page.waitForFunction(id => __qa.state().room === id, room.id, { timeout: 90_000 });
  expect((await page.evaluate(() => __qa.progress())).stars).toBe(p0.stars);

  // Touch every totem, waiting on the game for each one (CI runs the game slowly).
  const totems = await page.evaluate(() => __mg.ctx.group.children.map(g => [g.position.x, g.position.z]));
  for (let i = 0; i < totems.length; i++) {
    const [x, z] = totems[i];
    await page.evaluate(([x, z]) => DW.pl.position.set(x + 1, DW.H(x, z) + 0.1, z), [x, z]);
    await page.waitForFunction(n => __mg.state === 'results' || __mg.ctx.group.children.filter(g => g.userData.done).length >= n,
      i + 1, { timeout: 90_000 });
  }
  await page.waitForFunction(() => __mg.state === 'results', null, { timeout: 90_000 });

  await page.locator('#mgResults .mg-btn', { hasText: 'EXPLORE' }).click();
  await page.waitForFunction(() => window.__mgActive === 0, null, { timeout: 30_000 });
  const strip = p => { const { hour, day, ...rest } = p; return rest; };
  expect(strip(await page.evaluate(() => __qa.progress()))).toEqual(strip(p0));
  const at1 = await page.evaluate(() => __qa.state());
  expect(Math.hypot(at1.x - at0.x, at1.z - at0.z)).toBeLessThan(0.5);
  // nothing half-earned during the round lands a moment later (MIC-89)
  const t0 = at1.time;
  await page.waitForFunction(t => __qa.state().time > t + 1, t0, { timeout: 90_000 });
  expect(strip(await page.evaluate(() => __qa.progress()))).toEqual(strip(p0));

  await page.evaluate(() => __qa.save());
  await page.reload();
  await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
  expect(strip(await page.evaluate(() => __qa.progress()))).toEqual(strip(p0));
});
