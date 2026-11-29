// Separate interiors (MIC-60/62): every room is bigger than its outside, and you can get in and out.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame, shot } = require('./game');

test('every room is bigger inside than outside, and enter/leave works', async ({ page }, info) => {
  await openGame(page, 'hour=10');
  await waitGame(page, 1);
  const rooms = await qa(page, 'rooms');
  expect(rooms.length).toBeGreaterThan(0);
  for (const r of rooms) {
    expect(r.w * r.d, `${r.id} floor area`).toBeGreaterThan(r.outside.w * r.outside.d * 1.5);
    await qa(page, 'enter', r.id);
    await waitGame(page, 1);
    let s = await state(page);
    expect(s.inside && s.room === r.id, `inside ${r.id}`).toBe(true);
    await shot(page, info, `${r.id}-inside`);
    await qa(page, 'leave');
    await waitGame(page, 1);
    s = await state(page);
    expect(s.inside, `left ${r.id}`).toBe(false);
    expect(s.x, `back in the village after ${r.id}`).toBeLessThan(200);
  }
});

test('walking into the front door takes you inside', async ({ page }) => {
  await openGame(page, 'hour=10');
  const [room] = await qa(page, 'rooms');
  await qa(page, 'door', room.id);
  await waitGame(page, 1);
  await qa(page, 'stick', { x: 0, z: -1 });
  await page.waitForFunction(() => __qa.state().inside, null, { timeout: 90_000, polling: 250 });
  await qa(page, 'stick', { x: 0, z: 0 });
  expect((await state(page)).room).toBe(room.id);
});

test('a closed building will not let you in', async ({ page }) => {
  await openGame(page);
  await waitGame(page, 2);
  await qa(page, 'hour', 23);
  await qa(page, 'door', 'shop');
  await qa(page, 'useDoor', 'shop');
  await waitGame(page, 1);
  const s = await state(page);
  expect(s.inside).toBe(false);
  expect(s.label).toMatch(/Closed/);
});

test('scene links land inside the room', async ({ page }) => {
  await openGame(page, 'scene=shop&hour=10');
  await page.waitForFunction(() => __qa.state().room === 'shop', null, { timeout: 90_000, polling: 250 });
  await waitGame(page, 3); // stays there after the re-check
  expect((await state(page)).room).toBe('shop');
});
