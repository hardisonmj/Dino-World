// World integrity: every villager's schedule leads somewhere real, every route exists, every door pairs up.
const { test } = require('@playwright/test');
const { expect, openGame, qa } = require('./game');

test('world integrity check passes', async ({ page }) => {
  await openGame(page);
  const r = await qa(page, 'check');
  expect(r.problems, 'world problems').toEqual([]);
  expect(r.npcs).toBeGreaterThan(5);
});

test('every villager is somewhere sensible at every time of day', async ({ page }) => {
  await openGame(page);
  const ids = await qa(page, 'npcs');
  const bad = [];
  for (const h of [3, 7, 10, 13, 16, 20]) {
    await qa(page, 'hour', h);
    for (const id of ids) {
      const n = await qa(page, 'npc', id);
      if (!n || !Number.isFinite(n.x + n.z) || (Math.abs(n.x) < 0.01 && Math.abs(n.z) < 0.01)) bad.push(`${id} at ${h}:00 → ${JSON.stringify(n)}`);
    }
  }
  expect(bad, 'villagers in impossible places').toEqual([]);
});
