/* Nuts: where they lie in a round and picking them up. No drawing. */
(function (root) {
'use strict';
const W = root.World, { mad, norm, len } = root.V;
const NUT = {
  round: 120,       // a round lasts this long (s)
  size: .17,        // half its width (m); with the pointed ends a nut is about as long as a cat's body
  touch: .44,       // collected when its centre is this close (m)
  counts: [.28, .46, .26], // chance that a walnut tree has 0, 1 or 2 nuts
  stray: .02,      // chance of a single nut at any other grown tree
  highest: 7.5,     // no nuts further up than this (m)
};
const o = W.out();
class Nuts {
  constructor(seed = Math.random() * 1e9) { this.seed = seed | 0; this.trees = new Map(); this.count = 0; this.near = []; this.at = null; this.version = 0; }
  /* The nuts of one tree: {p: centre, up, turn, limb: null on the ground}. The same all round, different next round. */
  of(t) {
    let list = this.trees.get(t); if (list) return list; list = []; this.trees.set(t, list);
    const R = W.rng(this.seed ^ Math.imul(Math.round(t.x * 64), 73856093) ^ Math.imul(Math.round(t.z * 64), 19349663)); let u = R(), n = 0;
    if (t.T.species === 'walnut') while (n < NUT.counts.length - 1 && (u -= NUT.counts[n]) > 0) n++; else if (t.T.r0 > .14 && u < NUT.stray) n = 1;
    const limbs = t.T.limbs.filter(L => L.type === W.BRANCH);
    for (let i = 0, tries = 0; i < n && tries < 30; tries++) { const nut = R() < .5 && limbs.length ? this.onBranch(t, limbs[R() * limbs.length | 0], R) : this.onGround(t, R); if (nut && list.every(m => len(mad(m.p, nut.p, -1)) > .9)) { list.push(nut); i++; } }
    return list;
  }
  onGround(t, R) {
    const a = R() * 6.283, r = t.T.skirt * t.k + .2 + R() * 1.6, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r, y = W.height(x, z); if (y < W.WATER + .1) return null;
    const p = [x, y + NUT.size * .92, z]; W.field(p[0], p[1] + .1, p[2], o); if (o.d < NUT.size + .02) return null; // not inside a stone, trunk or fence
    return { p, up: norm([R() - .5, .9, R() - .5]), turn: R() * 6.283, limb: null };
  }
  onBranch(t, L, R) {
    const q = W.along(L, .3 + R() * .5), k = t.k; if (Math.abs(q.dy) > .6 || q.r * k < .022 || q.y * k > NUT.highest) return null;
    const p = [t.x + (q.x * t.c + q.z * t.s) * k, t.y + (q.y + q.r) * k + NUT.size * .9, t.z + (-q.x * t.s + q.z * t.c) * k]; W.field(...p, o); if (o.d < NUT.size * .7) return null;
    return { p, up: norm([(R() - .5) * .5, 1, (R() - .5) * .5]), turn: R() * 6.283, limb: L };
  }
  each(x, z, r, fn) { W.eachTree(x, z, r, t => { for (const n of this.of(t)) if (!n.taken) fn(n, t); }); }
  /* Call every frame; returns the nut just collected, or null */
  update(p) {
    if (!this.at || Math.hypot(p[0] - this.at[0], p[2] - this.at[2]) > 1) { this.at = p.slice(); this.near.length = 0; this.each(p[0], p[2], 7, n => this.near.push(n)); }
    for (const n of this.near) if (!n.taken && len(mad(n.p, p, -1)) < NUT.touch) { n.taken = true; this.count++; this.version++; return n; }
    return null;
  }
}
Object.assign(root, { Nuts, NUT });
})(typeof window === 'undefined' ? globalThis : window);
