// Egg Hunt (MIC-72): something is hidden somewhere on the islands. A hot/cold meter (edge glow + heartbeat)
// says how close you are, never which way. 3 rounds: an egg in the open, an egg tucked against a tree or rock,
// then a baby dino that scurries off if you get close without grabbing it. Score = total time.
import { clearSpot, overlay, removeOverlay, clock, clamp, rand } from '../kit.js';

const ROUNDS = 3, GRAB = 2.4, SPOOK = 7, LIMIT = 420;
const GOLD = 120, SILVER = 210;
const WORDS = [[0.9, 'BURNING!'], [0.75, 'Hot'], [0.55, 'Warm'], [0.35, 'Cool'], [0.15, 'Cold'], [-1, 'Freezing']];
const GLOW = 'mgEggGlow';

let round = 0, target = null, prize = null, sniffUsed = false, puffs = [], beatT = 0, pulse = 0, scurries = 0, run = null, splits = [], ended = false;

// 0 = far away (150 m+), 1 = right on top of it. Reads "warm" from a long way off and "burning" within ~5 m.
export const heatAt = d => 1 - Math.pow(clamp(d / 150, 0, 1), 0.6);
const wordFor = h => WORDS.find(([t]) => h >= t)[1];
// blue → orange → red
function heatColor(h) {
  const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const c = h < 0.55 ? lerp([59, 130, 246], [245, 158, 11], h / 0.55) : lerp([245, 158, 11], [239, 68, 68], (h - 0.55) / 0.45);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function eggMesh(T, bright) {
  const g = new T.Group();
  const e = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshStandardMaterial({
    color: 0xffe8a3, roughness: 0.5, emissive: 0xffc94a, emissiveIntensity: bright ? 0.55 : 0.18,
  }));
  e.scale.set(0.4, 0.52, 0.4); e.position.y = 0.52; e.castShadow = true;
  const spots = new T.MeshStandardMaterial({ color: 0x9c7a3c, roughness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const s = new T.Mesh(new T.SphereGeometry(0.07, 6, 5), spots);
    const a = i * 1.7; s.position.set(Math.cos(a) * 0.36, 0.45 + (i % 2) * 0.22, Math.sin(a) * 0.36); g.add(s);
  }
  g.add(e);
  return g;
}

function babyMesh(T) {
  const g = new T.Group(), hue = Math.random();
  const skin = new T.MeshStandardMaterial({ color: new T.Color().setHSL(hue, 0.5, 0.55), roughness: 0.7 });
  const belly = new T.MeshStandardMaterial({ color: new T.Color().setHSL(hue, 0.35, 0.8), roughness: 0.8 });
  const eye = new T.MeshStandardMaterial({ color: 0x111111 });
  const ball = (m, sx, sy, sz, x, y, z) => { const o = new T.Mesh(new T.SphereGeometry(1, 12, 9), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  ball(skin, 0.42, 0.34, 0.32, 0, 0.55, 0);           // body
  ball(belly, 0.3, 0.22, 0.24, 0.06, 0.48, 0);
  const head = ball(skin, 0.26, 0.24, 0.24, 0.48, 0.85, 0);
  ball(eye, 0.05, 0.06, 0.05, 0.66, 0.92, 0.12); ball(eye, 0.05, 0.06, 0.05, 0.66, 0.92, -0.12);
  const tail = ball(skin, 0.4, 0.12, 0.12, -0.55, 0.55, 0);
  const legs = [[0.18, 0.15], [0.18, -0.15], [-0.18, 0.15], [-0.18, -0.15]].map(([x, z]) => ball(skin, 0.09, 0.2, 0.09, x, 0.2, z));
  const shell = ball(new T.MeshStandardMaterial({ color: 0xfff1c9, roughness: 0.6 }), 0.2, 0.08, 0.2, 0.48, 1.08, 0); // a bit of egg shell on its head
  g.userData = { head, tail, legs, shell };
  return g;
}

// Round 2: tucked against a tree or rock: just outside its collider, on dry ground clear of everything else.
function tuckedSpot(DW, away) {
  const obs = DW.obstacles().filter(o => o.r < 3 && DW.H(o.x, o.z) > 0.5);
  for (let t = 0; t < 400 && obs.length; t++) {
    const o = obs[Math.floor(Math.random() * obs.length)], a = Math.random() * Math.PI * 2;
    const x = o.x + Math.cos(a) * (o.r + 0.75), z = o.z + Math.sin(a) * (o.r + 0.75);
    if (Math.hypot(x - away[0], z - away[1]) >= 30 && DW.clear(x, z, 0.3)) return [x, z];
  }
  return clearSpot(DW, { away, minDist: 30, r: 1.2 });
}

function spawn(ctx) {
  const { DW, T, group } = ctx, p = ctx.rig().position, away = [p.x, p.z];
  if (prize) { group.remove(prize); prize = null; }
  let at;
  if (round === 1) at = clearSpot(DW, { away, minDist: 30, r: 1.2 });
  else if (round === 2) at = tuckedSpot(DW, away);
  else at = clearSpot(DW, { away, minDist: 35, r: 1.4 });
  if (!at) at = [0, 20];
  target = { x: at[0], z: at[1] };
  prize = round === 3 ? babyMesh(T) : eggMesh(T, round === 1);
  prize.position.set(target.x, DW.H(target.x, target.z), target.z);
  prize.rotation.y = Math.random() * Math.PI * 2;
  group.add(prize);
  sniffUsed = false; scurries = 0; run = null; stayT = 0;
  ctx.setAction('SNIFF', true);
}

// The baby dino hops to a new hiding spot, away from you. Prefers running straight away; near a shore it
// takes any safe spot that leaves it further from you. If there's truly nowhere to go it stays put for a moment.
let stayT = 0;
function scurry(ctx) {
  const { DW } = ctx, p = ctx.rig().position;
  const away = Math.atan2(target.x - p.x, target.z - p.z);
  for (let t = 0; t < 90; t++) {
    const spread = t < 30 ? 1 : t < 60 ? 2 : Math.PI, a = away + rand(-spread, spread), d = rand(12, 22);
    const x = target.x + Math.sin(a) * d, z = target.z + Math.cos(a) * d;
    if (Math.hypot(x - p.x, z - p.z) < 10 || !DW.clear(x, z, 1.2)) continue;
    run = { x, z }; scurries++; ctx.chime('bad'); DW.toast('🦖 Eek! The baby dino scurried off!'); return;
  }
  stayT = 1.5;
}

function sniff(ctx) {
  if (sniffUsed || !target) return;
  sniffUsed = true; ctx.setAction('SNIFF', false);
  const { T, group } = ctx, p = ctx.rig().position;
  const mat = new T.MeshBasicMaterial({ color: 0xc8f7a8, transparent: true, opacity: 0.75, depthWrite: false });
  const dir = new T.Vector3(target.x - p.x, 0, target.z - p.z).normalize();
  for (let i = 0; i < 12; i++) {
    const m = new T.Mesh(new T.SphereGeometry(0.22 + Math.random() * 0.18, 8, 6), mat.clone());
    m.position.set(p.x + dir.x * (1 + i * 0.35), p.y + 1.2 + Math.random() * 0.6, p.z + dir.z * (1 + i * 0.35));
    m.userData = { v: dir.clone().multiplyScalar(9 + Math.random() * 3), life: 2 };
    group.add(m); puffs.push(m);
  }
  ctx.chime('tick');
}

export default {
  lowerIsBetter: true,
  actionLabel: 'SNIFF',

  setup(ctx) {
    const { DW } = ctx;
    round = 1; puffs = []; splits = []; ended = false; beatT = 0; pulse = 0;
    let sz = 13; for (let z = 13; z < 28; z++) if (DW.H(0, z) > 0.7) { sz = z; break; }
    ctx.placePlayer(0, sz, Math.PI);
    spawn(ctx);
    overlay(GLOW, 'transition:box-shadow .15s linear');
    ctx.hud(`🥚 Round 1/${ROUNDS} · Find the hidden egg`);
    // for tests and UAT
    ctx.group.userData.api = { get target() { return target && [target.x, target.z]; }, get round() { return round; }, get sniffUsed() { return sniffUsed; }, get running() { return !!run; }, get scurries() { return scurries; }, heat: () => heatAt(dist(ctx)), sniff: () => sniff(ctx) };
  },

  action(ctx) { sniff(ctx); },

  update(dt, ctx) {
    if (!target || ended) return;
    const { DW } = ctx;

    // scent puffs drift toward the prize and fade
    for (let i = puffs.length - 1; i >= 0; i--) {
      const m = puffs[i], u = m.userData; u.life -= dt;
      m.position.addScaledVector(u.v, dt); m.material.opacity = Math.max(0, u.life / 2) * 0.75; m.scale.multiplyScalar(1 + dt * 0.4);
      if (u.life <= 0) { ctx.group.remove(m); m.geometry.dispose(); m.material.dispose(); puffs.splice(i, 1); }
    }

    // the baby dino: wiggle in place, run to its new hiding spot, then get tired after 3 scurries
    if (round === 3 && prize) {
      const u = prize.userData;
      if (run) {
        const dx = run.x - target.x, dz = run.z - target.z, k = Math.hypot(dx, dz), step = Math.min(k, 8 * dt);
        if (k < 0.2) run = null;
        else { target.x += dx / k * step; target.z += dz / k * step; prize.rotation.y = Math.atan2(dx, dz) - Math.PI / 2; }
        u.legs.forEach((l, i) => l.rotation.z = Math.sin(DW.time * 22 + i * 1.6) * 0.8);
      } else {
        u.tail.rotation.y = Math.sin(DW.time * 4) * 0.4; u.head.rotation.z = Math.sin(DW.time * 2.3) * 0.15;
      }
      prize.position.set(target.x, DW.H(target.x, target.z), target.z);
    } else if (prize) prize.rotation.y += dt * 0.6;

    const d = dist(ctx), h = heatAt(d);

    if (d < GRAB + (DW.mounted ? 1.2 : 0)) {
      splits.push(+ctx.elapsed.toFixed(1));
      ctx.chime('good');
      if (round === ROUNDS) { ended = true; setGlow(0, 0); ctx.finish(); return; }
      round++;
      DW.toast(round === 3 ? '🦖 Last round: a baby dino is hiding. Sneak up and grab it!' : '🥚 Found it! Round 2: this one is tucked away.');
      spawn(ctx);
      return;
    }
    stayT -= dt;
    if (round === 3 && !run && scurries < 3 && d < SPOOK && stayT <= 0) scurry(ctx);

    // heartbeat: faster when hotter; the glow throbs in size on each beat so it reads with sound off
    beatT -= dt; pulse = Math.max(0, pulse - dt * 3);
    if (beatT <= 0) {
      beatT = 1.4 - 1.1 * h; pulse = 1;
      try { DW.blip(70 + h * 50, 45, 0.12, 'sine', 0.05 + h * 0.06, 400); } catch (e) {}
    }
    setGlow(h, pulse);

    const left = LIMIT - ctx.elapsed;
    if (left <= 0) { ended = true; setGlow(0, 0); ctx.finish(); return; }
    const what = round === 3 ? (scurries >= 3 ? 'The baby dino is tired 💤' : 'Find the baby dino') : round === 2 ? 'Find the tucked-away egg' : 'Find the hidden egg';
    ctx.hud(`${round === 3 ? '🦖' : '🥚'} Round ${round}/${ROUNDS} · ${what}<br><b style="color:${heatColor(h)}">${wordFor(h)}</b>` +
      (left < 30 ? ` · <b style="color:#ff9c7a">${Math.ceil(left)}s left</b>` : ''));
  },

  teardown() {
    removeOverlay(GLOW);
    puffs = []; prize = null; target = null; run = null;
  },

  result(ctx) {
    const found = splits.length, done = found === ROUNDS, t = +ctx.elapsed.toFixed(1);
    const medal = !done ? null : t <= GOLD ? 'gold' : t <= SILVER ? 'silver' : 'bronze';
    return {
      score: done ? t : found, counts: done, medal,
      summary: done ? `Found both eggs and the baby dino` : `Found ${found} of ${ROUNDS} before time ran out`,
      goal: !done ? `Find all ${ROUNDS} within ${clock(LIMIT)}` : medal === 'gold' ? '' : medal === 'silver' ? `Gold: ${clock(GOLD)} or faster` : `Silver: ${clock(SILVER)} or faster`,
    };
  },

  format: s => (Number.isInteger(s) && s <= ROUNDS ? `${s}/${ROUNDS}` : clock(s)),
};

function dist(ctx) { const p = ctx.rig().position; return target ? Math.hypot(p.x - target.x, p.z - target.z) : Infinity; }

function setGlow(h, pulse) {
  const el = document.getElementById(GLOW); if (!el) return;
  if (h <= 0) { el.style.boxShadow = 'none'; return; }
  const size = 24 + h * 70 + pulse * (10 + h * 30), c = heatColor(h);
  el.style.boxShadow = `inset 0 0 ${size.toFixed(0)}px ${(size * 0.45).toFixed(0)}px ${c}`;
  el.style.opacity = (0.45 + h * 0.45 + pulse * 0.1).toFixed(2);
}
