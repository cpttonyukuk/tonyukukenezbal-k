import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { createWorld, toXZ } from './world.js';
import { registerHarbour, buildHarbour } from './harbour.js';
import { createPlayer } from './player.js';
import { initFishing } from './fishing.js';
import { waterNormal } from './textures.js';

const NEAR_LOCATION_M = 450;
const UNLOCK_KEY = 'enez-balik-unlocked';
const hud = document.getElementById('hud');
const mobile = matchMedia('(pointer: coarse)').matches;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa9c4d8, 1500, 16000);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.4, 30000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// Gökyüzü, güneş, yansıma
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(48), THREE.MathUtils.degToRad(215));
const sky = new Sky(); sky.scale.setScalar(25000);
Object.entries({ turbidity: 1.6, rayleigh: 1.7, mieCoefficient: 0.004, mieDirectionalG: 0.8 }).forEach(([k, v]) => { sky.material.uniforms[k].value = v; });
sky.material.uniforms.sunPosition.value.copy(sunDir);
const envScene = new THREE.Scene(); envScene.add(sky);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0, 0.1, 30000).texture;
scene.add(sky);
const sun = new THREE.DirectionalLight(0xffe2ba, 5.4);
sun.castShadow = true; sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

// Deniz
const wn = waterNormal(); wn.repeat.setScalar(2600);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(50000, 50000), new THREE.MeshStandardMaterial({ color: 0x0e3a4c, roughness: 0.16, metalness: 0.05, normalMap: wn, normalScale: new THREE.Vector2(0.38, 0.38) }));
sea.rotation.x = -Math.PI / 2; sea.receiveShadow = true; scene.add(sea);

const unlocked = new Set();
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* depolama yok */ } } };

async function load() {
  hud.textContent = 'Harita yükleniyor…';
  const [map, locFile, fishData] = await Promise.all(['enez-map', 'locations', 'fish'].map(async (n) => {
    const r = await fetch(`data/${n}.json?v=${window.ENEZ_V || ''}`); if (!r.ok) throw new Error(`${n}.json alınamadı`); return r.json();
  }));
  const locs = locFile.locations;
  const saved = store.get(UNLOCK_KEY);
  (Array.isArray(saved) ? saved : locs.filter((l) => l.unlockedByDefault).map((l) => l.id)).forEach((i) => unlocked.add(i));

  const world = createWorld(scene, map);
  const ring = registerHarbour(world);
  const harbour = buildHarbour(scene, world, ring);
  const player = createPlayer({ THREE, scene, camera, renderer, world });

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
  fishing = initFishing({ THREE, scene, world, fishData, locations: locs, getLocation: () => here, player, setHud: (t) => { hud.textContent = `Enez — ${t}`; },
    unlock(id) { unlocked.add(id); store.set(UNLOCK_KEY, [...unlocked]); refresh(); } });
  refresh();
  go(items.find((i) => unlocked.has(i.l.id)) || items[0]);

  let t = 0, last = performance.now();
  const step = (dt) => {
    t += dt; player.update(dt); fishing.update(dt); harbour.update(t);
    const p = player.getPosition();
    if (!fishing.isBusy()) {
      const by = items.map((i) => [Math.hypot(p.x - i.x, p.z - i.z), i]).sort((a, b) => a[0] - b[0]);
      const curD = by.find((b) => b[1].l.id === world.current())[0];
      if (by[0][0] + 150 < curD && curD > 900) world.setLocation(by[0][1].l.id); // yürüyerek geçiş
      const n = by.find((b) => unlocked.has(b[1].l.id) && b[0] < NEAR_LOCATION_M);
      if ((n ? n[1].l : null) !== here) setHere(n ? n[1].l : null);
    }
    wn.offset.set(t * 0.035, t * 0.02);
    const y = world.height(p.x, p.z);
    sun.target.position.set(p.x, y, p.z); sun.position.copy(sun.target.position).addScaledVector(sunDir, 200);
    sky.position.set(p.x, 0, p.z);
  };
  window.__enez = { step, camera, renderer, scene, player, world, fishing, draw: () => renderer.render(scene, camera) };
  if (new URLSearchParams(location.search).has('test')) { step(0.016); window.__enez.ready = true; return; }
  renderer.setAnimationLoop((now) => { const dt = Math.min((now - last) / 1000, 0.05); last = now; step(dt); renderer.render(scene, camera); });
}
load().catch((e) => { console.error(e); hud.textContent = `Hata: ${e.message}`; });
