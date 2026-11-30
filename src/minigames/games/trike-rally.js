// Triceratops Rally (MIC-71): you and 5 villager riders start on triceratops at the same line.
// Every island has a glowing totem. Touch all of them, in any order; first rider to touch them all wins.
// Floating log bridges link the main island to each outer island: riding along them is fast, swimming is slow.
import { borrowMount, makeTotem, clearSpot, wildIslands, loadModel, modelCopy, rand, clamp, clock } from '../kit.js';

const RIVALS = [
  { name: 'Marta', color: 0xe46a5a }, { name: 'Wren', color: 0x5aa0e4 }, { name: 'Hazel', color: 0x9b6ad6 },
  { name: 'Bram', color: 0x5fc27a }, { name: 'Tilly', color: 0xf0a142 },
];
const ME = 0xffd36b, TOUCH = 3.2, LIMIT = 330;
const NPC_SPEED = 6.3, WATER_K = 0.5, LOG_K = 1.9, CHARGE_K = 1.7, CHARGE_T = 2, CHARGE_CD = 6;

let totems = [], bridges = [], riders = [], mine = [], borrow = null, last = null, chargeT = 0, chargeCd = 0,
  finishOrder = [], myPlace = 0, ended = false, trikeModel = null;

// ---------- course ----------
function layout(ctx) {
  const { DW, T, group } = ctx;
  totems = [];
  const wild = wildIslands(DW);
  wild.forEach((isl, k) => {
    const away = k === 0 ? [0, 14] : null;
    const at = clearSpot(DW, { island: k, rMin: k === 0 ? 0.35 : 0.1, rMax: k === 0 ? 0.75 : 0.55, away, minDist: away ? 22 : 0, r: 1.6 }) || [isl.x, isl.z];
    const t = makeTotem(T, at[0], DW.H(at[0], at[1]), at[1], 0xffffff);
    t.userData.isl = k; t.userData.name = isl.n;
    group.add(t); totems.push(t);
  });
  // log bridges from the main island to each outer island
  bridges = [];
  const main = wild[0];
  const logMat = new T.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.95 });
  const logGeo = new T.CylinderGeometry(0.35, 0.35, 3.4, 8);
  wild.forEach((isl, k) => {
    if (k === 0) return;
    const dx = isl.x - main.x, dz = isl.z - main.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const a = [main.x + ux * main.r * 0.86, main.z + uz * main.r * 0.86], b = [isl.x - ux * isl.r * 0.8, isl.z - uz * isl.r * 0.8];
    bridges.push({ k, a, b, ux, uz });
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= len; s += 1.1) {
      const x = a[0] + ux * s, z = a[1] + uz * s;
      if (DW.H(x, z) > DW.SEA - 0.05) continue; // logs only where there is water
      const m = new T.Mesh(logGeo, logMat);
      m.rotation.z = Math.PI / 2; m.rotation.y = -Math.atan2(uz, ux) + Math.PI / 2;
      m.position.set(x, DW.SEA + 0.08, z); m.receiveShadow = true;
      group.add(m);
    }
  });
}

// is (x,z) on a log bridge (and in the water)?
function onLogs(DW, x, z) {
  if (DW.H(x, z) > DW.SEA - 0.05) return false;
  for (const b of bridges) {
    const px = x - b.a[0], pz = z - b.a[1], L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    const along = px * b.ux + pz * b.uz, side = Math.abs(px * b.uz - pz * b.ux);
    if (along > -2 && along < L + 2 && side < 2.6) return true;
  }
  return false;
}

// ---------- pathfinding: A* on a 2 m grid over the whole map ----------
// Land is cheap, open water costs more, logs are nearly as good as land; trees, rocks and houses are walls.
const CELL = 2, MIN = -114, N = 115;
let grid = null;
const cellOf = v => clamp(Math.floor((v - MIN) / CELL), 0, N - 1);
const centre = c => MIN + c * CELL + CELL / 2;
function buildGrid(DW) {
  grid = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = centre(i), z = centre(j), h = DW.H(x, z);
    let c;
    if (h > 0.5) c = DW.clear(x, z, 0.9) ? 1 : 0;           // 0 = blocked
    else if (h > DW.SEA - 0.35) c = 1.3;                     // shore / shallows
    else c = onLogs(DW, x, z) ? 1.15 : 2.6;                  // logs vs swimming
    if (h < -2.6) c = Math.max(c, 3.2);                       // open sea far from any island
    grid[j * N + i] = c;
  }
}
function nearestOpen(i, j) {
  if (grid[j * N + i]) return [i, j];
  for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < N && b < N && grid[b * N + a]) return [a, b];
  }
  return [i, j];
}
function astar(x0, z0, x1, z1) {
  const [si, sj] = nearestOpen(cellOf(x0), cellOf(z0)), [ti, tj] = nearestOpen(cellOf(x1), cellOf(z1));
  const S = sj * N + si, G = tj * N + ti;
  const g = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
  const heap = [], push = (k, f) => { heap.push([f, k]); let n = heap.length - 1; while (n) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return top[1]; };
  const hf = k => Math.hypot((k % N) - ti, Math.floor(k / N) - tj);
  g[S] = 0; push(S, hf(S));
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (heap.length) {
    const k = pop(); if (closed[k]) continue; closed[k] = 1;
    if (k === G) break;
    const i = k % N, j = (k - i) / N;
    for (const [di, dj, w] of D) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const n = b * N + a, c = grid[n]; if (!c || closed[n]) continue;
      if (di && dj && (!grid[j * N + a] || !grid[b * N + i])) continue; // no cutting corners
      const ng = g[k] + w * (c + grid[k]) / 2;
      if (ng < g[n]) { g[n] = ng; from[n] = k; push(n, ng + hf(n)); }
    }
  }
  if (from[G] < 0 && G !== S) return { pts: [[x1, z1]], cost: Math.hypot(x1 - x0, z1 - z0) * 3 };
  const cells = []; for (let k = G; k !== -1 && k !== S; k = from[k]) cells.push(k);
  cells.reverse();
  // keep every other cell: smooth enough to follow, still hugs corners
  const pts = cells.filter((_, n) => n % 2 === 1 || n === cells.length - 1).map(k => [centre(k % N), centre(Math.floor(k / N))]);
  pts.push([x1, z1]);
  return { pts, cost: g[G] * CELL };
}

function route(DW, x, z, t) { return astar(x, z, t.position.x, t.position.z).pts; }

// ---------- rivals ----------
function riderFigure(T, color) {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color, roughness: 0.7 });
  const body = new T.Mesh(new T.CapsuleGeometry(0.32, 0.6, 4, 8), m); body.position.y = 0.6;
  const head = new T.Mesh(new T.SphereGeometry(0.26, 10, 8), new T.MeshStandardMaterial({ color: 0xf1c9a0, roughness: 0.8 })); head.position.y = 1.3;
  const flag = new T.Mesh(new T.PlaneGeometry(0.7, 0.45), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
  flag.position.set(-0.3, 2.2, 0); const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.6, 5), new T.MeshStandardMaterial({ color: 0x444444 }));
  pole.position.set(-0.6, 1.7, 0);
  g.add(body, head, flag, pole);
  return g;
}
function placeholderTrike(T, color) {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color: 0x64b9d8, roughness: 0.8 });
  const body = new T.Mesh(new T.SphereGeometry(1, 12, 9), m); body.scale.set(1.9, 1.05, 1.1); body.position.y = 1.3;
  const head = new T.Mesh(new T.SphereGeometry(0.7, 10, 8), m); head.position.set(2, 1.4, 0);
  const frill = new T.Mesh(new T.CircleGeometry(1, 14), new T.MeshStandardMaterial({ color, side: T.DoubleSide })); frill.position.set(1.6, 1.9, 0); frill.rotation.y = Math.PI / 2;
  g.add(body, head, frill); g.userData.height = 2.3;
  return g;
}
function dressRival(ctx, r) {
  const { T } = ctx;
  if (r.mount) r.g.remove(r.mount);
  r.mount = trikeModel ? modelCopy(T, trikeModel, 6.2, r.color) : placeholderTrike(T, r.color);
  r.g.add(r.mount);
  r.fig.position.y = (r.mount.userData.height || 2.3) * 0.72;
}

function makeRivals(ctx, startZ) {
  const { DW, T, group } = ctx;
  // line up to the player's right on clear ground (away from the houses)
  const slots = [];
  for (let x = 4; slots.length < RIVALS.length && x < 30; x += 0.5) {
    const z = startZ + 1.5;
    if (DW.clear(x, z, 1.6) && (!slots.length || x - slots[slots.length - 1][0] >= 3.6)) slots.push([x, z]);
  }
  while (slots.length < RIVALS.length) slots.push([4 + slots.length * 3.6, startZ + 1.5]);
  riders = RIVALS.map((d, i) => {
    const [x, z] = slots[i];
    const g = new T.Group(); g.position.set(x, DW.H(x, z), z); g.rotation.y = Math.PI / 2; // facing north (−z)
    const fig = riderFigure(T, d.color); g.add(fig);
    group.add(g);
    const r = { ...d, g, fig, mount: null, visited: new Set(), path: [], target: null, skill: rand(0.94, 1.05), push: null,
      slowT: 0, stuck: { x, z, t: 3 }, wanderT: 0, wander: 0, done: false, time: 0 };
    dressRival(ctx, r);
    return r;
  });
}

function pickTarget(DW, r) {
  const left = totems.filter(t => !r.visited.has(t));
  if (!left.length) { r.target = null; r.path = []; return; }
  const p = r.g.position;
  // greedy nearest-unvisited (by route length), with a little randomness
  const scored = left.map(t => ({ t, a: astar(p.x, p.z, t.position.x, t.position.z) })).sort((a, b) => a.a.cost - b.a.cost);
  const pick = scored.length > 1 && Math.random() < 0.22 ? scored[1] : scored[0];
  r.target = pick.t; r.path = pick.a.pts;
}
function pathLen(from, pts) { let d = 0, a = from; for (const b of pts) { d += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; } return d; }

// One AI step for a rival. Also used by the headless test to run whole races quickly.
function stepRival(ctx, r, dt, elapsed) {
  const { DW } = ctx, p = r.g.position;
  if (r.done) return;
  if (!r.target) pickTarget(DW, r);
  if (!r.target) return;
  if (!r.path.length) r.path = route(DW, p.x, p.z, r.target);
  const wp = r.path[0], dx = wp[0] - p.x, dz = wp[1] - p.z, d = Math.hypot(dx, dz);

  // speed: skill, rubber band (±10% vs the player), water, logs, bumps
  const myProg = progressOf(null), theirs = progressOf(r);
  const band = clamp(1 + (myProg - theirs) / 4000, 0.9, 1.1);
  const wet = DW.H(p.x, p.z) < DW.SEA - 0.35;
  let sp = NPC_SPEED * r.skill * band * (wet ? (onLogs(DW, p.x, p.z) ? WATER_K * LOG_K : WATER_K) : 1);
  if (r.slowT > 0) { r.slowT -= dt; sp *= 0.5; }

  let hx = dx / (d || 1), hz = dz / (d || 1);
  if (r.wanderT > 0) { r.wanderT -= dt; hx = Math.sin(r.wander); hz = Math.cos(r.wander); }
  // steer round trees, rocks and buildings (try angles either side of straight ahead)
  const look = 1.5;
  if (blocked(DW, p.x + hx * look, p.z + hz * look)) {
    for (const a of [0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2]) {
      const c = Math.cos(a), s = Math.sin(a), nx = hx * c - hz * s, nz = hx * s + hz * c;
      if (!blocked(DW, p.x + nx * look, p.z + nz * look)) { hx = nx; hz = nz; break; }
    }
  }
  const step = Math.min(sp * dt, d + 0.01);
  p.x += hx * step; p.z += hz * step;
  if (r.push) { p.x += r.push.x * dt; p.z += r.push.z * dt; r.push.t -= dt; if (r.push.t <= 0) r.push = null; }
  p.x = clamp(p.x, -112, 112); p.z = clamp(p.z, -112, 112);
  p.y = Math.max(DW.H(p.x, p.z), DW.SEA - 0.9);
  r.g.rotation.y = Math.atan2(hx, hz) - Math.PI / 2;

  if (d < (r.path.length > 1 ? 2.2 : 1.2)) r.path.shift();
  // touched its totem?
  if (Math.hypot(p.x - r.target.position.x, p.z - r.target.position.z) < TOUCH) {
    r.visited.add(r.target); r.target = null; r.path = [];
    if (r.visited.size === totems.length) { r.done = true; r.time = elapsed; finishOrder.push(r.name); }
  }
  // stuck? (moved under 1 m in 3 s) → wander a moment, then re-plan
  r.stuck.t -= dt;
  if (r.stuck.t <= 0) {
    if (Math.hypot(p.x - r.stuck.x, p.z - r.stuck.z) < 1) { r.wanderT = 1.4; r.wander = Math.random() * Math.PI * 2; r.path = []; r.stuckCount = (r.stuckCount || 0) + 1; (r.stuckAt = r.stuckAt || []).push([+p.x.toFixed(1), +p.z.toFixed(1), r.path[0] ? r.path[0].map(v => +v.toFixed(1)) : null]); }
    r.stuck = { x: p.x, z: p.z, t: 3 };
  }
}
function blocked(DW, x, z) { return DW.H(x, z) > 0.5 && !DW.clear(x, z, 0.7); }

// progress: 1000 per totem, minus distance to the next one. null = the player.
function progressOf(r) {
  if (r) {
    if (r.done) return 1e6 - r.time;
    const p = r.g.position, t = r.target;
    return r.visited.size * 1000 - (t ? Math.min(999, pathLen([p.x, p.z], r.path.length ? r.path : [[t.position.x, t.position.z]])) : 0);
  }
  const p = me(), left = totems.filter(t => !mine.includes(t));
  if (!left.length) return 1e6 - (myFinish || 0);
  const nd = Math.min(...left.map(t => Math.hypot(t.position.x - p.x, t.position.z - p.z)));
  return mine.length * 1000 - Math.min(999, nd);
}
let myFinish = 0, ctxRef = null;
const me = () => (ctxRef ? ctxRef.rig().position : { x: 0, z: 0 });

function place1() {
  const all = [{ me: true, v: progressOf(null) }, ...riders.map(r => ({ me: false, v: progressOf(r) }))].sort((a, b) => b.v - a.v);
  return all.findIndex(a => a.me) + 1;
}
const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

export default {
  actionLabel: 'CHARGE',

  setup(ctx) {
    const { DW } = ctx;
    ctxRef = ctx; mine = []; finishOrder = []; myPlace = 0; myFinish = 0; ended = false; chargeT = 0; chargeCd = 0; last = null;
    layout(ctx);
    buildGrid(DW);
    let sz = 14; for (let z = 14; z < 30; z++) if (DW.H(0, z) > 0.7) { sz = z; break; }
    borrow = borrowMount(DW, d => d.userData.n === 'Trike' && !d.userData.baby, 0, sz, Math.PI / 2);
    makeRivals(ctx, sz);
    loadModel('./assets/models/triceratops.glb').then(g => { if (!g || !riders.length) return; trikeModel = g; riders.forEach(r => dressRival(ctx, r)); });
    if (!borrow || !borrow.ok) DW.toast('No triceratops nearby, so you race on foot this time!');
    ctx.setAction('CHARGE', true);
    ctx.hud(`🦏 Touch the totem on all ${totems.length} islands!`);
    ctx.group.userData.api = {
      get totems() { return totems.map(t => [t.position.x, t.position.z]); },
      get mine() { return mine.length; }, get place() { return place1(); },
      get riders() { return riders.map(r => ({ name: r.name, n: r.visited.size, done: r.done, x: r.g.position.x, z: r.g.position.z, stuck: r.stuckCount || 0, stuckAt: r.stuckAt || [] })); },
      get mounted() { return !!(borrow && borrow.ok && DW.mounted === borrow.dino); },
      onLogs: (x, z) => onLogs(DW, x, z),
      // headless: run the rivals' AI for `secs` seconds of race time in fixed steps
      sim(secs, step = 0.1) { let t = 0; while (t < secs && riders.some(r => !r.done)) { riders.forEach(r => stepRival(ctx, r, step, t)); t += step; } return t; },
      charge: () => this.action(ctx),
    };
  },

  action(ctx) {
    if (chargeCd > 0 || ended) return;
    chargeT = CHARGE_T; chargeCd = CHARGE_CD; ctx.chime('go');
  },

  update(dt, ctx) {
    if (ended) return;
    const { DW } = ctx, rig = ctx.rig(), p = rig.position;

    // the player's speed-ups: logs and CHARGE scale up how far the main game moved you this frame
    if (last) {
      const mx = p.x - last.x, mz = p.z - last.z, moved = Math.hypot(mx, mz);
      if (moved > 0 && moved < 3) {
        let k = 1;
        if (onLogs(DW, p.x, p.z)) k *= DW.mounted ? 1 / 0.42 * 0.95 : 1.6;
        if (chargeT > 0) k *= CHARGE_K;
        if (k !== 1) {
          p.x += mx * (k - 1); p.z += mz * (k - 1);
          if (rig !== DW.pl) { DW.pl.position.x += mx * (k - 1); DW.pl.position.z += mz * (k - 1); }
        }
      }
    }
    chargeT -= dt; chargeCd -= dt;
    ctx.setAction(chargeCd > 0 ? `CHARGE ${Math.ceil(chargeCd)}` : 'CHARGE', chargeCd <= 0);

    // rivals
    riders.forEach(r => stepRival(ctx, r, dt, ctx.elapsed));
    // bumps: charging knocks rivals aside; otherwise riders just don't overlap
    for (const r of riders) {
      const q = r.g.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01;
      if (d < 3.2) {
        if (chargeT > 0 && !r.push) { r.push = { x: dx / d * 9, z: dz / d * 9, t: 0.35 }; r.slowT = 1; ctx.chime('tick'); }
        else { q.x += dx / d * (3.2 - d) * 0.5; q.z += dz / d * (3.2 - d) * 0.5; }
      }
    }
    last = { x: p.x, z: p.z };

    // my totems
    const reach = TOUCH + (DW.mounted ? 1 : 0);
    let near = null, nd = Infinity;
    for (const t of totems) {
      t.userData.gem.rotation.y += dt * 2;
      if (mine.includes(t)) continue;
      const d = Math.hypot(p.x - t.position.x, p.z - t.position.z);
      if (d < reach) {
        mine.push(t);
        t.userData.gem.material.color.set(ME); t.userData.gem.material.emissive.set(ME); t.userData.beam.material.color.set(ME);
        ctx.chime('good');
        if (mine.length === totems.length) {
          myFinish = ctx.elapsed; myPlace = finishOrder.length + 1; ended = true; ctx.finish(); return;
        }
        DW.toast(`✅ ${t.userData.name}! ${totems.length - mine.length} to go`);
        continue;
      }
      if (d < nd) { nd = d; near = t; }
    }

    const left = LIMIT - ctx.elapsed;
    if (left <= 0) { ended = true; ctx.finish(); return; }
    const pl = finishOrder.length >= RIVALS.length ? RIVALS.length + 1 : place1();
    ctx.hud(`🏁 <b>${ord(pl)}</b> of 6 · 🗿 ${mine.length}/${totems.length}` +
      (near ? ` · ${near.userData.name.split(' ')[0]} ${Math.round(nd)} m ${ctx.arrowTo(near.position.x, near.position.z)}` : '') +
      (chargeT > 0 ? ' · <b style="color:#ffd36b">CHARGE!</b>' : '') + (left < 30 ? ` · <b style="color:#ff9c7a">${Math.ceil(left)}s</b>` : ''));
  },

  teardown() {
    if (borrow) borrow.giveBack();
    borrow = null; riders = []; totems = []; bridges = []; mine = []; last = null; ctxRef = null; grid = null;
  },

  result(ctx) {
    const done = mine.length === totems.length && totems.length > 0;
    const place = done ? myPlace : 0;
    const medal = !done ? null : place === 1 ? 'gold' : place <= 3 ? 'silver' : 'bronze';
    return {
      // lower is better: place first, then time breaks ties between runs with the same place
      score: done ? place * 1000 + Math.min(999, Math.round(ctx.elapsed)) : 9000 + (totems.length - mine.length),
      counts: done, medal,
      summary: done ? `Finished ${ord(place)} in ${clock(ctx.elapsed)}` + (finishOrder.length ? ` · ahead of you: ${finishOrder.slice(0, place - 1).join(', ') || 'nobody'}` : '')
        : `${mine.length} of ${totems.length} totems before time ran out`,
      goal: !done ? 'Touch every island’s totem' : place === 1 ? '' : place <= 3 ? 'Gold: finish 1st' : 'Silver: finish in the top 3',
    };
  },

  lowerIsBetter: true,
  format: s => (s >= 9000 ? 'DNF' : `${ord(Math.floor(s / 1000))} · ${clock(s % 1000)}`),
};

