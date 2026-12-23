/* World: everything the squirrel can touch, as one smooth signed distance field.
   The same field shapes the visible bark, so what you see is exactly what you run on.
   No rendering code in here (it also runs in Node for the movement tests). */
(function (root) {
'use strict';
const { reseed, cache, hash, rng, lerp, clamp, sstep, noise, memo, WATER, road, water, cliff, base, glade, eachSite } = root.Land, { STRUCT, P, part, stone } = root.Things;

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
// Slim or special trees from a recipe
function makeSlim(id, o) {
  const R = rng(9000 + id * 57), L = [], leaves = [], H = o.H[0] + R() * o.H[1], r0 = o.r0 * (.9 + R() * .2), segs = 12, tp = []; let x = 0, z = 0, vx = 0, vz = 0;
  for (let i = 0; i <= segs; i++) { const t = i / segs, y = -.3 + t * (H + .3); tp.push(x, y, z, r0 * lerp(1, .13, Math.pow(t, o.taper || .95)) * (1 + .4 * Math.exp(-Math.max(y, 0) / (r0 * 1.2)))); vx = vx * .85 + (R() - .5) * o.wave; vz = vz * .85 + (R() - .5) * o.wave; if (i > 1) { x += vx; z += vz; } }
  const trunk = limb(TRUNK, tp, r0 * 1.5, -1), skirt = r0 + (r0 < .14 ? .42 : .7); L.push(trunk);
  const roots = r0 < .14 ? 0 : 4, ra = R() * 6.28; for (let i = 0; i < roots; i++) { const a = ra + (i + R() * .4) / roots * 6.283, c = Math.cos(a), s = Math.sin(a), l = skirt - .15; L.push(limb(ROOT, [c * r0 * .4, .25, s * r0 * .4, r0 * .45, c * r0 * 1.3, .06, s * r0 * 1.3, r0 * .33, c * l, -.09, s * l, .035], .12, 0)); }
  const leaf = (q, size, spread) => leaves.push({ x: q.x + (R() - .5) * spread, y: q.y + (R() - .4) * spread, z: q.z + (R() - .5) * spread, s: size * (.75 + R() * .5), a: R(), b: R(), c: R(), dx: q.dx, dy: q.dy, dz: q.dz });
  let ang = R() * 6.28;
  for (let i = 0; i < o.n; i++) {
    const t = (i + R() * .6) / o.n, y = lerp(o.from, H * .95, t), q = along(trunk, (y + .3) / (H + .3)); ang += 2.4 + (R() - .5) * .5;
    const el = lerp(o.el[0], o.el[1], t) + (R() - .5) * .2, len = lerp(o.len[0], o.len[1], Math.pow(t, .9)) * (.8 + R() * .4), r = Math.min(q.r * .6, lerp(o.r[0], o.r[1], t));
    const B = limb(BRANCH, grow(R, q, [Math.cos(ang) * Math.cos(el), Math.sin(el), Math.sin(ang) * Math.cos(el)], len + q.r, r, .013, 7, o.bend, o.lift), clamp(r * 2, .04, .2), 0), bi = L.length; L.push(B);
    if (o.twigs) for (let j = 0; j < o.twigs; j++) { const b = along(B, lerp(.4, .9, (j + R() * .6) / o.twigs)), sd = (j % 2 ? 1 : -1) * (.5 + R() * .5), c = Math.cos(sd), s = Math.sin(sd), d = [b.dx * c - b.dz * s, b.dy + (o.hang ? -.4 : R() * .3), b.dx * s + b.dz * c], l = Math.hypot(...d);
      const W = limb(TWIG, grow(R, b, d.map(v => v / l), o.hang ? 1.7 + R() * .9 : .6 + R() * .5, Math.min(b.r * .7, .03), .011, 5, .2, o.hang ? -2.6 : .2), .05, bi); L.push(W); for (let k = 0; k < (o.hang ? 9 : 6) * o.leafy; k++) leaf(along(W, lerp(.2, 1, (k + R()) / 6 % 1)), .5, .3); }
    const c = Math.round(len * 4.2 * o.leafy); for (let k = 0; k < c; k++) leaf(along(B, lerp(o.needle ? .15 : .45, 1, (k + R()) / c)), o.needle ? .6 : .5, o.needle ? .1 : .35);
  }
  if (o.leafy) for (let i = 0; i < 6; i++) leaf(along(trunk, .92 + i * .012), .5, .15);
  let ext = 0; for (const b of L) ext = Math.max(ext, Math.hypot(b.cx, b.cz) + b.R);
  return { id, pine: !!o.needle, species: o.name, bark: o.bark, hang: o.hang, H, r0, skirt, limbs: L, leaves, ext };
}
const PROTOS = []; for (let i = 0; i < 9; i++) PROTOS.push(makeTree(i, i >= 6));
const OAK = PROTOS.length; for (let i = 0; i < 2; i++) PROTOS.push(makeWide(PROTOS.length, true));
const MAPLE = PROTOS.length; for (let i = 0; i < 2; i++) PROTOS.push(makeWide(PROTOS.length, false));
const SLIM = { birch: { H: [8, 2.5], r0: .15, wave: .09, n: 13, from: 2.6, el: [.5, 1], len: [2.2, .8], r: [.05, .025], bend: .25, lift: -.1, twigs: 2, leafy: 1, bark: 'birch' },
  spruce: { H: [10, 4], r0: .25, wave: .02, n: 46, from: .7, el: [-.25, .3], len: [2.7, .35], r: [.05, .02], bend: .1, lift: .25, twigs: 0, leafy: 1.25, needle: true, bark: 'pine' },
  willow: { H: [6.5, 1.5], r0: .42, wave: .22, taper: 1.1, n: 11, from: 1.9, el: [.55, 1.1], len: [3.2, 1.6], r: [.13, .06], bend: .25, lift: -.5, twigs: 5, leafy: 1, hang: true, bark: 'oak' },
  dead: { H: [5, 3], r0: .24, wave: .12, taper: .7, n: 7, from: 1.4, el: [.1, .7], len: [1.8, .7], r: [.07, .035], bend: .5, lift: .1, twigs: 1, leafy: 0, bark: 'dead' },
  youngBirch: { H: [3.6, 1.6], r0: .07, wave: .06, n: 8, from: 1, el: [.6, 1], len: [1.1, .4], r: [.025, .016], bend: .2, lift: .1, twigs: 0, leafy: 1.6, bark: 'birch' },
  youngSpruce: { H: [2.6, 1.8], r0: .075, wave: .01, n: 24, from: .3, el: [0, .5], len: [1.1, .2], r: [.024, .013], bend: .08, lift: .2, twigs: 0, leafy: 1.5, needle: true, bark: 'pine' },
  // the trees that bear nuts: pale, with long low branches that are easy to run along
  walnut: { H: [6.4, 1], r0: .27, wave: .1, taper: .9, n: 12, from: 1.2, el: [.16, .85], len: [3, 1.5], r: [.095, .05], bend: .22, lift: .1, twigs: 3, leafy: 1.8, bark: 'walnut' } };
const KIND = {}; for (const name in SLIM) { KIND[name] = PROTOS.length; for (let i = 0; i < (name === 'willow' ? 1 : 2); i++) PROTOS.push(makeSlim(PROTOS.length, { name, ...SLIM[name] })); }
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
const noBranches = new Set(); let only = null; // when set, just trunk, roots and these limbs exist (cats ignore what they don't climb)
function trunkDist(T, x, y, z, o, want) { only = noBranches; treeDist(T, x, y, z, o, want); only = null; }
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
const CX = 7, CZ = 6.2;
const crowd = (x, z) => clamp(noise(x / 38, z / 38, 90) * 1.5 - .25, 0, 1); // 0 sparse .. 1 thicket
const steep = (x, z, r) => Math.abs(base(x + r, z) - base(x - r, z)) + Math.abs(base(x, z + r) - base(x, z - r));
function room(x, z, flat) { // free of water, road, cliff edges and buildings?
  if (water(x, z) < flat + .1 || Math.abs(road(x, z)) < flat + 1.1 || steep(x, z, flat) > flat * .75) return false;
  let ok = true; eachSite(x, z, 5, s => { if (Math.hypot(s.x - x, s.z - z) < s.claim + flat * .8) ok = false; }); return ok;
}
const spot = (i, j) => [(i + (j & 1) * .5) * CX + (hash(i, j, 2) - .5) * 1.8, j * CZ + (hash(i, j, 3) - .5) * 1.8];
const around = (j) => { const o = j & 1; return [[-1, 0], [1, 0], [o - 1, -1], [o, -1], [o - 1, 1], [o, 1]]; };
const wantsOak = (i, j) => { const [x, z] = spot(i, j), c = noise(x / 30, z / 30, 61); return hash(i, j, 9) < (c > .73 ? .2 : .05); }; // old oaks like the light at the edge of clearings
function isOak(i, j) { return wantsOak(i, j) && around(j).every(([a, b]) => !wantsOak(i + a, j + b) || hash(i + a, j + b, 10) > hash(i, j, 10)); }
const plant = (x, z, i, j, kind, k, seed) => { const T = PROTOS[kind], a = hash(i, j, seed + 4) * 6.283, flat = T.skirt * k + .24; return room(x, z, flat) ? { x, z, y: base(x, z), c: Math.cos(a), s: Math.sin(a), a, k, T, tint: hash(i, j, seed + 8), flat } : null; };
const treeAt = memo((i, j) => {
  const [x, z] = spot(i, j), oak = isOak(i, j), v = hash(i, j, 6), u = hash(i, j, 12), dw = water(x, z), k = .88 + hash(i, j, 7) * .22;
  const crowded = () => around(j).some(([a, b]) => { if (!isOak(i + a, j + b)) return false; const s = spot(i + a, j + b); return hash(i, j, 11) < .55 || Math.hypot(s[0] - x, s[1] - z) < 5.9; });
  if (oak) return plant(x, z, i, j, OAK + (v * 2 | 0), k, 0);
  if (hash(i, j, 1) > .7 + .4 * crowd(x, z) || glade(x, z) > .5 || crowded()) return null;
  if (dw > 3 && hash(i, j, 16) < .14) return plant(x, z, i, j, KIND.walnut + (v * 2 | 0), k, 0);
  const conifer = noise(x / 22, z / 22, 60) + (hash(i, j, 5) - .5) * .5 > .56, birch = noise(x / 19, z / 19, 62) + (hash(i, j, 13) - .5) * .35 > .68;
  const kind = dw < 7 && u < .55 ? KIND.willow : u > .965 ? KIND.dead + (v * 2 | 0) : birch ? KIND.birch + (v * 2 | 0) : conifer ? (u < .5 ? KIND.spruce + (v * 2 | 0) : 6 + (v * 3 | 0)) : u < .27 ? MAPLE + (v * 2 | 0) : v * 6 | 0;
  return plant(x, z, i, j, kind, k, 0);
});
const youngAt = memo((i, j) => { // saplings and slim trees fill the gaps, most of all in thickets
  const x = (i + (j & 1) * .5 + .5) * CX + (hash(i, j, 22) - .5) * 2.6, z = j * CZ + (hash(i, j, 23) - .5) * 3.6, c = crowd(x, z), v = hash(i, j, 26);
  if (hash(i, j, 21) > .3 + .75 * c || glade(x, z) > .3) return null;
  const birch = noise(x / 19, z / 19, 62) > .5, tall = hash(i, j, 28) < .4, t = plant(x, z, i, j, (birch ? (tall ? KIND.birch : KIND.youngBirch) : tall ? KIND.spruce : KIND.youngSpruce) + (v * 2 | 0), tall ? .72 + hash(i, j, 27) * .25 : .8 + hash(i, j, 27) * .5, 20); if (!t) return null;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const o = treeAt(i + a, j + b); if (o && Math.hypot(o.x - x, o.z - z) < o.flat + t.flat + .3) return null; }
  return t;
});
function eachTree(x, z, r, fn) {
  const j0 = Math.floor((z - r - 1.3) / CZ), j1 = Math.ceil((z + r + 1.3) / CZ);
  for (let j = j0; j <= j1; j++) { const o = (j & 1) * .5;
    for (let i = Math.floor((x - r - 1) / CX - o) - 1, e = Math.ceil((x + r + 1) / CX - o); i <= e; i++) { let t = treeAt(i, j); if (t) fn(t); t = youngAt(i, j); if (t) fn(t); } }
}
/* Exact ground height: level right around each tree and building so they sit flush (weights go to infinity there) */
function exact(x, z) {
  let sum = 1, h = base(x, z), level = null;
  const pad = s => { if (!s.flat || level !== null) return; const m = s.flat, q = (x - s.x) ** 2 + (z - s.z) ** 2; if (q >= (m + .9) * (m + .9)) return; const w = 1 - sstep(m, m + .9, Math.sqrt(q)); if (w > .9999) { level = s.y; return; } const v = w / (1 - w); h += v * s.y; sum += v; };
  eachTree(x, z, 3, pad); if (level === null) eachSite(x, z, 3.5, pad);
  return level ?? h / sum;
}
/* The ground as everyone uses it: a grid of heights per 16 m tile, drawn as is and run on through a smooth curve */
const G = 48, STEP = 16 / G, N = G + 4, tiles = cache();
function tile(a, b) {
  const key = (a + 30000) * 60001 + b + 30000; let H = tiles.get(key); if (H) return H;
  if (tiles.size > 700) { let n = 0; for (const k of tiles.keys()) { tiles.delete(k); if (++n > 200) break; } }
  H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = exact(a * 16 + (i - 1) * STEP, b * 16 + (j - 1) * STEP);
  tiles.set(key, H); return H;
}
function* tileSteps(a, b) { // the same tile a few rows at a time, so running never waits for land far ahead
  const key = (a + 30000) * 60001 + b + 30000; if (tiles.has(key)) return;
  const H = new Float32Array(N * N); for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { H[j * N + i] = exact(a * 16 + (i - 1) * STEP, b * 16 + (j - 1) * STEP); if (i % 13 === 12) yield; } if (tiles.has(key)) return; }
  tiles.set(key, H);
}
let hh = 0, hx = 0, hz = 0; // height and slope
function ground(x, z) {
  const a = Math.floor(x / 16), b = Math.floor(z / 16), H = tile(a, b), u = (x - a * 16) / STEP, v = (z - b * 16) / STEP, i = Math.min(u | 0, G - 1), j = Math.min(v | 0, G - 1), s = u - i, t = v - j;
  const w0 = ((-.5 * s + 1) * s - .5) * s, w1 = (1.5 * s - 2.5) * s * s + 1, w2 = ((-1.5 * s + 2) * s + .5) * s, w3 = (.5 * s - .5) * s * s, d0 = (-1.5 * s + 2) * s - .5, d1 = (4.5 * s - 5) * s, d2 = (-4.5 * s + 4) * s + .5, d3 = (1.5 * s - 1) * s;
  const y0 = ((-.5 * t + 1) * t - .5) * t, y1 = (1.5 * t - 2.5) * t * t + 1, y2 = ((-1.5 * t + 2) * t + .5) * t, y3 = (.5 * t - .5) * t * t, e0 = (-1.5 * t + 2) * t - .5, e1 = (4.5 * t - 5) * t, e2 = (-4.5 * t + 4) * t + .5, e3 = (1.5 * t - 1) * t;
  hh = hx = hz = 0;
  for (let k = 0, o = j * N + i; k < 4; k++, o += N) { const p = H[o], q = H[o + 1], r = H[o + 2], m = H[o + 3], row = p * w0 + q * w1 + r * w2 + m * w3, wy = k === 0 ? y0 : k === 1 ? y1 : k === 2 ? y2 : y3; hh += row * wy; hx += (p * d0 + q * d1 + r * d2 + m * d3) * wy; hz += row * (k === 0 ? e0 : k === 1 ? e1 : k === 2 ? e2 : e3); }
  hx /= STEP; hz /= STEP; return hh;
}
const height = ground;
const SWIM = WATER - .07; // a swimming squirrel's feet hang this low
const solid = (x, z) => Math.max(ground(x, z), SWIM);
const wet = (x, z) => ground(x, z) < WATER - .13;

/* ---------- Stones ---------- */
const SC = 3.4;
const stoneAt = memo((i, j) => {
  const x = (i + hash(i, j, 451)) * SC, z = (j + hash(i, j, 452)) * SC, dw = water(x, z), dr = Math.abs(road(x, z)), [m, c] = cliff(x, z);
  const near = m * (1 - sstep(.03, .1, Math.abs(c))), p = .05 + .6 * near + (dw > -1.3 && dw < 2 ? .4 : 0) + .3 * sstep(.68, .8, noise(x / 17, z / 17, 91));
  if (hash(i, j, 450) > p || dr < 2.1 || dw < -4) return null;
  const v = hash(i, j, 453), r = (.16 + v * v * v * (dw < 1 ? .5 : 1.05)) * (1 + near * .3), q = [r * (.85 + hash(i, j, 454) * .5), r * (.55 + hash(i, j, 455) * .35), r * (.85 + hash(i, j, 456) * .5)], R = Math.max(...q);
  let ok = true; eachSite(x, z, 5, s => { if (Math.hypot(s.x - x, s.z - z) < s.claim * .8 + R) ok = false; }); if (!ok) return null;
  eachTree(x, z, 3, t => { if (Math.hypot(t.x - x, t.z - z) < t.T.r0 * t.k + R + .35) ok = false; }); if (!ok) return null;
  const a = hash(i, j, 457) * 6.283; return { x, z, y: exact(x, z) + q[1] * (dw < 0 ? .55 : .25), r: q, R, a, c: Math.cos(a), s: Math.sin(a), shape: hash(i, j, 458) * 3 | 0, tint: hash(i, j, 459) };
});
function eachStone(x, z, r, fn) { for (let i = Math.floor((x - r) / SC), e = Math.floor((x + r) / SC); i <= e; i++) for (let j = Math.floor((z - r) / SC), f = Math.floor((z + r) / SC); j <= f; j++) { const s = stoneAt(i, j); if (s) fn(s); } }

/* ---------- The whole world ---------- */
const g = out(), w = out();
function join(o, d, x, y, z, K) { const H = Math.max(K - Math.abs(o.d - d), 0) / K, q = d < o.d ? 1 - H * H / 2 : H * H / 2; o.d = Math.min(o.d, d) - H * H * H * K / 6; o.x += (x - o.x) * q; o.y += (y - o.y) * q; o.z += (z - o.z) * q; }
function field(x, y, z, o, limbs = null) { only = limbs; fieldAll(x, y, z, o); only = null; return o; }
function fieldAll(x, y, z, o) {
  const h = ground(x, z), l = Math.sqrt(1 + hx * hx + hz * hz);
  g.d = (y - h) / l; g.x = -hx / l; g.y = 1 / l; g.z = -hz / l;
  o.wet = h < WATER - .13; if (h < WATER + .2) join(g, y - SWIM, 0, 1, 0, .08);
  o.d = g.d; o.x = g.x; o.y = g.y; o.z = g.z; o.limb = null; o.near = g.d; o.tree = null; o.thing = null;
  eachTree(x, z, REACH, t => {
    const dx = x - t.x, dz = z - t.z, r = t.T.ext * t.k + Math.max(o.d, 0) + .1; if (dx * dx + dz * dz > r * r) return;
    const k = 1 / t.k; // into tree space (rotated about y, scaled)
    w.d = g.d * k; w.x = g.x * t.c - g.z * t.s; w.y = g.y; w.z = g.x * t.s + g.z * t.c;
    treeDist(t.T, (dx * t.c - dz * t.s) * k, (y - t.y) * k, (dx * t.s + dz * t.c) * k, w, -1);
    if (w.ground === 1) return;
    const d = w.d * t.k, gx = w.x * t.c + w.z * t.s, gy = w.y, gz = -w.x * t.s + w.z * t.c;
    if (w.near * t.k < o.near) { o.near = w.near * t.k; o.limb = w.limb; o.s = w.s; o.tree = t; }
    if (o.d === g.d) { o.d = d; o.x = gx; o.y = gy; o.z = gz; return; }
    join(o, d, gx, gy, gz, .08); // crossing branches of two trees
  });
  const claim = s => { if (P.d < o.near) { o.near = P.d; o.limb = null; o.tree = null; o.thing = s; } };
  eachStone(x, z, 1.7 + Math.min(Math.max(o.d, 0), 1), s => {
    const dx = x - s.x, dy = y - s.y, dz = z - s.z, r = s.R + Math.max(o.d, 0) + .1; if (dx * dx + dy * dy + dz * dz > r * r) return;
    stone(s.r, dx * s.c - dz * s.s, dy, dx * s.s + dz * s.c); if (P.d > o.d + .12) return; claim(s); join(o, P.d, P.x * s.c + P.z * s.s, P.y, -P.x * s.s + P.z * s.c, .12);
  });
  eachSite(x, z, 3, s => {
    const T = STRUCT[s.type], dx = x - s.x, dy = y - s.y, dz = z - s.z, r = T.R + Math.max(o.d, 0) + .1; if (dx * dx + dy * dy + dz * dz > r * r) return;
    const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
    for (const q of T.solid) { const a = lx - q.c[0], b = dy - q.c[1], c = lz - q.c[2], R = q.R + Math.max(o.d, 0) + .06; if (a * a + b * b + c * c > R * R) continue; part(q, lx, dy, lz); if (P.d > o.d + .05) continue; claim(s); join(o, P.d, P.x * s.c + P.z * s.s, P.y, -P.x * s.s + P.z * s.c, .05); }
  });
  if (o.near < g.d || o.thing) o.wet = false;
}
/* What a cat stands on at x, z when it comes from height y: ground, low stones, decks. */
function floor(x, z, y) {
  let h = ground(x, z), dry = h > WATER + .02;
  eachStone(x, z, 1.6, s => { const dx = x - s.x, dz = z - s.z, a = (dx * s.c - dz * s.s) / s.r[0], b = (dx * s.s + dz * s.c) / s.r[2], q = 1 - a * a - b * b; if (q > 0) { const t = s.y + s.r[1] * Math.sqrt(q); if (t > h && t < y + 1) { h = t; if (t > WATER + .05) dry = true; } } });
  eachSite(x, z, 3, s => { for (const t of STRUCT[s.type].tops) { const dx = x - s.x, dz = z - s.z; if (Math.abs(dx * s.c - dz * s.s - t.x) < t.hx && Math.abs(dx * s.s + dz * s.c - t.z) < t.hz && s.y + t.y > h && s.y + t.y < y + .75) { h = s.y + t.y; dry = true; } } });
  floor.dry = dry; return h;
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
/* ---------- Where a game begins ----------
   In the thick of the forest: many trees close by, walnuts among them, an old oak ahead, no road, water or building near.
   way: where the first picture looks, with the sun behind it and open, level ground for paws, nut and cat. Null if this world has no such place. */
const SUNNY = -2.28, e = out();
function openWay(x, z) {
  for (const turn of [0, .3, -.3, .6, -.6, .9, -.9]) { const a = SUNNY + turn, sx = Math.sin(a), sz = Math.cos(a), h = ground(x, z); let ok = true;
    for (let d = -1.2; ok && d <= 1.8; d += .3) for (const o of [-.45, 0, .45]) { const X = x + sx * d + sz * o, Z = z + sz * d - sx * o, y = ground(X, Z); if (Math.abs(y - h) > .16) { ok = false; break; } field(X, y + .35, Z, e); if (e.d < .24) { ok = false; break; } field(X, y + .7, Z, e); if (e.d < .3) { ok = false; break; } }
    if (ok) return a; }
  return null;
}
function startPlace() {
  const found = [];
  for (let i = 0; i < 700; i++) { const a = i * 2.4, r = 2.6 * Math.sqrt(i), x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(road(x, z)) < 20 || water(x, z) < 9 || glade(x, z) > .1) continue;
    let n = 0, oak = null, near = 9, built = false; eachTree(x, z, 14, t => { const d = Math.hypot(t.x - x, t.z - z); near = Math.min(near, d - t.T.r0 * t.k); if (d < 14) n += (d < 9 ? 2 : 1) + (t.T.species === 'walnut' ? 5 : 0); if (t.T.wide === 'oak' && d > 4 && d < 9) oak = t; }); eachSite(x, z, 26, () => built = true);
    if (oak && near > 1.4 && !built) found.push({ n, x, z, oak }); }
  found.sort((p, q) => q.n - p.n); for (const s of found) { const way = openWay(s.x, s.z); if (way !== null) return { ...s, way }; } return null;
}
/* A new world from any number: goes on to the next seed until there is a good place to begin, with at least four walnut trees
   within 30 m so that every round has nuts to find. Returns that place. */
function newWorld(s) {
  let best = null, seed = s | 0;
  for (let i = 0; i < 12 || !best; i++, seed = seed + 1000003 | 0) { reseed(seed); const p = startPlace(); if (p) { let w = 0; eachTree(p.x, p.z, 30, t => { if (t.T.species === 'walnut' && Math.hypot(t.x - p.x, t.z - p.z) < 30) w++; }); p.n += Math.min(w, 4) * 100; }
    if (p && (!best || p.n > best.n)) best = { ...p, seed }; if (p && p.n >= 426) return best; }
  reseed(best.seed); return startPlace();
}
root.World = { reseed, newWorld, startPlace, get seed() { return root.Land.seed; }, base, exact, tile, tileSteps, G, STEP, N, WATER, road, water, solid, wet, floor, crowd, eachStone, eachSite, STRUCT, thick, glade, branchesNear, PROTOS, TRUNK, ROOT, BRANCH, TWIG, field, treeDist, trunkDist, out, height, eachTree, noise, hash, rng, lerp, clamp, sstep, along };
})(typeof window === 'undefined' ? globalThis : window);
