/* Cats: behaviour and movement, no drawing. On the ground they walk on the height map; in a tree they
   cling to the same distance field as the squirrel, following the limbs towards it. */
(function (root) {
'use strict';
const W = root.World, { dot, cross, len, mul, mad, norm } = root.V, { clamp } = W;
const CAT = {
  notice: 8,        // attack when the squirrel is closer than this, give up when it is further (m)
  pause: .6,        // crouch and stare before the attack (s)
  run: root.TUNE.sprint, climb: root.TUNE.sprint * .82, stroll: .7, down: .6, // m/s: as fast as a sprinting squirrel on the ground, a little slower on trees
  thin: .045,       // branches thinner than this radius won't carry a cat (m)
  bored: 5,         // after giving up on a squirrel it can't reach, no new attack for this long (s)
  bite: .4,         // caught when the head gets this close (m)
  cell: 24, share: .67, // one possible cat per 24 x 24 m, this many of them exist
  safeStart: 15,    // no cats this close to the start (m)
};
const NONE = new Set(), C = .1, F = W.out(), Y = [0, 1, 0]; // C: tracked point's height above the surface
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const axisOf = (t, L, m) => { const q = W.along(L, m / L.len), k = t.k, w = (a, b, c) => [a * t.c + c * t.s, b, -a * t.s + c * t.c], p = w(q.x * k, q.y * k, q.z * k); return { c: [p[0] + t.x, p[1] + t.y, p[2] + t.z], d: w(q.dx, q.dy, q.dz), r: q.r * k }; };
const angle = (from, to, d) => Math.atan2(dot(cross(from, to), d), dot(from, to)); // signed, about axis d
const radial = (p, a) => { const v = mad(p, a.c, -1); return norm(mad(v, a.d, -dot(v, a.d))); };
const turnTo = (a, b, k) => { const v = mad(mul(a, 1 - k), b, k); return len(v) < .05 ? a : norm(v); };

class Cat {
  constructor(x, z, seed) {
    this.rnd = W.rng(seed); this.p = [x, W.floor(x, z, 99) + C, z]; this.home = [x, 0, z]; this.up = Y.slice();
    const a = this.rnd() * 6.283; this.fwd = [Math.sin(a), 0, Math.cos(a)]; this.v = 0; this.look = 0; this.lookUp = 0;
    this.mode = 'ground'; this.tree = null; this.vel = [0, 0, 0]; this.coat = this.rnd() * 4 | 0; this.think = this.rnd() * 9; this.away = 0; this.stuck = 0; this.bored = 0; this.rest('sit');
  }
  rest(s) { this.state = s; this.t = s === 'walk' ? 12 : 3 + this.rnd() * 6; }
  get hunting() { return this.state === 'notice' || this.state === 'chase'; }
  get head() { return mad(mad(this.p, this.fwd, .2), this.up, .08); }
  update(dt, prey) { // prey: {p, tree, limb, m, air}
    const d = len(mad(prey.p, this.p, -1)); this.gap = d; this.think += dt; this.t -= dt; this.bored -= dt;
    if (this.hunting ? d > CAT.notice : d < CAT.notice && this.bored <= 0) {
      if (this.hunting) { this.state = this.mode === 'ground' ? 'look' : 'leave'; this.t = 2.5; this.home = this.p.slice(); }
      else { this.state = 'notice'; this.t = CAT.pause; }
    }
    if (this.state === 'notice' && this.t <= 0) this.state = 'chase';
    let speed = 0, dir = null;
    if (this.mode === 'tree') this.climb(dt, prey);
    else {
      if (this.state === 'chase') {
        const on = prey.tree; speed = CAT.run;
        const goal = on ? [on.x, 0, on.z] : mad(prey.p, prey.v, .12); dir = [goal[0] - this.p[0], 0, goal[2] - this.p[2]];
        if (on && Math.hypot(dir[0], dir[2]) < on.T.r0 * on.k + .75) { this.mode = 'tree'; this.tree = on; this.away = 0; this.stuck = 0; this.v = Math.min(this.v, CAT.climb); return this.climb(dt, prey); }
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
    const f = norm([this.fwd[0], 0, this.fwd[2]]), y0 = this.p[1] - C, free = (x, z) => { const h = W.floor(x, z, y0); return W.floor.dry && h - y0 < 1; };
    const e = .15, lim = v => clamp(v, -.45, .45), hx = W.floor(this.p[0] - e, this.p[2], y0) - W.floor(this.p[0] + e, this.p[2], y0), hz = W.floor(this.p[0], this.p[2] - e, y0) - W.floor(this.p[0], this.p[2] + e, y0), n = norm([lim(hx), 2 * e, lim(hz)]);
    const step = this.v * dt * Math.max(.8, n[1]); let go = f; W.floor(this.p[0], this.p[2], y0); const soaked = !W.floor.dry;
    if (soaked) { let best = -1e9; for (let i = 0; i < 12; i++) { const a = i * .5236, h = W.floor(this.p[0] + Math.sin(a), this.p[2] + Math.cos(a), y0); if (h > best) { best = h; go = [Math.sin(a), 0, Math.cos(a)]; } } this.v = Math.max(this.v, 1.4); } // fell in: straight for the shore
    else if (this.v > .01 && !free(this.p[0] + f[0] * .35, this.p[2] + f[2] * .35)) { // water ahead: along the edge, or stop
      go = null; for (const a of [.7, -.7, 1.3, -1.3]) { const c = Math.cos(a), s = Math.sin(a), d = [f[0] * c + f[2] * s, 0, f[2] * c - f[0] * s]; if (free(this.p[0] + d[0] * .4, this.p[2] + d[2] * .4)) { go = d; break; } }
      if (this.state === 'walk') { this.rest('sit'); go = null; } if (!go) this.v = 0; }
    let x = this.p[0] + (go ? go[0] * step : 0), z = this.p[2] + (go ? go[2] * step : 0);
    W.eachTree(x, z, 1.5, t => { if (t === target) return; const dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1, r = t.T.r0 * t.k + .42; if (l < r) { x = t.x + dx / l * r; z = t.z + dz / l * r; } });
    this.p = [x, y0 + clamp(W.floor(x, z, y0) - y0, -5 * dt, 5 * dt) + C, z]; // steps up and down take a moment
    W.field(x, this.p[1] + .2, z, F, NONE); if (F.thing?.type && F.d < .14 && Math.abs(F.y) < .6) { const k = Math.min(.14 - F.d, .08); this.p[0] += F.x * k; this.p[2] += F.z * k; } // posts and walls
    this.pose(dt, n, f, 9);
  }
  pose(dt, n, f, k) { this.up = turnTo(this.up, n, 1 - Math.exp(-k * dt)); const g = turnTo(this.fwd, f, 1 - Math.exp(-(k + 3) * dt)); this.fwd = norm(mad(g, this.up, -dot(g, this.up))); }
  /* Which way along the trunk? Cats never go out on branches: under a squirrel on a branch they wait just below its fork.
     Returns a direction and how far there is still to go. */
  route(prey) {
    const t = this.tree, L = F.limb, after = this.state !== 'leave' && prey.tree === t; let goal = 0, fork = null;
    if (after) { let B = prey.limb; goal = prey.m; while (B && B.type !== W.TRUNK) { goal = B.at; if (B.type !== W.ROOT) fork = B; B = B.up; } if (fork) goal -= .3 / t.k; if (B) goal = clamp(goal, 0, W.thick(B, CAT.thin / t.k)); }
    const inward = norm([t.x - this.p[0], 0, t.z - this.p[2]]);
    if (!L || L.type === W.ROOT) return { dir: after ? inward : mul(inward, -1), left: 9 };
    const m = F.s * L.len / (L.n - 1), a = axisOf(t, L, m), rad = radial(this.p, a); let side = 0;
    const dm = (goal - m) * t.k; if (after && !fork && this.state === 'chase' && this.gap < .6) return { dir: norm(mad(prey.p, this.p, -1)), left: 9 }; // final lunge
    if (after) side = clamp(angle(rad, radial(prey.p, a), a.d) * 2.5, -1.2, 1.2);
    const s = Math.sign(dm); // slip past branches that are in the way
    for (const B of t.T.limbs) { if (B.up !== L || B.type < W.BRANCH || B === fork) continue; const h = (B.at - m) * t.k * s; if (h < -.25 || h > .7) continue; const o = axisOf(t, B, Math.min(.6, B.len)), q = angle(radial(o.c, a), rad, a.d), wide = (o.r + .2) / a.r + .25; if (Math.abs(q) < wide) side += (q < 0 ? -1 : 1) * 1.5 * (1 - Math.abs(q) / wide) + (q < 0 ? -.3 : .3); }
    return { dir: mad(mul(a.d, after ? clamp(dm * 4, -1, 1) : s), cross(a.d, rad), side), left: after ? Math.abs(dm) + Math.abs(side) * .15 : 9 };
  }
  climb(dt, prey) {
    const t = this.tree, sense = () => W.field(this.p[0], this.p[1], this.p[2], F, NONE);
    sense(); const high = this.p[1] - W.height(this.p[0], this.p[2]);
    this.away = prey.tree !== t && !prey.air ? this.away + dt : 0; const gone = this.away > .35; // it went to another tree or the ground: climb down, no jumping
    if (gone && high <= .22 && this.state === 'chase') return this.land();
    if (this.slipping) return this.slip(dt);
    const r = this.route(prey), n0 = norm([F.x, F.y, F.z]);
    let speed = this.state === 'chase' && prey.tree !== t ? CAT.down : this.state === 'chase' ? CAT.climb * clamp(r.left * 3, 0, 1) : this.state === 'leave' ? CAT.down : 0; if (r.left < .06) speed = 0;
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
    if (this.stuck > .8) { this.stuck = 0; this.trail = undefined; if (high <= .6) return this.land(); if (this.state === 'chase' && !gone) { this.state = 'leave'; this.bored = CAT.bored; } else this.slipping = true; return; } // can't get there: give up; can't get down: feel the way back along the limbs
    const out = Math.hypot(this.p[0] - t.x, this.p[2] - t.z), after = this.state === 'chase' && prey.tree === t;
    if (!after && (!F.limb || F.limb.type === W.ROOT) && out > t.T.r0 * t.k + .5) this.land();
  }
  land() { this.mode = 'ground'; this.tree = null; this.slipping = null; if (this.state === 'leave') { this.home = this.p.slice(); this.rest('look'); } }
  /* The sure way down when feet get tangled at a fork: back along the middle line of each limb to the one it grew from */
  slip(dt) {
    const t = this.tree; let s = this.slipping; if (s === true) { W.field(this.p[0], this.p[1], this.p[2], F, NONE); const L = F.limb && F.limb.type !== W.ROOT ? F.limb : t.T.limbs[0]; s = this.slipping = { L, m: F.limb === L ? clamp(F.s / (L.n - 1), 0, 1) * L.len : 1, rad: norm([F.x, F.y, F.z]) }; }
    s.m -= CAT.down * dt / t.k; if (s.m < .1 && s.L.up) { s.m = s.L.at; s.L = s.L.up; }
    const a = axisOf(t, s.L, Math.max(s.m, 0)), side = mad(s.rad, a.d, -dot(s.rad, a.d)); s.rad = len(side) > .1 ? norm(side) : radial(this.p, a);
    const v = mad(mad(a.c, s.rad, a.r + C), this.p, -1), l = len(v), most = CAT.down * 1.6 * dt; this.p = mad(this.p, v, l > most ? most / l : 1); this.v = CAT.down;
    this.pose(dt, s.rad, mul(a.d, -1), 6); if (s.L.type === W.TRUNK && (s.m <= 0 || this.p[1] - W.height(this.p[0], this.p[2]) < .22)) this.land();
  }
  watch(dt, prey) { // where the head points, relative to the body
    let a = 0, b = 0;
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
      if (d > 72 || W.water(x, z) < 2 || Math.hypot(x - this.home[0], z - this.home[2]) < CAT.safeStart || (this.t > 1 && d < 40)) continue; this.list.set(k, new Cat(x, z, W.hash(i, j, 203) * 1e9)); }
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
