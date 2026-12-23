// MIC-168: dino models download three at a time and swap in one per frame, already warmed up on the GPU.
const { test } = require('@playwright/test');
const { expect, openGame, shot } = require('./game');

test('dino models load three at a time and swap in one per frame', async ({ page }, info) => {
  let now = 0, most = 0;
  const warnings = [];
  page.on('console', m => { if (/Dino (model|warm-up)/.test(m.text())) warnings.push(m.text()); });
  await page.route('**/assets/models/*.glb', async route => {
    most = Math.max(most, ++now);
    await new Promise(r => setTimeout(r, 300));
    now--;
    await route.continue();
  });
  // Record how many detailed dinos have appeared at each frame.
  await page.addInitScript(() => {
    window.__swaps = [];
    const tick = () => {
      if (window.DW) __swaps.push(DW.dinos.filter(d => d.userData.realModel).length);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const errors = await openGame(page, 'scene=village&hour=10');
  await expect(page.locator('#modelStatus')).toHaveText(/^\d+ detailed dinosaur models loaded$/, { timeout: 120_000 });
  expect(most).toBe(3);
  const swaps = await page.evaluate(() => __swaps);
  const jumps = swaps.slice(1).map((n, i) => n - swaps[i]);
  expect(swaps.at(-1)).toBeGreaterThan(8);
  expect(Math.max(...jumps), 'dinos added in one frame').toBe(1);
  await shot(page, info, 'village with detailed dinos');
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});
