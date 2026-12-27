import * as THREE from 'three';
import { initFishing } from './fishing.js';
import { createPlayer } from './player.js';

// Harita verisi bir kez yüklenir (data/enez-map.json). Birim: metre.
const CENTER_LAT = 40.725;
const CENTER_LON = 26.15;
const M_LAT = 110574;
const M_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);
const SEA_CLAMP = -3; // deniz tabanı bu değerin altına inmez
const DEFAULT_BUILDING_H = 6;
const NEAR_LOCATION_M = 700; // bu mesafede bir açık konum "bulunduğun konum" sayılır

const hud = document.getElementById('hud');
const toXZ = (lon, lat) => [(lon - CENTER_LON) * M_LON, -(lat - CENTER_LAT) * M_LAT];
const toLonLat = (x, z) => [CENTER_LON + x / M_LON, CENTER_LAT - z / M_LAT];

let currentLocation = null;
let onLocationSelected = () => {};

// Sahne, kamera, render
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc9dd);
scene.fog = new THREE.Fog(0x9fc9dd, 15000, 45000);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 120000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(-3000, 6000, 4000);
scene.add(sun);

const sea = new THREE.Mesh(
  new THREE.PlaneGeometry(60000, 60000),
  new THREE.MeshLambertMaterial({ color: 0x1b5f8a })
);
sea.rotation.x = -Math.PI / 2;
scene.add(sea);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Yükseklik rengi: deniz, kumsal, ova, tepe
const STOPS = [
  [-3, [0.16, 0.43, 0.6]],
  [0.5, [0.16, 0.43, 0.6]],
  [2, [0.85, 0.79, 0.56]],
  [30, [0.45, 0.62, 0.32]],
  [150, [0.3, 0.5, 0.25]],
  [400, [0.55, 0.45, 0.32]],
  [1200, [0.72, 0.72, 0.72]],
];
function heightColor(h, out) {
  for (let i = 1; i < STOPS.length; i++) {
    const [h1, c1] = STOPS[i];
    if (h <= h1) {
      const [h0, c0] = STOPS[i - 1];
      const t = (h - h0) / (h1 - h0);
      for (let k = 0; k < 3; k++) out[k] = c0[k] + (c1[k] - c0[k]) * t;
      return;
    }
  }
  out.set(STOPS[STOPS.length - 1][1]);
}

function makeSampler(d) {
  const [minLon, minLat, maxLon, maxLat] = d.bbox;
  const G = d.grid;
  const dem = d.dem_m;
  const h = (r, c) => Math.max(dem[r * G + c], SEA_CLAMP);
  return (lon, lat) => {
    let fx = ((lon - minLon) / (maxLon - minLon)) * (G - 1);
    let fy = ((maxLat - lat) / (maxLat - minLat)) * (G - 1);
    fx = Math.min(Math.max(fx, 0), G - 1.001);
    fy = Math.min(Math.max(fy, 0), G - 1.001);
    const c0 = Math.floor(fx), r0 = Math.floor(fy);
    const tx = fx - c0, ty = fy - r0;
    const top = h(r0, c0) * (1 - tx) + h(r0, c0 + 1) * tx;
    const bot = h(r0 + 1, c0) * (1 - tx) + h(r0 + 1, c0 + 1) * tx;
    return top * (1 - ty) + bot * ty;
  };
}

function buildTerrain(d) {
  const [minLon, minLat, maxLon, maxLat] = d.bbox;
  const G = d.grid;
  const pos = new Float32Array(G * G * 3);
  const col = new Float32Array(G * G * 3);
  const c = [0, 0, 0];
  for (let r = 0; r < G; r++) {
    for (let k = 0; k < G; k++) {
      const lon = minLon + (k / (G - 1)) * (maxLon - minLon);
      const lat = maxLat - (r / (G - 1)) * (maxLat - minLat);
      const [x, z] = toXZ(lon, lat);
      const h = Math.max(d.dem_m[r * G + k], SEA_CLAMP);
      const i = r * G + k;
      pos.set([x, h, z], i * 3);
      heightColor(h, c);
      col.set(c, i * 3);
    }
  }
  const idx = new Uint32Array((G - 1) * (G - 1) * 6);
  let n = 0;
  for (let r = 0; r < G - 1; r++) {
    for (let k = 0; k < G - 1; k++) {
      const a = r * G + k, b = a + 1, cc = a + G, dd = cc + 1;
      idx.set([a, cc, b, b, cc, dd], n);
      n += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

function lineLayer(paths, sample, lift, color) {
  const arr = [];
  for (const p of paths) {
    for (let i = 1; i < p.length; i++) {
      for (const [lon, lat] of [p[i - 1], p[i]]) {
        const [x, z] = toXZ(lon, lat);
        arr.push(x, sample(lon, lat) + lift, z);
      }
    }
  }
  if (!arr.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color }));
}

function buildingLayer(rings, heights, sample) {
  const arr = [];
  rings.forEach((ring, bi) => {
    const pts = ring.slice();
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    if (pts.length < 3) return;
    const h = heights[bi] ?? DEFAULT_BUILDING_H;
    const xz = pts.map(([lon, lat]) => toXZ(lon, lat));
    const ground = pts.map(([lon, lat]) => sample(lon, lat));
    const roofY = ground.reduce((a, b) => a + b, 0) / ground.length + h;
    const contour = xz.map(([x, z]) => new THREE.Vector2(x, z));
    for (const tri of THREE.ShapeUtils.triangulateShape(contour, [])) {
      for (const v of tri) arr.push(xz[v][0], roofY, xz[v][1]);
    }
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      const [x0, z0] = xz[i];
      const [x1, z1] = xz[j];
      const g0 = ground[i], g1 = ground[j];
      arr.push(x0, g0, z0, x1, g1, z1, x1, roofY, z1);
      arr.push(x0, g0, z0, x1, roofY, z1, x0, roofY, z0);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: 0xd9d0c1, side: THREE.DoubleSide });
  return new THREE.Mesh(g, mat);
}

// Kilitler: açık konumlar tarayıcıda saklanır
const UNLOCK_KEY = 'enez-balik-unlocked';
const UNLOCKED_LOCKS = new Set();

function loadUnlocked(locs) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(UNLOCK_KEY) || 'null');
  } catch (_) {
    saved = null;
  }
  const ids = Array.isArray(saved) ? saved : locs.filter((l) => l.unlockedByDefault).map((l) => l.id);
  ids.forEach((id) => UNLOCKED_LOCKS.add(id));
}

function saveUnlocked() {
  try {
    localStorage.setItem(UNLOCK_KEY, JSON.stringify([...UNLOCKED_LOCKS]));
  } catch (_) {
    // depolama yoksa kilitler oturum boyunca geçerli kalır
  }
}

// Konum işaretleri, etiketler, hızlı geçiş düğmeleri ve kilitler
function addLocations(locs, sample, player, isBusy) {
  const bar = document.createElement('div');
  bar.id = 'locs';
  document.body.appendChild(bar);

  const items = locs.map((l) => {
    const [x, z] = toXZ(l.lon, l.lat);
    const y = sample(l.lon, l.lat);
    const mat = new THREE.MeshBasicMaterial({ color: 0x16a34a });
    const marker = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 12), mat);
    marker.position.set(x, y + 40, z);
    scene.add(marker);

    const label = document.createElement('div');
    label.className = 'lbl';
    label.textContent = l.name;
    document.body.appendChild(label);

    const btn = document.createElement('button');
    btn.textContent = l.name;
    bar.appendChild(btn);

    const target = new THREE.Vector3(x, y, z);
    const item = { l, target, label, btn, mat };
    btn.addEventListener('click', () => {
      if (UNLOCKED_LOCKS.has(l.id)) flyTo(item);
    });
    return item;
  });

  function refreshLocks() {
    for (const it of items) {
      const open = UNLOCKED_LOCKS.has(it.l.id);
      it.btn.disabled = !open;
      it.btn.textContent = open ? it.l.name : `${it.l.name} (kilitli)`;
      it.mat.color.set(open ? 0x16a34a : 0x6b7280);
      it.label.style.opacity = open ? '1' : '0.6';
    }
  }

  // Hızlı geçiş: karakteri konuma ışınlar (balık tutarken kullanılamaz)
  function flyTo(it) {
    if (isBusy()) return;
    player.setPosition(it.target.x, it.target.z);
    currentLocation = it.l;
    onLocationSelected();
    hud.textContent = `Enez Haritası — ${it.l.name}`;
  }

  function unlock(id) {
    UNLOCKED_LOCKS.add(id);
    saveUnlocked();
    refreshLocks();
  }
  window.enezUnlock = unlock; // geçici: konsoldan test için

  refreshLocks();

  return {
    unlock,
    // Karakter, açık bir konumun yakınındaysa o konumu döndürür
    nearest() {
      const p = player.getPosition();
      let best = null;
      let bd = NEAR_LOCATION_M;
      for (const it of items) {
        if (!UNLOCKED_LOCKS.has(it.l.id)) continue;
        const d = Math.hypot(p.x - it.target.x, p.z - it.target.z);
        if (d <= bd) {
          bd = d;
          best = it.l;
        }
      }
      return best;
    },
    update() {
      for (const it of items) {
        const p = it.target.clone();
        p.y += 60;
        const v = p.project(camera);
        const visible = v.z < 1;
        it.label.style.display = visible ? 'block' : 'none';
        if (visible) {
          const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
          it.label.style.transform = `translate(${sx}px, ${sy}px)`;
        }
      }
    },
  };
}

async function load() {
  hud.textContent = 'Harita yükleniyor…';
  const [mapRes, locRes, fishRes] = await Promise.all([
    fetch('data/enez-map.json'),
    fetch('data/locations.json'),
    fetch('data/fish.json'),
  ]);
  if (!mapRes.ok || !locRes.ok || !fishRes.ok) throw new Error('veri alınamadı');
  const map = await mapRes.json();
  const locs = (await locRes.json()).locations;
  const fishData = await fishRes.json();

  const sample = makeSampler(map);
  scene.add(buildTerrain(map));

  const f = map.features;
  for (const layer of [
    lineLayer(f.water, sample, 2, 0x7dd3fc),
    lineLayer(f.roads, sample, 2, 0x555555),
    lineLayer(f.coast, sample, 2, 0x1d4ed8),
  ]) {
    if (layer) scene.add(layer);
  }
  scene.add(buildingLayer(f.buildings, f.building_h || [], sample));

  loadUnlocked(locs);
  const startLoc = locs.find((l) => UNLOCKED_LOCKS.has(l.id)) || locs[0];
  const [sx, sz] = toXZ(startLoc.lon, startLoc.lat);

  let fishing = null;
  const player = createPlayer({
    THREE,
    scene,
    camera,
    renderer,
    sample,
    toLonLat,
    start: { x: sx, z: sz },
  });
  const markers = addLocations(locs, sample, player, () => (fishing ? fishing.isBusy() : false));

  fishing = initFishing({
    THREE,
    scene,
    sample,
    toLonLat,
    fishData,
    locations: locs,
    getLocation: () => currentLocation,
    player,
    unlock: markers.unlock,
    setHud: (t) => { hud.textContent = `Enez Haritası — ${t}`; },
  });
  onLocationSelected = () => fishing.onLocationChange();

  currentLocation = startLoc;
  onLocationSelected();
  hud.textContent = `Enez Haritası — ${startLoc.name}`;

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    player.update(dt);
    fishing.update(dt);
    const near = markers.nearest();
    if (near !== currentLocation && !fishing.isBusy()) {
      currentLocation = near;
      onLocationSelected();
    }
    markers.update();
    renderer.render(scene, camera);
  }
  animate();
}

load().catch(() => {
  hud.textContent = 'Harita yüklenemedi. Sayfayı bir sunucu üzerinden aç (ör. python -m http.server).';
  const render = () => {
    requestAnimationFrame(render);
    renderer.render(scene, camera);
  };
  render();
});
