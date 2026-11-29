// Smoke: the game loads and runs without errors. Also run against the live site after every merge.
const { test } = require('@playwright/test');
const { expect, openGame, state, waitGame, shot } = require('./game');

test('game loads, runs and shows the HUD with no errors', async ({ page }, info) => {
  const errors = await openGame(page);
  await waitGame(page, 2);
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.locator('#mm')).toBeVisible();
  const s = await state(page);
  expect(Number.isFinite(s.x + s.y + s.z)).toBe(true);
  await shot(page, info, 'village');
  expect(errors.concat(s.errors), 'page errors').toEqual([]);
});
