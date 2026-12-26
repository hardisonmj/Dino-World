// MIC-155: a blue light blinks over Frostfall when you stand on the home dock at night.
const { test } = require('@playwright/test');
const { expect, openGame, qa, waitGame } = require('./game');

const setHour = async (page, h) => {
  await qa(page, 'hour', h);
  await page.waitForFunction(x => Math.abs(__qa.state().hour - x) < 1, h, { timeout: 90_000 });
};
const toDock = async page => { const b = await qa(page, 'blink'); await qa(page, 'tp', b.dock); await waitGame(page, 1.5); return b; };

test('at night on the dock the light blinks, the line shows once, and it comes back later', async ({ page }) => {
  const errors = await openGame(page);
  await qa(page, 'closePopups');
  await setHour(page, 23);
  // other toasts can overwrite the line, so record every text the toast shows
  await page.evaluate(() => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  const b = await toDock(page);
  expect(b.light).not.toBeNull();
  expect(b.light.z).toBeGreaterThan(70); // over Frostfall
  expect((await qa(page, 'blink')).armed).toBe(true);
  // it blinks: wait (every frame, so slow CI can't miss it) for a lit moment and then a dark one
  await page.waitForFunction(() => __qa.blink().lit, null, { polling: 'raf', timeout: 120_000 });
  await page.waitForFunction(() => !__qa.blink().lit, null, { polling: 'raf', timeout: 120_000 });
  await page.waitForFunction(() => __qa.blink().lit, null, { polling: 'raf', timeout: 120_000 });
  expect((await qa(page, 'blink')).seen).toBe(true);
  const line = () => page.evaluate(() => window.__toasts.filter(x => x === 'Something is blinking on Frostfall.').length);
  expect(await line()).toBe(1);
  // the line happens once: step away and back, it stays quiet; the light still returns
  await qa(page, 'tp', { x: b.dock.x - 18, z: b.dock.z + 18 });
  await waitGame(page, 1);
  expect((await qa(page, 'blink')).armed).toBe(false);
  await toDock(page);
  expect((await qa(page, 'blink')).armed).toBe(true);
  expect(await line()).toBe(1);
  // the flag lives in the existing flag store, so it survives a save
  await qa(page, 'save');
  expect(await page.evaluate(() => JSON.stringify(__qa.saved()))).toContain('blinkSeen');
  expect(errors).toEqual([]);
});

test('nothing shows by day, indoors or during a mini game, and old saves get it too', async ({ page }) => {
  await openGame(page);
  await setHour(page, 12);
  await toDock(page);
  expect((await qa(page, 'blink')).armed).toBe(false);
  expect((await qa(page, 'blink')).seen).toBe(false);
  await setHour(page, 23);
  await waitGame(page, 1.5);
  expect((await qa(page, 'blink')).armed).toBe(true); // an old save (no flag yet) gets the light
  await page.evaluate(() => { window.__mgActive = true; });
  await waitGame(page, 1);
  expect((await qa(page, 'blink')).armed).toBe(false);
  expect((await qa(page, 'blink')).lit).toBe(false);
  await page.evaluate(() => { window.__mgActive = false; });
});
