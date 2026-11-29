// Movement (MIC-61/63): walking speed matches the setting, and turning is calm.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame } = require('./game');

test('walk speed matches the setting and SLOW is the default', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const s0 = await state(page);
  expect(s0.walk).toBeLessThanOrEqual(4.4);
  await qa(page, 'stick', { x: 0, z: -1 });
  await waitGame(page, 0.4); // get up to speed
  const a = await state(page);
  await waitGame(page, 1.5);
  const b = await state(page);
  await qa(page, 'stick', { x: 0, z: 0 });
  const speed = Math.hypot(b.x - a.x, b.z - a.z) / (b.time - a.time);
  expect(speed, `measured ${speed.toFixed(2)} m/s vs setting ${s0.walk}`).toBeGreaterThan(s0.walk * 0.6);
  expect(speed).toBeLessThan(s0.walk * 1.15);
});

test('holding the stick sideways turns at a calm pace (under 100°/s)', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  await qa(page, 'stick', { x: 1, z: 0 });
  await waitGame(page, 0.5);
  const a = await state(page);
  await waitGame(page, 1.5);
  const b = await state(page);
  await qa(page, 'stick', { x: 0, z: 0 });
  const degPerSec = Math.abs(b.yaw - a.yaw) / (b.time - a.time) * 180 / Math.PI;
  expect(degPerSec).toBeGreaterThan(20);
  expect(degPerSec).toBeLessThan(100);
});
