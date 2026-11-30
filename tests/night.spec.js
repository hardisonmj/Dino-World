// MIC-34: night is darker than day, but you can still see where you're going.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game.js');

// Average brightness (0..1) of what's on screen, HUD hidden.
async function brightness(page) {
  await page.evaluate(() => document.body.classList.add('mg-on'));
  const png = (await page.screenshot()).toString('base64');
  await page.evaluate(() => document.body.classList.remove('mg-on'));
  return page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = 96; c.height = 208;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 96, 208);
    const d = x.getImageData(0, 0, 96, 208).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    return s / (d.length / 4);
  }, png);
}

test('night: darker than day, but bright enough to play', async ({ page }, testInfo) => {
  await openGame(page, 'hour=12');
  await page.waitForTimeout(1500);
  const day = await brightness(page);
  await page.evaluate(() => __qa.hour(23));
  await page.waitForFunction(() => Math.abs(__qa.state().hour - 23) < 1, null, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  const night = await brightness(page);
  await shot(page, testInfo, 'night');
  console.log('brightness day', day.toFixed(3), 'night', night.toFixed(3), 'ratio', (night / day).toFixed(2));
  expect(night).toBeLessThan(day * 0.85);   // still feels like night
  expect(night).toBeGreaterThan(day * 0.35); // but you can see
});

test('night: the lantern glows at night and is off by day', async ({ page }) => {
  const errors = await openGame(page, 'hour=23');
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => DW.sc.getObjectByName('playerLantern').intensity > 5)).toBe(true);
  await page.evaluate(() => __qa.hour(12));
  await page.waitForFunction(() => Math.abs(__qa.state().hour - 12) < 1, null, { timeout: 90_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => DW.sc.getObjectByName('playerLantern').intensity > 1)).toBe(false);
});
