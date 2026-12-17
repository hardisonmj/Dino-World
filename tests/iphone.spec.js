// The scenes we check on a phone, in WebKit at iPhone size: each loads with no errors and leaves a screenshot.
const { test } = require('@playwright/test');
const { expect, openGame, state, waitGame, shot } = require('./game');

for (const scene of ['village', 'cabin', 'shop']) {
  test(`${scene} loads in WebKit`, async ({ page }, info) => {
    const errors = await openGame(page, `scene=${scene}&hour=12`);
    await waitGame(page, 2);
    await expect(page.locator('canvas').first()).toBeVisible();
    await shot(page, info, scene);
    expect(errors.concat((await state(page)).errors), 'page errors').toEqual([]);
  });
}
