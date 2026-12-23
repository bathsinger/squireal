/* Paws: the squirrel's own furry arms and paws in the picture behind the first screen.
   at: the nut they reach for; view: the direction you look. Removed for good when the game starts. */
window.Paws = function (THREE, scene, at, view, lite, low) {
'use strict';
const { mad, norm, cross } = V, R = World.rng(3), Y = new THREE.Vector3(0, 1, 0), group = new THREE.Group(), trash = [];
const f = norm(view), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), round = lite ? 10 : 18;
const P = (x, y, z) => new THREE.Vector3(...mad(mad(mad(at, r, x), u, y), f, z)); // sideways, up, away
const keep = o => (trash.push(o), o);

const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); c.fillStyle = '#a5582a'; c.fillRect(0, 0, 256, 256);
for (let i = 0; i < 5200; i++) { c.strokeStyle = `hsl(${18 + R() * 14},${50 + R() * 20}%,${24 + R() * 34}%)`; const x = R() * 256, y = R() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + R() * 5 - 2.5, y + 8 + R() * 12); c.stroke(); }
const map = keep(new THREE.CanvasTexture(cv)); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
const fur = keep(new THREE.MeshLambertMaterial({ map })), skin = keep(new THREE.MeshLambertMaterial({ color: '#7a4426' })), claw = keep(new THREE.MeshLambertMaterial({ color: '#2a1a12' }));

const add = (g, m) => { const o = new THREE.Mesh(keep(g), m); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
const ball = (p, q, m) => add(new THREE.SphereGeometry(q, round, round >> 1), m).position.copy(p);
const tube = (a, b, ra, rb, m) => { const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(rb, ra, d.length(), round, 1), m); o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(Y, d.normalize()); };

/* Hairs grow out of a tube, leaning towards the paw. Phones get fewer and thicker ones. */
const share = low ? .2 : lite ? .4 : 1, thick = low ? 2 : lite ? 1.5 : 1, hairs = [], U = new THREE.Vector3(...u);
const grow = (a, b, ra, rb, n, l) => {
  const d = b.clone().sub(a), D = d.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(Y, D);
  for (let i = 0; i < n * share; i++) { const t = R(), w = R() * 6.283, o = new THREE.Vector3(Math.cos(w), 0, Math.sin(w)).applyQuaternion(q);
    hairs.push({ p: a.clone().addScaledVector(d, t).addScaledVector(o, (ra + (rb - ra) * t) * .97), d: D.clone().addScaledVector(o, .22 + R() * .4).normalize(), l: l * (.6 + R() * .8), under: o.dot(U) < -.6 }); }
};
for (const s of [-1, 1]) {
  const Q = (x, y, z) => P(s * x * 1.12, y + .05, z - .2), shoulder = Q(.40, -.2, -.6), elbow = Q(.31, -.05, -.36), wrist = Q(.225, .05, -.175), hand = Q(.19, .08, -.105);
  tube(shoulder, elbow, .115, .078, fur); ball(elbow, .078, fur); tube(elbow, wrist, .078, .046, fur); ball(wrist, .046, fur); tube(wrist, hand, .046, .046, fur); ball(hand, .046, fur);
  grow(shoulder, elbow, .115, .078, 4200, .032); grow(elbow, wrist, .078, .046, 3800, .026); grow(wrist, hand, .046, .046, 1000, .017);
  for (let i = 0; i < 4; i++) { const k = i - 1.5, n = Math.abs(k), a = Q(.155, .105 - k * .038, -.04), b = Q(.12, .1 - k * .045, .007 - n * .006), e = Q(.096, .09 - k * .047, .035 - n * .008);
    tube(hand, a, .023, .0165, fur); ball(a, .0165, fur); tube(a, b, .0165, .0125, skin); ball(b, .0125, skin); tube(b, e, .009, .001, claw); grow(hand, a, .022, .016, 130, .014); }
}
const M = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
const coat = keep(new THREE.InstancedMesh(keep(new THREE.ConeGeometry(.0017, 1, 3, 1, true).translate(0, .5, 0)), keep(new THREE.MeshLambertMaterial()), hairs.length));
hairs.forEach((h, i) => { coat.setMatrixAt(i, M.compose(h.p, q.setFromUnitVectors(Y, h.d), S.set(thick, h.l, thick))); coat.setColorAt(i, C.setHSL((13 + R() * 8) / 360, .74 + R() * .14, (h.under ? .3 : .12) + R() * .13)); });
coat.receiveShadow = true; coat.frustumCulled = false; group.add(coat); scene.add(group);
return { group, remove() { scene.remove(group); for (const o of trash) o.dispose(); } };
};
