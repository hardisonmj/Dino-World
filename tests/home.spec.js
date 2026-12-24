// MIC-84: new players start in their cabin on a big home island of their own.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame, shot } = require('./game');

// ?qa normally skips the new-game start so the other tests begin in the village; &newgame turns it on.
const newGame = page => openGame(page, 'newgame');

test('a new game wakes you up inside your cabin on the home island', async ({ page }, info) => {
  const errors = await newGame(page);
  await waitGame(page, 1);
  const s = await state(page);
  const h = await qa(page, 'home');
  expect(h.start).toBe(true);
  expect(s.inside).toBe(true);
  expect(s.room).toBe('home');
  expect(h.locked).toBe(true);
  await shot(page, info, 'cabin-wake-up');
  // the cabin is bigger on the inside, like the other interiors
  const room = (await qa(page, 'rooms')).find(r => r.id === 'home');
  expect(room.w * room.d).toBeGreaterThan(room.outside.w * room.outside.d * 1.5);
  expect(errors).toEqual([]);
});

test('stepping outside readies the boat; you land on your own island with no wild dinos', async ({ page }, info) => {
  await newGame(page);
  await waitGame(page, 1);
  expect(await qa(page, 'travel', 'EMERALD FOREST')).toBe('locked'); // can't leave while locked
  expect(await qa(page, 'leave')).toBe(true);
  await waitGame(page, 1.5);
  const h = await qa(page, 'home');
  const s = await state(page);
  expect(s.inside).toBe(false);
  expect(h.onHome).toBe(true);
  expect(h.locked).toBe(false);
  expect(h.boat.label).toMatch(/Sail/);
  expect(h.wild).toBe(0);
  await shot(page, info, 'home-island-outside');
});

test('the boat sails you to Emerald Forest, and fast travel brings you home', async ({ page }, info) => {
  await newGame(page);
  await qa(page, 'leave');
  await waitGame(page, 1.5);
  const { boat } = await qa(page, 'home');
  await qa(page, 'tp', { x: boat.x, z: boat.z });
  await waitGame(page, 0.5);
  expect(await qa(page, 'interact')).toBe(true);
  await page.click('#pa'); // "⛵ SAIL"
  await waitGame(page, 0.5);
  let s = await state(page);
  expect(Math.hypot(s.x, s.z)).toBeLessThan(34); // on Emerald Forest
  expect((await qa(page, 'home')).onHome).toBe(false);
  expect(await qa(page, 'travel', 'HOME ISLAND')).toBe(true);
  await waitGame(page, 0.5);
  s = await state(page);
  expect((await qa(page, 'home')).onHome).toBe(true);
  expect(s.inside).toBe(false);
  await shot(page, info, 'back-home-by-fast-travel');
});

test('home stays home: a new game resumes in the cabin, and the lock survives a reload', async ({ page }) => {
  await newGame(page);
  await waitGame(page, 1);
  await qa(page, 'save');
  await page.evaluate(() => { window.__erasing = 0; });
  await page.reload();
  await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
  await waitGame(page, 1);
  const s = await state(page);
  expect(s.room).toBe('home');
  expect((await qa(page, 'home')).locked).toBe(true);
});

test('older saves are never locked and can travel home from the map', async ({ page }) => {
  await openGame(page);            // existing-player path: no new-game start
  await waitGame(page, 1);
  const h = await qa(page, 'home');
  expect(h.start).toBe(false);
  expect(h.locked).toBe(false);
  expect((await state(page)).inside).toBe(false);
  expect(await qa(page, 'travel', 'HOME ISLAND')).toBe(true);
  await waitGame(page, 0.5);
  expect((await qa(page, 'home')).onHome).toBe(true);
});

test('wild dinos that wander onto the home island are sent back', async ({ page }) => {
  await openGame(page);
  await waitGame(page, 1);
  // drop a wild dino in the middle of the home island while the player is far away
  await page.evaluate(() => {
    const d = DW.dinos.find(x => !x.userData.baby && !x.userData.d.fly);
    const h = __qa.home().island; d.position.set(h.x + 3, DW.H(h.x + 3, h.z - 8), h.z - 8);
  });
  expect((await qa(page, 'home')).wild).toBeGreaterThan(0);
  await waitGame(page, 3);
  expect((await qa(page, 'home')).wild).toBe(0);
});

test('the existing islands are unchanged and the world check still passes', async ({ page }) => {
  await openGame(page);
  const c = await qa(page, 'check');
  expect(c.ok, c.problems.join('\n')).toBe(true);
  expect(c.rooms).toContain('home');
});

// MIC-107: a stray that can't walk off (water in the way) still leaves, even with the player standing right there.
test('a wild dino stuck at the home shore next to you is still sent back', async ({ page }) => {
  await openGame(page);
  await qa(page, 'travel', 'HOME ISLAND');
  const { boat } = await qa(page, 'home');
  await qa(page, 'tp', { x: boat.x - 3, z: boat.z + 3 });
  await page.evaluate(b => {
    const d = DW.dinos.find(x => !x.userData.baby && !x.userData.d.fly);
    d.position.set(b.x - 1, DW.H(b.x - 1, b.z + 1), b.z + 1);
  }, boat);
  expect((await qa(page, 'home')).wild).toBeGreaterThan(0);
  await waitGame(page, 10);
  expect((await qa(page, 'home')).wild).toBe(0);
});

// MIC-108: a real touch tap on HOME ISLAND opens the travel box and it stays open (the tap's follow-up click used to close it).
test('tapping HOME ISLAND on the big map with a finger opens the travel box and travels home', async ({ page }) => {
  await openGame(page);
  await waitGame(page, 1);
  await page.locator('#mm').tap();
  await expect(page.locator('#fmap')).toBeVisible();
  const at = await page.evaluate(() => {
    const r = document.getElementById('fmc').getBoundingClientRect(), s = __qa.state(), h = __qa.home().island, k = 640 / 260 * 1.4;
    return { x: r.left + (320 + (h.x - s.x) * k) * r.width / 640, y: r.top + (320 + (h.z - s.z) * k + 4) * r.height / 640 };
  });
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(700);
  await expect(page.locator('#panel')).toBeVisible();
  await expect(page.locator('#pm')).toContainText('HOME ISLAND');
  await page.click('#pa');
  await waitGame(page, 0.5);
  expect((await qa(page, 'home')).onHome).toBe(true);
});

// MIC-156: the Frostfall menu button used to skip the new-player home island lock.
test('the Frostfall button does not move a locked new player, and works once unlocked', async ({ page }) => {
  await newGame(page);
  await waitGame(page, 1);
  const tap = () => page.evaluate(() => { document.getElementById('frontier').click(); document.getElementById('pa').click(); });
  const spot = async () => { const q = await state(page); return { x: q.x, z: q.z }; };
  const before = await spot();
  await tap();
  expect(await page.locator('#toast').textContent()).toMatch(/boat isn't ready yet/);
  expect(await spot()).toEqual(before);
  expect((await qa(page, 'home')).locked).toBe(true);
  expect(await qa(page, 'leave')).toBe(true);
  await waitGame(page, 1.5);
  expect((await qa(page, 'home')).locked).toBe(false);
  await tap();
  await waitGame(page, 0.5);
  expect(Math.round((await spot()).z)).toBe(82);
});
