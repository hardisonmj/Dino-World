// MIC-124: pinching must never zoom the whole page (iOS Safari). Only the in-game camera zooms.
const { test } = require('@playwright/test');
const { expect, openGame } = require('./game');

test('multi-finger moves and Safari gesture events cannot zoom the page', async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate(() => {
    const touch = (id, x) => new Touch({ identifier: id, target: document.body, clientX: x, clientY: 300 });
    const two = new TouchEvent('touchmove', { touches: [touch(1, 100), touch(2, 200)], changedTouches: [touch(1, 100)], cancelable: true, bubbles: true });
    document.body.dispatchEvent(two);
    const one = new TouchEvent('touchmove', { touches: [touch(1, 100)], changedTouches: [touch(1, 100)], cancelable: true, bubbles: true });
    document.body.dispatchEvent(one);
    const g = n => { const e = new Event(n, { cancelable: true, bubbles: true }); document.dispatchEvent(e); return e.defaultPrevented; };
    return { two: two.defaultPrevented, one: one.defaultPrevented, gs: g('gesturestart'), gc: g('gesturechange'), ge: g('gestureend'),
      meta: document.querySelector('meta[name=viewport]').content };
  });
  expect(r.two, 'two-finger touchmove is cancelled').toBe(true);
  expect(r.one, 'one-finger touchmove (walking, looking) is left alone').toBe(false);
  expect([r.gs, r.gc, r.ge], 'gesture events are cancelled').toEqual([true, true, true]);
  expect(r.meta).toContain('user-scalable=no');
  expect(errors).toEqual([]);
});
