/* Forest: draws the World. Tree meshes are pulled onto the same distance field the player runs on. */
window.Forest = function (THREE, scene, renderer, lite, low) { // lite: shorter view and smaller shadows, for phones; low: everything simpler still, for old phones
'use strict';
const W = World, { lerp, clamp, sstep, noise, hash } = W;
const HAZE = [.80, .83, .78], SUN = new THREE.Vector3(.62, .58, .53).normalize();

const SIZE = low ? 256 : 512, LOW = low ? '#define LOW\n' : '';

/* ---------- Textures, all painted in code ---------- */
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const finish = (t, color) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (color) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
function bark(pine) {
  const N = SIZE, H = new Float32Array(N * N), col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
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

function birchBark() { const N = 512, cv = canvas(N, N), c = cv.getContext('2d'), R = W.rng(41); c.fillStyle = '#e6e1d6'; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 1500; i++) { const l = 78 + R() * 18, x = R() * N, y = R() * N, w = 60 + R() * 120; c.fillStyle = `hsla(${30 + R() * 20},${8 + R() * 14}%,${l}%,.35)`; for (const o of [-N, 0, N]) c.fillRect(x + o, y, w, 1 + l % 3); }
  for (let i = 0; i < 170; i++) { const x = R() * N, y = R() * N, w = 12 + R() * 60, h = 1.5 + R() * 3.5; c.fillStyle = `rgba(48,40,36,${.4 + R() * .5})`; for (const o of [-N, 0, N]) { c.beginPath(); c.ellipse(x + o, y, w / 2, h, 0, 0, 7); c.fill(); } }
  for (let i = 0; i < 11; i++) { const x = R() * N, y = R() * N, s = 14 + R() * 26; c.fillStyle = 'rgba(34,29,27,.9)'; for (const o of [-N, 0, N]) { c.beginPath(); for (let k = 0; k <= 16; k++) { const a = k / 16 * 6.283, q = s * (.6 + .4 * noise(k % 16 * .9, i, 77)); c.lineTo(x + o + Math.cos(a) * q, y + Math.sin(a) * q * .55); } c.fill(); } }
  return finish(new THREE.CanvasTexture(cv), true); }
function rock() { const N = SIZE, d = new Uint8Array(N * N * 4), H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, a = noise(u * 5, v * 5, 501, 5), b = noise(u * 11, v * 11, 502, 11), k = Math.abs(2 * noise(u * 7 + a * .8, v * 7 + b * .6, 503, 7) - 1); H[y * N + x] = a * .3 + b * .22 + sstep(0, .09, k) * .28 + noise(u * 90, v * 90, 504, 90) * .2; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4, h = H[y * N + x], e = (h - H[((y + 3) % N) * N + (x + 2) % N]) * 1.1, l = clamp(.2 + h * .62 + e, .05, 1), m = noise(x / N * 9, y / N * 9, 505, 9); d[o] = l * lerp(178, 196, m); d[o + 1] = l * lerp(178, 184, m); d[o + 2] = l * lerp(176, 164, m); d[o + 3] = 255; }
  return finish(new THREE.DataTexture(d, N, N), true); }
function wood() { const N = SIZE, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, w = noise(u * 5, v * 2, 511, 5, 2), g = noise(u * 46 + w * 7, v * 3, 512, 46, 3), f = noise(u * 150, v * 7, 513, 150, 7), l = .55 + g * .28 + f * .22, o = (y * N + x) * 4; d[o] = 172 * l; d[o + 1] = 146 * l; d[o + 2] = 116 * l; d[o + 3] = 255; }
  return finish(new THREE.DataTexture(d, N, N), true); }

/* ---------- Materials ---------- */
const U = { time: { value: 0 }, floorTex: { value: litter() }, patchTex: { value: patches() }, rockTex: { value: rock() }, eye: { value: new THREE.Vector3() } };
const FLOOR = LOW + `uniform sampler2D floorTex, patchTex; varying vec3 wPos; float meadow=0.; uniform sampler2D rockTex;
#ifdef LOW
vec3 rockColor(vec3 p, vec3 n){ vec3 w=abs(n); return texture2D(rockTex,(w.y>.6?p.xz:w.x>w.z?p.zy:p.xy)*.62).rgb*1.8; }
vec3 floorColor(vec2 p){ vec3 c=texture2D(floorTex,p*.6).rgb; vec4 n=texture2D(patchTex,p/${PATCH}.); c*=mix(.8,1.25,n.g); float l=dot(c,vec3(.33)); return mix(c, vec3(.55,.72,.2)*(l*1.5+.02), max(smoothstep(.46,.62,n.r+l*.25),meadow)*.8); }
#else
vec3 rockColor(vec3 p, vec3 n){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; p*=.62; vec3 c=texture2D(rockTex,p.zy).rgb*w.x+texture2D(rockTex,p.xz).rgb*w.y+texture2D(rockTex,p.xy).rgb*w.z; return c*mix(1.5,2.1,texture2D(rockTex,p.xz*.21+p.y*.13).g); }
vec3 floorColor(vec2 p){ vec3 a=texture2D(floorTex,p*.8).rgb, b=texture2D(floorTex,mat2(.8,.6,-.6,.8)*p*.29+.37).rgb; vec4 n=texture2D(patchTex,p/${PATCH}.);
  vec3 c=mix(a,b,.4)*mix(.8,1.25,n.g); float l=dot(c,vec3(.33)); return mix(c, vec3(.55,.72,.2)*(l*1.5+.02), max(smoothstep(.46,.62,n.r+l*.25),meadow)*.8); }
#endif
`;
const worldPos = `#include <project_vertex>
 vec4 wq=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 wq=instanceMatrix*wq;
 #endif
 wPos=(modelMatrix*wq).xyz;`;
const barks = { oak: bark(false), pine: bark(true) }; barks.dead = barks.walnut = barks.oak; barks.birch = [birchBark(), null];
function barkMat(kind) {
  const [map, bumps] = barks[kind], normalMap = low ? null : bumps, m = new THREE.MeshLambertMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.1, 1.1), color: kind === 'dead' ? 0xc9c6c2 : kind === 'walnut' ? new THREE.Color(1.75, 1.8, 1.85) : kind === 'birch' ? 0xf4f2ee : 0xffffff });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute float soil; varying float vSoil; varying vec3 wPos; varying float vUp;\n' + s.vertexShader.replace('#include <project_vertex>', worldPos + `vSoil=soil; vUp=normal.y;`);
    s.fragmentShader = 'varying float vSoil; varying float vUp;\n' + FLOOR + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float mo=texture2D(patchTex,wPos.xz*.35+wPos.y*.21).g, bl=dot(diffuseColor.rgb,vec3(.33));
      diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.5,.66,.2)*(bl*1.35+.02), smoothstep(.25,.95,vUp*.55+mo*.55+.05)*${kind === 'birch' ? '.25' : kind === 'dead' ? '.5' : kind === 'walnut' ? '.2' : '.75'}*(1.-vSoil));
      if(vSoil>.01) diffuseColor.rgb=mix(diffuseColor.rgb, floorColor(wPos.xz), smoothstep(.3,.8,vSoil+(bl-.15)*.6));`)
      .replace('#include <normal_fragment_maps>', `vec3 flatN=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,flatN,smoothstep(.3,.8,vSoil)));`); };
  return m;
}
const bothSides = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
function leafMat(pine) {
  const m = new THREE.MeshLambertMaterial({ map: spray(pine), alphaTest: pine ? .28 : .3, side: THREE.DoubleSide, alphaToCoverage: !low });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'uniform float time; varying vec3 wPos;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sw=uv.y*.045; transformed+=vec3(sin(time*1.7+position.x*1.9+position.y),sin(time*2.3+position.z*2.1)*.6,cos(time*1.4+position.y*1.3+position.z))*sw;`).replace('#include <project_vertex>', worldPos);
    s.fragmentShader = 'uniform vec3 eye; varying vec3 wPos;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', bothSides).replace('#include <map_fragment>', `
      if(distance(wPos,eye)<.22+.3*fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.99,78.23)))*43758.5)) discard; // leaves part around your face
      #include <map_fragment>`).replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*vec3(.20,.17,.09); // light through the leaf
      #include <opaque_fragment>`); };
  return m;
}
const mats = {}; for (const k in barks) mats[k] = barkMat(k);
const leafMats = [leafMat(false), leafMat(true)];
const floorMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
floorMat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
  s.vertexShader = 'attribute vec3 zone; varying vec3 vZone; varying vec3 vN; varying vec3 wPos;\n' + s.vertexShader.replace('#include <project_vertex>', worldPos + 'vZone=zone; vN=normal;');
  s.fragmentShader = 'varying vec3 vZone; varying vec3 vN;\n' + FLOOR + s.fragmentShader.replace('#include <map_fragment>', `
    #ifdef LOW
    #define SPECK gr*2.2
    #define SPECK2 gr*2.2
    #else
    #define SPECK texture2D(rockTex,wPos.xz*.7).g
    #define SPECK2 texture2D(rockTex,wPos.xz*.5).g
    #endif
    float rd=abs(vZone.y), wob=texture2D(patchTex,wPos.xz*.11).g-.5, track=smoothstep(1.55,1.05,rd+wob*.5), rut=smoothstep(.42,.2,abs(rd-.68)+wob*.15);
    meadow=max(vZone.x, max(track*(1.-rut)*.75, smoothstep(2.6,.6,vZone.z)*.7)); vec3 fl=floorColor(wPos.xz); float gr=dot(fl,vec3(.33));
    vec3 dirt=mix(vec3(.30,.215,.135),vec3(.42,.32,.21),SPECK)*(.6+gr*1.1); fl=mix(fl,dirt,max(track*rut*.92,track*.35));
    fl=mix(fl,vec3(.19,.145,.095)*(.55+SPECK2*.8),smoothstep(.75,.62,wPos.y)); // muddy banks
    vec3 nn=normalize(vN); if(nn.y<.94) fl=mix(fl,rockColor(wPos,nn),smoothstep(.86,.7,nn.y+(gr-.15)*.35)); diffuseColor.rgb*=fl;`); };

/* ---------- Tree meshes ---------- */
const S = W.out();
const ev = (T, x, y, z, want, dist = W.treeDist) => { S.d = y; S.x = 0; S.y = 1; S.z = 0; dist(T, x, y, z, S, want); return S; };
function treeGeo(T, lod) {
  const pos = [], nor = [], uv = [], soil = [], idx = [], low = T.r0 < .14 ? .45 : .75;
  const add = (x, y, z, u, v, g) => { const l = Math.hypot(S.x, S.y, S.z) || 1; pos.push(x, y, z); nor.push(S.x / l, S.y / l, S.z / l); uv.push(u, v); soil.push(g); };
  const stitch = (base, rows, n) => { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < n; j++) { const a = base + i * (n + 1) + j, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } };
  T.limbs.forEach((B, bi) => {
    if (B.type === W.ROOT || low && lod && B.type === W.TWIG && T.leaves.length && !T.hang) return; const trunk = B.type === W.TRUNK;
    const n = trunk ? (lod ? (low ? 9 : lite ? 12 : 20) : low ? clamp(Math.round(T.r0 * 70), 12, 32) : lite ? clamp(Math.round(T.r0 * 130), 20, 72) : T.r0 < .2 ? 40 : 72) : B.type === W.BRANCH ? (lod ? (low ? 4 : B.p[3] > .15 ? 7 : 5) : low ? (B.p[3] > .15 ? 11 : 7) : B.p[3] > .15 ? 20 : 14) : (lod ? 3 : low ? 4 : lite ? 6 : 9), base = pos.length / 3; let rows = 0;
    const rep = T.bark === 'birch' ? (trunk && T.r0 > .1 ? 2 : 1) : trunk ? Math.max(T.r0 < .14 ? 2 : 5, Math.round(T.r0 * 14)) : B.p[3] > .15 ? 4 : B.p[3] > .07 ? 2 : 1, scale = 4;
    if (trunk) { // the root flare and the ground around it: rays from a circle out in the open, swept from "down" to "in"
      const A = T.skirt, Y = low, m = lod ? 6 : low ? 12 : lite ? 18 : 26;
      for (let i = 0; i <= m; i++, rows++) { const f = i / m * Math.PI / 2, dr = -Math.sin(f), dy = -Math.cos(f);
        for (let j = 0; j <= n; j++) { const a = -j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let t = 0, r = A, y = Y;
          for (let q = 0; q < 60; q++) { ev(T, r * c, y, r * s, bi, W.trunkDist); if (S.d < .0008) break; t += S.d * .85; r = A + dr * t; y = Y + dy * t; }
          add(r * c, i ? y + .003 : -.03, r * s, j / n * rep, (y - (r - .3) * (y < .4 ? 1 : 0)) * scale / 2, i ? S.ground : 1); } }
    }
    const step = trunk ? (lod ? (low ? 1.3 : .8) : low ? .3 : lite ? .22 : .16) : lod ? (low ? .8 : .5) : low ? .26 : lite ? .17 : .11, m = Math.max(3, Math.ceil(B.len / step)), t0 = trunk ? (low + .3) / (T.H + .3) : 0;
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
function leafGeo(T, share = 1) { // share: draw one leaf in so many, each larger
  const pos = [], nor = [], uv = [], idx = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q2 = new THREE.Quaternion();
  for (let i = 0; i < T.leaves.length; i += share) { const l = T.leaves[i], big = l.s * (share > 1 ? share > 2 ? 1.6 : 1.36 : 1);
    d.set(l.dx + (l.a - .5) * (T.hang ? .7 : 1.5), l.dy - (T.hang ? 1.1 : 0) + (l.b - .5) * (T.pine ? .5 : 1.2) + (T.pine ? .05 : .1), l.dz + (l.c - .5) * 1.5).normalize();
    q.setFromUnitVectors(up, d); q2.setFromAxisAngle(up, T.pine ? (l.a - .5) * 1.2 + Math.atan2(l.dx, l.dz) : l.a * 6.28); q.multiply(q2);
    const b = pos.length / 3, n = v.set(l.x, (l.y - T.H * .55) * .8, l.z).normalize().multiplyScalar(.6).add(up).normalize().clone();
    for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { v.set(x * big, y * big, 0).applyQuaternion(q); pos.push(l.x + v.x, l.y + v.y, l.z + v.z); nor.push(n.x, n.y, n.z); uv.push(x + .5, y); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
let VIEW = low ? 42 : lite ? 50 : 74; const NEAR = low ? 8 : lite ? 12 : 19, kinds = [];
const inst = (g, m, n, cast) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; o.count = 0; scene.add(o); return o; };
function buildKind(i) {
  const T = W.PROTOS[i], p = +T.pine, lg = leafGeo(T, low ? 2 : 1), bm = mats[T.bark || (p ? 'pine' : 'oak')], k = { near: inst(treeGeo(T, 0), bm, 30, true), far: inst(treeGeo(T, 1), bm, 200, false), ln: inst(lg, leafMats[p], 30, true), lf: inst(lite ? leafGeo(T, low ? 3 : 2) : lg, leafMats[p], 200, false) };
  k.lf.receiveShadow = k.far.receiveShadow = false; k.lf.castShadow = k.far.castShadow = !!low; kinds[i] = k;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const AUTUMN = [[.95, .55, .12], [.98, .72, .2], [.80, .34, .10], [.62, .62, .2], [.9, .62, .18]];
const upload = (m, on = m.count > 0) => { m.visible = on; if (!on) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; } };
const lastEye = new THREE.Vector3(1e9), lastDir = new THREE.Vector3(), frustum = new THREE.Frustum(), ball = new THREE.Sphere(), VP = new THREE.Matrix4();
function placeTrees(eye, dir, cam) { // again only once you have moved or turned a little
  if (lastEye.distanceToSquared(eye) < .16 && lastDir.dot(dir) > .995) return; lastEye.copy(eye); lastDir.copy(dir);
  cam.updateMatrixWorld(); frustum.setFromProjectionMatrix(VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const k of kinds) k.near.count = k.far.count = k.ln.count = k.lf.count = 0;
  W.eachTree(eye.x, eye.z, VIEW, t => {
    const dx = t.x - eye.x, dz = t.z - eye.z, d = Math.hypot(dx, dz); if (d > VIEW) return;
    const near = d < NEAR, k = kinds[t.T.id], h = t.T.H * t.k * .5; if (!near && (ball.center.set(t.x, t.y + h, t.z), ball.radius = Math.max(h, t.T.ext * t.k) + 1.2 + d * .12, !frustum.intersectsSphere(ball))) return;
    M.compose(P3.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.a), S3.setScalar(t.k));
    const a = near ? k.near : k.far, b = near ? k.ln : k.lf; if (a.count >= a.instanceMatrix.count) return;
    a.setMatrixAt(a.count++, M); b.setMatrixAt(b.count, M);
    const sp = t.T.species; if (t.T.pine) sp ? C.setRGB(.16 + t.tint * .1, .31, .24) : C.setRGB(.24 + t.tint * .12, .36, .22); else if (sp === 'willow') C.setRGB(.62 + t.tint * .15, .72, .26); else if (sp === 'walnut') C.setRGB(.22 + t.tint * .08, .62, .06); else if (sp) C.setRGB(1, .78 + t.tint * .14, .22); else { const c = AUTUMN[t.tint * 5 | 0], f = .85 + (t.tint * 5 % 1) * .25; C.setRGB(c[0] * f, c[1] * f, c[2] * f); }
    b.setColorAt(b.count++, C);
  });
  for (const k of kinds) for (const m of [k.near, k.far, k.ln, k.lf]) upload(m);
}

/* ---------- Ground, grass and fallen leaves in chunks around you ---------- */
const now = () => performance.now();
function ring(size, reachOf, make) { // make is a generator: with a budget of 1 it only works for a few milliseconds per frame
  const live = new Map(); let job = null;
  const run = (x, z, budget) => {
    const reach = reachOf(), n = Math.ceil(reach / size), ci = Math.floor(x / size), cj = Math.floor(z / size), want = [], end = budget > 1 ? Infinity : now() + (lite ? 2.5 : 4);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = ci + i, b = cj + j, nx = clamp(x, a * size, a * size + size) - x, nz = clamp(z, b * size, b * size + size) - z, d = Math.hypot(nx, nz), key = a + ',' + b; if (d < reach && !live.has(key)) want.push([d, a, b, key]); }
    want.sort((p, q) => p[0] - q[0]); let done = !want.length;
    while (want.length) {
      if (!job || !want.some(w => w[3] === job.key)) { const [, a, b, key] = want[0]; job = { key, it: make(a * size, b * size, a, b) }; }
      let q; do q = job.it.next(); while (!q.done && now() < end); if (!q.done) break;
      live.set(job.key, q.value); for (const m of q.value) scene.add(m); want.splice(want.findIndex(w => w[3] === job.key), 1); job = null; if (!want.length) done = true; if (--budget <= 0 || now() >= end) break;
    }
    for (const [key, o] of live) { const [a, b] = key.split(',').map(Number); if (Math.hypot((a + .5) * size - x, (b + .5) * size - z) > reach + size * 1.5) { for (const m of o) { scene.remove(m); m.isInstancedMesh ? m.dispose() : m.geometry.dispose(); } live.delete(key); } }
    return done;
  };
  run.live = live; run.clear = () => { job = null; for (const o of live.values()) for (const m of o) { scene.remove(m); m.isInstancedMesh ? m.dispose() : m.geometry.dispose(); } live.clear(); };
  return run;
}
const G = W.G;
/* Ground triangles at three levels of detail. The rim always keeps every point, so tiles meet without gaps. */
const floorIndex = [1, 2, 4].map(s => { const ix = [], at = (i, j) => j * (G + 1) + i;
  for (let j = 0; j < G; j += s) for (let i = 0; i < G; i += s) {
    if (s === 1 || (i && j && i + s < G && j + s < G)) { ix.push(at(i, j), at(i, j + s), at(i + s, j), at(i + s, j), at(i, j + s), at(i + s, j + s)); continue; }
    const rim = []; for (let k = 0; k < s; k += i ? s : 1) rim.push(at(i, j + k)); for (let k = 0; k < s; k += j + s < G ? s : 1) rim.push(at(i + k, j + s)); for (let k = 0; k < s; k += i + s < G ? s : 1) rim.push(at(i + s, j + s - k)); for (let k = 0; k < s; k += j ? s : 1) rim.push(at(i + s - k, j));
    const c = at(i + s / 2, j + s / 2); rim.forEach((p, k) => ix.push(c, p, rim[(k + 1) % rim.length])); }
  return new THREE.Uint16BufferAttribute(ix, 1); });
const FINE = low ? [5, 16] : lite ? [8, 22] : [18, 42];
function groundDetail(eye) { for (const [m] of ground.live.values()) { const p = m.position, d = Math.hypot(clamp(eye.x, p.x, p.x + 16) - eye.x, clamp(eye.z, p.z, p.z + 16) - eye.z), ix = floorIndex[d < FINE[0] ? 0 : d < FINE[1] ? 1 : 2]; if (m.geometry.index !== ix) m.geometry.setIndex(ix); } }
const ground = ring(16, () => VIEW + 4, function* (x0, z0) {
  yield* W.tileSteps(Math.round(x0 / 16), Math.round(z0 / 16));
  const n = W.N, e = W.STEP, H = W.tile(Math.round(x0 / 16), Math.round(z0 / 16)), pos = new Float32Array((G + 1) ** 2 * 3), nor = new Float32Array(pos.length), zone = new Float32Array(pos.length), zs = lite ? 2 : 1, row = (G + 1) * 3;
  for (let j = 0; j <= G; j += zs) { for (let i = 0; i <= G; i += zs) { const o = j * row + i * 3, X = x0 + i * e, Z = z0 + j * e; zone[o] = W.glade(X, Z); zone[o + 1] = clamp(W.road(X, Z), -9, 9); zone[o + 2] = clamp(W.water(X, Z), -9, 9); if (i % 16 === 0) yield; }
    if (zs > 1) { for (let o = j * row + 3; o < (j + 1) * row; o += 6) for (let c = 0; c < 3; c++) zone[o + c] = (zone[o + c - 3] + zone[o + c + 3]) / 2; if (j) for (let o = (j - 1) * row; o < j * row; o++) zone[o] = (zone[o - row] + zone[o + row]) / 2; } }
  for (let j = 0, o = 0; j <= G; j++) for (let i = 0; i <= G; i++, o += 3) { const q = (j + 1) * n + i + 1, dx = (H[q - 1] - H[q + 1]) / (2 * e), dz = (H[q - n] - H[q + n]) / (2 * e), l = Math.hypot(dx, 1, dz);
    pos[o] = i * e; pos[o + 1] = H[q]; pos[o + 2] = j * e; nor[o] = dx / l; nor[o + 1] = 1 / l; nor[o + 2] = dz / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('zone', new THREE.BufferAttribute(zone, 3)); g.setIndex(floorIndex[2]);
  const m = new THREE.Mesh(g, floorMat); m.position.set(x0, 0, z0); m.receiveShadow = true; const pool = waterOver(x0, z0, H); return pool ? [m, pool] : [m];
});
/* Water: one flat sheet per tile that has any, tinted by depth and mirroring the sky */
const waterMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: U.time, eye: U.eye, s: { value: SUN }, h: { value: new THREE.Vector3(...HAZE) }, far: { value: new THREE.Vector2(6, VIEW - 4) }, patchTex: U.patchTex },
  vertexShader: 'attribute float depth; varying float d; varying vec3 p; void main(){ d=depth; p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
  fragmentShader: LOW + `varying float d; varying vec3 p; uniform float time; uniform vec3 eye,s,h; uniform vec2 far; uniform sampler2D patchTex;
    #ifdef LOW
    float wv(vec2 q){ return texture2D(patchTex,q*.09+vec2(time*.006,time*.013)).g*1.05; }
    #else
    float wv(vec2 q){ return texture2D(patchTex,q*.05+vec2(time*.004,time*.011)).g+texture2D(patchTex,q.yx*.083-vec2(time*.009,time*.003)).g*.7+texture2D(patchTex,q*.21+vec2(-time*.02,time*.017)).g*.25; }
    #endif
    void main(){ if(d<-.02) discard; float L=distance(p,eye), e=.12; vec2 q=p.xz; float c=wv(q); vec2 g=vec2(wv(q+vec2(e,0.))-c,wv(q+vec2(0.,e))-c)/e*.09/(1.+L*.05);
      vec3 n=normalize(vec3(-g.x,1.,-g.y)), v=normalize(eye-p), r=reflect(-v,n); r.y=abs(r.y); float F=.04+.9*pow(1.-clamp(dot(n,v),0.,1.),4.);
      vec3 sky=mix(h*.93,vec3(.50,.68,.82),smoothstep(.05,.8,r.y)); float woods=texture2D(patchTex,vec2(atan(r.x,r.z)*.9,.3)).g; sky=mix(vec3(.23,.25,.17),sky,smoothstep(.02+woods*.25,.3+woods*.45,r.y));
      vec3 body=mix(vec3(.33,.29,.18),vec3(.07,.13,.12),smoothstep(0.,1.1,d)); float a=max(mix(.3,.95,smoothstep(0.,.75,d)),F);
      vec3 k=mix(body,sky,F)+vec3(1.,.85,.6)*pow(max(dot(r,s),0.),420.)*1.5; k+=smoothstep(.05,.0,d)*.12; k=mix(k,h,smoothstep(far.x,far.y,L)); gl_FragColor=vec4(k,a*smoothstep(-.02,.03,d)); }` });
const WG = G / 2, waterIdx = []; for (let j = 0; j < WG; j++) for (let i = 0; i < WG; i++) { const a = j * (WG + 1) + i, b = a + WG + 1; waterIdx.push(a, b, a + 1, a + 1, b, b + 1); }
function waterOver(x0, z0, H) {
  const pos = [], dep = []; let any = false; for (let j = 0; j <= WG; j++) for (let i = 0; i <= WG; i++) { const d = W.WATER - H[(j * 2 + 1) * W.N + i * 2 + 1]; if (d > -.05) any = true; pos.push(i * 16 / WG, 0, j * 16 / WG); dep.push(d); } if (!any) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(waterIdx); const m = new THREE.Mesh(g, waterMat); m.position.set(x0, W.WATER, z0); return m;
}
/* Stones: lumpy balls stretched to each stone's size */
const stoneMat = new THREE.MeshLambertMaterial();
stoneMat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 wPos; varying vec3 vN;\n' + s.vertexShader.replace('#include <project_vertex>', worldPos + 'vN=normalize(mat3(instanceMatrix)*normal);');
  s.fragmentShader = 'varying vec3 vN;\n' + FLOOR + s.fragmentShader.replace('#include <map_fragment>', `vec3 nn=normalize(vN), rk=rockColor(wPos*1.4,nn); float mo=texture2D(patchTex,wPos.xz*.3+wPos.y*.2).g; rk=mix(rk,vec3(.42,.55,.17)*(dot(rk,vec3(.33))*1.3+.03),smoothstep(.75,1.1,nn.y*.75+mo*.6)*.85); rk*=mix(.5,1.,smoothstep(.5,.72,wPos.y)); diffuseColor.rgb*=rk;`); };
function stoneGeo(k, far) {
  const g = new THREE.SphereGeometry(1, far ? 10 : low ? 14 : lite ? 18 : 26, far ? 7 : low ? 9 : lite ? 12 : 18), p = g.attributes.position, n = g.attributes.normal, R = W.rng(60 + k), cuts = Array.from({ length: 9 }, () => [new THREE.Vector3(R() - .5, (R() - .4) * .8, R() - .5).normalize(), .8 + R() * .14]);
  const shape = v => { v.normalize(); let r = 1.03; for (const [c, d] of cuts) { const q = v.dot(c); if (q > .01) r = Math.min(r, d / q + .02); } return v.multiplyScalar(r * (1 + (noise(v.x * 3 + 5, v.y * 3 + v.z * 2 + 5, 61 + k) - .5) * .07)); }, v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const pole = Math.abs(v.y) > .9; t.set(+pole, +!pole, 0).cross(v).normalize(); u.copy(v).cross(t); a.copy(v).addScaledVector(t, .06); b.copy(v).addScaledVector(u, .06); shape(v); shape(a).sub(v); shape(b).sub(v); a.cross(b).normalize(); if (a.dot(v) < 0) a.negate(); p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, a.x, a.y, a.z); }
  return g;
}
const stones = [0, 1, 2].map(k => inst(stoneGeo(k), stoneMat, 120, true)).concat([0, 1, 2].map(k => inst(stoneGeo(k, true), stoneMat, 320, false)));
/* Wooden structures: every part becomes a plank or a pole */
const woodMat = new THREE.MeshLambertMaterial({ map: wood(), vertexColors: true });
woodMat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 wPos; varying float vUp;\n' + s.vertexShader.replace('#include <project_vertex>', worldPos + 'vUp=normal.y;');
  s.fragmentShader = 'varying float vUp; varying vec3 wPos; uniform sampler2D patchTex;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float mo=texture2D(patchTex,wPos.xz*.31+wPos.y*.17).g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.50,.18)*(dot(diffuseColor.rgb,vec3(.33))+.08),smoothstep(.85,1.35,vUp*.8+mo*.7)*.8); diffuseColor.rgb*=mix(.55,1.,smoothstep(.5,.75,wPos.y));`); };
function structGeo(T) {
  const pos = [], nor = [], uv = [], col = [], idx = [], m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const put = (g, tone, uvOf, end) => { nm.getNormalMatrix(m); const o = pos.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(n, i); const e = Math.abs(v.y) > .9, k = .72 + tone * .5, w = end && e ? [1.35, 1.22, 1.02] : [1, 1, 1]; uv.push(...uvOf(p, i, v, e)); col.push(k * w[0], k * w[1], k * w[2]); v.applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); }
    for (const i of g.index.array) idx.push(o + i); g.dispose(); };
  T.look.forEach((part, n) => { const tone = ((part.tone ?? .5) % 1 + 1) % 1, off = n * .377 % 1;
    if (part.box) { const h = part.h, M9 = part.m, c = part.c, L = h.indexOf(Math.max(...h)); m.set(M9[0], M9[3], M9[6], c[0], M9[1], M9[4], M9[7], c[1], M9[2], M9[5], M9[8], c[2], 0, 0, 0, 1);
      put(new THREE.BoxGeometry(h[0] * 2, h[1] * 2, h[2] * 2), tone, (p, i, n) => { const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [n.x, n.y, n.z].findIndex(v => Math.abs(v) > .5), o = [0, 1, 2].find(k => k !== N && k !== L); return [P[o] * 1.3 + off, P[L] * .5 + off * 3]; }); }
    else { a.set(...part.a); b.set(...part.b); const l = a.distanceTo(b); q.setFromUnitVectors(UP, v.copy(b).sub(a).normalize()); m.compose(a.clone().add(b).multiplyScalar(.5), q, S3.set(1, 1, 1));
      put(new THREE.CylinderGeometry(part.r * .94, part.r, l, part.r > .1 ? 14 : 8, 1), tone * .8, (p, i, n, e) => e ? [p.getX(i) * 2 + .5, p.getZ(i) * .4] : [Math.atan2(p.getX(i), p.getZ(i)) * part.r * 1.5 + off, p.getY(i) * .5 + off], part.log); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const wooden = {}; for (const k in W.STRUCT) wooden[k] = inst(structGeo(W.STRUCT[k]), woodMat, 40, true);
let placedAt = null;
function placeThings(eye) { // only when you have moved a little
  if (placedAt && placedAt.distanceTo(eye) < 1.5) return; placedAt = (placedAt || new THREE.Vector3()).copy(eye); for (const m of stones) m.count = 0; for (const k in wooden) wooden[k].count = 0;
  W.eachStone(eye.x, eye.z, VIEW * .8, s => { const d = Math.hypot(s.x - eye.x, s.z - eye.z), m = stones[s.shape + (d > (lite ? 9 : 18) ? 3 : 0)]; if (d > (low ? 8 : 12) + s.R * (low ? 70 : 110) || m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(P3.set(s.x, s.y, s.z), Q.setFromAxisAngle(UP, s.a), S3.set(...s.r))); m.setColorAt(m.count++, C.setScalar(.8 + s.tint * .35)); });
  W.eachSite(eye.x, eye.z, VIEW, s => { const m = wooden[s.type]; if (m.count < 40) m.setMatrixAt(m.count++, M.compose(P3.set(s.x, s.y, s.z), Q.setFromAxisAngle(UP, s.a), S3.setScalar(1))); });
  for (const m of [...stones, ...Object.values(wooden)]) upload(m);
}
function tuftGeo() {
  const pos = [], col = [], nor = [], idx = [], R = W.rng(3), n = low ? 3 : lite ? 4 : 6;
  for (let b = 0; b < n; b++) { const a = b / n * 6.28 + R(), c = Math.cos(a), s = Math.sin(a), h = .6 + R() * .4, bend = .25 + R() * .4, w = low ? .062 : lite ? .053 : .045, o = pos.length / 3, sx = c * .12 * R(), sz = s * .12 * R();
    for (const [t, k] of [[0, 1], [.5, .8], [1, 0]]) for (const q of k ? [-1, 1] : [0]) { pos.push(sx + c * bend * t * t - s * w * k * q, h * t, sz + s * bend * t * t + c * w * k * q); const l = .35 + t * .65; col.push(l, l, l); nor.push(c * .3, .95, s * .3); }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
function fallenGeo() { // a curled leaf, 1 unit long
  const pos = [], nor = [], idx = [], n = low ? 2 : lite ? 3 : 6; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * Math.pow(t, .8)) * .3, y = .16 * (2 * t - 1) ** 2; for (const q of [-1, 0, 1]) { pos.push(q * w, y + Math.abs(q) * w * .45, t - .5); nor.push(q * -.35, .93, 0); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
let REACH = low ? 7.5 : lite ? 10 : 15; const reachU = { value: REACH }, small = (vertexColors, wind) => { const m = new THREE.MeshLambertMaterial({ vertexColors, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { reachU }); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', bothSides);
    s.vertexShader = 'uniform float time, reachU; uniform vec3 eye;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ro=instanceMatrix[3].xyz; float dd=distance(ro,eye); transformed*=smoothstep(reachU,reachU*.6,dd);
      ${wind ? 'transformed.xz+=(vec2(sin(time*1.9+ro.x*1.3),cos(time*1.6+ro.z*1.5))*.09+normalize(ro.xz-eye.xz+1e-4)*smoothstep(.45,.1,dd)*.9)*position.y*position.y;' : ''}`); }; return m; };
const grassMat = small(true, true), fallenMat = small(false, false), tuft = tuftGeo(), fallen = fallenGeo(), E = new THREE.Euler();
const cover = ring(low ? 4 : 6, () => REACH, function* (x0, z0, ci, cj) {
  const wide = low ? 4 : 6, many = low ? .28 : lite ? .72 : 1; // fewer tufts on phones, each a bit larger
  const R = W.rng(Math.floor(hash(ci, cj, 90) * 1e9)), grass = [], leaves = [], clear = (x, z) => { let ok = true; W.eachTree(x, z, 1.5, t => { if (Math.hypot(t.x - x, t.z - z) < t.T.r0 * t.k + .45) ok = false; }); return ok; };
  for (let i = 0; i < 2300 * many; i++) { if (i % 24 === 0) yield; const x = x0 + R() * wide, z = z0 + R() * wide, r = R(), rd = Math.abs(W.road(x, z)); if (Math.abs(rd - .68) < .36) continue; const dw = W.water(x, z); if (dw < -.35) continue;
    const open = W.glade(x, z), bank = dw < .9 ? 1 : 0, m = Math.max(mossAt(x, z), open * .7, bank * .75, rd < 1.5 ? .52 : 0); if (r > sstep(.44, .66, m) * .95 + .03 || W.height(x, z) < W.WATER - .3 || Math.abs(W.height(x + .2, z) - W.height(x - .2, z)) + Math.abs(W.height(x, z + .2) - W.height(x, z - .2)) > .5 || !clear(x, z)) continue;
    grass.push([x, z, (.045 + R() * .05) * (.7 + sstep(.45, .75, m) * .8 + open * .35 + bank * 1.6) * (low ? 1.25 : 1), R(), R()]); }
  for (let i = 0; i < 420 * many; i++) { if (i % 24 === 0) yield; const x = x0 + R() * wide, z = z0 + R() * wide; if (clear(x, z) && R() > W.glade(x, z) * .8) { if (W.water(x, z) < -.2 && R() > .22 || Math.abs(W.road(x, z)) < 1.4 && R() > .4) continue; leaves.push([x, z, .05 + R() * .05, R(), R()]); } }
  const res = [], make = (list, g, m, fn, cast) => { if (!list.length) return; const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => { fn(q); o.setMatrixAt(i, M); o.setColorAt(i, C); }); o.computeBoundingSphere(); o.receiveShadow = true; o.castShadow = cast; res.push(o); };
  make(grass, tuft, grassMat, q => { M.compose(P3.set(q[0], W.height(q[0], q[1]) - .004, q[1]), Q.setFromAxisAngle(UP, q[3] * 6.28), S3.set(q[2] * 1.2, q[2] * 1.5, q[2] * 1.2)); C.setRGB(.36 + q[4] * .26, .5 + q[4] * .12, .12 + q[3] * .06); }, false);
  yield;
  make(leaves, fallen, fallenMat, q => { M.compose(P3.set(q[0], Math.max(W.height(q[0], q[1]), W.WATER) + .006, q[1]), Q.setFromEuler(E.set((q[3] - .5) * .7, q[4] * 6.28, (q[4] * 7 % 1 - .5) * .7, 'YXZ')), S3.setScalar(q[2])); const c = AUTUMN[q[3] * 5 | 0], f = .4 + q[4] * .5; C.setRGB(c[0] * f, c[1] * f, c[2] * f); }, !lite);
  return res;
});

/* ---------- Light and air ---------- */
scene.fog = new THREE.Fog(new THREE.Color().setRGB(...HAZE, THREE.SRGBColorSpace), 6, VIEW - 4);
scene.add(new THREE.HemisphereLight(0xdfe9f2, 0x8a7250, 1.9));
const sun = new THREE.DirectionalLight(0xffe0ae, 4.2); sun.castShadow = true; const SM = low ? 768 : lite ? 1024 : 2048, SR = low ? 10 : lite ? 11 : 17; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -.0004; sun.shadow.normalBias = .025; sun.shadow.radius = 2.2;
Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: 70 }); scene.add(sun, sun.target);
const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: SUN }, h: { value: new THREE.Vector3(...HAZE) } },
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec3 d; uniform vec3 s,h; void main(){ vec3 v=normalize(d); float c=max(dot(v,s),0.); vec3 k=mix(h,vec3(.50,.68,.82),smoothstep(.05,.8,v.y)); k+=vec3(1.,.8,.5)*(pow(c,6.)*.22+pow(c,60.)*.35+smoothstep(.9985,.9992,c)); gl_FragColor=vec4(k,1.); }' }));
sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
const sx = new THREE.Vector3().crossVectors(UP, SUN).normalize(), sy = new THREE.Vector3().crossVectors(SUN, sx), at = new THREE.Vector3();
let shadowAge = 0; renderer.shadowMap.autoUpdate = !lite;
return {
  kinds: W.PROTOS.length, buildKind,
  /* Lighten the scene while it runs: shorter view and grass, or no shadows at all */
  shorten(k) { VIEW = Math.round(VIEW * k); REACH *= k; reachU.value = REACH; scene.fog.far = waterMat.uniforms.far.value.y = VIEW - 4; lastEye.x = 1e9; placedAt = null; },
  fresh() { ground.clear(); cover.clear(); lastEye.x = 1e9; placedAt = null; }, // the world has a new seed
  noShadows() { sun.castShadow = false; },
  update(eye, dir, time, budget, cam) {
    U.time.value = time; U.eye.value.copy(eye); sky.position.copy(eye);
    if (!lite || budget > 1 || shadowAge++ % (low ? 4 : 3) === 0) { // phones redraw the shadows every few frames
      const e = 2 * SR / SM, a = Math.round(eye.dot(sx) / e) * e, b = Math.round(eye.dot(sy) / e) * e; // snap so shadows don't shimmer
      at.copy(sx).multiplyScalar(a).addScaledVector(sy, b).addScaledVector(SUN, eye.dot(SUN)); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(SUN, 35); renderer.shadowMap.needsUpdate = true;
    }
    placeTrees(eye, dir, cam); placeThings(eye); const done = ground(eye.x, eye.z, budget) && cover(eye.x, eye.z, budget); groundDetail(eye); return done;
  },
};
};
