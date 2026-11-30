// MIC-104: tap-to-walk is off. Tapping the ground must not move the player; the joystick still does.
const { test } = require('@playwright/test');
const { expect, openGame, qa, state, waitGame } = require('./game');

test('tapping the ground does not walk the player anywhere', async ({ page }) => {
  await openGame(page);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const a = await state(page);
  const vp = page.viewportSize();
  await page.mouse.click(vp.width * 0.5, vp.height * 0.7);
  await page.mouse.click(vp.width * 0.3, vp.height * 0.6);
  await waitGame(page, 3);
  const b = await state(page);
  expect(Math.hypot(b.x - a.x, b.z - a.z), 'player moved after ground taps').toBeLessThan(0.3);
});

test('the MOVE-mode button is gone and the joystick still walks', async ({ page }) => {
  await openGame(page);
  expect(await page.locator('#cCtrl').count()).toBe(0);
  await qa(page, 'tp', { x: -4, z: 12 });
  await waitGame(page, 1);
  const a = await state(page);
  await qa(page, 'stick', { x: 0, z: -1 });
  await waitGame(page, 1.5);
  const b = await state(page);
  await qa(page, 'stick', { x: 0, z: 0 });
  expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(1);
});
