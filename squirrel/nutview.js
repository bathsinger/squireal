/* NutView: draws the nuts around you, and the one you just picked up flying in. */
window.NutView = function (THREE, scene, lite) {
'use strict';
const { noise, clamp } = World;
function shell() { // a walnut: two wrinkled halves, a raised seam and a small tip
  const g = new THREE.SphereGeometry(1, lite ? 24 : 40, lite ? 14 : 24), p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const seam = Math.exp(-((v.x / .09) ** 2)), w = Math.abs(2 * noise(v.x * 3.4 + 9, v.y * 2.2 + v.z * 2.6 + 9, 610) - 1), crease = clamp(w * 2.6, 0, 1), groove = Math.exp(-(((Math.abs(v.x) - .19) / .05) ** 2)), tip = Math.max(0, v.y - .8) * 1.1;
    const r = 1 - (1 - crease) * .1 * (1 - seam) + seam * .09 - groove * .05 + tip, k = (.38 + .62 * crease * (1 - groove * .7) + seam * .25) * (.93 + .14 * noise(v.x * 9 + 9, v.y * 9 + v.z * 7 + 9, 611)); p.setXYZ(i, v.x * r, v.y * r * 1.16, v.z * r); col[i * 3] = .56 * k; col[i * 3 + 1] = .25 * k; col[i * 3 + 2] = .07 * k; }
  // weld the normals where the sphere's surface meets itself
  g.computeVertexNormals(); const n = g.attributes.normal, W1 = g.parameters.widthSegments + 1; for (let j = 0; j < p.count; j += W1) { const a = j, b = j + W1 - 1; v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a1204 }), MAX = 90, geo = shell(), mesh = new THREE.InstancedMesh(geo, mat, MAX), pop = new THREE.Mesh(geo, mat);
mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.count = 0; pop.visible = false; scene.add(mesh, pop);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), from = new THREE.Vector3(), last = new THREE.Vector3(1e9); let seen = null, version = -1, left = 0;
return {
  mesh,
  take(n) { from.set(...n.p); left = 1; },
  update(nuts, eye, dir, dt) {
    if (nuts !== seen || nuts.version !== version || last.distanceToSquared(eye) > 1) { seen = nuts; version = nuts.version; last.copy(eye); mesh.count = 0; const near = [];
      nuts.each(eye.x, eye.z, lite ? 46 : 66, n => near.push([Math.hypot(n.p[0] - eye.x, n.p[2] - eye.z), n])); near.sort((a, b) => a[0] - b[0]);
      for (const [, n] of near.slice(0, MAX)) { Q.setFromUnitVectors(UP, P.set(...n.up)).multiply(Q2.setFromAxisAngle(UP, n.turn)).multiply(Q2.setFromAxisAngle(SIDE, 1.3)); mesh.setMatrixAt(mesh.count++, M.compose(P.set(...n.p), Q, S.setScalar(NUT.size))); } // lying on its side
      mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
    pop.visible = left > 0; if (left > 0) { left -= dt * 3.4; const k = clamp(1 - left, 0, 1), e = k * k; pop.position.copy(from).lerp(P.copy(eye).addScaledVector(dir, .34), Math.min(1, k * 1.5)); pop.position.y -= e * .16; pop.scale.setScalar(NUT.size * (1 - e) * .8 + .001); pop.rotation.set(1.3, k * 5, 0); }
  },
};
};
