// MIC-35: drag-to-walk. One finger walks toward the finger, a second finger looks, two fingers together pinch.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame } = require('./game');

// Real touch input through the browser (so pointer events behave like on a phone).
async function touchRig(page) {
  const cdp = await page.context().newCDPSession(page);
  const pts = new Map();
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, p]) => ({ x: p.x, y: p.y, id })) });
  return {
    async down(id, x, y) { pts.set(id, { x, y }); await send('touchStart'); },
    async move(id, x, y) { pts.set(id, { x, y }); await send('touchMove'); },
    async up(id) { pts.delete(id); await send('touchEnd'); },
  };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// World direction the joystick calls "forward" and "right" right now (measured, so the test needs no sign conventions).
async function axes(page) {
  const a = await state(page);
  await qa(page, 'stick', { x: 0, z: -1 });
  await waitGame(page, 1);
  const b = await state(page);
  await qa(page, 'stick', { x: 0, z: 0 });
  await waitGame(page, 0.6);
  const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const fwd = { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
  return { fwd, right: { x: -fwd.z, z: fwd.x } };
}
const dot = (p0, p1, v) => (p1.x - p0.x) * v.x + (p1.z - p0.z) * v.z;

test('dragging a finger up the screen walks forward, straight, and stops when you lift', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const ax = await axes(page);
  const t = await touchRig(page);
  const s0 = await state(page);
  let path = 0, last = s0;
  await t.down(0, 195, 640);
  for (let i = 1; i <= 8; i++) await t.move(0, 195, 640 - i * 28); // finger slides up, away from the player
  for (let i = 0; i < 6; i++) { await waitGame(page, 0.5); const s = await state(page); path += dist(last, s); last = s; }
  const s1 = await state(page);
  expect(dot(s0, s1, ax.fwd), 'did not walk forward').toBeGreaterThan(2);
  expect(path / Math.max(dist(s0, s1), 0.01), 'path was not straight (circling?)').toBeLessThan(1.4);
  await t.up(0);
  await waitGame(page, 1);
  const s2 = await state(page);
  await waitGame(page, 1.5);
  const s3 = await state(page);
  expect(dist(s2, s3), 'kept walking after the finger lifted').toBeLessThan(0.3);
});

test('dragging sideways walks sideways', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const ax = await axes(page);
  const t = await touchRig(page);
  const s0 = await state(page);
  await t.down(0, 195, 560);
  for (let i = 1; i <= 8; i++) await t.move(0, 195 + i * 20, 560);
  await waitGame(page, 3);
  const s1 = await state(page);
  await t.up(0);
  expect(dot(s0, s1, ax.right), 'did not move toward the finger side').toBeGreaterThan(1);
});

test('a second finger placed apart looks around while the first keeps walking', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const t = await touchRig(page);
  const s0 = await state(page), c0 = await qa(page, 'cam');
  await t.down(0, 120, 640);
  for (let i = 1; i <= 8; i++) await t.move(0, 120, 640 - i * 24);
  await t.down(1, 330, 400); // far from the first finger = look
  for (let i = 1; i <= 8; i++) await t.move(1, 330 + i * 6, 400);
  await waitGame(page, 1.5);
  const c1 = await qa(page, 'cam'), s1 = await state(page);
  await t.up(1);
  await t.up(0);
  expect(Math.abs(c1.yaw - c0.yaw), 'camera did not turn').toBeGreaterThan(0.05);
  expect(dist(s0, s1), 'first finger stopped walking').toBeGreaterThan(1);
});

test('two fingers placed together pinch-zoom and do not walk or look', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const t = await touchRig(page);
  const s0 = await state(page), c0 = await qa(page, 'cam');
  await t.down(0, 180, 600);
  await t.down(1, 220, 600); // 40px apart = together
  for (let i = 1; i <= 8; i++) { await t.move(0, 180 - i * 10, 600); await t.move(1, 220 + i * 10, 600); }
  await waitGame(page, 1);
  const c1 = await qa(page, 'cam'), s1 = await state(page);
  await t.up(1);
  await t.up(0);
  expect(c1.dist, 'pinch spread should bring the camera closer').toBeLessThan(c0.dist);
  expect(dist(s0, s1), 'walked during a pinch').toBeLessThan(0.3);
});

test('the MOVE button switches to JOYSTICK ONLY (drag-walking off) and back', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const btn = page.locator('#cMove');
  await expect(btn).toHaveText(/DRAG YOUR FINGER/); // the default
  await page.evaluate(() => document.getElementById('cMove').click());
  await expect(btn).toHaveText(/JOYSTICK ONLY/);
  const t = await touchRig(page);
  const s0 = await state(page);
  await t.down(0, 195, 640);
  for (let i = 1; i <= 8; i++) await t.move(0, 195, 640 - i * 28);
  await waitGame(page, 2.5);
  const s1 = await state(page);
  await t.up(0);
  expect(dist(s0, s1), 'walked although JOYSTICK ONLY').toBeLessThan(0.3);
  await page.evaluate(() => document.getElementById('cMove').click());
  await expect(btn).toHaveText(/DRAG YOUR FINGER/);
});

// MIC-122: with the left thumb on the joystick, the right thumb must look around (it used to be a walk finger that did nothing).
test('right thumb looks around while the left thumb holds the joystick', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const t = await touchRig(page);
  const j = await page.evaluate(() => { const r = document.getElementById('joy').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const y0 = (await qa(page, 'cam')).yaw;
  await t.down(0, j.x, j.y - 20); // left thumb holds the stick
  await t.down(1, 200, 400); // right thumb on the screen
  for (let i = 1; i <= 10; i++) await t.move(1, 200 + i * 9, 400);
  await waitGame(page, 0.5);
  const y1 = (await qa(page, 'cam')).yaw;
  await t.up(1);
  await t.up(0);
  expect(Math.abs(y1 - y0), 'the camera should turn with the right thumb').toBeGreaterThan(0.3);
});
