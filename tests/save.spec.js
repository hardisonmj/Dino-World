// MIC-83: load a save and pick up exactly where you left off.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame, shot } = require('./game');

// Reload the page without the pagehide autosave overwriting what we just wrote to storage.
async function reloadWith(page, edit) {
  await page.evaluate(src => {
    const KEY = 'dinoworld_v2';
    const o = JSON.parse(localStorage.getItem(KEY));
    if (src) (new Function('o', src))(o);
    window.__erasing = 1; // stops persist20 on pagehide
    localStorage.setItem(KEY, JSON.stringify(o));
  }, edit ? `(${edit.toString()})(o)` : null);
  await page.reload();
  await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
  await page.evaluate(() => __qa.closePopups());
}
const fresh = async page => {
  await openGame(page);
  await page.evaluate(() => { window.__erasing = 1; localStorage.clear(); });
  await page.reload();
  await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
  await page.evaluate(() => __qa.closePopups());
  await waitGame(page, 1);
};

test('outdoors: position, facing and island come back after a reload', async ({ page }, info) => {
  await fresh(page);
  await qa(page, 'tp', { x: 6, z: 4 });
  await qa(page, 'look', 1.2);
  await waitGame(page, 0.5);
  const before = await state(page);
  const snap = await qa(page, 'save');
  expect(snap && snap.v).toBe(1);
  expect(snap.isl).toBeTruthy();
  await reloadWith(page);
  expect(await qa(page, 'restored')).toBe(true);
  const after = await state(page);
  // compare with what was saved (the camera keeps easing behind you, so allow it a little drift)
  expect(Math.abs(after.x - snap.x)).toBeLessThan(0.3);
  expect(Math.abs(after.z - snap.z)).toBeLessThan(0.3);
  expect(Math.abs(after.facing - snap.face)).toBeLessThan(0.05);
  expect(Math.abs(after.yaw - snap.yaw)).toBeLessThan(0.2);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.5);
  expect(after.inside).toBe(false);
  await waitGame(page, 1); // nothing yanks you back to spawn afterwards
  const later = await state(page);
  expect(Math.hypot(later.x - before.x, later.z - before.z)).toBeLessThan(1);
  await shot(page, info, 'outdoors-restored');
});

test('indoors: you wake up in the same room', async ({ page }, info) => {
  await fresh(page);
  await qa(page, 'hour', 10);
  const [room] = await qa(page, 'rooms');
  await qa(page, 'enter', room.id);
  await waitGame(page, 1);
  const before = await state(page);
  expect(before.room).toBe(room.id);
  const snap = await qa(page, 'save');
  expect(snap.room).toBe(room.id);
  await reloadWith(page);
  await waitGame(page, 1);
  const after = await state(page);
  expect(after.inside).toBe(true);
  expect(after.room).toBe(room.id);
  expect(Math.abs(after.x - before.x)).toBeLessThan(0.3);
  expect(Math.abs(after.y - before.y)).toBeLessThan(0.3);
  await shot(page, info, `${room.id}-restored`);
});

test('saving while diving brings you back on dry land, not underwater', async ({ page }) => {
  await fresh(page);
  await qa(page, 'tp', { x: 0, z: 60 }); // open ocean between the islands
  await waitGame(page, 0.5);
  expect(await qa(page, 'dive')).toBe(true);
  await waitGame(page, 0.5);
  const snap = await qa(page, 'save');
  expect(snap.st).toBe('dive');
  await reloadWith(page);
  await waitGame(page, 1);
  expect(await qa(page, 'diving')).toBe(false);
  const s = await state(page);
  expect(s.mounted).toBe(false);
  expect(s.y).toBeGreaterThan(0.3); // above sea level, on land
  expect(Math.hypot(s.x - 0, s.z - 60)).toBeLessThan(60); // the nearest shore, not spawn
});

test('saving while riding brings you back on foot beside where you were', async ({ page }) => {
  await fresh(page);
  await waitGame(page, 1);
  expect(await qa(page, 'ride')).toBe(true);
  await waitGame(page, 0.5);
  const before = await state(page);
  expect(before.mounted).toBe(true);
  const snap = await qa(page, 'save');
  expect(snap.st).toBe('ride');
  await reloadWith(page);
  await waitGame(page, 1);
  const s = await state(page);
  expect(s.mounted).toBe(false);
  expect(Math.hypot(s.x - before.x, s.z - before.z)).toBeLessThan(8);
});

test('progress comes back: stars, eggs, items, quests, day and time', async ({ page }) => {
  await fresh(page);
  await qa(page, 'save');
  await reloadWith(page, o => {
    o.stars = 42; o.eggs = 7; o.found = ['e1', 'e2'];
    o.items = [['shell', 1], ['feather', 2]];
    o.questClaimed = ['islands4'];
    o.visited = ['EMERALD FOREST', 'FROSTFALL ISLAND'];
    o.w20.clock = 200; o.w20.saved = Date.now();
  });
  const p = await qa(page, 'progress');
  expect(p.stars).toBe(42);
  expect(p.eggs).toBe(7);
  expect(p.items).toBe(2);
  expect(p.quests).toBe(1);
  expect(p.visited).toContain('FROSTFALL ISLAND');
  const h = (200 / 360 * 24 + 6) % 24;
  expect(Math.abs(p.hour - h)).toBeLessThan(0.5);
});

test('an old save with no player position still loads, at the normal spawn', async ({ page }) => {
  await fresh(page);
  await qa(page, 'tp', { x: 6, z: 4 });
  await qa(page, 'save');
  await reloadWith(page, o => { delete o.w20.pl; o.stars = 5; });
  expect(await qa(page, 'restored')).toBe(false);
  const s = await state(page);
  expect(Math.abs(s.x)).toBeLessThan(1.5);
  expect(s.z).toBeGreaterThan(10);
  expect((await qa(page, 'progress')).stars).toBe(5);
  expect(s.errors).toEqual([]);
});

test('a broken player position falls back to spawn instead of crashing', async ({ page }) => {
  await fresh(page);
  await qa(page, 'save');
  await reloadWith(page, o => { o.w20.pl = { v: 1, x: 'nope', y: null, z: 1e9 }; });
  expect(await qa(page, 'restored')).toBe(false);
  expect((await state(page)).errors).toEqual([]);
});

test('nothing is saved while a mini game is running', async ({ page }) => {
  await fresh(page);
  await qa(page, 'tp', { x: 6, z: 4 });
  await qa(page, 'save');
  const before = await qa(page, 'saved');
  await page.evaluate(() => { window.__mgActive = 1; __qa.tp(-20, -10); });
  await qa(page, 'save');
  const during = await qa(page, 'saved');
  expect(during.w20.pl.x).toBe(before.w20.pl.x);
  expect(during.w20.pl.z).toBe(before.w20.pl.z);
});
