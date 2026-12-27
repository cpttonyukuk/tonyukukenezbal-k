import * as THREE from 'three';
import { loadAssets, A } from './materials.js';
import { createSea } from './water.js';
import { createFx } from './fx.js';
import { createWorld, toXZ } from './world.js';
import { registerHarbour, buildHarbour, P } from './harbour.js';
import { createNpcs } from './npc.js';
import { createPlayer, loadCharacter } from './player.js';
import { initFishing } from './fishing.js';
import { createSound } from './sound.js';
import { loadFish } from './fish3d.js';

const NEAR_LOCATION_M = 450;
const UNLOCK_KEY = 'enez-balik-unlocked';
const QKEY = 'enez-balik-grafik';
const hud = document.getElementById('hud');
const mobile = matchMedia('(pointer: coarse)').matches;
const TEST = new URLSearchParams(location.search);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9fb3c8, 0.000125);
const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.3, 26000);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.78;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Güneş yönü gökyüzü görüntüsünden ölçüldü
const sunDir = new THREE.Vector3(0.553, 0.743, 0.377).normalize();
const sun = new THREE.DirectionalLight(0xfff0d9, 3.9);
sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 420 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xc4d6ee, 0xb3a283, 1.15));
const sx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize(), sy = new THREE.Vector3().crossVectors(sunDir, sx);

// Ufuktaki dağ siluetleri (Semadirek güneybatıda, Trakya kıyısı kuzeybatıda)
function mountains() {
  const mk = (az0, az1, h, seed, col, R = 21000) => { const n = 90, P = [], I = []; for (let i = 0; i <= n; i++) { const a = THREE.MathUtils.degToRad(az0 + ((az1 - az0) * i) / n), t = i / n, e = Math.sin(t * Math.PI) ** 0.7, y = h * e * (0.55 + 0.3 * Math.sin(t * 9 + seed) + 0.15 * Math.sin(t * 27 + seed * 3) + 0.06 * Math.sin(t * 71)); P.push(Math.sin(a) * R, -60, -Math.cos(a) * R, Math.sin(a) * R, Math.max(0, y), -Math.cos(a) * R); if (i < n) { const b = i * 2; I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })); };
  const g = new THREE.Group(); g.add(mk(214, 236, 820, 1.4, 0x4d6286), mk(272, 352, 560, 2.2, 0x5a7096), mk(296, 338, 780 * 1.08, 4.1, 0x657ba0, 22800)); scene.add(g); return g;
}

const unlocked = new Set();
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* depolama yok */ } } };

async function load() {
  hud.textContent = 'Yükleniyor…';
  const chr = loadCharacter(), fsh = loadFish(); chr.catch(() => {}); fsh.catch(() => {});
  await loadAssets((p) => { hud.textContent = `Yükleniyor… %${Math.round(p * 100)}`; });
  scene.background = A.sky; A.sky.mapping = THREE.EquirectangularReflectionMapping; scene.backgroundIntensity = 1.25;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(A.env).texture;
  const hills = mountains(), sea = createSea(scene, sunDir, mobile ? 512 : 1024);
  const [map, locFile, fishData] = await Promise.all(['enez-map', 'locations', 'fish'].map(async (n) => {
    const r = await fetch(`data/${n}.json?v=${window.ENEZ_V || ''}`); if (!r.ok) throw new Error(`${n}.json alınamadı`); return r.json();
  }));
  const locs = locFile.locations;
  const saved = store.get(UNLOCK_KEY);
  (Array.isArray(saved) ? saved : locs.filter((l) => l.unlockedByDefault).map((l) => l.id)).forEach((i) => unlocked.add(i));

  const world = createWorld(scene, map); world.onShore = sea.setShore;
  const ring = registerHarbour(world);
  const harbour = buildHarbour(scene, world, ring);
  const player = createPlayer({ scene, camera, renderer, world, gltf: await chr });

  let here = null, fishing = null;
  const bar = document.createElement('div'); bar.id = 'locs'; document.body.appendChild(bar);
  const items = locs.map((l) => {
    const btn = document.createElement('button'); bar.appendChild(btn);
    const [x, z] = toXZ(l.lon, l.lat), it = { l, x, z, btn };
    btn.addEventListener('click', () => { btn.blur(); if (unlocked.has(l.id) && !fishing.isBusy()) go(it); });
    return it;
  });
  const refresh = () => items.forEach(({ l, btn }) => { const o = unlocked.has(l.id); btn.disabled = !o; btn.textContent = o ? l.name : `${l.name} (kilitli)`; });
  const setHere = (l) => { here = l; hud.textContent = l ? `Enez — ${l.name}` : 'Enez'; if (fishing) fishing.onLocationChange(); };
  function go(it) {
    world.setLocation(it.l.id);
    const s = world.spawnNear(it.x, it.z, it.l.id);
    player.setPosition(s.x, s.z, s.yaw); setHere(it.l);
  }
  await fsh; const sound = createSound();
  fishing = initFishing({ sound, scene, world, fishData, locations: locs, getLocation: () => here, player, setHud: (t) => { hud.textContent = `Enez — ${t}`; },
    unlock(id) { if (unlocked.has(id)) return false; unlocked.add(id); store.set(UNLOCK_KEY, [...unlocked]); refresh(); return true; } });
  refresh();
  go(items.find((i) => unlocked.has(i.l.id)) || items[0]);

  // insanlar oyunu bekletmeden arkadan yüklenir
  let npcs = null; const chrG = await chr, npcReady = createNpcs({ scene, world, gltf: chrG, P, sound, mobile }).then((n) => { npcs = n; window.__enez.npcs = n; sea.hideInMirror = [world.grass, n.group]; }).catch((e) => console.warn('İnsanlar yüklenemedi', e));
  let t = 0, last = performance.now();
  const step = (dt) => {
    t += dt; player.update(dt); fishing.update(dt); harbour.update(t); if (npcs) npcs.update(t, dt, player.getPosition()); sound.scene(world.current()); sound.update(dt, player.getPosition(), player.state.v, player.state.reel);
    const p = player.getPosition();
    if (!fishing.isBusy()) {
      const by = items.map((i) => [Math.hypot(p.x - i.x, p.z - i.z), i]).sort((a, b) => a[0] - b[0]);
      const curD = by.find((b) => b[1].l.id === world.current())[0];
      if (by[0][0] + 150 < curD && curD > 900) world.setLocation(by[0][1].l.id); // yürüyerek geçiş
      const n = by.find((b) => unlocked.has(b[1].l.id) && b[0] < NEAR_LOCATION_M);
      if ((n ? n[1].l : null) !== here) setHere(n ? n[1].l : null);
    }
    sea.material.uniforms.time.value = t; sea.tick += 1; world.updateGrass(p.x, p.z);
    const y = world.height(p.x, p.z);
    // gölge haritasını piksel ızgarasına oturt (titremesin)
    const tx = 120 / sun.shadow.mapSize.x, c = new THREE.Vector3(p.x, y, p.z), f = player.getForward(); c.addScaledVector(f, 22);
    const u = Math.round(c.dot(sx) / tx) * tx, v = Math.round(c.dot(sy) / tx) * tx; c.copy(sx).multiplyScalar(u).addScaledVector(sy, v).addScaledVector(sunDir, new THREE.Vector3(p.x, y, p.z).dot(sunDir));
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 200); hills.position.set(p.x, 0, p.z); sea.position.set(p.x, 0, p.z);
  };
  // Grafik kalitesi: otomatik ölçülür, düğmeyle değiştirilir
  let fx = null, q = 0; const NAMES = ['Düşük', 'Orta', 'Yüksek'], gq = document.createElement('button'); gq.id = 'gq'; document.body.appendChild(gq);
  const cards = () => { const l = []; scene.traverse((o) => { if (o.userData.cards) l.push(o); }); return l; };
  const setQ = (n) => {
    q = n; gq.textContent = `Grafik: ${NAMES[n]}`; renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 1.75][n])); renderer.setSize(innerWidth, innerHeight);
    const ms = [1024, 2048, 4096][n]; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.setScalar(ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    sea.setMirror(n > 0); world.grass.visible = n > 0; sea.hideInMirror = npcs ? [world.grass, npcs.group] : [world.grass]; if (n > 0 && !fx) fx = createFx(renderer, scene, camera); if (fx) { fx.ao.enabled = n > 1; fx.resize(); }
  };
  gq.addEventListener('click', () => { gq.blur(); setQ((q + 1) % 3); store.set(QKEY, q); });
  const sq = store.get(QKEY); setQ(TEST.has('q') ? +TEST.get('q') : [0, 1, 2].includes(sq) ? sq : mobile ? 0 : 2);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); setQ(q); });
  const draw = () => { if (q > 0) { fx.noAO.length = 0; fx.noAO.push(...cards()); fx.render(); } else renderer.render(scene, camera); };
  window.__enez = { step, camera, renderer, scene, player, world, fishing, draw, setQ, sea, sound, npcReady };
  if (new URLSearchParams(location.search).has('test')) { step(0.016); window.__enez.ready = true; return; }
  // Gerçek çizim süresi (ms): tarayıcı sekmeyi yavaşlatıyorsa kaliteyi boşuna düşürme
  const gl = renderer.getContext(), px = new Uint8Array(4), cost = () => { const t = performance.now(); for (let i = 0; i < 4; i++) { sea.tick += 1; draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / 4; };
  let acc = 0, cnt = 0, warm = 0;
  renderer.setAnimationLoop((now) => {
    const raw = now - last, dt = Math.min(raw / 1000, 0.05); last = now; step(dt); draw();
    if (![0, 1, 2].includes(store.get(QKEY)) && q > 0 && !document.hidden && raw < 1000 && ++warm > 60) { acc += raw; if (++cnt === 90) { if (acc / cnt > 30 && cost() > 22) setQ(q - 1); acc = cnt = warm = 0; } }
  });
}
load().catch((e) => { console.error(e); hud.textContent = `Hata: ${e.message}`; });
