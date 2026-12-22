/* Forest: draws the World. Tree meshes are pulled onto the same distance field the player runs on. */
window.Forest = function (THREE, scene, renderer, lite) { // lite: shorter view and smaller shadows, for phones
'use strict';
const W = World, { lerp, clamp, sstep, noise, hash } = W;
const HAZE = [.80, .83, .78], SUN = new THREE.Vector3(.62, .58, .53).normalize();

/* ---------- Textures, all painted in code ---------- */
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const finish = (t, color) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (color) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
function bark(pine) {
  const N = 512, H = new Float32Array(N * N), col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, w1 = noise(u * 6, v * 6, 21, 6) * 1.1, w2 = noise(u * 5, v * 5, 22, 5) * 1.3;
    const fold = (n, k) => sstep(0, k, Math.abs(2 * n - 1)); // dark cracks where the noise crosses its middle
    const main = pine ? fold(noise(u * 7 + w1, v * 5 + w2, 23, 7, 5), .32) * (.55 + .45 * noise(u * 14, v * 22, 24, 14, 22))
      : fold(noise(u * 13 + w1, v * 3 + w2 * .5, 23, 13, 3), .42) * (.5 + .3 * noise(u * 26 + w2, v * 7, 24, 26, 7) + .2 * fold(noise(u * 17 + w2, v * 9 + w1, 25, 17, 9), .5));
    H[y * N + x] = main * .62 + noise(u * 70, v * 14, 26, 70, 14) * .26 + noise(u * 150, v * 90, 27, 150, 90) * .14;
  }
  const lo = pine ? [58, 36, 27] : [50, 41, 33], hi = pine ? [198, 138, 98] : [186, 166, 140];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4, h = H[y * N + x], t = clamp(h * 1.15, 0, 1), m = noise(x / N * 8, y / N * 8, 28, 8);
    for (let c = 0; c < 3; c++) col[o + c] = lerp(lo[c], hi[c], t) * lerp(.86, 1.12, m); col[o + 3] = 255;
    const dx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], dy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x], l = Math.hypot(dx * 5, dy * 5, 1);
    nor[o] = 127 - dx * 5 / l * 127; nor[o + 1] = 127 - dy * 5 / l * 127; nor[o + 2] = 127 + 127 / l; nor[o + 3] = 255;
  }
  return [finish(new THREE.DataTexture(col, N, N), true), finish(new THREE.DataTexture(nor, N, N))];
}
const leafPath = (c, s) => { c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * .62, -s * .5, s * .5, s * .5, 0, s); c.bezierCurveTo(-s * .5, s * .5, -s * .62, -s * .5, 0, -s); };
function litter() { // forest floor: soil, needles, twigs, fallen leaves
  const N = 1024, cv = canvas(N, N), c = cv.getContext('2d'), R = W.rng(5);
  c.fillStyle = '#4a3a29'; c.fillRect(0, 0, N, N);
  const put = (x, y, r, f) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -60 && x + ox < N + 60 && y + oy > -60 && y + oy < N + 60) { c.save(); c.translate(x + ox, y + oy); c.rotate(r); f(); c.restore(); } };
  for (let i = 0; i < 9000; i++) { const s = 2 + R() * 7, l = 14 + R() * 26; put(R() * N, R() * N, R() * 6.3, () => { c.fillStyle = `hsla(${24 + R() * 16},${22 + R() * 22}%,${l}%,.5)`; c.fillRect(-s, -s / 2, s * 2, s); }); }
  c.lineCap = 'round';
  for (let i = 0; i < 2600; i++) put(R() * N, R() * N, R() * 6.3, () => { const l = 10 + R() * 22; c.strokeStyle = `hsla(${28 + R() * 14},38%,${24 + R() * 30}%,.8)`; c.lineWidth = 1 + R() * 1.6; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, R() * 8 - 4, l, 0); c.stroke(); });
  for (let i = 0; i < 900; i++) { const s = 13 + R() * 17, h = 18 + R() * 24, li = 25 + R() * 24; put(R() * N, R() * N, R() * 6.3, () => {
    c.scale(.7 + R() * .4, 1); c.fillStyle = 'rgba(20,12,6,.35)'; c.translate(2, 3); leafPath(c, s); c.fill(); c.translate(-2, -3);
    c.fillStyle = `hsl(${h},${38 + R() * 26}%,${li}%)`; leafPath(c, s); c.fill(); c.strokeStyle = `hsla(${h},40%,${li + 14}%,.6)`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -s); c.lineTo(0, s * 1.2); c.stroke(); }); }
  return finish(new THREE.CanvasTexture(cv), true);
}
function spray(pine) { // one card of foliage
  const N = 512, cv = canvas(N, N), c = cv.getContext('2d'), R = W.rng(pine ? 31 : 30);
  c.translate(N / 2, N); c.lineCap = 'round';
  if (pine) {
    const shoot = (x, y, a, l, d) => { c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = '#6a5138'; c.lineWidth = 5 - d * 1.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -l); c.stroke();
      for (let i = 8; i < l + 6; i += 4.6) for (const s of [-1, 1]) { const g = 150 + R() * 90, n = (30 + R() * 14) * (1 - .4 * i / l); c.strokeStyle = `rgb(${g * .8},${g * .9},${g * .62})`; c.lineWidth = 2.2; c.beginPath(); c.moveTo(0, -i); c.lineTo(s * n * .8, -i - n * .75); c.stroke(); }
      c.restore(); };
    shoot(0, 0, 0, 430, 0); for (let i = 0; i < 9; i++) shoot(0, -40 - i * 38, (i % 2 ? 1 : -1) * (.75 + R() * .2), 210 - i * 15, 1);
  } else {
    const tw = []; const twig = (x, y, a, l, d) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; c.strokeStyle = '#6b5640'; c.lineWidth = 5 - d * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke();
      for (let t = .3; t <= 1.01; t += d ? .22 : .2) tw.push([lerp(x, X, t), lerp(y, Y, t), a + (tw.length % 2 ? 1 : -1) * (.5 + R() * .7)]);
      if (d < 1) for (let i = 0; i < 6; i++) twig(lerp(x, X, .2 + i * .13), lerp(y, Y, .2 + i * .13), a + (i % 2 ? 1 : -1) * (.7 + R() * .35), l * .46, 1); };
    twig(0, 0, 0, 400, 0);
    for (const [x, y, a] of tw) { const s = 25 + R() * 13, l = 168 + R() * 87; c.save(); c.translate(x, y); c.rotate(a); c.translate(0, -s); c.scale(1.15, 1);
      const g = c.createLinearGradient(-s, 0, s, 0); g.addColorStop(0, `rgb(${l},${l * .97},${l * .8})`); g.addColorStop(.5, `rgb(${l * .82},${l * .8},${l * .66})`); g.addColorStop(1, `rgb(${l * .95},${l * .9},${l * .74})`);
      c.fillStyle = g; leafPath(c, s); c.fill(); c.strokeStyle = 'rgba(90,60,20,.45)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -s * .9); c.lineTo(0, s * 1.2); c.stroke(); c.restore(); }
  }
  // bleed colour into the transparent pixels so edges don't go dark
  const im = c.getImageData(0, 0, N, N), d = im.data, f = pine ? [125, 145, 100] : [205, 195, 160]; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = f[0]; d[i + 1] = f[1]; d[i + 2] = f[2]; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), N, N); t.flipY = true; finish(t, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
const PATCH = 34, mossAt = (x, z) => noise(x / PATCH * 8, z / PATCH * 8, 70, 8) * .7 + noise(x / PATCH * 32, z / PATCH * 32, 71, 32) * .3;
function patches() { const N = 256, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; d[o] = 255 * mossAt((x + .5) / N * PATCH, (y + .5) / N * PATCH); d[o + 1] = 255 * noise(x / 8, y / 8, 72, 32); d[o + 3] = 255; } return finish(new THREE.DataTexture(d, N, N)); }

/* ---------- Materials ---------- */
const U = { time: { value: 0 }, floorTex: { value: litter() }, patchTex: { value: patches() }, eye: { value: new THREE.Vector3() } };
const FLOOR = `uniform sampler2D floorTex, patchTex; varying vec3 wPos; float meadow=0.;
vec3 floorColor(vec2 p){ vec3 a=texture2D(floorTex,p*.8).rgb, b=texture2D(floorTex,mat2(.8,.6,-.6,.8)*p*.29+.37).rgb; vec4 n=texture2D(patchTex,p/${PATCH}.);
  vec3 c=mix(a,b,.4)*mix(.8,1.25,n.g); float l=dot(c,vec3(.33)); return mix(c, vec3(.55,.72,.2)*(l*1.5+.02), max(smoothstep(.46,.62,n.r+l*.25),meadow)*.8); }
`;
const worldPos = `#include <project_vertex>
 vec4 wq=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 wq=instanceMatrix*wq;
 #endif
 wPos=(modelMatrix*wq).xyz;`;
function barkMat(pine) {
  const [map, normalMap] = bark(pine), m = new THREE.MeshLambertMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.1, 1.1) });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute float soil; varying float vSoil; varying vec3 wPos; varying float vUp;\n' + s.vertexShader.replace('#include <project_vertex>', worldPos + `vSoil=soil; vUp=normal.y;`);
    s.fragmentShader = 'varying float vSoil; varying float vUp;\n' + FLOOR + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float mo=texture2D(patchTex,wPos.xz*.35+wPos.y*.21).g, bl=dot(diffuseColor.rgb,vec3(.33));
      diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.5,.66,.2)*(bl*1.35+.02), smoothstep(.25,.95,vUp*.55+mo*.55+.05)*.75*(1.-vSoil));
      diffuseColor.rgb=mix(diffuseColor.rgb, floorColor(wPos.xz), smoothstep(.3,.8,vSoil+(bl-.15)*.6));`)
      .replace('#include <normal_fragment_maps>', `vec3 flatN=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,flatN,smoothstep(.3,.8,vSoil)));`); };
  return m;
}
const bothSides = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
function leafMat(pine) {
  const m = new THREE.MeshLambertMaterial({ map: spray(pine), alphaTest: pine ? .28 : .3, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'uniform float time; varying vec3 wPos;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sw=uv.y*.045; transformed+=vec3(sin(time*1.7+position.x*1.9+position.y),sin(time*2.3+position.z*2.1)*.6,cos(time*1.4+position.y*1.3+position.z))*sw;`).replace('#include <project_vertex>', worldPos);
    s.fragmentShader = 'uniform vec3 eye; varying vec3 wPos;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', bothSides).replace('#include <map_fragment>', `
      if(distance(wPos,eye)<.22+.3*fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.99,78.23)))*43758.5)) discard; // leaves part around your face
      #include <map_fragment>`).replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*vec3(.20,.17,.09); // light through the leaf
      #include <opaque_fragment>`); };
  return m;
}
const mats = [barkMat(false), barkMat(true)], leafMats = [leafMat(false), leafMat(true)];
const floorMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
floorMat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
  s.vertexShader = 'attribute float glade; varying float vGlade; varying vec3 wPos;\n' + s.vertexShader.replace('#include <project_vertex>', worldPos + 'vGlade=glade;');
  s.fragmentShader = 'varying float vGlade;\n' + FLOOR + s.fragmentShader.replace('#include <map_fragment>', 'meadow=vGlade;diffuseColor.rgb*=floorColor(wPos.xz);'); };

/* ---------- Tree meshes ---------- */
const S = W.out();
const ev = (T, x, y, z, want) => { S.d = y; S.x = 0; S.y = 1; S.z = 0; W.treeDist(T, x, y, z, S, want); return S; };
function treeGeo(T, lod) {
  const pos = [], nor = [], uv = [], soil = [], idx = [];
  const add = (x, y, z, u, v, g) => { const l = Math.hypot(S.x, S.y, S.z) || 1; pos.push(x, y, z); nor.push(S.x / l, S.y / l, S.z / l); uv.push(u, v); soil.push(g); };
  const stitch = (base, rows, n) => { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < n; j++) { const a = base + i * (n + 1) + j, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } };
  T.limbs.forEach((B, bi) => {
    if (B.type === W.ROOT) return; const trunk = B.type === W.TRUNK;
    const n = trunk ? (lod ? 20 : 72) : B.type === W.BRANCH ? (lod ? (B.p[3] > .15 ? 7 : 5) : B.p[3] > .15 ? 20 : 14) : (lod ? 3 : 9), base = pos.length / 3; let rows = 0;
    const rep = trunk ? Math.max(5, Math.round(T.r0 * 14)) : B.p[3] > .15 ? 4 : B.p[3] > .07 ? 2 : 1, scale = 4;
    if (trunk) { // the root flare and the ground around it: rays from a circle out in the open, swept from "down" to "in"
      const A = T.skirt, Y = .75, m = lod ? 6 : 26;
      for (let i = 0; i <= m; i++, rows++) { const f = i / m * Math.PI / 2, dr = -Math.sin(f), dy = -Math.cos(f);
        for (let j = 0; j <= n; j++) { const a = -j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let t = 0, r = A, y = Y;
          for (let q = 0; q < 60; q++) { ev(T, r * c, y, r * s, bi); if (S.d < .0008) break; t += S.d * .85; r = A + dr * t; y = Y + dy * t; }
          add(r * c, i ? y + .003 : -.03, r * s, j / n * rep, (y - (r - .3) * (y < .4 ? 1 : 0)) * scale / 2, i ? S.ground : 1); } }
    }
    const step = trunk ? (lod ? .8 : .16) : lod ? .5 : .11, m = Math.max(3, Math.ceil(B.len / step)), t0 = trunk ? (.75 + .3) / (T.H + .3) : 0;
    let q0 = W.along(B, 0), ux, uy, uz; { const k = Math.abs(q0.dy) > .9 ? [1, 0, 0] : [0, 1, 0]; ux = k[1] * q0.dz - k[2] * q0.dy; uy = k[2] * q0.dx - k[0] * q0.dz; uz = k[0] * q0.dy - k[1] * q0.dx; }
    if (trunk) { ux = 1; uy = 0; uz = 0; }
    for (let i = trunk ? 1 : 0; i <= m + 2; i++, rows++) {
      const t = Math.min(1, t0 + (1 - t0) * i / m), q = W.along(B, t); let d = ux * q.dx + uy * q.dy + uz * q.dz; ux -= q.dx * d; uy -= q.dy * d; uz -= q.dz * d; d = Math.hypot(ux, uy, uz); ux /= d; uy /= d; uz /= d;
      const vx = q.dy * uz - q.dz * uy, vy = q.dz * ux - q.dx * uz, vz = q.dx * uy - q.dy * ux, cap = i - m, cr = cap > 0 ? (cap === 1 ? .7 : 0) : 1, ce = cap > 0 ? (cap === 1 ? .7 : 1) * q.r : 0;
      for (let j = 0; j <= n; j++) {
        const a = j / n * Math.PI * 2, c = Math.cos(a) * q.r * cr, s = Math.sin(a) * q.r * cr; let x = q.x + ux * c + vx * s + q.dx * ce, y = q.y + uy * c + vy * s + q.dy * ce, z = q.z + uz * c + vz * s + q.dz * ce;
        let moved = 0; for (let k = 0; k < 4; k++) { ev(T, x, y, z, bi); const g = Math.max(S.x * S.x + S.y * S.y + S.z * S.z, .3), e = clamp(S.d / g, -B.k * .5 - moved, B.k * .5 + moved); if (Math.abs(e) < 2e-4) break; x -= S.x * e; y -= S.y * e; z -= S.z * e; moved -= Math.abs(e); if (moved < -B.k) break; }
        const sink = .014 * (1 - S.own); // whichever limb owns the spot shows; the other tucks under
        add(x - S.x * sink, y - S.y * sink, z - S.z * sink, j / n * rep, (trunk ? q.y : t * B.len) * scale / 2, 0);
      }
    }
    stitch(base, rows, n);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('soil', new THREE.Float32BufferAttribute(soil, 1)); g.setIndex(idx);
  return g;
}
function leafGeo(T) {
  const pos = [], nor = [], uv = [], idx = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q2 = new THREE.Quaternion();
  for (const l of T.leaves) {
    d.set(l.dx + (l.a - .5) * 1.5, l.dy + (l.b - .5) * (T.pine ? .5 : 1.2) + (T.pine ? .05 : .1), l.dz + (l.c - .5) * 1.5).normalize();
    q.setFromUnitVectors(up, d); q2.setFromAxisAngle(up, T.pine ? (l.a - .5) * 1.2 + Math.atan2(l.dx, l.dz) : l.a * 6.28); q.multiply(q2);
    const b = pos.length / 3, n = v.set(l.x, (l.y - T.H * .55) * .8, l.z).normalize().multiplyScalar(.6).add(up).normalize().clone();
    for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { v.set(x * l.s, y * l.s, 0).applyQuaternion(q); pos.push(l.x + v.x, l.y + v.y, l.z + v.z); nor.push(n.x, n.y, n.z); uv.push(x + .5, y); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const VIEW = lite ? 50 : 74, NEAR = lite ? 12 : 19, kinds = [];
const inst = (g, m, n, cast) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; o.count = 0; scene.add(o); return o; };
function buildKind(i) {
  const T = W.PROTOS[i], p = +T.pine, lg = leafGeo(T), k = { near: inst(treeGeo(T, 0), mats[p], 24, true), far: inst(treeGeo(T, 1), mats[p], 160, false), ln: inst(lg, leafMats[p], 24, true), lf: inst(lg, leafMats[p], 160, false) };
  k.lf.receiveShadow = k.far.receiveShadow = false; kinds[i] = k;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const AUTUMN = [[.95, .55, .12], [.98, .72, .2], [.80, .34, .10], [.62, .62, .2], [.9, .62, .18]];
function placeTrees(eye, dir) {
  for (const k of kinds) k.near.count = k.far.count = k.ln.count = k.lf.count = 0;
  W.eachTree(eye.x, eye.z, VIEW, t => {
    const dx = t.x - eye.x, dz = t.z - eye.z, d = Math.hypot(dx, dz); if (d > VIEW) return;
    const near = d < NEAR, k = kinds[t.T.id]; if (!near && (dx * dir.x + dz * dir.z + (t.y + 5 - eye.y) * dir.y) < -9) return;
    M.compose(P3.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.a), S3.setScalar(t.k));
    const a = near ? k.near : k.far, b = near ? k.ln : k.lf; if (a.count >= a.instanceMatrix.count) return;
    a.setMatrixAt(a.count++, M); b.setMatrixAt(b.count, M);
    if (t.T.pine) C.setRGB(.24 + t.tint * .12, .36, .22); else { const c = AUTUMN[t.tint * 5 | 0], f = .85 + (t.tint * 5 % 1) * .25; C.setRGB(c[0] * f, c[1] * f, c[2] * f); }
    b.setColorAt(b.count++, C);
  });
  for (const k of kinds) for (const m of [k.near, k.far, k.ln, k.lf]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}

/* ---------- Ground, grass and fallen leaves in chunks around you ---------- */
function ring(size, reach, make) {
  const live = new Map();
  return (x, z, budget) => {
    const n = Math.ceil(reach / size), ci = Math.floor(x / size), cj = Math.floor(z / size), want = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = ci + i, b = cj + j, nx = clamp(x, a * size, a * size + size) - x, nz = clamp(z, b * size, b * size + size) - z, d = Math.hypot(nx, nz); if (d < reach) want.push([d, a, b, a + ',' + b]); }
    want.sort((p, q) => p[0] - q[0]);
    for (const [, a, b, key] of want) if (!live.has(key)) { if (budget-- <= 0) break; const o = make(a * size, b * size, a, b); live.set(key, o); for (const m of o) scene.add(m); }
    if (live.size > want.length + 6) for (const [key, o] of live) { const [a, b] = key.split(',').map(Number); if (Math.hypot((a + .5) * size - x, (b + .5) * size - z) > reach + size * 1.5) { for (const m of o) { scene.remove(m); m.isInstancedMesh ? m.dispose() : m.geometry.dispose(); } live.delete(key); } }
    return budget > 0;
  };
}
const G = 48, floorIdx = []; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + G + 1; floorIdx.push(a, b, a + 1, a + 1, b, b + 1); }
const floorIndex = new THREE.Uint16BufferAttribute(floorIdx, 1);
const ground = ring(16, VIEW + 4, (x0, z0) => {
  const n = G + 3, e = 16 / G, H = new Float32Array(n * n), pos = new Float32Array((G + 1) ** 2 * 3), nor = new Float32Array(pos.length), gl = new Float32Array((G + 1) ** 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = W.height(x0 + (i - 1) * e, z0 + (j - 1) * e);
  for (let j = 0, o = 0; j <= G; j++) for (let i = 0; i <= G; i++, o += 3) { const q = (j + 1) * n + i + 1, dx = (H[q - 1] - H[q + 1]) / (2 * e), dz = (H[q - n] - H[q + n]) / (2 * e), l = Math.hypot(dx, 1, dz);
    gl[o / 3] = W.glade(x0 + i * e, z0 + j * e); pos[o] = i * e; pos[o + 1] = H[q]; pos[o + 2] = j * e; nor[o] = dx / l; nor[o + 1] = 1 / l; nor[o + 2] = dz / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('glade', new THREE.BufferAttribute(gl, 1)); g.setIndex(floorIndex);
  const m = new THREE.Mesh(g, floorMat); m.position.set(x0, 0, z0); m.receiveShadow = true; return [m];
});
function tuftGeo() {
  const pos = [], col = [], nor = [], idx = [], R = W.rng(3);
  for (let b = 0; b < 6; b++) { const a = b / 6 * 6.28 + R(), c = Math.cos(a), s = Math.sin(a), h = .6 + R() * .4, bend = .25 + R() * .4, w = .045, o = pos.length / 3, sx = c * .12 * R(), sz = s * .12 * R();
    for (const [t, k] of [[0, 1], [.5, .8], [1, 0]]) for (const q of k ? [-1, 1] : [0]) { pos.push(sx + c * bend * t * t - s * w * k * q, h * t, sz + s * bend * t * t + c * w * k * q); const l = .35 + t * .65; col.push(l, l, l); nor.push(c * .3, .95, s * .3); }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
function fallenGeo() { // a curled leaf, 1 unit long
  const pos = [], nor = [], idx = [], n = 6; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * Math.pow(t, .8)) * .3, y = .16 * (2 * t - 1) ** 2; for (const q of [-1, 0, 1]) { pos.push(q * w, y + Math.abs(q) * w * .45, t - .5); nor.push(q * -.35, .93, 0); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const REACH = lite ? 10 : 15, small = (vertexColors, wind) => { const m = new THREE.MeshLambertMaterial({ vertexColors, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', bothSides);
    s.vertexShader = 'uniform float time; uniform vec3 eye;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ro=instanceMatrix[3].xyz; float dd=distance(ro,eye); transformed*=smoothstep(${REACH}.,${REACH - 6}.,dd);
      ${wind ? 'transformed.xz+=(vec2(sin(time*1.9+ro.x*1.3),cos(time*1.6+ro.z*1.5))*.09+normalize(ro.xz-eye.xz+1e-4)*smoothstep(.45,.1,dd)*.9)*position.y*position.y;' : ''}`); }; return m; };
const grassMat = small(true, true), fallenMat = small(false, false), tuft = tuftGeo(), fallen = fallenGeo(), E = new THREE.Euler();
const cover = ring(6, REACH, (x0, z0, ci, cj) => {
  const R = W.rng(Math.floor(hash(ci, cj, 90) * 1e9)), grass = [], leaves = [], clear = (x, z) => { let ok = true; W.eachTree(x, z, 1.5, t => { if (Math.hypot(t.x - x, t.z - z) < t.T.r0 * t.k + .45) ok = false; }); return ok; };
  for (let i = 0; i < 2300; i++) { const x = x0 + R() * 6, z = z0 + R() * 6, open = W.glade(x, z), m = Math.max(mossAt(x, z), open * .7), r = R(); if (r > sstep(.44, .66, m) * .95 + .03 || !clear(x, z)) continue; grass.push([x, z, (.045 + R() * .05) * (.7 + sstep(.45, .75, m) * .8 + open * .35), R(), R()]); }
  for (let i = 0; i < 420; i++) { const x = x0 + R() * 6, z = z0 + R() * 6; if (clear(x, z) && R() > W.glade(x, z) * .8) leaves.push([x, z, .05 + R() * .05, R(), R()]); }
  const res = [], make = (list, g, m, fn, cast) => { if (!list.length) return; const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => { fn(q); o.setMatrixAt(i, M); o.setColorAt(i, C); }); o.computeBoundingSphere(); o.receiveShadow = true; o.castShadow = cast; res.push(o); };
  make(grass, tuft, grassMat, q => { M.compose(P3.set(q[0], W.height(q[0], q[1]) - .004, q[1]), Q.setFromAxisAngle(UP, q[3] * 6.28), S3.set(q[2] * 1.2, q[2] * 1.5, q[2] * 1.2)); C.setRGB(.36 + q[4] * .26, .5 + q[4] * .12, .12 + q[3] * .06); }, false);
  make(leaves, fallen, fallenMat, q => { M.compose(P3.set(q[0], W.height(q[0], q[1]) + .006, q[1]), Q.setFromEuler(E.set((q[3] - .5) * .7, q[4] * 6.28, (q[4] * 7 % 1 - .5) * .7, 'YXZ')), S3.setScalar(q[2])); const c = AUTUMN[q[3] * 5 | 0], f = .4 + q[4] * .5; C.setRGB(c[0] * f, c[1] * f, c[2] * f); }, true);
  return res;
});

/* ---------- Light and air ---------- */
scene.fog = new THREE.Fog(new THREE.Color().setRGB(...HAZE, THREE.SRGBColorSpace), 6, VIEW - 4);
scene.add(new THREE.HemisphereLight(0xdfe9f2, 0x8a7250, 1.9));
const sun = new THREE.DirectionalLight(0xffe0ae, 4.2); sun.castShadow = true; const SM = lite ? 1024 : 2048, SR = lite ? 11 : 17; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025; sun.shadow.radius = 2.2;
Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: 70 }); scene.add(sun, sun.target);
const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: SUN }, h: { value: new THREE.Vector3(...HAZE) } },
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec3 d; uniform vec3 s,h; void main(){ vec3 v=normalize(d); float c=max(dot(v,s),0.); vec3 k=mix(h,vec3(.50,.68,.82),smoothstep(.05,.8,v.y)); k+=vec3(1.,.8,.5)*(pow(c,6.)*.22+pow(c,60.)*.35+smoothstep(.9985,.9992,c)); gl_FragColor=vec4(k,1.); }' }));
sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
const sx = new THREE.Vector3().crossVectors(UP, SUN).normalize(), sy = new THREE.Vector3().crossVectors(SUN, sx), at = new THREE.Vector3();
return {
  kinds: W.PROTOS.length, buildKind,
  update(eye, dir, time, budget) {
    U.time.value = time; U.eye.value.copy(eye); sky.position.copy(eye);
    const e = 2 * SR / SM, a = Math.round(eye.dot(sx) / e) * e, b = Math.round(eye.dot(sy) / e) * e; // snap so shadows don't shimmer
    at.copy(sx).multiplyScalar(a).addScaledVector(sy, b).addScaledVector(SUN, eye.dot(SUN)); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(SUN, 35);
    placeTrees(eye, dir); return ground(eye.x, eye.z, budget) && cover(eye.x, eye.z, budget);
  },
};
};
