/* Cats: behaviour and movement, no drawing. On the ground they walk on the height map; in a tree they
   cling to the same distance field as the squirrel, following the limbs towards it. */
(function (root) {
'use strict';
const W = root.World, { dot, cross, len, mul, mad, norm } = root.V, { clamp } = W;
const CAT = {
  notice: 8,        // attack when the squirrel is closer than this, give up when it is further (m)
  pause: .7,        // crouch and stare before the attack (s)
  run: root.TUNE.sprint, climb: root.TUNE.sprint * .82, stroll: .7, down: .9, // m/s: as fast as a sprinting squirrel on the ground, a little slower on trees
  thin: .045,       // branches thinner than this radius won't carry a cat (m)
  bite: .4,         // caught when the head gets this close (m)
  cell: 24, share: .6, // one possible cat per 24 x 24 m, this many of them exist
  safeStart: 15,    // no cats this close to the start (m)
};
const C = .1, F = W.out(), Y = [0, 1, 0]; // C: tracked point's height above the surface
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const axisOf = (t, L, m) => { const q = W.along(L, m / L.len), k = t.k, w = (a, b, c) => [a * t.c + c * t.s, b, -a * t.s + c * t.c], p = w(q.x * k, q.y * k, q.z * k); return { c: [p[0] + t.x, p[1] + t.y, p[2] + t.z], d: w(q.dx, q.dy, q.dz), r: q.r * k }; };
const angle = (from, to, d) => Math.atan2(dot(cross(from, to), d), dot(from, to)); // signed, about axis d
const radial = (p, a) => { const v = mad(p, a.c, -1); return norm(mad(v, a.d, -dot(v, a.d))); };
const turnTo = (a, b, k) => { const v = mad(mul(a, 1 - k), b, k); return len(v) < .05 ? a : norm(v); };

class Cat {
  constructor(x, z, seed) {
    this.rnd = W.rng(seed); this.p = [x, W.height(x, z) + C, z]; this.home = [x, 0, z]; this.up = Y.slice();
    const a = this.rnd() * 6.283; this.fwd = [Math.sin(a), 0, Math.cos(a)]; this.v = 0; this.look = 0; this.lookUp = 0;
    this.mode = 'ground'; this.tree = null; this.allow = new Set(); this.vel = [0, 0, 0]; this.coat = this.rnd() * 4 | 0; this.think = this.rnd() * 9; this.away = 0; this.stuck = 0; this.rest('sit');
  }
  rest(s) { this.state = s; this.t = s === 'walk' ? 12 : 3 + this.rnd() * 6; }
  get hunting() { return this.state === 'notice' || this.state === 'chase'; }
  get head() { return mad(mad(this.p, this.fwd, .2), this.up, .08); }
  update(dt, prey) { // prey: {p, tree, limb, m, air}
    const d = len(mad(prey.p, this.p, -1)); this.gap = d; this.think += dt; this.t -= dt;
    if (this.hunting ? d > CAT.notice : d < CAT.notice) {
      if (this.hunting) { this.state = this.mode === 'ground' ? 'look' : 'leave'; this.t = 2.5; this.home = this.p.slice(); }
      else { this.state = 'notice'; this.t = CAT.pause; }
    }
    if (this.state === 'notice' && this.t <= 0) this.state = 'chase';
    let speed = 0, dir = null;
    if (this.mode === 'air') this.fall(dt);
    else if (this.mode === 'tree') this.climb(dt, prey);
    else {
      if (this.state === 'chase') {
        const on = prey.tree; speed = CAT.run;
        const goal = on ? [on.x, 0, on.z] : mad(prey.p, prey.v, .12); dir = [goal[0] - this.p[0], 0, goal[2] - this.p[2]];
        if (on && Math.hypot(dir[0], dir[2]) < on.T.r0 * on.k + .75) { this.mode = 'tree'; this.tree = on; this.allow = new Set(); this.away = 0; this.stuck = 0; this.v = Math.min(this.v, CAT.climb); return this.climb(dt, prey); }
        if (!on && Math.hypot(dir[0], dir[2]) < .1) speed = 0;
      } else if (this.state === 'walk') {
        dir = [this.goal[0] - this.p[0], 0, this.goal[2] - this.p[2]]; speed = CAT.stroll; if (Math.hypot(dir[0], dir[2]) < .3 || this.t <= 0) this.rest(this.rnd() < .55 ? 'sit' : this.rnd() < .5 ? 'look' : 'lie');
      } else if (this.state === 'notice') dir = [prey.p[0] - this.p[0], 0, prey.p[2] - this.p[2]];
      else if (this.t <= 0) { const a = this.rnd() * 6.283, r = 2 + this.rnd() * 7; this.goal = [this.home[0] + Math.sin(a) * r, 0, this.home[2] + Math.cos(a) * r]; this.rest(this.rnd() < .75 ? 'walk' : 'look'); }
      this.roam(dt, dir, speed, this.state === 'chase' && prey.tree);
    }
    this.watch(dt, prey);
  }
  roam(dt, dir, speed, target) {
    this.v += (speed - this.v) * (1 - Math.exp(-(speed > this.v ? 4 : 7) * dt));
    if (dir && Math.hypot(dir[0], dir[2]) > .02) {
      dir = norm([dir[0], 0, dir[2]]);
      W.eachTree(this.p[0], this.p[2], 2.2, t => { if (t === target) return; // walk around trunks
        const x = t.x - this.p[0], z = t.z - this.p[2], ahead = x * dir[0] + z * dir[2], side = x * dir[2] - z * dir[0], r = t.T.r0 * t.k + .5; // side > 0: trunk is to one side
        if (ahead > 0 && ahead < r + 1.6 && Math.abs(side) < r) { const s = side > 0 ? -1 : 1, k = (1 - Math.abs(side) / r) * 1.6; dir = norm([dir[0] + dir[2] * s * k, 0, dir[2] - dir[0] * s * k]); } });
      const a = angle(norm([this.fwd[0], 0, this.fwd[2]]), dir, Y), m = clamp(a, -1, 1) * (1 - Math.exp(-(speed > 2 ? 9 : 3) * dt)) + Math.sign(a) * Math.min(Math.abs(a), .2 * dt), c = Math.cos(m), s = Math.sin(m);
      this.fwd = [this.fwd[0] * c + this.fwd[2] * s, this.fwd[1], this.fwd[2] * c - this.fwd[0] * s];
      if (speed < 2 && Math.abs(a) > 1) this.v *= .9;
    }
    const f = norm([this.fwd[0], 0, this.fwd[2]]); let x = this.p[0] + f[0] * this.v * dt, z = this.p[2] + f[2] * this.v * dt;
    W.eachTree(x, z, 1.5, t => { if (t === target) return; const dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1, r = t.T.r0 * t.k + .42; if (l < r) { x = t.x + dx / l * r; z = t.z + dz / l * r; } });
    this.p = [x, W.height(x, z) + C, z];
    const e = .15, n = norm([W.height(x - e, z) - W.height(x + e, z), 2 * e, W.height(x, z - e) - W.height(x, z + e)]); this.pose(dt, n, f, 9);
  }
  pose(dt, n, f, k) { this.up = turnTo(this.up, n, 1 - Math.exp(-k * dt)); const g = turnTo(this.fwd, f, 1 - Math.exp(-(k + 3) * dt)); this.fwd = norm(mad(g, this.up, -dot(g, this.up))); }
  /* Which way along the tree? Returns a direction and how far there is still to go. */
  route(prey) {
    const t = this.tree, L = F.limb, after = this.state !== 'leave' && prey.tree === t, chain = [];
    if (after) for (let B = prey.limb, m = prey.m; B; m = B.at, B = B.up) { if (B.type === W.TWIG || B.type === W.ROOT) continue; const max = W.thick(B, CAT.thin / t.k); if (m > max) { m = max; chain.length = 0; } chain.unshift({ B, m }); }
    for (const c of chain) this.allow.add(c.B);
    const inward = norm([t.x - this.p[0], 0, t.z - this.p[2]]);
    if (!L || L.type === W.ROOT) return { dir: after ? inward : mul(inward, -1), left: 9 };
    const m = F.s * L.len / (L.n - 1), a = axisOf(t, L, m), rad = radial(this.p, a), i = chain.findIndex(c => c.B === L), next = i >= 0 ? chain[i + 1] : null;
    const goal = i >= 0 ? chain[i].m : L.type === W.TRUNK ? (after ? chain[0]?.m ?? 0 : 0) : -.5, dm = (goal - m) * t.k; // no way on from here: back to where this limb started
    if (this.state === 'chase' && !next && i >= 0 && L === prey.limb && this.gap < .6) return { dir: norm(mad(prey.p, this.p, -1)), left: 9 }; // final lunge
    if (next && Math.abs(dm) < .3) { const o = axisOf(t, next.B, Math.min(next.B.len, a.r / t.k + .45)); return { dir: norm(mad(o.c, this.p, -1)), left: 9 }; }
    let side = 0;
    if (L.type === W.TRUNK) {
      if (next || i >= 0) { const to = next ? axisOf(t, next.B, Math.min(.8, next.B.len)).c : prey.p; side = clamp(angle(rad, radial(to, a), a.d) * 2.5, -1.2, 1.2); }
      const s = Math.sign(dm); // slip past branches that are in the way
      for (const B of t.T.limbs) { if (B.up !== L || B.type < W.BRANCH || B === next?.B) continue; const h = (B.at - m) * t.k * s; if (h < -.25 || h > .7) continue; const o = axisOf(t, B, Math.min(.6, B.len)), q = angle(radial(o.c, a), rad, a.d), wide = (o.r + .2) / a.r + .25; if (Math.abs(q) < wide) side += (q < 0 ? -1 : 1) * 1.5 * (1 - Math.abs(q) / wide) + (q < 0 ? -.3 : .3); }
    } else { const top = norm(mad(Y, a.d, -a.d[1])), off = angle(rad, top, a.d), edge = goal < 0 && m * t.k < a.r + .8; // walk on top; go around the side to get back onto the trunk
      side = clamp((edge ? off - Math.sign(off || 1) * 1.9 : off) * 2.5, -1.2, 1.2); }
    const last = i >= 0 && !next, fwd = last ? clamp(dm * 4, -1, 1) : Math.sign(dm), lat = cross(a.d, rad);
    return { dir: mad(mul(a.d, fwd), lat, side), left: last ? Math.abs(dm) + Math.abs(side) * .15 : 9 };
  }
  climb(dt, prey) {
    const t = this.tree, sense = () => W.field(this.p[0], this.p[1], this.p[2], F, this.allow);
    sense(); const high = this.p[1] - W.height(this.p[0], this.p[2]);
    if (this.state === 'chase' && prey.tree !== t && !prey.air) { this.away += dt; if (this.away > .35) return high > .6 ? this.hop(prey.p) : this.land(); } else this.away = 0;
    const r = this.route(prey), n0 = norm([F.x, F.y, F.z]);
    let speed = this.state === 'chase' ? CAT.climb * clamp(r.left * 3, 0, 1) : this.state === 'leave' ? CAT.down : 0; if (r.left < .06) speed = 0;
    this.v += (speed - this.v) * (1 - Math.exp(-8 * dt));
    let d = mad(r.dir, n0, -dot(r.dir, n0)), f = this.fwd; if (len(d) > .05) f = norm(d); // along the bark
    const m = Math.max(1, Math.ceil(this.v * dt / .02)), was = this.p; let n = n0;
    if (this.v > .02) for (let i = 0; i < m; i++) {
      this.p = mad(this.p, f, this.v * dt / m);
      for (let q = 0; q < 4; q++) { sense(); const e = F.d - C; if (Math.abs(e) < 1e-3) break; const g = Math.max(F.x * F.x + F.y * F.y + F.z * F.z, .25), s = clamp(e / g, -.06, .06); this.p = [this.p[0] - F.x * s, this.p[1] - F.y * s, this.p[2] - F.z * s]; }
      n = norm([F.x, F.y, F.z]); f = norm(mad(f, n, -dot(f, n)));
    }
    this.pose(dt, n, f, 10);
    this.stuck = speed > .3 && len(mad(this.p, was, -1)) < speed * dt * .3 ? this.stuck + dt : Math.max(0, this.stuck - dt * .5);
    if (this.trail === undefined || this.think > this.trail.t + 1.6) { if (this.trail && speed > .3 && this.trail.s === this.state && len(mad(this.p, this.trail.p, -1)) < .25) this.stuck = 9; this.trail = { p: this.p, t: this.think, s: this.state }; } // going in circles
    if (this.stuck > .8) { this.stuck = 0; this.trail = undefined; return high > .6 ? this.hop(this.state === 'chase' ? prey.p : mad(this.p, n, 2)) : this.land(); }
    const out = Math.hypot(this.p[0] - t.x, this.p[2] - t.z), after = this.state === 'chase' && prey.tree === t;
    if (!after && (!F.limb || F.limb.type === W.ROOT) && out > t.T.r0 * t.k + .5) this.land();
  }
  land() { this.mode = 'ground'; this.tree = null; if (this.state === 'leave') { this.home = this.p.slice(); this.rest('look'); } }
  hop(to) { // the only jump a cat makes: down to the ground
    const t = this.tree; let d = [to[0] - this.p[0], 0, to[2] - this.p[2]]; const o = norm([this.p[0] - t.x, 0, this.p[2] - t.z]), l = Math.hypot(d[0], d[2]); d = l > .1 ? norm(d) : o; if (dot(d, o) < .3) d = norm(mad(d, o, 1.1 - dot(d, o)));
    this.mode = 'air'; const h = Math.max(this.p[1] - W.height(this.p[0], this.p[2]), .1), s = Math.min(3.2, Math.max(l, 1) / Math.sqrt(2 * h / 9.8)); this.vel = [d[0] * s, 1.2, d[2] * s]; this.v = s;
  }
  fall(dt) {
    this.vel[1] -= 9.8 * dt; this.p = mad(this.p, this.vel, dt);
    W.eachTree(this.p[0], this.p[2], 1.5, t => { const dx = this.p[0] - t.x, dz = this.p[2] - t.z, l = Math.hypot(dx, dz) || 1, r = t.T.r0 * t.k + .42; if (l < r) { this.p[0] = t.x + dx / l * r; this.p[2] = t.z + dz / l * r; } });
    this.pose(dt, Y, norm([this.vel[0], 0, this.vel[2]]), 6);
    const g = W.height(this.p[0], this.p[2]) + C; if (this.p[1] <= g) { this.p[1] = g; this.landed = .35; this.v = Math.min(this.v, 2); this.land(); }
  }
  watch(dt, prey) { // where the head points, relative to the body
    this.landed = Math.max(0, (this.landed || 0) - dt); let a = 0, b = 0;
    if (this.hunting || this.gap < CAT.notice * 1.6) { const v = norm(mad(prey.p, this.head, -1)), r = cross(this.up, this.fwd); a = Math.atan2(dot(v, r), dot(v, this.fwd)); b = Math.asin(clamp(dot(v, this.up), -1, 1)); }
    else if (this.state === 'sit' || this.state === 'look') { a = Math.sin(this.think * .55) * 1.1 * (Math.sin(this.think * .23) > -.3 ? 1 : .2); b = Math.sin(this.think * .37) * .2 + .05; }
    const k = 1 - Math.exp(-(this.hunting ? 10 : 2.5) * dt); this.look += (clamp(a, -1.25, 1.25) - this.look) * k; this.lookUp += (clamp(b, -.6, .9) - this.lookUp) * k;
  }
}
class Cats {
  constructor(home) { this.home = home; this.list = new Map(); this.t = 0; this.prey = { p: [0, 0, 0], v: [0, 0, 0], tree: null, limb: null, m: 0, air: false }; }
  populate(p) {
    const n = 3, ci = Math.floor(p[0] / CAT.cell), cj = Math.floor(p[2] / CAT.cell);
    for (const [k, c] of this.list) if (flat(c.p, p) > 85) this.list.delete(k);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const k = i + ',' + j; if (this.list.has(k) || W.hash(i, j, 200) > CAT.share) continue;
      const x = (i + .15 + W.hash(i, j, 201) * .7) * CAT.cell, z = (j + .15 + W.hash(i, j, 202) * .7) * CAT.cell, d = flat([x, 0, z], p);
      if (d > 72 || Math.hypot(x - this.home[0], z - this.home[2]) < CAT.safeStart || (this.t > 1 && d < 40)) continue; this.list.set(k, new Cat(x, z, W.hash(i, j, 203) * 1e9)); }
  }
  /* returns the cat that caught the squirrel, or null */
  update(dt, me) {
    if (this.t === 0 || Math.floor(this.t * 2) !== Math.floor((this.t + dt) * 2)) this.populate(me.p);
    this.t += dt; const q = this.prey; q.p = me.p; q.v = me.vel; q.air = me.air;
    if (!me.air) { W.field(me.p[0], me.p[1], me.p[2], F); const L = F.limb && F.limb.type !== W.ROOT ? F.limb : null; q.limb = L; q.tree = L ? F.tree : null; q.m = L ? clamp(F.s / (L.n - 1), 0, 1) * L.len : 0; }
    let got = null; this.nearest = null;
    for (const c of this.list.values()) { c.update(dt, q); if (c.state === 'chase' && Math.min(len(mad(c.head, me.p, -1)), len(mad(c.p, me.p, -1)) + .08) < CAT.bite) got = c; if (c.hunting && (!this.nearest || c.gap < this.nearest.gap)) this.nearest = c; }
    return got;
  }
}
Object.assign(root, { Cat, Cats, CAT });
})(typeof window === 'undefined' ? globalThis : window);
