/* World: everything the squirrel can touch, as one smooth signed distance field.
   The same field shapes the visible bark, so what you see is exactly what you run on.
   No rendering code in here (it also runs in Node for the movement tests). */
(function (root) {
'use strict';
const SEED = 7;
const hash = (i, j, s) => { // -> 0..1
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s + SEED, 2147483629 ^ 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};
const rng = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// value noise, optionally repeating every `per` (and `perY`) cells
const noise = (x, y, s, per, perY = per) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10);
  const w = (n, p) => p ? ((n % p) + p) % p : n, i0 = w(i, per), i1 = w(i + 1, per), j0 = w(j, perY), j1 = w(j + 1, perY);
  const a = hash(i0, j0, s), b = hash(i1, j0, s), c = hash(i0, j1, s), d = hash(i1, j1, s);
  return a + (b - a) * U + (c - a) * V + (a - b - c + d) * U * V;
};

/* ---------- Tree prototypes ----------
   A limb is a polyline with a radius at each point: trunk, roots, branches, twigs. */
const TRUNK = 0, ROOT = 1, BRANCH = 2, TWIG = 3;
function limb(type, pts, k, parent) {
  const n = pts.length / 4;
  let len = 0, cx = 0, cy = 0, cz = 0, R = 0;
  for (let i = 0; i < n; i++) { cx += pts[i * 4] / n; cy += pts[i * 4 + 1] / n; cz += pts[i * 4 + 2] / n; }
  for (let i = 0; i < n; i++) {
    R = Math.max(R, Math.hypot(pts[i * 4] - cx, pts[i * 4 + 1] - cy, pts[i * 4 + 2] - cz) + pts[i * 4 + 3]);
    if (i) len += Math.hypot(pts[i * 4] - pts[i * 4 - 4], pts[i * 4 + 1] - pts[i * 4 - 3], pts[i * 4 + 2] - pts[i * 4 - 2]);
  }
  return { type, p: Float64Array.from(pts), n, k, len, cx, cy, cz, R, parent };
}
function along(L, t) { // point + radius + direction at 0..1
  const f = clamp(t, 0, 0.9999) * (L.n - 1), i = Math.floor(f), u = f - i, p = L.p, o = i * 4;
  const dx = p[o + 4] - p[o], dy = p[o + 5] - p[o + 1], dz = p[o + 6] - p[o + 2], l = Math.hypot(dx, dy, dz);
  return { x: p[o] + dx * u, y: p[o + 1] + dy * u, z: p[o + 2] + dz * u, r: lerp(p[o + 3], p[o + 7], u), dx: dx / l, dy: dy / l, dz: dz / l };
}
function grow(R, s, dir, len, r0, r1, segs, wander, lift) {
  const pts = [s.x, s.y, s.z, r0]; let { x, y, z } = s, [dx, dy, dz] = dir;
  for (let i = 1; i <= segs; i++) {
    dx += (R() - .5) * wander; dz += (R() - .5) * wander; dy += (R() - .5) * wander + lift / segs;
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    x += dx * len / segs; y += dy * len / segs; z += dz * len / segs;
    pts.push(x, y, z, lerp(r0, r1, Math.pow(i / segs, .85)));
  }
  return pts;
}
// Wide, climbable trees. 'oak': one massive trunk with long heavy limbs. 'maple': a short trunk that splits into a vase of stems.
function makeWide(id, oak) {
  const R = rng(5000 + id * 91), L = [], leaves = [], r0 = oak ? .58 + R() * .12 : .42 + R() * .06, H = oak ? 8 + R() * 1.5 : 3, segs = 12, tp = [];
  let x = 0, z = 0, vx = 0, vz = 0;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, y = -.3 + t * (H + .3);
    tp.push(x, y, z, r0 * (oak ? lerp(1, .16, Math.pow(t, 1.3)) : lerp(1, .5, t)) * (1 + .35 * Math.exp(-Math.max(y, 0) / .4)));
    vx = vx * .8 + (R() - .5) * (oak ? .2 : .04); vz = vz * .8 + (R() - .5) * (oak ? .2 : .04); if (i > 1) { x += vx; z += vz; }
  }
  const trunk = limb(TRUNK, tp, .55, -1); L.push(trunk);
  const roots = oak ? 7 : 5, ra = R() * 6.28, spread = r0 + .85;
  for (let i = 0; i < roots; i++) { const a = ra + (i + (R() - .5) * .5) / roots * 6.283, c = Math.cos(a), s = Math.sin(a), l = spread * (.85 + R() * .15);
    L.push(limb(ROOT, [c * r0 * .5, .45, s * r0 * .5, .2, c * r0 * 1.2, .14, s * r0 * 1.2, .15, c * lerp(r0, l, .6), .01, s * lerp(r0, l, .6), .09, c * l, -.1, s * l, .05], .2, 0)); }
  const leaf = (q, spread) => leaves.push({ x: q.x + (R() - .5) * spread, y: q.y + (R() - .3) * spread, z: q.z + (R() - .5) * spread, s: .64 * (.75 + R() * .5), a: R(), b: R(), c: R(), dx: q.dx, dy: q.dy, dz: q.dz });
  const side = (B, u, sd, lift, len, r1, r2, n, wander, type) => { // a limb growing sideways out of another
    const b = along(B, u), c = Math.cos(sd), s = Math.sin(sd), dx = b.dx * c - b.dz * s, dz = b.dx * s + b.dz * c, dy = b.dy * .5 + lift, l = Math.hypot(dx, dy, dz);
    const W = limb(type, grow(R, b, [dx / l, dy / l, dz / l], len, Math.min(b.r * .75, r1), r2, n, wander, .18), clamp(b.r * 1.5, .05, .22), L.indexOf(B)); L.push(W); return W; };
  const dress = (B, from, m) => { // twigs and leaves
    for (let j = 0; j < m; j++) { const W = side(B, lerp(from, .92, (j + R() * .6) / m), (j % 2 ? 1 : -1) * (.6 + R() * .5), (R() - .25) * .5, .8 + R() * .7, .04, .013, 4, .3, TWIG); for (let i = 0; i < 9; i++) leaf(along(W, lerp(.35, 1, (i + R()) / 9)), .5); }
    for (let i = 0; i < 6; i++) leaf(along(B, lerp(.65, 1, (i + R()) / 6)), .5); };
  const n = oak ? 9 : 5; let ang = R() * 6.28;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = oak ? lerp(1.7, H * .93, Math.pow(t, 1.15)) : lerp(1.5, 2.8, t), q = along(trunk, (y + .3) / (H + .3)); ang += 2.4 + (R() - .5) * .4;
    const el = oak ? lerp(.1, .8, t) + (R() - .5) * .15 : lerp(.45, 1.05, t) + (R() - .5) * .15, len = oak ? lerp(6.6, 2.4, t) * (.88 + R() * .24) : 5 + R() * 1.2, r = Math.min(q.r * .7, oak ? lerp(.27, .11, t) : .22);
    const B = limb(BRANCH, grow(R, q, [Math.cos(ang) * Math.cos(el), Math.sin(el), Math.sin(ang) * Math.cos(el)], len + q.r, r, .035, 12, oak ? .42 : .22, oak ? .1 : -.1), clamp(r * 1.8, .12, .4), 0); L.push(B);
    const m = Math.max(2, Math.round(len * (oak ? .75 : .65)));
    for (let j = 0; j < m; j++) { const u = lerp(.3, .84, (j + R() * .5) / m), S = side(B, u, (j % 2 ? 1 : -1) * (.65 + R() * .45), .1 + R() * .3, lerp(2.7, 1.3, u) * (.85 + R() * .3), .1, .022, 6, .3, BRANCH); dress(S, .4, 2); }
    dress(B, .8, 2);
  }
  if (oak) for (let i = 0; i < 8; i++) leaf(along(trunk, .9 + i * .013), .6);
  let ext = 0; for (const b of L) ext = Math.max(ext, Math.hypot(b.cx, b.cz) + b.R);
  return { id, pine: false, wide: oak ? 'oak' : 'maple', H, r0, skirt: spread + .15, limbs: L, leaves, ext };
}
function makeTree(id, pine) {
  const R = rng(1000 + id * 77), L = [], leaves = [];
  const H = pine ? 11 + R() * 3 : 8 + R() * 2.5, r0 = pine ? .24 + R() * .06 : .3 + R() * .1;
  const segs = 14, tp = []; let x = 0, z = 0, vx = 0, vz = 0;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, y = -.3 + t * (H + .3);
    tp.push(x, y, z, r0 * (pine ? lerp(1, .1, t) : lerp(1, .13, Math.pow(t, .9))) * (1 + .35 * Math.exp(-Math.max(y, 0) / .35)));
    const w = pine ? .03 : .13; vx += (R() - .5) * w; vz += (R() - .5) * w; vx *= .85; vz *= .85;
    if (i > 0) { x += vx; z += vz; }
  }
  const trunk = limb(TRUNK, tp, .45, -1); L.push(trunk);
  const roots = 4 + (R() * 3 | 0), ra = R() * 6.28;
  for (let i = 0; i < roots; i++) {
    const a = ra + (i + (R() - .5) * .5) / roots * 6.283, c = Math.cos(a), s = Math.sin(a), l = .75 + R() * .3;
    L.push(limb(ROOT, [c * .1, .3, s * .1, .13, c * r0 * 1.3, .1, s * r0 * 1.3, .1, c * lerp(r0, l, .6), .0, s * lerp(r0, l, .6), .065, c * l, -.09, s * l, .04], .16, 0));
  }
  const at = y => along(trunk, (y + .3) / (H + .3));
  const leaf = (q, size, spread) => leaves.push({ x: q.x + (R() - .5) * spread, y: q.y + (R() - .3) * spread, z: q.z + (R() - .5) * spread, s: size * (.75 + R() * .5), a: R(), b: R(), c: R(), dx: q.dx, dy: q.dy, dz: q.dz });
  let ang = R() * 6.28;
  if (pine) {
    for (let y = 1.5 + R() * .4; y < H - .5; y += .62 + R() * .25) {
      const t = y / H, m = 3 + (R() * 2 | 0); ang += .7;
      for (let j = 0; j < m; j++) {
        const a = ang + (j + (R() - .5) * .4) / m * 6.283, q = at(y + (R() - .5) * .25), el = lerp(-.04, .35, t) + (R() - .5) * .16;
        const len = lerp(2.9, .5, Math.pow(t, 1.1)) * (.8 + R() * .35), r = Math.min(q.r * .55, lerp(.065, .025, t));
        const B = limb(BRANCH, grow(R, q, [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], len + q.r, r, .014, 6, .16, .12), clamp(r * 2.2, .05, .16), 0);
        L.push(B);
        const c = Math.round(len * 4.5); for (let i = 0; i < c; i++) leaf(along(B, lerp(t < .25 ? .5 : .3, 1, (i + R()) / c)), .62, .12);
      }
    }
    for (let i = 0; i < 6; i++) leaf(along(trunk, .93 + i * .012), .6, .1);
  } else {
    const n = 12 + (R() * 4 | 0);
    for (let i = 0; i < n; i++) {
      const t = (i + R() * .5) / n, y = lerp(1.7, H * .94, t), q = at(y); ang += 2.4 + (R() - .5) * .5;
      const el = lerp(.12, .85, t) + (R() - .5) * .25, len = lerp(3.7, 1.3, t) * (.85 + R() * .3), r = Math.min(q.r * .62, lerp(.13, .05, t));
      const B = limb(BRANCH, grow(R, q, [Math.cos(ang) * Math.cos(el), Math.sin(el), Math.sin(ang) * Math.cos(el)], len + q.r, r, .024, 9, .24, .3), clamp(r * 1.9, .07, .24), 0), bi = L.length;
      L.push(B);
      const m = 2 + (R() * 2.4 | 0);
      for (let j = 0; j < m; j++) {
        const u = lerp(.4, .86, (j + R() * .6) / m), b = along(B, u), sd = (j % 2 ? 1 : -1) * (.6 + R() * .5);
        const c = Math.cos(sd), s = Math.sin(sd), dx = b.dx * c - b.dz * s, dz = b.dx * s + b.dz * c, dy = b.dy + (R() - .3) * .4, l = Math.hypot(dx, dy, dz);
        const W = limb(TWIG, grow(R, b, [dx / l, dy / l, dz / l], lerp(1.5, .7, u) * (.8 + R() * .4), Math.min(b.r * .7, .042), .013, 5, .3, .25), clamp(b.r * 1.3, .04, .1), bi);
        L.push(W);
        for (let i = 0; i < 12; i++) leaf(along(W, lerp(.35, 1, (i + R()) / 12)), .62, .45);
      }
      for (let i = 0; i < 10; i++) leaf(along(B, lerp(.62, 1, (i + R()) / 10)), .62, .5);
    }
    for (let i = 0; i < 8; i++) leaf(along(trunk, .9 + i * .013), .6, .5);
  }
  let ext = 0; for (const b of L) ext = Math.max(ext, Math.hypot(b.cx, b.cz) + b.R);
  return { id, pine, H, r0, skirt: 1.15, limbs: L, leaves, ext };
}
const PROTOS = []; for (let i = 0; i < 9; i++) PROTOS.push(makeTree(i, i >= 6));
const OAK = PROTOS.length; for (let i = 0; i < 2; i++) PROTOS.push(makeWide(PROTOS.length, true));
const MAPLE = PROTOS.length; for (let i = 0; i < 2; i++) PROTOS.push(makeWide(PROTOS.length, false));
const REACH = Math.max(...PROTOS.map(T => T.ext)) * 1.1 + .7;

/* ---------- Distance to one limb ---------- */
let bd, bx, by, bz, bs; // distance, gradient, position along the limb (0..n-1, can exceed n-1 past the tip)
function limbDist(B, x, y, z) {
  const p = B.p; bd = 1e9;
  for (let i = 0, o = 0; i < B.n - 1; i++, o += 4) {
    const ax = p[o], ay = p[o + 1], az = p[o + 2], ex = p[o + 4] - ax, ey = p[o + 5] - ay, ez = p[o + 6] - az;
    const raw = ((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / (ex * ex + ey * ey + ez * ez), t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const qx = x - ax - ex * t, qy = y - ay - ey * t, qz = z - az - ez * t, l = Math.sqrt(qx * qx + qy * qy + qz * qz) + 1e-9, d = l - p[o + 3] - (p[o + 7] - p[o + 3]) * t;
    if (d < bd) { bd = d; bx = qx / l; by = qy / l; bz = qz / l; bs = i + (i === B.n - 2 ? Math.max(raw, 0) : t); }
  }
}
/* ---------- One tree joined to what is already in `o` (the ground) ----------
   Cubic smooth-min: the join has continuous curvature, so running through it has no kink. */
const out = () => ({ d: 1e9, x: 0, y: 1, z: 0, near: 1e9, limb: null, s: 0, tree: null, own: 0, ground: 1 });
let only = null; // when set, just trunk, roots and these limbs exist (cats ignore what they don't climb)
function treeDist(T, x, y, z, o, want) {
  o.own = 0; o.ground = 1; o.near = o.d; o.limb = null;
  const Ls = T.limbs;
  for (let i = 0; i < Ls.length; i++) {
    const B = Ls[i]; if (only && B.type >= BRANCH && !only.has(B)) continue;
    const k = B.k, cx = x - B.cx, cy = y - B.cy, cz = z - B.cz, reach = o.d + k + B.R;
    if (reach < 0 || cx * cx + cy * cy + cz * cz > reach * reach) continue;
    limbDist(B, x, y, z);
    if (bd < o.near) { o.near = bd; o.limb = B; o.s = bs; }
    const h = Math.max(k - Math.abs(o.d - bd), 0) / k, e = h * h / 2, w = bd < o.d ? 1 - e : e;
    if (w === 0) continue;
    o.d = Math.min(o.d, bd) - h * h * h * k / 6;
    o.x += (bx - o.x) * w; o.y += (by - o.y) * w; o.z += (bz - o.z) * w;
    o.own = i === want ? w : o.own * (1 - w); o.ground *= 1 - w;
  }
}

/* ---------- Endless forest layout ---------- */
const CX = 7, CZ = 6.2, cache = new Map();
const glade = (x, z) => sstep(.81, .86, noise(x / 30, z / 30, 61)); // 1 inside a clearing
const spot = (i, j) => [(i + (j & 1) * .5) * CX + (hash(i, j, 2) - .5) * 1.8, j * CZ + (hash(i, j, 3) - .5) * 1.8];
const around = (j) => { const o = j & 1; return [[-1, 0], [1, 0], [o - 1, -1], [o, -1], [o - 1, 1], [o, 1]]; };
const wantsOak = (i, j) => { const [x, z] = spot(i, j), c = noise(x / 30, z / 30, 61); return hash(i, j, 9) < (c > .73 ? .2 : .05); }; // old oaks like the light at the edge of clearings
function isOak(i, j) { return wantsOak(i, j) && around(j).every(([a, b]) => !wantsOak(i + a, j + b) || hash(i + a, j + b, 10) > hash(i, j, 10)); }
function treeAt(i, j) {
  const key = (i + 30000) * 60001 + j + 30000; let t = cache.get(key);
  if (t === undefined) {
    const [x, z] = spot(i, j), oak = isOak(i, j); t = null;
    const crowded = () => around(j).some(([a, b]) => { if (!isOak(i + a, j + b)) return false; const s = spot(i + a, j + b); return hash(i, j, 11) < .55 || Math.hypot(s[0] - x, s[1] - z) < 5.9; });
    if (oak || (hash(i, j, 1) > .1 && glade(x, z) < .5 && !crowded())) {
      const a = hash(i, j, 4) * 6.283, v = hash(i, j, 6), pine = noise(x / 22, z / 22, 60) + (hash(i, j, 5) - .5) * .5 > .56, k = .88 + hash(i, j, 7) * .22;
      const T = PROTOS[oak ? OAK + (v * 2 | 0) : pine ? 6 + (v * 3 | 0) : hash(i, j, 12) < .3 ? MAPLE + (v * 2 | 0) : v * 6 | 0];
      t = { x, z, y: base(x, z), c: Math.cos(a), s: Math.sin(a), a, k, T, tint: hash(i, j, 8), flat: T.skirt * k + .24 };
    }
    cache.set(key, t);
  }
  return t;
}
const base = (x, z) => noise(x / 27, z / 27, 50) * 2.6 + noise(x / 9, z / 9, 51) * .35;
function eachTree(x, z, r, fn) {
  const j0 = Math.floor((z - r - 1) / CZ), j1 = Math.ceil((z + r + 1) / CZ);
  for (let j = j0; j <= j1; j++) { const o = (j & 1) * .5;
    for (let i = Math.floor((x - r - 1) / CX - o), e = Math.ceil((x + r + 1) / CX - o); i <= e; i++) { const t = treeAt(i, j); if (t) fn(t); } }
}
function height(x, z) { // ground is level right around each tree so the roots always sit flush
  let h = base(x, z);
  const j = Math.round(z / CZ);
  for (let b = j - 1; b <= j + 1; b++) { const i = Math.round(x / CX - (b & 1) * .5);
    for (let a = i - 1; a <= i + 1; a++) { const t = treeAt(a, b); if (!t) continue;
      const dx = x - t.x, dz = z - t.z, q = dx * dx + dz * dz; const m = t.flat; if (q < (m + .9) * (m + .9)) return lerp(t.y, h, sstep(m, m + .9, Math.sqrt(q))); } }
  return h;
}
/* ---------- The whole world ---------- */
const g = out(), w = out();
function field(x, y, z, o, limbs = null) { only = limbs; fieldAll(x, y, z, o); only = null; return o; }
function fieldAll(x, y, z, o) {
  const e = .04, h = height(x, z), hx = (height(x + e, z) - height(x - e, z)) / (2 * e), hz = (height(x, z + e) - height(x, z - e)) / (2 * e), l = Math.hypot(hx, 1, hz);
  g.d = (y - h) / l; g.x = -hx / l; g.y = 1 / l; g.z = -hz / l;
  o.d = g.d; o.x = g.x; o.y = g.y; o.z = g.z; o.limb = null; o.near = g.d; o.tree = null;
  eachTree(x, z, REACH, t => {
    const dx = x - t.x, dz = z - t.z, r = t.T.ext * t.k + Math.max(o.d, 0) + .1; if (dx * dx + dz * dz > r * r) return;
    const k = 1 / t.k; // into tree space (rotated about y, scaled)
    w.d = g.d * k; w.x = g.x * t.c - g.z * t.s; w.y = g.y; w.z = g.x * t.s + g.z * t.c;
    treeDist(t.T, (dx * t.c - dz * t.s) * k, (y - t.y) * k, (dx * t.s + dz * t.c) * k, w, -1);
    if (w.ground === 1) return;
    const d = w.d * t.k, gx = w.x * t.c + w.z * t.s, gy = w.y, gz = -w.x * t.s + w.z * t.c;
    if (w.near * t.k < o.near) { o.near = w.near * t.k; o.limb = w.limb; o.s = w.s; o.tree = t; }
    if (o.d === g.d) { o.d = d; o.x = gx; o.y = gy; o.z = gz; return; }
    const K = .08, H = Math.max(K - Math.abs(o.d - d), 0) / K, q = d < o.d ? 1 - H * H / 2 : H * H / 2; // crossing branches of two trees
    o.d = Math.min(o.d, d) - H * H * H * K / 6; o.x += (gx - o.x) * q; o.y += (gy - o.y) * q; o.z += (gz - o.z) * q;
  });
  return o;
}
/* Branches and twigs of one tree close to a point, in world space: axis point c, direction, radius, metres to its tip */
function branchesNear(t, x, y, z, r) {
  const k = t.k, dx = x - t.x, dz = z - t.z, lx = (dx * t.c - dz * t.s) / k, ly = (y - t.y) / k, lz = (dx * t.s + dz * t.c) / k, res = []; r /= k;
  for (const B of t.T.limbs) { if (B.type < BRANCH || Math.hypot(lx - B.cx, ly - B.cy, lz - B.cz) > B.R + r) continue;
    limbDist(B, lx, ly, lz); if (bd > r) continue;
    const q = along(B, bs / (B.n - 1)), w = (a, b, c) => [a * t.c + c * t.s, b, -a * t.s + c * t.c], c = w(q.x, q.y, q.z);
    res.push({ limb: B, d: bd * k, c: [c[0] * k + t.x, c[1] * k + t.y, c[2] * k + t.z], dir: w(q.dx, q.dy, q.dz), r: q.r * k }); }
  return res;
}
/* For climbing: where each limb leaves its parent, in metres along the parent, and how far out it stays thicker than r */
for (const T of PROTOS) for (const B of T.limbs) { B.T = T; if (B.parent < 0) continue; const P = B.up = T.limbs[B.parent]; let best = 1e9;
  for (let i = 0; i <= 200; i++) { const q = along(P, i / 200), d = Math.hypot(q.x - B.p[0], q.y - B.p[1], q.z - B.p[2]); if (d < best) { best = d; B.at = i / 200 * P.len; } } }
const thick = (B, r) => { for (let i = 60; i >= 0; i--) if (along(B, i / 60).r >= r) return i / 60 * B.len; return 0; };
root.World = { thick, glade, branchesNear, PROTOS, TRUNK, ROOT, BRANCH, TWIG, field, treeDist, out, height, eachTree, noise, hash, rng, lerp, clamp, sstep, along };
})(typeof window === 'undefined' ? globalThis : window);
