// Oyuncu karakteri: gerçekçi balıkçı modeli (assets/balikci.glb), gerçek insan hareket
// kayıtlarından yürüme/koşma/olta animasyonları, iki elin oltaya oturtulması, kamera ve girdi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRod } from './rod.js';

const WALK_SPEED = 2; // m/s
const RUN_SPEED = 5.5; // Shift
const TURN_SPEED = 9;
const JOY_R = 50;
const CAST_FROM = 0.2, CAST_HOLD = 0.76, CAST_TO = 1.85, CAST_RATE = 1.15, CAST_RELEASE = 1.06; // 'at' klibindeki saniyeler
// Atışta oltanın yatayla açısı (0 ileri, 90 dik, 180 geri)
const CAST_ROD = [[0.2, 58], [0.4, 100], [0.6, 150], [0.75, 172], [0.88, 165], [0.98, 122], [1.06, 70], [1.14, 34], [1.3, 20], [1.85, 34]];

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const key = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, x] = K[i], [b, y] = K[i + 1], k = clamp((t - a) / (b - a), 0, 1); return x + (y - x) * k; };

export const loadCharacter = () => new GLTFLoader().loadAsync(`assets/balikci.glb?v=${window.ENEZ_V || ''}`);

export function createPlayer({ scene, camera, renderer, world, gltf }) {
  const root = new THREE.Group(), model = gltf.scene, X = gltf.asset.extras;
  model.rotation.y = Math.PI; // model +z'ye bakar, oyun -z'ye
  root.add(model); scene.add(root);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.receiveShadow = true; o.castShadow = o.material.name !== 'kas' && o.material.name !== 'kirpik';
    for (const k of ['map', 'normalMap']) if (o.material[k]) o.material[k].anisotropy = aniso;
  });
  const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const mixer = new THREE.AnimationMixer(model), act = {};
  for (const c of gltf.animations) { const a = mixer.clipAction(c); a.play(); a.paused = true; a.setEffectiveWeight(0); act[c.name] = a; }
  let rod = createRod(); scene.add(rod.group);

  const s = { x: 0, z: 0, yaw: 0, v: 0, fishing: false, bite: false, castT: -1, phase: 0, fish: 0, elev: 0.5, slide: 0, right: 0, crank: 0, bend: 0,
    mode: false, hold: 0, charging: false, fight: false, tension: 0, pump: 0, reel: 0, target: null, show: false, cam: 0 };
  let t = 0;
  let camYaw = 0;
  let camPitch = 0.16;
  let camDist = 4.6;

  // Klavye
  const keys = {};
  window.addEventListener('keydown', (e) => { keys[e.code] = true; });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // Sanal joystick (dokunmatik)
  const joy = { x: 0, y: 0 };
  const joyEl = document.createElement('div');
  joyEl.id = 'joy';
  const knob = document.createElement('div');
  knob.id = 'joy-knob';
  joyEl.appendChild(knob);
  document.body.appendChild(joyEl);
  let joyId = null;
  const moveJoy = (e) => {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    const k = len > JOY_R ? JOY_R / len : 1;
    dx *= k;
    dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / JOY_R;
    joy.y = -dy / JOY_R;
  };
  joyEl.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    joyEl.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) moveJoy(e); });
  const endJoy = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    joy.x = 0;
    joy.y = 0;
    knob.style.transform = 'translate(0px, 0px)';
  };
  joyEl.addEventListener('pointerup', endJoy);
  joyEl.addEventListener('pointercancel', endJoy);

  // Kamera: fare oynadıkça döner (tıklayınca imleç kilitlenir), dokunmatikte sürükleyerek
  const cv = renderer.domElement, ui = { panel: false, free: false, noLock: !cv.requestPointerLock, edge: 0 };
  const locked = () => document.pointerLockElement === cv;
  const look = (dx, dy) => { camYaw -= dx; camPitch = clamp(camPitch + dy, -0.3, 1.3); };
  let drag = null, wasLocked = false;
  function lock() { // true: bu tıklama yalnız imleci kilitledi
    if (locked() || ui.noLock || ui.panel) return false;
    ui.free = false;
    try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { ui.noLock = true; }); } catch (_) { ui.noLock = true; }
    return !ui.noLock;
  }
  document.addEventListener('pointerlockerror', () => { ui.noLock = true; });
  document.addEventListener('pointerlockchange', () => { if (wasLocked && !locked()) ui.free = true; wasLocked = locked(); ui.edge = 0; document.body.classList.toggle('kilitli', wasLocked); });
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) { look((e.clientX - drag.x) * 0.0065, (e.clientY - drag.y) * 0.0045); drag.x = e.clientX; drag.y = e.clientY; return; }
    if (e.pointerType !== 'mouse' || ui.panel) return;
    if (locked()) look(clamp(e.movementX, -160, 160) * 0.0023, clamp(e.movementY, -160, 160) * 0.0019);
    else if (!ui.free || ui.noLock) {
      if (e.target === cv) look(e.movementX * 0.0042, e.movementY * 0.0026);
      const k = e.clientX / innerWidth; ui.edge = e.target !== cv ? 0 : k < 0.06 ? k / 0.06 - 1 : k > 0.94 ? (k - 0.94) / 0.06 : 0; // kenarda dönmeye devam
    }
  });
  document.addEventListener('pointerleave', () => { ui.edge = 0; });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  window.addEventListener('pointerup', endDrag); window.addEventListener('pointercancel', endDrag);
  renderer.domElement.addEventListener('wheel', (e) => {
    camDist = clamp(camDist + e.deltaY * 0.01, 2.2, 25);
  }, { passive: true });

  camYaw = s.yaw;

  // su, engel ya da rıhtım dibindeki deniz seviyesi şerit (oradaysa yukarı çıkabilir)
  const isWater = (x, z) => world.isWater(x, z) || world.blocked(x, z) || (world.height(x, z) < 0.2 && world.height(x, z) <= world.height(s.x, s.z));
  const groundAt = (x, z) => Math.max(world.height(x, z), 0);

  // ---- iskelet yardımcıları (dünya uzayında döndürme, iki kemikli kol uzatma)
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  const wpos = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  const turn = (b, dq, k = 1) => { // dq: dünya uzayı dönüşü
    b.parent.getWorldQuaternion(q1); q2.copy(q1).invert();
    q3.identity().slerp(dq, k); b.quaternion.premultiply(q1.clone().premultiply(q3).premultiply(q2)); b.updateWorldMatrix(false, true);
  };
  const handPoint = (side) => new THREE.Vector3().fromArray(X.el[side].yer).applyMatrix4(bones[`wrist_${side}`].matrixWorld);
  const handAxis = (side) => new THREE.Vector3().fromArray(X.el[side].eksen).transformDirection(bones[`wrist_${side}`].matrixWorld);
  function reach(side, target, w) { // avuç içi hedefe gelsin
    if (w < 0.01) return;
    const U = bones[`upperarm01_${side}`], L = bones[`lowerarm01_${side}`], H = bones[`wrist_${side}`], dq = new THREE.Quaternion();
    for (let n = 0; n < 2; n++) {
      const S = wpos(U), E = wpos(L), W = wpos(H), T = target.clone().sub(handPoint(side)).multiplyScalar(n ? 1 : w).add(W);
      const a = S.distanceTo(E), b = E.distanceTo(W), d = clamp(S.distanceTo(T), Math.abs(a - b) + 0.03, (a + b) * 0.995);
      const now = S.clone().sub(E).angleTo(W.clone().sub(E)), want = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      const ax = S.clone().sub(E).cross(W.clone().sub(E)).normalize();
      turn(L, dq.setFromAxisAngle(ax, want - now));
      turn(U, dq.setFromUnitVectors(wpos(H).sub(S).normalize(), T.sub(S).normalize()));
      if (w < 1) return;
    }
  }
  const fing = Object.keys(X.gevsek), GEV = {}, KAV = {};
  for (const f of fing) { GEV[f] = new THREE.Quaternion().fromArray(X.gevsek[f]).normalize(); KAV[f] = new THREE.Quaternion().fromArray(X.kavra[f]).normalize(); }
  const saved = Object.values(bones).map((b) => [b, b.quaternion.clone()]);
  const set = (n, w, time) => { const a = act[n], d = a.getClip().duration; a.setEffectiveWeight(w); a.time = ((time % d) + d) % d; };

  function animate(dt) {
    const K = X.klip, run = clamp((s.v - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1), go = clamp(s.v / WALK_SPEED, 0, 1);
    const stride = THREE.MathUtils.lerp(K.yuru.hiz * K.yuru.sure, K.kos.hiz * K.kos.sure * 1.1, run);
    s.phase = (s.phase + (s.v * dt) / stride) % 1;
    s.fish = damp(s.fish, s.fishing ? 1 : 0, s.fishing ? 7 : 5, dt);
    let cast = 0;
    if (s.castT >= 0) { s.castT += dt * CAST_RATE; if (s.charging) s.castT = Math.min(s.castT, CAST_HOLD); if (s.castT >= CAST_TO) s.castT = -1; else cast = clamp((s.castT - CAST_FROM) / 0.15, 0, 1) * clamp((CAST_TO - s.castT) / 0.4, 0, 1); }
    const f = s.fish * (1 - cast), g = (1 - s.fish) * (1 - cast);
    s.rl = damp(s.rl || 0, s.reel > 0.05 ? 1 : 0, 6, dt); s.hold = damp(s.hold, s.mode ? 1 : 0, 6, dt); s.pump = damp(s.pump, 0, 4.5, dt); s.lean = damp(s.lean || 0, s.fight ? 0.1 + s.tension * 0.2 + s.pump * 0.16 : 0, 7, dt);
    s.shw = damp(s.shw || 0, s.show ? 1 : 0, 6, dt);
    for (const [b, q] of saved) b.quaternion.copy(q); // önceki karenin el düzeltmelerini geri al
    set('dur', g * (1 - go), t); set('yuru', g * go * (1 - run), (s.phase + K.yuru.faz) * K.yuru.sure); set('kos', g * go * run, (s.phase + K.kos.faz) * K.kos.sure);
    set('at', cast, s.castT >= 0 ? s.castT : 0); set('bekle', f * (1 - s.rl), t * 0.5); set('sar', f * s.rl, t * 1.1);
    mixer.update(0);
    for (const e of saved) e[1].copy(e[0].quaternion);

    root.updateWorldMatrix(true, true);
    const F = new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), R = new THREE.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw)), dq = new THREE.Quaternion();
    if (s.lean > 0.005) { turn(bones.spine05, dq.setFromAxisAngle(R, s.lean)); turn(bones.neck01, dq.setFromAxisAngle(R, -s.lean * 0.7)); } // balığa asılırken geriye yaslan
    // olta açısı
    const casting = s.castT >= 0, idle = THREE.MathUtils.lerp(0.42, 0.62, run) + Math.sin(s.phase * Math.PI * 4) * 0.03 * go;
    const aim = s.show ? 0.1 : s.fight ? 0.78 + s.pump * 0.5 + Math.sin(t * 1.7) * 0.03 : s.fishing ? (s.lift ? 1.35 : s.bite ? 0.62 : 0.8) : idle;
    if (casting) s.elev = damp(s.elev, THREE.MathUtils.degToRad(key(CAST_ROD, s.castT)), 40, dt); else s.elev = damp(s.elev, aim, s.fight ? 9 : 7, dt);
    s.slide = damp(s.slide, casting && s.castT < 1.5 ? 1 : 0, 9, dt); // atışta sol el sapın dibinde
    s.right = damp(s.right, (s.fishing || casting) && s.mode ? 1 : 0, 9, dt);
    const side = -0.1 * (1 - s.fish) - 0.55 * s.shw, dir = F.clone().multiplyScalar(Math.cos(s.elev)).addScaledVector(R, side); dir.y = Math.sin(s.elev); dir.normalize();
    // gezerken olta sırtta asılı
    const h = s.hold * s.hold * (3 - 2 * s.hold), ch = bones.spine01, inCh = (x, y, z) => new THREE.Vector3(x, y, z).transformDirection(ch.matrixWorld);
    const bDir = inCh(-0.42, 0.9, -0.08), bPos = wpos(ch).addScaledVector(inCh(0, 0, -1), 0.2).addScaledVector(bDir, -0.2);
    const hl = bones.wrist_L; turn(hl, dq.setFromUnitVectors(handAxis('L'), dir), 0.6 * h);
    const rd = bDir.clone().lerp(dir, h).normalize(), seat = bPos.lerp(handPoint('L').addScaledVector(dir, 0.3 * s.slide), h);
    let up = R.clone().cross(dir); up = inCh(0, 0, -1).negate().lerp(up, h); up.addScaledVector(rd, -up.dot(rd)).normalize(); // oltanın üst yüzü
    // bükülme
    const want = casting ? (s.castT < 0.95 ? -0.35 : s.castT < 1.12 ? -1.0 : 0.25) : s.fight ? 0.35 + s.tension * 1.25 + s.pump * 0.25 + Math.sin(t * 23) * 0.05 * s.tension : s.lift ? 0.7 : s.bite ? 0.5 + Math.sin(t * 26) * 0.25 : s.fishing && !s.show ? 0.1 : 0.03;
    s.bend = damp(s.bend, want, 14, dt);
    s.crank += dt * 13 * s.reel;
    rod.place(seat, rd, up, s.bend * h, s.crank);
    // sağ el: atışta oltada, beklerken/çekerken makara kolunda, gösterirken balığın misinasında
    const knob = rod.knob().lerp(seat.clone().addScaledVector(rd, clamp(handPoint('R').sub(seat).dot(rd), -0.2, 0.05)), s.slide).lerp(holdPoint(), s.shw);
    if (s.slide > 0.3) turn(bones.wrist_R, dq.setFromUnitVectors(handAxis('R'), rd), 0.7 * s.slide * s.right);
    reach('R', knob, s.right);
    for (const n of fing) bones[n].quaternion.copy(GEV[n]).slerp(KAV[n], n.endsWith('_L') ? h : s.right * 0.92);
  }
  // Tutulan balığın asıldığı nokta (göğüs hizası, önde)
  const holdPoint = () => new THREE.Vector3(s.x - Math.sin(s.yaw) * 0.44 + Math.cos(s.yaw) * 0.3, s.y + 1.5, s.z - Math.cos(s.yaw) * 0.44 - Math.sin(s.yaw) * 0.3);

  function update(dt) {
    t += dt;
    // Hareket: W/S ileri-geri, A/D sağa-sola; kamera yönüne göre
    const fwdIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joy.y;
    const rightIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const dx = fx * fwdIn + rx * rightIn;
    const dz = fz * fwdIn + rz * rightIn;
    const len = Math.hypot(dx, dz);
    const moving = !s.fishing && !s.charging && !ui.panel && len > 0.05;
    if (ui.edge && !ui.panel) look(ui.edge * dt * 1.9, 0);
    const top = keys.ShiftLeft || keys.ShiftRight || joy.run || Math.hypot(joy.x, joy.y) > 0.96 ? RUN_SPEED : WALK_SPEED;
    s.v = s.fishing ? damp(s.v, 0, 14, dt) : damp(s.v, moving ? top * Math.min(len, 1) : 0, moving ? 5 : 9, dt);
    if (moving) s.yaw += wrap(Math.atan2(-dx, -dz) - s.yaw) * Math.min(1, TURN_SPEED * dt);
    else if (s.charging) s.yaw += wrap(camYaw - s.yaw) * Math.min(1, 12 * dt); // nişan: baktığın yöne
    else if (s.fishing && s.target && !s.show) s.yaw += wrap(Math.atan2(s.x - s.target.x, s.z - s.target.z) - s.yaw) * Math.min(1, 2.5 * dt);
    if (s.v > 0.02) {
      const nx = s.x - Math.sin(s.yaw) * s.v * dt, nz = s.z - Math.cos(s.yaw) * s.v * dt, ox = s.x, oz = s.z;
      if (!isWater(nx, nz)) { s.x = nx; s.z = nz; } else if (!isWater(nx, s.z)) s.x = nx; else if (!isWater(s.x, nz)) s.z = nz; // kıyıda kaydır
      s.v = Math.min(s.v, Math.hypot(s.x - ox, s.z - oz) / Math.max(dt, 1e-4) + 0.4);
    } else s.v = 0;

    const g = groundAt(s.x, s.z); s.y = s.y === undefined || Math.abs(g - s.y) > 1.5 ? g : damp(s.y, g, 18, dt);
    root.position.set(s.x, s.y, s.z);
    root.rotation.y = s.yaw;
    animate(dt);

    // Kamera: omuz arkası, üçüncü şahıs
    const cp = Math.cos(camPitch), sp = Math.sin(camPitch), ty = s.y + 1.5, off = 0.35 + (camera.aspect < 1 ? 0.25 : 0.8) * (s.zoom || 0);
    const tx = s.x + Math.cos(camYaw) * off, tz = s.z - Math.sin(camYaw) * off;
    camera.position.set(tx + Math.sin(camYaw) * cp * camDist, ty + sp * camDist, tz + Math.cos(camYaw) * cp * camDist);
    camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.35);
    const at = new THREE.Vector3(tx, ty, tz);
    s.cam = damp(s.cam, s.show ? 1 : 0, s.show ? 3.5 : 5, dt); // balığı gösterirken kamera öne geçer
    if (s.cam > 0.002) {
      const k = s.cam * s.cam * (3 - 2 * s.cam), a = s.yaw - 0.3 + (1 - k) * (camYaw - s.yaw + Math.PI) * 0.4, d = camera.aspect < 1 ? 2.9 : 1.95;
      const front = new THREE.Vector3(s.x - Math.sin(a) * d, s.y + 1.5, s.z - Math.cos(a) * d), mid = camera.position.clone().lerp(front, k), c0 = new THREE.Vector3(s.x, mid.y, s.z), v = mid.clone().sub(c0);
      const r0 = THREE.MathUtils.lerp(camera.position.distanceTo(c0), d, k); if (v.length() < 1.2) v.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)).multiplyScalar(r0); camera.position.copy(c0).add(v.setLength(Math.max(1.6, r0)));
      at.lerp(new THREE.Vector3(s.x - Math.sin(s.yaw) * 0.25, s.y + (camera.aspect < 1 ? 1.35 : 1.12), s.z - Math.cos(s.yaw) * 0.25), k);
    }
    // vuruşu ve mücadeleyi yakından izle
    { const z = s.show ? 0 : s.fight || s.lift ? 1 : s.bite || s.target ? 0.6 : 0; s.zoom = damp(s.zoom || 0, z, 2.6, dt); if (Math.abs(s.zoom - z) < 0.004) s.zoom = z; }
    if (s.target && !s.show) { s.tp = s.tp || s.target.clone().setY(0); const g = s.target.clone(); if (!s.fight) g.y = 0; s.tp.lerp(g, 1 - Math.exp(-6 * dt)); if (s.tp.distanceTo(g) < 0.03) s.tp.copy(g); } else if (s.zoom < 0.02) s.tp = null;
    if (s.tp && s.zoom > 0.01) { const v = s.tp.clone().sub(camera.position), w = at.clone().sub(camera.position); if (v.dot(w) > 0) at.copy(camera.position).add(w.normalize().lerp(v.normalize(), 0.45 * s.zoom)); }
    const fov = 56 - 17 * s.zoom; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.lookAt(at);
  }

  return {
    update, model, ui, lock, locked, joy, holdPoint,
    unlock() { if (locked()) document.exitPointerLock(); },
    setRod(look) { rod.dispose(); rod = createRod(look); scene.add(rod.group); },
    getPosition: () => ({ x: s.x, z: s.z }),
    getForward: () => new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)),
    getAim: () => new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw)),
    getRodTip: (out) => rod.tip(out),
    setPosition(x, z, yaw = s.yaw) { s.x = x; s.z = z; s.yaw = yaw; s.v = 0; s.y = undefined; camYaw = yaw; },
    setMode(v) { s.mode = v; }, // true: olta elde, false: olta sırtta
    windup() { s.charging = true; s.castT = CAST_FROM; },
    // Atışı bırakır; misinanın elden çıkacağı ana kadar geçecek saniyeyi döndürür
    cast() { s.charging = false; if (s.castT < 0) s.castT = CAST_FROM; return Math.max(0, (CAST_RELEASE - s.castT) / CAST_RATE); },
    calm() { Object.assign(s, { fishing: false, charging: false, castT: -1, bite: false, fight: false, lift: false, show: false, reel: 0, tension: 0, target: null }); },
    look(yaw, pitch, dist) { camYaw = yaw; camPitch = pitch; if (dist) camDist = dist; },
    state: s,
  };
}
