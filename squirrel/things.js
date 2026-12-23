/* Things: stones and wooden structures as solid shapes. Each structure is a list of parts, used both to draw it
   and to run on it. Local space: y up, z along the structure's heading. */
(function (root) {
'use strict';
const { rng } = root.Land;
const rot = (x, y, z) => { // Euler XYZ -> columns
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  return [c * e, a * f + b * e * d, b * f - a * e * d, -c * f, a * e - b * f * d, b * e + a * f * d, d, -b * c, a * c]; };
const EDGE = .012;
const box = (x, y, z, hx, hy, hz, o = {}) => ({ box: true, c: [x, y, z], h: [hx, hy, hz], m: rot(...(o.r || [0, 0, 0])), R: Math.hypot(hx, hy, hz), ...o });
const pole = (a, b, r, o = {}) => ({ a, b, r, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2 + r, ...o });
/* flags: ghost = drawn only, hidden = solid only. tops: level surfaces cats can walk on {x, z, hx, hz, y} */
const S = {};
{ const R = rng(12), p = [], L = 2.9; p.push(box(0, .07, 0, 1.12, .07, L, { hidden: true }));
  for (let i = 0; i < 26; i++) p.push(box((R() - .5) * .05, .1 + R() * .012, -L + .11 + i * .223, 1.08 + R() * .05, .03, .1, { ghost: true, tone: R(), r: [0, (R() - .5) * .02, 0] }));
  for (const s of [-1, 1]) { p.push(pole([s * .75, 0, -L], [s * .75, 0, L], .09, { ghost: true, tone: .2 })); for (const z of [-2.5, -.85, .85, 2.5]) p.push(pole([s * 1.02, -.7, z], [s * 1.02, .92, z], .05, { tone: .4 })); p.push(pole([s * 1.02, .9, -2.75], [s * 1.02, .9, 2.75], .05, { tone: .6 }), pole([s * 1.02, .5, -2.7], [s * 1.02, .5, 2.7], .035, { tone: .5 })); }
  S.bridge = { parts: p, tops: [{ x: 0, z: 0, hx: 1.1, hz: L, y: .14 }] }; }
{ const R = rng(13), p = [box(0, .33, 1.9, .72, .06, 2.7, { hidden: true })]; for (let i = 0; i < 24; i++) p.push(box((R() - .5) * .05, .36, -.68 + i * .225, .7 + R() * .05, .03, .1, { ghost: true, tone: R() }));
  for (const s of [-1, 1]) { p.push(pole([s * .55, .27, -.75], [s * .55, .27, 4.6], .06, { ghost: true, tone: .2 })); for (const z of [.6, 2.5, 4.4]) p.push(pole([s * .72, -1.6, z], [s * .72, .62 + R() * .25, z], .065, { tone: .3 })); }
  S.jetty = { parts: p, tops: [{ x: 0, z: 1.9, hx: .72, hz: 2.7, y: .39 }] }; }
{ const p = [], H = 3.3; // hunters' lookout on stilts, with a ladder
  for (const x of [-1, 1]) for (const z of [-1, 1]) { p.push(pole([x * 1.15, -.2, z * 1.15], [x * .78, H, z * .78], .075, { tone: .3 }), pole([x * .78, H, z * .78], [x * .78, H + (z > 0 ? 1.9 : 1.6), z * .78], .05, { tone: .4 })); }
  for (const s of [-1, 1]) p.push(pole([s * 1.1, .5, -1.1], [s * .85, 2.7, .85], .04, { tone: .5 }), pole([-1.1, .5, s * 1.1], [.85, 2.7, s * .85], .04, { tone: .55 }));
  p.push(box(0, H, 0, .92, .05, .92, { hidden: true })); for (let i = 0; i < 9; i++) p.push(box(-.82 + i * .205, H + .02, 0, .095, .03, .92, { ghost: true, tone: i * .37 % 1 }));
  for (const [x, z, hx, hz] of [[-.84, 0, .025, .84], [.84, 0, .025, .84], [0, -.84, .84, .025]]) for (let i = 0; i < 4; i++) p.push(box(x, H + .17 + i * .2, z, hx, .092, hz, { tone: (i * .43 + x) % 1 + .2 }));
  p.push(box(0, H + .4, -.55, .75, .03, .18, { tone: .7 }), box(0, H + 1.83, 0, 1.15, .035, 1.2, { r: [-.16, 0, 0], tone: .1 }));
  for (const s of [-1, 1]) p.push(pole([s * .24, -.1, 1.95], [s * .24, H + .55, .86], .04, { tone: .6 })); for (let i = 0; i < 11; i++) { const t = (i + 1) / 12; p.push(pole([-.28, t * H, 1.95 - t * .98], [.28, t * H, 1.95 - t * .98], .025, { tone: .8 })); }
  S.lookout = { parts: p, tops: [] }; }
{ const R = rng(14), p = [], r = .19; let row = 5, y = r * .9; // log pile
  for (let k = 0; k < 4; k++, row--, y += r * 1.72) for (let i = 0; i < row; i++) { const x = (i - (row - 1) / 2) * r * 2.02, o = (R() - .5) * .3; p.push(pole([x, y, -1.5 + o], [x, y, 1.5 + o], r * (.94 + R() * .08), { log: true, tone: R() })); }
  for (const s of [-1, 1]) for (const z of [-.9, .9]) p.push(pole([s * 1.12, -.2, z], [s * 1.12, 1.1, z], .045, { tone: .5 }));
  S.logs = { parts: p, tops: [{ x: 0, z: 0, hx: .95, hz: 1.5, y: .36 }, { x: 0, z: 0, hx: .6, hz: 1.5, y: .95 }] }; }
{ const p = [box(0, .44, 0, .22, .045, .85, { tone: .5 }), box(-.24, .78, 0, .03, .11, .85, { r: [0, 0, .15], tone: .7 })]; for (const s of [-1, 1]) p.push(pole([.02, -.1, s * .6], [.02, .42, s * .6], .11, { log: true, tone: .4 }), box(-.22, .5, s * .6, .03, .36, .05, { r: [0, 0, .15], tone: .3 }));
  S.bench = { parts: p, tops: [{ x: 0, z: 0, hx: .22, hz: .85, y: .485 }] }; }
{ const p = [pole([0, -.3, -1.15], [0, .98, -1.15], .06, { tone: .3 }), pole([0, .78, -1.2], [0, .8, 1.2], .042, { tone: .6 }), pole([0, .42, -1.2], [0, .4, 1.2], .042, { tone: .5 })]; S.fence = { parts: p, tops: [] }; }
{ const p = [pole([0, -.2, 0], [0, 1.75, 0], .06, { tone: .3 }), box(0, 1.5, .32, .02, .1, .42, { tone: .8 }), box(0, 1.24, -.26, .02, .09, .38, { r: [.05, 0, 0], tone: .7 })]; S.sign = { parts: p, tops: [] }; }
{ const p = [box(0, .05, 0, 1.6, .05, 1.25, { tone: .4 })]; // open shelter with a sloping roof, open towards +z
  for (const x of [-1, 1]) p.push(pole([x * 1.5, -.1, -1.15], [x * 1.5, 1.65, -1.15], .07, { tone: .3 }), pole([x * 1.5, -.1, 1.15], [x * 1.5, 2.3, 1.15], .07, { tone: .3 }));
  for (let i = 0; i < 7; i++) p.push(box(0, .22 + i * .2, -1.17, 1.55, .094, .025, { tone: (i * .37) % 1 })); for (const x of [-1, 1]) for (let i = 0; i < 6; i++) p.push(box(x * 1.52, .22 + i * .2, -.1, .025, .094, 1.06, { tone: (i * .53 + .2) % 1 }));
  p.push(box(0, 2.04, 0, 1.85, .045, 1.6, { r: [-.275, 0, 0], tone: .1 }), box(0, .45, -.9, 1.35, .035, .2, { tone: .7 }));
  S.shelter = { parts: p, tops: [{ x: 0, z: 0, hx: 1.6, hz: 1.25, y: .1 }] }; }
for (const k in S) { const T = S[k]; T.kind = k; T.R = Math.max(...T.parts.map(q => Math.hypot(...q.c) + q.R)); T.solid = T.parts.filter(q => !q.ghost); T.look = T.parts.filter(q => !q.hidden); }

/* Distance to one part: result in P */
const P = { d: 0, x: 0, y: 0, z: 0 };
function part(q, x, y, z) {
  if (!q.box) { const ex = q.b[0] - q.a[0], ey = q.b[1] - q.a[1], ez = q.b[2] - q.a[2], L = ex * ex + ey * ey + ez * ez, in_ = q.r / Math.sqrt(L) * .8;
    let t = ((x - q.a[0]) * ex + (y - q.a[1]) * ey + (z - q.a[2]) * ez) / L; t = t < in_ ? in_ : t > 1 - in_ ? 1 - in_ : t;
    const a = x - q.a[0] - ex * t, b = y - q.a[1] - ey * t, c = z - q.a[2] - ez * t, l = Math.sqrt(a * a + b * b + c * c) + 1e-9; P.d = l - q.r; P.x = a / l; P.y = b / l; P.z = c / l; return; }
  const m = q.m, dx = x - q.c[0], dy = y - q.c[1], dz = z - q.c[2], u = [m[0] * dx + m[1] * dy + m[2] * dz, m[3] * dx + m[4] * dy + m[5] * dz, m[6] * dx + m[7] * dy + m[8] * dz], e = [0, 1, 2].map(i => Math.abs(u[i]) - q.h[i] + EDGE);
  const o = e.map(v => Math.max(v, 0)), l = Math.hypot(o[0], o[1], o[2]); let n;
  if (l > 1e-6) { P.d = l - EDGE; n = o.map((v, i) => v / l * Math.sign(u[i])); } else { const i = e[0] > e[1] ? (e[0] > e[2] ? 0 : 2) : e[1] > e[2] ? 1 : 2; P.d = e[i] - EDGE; n = [0, 0, 0]; n[i] = Math.sign(u[i]) || 1; }
  P.x = m[0] * n[0] + m[3] * n[1] + m[6] * n[2]; P.y = m[1] * n[0] + m[4] * n[1] + m[7] * n[2]; P.z = m[2] * n[0] + m[5] * n[1] + m[8] * n[2];
}
/* Distance to a stone, an ellipsoid with radii r = [x, y, z] */
function stone(r, x, y, z) { const a = x / r[0], b = y / r[1], c = z / r[2], k0 = Math.hypot(a, b, c) + 1e-6, A = a / r[0], B = b / r[1], D = c / r[2], k1 = Math.hypot(A, B, D) + 1e-6; P.d = k0 * (k0 - 1) / k1; if (k0 < .3) P.d = -Math.min(...r) * .7; P.x = A / k1; P.y = B / k1; P.z = D / k1; }
root.Things = { STRUCT: S, P, part, stone };
})(typeof window === 'undefined' ? globalThis : window);
