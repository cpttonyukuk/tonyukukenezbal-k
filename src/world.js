import * as THREE from 'three';
import { M } from './materials.js';
// Dünya: genel arazi + bulunulan konumun ayrıntılı parçası (kıyı maskesi, yol, bina, ağaç).
const LAT0 = 40.725, LON0 = 26.15, M_LAT = 110574;
const M_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
// Başlangıç noktası Enez Limanı: büyük koordinatlar ekran kartında titreme yapıyor
const X0 = (26.052922 - LON0) * M_LON, Z0 = -(40.696006 - LAT0) * M_LAT;
export const toXZ = (lon, lat) => [(lon - LON0) * M_LON - X0, -(lat - LAT0) * M_LAT - Z0];
export const QUAY_Y = 1.5;
const SEG = 320; // ayrıntılı parça ızgarası (10 m)
const MASK = 1600; // kıyı maskesi (~2 m)
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export function inside(ring, x, z) {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) r = !r;
  }
  return r;
}
function gridSampler(g) {
  const [x0, z0] = toXZ(g.bbox[0], g.bbox[3]), [x1, z1] = toXZ(g.bbox[2], g.bbox[1]);
  const G = g.grid, D = g.dem_m;
  return { x0, z0, x1, z1, at(x, z) {
    const fx = clamp(((x - x0) / (x1 - x0)) * (G - 1), 0, G - 1.001), fz = clamp(((z - z0) / (z1 - z0)) * (G - 1), 0, G - 1.001);
    const c = fx | 0, r = fz | 0, tx = fx - c, tz = fz - r, i = r * G + c;
    return (D[i] * (1 - tx) + D[i + 1] * tx) * (1 - tz) + (D[i + G] * (1 - tx) + D[i + G + 1] * tx) * tz;
  } };
}
const COL = { sand: [1, 1, 1], beach: [1, 1, 1], wood: [0.72, 0.84, 0.7], forest: [0.72, 0.84, 0.7], scrub: [1, 1, 1],
  farmland: [1.55, 1.22, 1.1], wetland: [0.82, 1.02, 0.9], residential: [1.15, 1.05, 1], industrial: [1.2, 1.1, 1.1], none: [1.06, 1.02, 1] };
const GRASSY = ['wood', 'forest', 'scrub', 'farmland', 'wetland', 'residential'];
const KINDS = Object.keys(COL);

export function createWorld(scene, map) {
  const f = map.features;
  const conv = (p) => p.map(([a, b]) => toXZ(a, b));
  const coast = f.coast.map(conv), water = f.water.map(conv), roads = f.roads.map(conv);
  const areas = f.areas.map((a) => ({ kind: a.kind, pts: conv(a.pts) }));
  const buildings = f.buildings.map((b, i) => {
    const pts = conv(b); pts.pop();
    let area = 0;
    for (let k = 0; k < pts.length; k++) { const q = pts[(k + 1) % pts.length]; area += pts[k][0] * q[1] - q[0] * pts[k][1]; }
    if (area < 0) pts.reverse();
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    return { pts, h: f.building_h[i], area: Math.abs(area / 2), x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }).filter((b) => b.pts.length > 2);
  const big = gridSampler(map);
  const patches = Object.fromEntries(map.patches.map((p) => [p.id, gridSampler(p)]));
  const mats = { land: M.land, road: M.road, wall: M.wall, roof: M.roof, flat: M.flat };

  // --- genel arazi (uzak görünüm) ---
  const G0 = map.grid, G = Math.floor((G0 - 1) / 2) + 1, bp = new Float32Array(G * G * 3), bc = new Float32Array(G * G * 3), buv = new Float32Array(G * G * 2), bs = new Float32Array(G * G), bh = new Float32Array(G * G);
  for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) {
    const i = r * G + c, e = map.dem_m[r * 2 * G0 + c * 2], x = big.x0 + ((c * 2) / (G0 - 1)) * (big.x1 - big.x0), z = big.z0 + ((r * 2) / (G0 - 1)) * (big.z1 - big.z0);
    bh[i] = e <= 0 ? -4 : e + 0.4; bp.set([x, bh[i], z], i * 3); buv.set([x / 40, z / 40], i * 2); bs[i] = e < 2 ? 0.42 : 0;
    const k = clamp(e / 90, 0, 1), n = 0.9 + Math.random() * 0.2; bc.set([(1.15 - 0.35 * k) * n, (1.05 - 0.15 * k) * n, n], i * 3);
  }
  const far = new THREE.BufferGeometry();
  far.setAttribute('position', new THREE.BufferAttribute(bp, 3)); far.setAttribute('color', new THREE.BufferAttribute(bc, 3)); far.setAttribute('uv', new THREE.BufferAttribute(buv, 2)); far.setAttribute('sand', new THREE.BufferAttribute(bs, 1));
  far.setIndex(gridIndex(G)); far.computeVertexNormals();
  scene.add(new THREE.Mesh(far, mats.land));
  function gridIndex(n) {
    const a = new Uint32Array((n - 1) * (n - 1) * 6); let k = 0;
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const i = r * n + c; a[k++] = i; a[k++] = i + n; a[k++] = i + 1; a[k++] = i + 1; a[k++] = i + n; a[k++] = i + n + 1; }
    return new THREE.BufferAttribute(a, 1);
  }

  let cur = null;
  const slabs = []; // düz beton alanlar (rıhtım)
  const solids = []; // geçilemeyen çokgenler
  const world = { spawns: {}, coast, buildings, slabs, solids, mats, current: () => cur && cur.id };

  world.isWater = (x, z) => {
    if (slabs.some((s) => inside(s, x, z))) return false;
    if (cur && x > cur.x0 && x < cur.x1 && z > cur.z0 && z < cur.z1) {
      const c = (((x - cur.x0) / (cur.x1 - cur.x0)) * MASK) | 0, r = (((z - cur.z0) / (cur.z1 - cur.z0)) * MASK) | 0;
      return cur.mask[r * MASK + c] === 1;
    }
    return big.at(x, z) < 0.3;
  };
  world.height = (x, z) => {
    if (slabs.some((s) => inside(s, x, z))) return QUAY_Y;
    if (cur && x > cur.x0 && x < cur.x1 && z > cur.z0 && z < cur.z1) return cur.at(x, z);
    return big.at(x, z) + 0.4;
  };
  world.blocked = (x, z) => {
    for (const b of buildings) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inside(b.pts, x, z)) return true;
    return solids.some((s) => inside(s, x, z));
  };

  function buildMask(p) {
    const cv = document.createElement('canvas'); cv.width = cv.height = MASK;
    const g = cv.getContext('2d', { willReadFrequently: true }), s = MASK / (p.x1 - p.x0), sz = MASK / (p.z1 - p.z0);
    const path = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo((x - p.x0) * s, (z - p.z0) * sz) : g.moveTo((x - p.x0) * s, (z - p.z0) * sz))); };
    g.lineWidth = 1.5; for (const c of coast) { path(c); g.stroke(); }
    let d = g.getImageData(0, 0, MASK, MASK).data; const m = new Uint8Array(MASK * MASK), wall = new Uint8Array(MASK * MASK);
    for (let i = 0; i < wall.length; i++) wall[i] = d[i * 4 + 3] > 20 ? 1 : 0;
    const st = [];
    // OSM kuralı: kıyı çizgisinin sağı denizdir
    for (const c of coast) for (let i = 1; i < c.length; i++) {
      const dx = c[i][0] - c[i - 1][0], dz = c[i][1] - c[i - 1][1], l = Math.hypot(dx, dz); if (l < 6) continue;
      const cx = ((((c[i][0] + c[i - 1][0]) / 2 - (dz / l) * 5) - p.x0) * s) | 0, cz = ((((c[i][1] + c[i - 1][1]) / 2 + (dx / l) * 5) - p.z0) * sz) | 0;
      if (cx >= 0 && cz >= 0 && cx < MASK && cz < MASK) st.push(cz * MASK + cx);
    }
    const sea = st.length > 0;
    while (st.length) {
      const i = st.pop(); if (m[i] || wall[i]) continue; m[i] = 1; const x = i % MASK;
      if (x > 0) st.push(i - 1); if (x < MASK - 1) st.push(i + 1); if (i >= MASK) st.push(i - MASK); if (i < m.length - MASK) st.push(i + MASK);
    }
    g.clearRect(0, 0, MASK, MASK); g.lineWidth = 3;
    for (const w of water) { path(w); const a = w[0], b = w[w.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) g.fill(); else g.stroke(); }
    d = g.getImageData(0, 0, MASK, MASK).data;
    for (let i = 0; i < m.length; i++) if (d[i * 4 + 3] > 120 || (!sea && p.at(p.x0 + (((i % MASK) + 0.5) / MASK) * (p.x1 - p.x0), p.z0 + (((i / MASK) | 0) / MASK) * (p.z1 - p.z0)) < 0.05)) m[i] = 1;
    // arazi türü
    g.globalAlpha = 1; g.clearRect(0, 0, MASK, MASK);
    for (const a of areas) { const k = KINDS.indexOf(a.kind); if (k < 0) continue; g.fillStyle = `rgb(${(k + 1) * 20},0,0)`; path(a.pts); g.fill(); }
    g.strokeStyle = '#000'; g.lineWidth = 6; g.lineJoin = 'round'; for (const rd of roads) { path(rd); g.stroke(); } // yolda ağaç/çalı bitmesin
    d = g.getImageData(0, 0, MASK, MASK).data; const kind = new Uint8Array(MASK * MASK);
    for (let i = 0; i < kind.length; i++) kind[i] = d[i * 4 + 3] > 200 ? Math.round(d[i * 4] / 20) : 0;
    return { m, kind };
  }

  function dispose(g) { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); scene.remove(g); }

  world.setLocation = (id) => {
    if (cur && cur.id === id) return false;
    if (cur) dispose(cur.group);
    const p = patches[id], { m, kind } = buildMask(p), n = SEG + 1, group = new THREE.Group();
    // bulanık kıyı: 0 (deniz) .. 1 (kara)
    const I = new Float32Array((MASK + 1) * (MASK + 1));
    for (let r = 0; r < MASK; r++) { let s = 0; for (let c = 0; c < MASK; c++) { s += m[r * MASK + c]; I[(r + 1) * (MASK + 1) + c + 1] = I[r * (MASK + 1) + c + 1] + s; } }
    const land = (c, r, k = 9) => { const a = clamp(c - k, 0, MASK), b = clamp(c + k, 0, MASK), t = clamp(r - k, 0, MASK), u = clamp(r + k, 0, MASK), W = MASK + 1; return 1 - (I[u * W + b] - I[t * W + b] - I[u * W + a] + I[t * W + a]) / Math.max(1, (b - a) * (u - t)); };
    const dryNear = (x, z) => [[10, 0], [-10, 0], [0, 10], [0, -10], [8, 8], [-8, 8], [8, -8], [-8, -8]].some(([a, b]) => { const X = x + a, Z = z + b, i = (((Z - p.z0) / (p.z1 - p.z0)) * MASK | 0) * MASK + ((X - p.x0) / (p.x1 - p.x0)) * MASK | 0; return !m[i] && land(i % MASK, (i / MASK) | 0, 3) > 0.7 && !slabs.some((s) => inside(s, X, Z)); });
    const bySlab = (x, z) => slabs.some((s) => [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [10, 10], [-10, 10], [10, -10], [-10, -10]].some(([a, b]) => inside(s, x + a, z + b)));
    const H = new Float32Array(n * n), sd = new Float32Array(n * n), pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), q = MASK / SEG;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c, x = p.x0 + (c / SEG) * (p.x1 - p.x0), z = p.z0 + (r / SEG) * (p.z1 - p.z0), k = land(c * q, r * q), e = Math.max(p.at(x, z), 1.3);
      const w = clamp((k - 0.5) * 2, -1, 1); H[i] = w < 0 ? w * 4 : e * Math.sqrt(w);
      const mi = Math.min(r * q, MASK - 1) * MASK + Math.min(c * q, MASK - 1); if (H[i] > -3 && (m[mi] || (land(c * q, r * q, 3) < 0.7 && !slabs.some((s) => inside(s, x, z)))) && bySlab(x, z)) H[i] = -4; // rıhtım dibi derin
      if (H[i] > 0.9 && slabs.some((s) => inside(s, x, z) || inside(s, x + 8, z) || inside(s, x - 8, z) || inside(s, x, z + 8) || inside(s, x, z - 8))) H[i] = slabs.some((s) => inside(s, x, z)) ? (land(c * q, r * q, 13) < 0.995 && !dryNear(x, z) ? -2 : 0.9) : Math.min(H[i], 1.35); // beton altında kal
      pos.set([x, H[i], z], i * 3); uv.set([x / 9, z / 9], i * 2);
      const kd = kind[Math.min(r * q, MASK - 1) * MASK + Math.min(c * q, MASK - 1)]; let C = COL[KINDS[(kd || KINDS.length) - 1]];
      const wide = land(c * q, r * q, 20), sandy = clamp((0.97 - wide) * 5, 0, 1) * (e < 4 ? 1 : 0), nm = KINDS[(kd || KINDS.length) - 1], v = 0.92 + Math.random() * 0.16;
      sd[i] = Math.max(sandy, nm === 'sand' || nm === 'beach' ? 1 : nm === 'industrial' ? 0.6 : 0); col.set(C.map((a) => a * v), i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('sand', new THREE.BufferAttribute(sd, 1)); g.setIndex(gridIndex(n)); g.computeVertexNormals();
    const ter = new THREE.Mesh(g, mats.land); ter.receiveShadow = true; group.add(ter);
    cur = { id, ...p, x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, mask: m, kind, group, at(x, z) {
      const a = clamp(((x - p.x0) / (p.x1 - p.x0)) * SEG, 0, SEG - 0.001), b = clamp(((z - p.z0) / (p.z1 - p.z0)) * SEG, 0, SEG - 0.001), c = a | 0, r = b | 0, tx = a - c, tz = b - r, i = r * n + c;
      return (H[i] * (1 - tx) + H[i + 1] * tx) * (1 - tz) + (H[i + n] * (1 - tx) + H[i + n + 1] * tx) * tz;
    } };
    // uzak araziyi bu parçanın altında gizle
    const pad = 70; for (let i = 0; i < G * G; i++) { const x = bp[i * 3], z = bp[i * 3 + 2]; bp[i * 3 + 1] = x > p.x0 + pad && x < p.x1 - pad && z > p.z0 + pad && z < p.z1 - pad ? -60 : bh[i]; }
    far.attributes.position.needsUpdate = true;
    group.add(roadMesh(p), ...buildingMeshes(p), ...trees(p, m, kind));
    scene.add(group); if (world.onShore) world.onShore(shoreMap(p, m)); return true;
  };
  // deniz gölgelendiricisi için kıyı yakınlığı (rıhtımlar derin sayılır)
  function shoreMap(p, m) {
    const cv = document.createElement('canvas'); cv.width = cv.height = MASK; const g = cv.getContext('2d', { willReadFrequently: true }), s = MASK / (p.x1 - p.x0), sz = MASK / (p.z1 - p.z0);
    g.lineWidth = 26; for (const sl of slabs) { g.beginPath(); sl.forEach(([x, z], i) => (i ? g.lineTo((x - p.x0) * s, (z - p.z0) * sz) : g.moveTo((x - p.x0) * s, (z - p.z0) * sz))); g.closePath(); g.fill(); g.stroke(); }
    const d = g.getImageData(0, 0, MASK, MASK).data, n = 800, W = n + 1, I = new Float32Array(W * W), out = new Uint8Array(n * n), k = 7;
    for (let r = 0; r < n; r++) { let q = 0; for (let c = 0; c < n; c++) { const i = r * 2 * MASK + c * 2; q += !m[i] && d[i * 4 + 3] < 128 ? 1 : 0; I[(r + 1) * W + c + 1] = I[r * W + c + 1] + q; } }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const a = Math.max(0, c - k), b = Math.min(n, c + k + 1), t = Math.max(0, r - k), u = Math.min(n, r + k + 1); out[r * n + c] = (255 * (I[u * W + b] - I[t * W + b] - I[u * W + a] + I[t * W + a])) / ((b - a) * (u - t)); }
    return { data: out, n, box: [p.x0, p.z0, p.x1, p.z1] };
  }

  function roadMesh(p) {
    const P = [], U = [], W = 2.8;
    for (const rd of roads) for (let i = 1; i < rd.length; i++) {
      const [ax, az] = rd[i - 1], [bx, bz] = rd[i], l = Math.hypot(bx - ax, bz - az); if (l < 0.5) continue;
      if (Math.max(ax, bx) < p.x0 || Math.min(ax, bx) > p.x1 || Math.max(az, bz) < p.z0 || Math.min(az, bz) > p.z1) continue;
      if (i < rd.length - 1) for (let k = 0; k < 10; k++) { // dönüşlerde boşluğu kapat
        const a0 = (k / 10) * 6.2832, a1 = ((k + 1) / 10) * 6.2832, y = world.height(bx, bz) + 0.085;
        P.push(bx, y, bz, bx + Math.cos(a1) * W, y, bz + Math.sin(a1) * W, bx + Math.cos(a0) * W, y, bz + Math.sin(a0) * W); U.push(0.5, 0.5, 0.5 + Math.cos(a1) / 2, 0.5 + Math.sin(a1) / 2, 0.5 + Math.cos(a0) / 2, 0.5 + Math.sin(a0) / 2);
      }
      const nx = (-(bz - az) / l) * W, nz = ((bx - ax) / l) * W, k = Math.ceil(l / 5);
      for (let j = 0; j < k; j++) {
        const s = j / k, t = (j + 1) / k, q = [];
        for (const [u, sd] of [[s, 1], [s, -1], [t, 1], [t, -1]]) { const x = ax + (bx - ax) * u + nx * sd, z = az + (bz - az) * u + nz * sd; q.push([x, world.height(x, z) + 0.09, z, sd > 0 ? 0 : 1, (u * l) / 6]); }
        for (const o of [0, 2, 1, 1, 2, 3]) { P.push(q[o][0], q[o][1], q[o][2]); U.push(q[o][3], q[o][4]); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, mats.road); o.receiveShadow = true; return o;
  }

  const TINT = [[1, 1, 0.97], [0.98, 0.92, 0.78], [0.95, 0.85, 0.72], [0.93, 0.95, 0.96], [0.97, 0.88, 0.82]];
  function buildingMeshes(p) {
    const w = { P: [], U: [], C: [] }, rf = { P: [], U: [] }, fl = { P: [], U: [] };
    const tri = (o, a, b, c, uvs) => { o.P.push(...a, ...b, ...c); for (const u of uvs) o.U.push(...u); };
    buildings.forEach((b, bi) => {
      if (b.x1 < p.x0 || b.x0 > p.x1 || b.z1 < p.z0 || b.z0 > p.z1) return;
      const hs = b.pts.map(([x, z]) => world.height(x, z)), y0 = Math.min(...hs) - 0.5, y1 = Math.max(...hs) + b.h, N = b.pts.length, tc = TINT[(bi * 7) % 5];
      for (let i = 0; i < N; i++) {
        const [ax, az] = b.pts[i], [bx, bz] = b.pts[(i + 1) % N], l = Math.hypot(bx - ax, bz - az), u = Math.max(1, Math.round(l / 3)), v0 = (y0 - y1) / 3;
        const A = [ax, y0, az], B = [bx, y0, bz], C = [bx, y1, bz], D = [ax, y1, az];
        tri(w, A, C, B, [[0, v0], [u, 0], [u, v0]]); tri(w, A, D, C, [[0, v0], [0, 0], [u, 0]]); for (let k = 0; k < 6; k++) w.C.push(...tc);
      }
      if (N === 4 && b.area < 420) { // kırma kiremit çatı
        let q = b.pts; if (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) < Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) q = [q[1], q[2], q[3], q[0]];
        const cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][1] + q[2][1]) / 2, e = q.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x + ((x - cx) / l) * 0.6, y1 - 0.05, z + ((z - cz) / l) * 0.6]; });
        const mid = (a, c) => [(a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2], sd = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]), top = y1 + sd * 0.24, L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
        const m1 = mid(e[3], e[0]), m2 = mid(e[1], e[2]), t = Math.min(0.45, (sd * 0.5) / L), r1 = [m1[0] + (m2[0] - m1[0]) * t, top, m1[2] + (m2[2] - m1[2]) * t], r2 = [m2[0] + (m1[0] - m2[0]) * t, top, m2[2] + (m1[2] - m2[2]) * t];
        const a = L / 2.4, s = sd / 4.6;
        tri(rf, e[0], e[1], r2, [[0, 0], [a, 0], [a * (1 - t), s]]); tri(rf, e[0], r2, r1, [[0, 0], [a * (1 - t), s], [a * t, s]]);
        tri(rf, e[2], e[3], r1, [[0, 0], [a, 0], [a * (1 - t), s]]); tri(rf, e[2], r1, r2, [[0, 0], [a * (1 - t), s], [a * t, s]]);
        tri(rf, e[1], e[2], r2, [[0, 0], [sd / 2.4, 0], [sd / 4.8, s]]); tri(rf, e[3], e[0], r1, [[0, 0], [sd / 2.4, 0], [sd / 4.8, s]]);
      } else for (const t of THREE.ShapeUtils.triangulateShape(b.pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) tri(fl, ...t.map((k) => [b.pts[k][0], y1, b.pts[k][1]]), t.map((k) => [b.pts[k][0] / 3, b.pts[k][1] / 3]));
    });
    return [[w, mats.wall], [rf, mats.roof], [fl, mats.flat]].map(([o, mt]) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.U, 2)); if (o.C) g.setAttribute('color', new THREE.Float32BufferAttribute(o.C, 3)); g.computeVertexNormals();
      const M = new THREE.Mesh(g, mt); M.castShadow = M.receiveShadow = true; return M;
    });
  }

  function trees(p, m, kind) {
    const wood = [KINDS.indexOf('wood') + 1, KINDS.indexOf('forest') + 1], scr = KINDS.indexOf('scrub') + 1, res = KINDS.indexOf('residential') + 1, T = [], B = [];
    for (let k = 0; k < 60000 && T.length + B.length < 4200; k++) {
      const c = (Math.random() * MASK) | 0, r = (Math.random() * MASK) | 0, i = r * MASK + c; if (m[i]) continue;
      const x = p.x0 + ((c + 0.5) / MASK) * (p.x1 - p.x0), z = p.z0 + ((r + 0.5) / MASK) * (p.z1 - p.z0), kd = kind[i], t = wood.includes(kd);
      if (!(t || (kd === scr && Math.random() < 0.6) || (kd === res && Math.random() < 0.25))) continue;
      if (world.blocked(x, z) || slabs.some((s) => inside(s, x, z)) || world.height(x, z) < 0.9) continue;
      (t || kd === res ? T : B).push([x, world.height(x, z), z]);
    }
    // taç kartları: çapraz yaprak dokuları, normaller dışa
    const crown = (n, sz, sx, sy, seed) => { const P = [], N = [], U = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), R = (k) => { const t = Math.sin(seed * 91.7 + k * 47.3) * 43758.5; return t - Math.floor(t); }; for (let i = 0; i < n; i++) { const a = R(i) * 6.283, h = R(i + 50) * 2 - 1, r = Math.sqrt(1 - h * h) * (0.45 + 0.4 * R(i + 90)), c = [Math.cos(a) * r * sx, h * 0.72 * sy, Math.sin(a) * r * sx]; e.set(R(i + 11) * 1.2 - 0.6, a + R(i + 21), R(i + 31) * 6); q.setFromEuler(e); const o = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; for (const [x, y] of o) { v.set(x * sz, y * sz, 0).applyQuaternion(q); P.push(c[0] + v.x, c[1] + v.y, c[2] + v.z); const nx = c[0] + v.x * 0.5, ny = c[1] + v.y * 0.5 + 0.5 * sy, nz = c[2] + v.z * 0.5, l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l); U.push((x + 1) / 2, (y + 1) / 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; };
    const mk = (geo, mt, list, fn, tint = true) => { const o = new THREE.InstancedMesh(geo, mt, Math.max(1, list.length)); o.count = list.length; const X = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), W = new THREE.Vector3(), C = new THREE.Color(); list.forEach((t, i) => { const s = 0.7 + ((i * 37) % 60) / 80; fn(W, S, t, s); Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i); o.setMatrixAt(i, X.compose(W, Q, S)); if (tint) { const k = 0.8 + ((i * 13) % 40) / 90; o.setColorAt(i, C.setRGB(k * 1.05, k, k * 0.85)); } }); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (tint) o.userData.cards = true; return o; };
    const T1 = T.filter((_, i) => i % 5 < 3), T2 = T.filter((_, i) => i % 5 >= 3);
    return [
      mk(new THREE.CylinderGeometry(0.1, 0.19, 3.4, 7), M.trunk, T, (V, S, t, s) => { V.set(t[0], t[1] + 1.5 * s, t[2]); S.setScalar(s); }, false),
      mk(crown(26, 0.95, 1.9, 1.9, 1), M.leaf, T1, (V, S, t, s) => { V.set(t[0], t[1] + 4.1 * s, t[2]); S.setScalar(s); }),
      mk(crown(26, 0.85, 1.35, 2.7, 2), M.leaf2, T2, (V, S, t, s) => { V.set(t[0], t[1] + 4.3 * s, t[2]); S.setScalar(s * 1.05); }),
      mk(crown(12, 0.62, 0.95, 0.6, 3), M.leaf, B, (V, S, t, s) => { V.set(t[0], t[1] + 0.5 * s, t[2]); S.setScalar(s); }),
    ];
  }
  // Oyuncunun çevresinde yürüyen ot örtüsü
  world.grassOK = (x, z) => { if (!cur || x <= cur.x0 || x >= cur.x1 || z <= cur.z0 || z >= cur.z1) return false; const i = ((((z - cur.z0) / (cur.z1 - cur.z0)) * MASK) | 0) * MASK + ((((x - cur.x0) / (cur.x1 - cur.x0)) * MASK) | 0); return !cur.mask[i] && GRASSY.includes(KINDS[cur.kind[i] - 1]) && !slabs.some((s) => inside(s, x, z)); };
  { const g = new THREE.BufferGeometry(), P = [], N = [], U = [], I = []; for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3, c = Math.cos(a) * 0.45, s2 = Math.sin(a) * 0.45, o = k * 4; P.push(-c, -0.04, -s2, c, -0.04, s2, c, 0.7, s2, -c, 0.7, -s2); U.push(0, 0, 1, 0, 1, 1, 0, 1); for (let j = 0; j < 4; j++) N.push(0, 1, 0); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); world.tuft = g; }
  const NG = 15000, SPAN = 84, gr = new THREE.InstancedMesh(world.tuft, M.grass, NG), gb = Array.from({ length: NG }, () => [Math.random() * SPAN, Math.random() * SPAN, Math.random() * 6.28, 0.28 + Math.random() ** 2 * 0.75]), O = new THREE.Object3D(), gp = [1e9, 1e9, null];
  gr.frustumCulled = false; gr.receiveShadow = true; gr.userData.cards = true; scene.add(gr); world.grass = gr;
  world.updateGrass = (x, z) => { if (!gr.visible || (Math.hypot(x - gp[0], z - gp[1]) < 6 && gp[2] === cur.id)) return; gp[0] = x; gp[1] = z; gp[2] = cur.id; let n = 0; for (const [a, b, ry, s] of gb) { const px = a + Math.round((x - a) / SPAN) * SPAN, pz = b + Math.round((z - b) / SPAN) * SPAN; if (!world.grassOK(px, pz)) continue; const h = world.height(px, pz); if (h < 1.1) continue; const e = 1 - Math.max(0, Math.hypot(px - x, pz - z) - 26) / 16; if (e <= 0.05) continue; O.position.set(px, h - 0.05, pz); O.rotation.set(0, ry, 0); O.scale.set(s, s * e, s); O.updateMatrix(); gr.setMatrixAt(n++, O.matrix); } gr.count = n; gr.instanceMatrix.needsUpdate = true; };
  // En yakın yürünebilir nokta ve oradan denize bakış yönü
  world.spawnNear = (x, z, id) => {
    if (world.spawns[id]) return world.spawns[id];
    for (let r = 0; r < 500; r += 3) for (let a = 0; a < 24; a++) {
      const px = x + Math.cos((a / 24) * 6.283) * r, pz = z + Math.sin((a / 24) * 6.283) * r;
      if (world.isWater(px, pz) || world.blocked(px, pz) || [0, 1, 2, 3].some((k) => world.isWater(px + [2, -2, 0, 0][k], pz + [0, 0, 2, -2][k]))) continue;
      let yaw = 0, best = 1e9;
      for (let d = 3; d < 400 && best > d; d += 3) for (let k = 0; k < 24; k++) { const w = (k / 24) * 6.283; if (d < best && world.isWater(px - Math.sin(w) * d, pz - Math.cos(w) * d)) { best = d; yaw = w; } }
      return { x: px, z: pz, yaw };
    }
    return { x, z, yaw: 0 };
  };
  return world;
}
