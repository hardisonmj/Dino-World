// MIC-131: when a phone drops the 3D view the game saves, offers "Tap to resume", and carries on (or reloads).
const { test } = require('@playwright/test');
const { expect, openGame, state, waitGame, shot } = require('./game');

const lose = page => page.evaluate(() => {
  window.__ext = DW.ren.getContext().getExtension('WEBGL_lose_context');
  __ext.loseContext();
});

test('losing the 3D view pauses and saves; tapping carries on where you were', async ({ page }, info) => {
  const errors = await openGame(page, 'scene=village&hour=10');
  await waitGame(page, 1);
  const before = await state(page);
  await lose(page);
  await expect(page.locator('#lost3d')).toHaveText(/Tap to resume/);
  expect((await state(page)).paused).toBe(true);
  expect(await page.evaluate(() => !!__qa.saved())).toBe(true);

  await page.evaluate(() => new Promise(done => {
    DW.ren.domElement.addEventListener('webglcontextrestored', done, { once: true });
    __ext.restoreContext();
  }));
  await page.click('#lost3d');
  await expect(page.locator('#lost3d')).toHaveCount(0);
  await waitGame(page, 1);
  const after = await state(page);
  expect(after.paused).toBe(false);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(2);
  await shot(page, info, 'resumed');
  expect(errors.concat(after.errors), 'page errors').toEqual([]);
});

test('if the 3D view does not come back, tapping reloads from the save', async ({ page }) => {
  await openGame(page, 'scene=village&hour=10');
  await waitGame(page, 1);
  await lose(page);
  await Promise.all([page.waitForEvent('load'), page.click('#lost3d')]);
  await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 90_000 });
  await expect(page.locator('#lost3d')).toHaveCount(0);
  expect(await page.evaluate(() => !!__qa.saved())).toBe(true);
});
