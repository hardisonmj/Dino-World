// MIC-91: the welcome popup shows once, on a first visit, however you close it.
const { test } = require('@playwright/test');
const { expect } = require('./game.js');

for (const how of ['Close button', 'tapping outside']) {
  test(`welcome shows once, even when dismissed by ${how}`, async ({ page }) => {
    await page.goto('/index.html?qa');
    await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
    await expect(page.locator('#panel')).toContainText('WELCOME TO DINO WORLD', { timeout: 30_000 });
    if (how === 'Close button') await page.click('#pc');
    else await page.locator('#shade').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('#panel')).toBeHidden();

    // going back to Explore (what the title screen and mini games do) doesn't bring it back
    await page.evaluate(() => DW.welcome());
    await page.waitForTimeout(1500);
    await expect(page.locator('#panel')).toBeHidden();

    // nor does coming back later
    await page.reload();
    await page.waitForFunction(() => window.__qa && window.__w20, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    expect(await page.locator('#panel').isVisible() && /WELCOME/.test(await page.locator('#panel').innerText())).toBe(false);
  });
}
