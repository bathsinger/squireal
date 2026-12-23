/* CatView: draws each cat as a few soft tubes (body, legs, tail) re-bent every frame, plus a head. */
window.CatView = function (THREE, scene, lite) {
'use strict';
const { lerp, clamp, noise } = World, { mad, mul, norm, cross, dot } = V, TAU = Math.PI * 2;
const COATS = [ // base, stripe, belly, eyes
  { a: '#b9793f', b: '#7a431c', w: '#f3dfc2', e: '#d9b51f' }, { a: '#8b8378', b: '#35302b', w: '#d8d0c4', e: '#a9c52e' },
  { a: '#2b2729', b: '#171416', w: '#3a3536', e: '#e0c21c' }, { a: '#6d7580', b: '#4b525c', w: '#aeb4bb', e: '#e09a1c' }];
function fur(c) { // across: around the body, up: along it
  const N = 256, cv = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = cv.getContext('2d'), im = g.createImageData(N, N), k = s => new THREE.Color(s).convertLinearToSRGB().toArray().map(v => v * 255), A = k(c.a), B = k(c.b), Wt = k(c.w);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, back = Math.cos(u * TAU) * .5 + .5, o = (y * N + x) * 4; // u = 0 is the spine
    const wave = Math.sin((v * 15 + noise(u * 8, v * 6, 301, 8, 6) * 1.1 + Math.abs(u - .5) * 1.5) * TAU), stripe = clamp(wave * 2 - .4, 0, 1) * clamp(back * 2 - .45, 0, 1), spine = clamp((back - .955) * 40, 0, 1), belly = clamp((.17 - back) * 9, 0, 1), hair = .86 + noise(u * 128, v * 24, 302, 128, 24) * .28;
    for (let i = 0; i < 3; i++) im.data[o + i] = clamp(lerp(lerp(A[i], B[i], Math.max(stripe, spine) * .9), Wt[i], belly) * hair, 0, 255); im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
/* ---------- Head: one shared shape per coat ---------- */
function headGeo(c) {
  const pos = [], nor = [], col = [], idx = [], P = new THREE.Vector3(), Nn = new THREE.Vector3(), nm = new THREE.Matrix3();
  const put = (g, m, paint) => { nm.getNormalMatrix(m); const base = pos.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i); const k = paint(P); P.applyMatrix4(m); Nn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); pos.push(P.x, P.y, P.z); nor.push(Nn.x, Nn.y, Nn.z); col.push(k.r, k.g, k.b); } for (const i of g.index.array) idx.push(base + i); };
  const at = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  const ball = new THREE.SphereGeometry(1, 28, 20), small = new THREE.SphereGeometry(1, 14, 10), A = new THREE.Color(c.a), B = new THREE.Color(c.b), Wt = new THREE.Color(c.w), t = new THREE.Color();
  put(ball, at(0, 0, 0, .06, .052, .058), p => { t.copy(A); const s = Math.sin(p.x * 17 + Math.sin(p.z * 5)) * .5 + .5; if (p.y > .35) t.lerp(B, s > .62 ? .85 : 0); else if (Math.abs(p.x) > .6 && Math.sin(p.y * 16) > .3) t.lerp(B, .7); if (p.y < -.45) t.lerp(Wt, .8); return t; });
  for (const s of [-1, 1]) {
    put(small, at(s * .011, -.0165, .049, .0165, .0125, .0165), () => t.copy(Wt)); // muzzle pads
    put(small, at(s * .027, .012, .0425, .0142, .0128, .0125, 0, s * .42), () => t.set('#120d0b')); // eye rims
    put(small, at(s * .031, -.012, .021, .026, .026, .031), p => t.copy(A).lerp(Wt, clamp(-p.y * 1.4 + p.z * .3, 0, .8))); // cheeks
    const e = new THREE.ConeGeometry(1, 1, 16, 5); put(e, at(s * .037, .062, -.004, .025, .056, .0125, -.12, s * .35, -s * .3), p => t.copy(A).lerp(B, p.y > .15 ? .5 : 0)); // ears
    const q = new THREE.ConeGeometry(1, 1, 12, 1); put(q, at(s * .0375, .058, .0045, .016, .042, .0075, -.12, s * .35, -s * .3), () => t.set('#c98a7c'));
  }
  put(small, at(0, -.028, .042, .012, .009, .015), () => t.copy(Wt)); put(small, at(0, -.0055, .0665, .0075, .0052, .006), () => t.set('#b0605a'));
  const hair = new THREE.CylinderGeometry(.35, 1, 1, 4, 1); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(hair, at(s * .045, -.013 - i * .004 + .004, .05 - i * .003, .0004, .062, .0004, 0, s * .35, -s * (1.35 + i * .14)), () => t.set('#efe9df')); // whiskers
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
function eyesGeo() { const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [], b = new THREE.SphereGeometry(1, 16, 12), m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const s of [-1, 1]) { m.compose(new THREE.Vector3(s * .0272, .012, .0455), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * .42, 0)), new THREE.Vector3(.0122, .0108, .0122)); const o = pos.length / 3, p = b.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); uv.push(v.x, v.y); v.applyMatrix4(m); pos.push(v.x, v.y, v.z); } for (const i of b.index.array) idx.push(o + i); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
const eyeGeo = eyesGeo();
const kits = COATS.map(c => ({ fur: new THREE.MeshLambertMaterial({ map: fur(c) }), head: headGeo(c), headMat: new THREE.MeshLambertMaterial({ vertexColors: true }),
  eye: new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c.e).convertLinearToSRGB() }, wide: { value: 1 } }, vertexShader: 'varying vec2 q; varying vec3 n; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 q; uniform vec3 c; void main(){ float r=length(q), p=smoothstep(.0,.12,abs(q.x)-.26*sqrt(max(0.,1.-q.y*q.y*1.3))); vec3 k=mix(vec3(.02),c*(1.15-.55*r),p); k=mix(k,vec3(.05),smoothstep(.86,.97,r)); k+=smoothstep(.2,.1,length(q-vec2(-.3,.38))); gl_FragColor=vec4(k,1.); }' }) }));

/* ---------- Tubes ---------- */
const TUBES = lite ? [[16, 12], [9, 7], [9, 7], [9, 7], [9, 7], [10, 6]] : [[22, 16], [13, 9], [13, 9], [13, 9], [13, 9], [16, 9]]; // body, 4 legs, tail: rings, sides
const RINGS = {}; for (const [, S] of TUBES) RINGS[S] = Float32Array.from({ length: S * 2 + 2 }, (_, i) => i % 2 ? Math.sin((i >> 1) / S * TAU) : Math.cos((i >> 1) / S * TAU));
const smooth = (P, t) => { // Catmull-Rom through [x, y, z, rx, ry] points
  const n = P.length - 1, f = clamp(t, 0, .99999) * n, i = Math.floor(f), u = f - i, a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[Math.min(i + 2, n)], o = [];
  for (let k = 0; k < 5; k++) o.push(.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); return o; };
function blank() { let n = 0; const uv = [], idx = []; for (const [r, s] of TUBES) { for (let i = 0; i < r; i++) for (let j = 0; j <= s; j++) uv.push(j / s, i / (r - 1) * (s === TUBES[0][1] ? 1 : .5)); for (let i = 0; i < r - 1; i++) for (let j = 0; j < s; j++) { const a = n + i * (s + 1) + j, b = a + s + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } n += r * (s + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
function tube(g, off, k, P) {
  const [R, S] = TUBES[k], pos = g.attributes.position.array, nor = g.attributes.normal.array; let o = off * 3, up = null;
  const Q = []; for (let i = 0; i < R; i++) Q.push(smooth(P, i / (R - 1)));
  for (let i = 0; i < R; i++) { const a = Q[Math.max(i - 1, 0)], b = Q[Math.min(i + 1, R - 1)], q = Q[i], T = norm(mad(b, a, -1).slice(0, 3));
    up = up ? norm(mad(up, T, -dot(up, T))) : norm(cross(T, [1, 0, 0])); if (dot(up, up) < .5) up = [0, 1, 0]; if (i === 0 && up[1] < 0 && k === 0) up = mul(up, -1);
    const side = cross(up, T), end = i === 0 || i === R - 1 ? .02 : i === 1 || i === R - 2 ? .72 : 1, tip = i < 2 ? -1 : i > R - 3 ? 1 : 0;
    const rx = Math.max(q[3], .004) * end, ry = Math.max(q[4], .004) * end, flat = end < .1, nx = (flat ? .01 : 1) / q[3], ny = (flat ? .01 : 1) / q[4], nt = tip * (flat ? 1 : 12), ring = RINGS[S];
    for (let j = 0; j <= S; j++, o += 3) { const c = ring[j * 2], s = ring[j * 2 + 1], a = c * ry, b = s * rx, A = c * ny, B = s * nx; // plain numbers: this runs a thousand times per cat and frame
      pos[o] = q[0] + up[0] * a + side[0] * b; pos[o + 1] = q[1] + up[1] * a + side[1] * b; pos[o + 2] = q[2] + up[2] * a + side[2] * b;
      const x = up[0] * A + side[0] * B + T[0] * nt, y = up[1] * A + side[1] * B + T[1] * nt, z = up[2] * A + side[2] * B + T[2] * nt, l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); nor[o] = x * l; nor[o + 1] = y * l; nor[o + 2] = z * l; } }
  return off + R * (S + 1);
}
const bend = (a, c, l1, l2, hint) => { // middle joint between a and c
  const v = mad(c, a, -1), d = Math.min(Math.hypot(...v), (l1 + l2) * .995), u = norm(v), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); return mad(mad(a, u, x), norm(mad(hint, u, -dot(hint, u))), h); };

/* ---------- Poses: hip y/z, chest y/z, neck lift, foot offsets, tail ---------- */
const POSE = {
  stand: { hy: .235, hz: -.155, cy: .232, cz: .125, head: .1, ff: .135, bf: -.16, tail: .06, wrap: 0, sag: .008 },
  sit: { hy: .085, hz: -.11, cy: .235, cz: .055, head: .115, ff: .085, bf: -.035, tail: -.09, wrap: 1, sag: -.02 },
  lie: { hy: .078, hz: -.15, cy: .088, cz: .12, head: .1, ff: .2, bf: -.05, tail: -.07, wrap: .8, sag: 0 },
  stalk: { hy: .175, hz: -.165, cy: .13, cz: .14, head: .045, ff: .18, bf: -.14, tail: -.06, wrap: 0, sag: -.01 },
  run: { hy: .215, hz: -.17, cy: .205, cz: .16, head: .05, ff: .15, bf: -.17, tail: .02, wrap: 0, sag: 0 },
  climb: { hy: .15, hz: -.17, cy: .145, cz: .15, head: .07, ff: .19, bf: -.16, tail: -.04, wrap: 0, sag: 0 } };
const poseOf = c => c.state === 'notice' ? 'stalk' : c.mode === 'tree' ? 'climb' : c.state === 'chase' ? 'run' : c.state === 'sit' ? 'sit' : c.state === 'lie' ? 'lie' : 'stand';
const X = new THREE.Vector3(), Yv = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler(), views = new Map();
class View {
  constructor(c) { const k = kits[c.coat]; this.g = blank(); this.root = new THREE.Group(); this.body = new THREE.Mesh(this.g, k.fur); this.head = new THREE.Group(); this.head.add(new THREE.Mesh(k.head, k.headMat), new THREE.Mesh(eyeGeo, k.eye)); this.head.scale.setScalar(1.08);
    this.body.castShadow = this.head.children[0].castShadow = this.body.receiveShadow = true; this.body.frustumCulled = false; this.root.add(this.body, this.head); this.root.scale.setScalar(1.12); scene.add(this.root); this.s = { ...POSE[poseOf(c)] }; this.at = c.p.slice(); this.ph = c.think; this.t = c.think; this.v = 0; this.up = c.up; this.fwd = c.fwd; }
  update(c, dt, redraw) {
    const s = this.s, to = POSE[poseOf(c)], k = 1 - Math.exp(-(c.hunting ? 11 : 4) * dt); for (const n in s) s[n] += (to[n] - s[n]) * k;
    this.t += dt; const jump = Math.hypot(...mad(c.p, this.at, -1)); this.at = jump > 3 ? c.p.slice() : mad(this.at, mad(c.p, this.at, -1), 1 - Math.exp(-22 * dt)); this.v += (c.v - this.v) * (1 - Math.exp(-10 * dt));
    const moving = clamp(this.v / .25, 0, 1), fast = clamp((this.v - 1.2) / 2, 0, 1), a = lerp(.075, .19, fast), duty = lerp(.62, .36, fast); this.ph += this.v * dt / (2 * a / duty) / 1.12;
    const root = mad(this.at, c.up, -.1); X.set(...cross(c.up, c.fwd)); Yv.set(...c.up); Z.set(...c.fwd); this.root.quaternion.setFromRotationMatrix(M.makeBasis(X, Yv, Z)); this.root.position.set(...root); if (!redraw) return; // far away the legs move every few frames
    const lope = Math.sin(this.ph * TAU) * fast * moving, breathe = Math.sin(this.t * 2.4) * .002, hy = s.hy + lope * .022, cy = s.cy - lope * .02, flex = Math.cos(this.ph * TAU) * fast * moving, hz = s.hz + flex * .025, cz = s.cz - flex * .015, sway = Math.sin(this.ph * TAU) * .008 * (1 - fast) * moving;
    const hip = [sway, hy, hz], chest = [-sway, cy, cz], up = s.head, hd = [-sway + Math.sin(c.look) * .018, cy + up, cz + .115 - up * .25];
    let o = tube(this.g, 0, 0, [[sway, hy - .012, hz - .075, .02, .025], [sway, hy, hz - .04, .055, .062], [sway, hy, hz + .015, .064, .076 + breathe], [0, lerp(hy, cy, .5) - s.sag + flex * .02, lerp(hz, cz, .52), .064 + breathe, .072 + breathe], [-sway, cy, cz - .015, .06, .078], [-sway, cy + .012, cz + .04, .046, .062], [hd[0] * .7, lerp(cy, hd[1], .6), lerp(cz + .04, hd[2] - .03, .6), .036, .043], [hd[0], hd[1] - .004, hd[2] - .012, .034, .036]]);
    const foot = (i, back) => { // where a paw is in its step
      const f = back ? (fast > .5 ? [0, .12] : [0, .5]) : (fast > .5 ? [.5, .62] : [.25, .75]), q = (((this.ph + f[i]) % 1) + 1) % 1, st = q < duty, z = st ? lerp(a, -a, q / duty) : lerp(-a, a, (1 - Math.cos((q - duty) / (1 - duty) * Math.PI)) / 2), y = st ? 0 : Math.sin((q - duty) / (1 - duty) * Math.PI) * lerp(.035, .07, fast); return [z * moving, y * moving]; };
    const narrow = c.mode === 'tree' ? .85 : 1;
    for (const i of [0, 1]) { const sd = i ? -1 : 1, [z, y] = foot(i, true), P = [sd * (.045 + s.wrap * .02) * narrow, .014 + y, s.bf + z], A = [sd * .038, hy - .012, hz + .005], h = [P[0], P[1] + .062, P[2] - .042], kn = bend(A, h, .125, .115, [sd * .15, .1, 1]);
      o = tube(this.g, o, 1 + i, [[A[0] * .7, A[1] + .02, A[2], .03, .045], [A[0], A[1] - .02, A[2] + .01, .04, .056], [kn[0], kn[1], kn[2], .027, .034], [h[0], h[1], h[2], .0135, .016], [P[0], P[1] + .012, P[2] - .012, .0135, .014], [P[0], P[1], P[2] + .03, .018, .0135], [P[0], P[1] - .002, P[2] + .048, .012, .01]]); }
    for (const i of [0, 1]) { const sd = i ? -1 : 1, [z, y] = foot(i, false), P = [sd * .036 * narrow, .014 + y, s.ff + z], A = [sd * .034, cy - .03, cz + .01], w = [P[0], P[1] + .03, P[2] - .008], el = bend(A, w, .1, .105, [sd * .1, 0, -1]);
      o = tube(this.g, o, 3 + i, [[A[0] * .8, A[1] + .03, A[2], .026, .04], [A[0], A[1] - .015, A[2] - .004, .03, .038], [el[0], el[1], el[2], .021, .024], [w[0], w[1], w[2], .0145, .015], [P[0], P[1] + .004, P[2] + .006, .0165, .015], [P[0], P[1], P[2] + .028, .0175, .013], [P[0], P[1] - .002, P[2] + .04, .011, .009]]); }
    const tail = [], lash = c.hunting ? 5.5 : 1.3, amp = c.hunting ? .06 : .035; for (let i = 0; i <= 6; i++) { const t = i / 6, w = s.wrap, curl = t * 2.6, sx = Math.sin(this.t * lash - t * 2.2) * amp * t, y0 = hy + .01 + s.tail * t * 1.3 + (s.tail > 0 ? t * t * .1 : 0);
      const free = [sx, Math.max(y0, .02), hz - .065 - t * .27], round = [Math.sin(curl) * .125 + sx * .3, lerp(hy - .03, .02, Math.min(1, t * 3)), hz - .035 - Math.cos(curl) * .06 + t * .05]; tail.push([lerp(free[0], round[0], w), lerp(free[1], round[1], w), lerp(free[2], round[2], w), lerp(.0185, .0115, t), lerp(.0185, .0115, t)]); }
    tube(this.g, o, 5, tail); this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
    this.head.position.set(hd[0] + Math.sin(c.look) * .02, hd[1] + .014, hd[2] + .022 * Math.cos(c.look)); this.head.quaternion.setFromEuler(E.set(-c.lookUp + (c.hunting ? .04 : .06), c.look, Math.sin(this.t * .5) * .05, 'YXZ'));
  }
  drop() { scene.remove(this.root); this.g.dispose(); }
}
const seen = new Set(); let tick = 0;
return { update(cats, eye, dt, dir) { seen.clear(); tick++;
  for (const c of cats) { const x = c.p[0] - eye.x, y = c.p[1] - eye.y, z = c.p[2] - eye.z, d = Math.hypot(x, y, z); if (d > (lite ? 48 : 55)) continue; seen.add(c); let v = views.get(c); if (!v) views.set(c, v = new View(c)); v.wait = (v.wait || 0) + dt; v.root.visible = !dir || d < 4 || x * dir.x + y * dir.y + z * dir.z > d * .2; if (!v.root.visible && v.ready) continue; v.update(c, Math.min(v.wait, .2), !v.ready || !lite || d < 9 || (tick + c.coat) % (d < 20 ? 2 : 4) === 0); v.wait = 0; v.ready = true; }
  for (const [c, v] of views) if (!seen.has(c)) { v.drop(); views.delete(c); } } };
};
