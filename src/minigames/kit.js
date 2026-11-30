// Shared helpers for the Mini Games Pack (MIC-71 Triceratops Rally, MIC-72 Egg Hunt, MIC-73 Sky Rings).
// Everything here goes through window.DW; nothing reaches into the main game closure.

export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const clock = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };

// Mini games happen on the wild islands only: never on the player's own Home Island (MIC-84 marks it `home`).
export const wildIslands = DW => DW.isl.filter(i => !i.home);

// Which wild island a point is on (or nearest to). Returns an index into wildIslands(DW).
export function islandAt(DW, x, z) {
  let best = 0, bd = Infinity;
  wildIslands(DW).forEach((i, k) => { const d = Math.hypot(x - i.x, z - i.z) - i.r; if (d < bd) { bd = d; best = k; } });
  return best;
}

// A random clear spot on dry land on a wild island. opts: { island (index into wildIslands), rMin, rMax, away:[x,z], minDist, r }
export function clearSpot(DW, opts = {}) {
  const { rMin = 0.1, rMax = 0.8, minDist = 0, r = 1 } = opts;
  for (let t = 0; t < 400; t++) {
    const i = opts.island != null ? wildIslands(DW)[opts.island] : pickIsland(DW);
    const a = Math.random() * Math.PI * 2, d = i.r * rand(rMin, rMax);
    const x = i.x + Math.cos(a) * d, z = i.z + Math.sin(a) * d;
    if (!DW.clear(x, z, r)) continue;
    if (opts.away && Math.hypot(x - opts.away[0], z - opts.away[1]) < minDist) continue;
    return [x, z];
  }
  return null;
}
// Bigger islands get picked more often (by area).
function pickIsland(DW) {
  const wild = wildIslands(DW), w = wild.map(i => i.r * i.r), tot = w.reduce((a, b) => a + b, 0);
  let k = Math.random() * tot;
  for (let n = 0; n < w.length; n++) { k -= w[n]; if (k <= 0) return wild[n]; }
  return wild[0];
}

// A glowing totem: wooden pole, spinning gem, tall light beam you can spot from far away.
export function makeTotem(T, x, y, z, color = 0xffd36b) {
  const g = new T.Group(); g.position.set(x, y, z);
  const wood = new T.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.9 });
  const pole = new T.Mesh(new T.CylinderGeometry(0.28, 0.36, 2.6, 8), wood); pole.position.y = 1.3; pole.castShadow = true;
  const gem = new T.Mesh(new T.OctahedronGeometry(0.62),
    new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2, roughness: 0.3 }));
  gem.position.y = 3.25;
  const beam = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 46, 12, 1, true),
    new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }));
  beam.position.y = 23;
  g.add(pole, gem, beam);
  g.userData = { gem, beam };
  return g;
}

// Put the player on a real world dino for the round, and put that dino back exactly afterwards.
// pick(d) chooses which dino. Returns the dino or null.
export function borrowMount(DW, pick, x, z, rotY = 0) {
  const d = DW.dinos.find(pick);
  if (!d) return null;
  const u = d.userData;
  const back = { x: d.position.x, y: d.position.y, z: d.position.z, ry: d.rotation.y, st: u.st, t: u.t, hx: u.hx, hz: u.hz, isl: u.isl };
  if (DW.mounted) DW.dismount();
  if (u.d.fly) u.st = 'perch';
  d.position.set(x, DW.H(x, z), z); d.rotation.y = rotY;
  DW.pl.position.set(x + 1.5, DW.H(x + 1.5, z) + 0.1, z);
  DW.mount();
  return {
    dino: d,
    ok: DW.mounted === d,
    giveBack() {
      if (DW.mounted === d) DW.dismount();
      d.position.set(back.x, back.y, back.z); d.rotation.y = back.ry;
      Object.assign(u, { st: back.st, t: back.t, hx: back.hx, hz: back.hz, isl: back.isl });
      u.wy = undefined; u.rv = 0;
    },
  };
}

// Load a dinosaur model once per session (the browser cache makes this quick; the main game already fetched it).
const modelCache = {};
export function loadModel(url) {
  if (!modelCache[url]) {
    modelCache[url] = import('../../vendor/three/examples/jsm/loaders/GLTFLoader.js')
      .then(m => new m.GLTFLoader().loadAsync(url)).catch(e => { console.warn('model', url, e); return null; });
  }
  return modelCache[url];
}
// A copy of a loaded model, scaled to `len` metres long, feet on the ground, optionally tinted.
export function modelCopy(T, gltf, len, tint) {
  const m = gltf.scene.clone(true);
  m.rotation.y = Math.PI / 2;
  const b0 = new T.Box3().setFromObject(m), sz = b0.getSize(new T.Vector3());
  m.scale.setScalar(len / (Math.max(sz.x, sz.y, sz.z) || 1));
  m.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.material = (Array.isArray(o.material) ? o.material : [o.material]).map(x => {
        const c = x.clone(); if (tint != null && c.color) c.color.lerp(new T.Color(tint), 0.35); return c;
      });
      if (o.material.length === 1) o.material = o.material[0];
    }
  });
  const b = new T.Box3().setFromObject(m); m.position.y -= b.min.y;
  const g = new T.Group(); g.add(m); g.userData.height = b.max.y - b.min.y;
  return g;
}

// Stick + keyboard, -1..1 on each axis. z < 0 is "up / forward".
export function stick(DW) {
  const k = DW.keys || {}, IN = DW.IN || { x: 0, z: 0 };
  return {
    x: clamp(IN.x + (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0), -1, 1),
    z: clamp(IN.z + (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0), -1, 1),
  };
}

// A full-screen overlay element that is removed when the round ends.
export function overlay(id, css) {
  let el = document.getElementById(id);
  if (!el) { el = document.createElement('div'); el.id = id; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:43;' + (css || '');
  return el;
}
export function removeOverlay(id) { const el = document.getElementById(id); if (el) el.remove(); }
