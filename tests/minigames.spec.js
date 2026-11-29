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
