/* Land: the lie of the endless land as plain functions of x and z. Hills, little cliffs, forest roads,
   streams and lakes, and where the wooden structures stand. No rendering code in here. */
(function (root) {
'use strict';
const FIRST = 7; let seed = FIRST; // the world's seed; every seed is another endless land, see reseed
const mix = (i, j, s) => { // -> 0..1
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483629 ^ 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};
const hash = (i, j, s) => mix(i, j, s + seed);
const rng = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// value noise, optionally repeating every `per` (and `perY`) cells; the repeating kind is for textures and is the same in every world
const noise = (x, y, s, per, perY = per) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10);
  s += per ? FIRST : seed; const w = (n, p) => p ? ((n % p) + p) % p : n, i0 = w(i, per), i1 = w(i + 1, per), j0 = w(j, perY), j1 = w(j + 1, perY);
  const a = mix(i0, j0, s), b = mix(i1, j0, s), c = mix(i0, j1, s), d = mix(i1, j1, s);
  return a + (b - a) * U + (c - a) * V + (a - b - c + d) * U * V;
};
const caches = [], cache = () => { const m = new Map(); caches.push(m); return m; }; // everything remembered about the land, forgotten when the seed changes
const memo = fn => { const m = cache(); return (i, j) => { const k = (i + 30000) * 60001 + j + 30000; let v = m.get(k); if (v === undefined) m.set(k, v = fn(i, j)); return v; }; };

const WATER = .55; // every water surface is at this height; dry land is higher
/* ---------- Forest roads run roughly along x, streams along z ---------- */
const RZ = 92, SX = 84; let R0 = 12, S0 = 26, bend = 0; // where the first road and stream run, and how they wind
const hasRoad = m => m === 0 || hash(m, 0, 400) < .5;
const roadZ = (m, x) => m * RZ + R0 + 13 * Math.sin(x / 43 + m * 1.7 + bend) + 4 * Math.sin(x / 17 + m * 3.1 + bend * 2);
const roadSlope = (m, x) => 13 / 43 * Math.cos(x / 43 + m * 1.7 + bend) + 4 / 17 * Math.cos(x / 17 + m * 3.1 + bend * 2);
function road(x, z) { // signed distance to the middle of the nearest road
  const m0 = Math.round((z - R0) / RZ); let best = 99;
  for (let m = m0 - 1; m <= m0 + 1; m++) if (hasRoad(m)) { const s = roadSlope(m, x), d = (z - roadZ(m, x)) / Math.sqrt(1 + s * s); if (Math.abs(d) < Math.abs(best)) best = d; }
  return best;
}
const streamX = (n, z) => n * SX + S0 + 9 * Math.sin(z / 31 + n * 2.3 + bend) + 3 * Math.sin(z / 12 + n + bend * 2);
const streamSlope = (n, z) => 9 / 31 * Math.cos(z / 31 + n * 2.3 + bend) + 3 / 12 * Math.cos(z / 12 + n + bend * 2);
const lake = memo((n, q) => { // a stream sometimes widens into a lake
  if (hash(n, q, 410) > .62) return null;
  const z = q * 66 + (hash(n, q, 411) - .5) * 18, x = streamX(n, z) + (hash(n, q, 412) - .5) * 8, R = 8.5 + hash(n, q, 413) * 6;
  return Math.abs(road(x, z)) < R * 1.25 + 7 ? null : { x, z, R, p: hash(n, q, 414) * 6.28 };
});
const shore = (L, a) => L.R * (1 + .13 * Math.sin(a * 3 + L.p) + .08 * Math.sin(a * 5 + L.p * 2));
function water(x, z) { // distance to the water's edge, negative in the water
  const n0 = Math.round((x - S0) / SX), q0 = Math.round(z / 66); let best = 99;
  for (let n = n0 - 1; n <= n0 + 1; n++) {
    const s = streamSlope(n, z), c = Math.abs(x - streamX(n, z)); if (c > 34) continue;
    best = Math.min(best, c / Math.sqrt(1 + s * s) - 1.15 - .25 * Math.sin(z / 5 + n));
    for (let q = q0 - 1; q <= q0 + 1; q++) { const L = lake(n, q); if (!L) continue; const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz) - shore(L, Math.atan2(dx, dz)), h = Math.max(3 - Math.abs(best - d), 0) / 3; best = Math.min(best, d) - h * h * .75; }
  }
  return best;
}
/* ---------- Cliffs: short stretches where the ground steps up ---------- */
const cliff = (x, z) => { const m = sstep(.42, .6, noise(x / 48, z / 48, 81)); return m ? [m, noise(x / 27, z / 27, 80) - .5] : [0, 1]; };
/* ---------- Height without the level spots under trees and buildings ---------- */
function base(x, z) {
  const dw = water(x, z), dr = Math.abs(road(x, z)), [m, c] = cliff(x, z);
  let h = noise(x / 27, z / 27, 50) * 2.6 + noise(x / 9, z / 9, 51) * .35 * sstep(1, 3, dr) + .95;
  if (m) h += 2.5 * m * sstep(5, 11, dr) * sstep(4, 11, dw) * sstep(-.028, .028, c);
  if (dw < 14) { h = lerp(.92, h, sstep(3.2, 14, dw)); if (dw < .7) h = lerp(.12 - clamp((-dw - 1.3) * .35, 0, 1.6), h, sstep(-1.25, .7, dw)); }
  return h;
}
const glade = (x, z) => sstep(.81, .86, noise(x / 30, z / 30, 61)); // 1 inside a clearing
/* ---------- Where the wooden structures stand ----------
   {type, x, z, a: heading, flat: radius of level ground, claim: radius kept free of trees} */
const site = (type, x, z, a, flat, claim, y) => ({ type, x, z, a, c: Math.cos(a), s: Math.sin(a), flat, claim, y: y ?? base(x, z), id: hash(x * 97 | 0, z * 89 | 0, 420) });
const CELL = 24;
const sitesIn = memo((ci, cj) => {
  const res = [], x0 = ci * CELL, z0 = cj * CELL, inside = (x, z) => x >= x0 && x < x0 + CELL && z >= z0 && z < z0 + CELL, dry = (x, z, r) => water(x, z) > r;
  for (let m = Math.floor((z0 - 30) / RZ) - 1; m <= Math.ceil((z0 + 30) / RZ) + 1; m++) { if (!hasRoad(m)) continue;
    for (let n = Math.floor((x0 - 40) / SX) - 1; n <= Math.ceil((x0 + 40) / SX) + 1; n++) { // bridges where a road meets a stream
      let x = n * SX + S0, z = roadZ(m, x); for (let i = 0; i < 12; i++) { x = streamX(n, z); z = roadZ(m, x); }
      if (inside(x, z)) res.push(site('bridge', x, z, Math.atan2(1, roadSlope(m, x)), 0, 4, .92)); }
    for (let k = Math.floor(x0 / 12) - 1; k <= Math.ceil((x0 + CELL) / 12) + 1; k++) { // things beside the road
      const v = hash(k, m, 430), sd = hash(k, m, 431) < .5 ? -1 : 1, x = k * 12 + hash(k, m, 432) * 4, put = (type, dx, off, turn, flat, claim) => { const X = x + dx, s = roadSlope(m, X), l = Math.hypot(1, s), px = X - s / l * off * sd, pz = roadZ(m, X) + off * sd / l; if (inside(px, pz) && dry(px, pz, 3.5)) res.push(site(type, px, pz, Math.atan2(1, s) + turn, flat, claim)); };
      if (v < .06) for (let i = 0; i < 3; i++) put('fence', i * 2.35, 2.5, 0, .5, 1.5);
      else if (v < .1) put('logs', 0, 3.7, 0, 1.9, 2.4);
      else if (v < .125) put('bench', 0, 2.6, sd > 0 ? Math.PI / 2 + Math.PI / 2 : 0, .9, 1.6);
      else if (v < .15) put('sign', 0, 2.1, 0, .4, 1); } }
  for (let n = Math.floor((x0 - 45) / SX) - 1; n <= Math.ceil((x0 + 45) / SX) + 1; n++) for (let q = Math.floor(z0 / 66) - 1; q <= Math.ceil((z0 + CELL) / 66) + 1; q++) { // a jetty on some lakes
    const L = lake(n, q); if (!L || hash(n, q, 415) > .4) continue; let best = null; for (let i = 0; i < 12; i++) { const a = L.p + i * .52, r = shore(L, a) + .7, x = L.x + Math.sin(a) * r, z = L.z + Math.cos(a) * r, d = water(x, z); if (d > .3 && d < 1.3) { best = [x, z, a]; break; } }
    if (best && inside(best[0], best[1])) res.push(site('jetty', best[0], best[1], best[2] + Math.PI, 0, 3, WATER)); }
  { // now and then a lookout or a shelter
    const v = hash(ci, cj, 440), x = x0 + 5 + hash(ci, cj, 441) * 14, z = z0 + 5 + hash(ci, cj, 442) * 14, a = hash(ci, cj, 443) * 6.28;
    if (v < .075 && dry(x, z, 5) && Math.abs(road(x, z)) > 5.5 && Math.abs(base(x + 1.8, z) - base(x - 1.8, z)) + Math.abs(base(x, z + 1.8) - base(x, z - 1.8)) < .9) res.push(v < .05 ? site('lookout', x, z, a, 1.7, 3.2) : site('shelter', x, z, a, 2.3, 3.7)); }
  return res;
});
function eachSite(x, z, r, fn) { r += 3; for (let i = Math.floor((x - r) / CELL), e = Math.floor((x + r) / CELL); i <= e; i++) for (let j = Math.floor((z - r) / CELL), f = Math.floor((z + r) / CELL); j <= f; j++) for (const s of sitesIn(i, j)) fn(s); }
/* Another world: same rules, other hills, roads, streams and trees. Whoever draws it has to start afresh too (forest.fresh). */
function reseed(s) {
  seed = s | 0; for (const m of caches) m.clear();
  [R0, S0, bend] = seed === FIRST ? [12, 26, 0] : [hash(1, 0, 401) * RZ, hash(2, 0, 401) * SX, hash(3, 0, 401) * 6.283];
}
root.Land = { reseed, get seed() { return seed; }, cache, hash, rng, lerp, clamp, sstep, noise, memo, WATER, road, roadZ, roadSlope, water, cliff, base, glade, eachSite, lake };
})(typeof window === 'undefined' ? globalThis : window);
