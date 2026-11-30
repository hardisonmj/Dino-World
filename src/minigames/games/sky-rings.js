// Sky Rings (MIC-73): ride a pteranodon round a set course in the spirit of old-school Star Fox.
// Auto-forward flight; the stick turns and climbs/dives. Gold rings score and build a combo, blue rings boost,
// volcano geysers cost a heart. The course is a spline (COURSES below), so more courses can be added later.
import { borrowMount, stick, clamp, overlay, removeOverlay } from '../kit.js';

// Course control points: [x, z, height above the ground/sea there]. Loops the whole archipelago.
export const COURSES = {
  archipelago: [
    [0, 50, 7], [0, 22, 9], [4, -12, 11], [0, -50, 8], [-16, -74, 13], [0, -96, 16], [18, -80, 11],
    [44, -46, 7], [70, -16, 9], [86, 10, 12], [60, 32, 7], [28, 58, 8], [0, 84, 13], [-30, 62, 9],
    [-70, 26, 10], [-84, -8, 12], [-56, -26, 7], [-28, 6, 8], [-10, 34, 9],
  ],
};
const RINGS = 26, R = 3.4, SPEED = 15, BOOST = 25, TURN = 1.7, CLIMB = 7, LIMIT = 150, PAR = 110;
const GOLD = 6000, SILVER = 3500;
const INVERT_KEY = 'dinoworld_mg_invert';

let yaw0 = 0, curve = null, rings = [], geysers = [], s = null, borrow = null, chain = 0, best = 0, points = 0, hearts = 3, got = 0, missed = 0,
  boostT = 0, meter = 1, finished = false, crashed = false, hurtT = 0, offs = 0, invert = false, invBtn = null;

function buildCourse(ctx, pts) {
  const { DW, T } = ctx;
  const base = (x, z) => Math.max(DW.H(x, z), DW.SEA);
  curve = new T.CatmullRomCurve3(pts.map(([x, z, h]) => new T.Vector3(x, base(x, z) + h, z)), false, 'catmullrom', 0.5);
  const gold = new T.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffa922, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.2 });
  const blue = new T.MeshStandardMaterial({ color: 0x7fd8ff, emissive: 0x2aa8ff, emissiveIntensity: 1.1, roughness: 0.35 });
  const torus = new T.TorusGeometry(R, 0.28, 10, 36);
  rings = [];
  for (let i = 0; i < RINGS; i++) {
    const t = 0.03 + (i / (RINGS - 1)) * 0.95, c = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
    // small sideways / vertical offsets keep it interesting; never closer than 2.5 m to the ground
    const side = new T.Vector3(tan.z, 0, -tan.x).normalize();
    c.addScaledVector(side, Math.sin(i * 1.9) * 2.2); c.y += Math.cos(i * 1.3) * 1.5;
    c.y = Math.max(c.y, Math.max(DW.H(c.x, c.z), DW.SEA) + R + 1.2);
    const boost = i % 5 === 4;
    const m = new T.Mesh(torus, boost ? blue : gold);
    m.position.copy(c); m.lookAt(c.clone().add(tan));
    ctx.group.add(m);
    rings.push({ m, c, tan, boost, done: false, prev: null });
  }
  rings[rings.length - 1].finish = true;
  // a checkered banner on the finish ring
  const fin = rings[rings.length - 1].m;
  fin.material = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x88ff99, emissiveIntensity: 0.9 });
}

// Geysers on Volcano Island: erupt every few seconds. Flying through an active one costs a heart.
function buildGeysers(ctx) {
  const { DW, T } = ctx;
  geysers = [];
  const spots = [[-8, -82], [6, -88], [10, -72], [-12, -70]];
  for (const [x, z] of spots) {
    const y = Math.max(DW.H(x, z), DW.SEA);
    const col = new T.Mesh(new T.CylinderGeometry(1.2, 1.8, 28, 12, 1, true),
      new T.MeshBasicMaterial({ color: 0xffe2d2, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide }));
    col.position.set(x, y + 14, z);
    const vent = new T.Mesh(new T.CylinderGeometry(1.6, 2.2, 0.6, 10), new T.MeshStandardMaterial({ color: 0x4a3328, roughness: 1 }));
    vent.position.set(x, y + 0.2, z);
    ctx.group.add(col, vent);
    geysers.push({ x, z, y, col, phase: Math.random() * 6 });
  }
}

const mult = () => Math.min(4, 1 + chain * 0.25);

function setInvert(v) {
  invert = v;
  try { localStorage.setItem(INVERT_KEY, v ? '1' : '0'); } catch (e) {}
  if (invBtn) invBtn.textContent = v ? '⇅ INVERTED' : '⇅ NORMAL';
}

export default {
  actionLabel: 'BOOST',

  setup(ctx) {
    const { DW, T } = ctx;
    chain = best = points = got = missed = 0; hearts = 3; boostT = 0; meter = 1; finished = crashed = false; hurtT = 0; offs = 0;
    try { invert = localStorage.getItem(INVERT_KEY) === '1'; } catch (e) { invert = false; }
    yaw0 = DW.yaw;
    buildCourse(ctx, COURSES.archipelago);
    buildGeysers(ctx);

    // start a little behind the course start, already in the air, facing along it
    const p0 = curve.getPointAt(0), t0 = curve.getTangentAt(0).normalize();
    const start = p0.clone().addScaledVector(t0, -10);
    borrow = borrowMount(DW, d => d.userData.d.fly && !d.userData.baby, start.x, start.z, 0);
    const yaw = Math.atan2(-t0.x, -t0.z);
    s = { x: start.x, y: start.y, z: start.z, yaw };
    window.__mgNoMove = 1;
    place(ctx);

    // invert toggle (remembered on this device)
    invBtn = document.createElement('button');
    invBtn.className = 'mg-back'; invBtn.id = 'mgInvert';
    invBtn.style.cssText = 'position:fixed;z-index:44;right:calc(env(safe-area-inset-right) + 10px);top:calc(env(safe-area-inset-top) + 8px)';
    invBtn.addEventListener('click', () => setInvert(!invert));
    document.body.appendChild(invBtn); setInvert(invert);
    overlay('mgHurt', 'background:radial-gradient(ellipse at center,transparent 55%,#ff3b3b88);opacity:0;transition:opacity .2s');

    ctx.setAction('BOOST', true);
    ctx.hud('🪽 Fly through the rings! Stick turns · up/down climbs');
    ctx.group.userData.api = {
      get rings() { return rings.map(r => ({ c: [r.c.x, r.c.y, r.c.z], t: [r.tan.x, r.tan.y, r.tan.z], done: r.done, boost: r.boost })); },
      get got() { return got; }, get points() { return points; }, get hearts() { return hearts; }, get state() { return { ...s }; },
      get mounted() { return !!(borrow && borrow.ok); }, get invert() { return invert; },
      teleport(x, y, z, yaw) { s.x = x; s.y = y; s.z = z; if (yaw != null) s.yaw = yaw; rings.forEach(r => r.prev = null); place(ctx); },
      geysers: () => geysers.map(g => [g.x, g.z]),
    };
  },

  action() { if (meter >= 1 / 3 && boostT <= 0) { meter -= 1 / 3; boostT = 1.5; } },

  update(dt, ctx) {
    if (!s || finished) return;
    const { DW, T } = ctx;
    const st = stick(DW), up = invert ? st.z : -st.z;

    // steer: turn, climb/dive, always forward
    s.yaw -= st.x * TURN * dt;
    boostT -= dt; meter = Math.min(1, meter + dt * 0.12); hurtT -= dt;
    const sp = boostT > 0 ? BOOST : SPEED;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    s.x += fx * sp * dt; s.z += fz * sp * dt;
    const floor = Math.max(DW.H(s.x, s.z), DW.SEA) + 1.6;
    s.y = clamp(s.y + up * CLIMB * dt, floor, 42);

    // soft pull back toward the course if you wander far off it
    const near = nearestOnCourse(T);
    if (near.d > 34) {
      const want = Math.atan2(-(near.p.x - s.x), -(near.p.z - s.z));
      let d = want - s.yaw; d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      s.yaw += d * Math.min(1, dt * 0.9);
      if (!offs) DW.toast('↩️ Head back to the rings!'); offs = 3;
    }
    offs = Math.max(0, offs - dt);
    s.x = clamp(s.x, -112, 112); s.z = clamp(s.z, -112, 112);
    place(ctx);

    // rings: scored when you cross the ring's plane inside it
    const pos = new T.Vector3(s.x, s.y, s.z);
    for (const r of rings) {
      if (r.done) continue;
      const rel = pos.clone().sub(r.c), along = rel.dot(r.tan);
      if (rel.length() > 30) { r.prev = null; continue; }
      if (r.prev != null && r.prev < 0 && along >= 0) {
        const lateral = rel.clone().addScaledVector(r.tan, -along).length();
        r.done = true;
        if (lateral <= R) {
          got++; chain++; best = Math.max(best, chain);
          const gain = Math.round((r.boost ? 50 : 100) * mult());
          points += gain;
          if (r.boost) { boostT = Math.max(boostT, 2); ctx.chime('go'); } else ctx.chime('good');
          r.m.material = r.m.material.clone(); r.m.material.opacity = 0.25; r.m.material.transparent = true;
        } else { missed++; chain = 0; ctx.chime('bad'); r.m.visible = false; }
        if (r.finish) { finished = true; ctx.finish(); return; }
      }
      r.prev = along;
    }

    // geysers
    for (const g of geysers) {
      const on = ((DW.time + g.phase) % 5) < 2;
      g.col.visible = on; g.col.scale.y = on ? 1 : 0.01;
      if (on && hurtT <= 0 && Math.hypot(s.x - g.x, s.z - g.z) < 2.4 && s.y < g.y + 28) {
        hearts--; hurtT = 1.5; chain = 0; ctx.chime('bad');
        const el = document.getElementById('mgHurt'); if (el) { el.style.opacity = 1; setTimeout(() => { el.style.opacity = 0; }, 350); }
        if (hearts <= 0) { crashed = true; finished = true; ctx.finish(); return; }
      }
    }

    const left = LIMIT - ctx.elapsed;
    if (left <= 0) { finished = true; ctx.finish(); return; }
    const bar = '▰'.repeat(Math.floor(meter * 3)) + '▱'.repeat(3 - Math.floor(meter * 3));
    ctx.hud(`⭐ ${points} · ×${mult().toFixed(2)} · ${'❤️'.repeat(hearts)}${'🤍'.repeat(3 - hearts)}<br>💍 ${got}/${RINGS} · boost ${bar}` +
      (left < 20 ? ` · <b style="color:#ff9c7a">${Math.ceil(left)}s</b>` : ''));
  },

  teardown(ctx) {
    window.__mgNoMove = 0;
    if (borrow) borrow.giveBack();
    if (ctx && s) ctx.DW.yaw = yaw0; // Explore camera faces where it did before the round
    borrow = null; s = null; rings = []; geysers = []; curve = null;
    if (invBtn) invBtn.remove(); invBtn = null;
    removeOverlay('mgHurt');
  },

  result(ctx) {
    const done = !crashed && rings.length && rings[rings.length - 1].done;
    const bonus = done ? Math.max(0, Math.round((PAR - ctx.elapsed) * 10)) : 0;
    const score = points + bonus;
    const medal = !done ? null : score >= GOLD ? 'gold' : score >= SILVER ? 'silver' : 'bronze';
    return {
      score, counts: !!done, medal,
      headline: crashed ? 'OUT OF HEARTS' : undefined,
      summary: `${got} of ${RINGS} rings · best chain ${best}` + (bonus ? ` · time bonus +${bonus}` : ''),
      goal: !done ? 'Reach the finish ring with at least one heart' : medal === 'gold' ? '' : medal === 'silver' ? `Gold: ${GOLD} points` : `Silver: ${SILVER} points`,
    };
  },

  format: s => `${s} pts`,
};

// Put the pteranodon (and the rider on it) where the flight says, and keep the camera behind.
function place(ctx) {
  const { DW } = ctx, m = DW.mounted;
  DW.yaw = s.yaw;
  if (!m) { DW.pl.position.set(s.x, s.y, s.z); return; }
  const seat = DW.pl.position.y - m.position.y;
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  m.position.set(s.x, s.y, s.z);
  m.rotation.y = Math.atan2(fx, fz) - Math.PI / 2;
  DW.pl.position.set(s.x, s.y + (seat > 0 && seat < 6 ? seat : 1.6), s.z);
  DW.pl.rotation.y = m.rotation.y + Math.PI / 2;
}

function nearestOnCourse(T) {
  let best = { d: Infinity, p: null };
  for (let i = 0; i <= 60; i++) {
    const p = curve.getPointAt(i / 60), d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d < best.d) best = { d, p };
  }
  return best;
}

