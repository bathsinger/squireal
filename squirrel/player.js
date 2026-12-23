/* Player: a squirrel that sticks to any surface of the World.
   The body point always sits `ride` metres off the nearest surface, so the camera can't clip.
   `up` follows the surface through a damped spring aimed slightly ahead of the run, and the
   view is carried along with it: running at a tree tips you smoothly up the trunk. */
(function (root) {
'use strict';
const W = root.World;
const TUNE = {
  ride: .14,        // eye height above the surface (m)
  walk: 2.2, sprint: 3.3, // m/s
  accel: 11,        // how fast speed reaches its target (1/s)
  turn: 4.6,        // most the surface may tilt under you (rad/s); tight curves slow you to keep it
  orbit: 2,         // most you go around a trunk or branch (rad/s)
  spring: 13,       // stiffness of the body tilt (1/s)
  gravity: 9,
  leap: 7.5, hop: 3.6, // launch speed towards the centre mark (m/s): fully charged, and just a tap
  reach: 8.5, near: 2.2, // furthest thing the mark can lock on to (m): fully charged, and just a tap
  charge: .8,       // hold the leap button this long for full strength (s)
  loft: .45,        // shortest flight time: even close targets get a proper arc (s)
  catch: .035,      // forgiveness when aiming at thin branches (m per metre of distance)
  settle: 1.4,      // on a thin branch the view eases back to straight ahead after this long untouched (s)
  levelling: 1.5,   // how fast it eases back to level there (1/s)
  level: .3, levelHeld: .9, // off the trees it eases back to level sooner (s): view let go, or finger or mouse still on it but not moving
  swim: .9, breath: 9, // swimming speed (m/s) and how long before drowning (s)
  slim: .1,         // branches thinner than this radius are walked along the top only (m)
  steer: 9, steerMax: 3.5, // turning the view in flight: strength (m/s2) and total per leap (m/s)
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const norm = a => mul(a, 1 / (len(a) || 1));
const spin = (v, r) => { // rotate v by rotation vector r
  const a = len(r); if (a < 1e-9) return v; const k = mul(r, 1 / a), c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
};
const between = (a, b, side) => { // rotation vector taking unit a to unit b
  const x = cross(a, b), s = len(x), c = dot(a, b);
  if (s < 1e-6) return c > 0 ? [0, 0, 0] : mul(side, Math.PI);
  return mul(x, Math.atan2(s, c) / s);
};
const F = W.out(), TIP = W.out();
const probe = p => W.field(p[0], p[1], p[2], F);
function settle(p) { // move p onto the ride height; returns {p, n}
  for (let i = 0; i < 5; i++) {
    probe(p); const e = F.d - TUNE.ride; if (Math.abs(e) < 1e-4) break;
    const q = Math.max(F.x * F.x + F.y * F.y + F.z * F.z, .25), m = W.clamp(e / q, -.08, .08);
    p = [p[0] - F.x * m, p[1] - F.y * m, p[2] - F.z * m];
  }
  return { p, n: norm([F.x, F.y, F.z]) };
}
class Player {
  constructor(x, z, face) {
    const s = settle([x, W.solid(x, z) + TUNE.ride, z]);
    this.p = s.p; this.n = s.n; this.up = this.level(s.n, true).slice(); this.vel = [0, 0, 0]; this.omega = [0, 0, 0];
    this.fwd = [Math.sin(face), 0, Math.cos(face)]; this.pitch = 0; this.grip = 1; this.air = false; this.airT = 0; this.steer = 0; this.eta = 0; this.goal = null; this.hold = 0; this.path = null; this.breath = TUNE.breath; this.wet = false; this.still = this.tipped = 0; this.stride = 0; this.charge = 0; this.power = 1;
    this.square(); this.where = 'Ground';
  }
  square() { this.up = norm(this.up); this.fwd = norm(mad(this.fwd, this.up, -dot(this.fwd, this.up))); }
  get right() { return cross(this.fwd, this.up); }
  get view() { return mad(mul(this.fwd, Math.cos(this.pitch)), this.up, Math.sin(this.pitch)); }
  look(yaw, pitch) { this.fwd = spin(this.fwd, mul(this.up, -yaw)); this.pitch = W.clamp(this.pitch - pitch, -1.45, 1.45); this.square(); this.moved = true; if (yaw || pitch) this.still = 0; if (pitch) this.tipped = 0; }
  get reach() { return W.lerp(TUNE.near, TUNE.reach, this.air ? this.power : this.charge || 1); } // while charging: how far it would go now
  update(dt, k) { // k: {f, s, sprint, hold: the leap button is down, jump: leap at full strength at once}
    dt = Math.min(dt, .05); let jump = k.jump; this.power = 1;
    if (this.air) this.power = this.airPower; else if (k.hold) this.charge = Math.min(1, this.charge + dt / TUNE.charge); else if (this.charge) { jump = true; this.power = this.charge; }
    let wish = mad(mul(this.fwd, k.f), this.right, k.s); const l = len(wish); if (l > 1) wish = mul(wish, 1 / l);
    wish = mul(wish, k.sprint ? TUNE.sprint : TUNE.walk);
    if (this.wet && !this.air) wish = mul(wish, TUNE.swim / (k.sprint ? TUNE.sprint : TUNE.walk) * (k.sprint ? 1.25 : 1));
    if (this.air) this.fly(dt); else this.run(dt, wish, jump);
    if (!k.hold || this.air) this.charge = 0;
    this.still += dt; this.tipped += dt; if (!this.air && !k.hold) this.lookAhead(dt, k.look ? TUNE.levelHeld : TUNE.level); // never while a leap is being aimed
    this.breath = this.wet && !this.air ? this.breath - dt : Math.min(TUNE.breath, this.breath + dt * 2);
    this.square();
  }
  run(dt, wish, jump) {
    const right = this.right;
    wish = spin(wish, between(this.up, this.n, right)); // steer in the real surface plane, not the lagging view's
    wish = this.keepOnTop(dt, this.orbit(wish));
    this.vel = mad(this.vel, mad(wish, this.vel, -1), 1 - Math.exp(-TUNE.accel * dt));
    this.vel = mad(this.vel, this.n, -dot(this.vel, this.n));
    probe(this.p); this.tag(F); this.brake();
    if (jump) return this.leap();
    // Look ahead along the surface: how much does it bend, and which way will be up?
    const v = len(this.vel), ahead = v * this.grip * 2 / TUNE.spring, a = { p: this.p, n: this.n, v: this.vel };
    let bend = 0;
    if (v > .05) {
      const m = Math.max(2, Math.ceil(Math.max(ahead, .04) / .04)), ds = Math.max(ahead, .04) / m;
      for (let i = 0; i < m; i++) { const n0 = a.n; this.step(a, ds / v); bend = Math.max(bend, len(between(n0, a.n, right)) / ds); }
    }
    this.grip += (Math.min(1, TUNE.turn / (bend * v + 1e-6)) - this.grip) * (1 - Math.exp(-22 * dt));
    const target = this.level(ahead > .01 ? a.n : this.n, this.where !== 'Trunk' && this.where !== 'Branch');
    const b = { p: this.p, n: this.n, v: this.vel }, m = Math.max(1, Math.ceil(v * dt / .012)), t = this.grip * dt / m;
    if (v > .001) for (let i = 0; i < m; i++) this.step(b, t);
    this.p = b.p; this.n = b.n; this.vel = b.v; this.stride += v * this.grip * dt;
    this.tilt(dt, target, TUNE.spring);
  }
  orbit(wish) { // around a trunk or branch you go slowly, along it at full speed
    probe(this.p); const L = F.limb, t = F.tree; if (!L || !t || L.type === W.ROOT) return wish;
    const q = W.along(L, W.clamp(F.s / (L.n - 1), 0, 1)), d = [q.dx * t.c + q.dz * t.s, q.dy, -q.dx * t.s + q.dz * t.c], side = cross(d, this.n), l = len(side); if (l < .3) return wish;
    const u = mul(side, 1 / l), v = dot(wish, u), most = TUNE.orbit * (q.r * t.k + TUNE.ride); return Math.abs(v) > most ? mad(wish, u, Math.sign(v) * most - v) : wish; }
  level(n, ground) { // which way is up for the view: off the trees it stays upright over slopes and bumps, except on steep rock
    const k = ground ? W.sstep(.45, .7, n[1]) : 0; return k ? norm(mad(mul(n, 1 - k), [0, 1, 0], k)) : n; }
  lookAhead(dt, wait) {
    const branch = this.path && this.hold > .8, ground = this.where !== 'Trunk' && this.where !== 'Branch'; if (!branch && !ground) return;
    // turning left or right, as the stick does all the time, does not hold off levelling
    const since = ground ? this.tipped - wait : this.still - TUNE.settle; if (since <= 0) return;
    const k = 1 - Math.exp(-(ground ? TUNE.levelling : 2.6) * Math.min(1, since / .6) * dt); this.pitch -= this.pitch * k;
    if (branch && this.along) { // face along the branch, whichever way is closer
      let d = this.along; d = norm(mad(d, this.up, -dot(d, this.up))); if (dot(d, this.fwd) < 0) d = mul(d, -1); this.fwd = spin(this.fwd, mul(between(this.fwd, d, this.up), k)); this.square(); }
  }
  keepOnTop(dt, wish) { // thin branches act like a path: run along them, never around
    probe(this.p); const tree = F.tree, want = len(wish); let best = null, top = -9;
    if (tree && F.limb && F.limb.type >= W.BRANCH) for (const b of W.branchesNear(tree, ...this.p, TUNE.ride + .07)) {
      // at a fork, follow the branch you are heading along
      const s = (want > .1 ? Math.abs(dot(wish, b.dir)) / want : 0) - b.d * 3 + (b.limb === this.path ? .15 : 0); if (s > top) { top = s; best = b; }
    }
    let k = 0; if (best) { const rise = Math.hypot(best.dir[0], best.dir[2]); k = (1 - W.sstep(TUNE.slim, TUNE.slim * 1.4, best.r)) * W.sstep(.2, .4, rise); }
    this.path = k > 0 ? best.limb : null; this.along = k > 0 ? best.dir : null; this.hold += (k - this.hold) * (1 - Math.exp(-9 * dt));
    if (!best || this.hold < .01) return wish;
    const d = best.dir, out = mad(this.p, best.c, -1), rad = norm(mad(out, d, -dot(out, d))), up = norm([-d[0] * d[1], 1 - d[1] * d[1], -d[2] * d[1]]);
    const off = Math.atan2(dot(cross(up, rad), d), dot(up, rad)), go = norm(mad(d, this.n, -dot(d, this.n)));
    const c = want > .1 ? dot(wish, go) / want : 0, run = want * Math.sign(c) * Math.min(1, Math.abs(c) * 1.5); // facing across the branch: no sideways step
    const path = mad(mul(go, run), norm(cross(d, rad)), -W.clamp(off * 4, -TUNE.orbit * 1.3, TUNE.orbit * 1.3) * (best.r + TUNE.ride));
    return mad(mul(wish, 1 - this.hold), path, this.hold);
  }
  step(b, t) { // slide along the surface; velocity turns with it
    const s = settle(mad(b.p, b.v, t)); b.v = spin(b.v, between(b.n, s.n, this.fwd)); b.p = s.p; b.n = s.n;
  }
  brake() { // ease to a stop at the end of a branch instead of flipping around its tip
    const L = F.limb; if (!L || L.type === W.ROOT) return;
    const left = (L.n - 1 - F.s) * L.len / (L.n - 1) * F.tree.k; if (left > .3) return;
    const q = W.along(L, 1), T = F.tree, d = [q.dx * T.c + q.dz * T.s, q.dy, -q.dx * T.s + q.dz * T.c], o = dot(this.vel, d);
    if (o > 0) this.vel = mad(this.vel, d, -o * (1 - W.clamp((left - .02) / .28, 0, 1)));
  }
  aim() { // what the centre mark points at: {q: point, d: distance} or null
    const D = this.view, own = this.from, o = TIP; let t = .1;
    while (t < this.reach) {
      const p = mad(this.p, D, t); W.field(p[0], p[1], p[2], o);
      const loose = o.limb && o.limb.type !== W.ROOT && !(own && own.limb === o.limb && own.tree === o.tree); // the ground and the limb you stand on need an exact hit
      if (o.d < (loose ? Math.max(.03, TUNE.catch * t) : .02)) { const q = mad(p, [o.x, o.y, o.z], -Math.max(o.d, 0)); return { q, d: t, limb: o.limb, tree: o.tree, thing: o.thing }; }
      t += W.clamp(o.d * .8, .03, .6);
    }
    return null;
  }
  target() { // a trunk or branch in reach that isn't the one underfoot
    if (!this.air) { probe(this.p); this.from = { limb: F.limb, tree: F.tree, thing: F.thing }; }
    const a = this.aim(); if (a && a.thing && a.thing !== this.from?.thing) return a; return a && a.limb && a.limb.type !== W.ROOT && !(a.limb === this.from?.limb && a.tree === this.from.tree) ? a : null;
  }
  leap() { // this.power: 0..1, from how long the button was held
    const speed = W.lerp(TUNE.hop, TUNE.leap, this.power); this.airPower = this.power;
    probe(this.p); this.from = { limb: F.limb, tree: F.tree, thing: F.thing };
    if (F.wet) { this.goal = null; this.moved = false; this.vel = mad(mul(this.fwd, 2.6), [0, 1, 0], 2.4); this.air = true; this.airT = 0; this.steer = 0; this.turning = false; this.where = 'In the air'; return; } // a weak hop out of the water
    const D = this.view, a = this.aim(), g = TUNE.gravity, n = this.n; let v;
    this.goal = null; this.moved = false;
    if (a) { // arcs that pass exactly through the mark: take the flattest that clears our own surface and isn't blocked
      const to = mad(a.q, this.p, -1), t0 = Math.max(a.d / speed, TUNE.loft); let best = 1e9;
      const arc = t => { const w = mul(to, 1 / t); w[1] += g * t / 2; return w; }; v = arc(t0); let T = t0;
      for (let t = t0, i = 0; i < 12 && t < t0 + 1; i++, t += .07) {
        const w = arc(t); if (dot(w, n) < 1.6) continue;
        const miss = this.missBy(w, t, a.q); if (miss < best - .15) { best = miss; v = w; T = t; } if (best < .35) break;
      }
      this.goal = a.q; this.eta = T;
    } else { const y = Math.max(D[1], 0); v = mul(D, speed * (1 - .2 * y)); v[1] += W.lerp(1.6, 3.4, this.power) * (1 - y); }
    const k = dot(v, n); if (k < 1.6) v = mad(v, n, 1.6 - k);
    this.vel = v; this.air = true; this.airT = 0; this.steer = TUNE.steerMax; this.turning = false; this.where = 'In the air';
  }
  missBy(v, t, q) { // fly the arc in the head: how far from q does it end?
    let p = mad(this.p, this.n, .02); v = v.slice(); const g = TUNE.gravity, h = .012;
    for (let s = 0; s < t; s += h) { p = mad(p, v, h); p[1] -= g * h * h / 2; v[1] -= g * h; W.field(p[0], p[1], p[2], TIP); if (TIP.d < TUNE.ride && v[0] * TIP.x + v[1] * TIP.y + v[2] * TIP.z < 0) break; }
    return len(mad(p, q, -1));
  }
  touchdown(s) { // will we hit something within s seconds? returns its surface direction
    let p = this.p, v = this.vel.slice();
    for (let t = 0; t < s;) {
      const h = .02; p = mad(p, v, h); v[1] -= TUNE.gravity * h; t += h; W.field(p[0], p[1], p[2], TIP);
      const n = norm([TIP.x, TIP.y, TIP.z]); if (TIP.d < TUNE.ride && dot(v, n) < 0) return this.level(n, !TIP.limb || TIP.limb.type === W.ROOT);
    }
    return null;
  }
  fly(dt) {
    this.airT += dt;
    const g = TUNE.gravity, land = this.airT > .06 ? this.touchdown(.3) : null;
    if (this.moved && !land) { // the view was turned: head for whatever the mark is on now
      this.moved = false; const a = this.aim(), D = this.view;
      this.goal = a && a.q; if (a) this.eta = a.d / W.clamp(dot(this.vel, D), 4, 20); this.turning = !a;
    }
    const was = this.p; let dv = null;
    if (!land && this.goal && this.eta > .1) { const to = mad(this.goal, this.p, -1); dv = mad(mul(to, 1 / this.eta), this.vel, -1); dv[1] += g * this.eta / 2; }
    else if (!land && this.turning) { const D = this.view, h = Math.hypot(this.vel[0], this.vel[2]), l = Math.hypot(D[0], D[2]); if (l > .2) dv = [D[0] / l * h - this.vel[0], 0, D[2] / l * h - this.vel[2]]; } // open air: only turn
    if (dv) { const l = len(dv), m = Math.min(l, TUNE.steer * dt, this.steer); if (l > 1e-6) { this.vel = mad(this.vel, dv, m / l); this.steer -= m; } }
    this.eta -= dt;
    const s = len(this.vel); if (s > 20) this.vel = mul(this.vel, 20 / s);
    const m = Math.ceil(s * dt / .03) || 1, h = dt / m;
    for (let i = 0; i < m; i++) {
      this.p = mad(this.p, this.vel, h); this.p[1] -= g * h * h / 2; this.vel[1] -= g * h; probe(this.p);
      const n = norm([F.x, F.y, F.z]), into = -dot(this.vel, n);
      if (F.d < TUNE.ride && (into > 0 || F.d < .05)) { // landed: keep the speed along the surface
        const c = settle(this.p); this.p = c.p; this.n = c.n; this.air = false; this.grip = 1; this.from = null;
        this.vel = mad(this.vel, c.n, -dot(this.vel, c.n)); const v = len(this.vel); if (v > TUNE.sprint) this.vel = mul(this.vel, TUNE.sprint / v);
        this.tag(F); this.tilt(dt, this.level(c.n, this.where !== 'Trunk' && this.where !== 'Branch'), TUNE.spring); return;
      }
    }
    if (land) return this.tilt(dt, land, 10); // feet first
    // Otherwise level the horizon while the view stays locked on its target
    let D = this.view; const goal = this.goal; // and the mark stays on the target as the arc rises and falls
    if (goal && len(mad(goal, this.p, -1)) > .8) D = norm(spin(D, between(norm(mad(goal, was, -1)), norm(mad(goal, this.p, -1)), this.up)));
    const y = W.clamp(D[1], -1, 1); let side = [-D[0] * y, 1 - D[1] * y, -D[2] * y];
    if (len(side) < .25) side = mad(this.up, D, -dot(this.up, D));
    const b = W.clamp(Math.asin(y), -1.1, 1.1); this.tilt(dt, norm(mad(mul(norm(side), Math.cos(b)), D, Math.sin(b))), 6);
    const c = W.clamp(dot(D, this.up), -.99, .99); this.pitch = Math.asin(c); this.fwd = mad(D, this.up, -c);
  }
  tilt(dt, target, w) { // critically damped spring; the view rides along
    const m = Math.ceil(dt / .009), h = dt / m;
    for (let i = 0; i < m; i++) {
      const e = between(this.up, target, this.right);
      this.omega = mad(mul(this.omega, 1 / (1 + 2 * w * h)), e, w * w * h / (1 + 2 * w * h));
      const r = mul(this.omega, h); this.up = spin(this.up, r); this.fwd = spin(this.fwd, r);
    }
  }
  get drowned() { return this.breath <= 0; }
  tag(f) { this.wet = f.wet; this.where = f.wet ? 'Water' : f.thing ? (f.thing.type ? 'Wood' : 'Stone') : !f.limb || f.limb.type === W.ROOT ? 'Ground' : f.limb.type === W.TRUNK ? 'Trunk' : 'Branch'; }
  get height() { return this.p[1] - TUNE.ride - W.solid(this.p[0], this.p[2]); }
}
root.Player = Player; root.TUNE = TUNE; root.V = { dot, cross, len, mul, mad, norm };
})(typeof window === 'undefined' ? globalThis : window);
