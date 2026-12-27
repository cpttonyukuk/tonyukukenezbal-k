// Kamış ve makara: parçalı kamış bükülür, makara kolu döner.
import * as THREE from 'three';

export function createRod({ blank = 0x16181c, accent = 0x8f1d1d, grip = 0xb08a5c, metalC = 0xa9adb3, len = 2.28, reelS = 1 } = {}) {
  const group = new THREE.Group();
  const M = (c, r, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const carbon = M(blank, 0.3, 0.35), eva = M(0x1b1b1b, 0.95), cork = M(grip, 0.9), metal = M(metalC, 0.28, 0.9), black = M(0x202226, 0.4, 0.5), red = M(accent, 0.45, 0.2), line = M(0xd6e2d8, 0.5);
  const add = (p, geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; p.add(o); return o; };
  const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
  // sap (y ekseni oltanın ucu, -z alt yüz)
  add(group, cyl(0.013, 0.014, 0.26), eva, 0, -0.2, 0); add(group, new THREE.SphereGeometry(0.0165, 12, 8), black, 0, -0.335, 0);
  add(group, cyl(0.0125, 0.0125, 0.16), black, 0, 0, 0); add(group, cyl(0.0095, 0.0135, 0.18), cork, 0, 0.17, 0); add(group, cyl(0.0138, 0.0138, 0.008), metal, 0, 0.079, 0); add(group, cyl(0.0142, 0.0142, 0.012), red, 0, -0.075, 0);
  // makara
  const reel = new THREE.Group(); reel.scale.setScalar(reelS); group.add(reel);
  add(reel, new THREE.BoxGeometry(0.012, 0.075, 0.007), black, 0, 0, -0.014); add(reel, new THREE.BoxGeometry(0.01, 0.018, 0.05), black, 0, -0.004, -0.04);
  add(reel, new THREE.SphereGeometry(0.024, 16, 12), black, 0, -0.012, -0.072).scale.set(0.8, 1.15, 1);
  add(reel, cyl(0.025, 0.021, 0.02, 20), black, 0, 0.018, -0.072); const spool = add(reel, cyl(0.019, 0.019, 0.026, 20), line, 0, 0.041, -0.072); add(reel, cyl(0.0235, 0.0225, 0.006, 20), metal, 0, 0.056, -0.072); add(reel, cyl(0.006, 0.01, 0.012, 12), red, 0, 0.064, -0.072);
  const bail = add(reel, new THREE.TorusGeometry(0.029, 0.0013, 6, 20, Math.PI), metal, 0, 0.03, -0.072); bail.rotation.y = Math.PI / 2;
  const crank = new THREE.Group(); crank.position.set(0.03, -0.012, -0.072); reel.add(crank);
  add(crank, cyl(0.004, 0.004, 0.035, 8), metal, 0.002, 0, 0, 0, Math.PI / 2); add(crank, new THREE.BoxGeometry(0.004, 0.052, 0.009), metal, 0.02, 0.024, 0);
  const knob = add(crank, cyl(0.0075, 0.009, 0.026, 12), black, 0.036, 0.048, 0, 0, Math.PI / 2);
  // kamış: 9 parça, her biri bir öncekine bağlı
  const N = 9, L = len / N, seg = [], rad = (k) => 0.0068 * (1 - k) + 0.0011; let p = group, y0 = 0.26;
  for (let i = 0; i < N; i++) {
    const g = new THREE.Group(); g.position.y = y0; p.add(g); seg.push(g);
    add(g, cyl(rad((i + 1) / N), rad(i / N), L, 8), carbon, 0, L / 2, 0);
    if (i < 8) { const r = 0.0115 * (1 - i / N) + 0.003; const t = add(g, new THREE.TorusGeometry(r, 0.0011, 5, 12), metal, 0, L * 0.9, -r - rad(i / N), Math.PI / 2); t.castShadow = false; add(g, cyl(rad(i / N) + 0.0012, rad(i / N) + 0.0012, 0.022, 8), red, 0, L * 0.9, 0); }
    p = g; y0 = L;
  }
  const tip = new THREE.Object3D(); tip.position.set(0, L, 0); p.add(tip);
  const mat = new THREE.Matrix4(), x = new THREE.Vector3();
  return {
    group,
    place(seat, dir, up, bend, turn) {
      x.crossVectors(dir, up).normalize(); mat.makeBasis(x, dir, up); group.quaternion.setFromRotationMatrix(mat); group.position.copy(seat);
      const q = seg.length; seg.forEach((g, i) => { g.rotation.x = (-bend * (i + 1) * 2) / (q * (q + 1)); });
      crank.rotation.x = turn; group.updateMatrixWorld(true);
    },
    dispose() { group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); group.removeFromParent(); },
    knob: (out = new THREE.Vector3()) => knob.getWorldPosition(out),
    tip: (out = new THREE.Vector3()) => tip.getWorldPosition(out),
  };
}
