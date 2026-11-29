// Totem Dash (MIC-70 placeholder / warm-up): touch 5 glowing totems on Emerald Forest, fastest time wins.
// Small on purpose: it proves the whole flow (setup, HUD, finish, medals, teardown) for the real games.
// Open, dry ground on Emerald Forest, clear of the building pads (checked against H() and the pad list).
const SPOTS = [[-18, -18], [-9, -27], [18, -18], [27, -9], [27, 9], [9, 27], [-27, 9], [18, 18]];
const COUNT = 5, TOUCH = 2.4, LIMIT = 120;
const GOLD = 50, SILVER = 75;

let totems = [], touched = 0;

function makeTotem(T, x, y, z) {
  const g = new T.Group(); g.position.set(x, y, z);
  const wood = new T.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.9 });
  const pole = new T.Mesh(new T.CylinderGeometry(0.28, 0.36, 2.6, 8), wood); pole.position.y = 1.3; pole.castShadow = true;
  const gem = new T.Mesh(new T.OctahedronGeometry(0.62),
    new T.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffb02e, emissiveIntensity: 1.4, roughness: 0.3 }));
  gem.position.y = 3.25;
  const beam = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 46, 12, 1, true),
    new T.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }));
  beam.position.y = 23;
  g.add(pole, gem, beam);
  g.userData = { gem, beam, done: false };
  return g;
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clock = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };

export default {
  lowerIsBetter: true,

  setup(ctx) {
    const { DW, T, group } = ctx;
    totems = []; touched = 0;
    for (const [x, z] of shuffle(SPOTS.filter(([x, z]) => DW.H(x, z) > 0.5)).slice(0, COUNT)) {
      const t = makeTotem(T, x, DW.H(x, z), z); group.add(t); totems.push(t);
    }
    // Start where a new game starts: the south lawn of Emerald Forest, facing north.
    let sz = 13; for (let z = 13; z < 28; z++) if (DW.H(0, z) > 0.7) { sz = z; break; }
    ctx.placePlayer(0, sz, Math.PI);
    ctx.hud(`🗿 0/${COUNT} · Touch every glowing totem`);
  },

  update(dt, ctx) {
    const r = ctx.rig().position, reach = TOUCH + (ctx.DW.mounted ? 1.2 : 0);
    let near = null, nd = Infinity;
    for (const t of totems) {
      const u = t.userData;
      u.gem.rotation.y += dt * 2.2;
      if (u.done) { u.beam.material.opacity = Math.max(0, u.beam.material.opacity - dt * 0.6); continue; }
      const d = ctx.dist2d(r, t.position.x, t.position.z);
      if (d < reach) {
        u.done = true; touched++;
        u.gem.material.color.set(0x6fe08a); u.gem.material.emissive.set(0x2fbf5a);
        ctx.chime('good');
        if (touched === COUNT) { ctx.finish(); return; }
        continue;
      }
      if (d < nd) { nd = d; near = t; }
    }
    const left = LIMIT - ctx.elapsed;
    if (left <= 0) { ctx.finish(); return; }
    ctx.hud(`🗿 ${touched}/${COUNT}` + (near ? ` · next ${Math.round(nd)} m ${ctx.arrowTo(near.position.x, near.position.z)}` : '') +
      (left < 20 ? ` · <b style="color:#ff9c7a">${Math.ceil(left)}s left</b>` : ''));
  },

  teardown() { totems = []; },

  result(ctx) {
    const done = touched === COUNT, t = +ctx.elapsed.toFixed(1);
    const medal = !done ? null : t <= GOLD ? 'gold' : t <= SILVER ? 'silver' : 'bronze';
    return {
      score: done ? t : touched, counts: done, medal,
      summary: done ? `All ${COUNT} totems touched` : `${touched} of ${COUNT} totems before time ran out`,
      goal: !done ? `Finish all ${COUNT} within ${clock(LIMIT)}` : medal === 'gold' ? '' : medal === 'silver' ? `Gold: ${clock(GOLD)} or faster` : `Silver: ${clock(SILVER)} or faster`,
    };
  },

  format: s => (Number.isInteger(s) && s <= COUNT ? `${s}/${COUNT}` : clock(s)),
};
