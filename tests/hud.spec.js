// MIC-87: on a 390-wide phone the clock stays on two lines and nothing covers it.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game');

test('clock panel keeps to two lines, with the Indoor cam button below it', async ({ page }, info) => {
  await openGame(page, 'scene=village&hour=12');
  await page.waitForFunction(() => /Day \d/.test(document.getElementById('clk20').textContent));
  const r = await page.evaluate(() => {
    const clk = document.getElementById('clk20'), hud = document.getElementById('hud19'), cam = document.getElementById('cam20');
    // the longest clock text and the tallest status line the game can show
    clk.textContent = '☀️ 12:50 PM\nDay 100';
    document.getElementById('h19s').textContent = '🦖 RIDING PARASAUROLOPHUS';
    const range = document.createRange(); range.selectNodeContents(clk);
    return {
      lines: new Set([...range.getClientRects()].map(q => Math.round(q.top))).size,
      fits: clk.scrollWidth <= clk.clientWidth,
      hudBottom: hud.getBoundingClientRect().bottom,
      camTop: cam.getBoundingClientRect().top,
    };
  });
  expect(r.lines).toBe(2);
  expect(r.fits).toBe(true);
  expect(r.camTop).toBeGreaterThanOrEqual(r.hudBottom);
  await shot(page, info, 'hud');
});
