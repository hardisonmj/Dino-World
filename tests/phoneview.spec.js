// MIC-154: two phone view bugs, both also on the live site.
//  1. A villager's Talk button sat on top of the menu sheet and covered its tabs.
//  2. Indoor camera set to THIRD, standing at the cabin door: the camera was squeezed against the wall behind the
//     player, so the back of the character's head filled the screen.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame, shot } = require('./game');

test('the Talk button never covers the menu tabs', async ({ page }, info) => {
  const errors = await openGame(page, 'scene=village&hour=10');
  await waitGame(page, 1);
  // show the interact button the way a nearby villager does, then open the phone menu sheet
  await page.evaluate(() => { const b = document.getElementById('int20'); b.textContent = '💬 Talk to Test'; b.style.display = 'block'; });
  await page.evaluate(() => document.getElementById('menuBtn').click());
  await page.waitForFunction(() => getComputedStyle(document.getElementById('menu')).display !== 'none');
  await shot(page, info, 'menu-open-with-talk');
  const r = await page.evaluate(() => [...document.querySelectorAll('#menu .tabs button')].map(b => {
    const q = b.getBoundingClientRect(), top = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
    return { tab: b.textContent.trim(), ok: !!top && top.closest('#menu .tabs') !== null, top: top && (top.id || top.tagName) };
  }));
  expect(r.length).toBeGreaterThan(2);
  for (const t of r) expect(t.ok, `tab "${t.tab}" is on top where it is drawn, not ${t.top}`).toBe(true);
  expect(errors).toEqual([]);
});

test('indoor THIRD camera at the cabin door keeps a clear view of the room', async ({ page }, info) => {
  const errors = await openGame(page, 'scene=cabin&hour=10');
  await page.waitForFunction(() => __qa.state().room === 'cabin', null, { timeout: 90_000, polling: 250 });
  await page.evaluate(() => document.getElementById('cam20').click()); // AUTO -> THIRD
  await qa(page, 'door', 'cabin');
  await waitGame(page, 4);
  const d = await page.evaluate(() => {
    const q = __qaDump();
    return { dist: Math.hypot(q.cam[0] - q.pl[0], q.cam[1] - q.pl[1]), hidden: __qa.cam().headHidden };
  });
  await shot(page, info, 'cabin-door-third');
  // squeezed against the wall: either the camera sits well back, or it takes the first-person eye (character hidden)
  expect(d.dist > 1.6 || d.hidden, `camera ${d.dist.toFixed(2)} m behind the head, character hidden: ${d.hidden}`).toBe(true);
  // and out in the open room the normal third-person view comes back
  await qa(page, 'stick', { x: 0, z: 1 });
  await waitGame(page, 3);
  await qa(page, 'stick', { x: 0, z: 0 });
  await waitGame(page, 4);
  const away = await page.evaluate(() => ({ ...__qa.cam(), d: (q => Math.hypot(q.cam[0] - q.pl[0], q.cam[1] - q.pl[1]))(__qaDump()) }));
  await shot(page, info, 'cabin-room-third');
  expect(away.d > 1.6 || away.headHidden, 'room view is usable too').toBe(true);
  expect(errors).toEqual([]);
});
