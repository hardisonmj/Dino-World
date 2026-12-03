// MIC-50: riding is a smooth ride. The camera must not shake because of the dino you are sitting on.
const { test } = require('@playwright/test');
const { expect, openGame } = require('./game');

// Mount a species, run forward, and measure how much the camera height twitches frame to frame
// (mean |second difference| of its height, after a 4 s warm-up, over 3 s of game time).
async function rideJitter(page, name) {
  return page.evaluate(async n => {
    if (DW.mounted) DW.dismount();
    const d = DW.dinos.find(x => !x.userData.baby && x.userData.n === n && DW.H(x.position.x, x.position.z) > .6);
    if (!d) return null;
    DW.pl.position.set(d.position.x + 1.2, DW.H(d.position.x + 1.2, d.position.z), d.position.z);
    DW.mount();
    if (!DW.mounted) return null;
    __qa.stick({ x: 0, z: -1 });
    const ys = [], t0 = DW.time;
    await new Promise(res => { const f = () => { if (DW.time - t0 < 4) return requestAnimationFrame(f); ys.push(DW.cam.position.y); if (DW.time - t0 < 7) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    __qa.stick({ x: 0, z: 0 });
    DW.dismount();
    let s = 0, c = 0;
    for (let i = 1; i < ys.length - 1; i++) { s += Math.abs(ys[i] - (ys[i - 1] + ys[i + 1]) / 2); c++; }
    return c ? s / c : null;
  }, name);
}

for (const name of ['Rex', 'Trike']) {
  test(`riding the ${name} keeps the camera smooth`, async ({ page }) => {
    await openGame(page);
    const j = await rideJitter(page, name);
    expect(j, `could not ride a ${name}`).not.toBeNull();
    // before the fix the Rex measured 0.04 (stomp shake from its own footsteps); smooth mounts measure under 0.01
    expect(j, `camera jitter while riding the ${name}`).toBeLessThan(0.02);
  });
}
