// Shared helpers: open the game with QA hooks, read state, wait on game time.
const { expect } = require('@playwright/test');

async function openGame(page, query = '') {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?qa' + (query ? '&' + query : ''));
  try {
    await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
  } catch (e) {
    throw new Error('The game did not finish loading. Page errors: ' + (errors.join(' | ') || 'none') + '\n' + e.message);
  }
  await page.evaluate(() => __qa.closePopups());
  // with hour= or scene= in the link, wait until the game has applied it
  const h = /(?:^|&)hour=(\d+)/.exec(query);
  if (h) await page.waitForFunction(x => Math.abs(__qa.state().hour - x) < 1, +h[1], { timeout: 90_000, polling: 250 });
  return errors;
}
const qa = (page, fn, arg) => page.evaluate(([f, a]) => __qa[f](a), [fn, arg]);
const state = page => page.evaluate(() => __qa.state());

// Game time runs slower than real time on CI's software GPU (on busy scenes ~10x slower), so wait on the game's own clock
// and give it room: the per-test limit on CI (360 s) is what finally decides, not this wait (MIC-117).
async function waitGame(page, secs) {
  const t0 = (await state(page)).time;
  await page.waitForFunction(t => __qa.state().time - t >= 0, t0 + secs, { timeout: 240_000, polling: 250 });
}
async function shot(page, testInfo, name) {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}
module.exports = { expect, openGame, qa, state, waitGame, shot };
