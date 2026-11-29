// Mini game runner: menu → countdown → playing → results, and back.
//
// A game module's default export:
//   {
//     lowerIsBetter?: boolean,          // true for times, false/omitted for points
//     actionLabel?: string,             // shows one round action button (e.g. 'CHARGE'); omit for none
//     setup(ctx), update(dt, ctx), action?(ctx), teardown?(ctx),
//     result(ctx) -> { score, medal: 'gold'|'silver'|'bronze'|null, counts: boolean, summary?, goal? },
//     format(score) -> string           // how a score reads on the results screen and picker
//   }
// ctx gives the game a THREE.Group (removed automatically), the player rig, a HUD line, and finish().
import { GAMES } from './registry.js';
import { recordScore, getScore } from './scores.js';
import { createUI } from './ui.js';

export function createRunner(DW) {
  const T = DW.T;
  let state = 'menu';            // menu | loading | countdown | playing | results
  let entry = null, game = null, ctx = null, elapsed = 0, snap = null, prog = null, hold = null, pickerFrom = 'title', cdTimers = [];
  const mods = {};

  const ui = createUI({
    explore, openPicker: () => openPicker(), backFromPicker, start: id => start(id), again: () => start(entry.id),
    askQuit, resume, quit, action: () => { if (state === 'playing' && game.action) game.action(ctx); },
    format: (id, s) => (mods[id] ? mods[id].format(s) : String(s)),
  });

  // Picker can show best scores before a game was ever loaded this session.
  for (const g of GAMES) if (g.load && getScore(g.id)) g.load().then(m => { mods[g.id] = m.default; }).catch(() => {});

  const fmtClock = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };

  function makeCtx() {
    const group = new T.Group(); group.name = 'minigame'; DW.sc.add(group);
    const c = {
      DW, T, group,
      get elapsed() { return elapsed; },
      rig: () => DW.mounted || DW.pl,
      placePlayer(x, z, rotY = 0) {
        DW.pl.position.set(x, DW.H(x, z) + 0.1, z); DW.pl.rotation.y = rotY;
        hold = { x, z, rotY };
      },
      hud: html => ui.setText(html),
      setAction: (label, enabled) => ui.setAction(label, enabled),
      finish: () => { if (state === 'playing') endRound(); },
      chime(kind = 'good') {
        try {
          if (kind === 'good') { DW.blip(660, 990, 0.18, 'triangle', 0.07, 2400); setTimeout(() => DW.blip(990, 1320, 0.2, 'triangle', 0.06, 2600), 90); }
          else if (kind === 'tick') DW.blip(520, 520, 0.12, 'square', 0.05, 1800);
          else if (kind === 'go') DW.blip(780, 1560, 0.35, 'triangle', 0.08, 3000);
          else DW.blip(220, 110, 0.3, 'sawtooth', 0.06, 900);
        } catch (e) { /* audio not ready */ }
      },
      dist2d: (a, x, z) => Math.hypot(a.x - x, a.z - z),
      // An arrow pointing toward (x,z), relative to where the camera is facing.
      arrowTo(x, z) {
        const r = c.rig().position, f = new T.Vector3(); DW.cam.getWorldDirection(f);
        const cf = Math.atan2(f.x, f.z), tg = Math.atan2(x - r.x, z - r.z);
        let d = cf - tg; d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        return `<span class="mg-arrow" style="transform:rotate(${(d * 180 / Math.PI).toFixed(0)}deg)">▲</span>`;
      },
    };
    return c;
  }

  function disposeGroup(g) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    g.removeFromParent();
  }

  async function start(id) {
    if (state === 'loading' || state === 'countdown') return;
    if (game) teardown();
    entry = GAMES.find(g => g.id === id);
    if (!entry || !entry.load) return;
    state = 'loading';
    ui.showTitle(false); ui.showPicker(false); ui.showResults(null);
    try { DW.audio(); } catch (e) {}
    try { mods[id] = mods[id] || (await entry.load()).default; }
    catch (e) { console.warn(e); DW.toast('Could not load ' + entry.name + '.'); state = 'menu'; openPicker(); return; }
    game = mods[id];

    // Remember where Explore left off, then clear anything in the way.
    snap = { x: DW.pl.position.x, y: DW.pl.position.y, z: DW.pl.position.z, ry: DW.pl.rotation.y };
    prog = DW.progSnap ? DW.progSnap() : null; // Explore progress to put back after the round (MIC-88)
    if (DW.mounted) DW.dismount();
    DW.cancelTap(); DW.closePanel(); DW.paused = false;
    window.__mgActive = 1;
    elapsed = 0; hold = null;
    ctx = makeCtx();
    try { game.setup(ctx); } catch (e) { console.warn(e); DW.toast('Something went wrong starting the game.'); teardown(); openPicker(); return; }
    ui.setText(''); ui.setTimer(fmtClock(0));
    ui.showGameChrome(true, game.actionLabel);
    runCountdown();
  }

  function runCountdown() {
    state = 'countdown';
    const steps = ['3', '2', '1', 'GO!'];
    cdTimers.forEach(clearTimeout); cdTimers = [];
    steps.forEach((s, i) => cdTimers.push(setTimeout(() => {
      ui.countdown(s); ctx.chime(s === 'GO!' ? 'go' : 'tick');
      if (s === 'GO!') { state = 'playing'; cdTimers.push(setTimeout(() => ui.countdown(null), 700)); }
    }, i * 800)));
  }

  function tick(dt) {
    if (!game || !ctx) return;
    if (state === 'countdown' && hold) { // hold everyone at the start line
      const r = ctx.rig();
      if (r === DW.pl) { r.position.x = hold.x; r.position.z = hold.z; r.rotation.y = hold.rotY; }
    }
    if (state !== 'playing') return;
    elapsed += dt;
    ui.setTimer(fmtClock(elapsed));
    try { game.update(dt, ctx); } catch (e) { console.warn(e); }
  }

  function endRound() {
    state = 'results';
    let r;
    try { r = game.result(ctx); } catch (e) { console.warn(e); r = { score: 0, medal: null, counts: false }; }
    const saved = recordScore({ id: entry.id, lowerIsBetter: !!game.lowerIsBetter }, r);
    ui.showGameChrome(false);
    document.body.classList.add('mg-on'); // keep the Explore HUD hidden behind the results
    ui.showResults({
      counts: r.counts !== false, medal: r.medal,
      headline: r.counts === false ? (r.headline || 'TIME’S UP') : r.medal ? r.medal.toUpperCase() + '!' : 'FINISHED',
      scoreText: game.format(r.score), summary: r.summary,
      bestText: saved.best != null ? 'Best: ' + game.format(saved.best) : '', newBest: saved.newBest, goal: r.goal,
    });
  }

  function teardown() {
    cdTimers.forEach(clearTimeout); cdTimers = []; ui.countdown(null);
    if (game && ctx) { try { game.teardown && game.teardown(ctx); } catch (e) { console.warn(e); } disposeGroup(ctx.group); }
    if (DW.mounted) DW.dismount();
    if (snap) { DW.pl.position.set(snap.x, snap.y, snap.z); DW.pl.rotation.y = snap.ry; }
    if (prog && DW.progRestore) DW.progRestore(prog);
    DW.cancelTap();
    game = null; ctx = null; snap = null; prog = null; hold = null;
    window.__mgActive = 0;
    DW.paused = false;
    ui.showGameChrome(false); ui.showQuitAsk(false); ui.showResults(null);
    state = 'menu';
  }

  function askQuit() { if (state !== 'playing' && state !== 'countdown') return; DW.paused = true; ui.showQuitAsk(true); }
  function resume() { ui.showQuitAsk(false); DW.paused = false; }
  function quit() { teardown(); openPicker(); }

  function openPicker(from) {
    if (game) teardown();
    if (from) pickerFrom = from;
    ui.showTitle(false); ui.showResults(null); ui.showPicker(true);
  }
  function backFromPicker() {
    ui.showPicker(false);
    if (pickerFrom === 'title') ui.showTitle(true); else DW.welcome();
  }
  function explore() {
    if (game) teardown();
    ui.showTitle(false); ui.showPicker(false); ui.showResults(null);
    try { DW.audio(); } catch (e) {}
    DW.welcome();
  }

  addEventListener('keydown', e => { if (e.key === 'Escape' && (state === 'playing' || state === 'countdown')) { e.stopPropagation(); askQuit(); } }, true);

  return {
    tick, start, openPicker, explore, ui,
    showTitle: () => { pickerFrom = 'title'; ui.showTitle(true); },
    get state() { return state; }, get elapsed() { return elapsed; }, get ctx() { return ctx; },
    finish: () => ctx && ctx.finish(), quit,
  };
}
