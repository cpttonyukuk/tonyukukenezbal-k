// Limandaki insanlar: sahil güvenlik askerleri, kahve içenler, balık tutanlar, gezenler.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createRod } from './rod.js';
import { RODS } from './gear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = V(0, 1, 0);
const wpos = (b) => V().setFromMatrixPosition(b.matrixWorld), clamp = (v, a, b) => Math.min(Math.max(v, a), b), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function turn(b, dq) { b.parent.getWorldQuaternion(q1); q2.copy(q1).invert(); b.quaternion.premultiply(q1.clone().premultiply(dq).premultiply(q2)); b.updateWorldMatrix(false, true); }
const aim = (b, c, d) => turn(b, new THREE.Quaternion().setFromUnitVectors(wpos(c).sub(wpos(b)).normalize(), d));
const point = (B, X, s) => V().fromArray(X.el[s].yer).applyMatrix4(B[`wrist_${s}`].matrixWorld);
function reach(B, X, side, target) {
  const U = B[`upperarm01_${side}`], L = B[`lowerarm01_${side}`], H = B[`wrist_${side}`], dq = new THREE.Quaternion();
  for (let n = 0; n < 2; n++) {
    const S = wpos(U), E = wpos(L), W = wpos(H), T = target.clone().sub(point(B, X, side)).add(W), a = S.distanceTo(E), b = E.distanceTo(W), d = clamp(S.distanceTo(T), Math.abs(a - b) + 0.03, (a + b) * 0.995);
    const u = S.clone().sub(E), v = W.clone().sub(E); turn(L, dq.setFromAxisAngle(u.clone().cross(v).normalize(), Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)) - u.angleTo(v)));
    turn(U, dq.setFromUnitVectors(wpos(H).sub(S).normalize(), T.sub(S).normalize()));
  }
}

const std = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const mesh = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
const cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), bx = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const plastic = std(0xf1f0ea, 0.45), wood = std(0x7a4f2c, 0.6), glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.35 }), tea = std(0x8c2f0e, 0.15), china = std(0xfafaf7, 0.25), coffee = std(0x24120a, 0.2);
function chair() { const g = new THREE.Group(); mesh(g, bx(0.46, 0.035, 0.44), plastic, 0, 0.43, 0); for (const x of [-0.2, 0.2]) { for (const z of [-0.19, 0.19]) mesh(g, bx(0.04, 0.43, 0.04), plastic, x, 0.215, z); mesh(g, bx(0.04, 0.03, 0.4), plastic, x * 1.12, 0.65, 0.02); mesh(g, bx(0.035, 0.22, 0.035), plastic, x * 1.12, 0.54, -0.17); } for (let i = -2; i <= 2; i++) mesh(g, bx(0.05, 0.42, 0.02), plastic, i * 0.088, 0.66, 0.225).rotation.x = 0.14; mesh(g, bx(0.46, 0.06, 0.03), plastic, 0, 0.88, 0.255).rotation.x = 0.14; return g; } // arkalık +z'de
function cup(kind) { const g = new THREE.Group(); if (kind) { mesh(g, cyl(0.024, 0.019, 0.085, 14), glass, 0, 0.045, 0); mesh(g, cyl(0.021, 0.017, 0.066, 14), tea, 0, 0.037, 0); } else { mesh(g, cyl(0.03, 0.021, 0.05, 16), china, 0, 0.027, 0); mesh(g, cyl(0.026, 0.026, 0.004, 14), coffee, 0, 0.05, 0); mesh(g, new THREE.TorusGeometry(0.014, 0.0035, 6, 12), china, 0.034, 0.03, 0); } return g; }
function table() { const g = new THREE.Group(); mesh(g, cyl(0.44, 0.44, 0.03, 28), plastic, 0, 0.72, 0); mesh(g, cyl(0.03, 0.03, 0.7), plastic, 0, 0.36, 0); for (let i = 0; i < 4; i++) { const l = mesh(g, bx(0.4, 0.035, 0.05), plastic, Math.cos(i * 1.571) * 0.18, 0.03, Math.sin(i * 1.571) * 0.18); l.rotation.y = -i * 1.571; } mesh(g, cyl(0.05, 0.04, 0.02), china, 0.06, 0.745, -0.08); return g; }

export async function createNpcs({ scene, world, gltf, P, sound, mobile }) {
  const L = new GLTFLoader(), v = window.ENEZ_V || '', X = gltf.asset.extras, KL = X.klip;
  const models = Object.fromEntries(await Promise.all(['asker', 'amca', 'abi', 'kadin'].map(async (n) => [n, (await L.loadAsync(`assets/insan/${n}.glb?v=${v}`)).scene])));
  const alt = Object.fromEntries(await Promise.all(['amca2', 'abi2'].map(async (n) => { const t = await new THREE.TextureLoader().loadAsync(`assets/insan/${n}.webp?v=${v}`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return [n, t]; })));
  const H0 = 0.963; // balıkçının kalça yüksekliği
  const quayY = 1.5, all = [], G = new THREE.Group(); scene.add(G);
  const block = (x, z, r) => world.solids.push([[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]);

  function person(kind, tex, px, py, yaw, o = {}) { // yaw: 0 kuzeye (-z) bakar
    const m = clone(models[kind]), g = new THREE.Group(), B = {}; m.rotation.y = Math.PI; g.add(m); let mat = null;
    m.traverse((b) => { if (b.isBone) B[b.name] = b; if (b.isMesh) { b.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.7); b.castShadow = b.receiveShadow = true; if (!models[kind].mat) { models[kind].mat = b.material; b.material.map.anisotropy = 4; } mat = b; } });
    if (tex) { alt[tex].mat = alt[tex].mat || Object.assign(models[kind].mat.clone(), { map: alt[tex] }); mat.material = alt[tex].mat; } else mat.material = models[kind].mat;
    const mx = new THREE.AnimationMixer(m), act = {}, hip = B.root.position.y, k = hip / H0;
    for (const c of gltf.animations) if ((o.clips || ['dur']).includes(c.name)) { const a = mx.clipAction(c); a.play(); a.paused = true; a.setEffectiveWeight(0); act[c.name] = a; }
    const [x, z] = P(px, py), n = { kind, m, g, B, mx, act, k, x, z, yaw, seed: all.length * 7.31 + 2.2, saved: Object.values(B).map((b) => [b, b.quaternion.clone()]), s: 0.95 + ((all.length * 37) % 10) / 100, ...o };
    if (o.sit) n.s = 1; g.scale.setScalar(n.s); g.position.set(x, quayY, z); g.rotation.y = yaw; G.add(g); all.push(n); if (!o.path && !o.sit) block(x, z, 0.28); return n;
  }
  const play = (n, w, time) => { for (const c in n.act) { const a = n.act[c]; a.setEffectiveWeight(w[c] || 0); a.time = (((time[c] || 0) % KL[c].sure) + KL[c].sure) % KL[c].sure; } for (const [b, q] of n.saved) b.quaternion.copy(q); n.mx.update(0); for (const e of n.saved) e[1].copy(e[0].quaternion); n.B.root.position.multiplyScalar(n.k); };
  const fingers = (n, kl, kr) => { for (const f in X.gevsek) { const b = n.B[f], k = f.endsWith('_L') ? kl : kr; if (b) b.quaternion.fromArray(X.gevsek[f]).slerp(q1.fromArray(X.kavra[f]), k); } };

  // --- kahve masaları
  function cafe(px, py, rot, who) {
    const [x, z] = P(px, py), t = table(); t.position.set(x, quayY, z); G.add(t); block(x, z, 0.5);
    who.forEach(([kind, tex, kindCup], i) => {
      const a = rot + (i * Math.PI * 2) / who.length, R = 0.86, cx = x + Math.sin(a) * R, cz = z + Math.cos(a) * R, c = chair(); c.position.set(cx, quayY, cz); c.rotation.y = a; G.add(c); block(cx, cz, 0.32);
      const n = person(kind, tex, 0, 0, a, { sit: 0.45 }); n.x = cx; n.z = cz; n.g.position.set(cx, quayY, cz); n.cup = cup(kindCup); G.add(n.cup); n.rest = V(x + Math.sin(a + 0.3) * 0.3, quayY + 0.735, z + Math.cos(a + 0.3) * 0.3); n.T = V(x, quayY + 1.15, z);
    });
    return [x, z];
  }
  const edge = (x) => 803 - ((x - 503) * 30) / 183, Q = 0.1625;
  const [sx, sz] = cafe(607, 791.6, 0.4, [['amca', '', 1], ['abi', 'abi2', 0], ['amca', 'amca2', 1]]); sound.spot('kahve', sx, sz, 0.55, 3, 26);
  // --- balık tutanlar
  const rods = Object.values(RODS);
  function angler(kind, tex, px, py, yaw, i, seat) {
    const n = person(kind, tex, px, py, yaw, { clips: ['bekle', 'sar'], sit: seat ? 0.45 : 0 }); n.rod = createRod(rods[i % 3].look); G.add(n.rod.group); n.reelT = 6 + i * 5; n.reel = 0; n.crank = 0;
    if (seat) { const c = chair(); c.position.set(n.x, quayY, n.z); c.rotation.y = yaw; G.add(c); block(n.x, n.z, 0.32); }
    const f = V(-Math.sin(yaw), 0, -Math.cos(yaw)), r = V(-f.z, 0, f.x), D = 9 + i * 2.5; n.fl = V(n.x + f.x * D, 0.02, n.z + f.z * D); n.float = mesh(G, new THREE.SphereGeometry(0.07, 12, 8), std(0xe23a2a, 0.35), n.fl.x, 0.02, n.fl.z);
    n.lg = new THREE.BufferGeometry(); n.lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(30), 3)); n.line = new THREE.Line(n.lg, new THREE.LineBasicMaterial({ color: 0xf2f7f7, transparent: true, opacity: 0.55 })); n.line.frustumCulled = false; G.add(n.line);
    const b = new THREE.Group(), bm = std([0x2c6ea6, 0xc9ccd0, 0xb8452f][i % 3], 0.5); bm.side = THREE.DoubleSide; mesh(b, new THREE.CylinderGeometry(0.15, 0.115, 0.28, 20, 1, true), bm, 0, 0.14, 0); mesh(b, cyl(0.125, 0.125, 0.01), std(0x1d4256, 0.1), 0, 0.2, 0); b.position.set(n.x + r.x * 0.6 - f.x * 0.2, quayY, n.z + r.z * 0.6 - f.z * 0.2); G.add(b);
  }
  angler('abi', '', 587, edge(587) + 1.3, -Q + 0.1, 0); angler('amca', '', 616.5, edge(616.5) + 1.5, -Q - 0.1, 1, true); angler('abi', 'abi2', 623, edge(623) + 1.3, -Q, 2);
  // --- sahil güvenlik: nöbetçi ve devriye
  person('asker', '', 572.4, 799.4, -1.35, { guard: true });
  person('asker', '', 534, edge(534) + 3.2, 0, { clips: ['dur', 'yuru'], guard: true, path: [P(534, edge(534) + 3.2), P(566, edge(566) + 3.4)], sp: 1.25 });
  // --- ayakta sohbet edenler, gezen
  person('abi', '', 593.2, 799.2, 1.33, { talk: 1 }); person('kadin', '', 591.7, 798.8, -1.8, { talk: 0 });
  person('amca', 'amca2', 600, edge(600) + 3.4, 0, { clips: ['dur', 'yuru'], path: [P(586, edge(586) + 3.3), P(676, edge(676) + 4)], sp: 1.05 });
  if (!mobile) { person('kadin', '', 640, 800, 0, { clips: ['dur', 'yuru'], path: [P(632, 797), P(648, 822)], sp: 1.2 }); cafe(633, 790.2, 1.1, [['abi', '', 0], ['amca', 'amca2', 1]]); }

  const fwd = (n) => V(-Math.sin(n.yaw), 0, -Math.cos(n.yaw));
  function pose(n, t, dt) {
    const u = t + n.seed, B = n.B, F = fwd(n), R = V(-F.z, 0, F.x);
    if (n.path) {
      const T = n.path[n.pi || 0], dx = T[0] - n.x, dz = T[1] - n.z, d = Math.hypot(dx, dz); n.wait = Math.max(0, (n.wait || 0) - dt); n.v = n.v || 0;
      if (d < 0.6 && !n.wait) { n.pi = ((n.pi || 0) + 1) % n.path.length; n.wait = 4 + (n.seed % 4); } const go = n.wait ? 0 : 1; if (go) n.yaw += clamp(wrap(Math.atan2(-dx, -dz) - n.yaw), -2 * dt, 2 * dt);
      const near = n.pp && Math.hypot(n.pp.x - n.x - F.x * 0.9, n.pp.z - n.z - F.z * 0.9) < 0.8; n.v += ((go && !near ? n.sp : 0) - n.v) * Math.min(1, 4 * dt); n.x += F.x * n.v * dt; n.z += F.z * n.v * dt; n.g.position.set(n.x, quayY, n.z); n.g.rotation.y = n.yaw;
      n.ph = ((n.ph || 0) + (n.v * dt) / (KL.yuru.hiz * KL.yuru.sure * n.k * n.s)) % 1; const w = clamp(n.v / n.sp, 0, 1); play(n, { dur: 1 - w, yuru: w }, { dur: u, yuru: n.ph * KL.yuru.sure });
    } else if (n.rod) { n.reelT -= dt; if (n.reelT < 0) { n.reel = n.reel ? 0 : 1; n.reelT = n.reel ? 2.5 : 9 + (n.seed % 5) * 2; } n.rk = (n.rk || 0) + (n.reel - (n.rk || 0)) * Math.min(1, 5 * dt); n.crank += dt * 9 * n.rk; play(n, { bekle: 1 - n.rk, sar: n.rk }, { bekle: u * 0.45, sar: u }); } else play(n, { dur: 1 }, { dur: u * 0.9 });
    if (n.sit) { B.root.position.set(0, n.sit + 0.1, 0.02); }
    n.g.updateMatrixWorld(true);
    if (n.sit) { // oturuş: uyluklar öne, baldırlar aşağı
      turn(B.spine05, new THREE.Quaternion().setFromAxisAngle(R, n.rod ? -0.05 : 0.36 + Math.sin(u * 0.4) * 0.05));
      for (const [s, k] of [['L', -1], ['R', 1]]) { aim(B[`upperleg01_${s}`], B[`lowerleg01_${s}`], F.clone().addScaledVector(R, k * 0.2).addScaledVector(UP, -0.1).normalize()); aim(B[`lowerleg01_${s}`], B[`foot_${s}`], V(0, -1, 0).addScaledVector(F, -0.12 + 0.1 * k).normalize()); aim(B[`foot_${s}`], B[`toe1_1_${s}`], F.clone().addScaledVector(R, k * 0.25).addScaledVector(UP, -0.36).normalize()); }
    }
    // baş: ara sıra çevreye, sohbette karşısındakine; yakınından geçersen sana bakar
    const pd = n.pp ? Math.hypot(n.pp.x - n.x, n.pp.z - n.z) : 99; let hy = Math.sin(u * 0.31) * 0.4 * Math.max(0, Math.sin(u * 0.17)) + Math.sin(u * 0.7) * 0.06; if (pd < 3.5 && !n.path) hy = clamp(wrap(Math.atan2(n.x - n.pp.x, n.z - n.pp.z) - n.yaw), -0.95, 0.95); n.hy = (n.hy || 0) + (hy - (n.hy || 0)) * Math.min(1, 3 * dt);
    turn(B.neck01, new THREE.Quaternion().setFromAxisAngle(UP, n.hy * 0.45)); turn(B.head, new THREE.Quaternion().setFromAxisAngle(UP, n.hy * 0.5)); if (n.talk !== undefined || n.cup) turn(B.head, new THREE.Quaternion().setFromAxisAngle(R, Math.sin(u * 2.7) * 0.05 * Math.max(0, Math.sin(u * 0.6))));
    if (n.rod) {
      const el = 0.72 + n.rk * 0.35, dir = F.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)); if (n.sit) reach(B, X, 'L', V(n.x, quayY + 0.84, n.z).addScaledVector(F, 0.4).addScaledVector(R, -0.12));
      turn(B.wrist_L, new THREE.Quaternion().setFromUnitVectors(V().fromArray(X.el.L.eksen).transformDirection(B.wrist_L.matrixWorld), dir)); n.rod.place(point(B, X, 'L'), dir, R.clone().cross(dir).normalize(), 0.08 + n.rk * 0.25, n.crank); reach(B, X, 'R', n.rod.knob()); fingers(n, 1, 0.9);
      const tp = n.rod.tip(), a = n.lg.attributes.position, fy = 0.02 + Math.sin(u * 1.8) * 0.015; n.float.position.y = fy; for (let i = 0; i < 10; i++) { const k = i / 9; a.setXYZ(i, tp.x + (n.fl.x - tp.x) * k, Math.max(0.02, tp.y + (fy - tp.y) * k - 1.6 * k * (1 - k) * (1 - n.rk * 0.8)), tp.z + (n.fl.z - tp.z) * k); } a.needsUpdate = true;
    } else if (n.cup) { // yudum: masadan ağza ve geri
      const c = (u * 0.09 + n.seed) % 1, sip = clamp(Math.min((c - 0.55) / 0.09, (0.86 - c) / 0.09), 0, 1), k = sip * sip * (3 - 2 * sip), mouth = wpos(B.head).addScaledVector(F, 0.15).addScaledVector(UP, 0.005), hand = c > 0.42 && c < 0.97, pos = n.rest.clone().lerp(mouth, k);
      const free = V(n.x, quayY + 0.6, n.z).addScaledVector(F, 0.36).addScaledVector(R, 0.17), h = clamp(Math.min((c - 0.42) / 0.1, (0.99 - c) / 0.1), 0, 1); reach(B, X, 'R', free.lerp(pos.clone().addScaledVector(UP, 0.03), h * h * (3 - 2 * h))); reach(B, X, 'L', V(n.x, quayY + 0.6, n.z).addScaledVector(F, 0.36).addScaledVector(R, -0.17).addScaledVector(UP, Math.max(0, Math.sin(u * 0.9)) * 0.12 * (1 - k)));
      n.cup.position.copy(pos); n.cup.rotation.set(0, n.yaw, 0); if (hand && k > 0.6) n.cup.rotateX(0.5 * (k - 0.6) * 2.5); fingers(n, 0.3, 0.25 + 0.55 * h);
    } else if (n.talk !== undefined) { // konuşurken el hareketi
      const g = Math.max(0, Math.sin(u * 0.55 + n.talk * 3.1)) ** 0.7, a = V(n.x, quayY + 0.95 + g * 0.22 + Math.sin(u * 3.1) * 0.05 * g, n.z).addScaledVector(F, 0.16 + 0.2 * g).addScaledVector(R, 0.26 + Math.sin(u * 2.3) * 0.06 * g); reach(B, X, 'R', a); fingers(n, 0.15, 0.1);
    } else if (n.guard && !(n.v > 0.1)) { for (const [s, k] of [['L', -1], ['R', 1]]) reach(B, X, s, V(n.x, quayY + 0.93 * n.s, n.z).addScaledVector(F, -0.17).addScaledVector(R, k * 0.04)); fingers(n, 0.5, 0.5); } else fingers(n, 0.35, 0.35);
  }
  let tick = 0;
  return {
    all, group: G,
    update(t, dt, p) {
      tick += 1; const c = P(600, 795), far = Math.hypot(p.x - c[0], p.z - c[1]); G.visible = far < 420; if (!G.visible) return;
      all.forEach((n, i) => { const d = Math.hypot(p.x - n.x, p.z - n.z), every = d < 30 ? 1 : d < 80 ? 2 : 5; n.g.visible = d < 260; n.acc = (n.acc || 0) + dt; if ((tick + i) % every && n.once) return; n.pp = p; n.once = true; pose(n, t, Math.min(n.acc, 0.2)); n.acc = 0; });
    },
  };
}
