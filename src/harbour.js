import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { toXZ, QUAY_Y } from './world.js';
// Enez Limanı. Rıhtım ve mendirek hattı OSM kıyı çizgisinden, fener yerleri gerçek koordinatlardan;
// tekne, yapı ve donatılar fotoğraflara bakılarak modellendi (yerleşimleri temsilidir).
const [OX, OZ] = toXZ(26.0525, 40.6965);
const P = (px, py) => [OX + (px - 650) / 1.1, OZ + (py - 650) / 1.1]; // plan pikseli -> dünya
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });

// Kıyı çizgisinin liman bölümünü beton alan olarak kaydeder (arazi kurulmadan önce çağrılır)
export function registerHarbour(world) {
  const a = P(822, 387), b = P(680, 832);
  const near = (c, p) => c.reduce((m, q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < m[0] ? [d, i] : m; }, [1e9, 0]);
  // parçalı kıyı yollarını uç uca ekle
  const left = world.coast.map((c) => c.slice()); let line = null;
  left.sort((p, q) => near(p, a)[0] - near(q, a)[0]); line = left.shift();
  for (let go = true; go;) { go = false; for (let i = 0; i < left.length; i++) { const c = left[i], e = line[line.length - 1], s = line[0], eq = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 1;
    if (eq(e, c[0])) line = line.concat(c.slice(1)); else if (eq(s, c[c.length - 1])) line = c.concat(line.slice(1)); else continue; left.splice(i, 1); go = true; break; } }
  let i = near(line, a)[1], j = near(line, b)[1]; if (i > j) [i, j] = [j, i];
  const ring = line.slice(i, j + 1), first = ring[0], nFirst = Math.hypot(first[0] - a[0], first[1] - a[1]) < 60;
  const ext = [P(905, 775), P(838, 365)]; ring.push(...(nFirst ? ext : ext.reverse()));
  world.slabs.push(ring);
  return ring;
}

function hull(L, B, D, color, stripe) {
  const S = 18, R = 7, V = [], C = [], I = [], c1 = new THREE.Color(color), c2 = new THREE.Color(stripe), c3 = new THREE.Color(0x6b2018);
  for (let i = 0; i <= S; i++) { const t = i / S, w = (B / 2) * (t < 0.55 ? 0.82 + 0.18 * Math.sin((t / 0.55) * 1.57) : Math.cos(((t - 0.55) / 0.45) * 1.5) ** 0.7), sh = D * (1 + 0.55 * t ** 3);
    for (let j = 0; j <= R; j++) for (const s of [1]) { const a = j / R, y = -D * 0.35 + (sh + D * 0.35) * a, k = Math.min(1, 0.35 + a ** 0.6 * 0.65); V.push(w * k * s, y, -t * L + L / 2 - (a * t ** 4) * L * 0.06); const c = a > 0.82 ? c2 : y < 0.12 * D ? c3 : c1; C.push(c.r, c.g, c.b); } }
  const n = (S + 1) * (R + 1); for (let k = 0; k < n; k++) { V.push(-V[k * 3], V[k * 3 + 1], V[k * 3 + 2]); C.push(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]); }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; I.push(a, a + 1, b, b, a + 1, b + 1, n + a, n + b, n + a + 1, n + b, n + b + 1, n + a + 1); }
  for (let j = 0; j < R; j++) I.push(j, n + j, j + 1, j + 1, n + j, n + j + 1); // kıç aynası
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
const M = { white: std(0xf3f3ef, { roughness: 0.4 }), glass: std(0x1d2c36, { roughness: 0.1, metalness: 0.4 }), wood: std(0x9a7348), steel: std(0x8f979c, { metalness: 0.6, roughness: 0.4 }), dark: std(0x2b2d2f), orange: std(0xe4601f), net: std(0x2f6b5c, { roughness: 1 }), yellow: std(0xe0b020), blue: std(0x2a5f9e), green: std(0x1d7a45), red: std(0xb9261f), plastic: std(0xe9e6dd) };
function add(g, geo, m, x, y, z, ry = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; }
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);

function deck(g, L, B, y, m) { const s = new THREE.Shape(); s.moveTo(-B * 0.4, -L / 2); s.lineTo(B * 0.4, -L / 2); s.lineTo(B * 0.46, L * 0.08); s.quadraticCurveTo(B * 0.4, L * 0.35, 0, L * 0.47); s.quadraticCurveTo(-B * 0.4, L * 0.35, -B * 0.46, L * 0.08); const o = add(g, new THREE.ShapeGeometry(s), m, 0, y, 0); o.rotation.x = -Math.PI / 2; }
function fishingBoat(L, color, stripe) {
  const g = new THREE.Group(), B = L * 0.33, D = L * 0.13; g.add(new THREE.Mesh(hull(L, B, D, color, stripe), hullMat)); g.children[0].castShadow = true;
  deck(g, L, B, D * 0.72, M.wood); const y = D * 0.72, k = L / 9;
  add(g, box(B * 0.55, 1.7 * k, L * 0.24), M.white, 0, y + 0.85 * k, L * 0.12); add(g, box(B * 0.57, 0.55 * k, L * 0.2), M.glass, 0, y + 1.2 * k, L * 0.115); add(g, box(B * 0.66, 0.1, L * 0.3), M.white, 0, y + 1.75 * k, L * 0.11);
  add(g, cyl(0.05, 0.07, 3.2 * k), M.steel, 0, y + 3.2 * k, L * 0.06); const bm = add(g, cyl(0.04, 0.04, 2.6 * k), M.steel, 0, y + 2.6 * k, L * 0.24); bm.rotation.x = 1;
  add(g, new THREE.SphereGeometry(0.55 * k, 10, 6), M.net, 0, y + 0.1, L * 0.36).scale.y = 0.6; add(g, cyl(0.25 * k, 0.25 * k, B * 0.5), M.steel, 0, y + 0.35 * k, -L * 0.16).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(g, new THREE.TorusGeometry(0.24, 0.09, 6, 12), M.dark, s * B * 0.5, D * 0.55, L * (0.3 - i * 0.2), Math.PI / 2);
  return g;
}
function patrolBoat() {
  const L = 24, B = 5.6, D = 2.5, g = new THREE.Group(); g.add(new THREE.Mesh(hull(L, B, D, 0xf4f4f2, 0xe6e6e2), hullMat)); deck(g, L, B, D * 0.85, M.steel);
  for (const s of [-1, 1]) { const o = add(g, box(0.06, 2, 1.7), M.orange, s * 2.72, 1.35, 0.5); o.rotation.x = 0.35; }
  add(g, box(3.6, 2, 9), M.white, 0, 3.1, 2.4); add(g, box(3.65, 0.7, 5), M.glass, 0, 3.4, 0.3); add(g, box(3, 1.7, 4), M.white, 0, 4.9, 1.6); add(g, box(3.05, 0.7, 3.2), M.glass, 0, 5.1, 1.1); add(g, cyl(0.12, 0.2, 4), M.white, 0, 7.6, 2.4); add(g, box(1.8, 0.15, 0.3), M.white, 0, 8, 2.4);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) add(g, cyl(0.025, 0.025, 1, 5), M.steel, s * (2.55 - Math.max(0, i - 4) * 0.35), 2.8, 6 - i * 2); return g;
}
function car(c) { const g = new THREE.Group(), m = std(c, { roughness: 0.25, metalness: 0.3 }); add(g, box(1.75, 0.6, 4.2), m, 0, 0.65, 0); add(g, box(1.55, 0.55, 2.2), M.glass, 0, 1.2, 0.15); add(g, box(1.5, 0.06, 1.9), m, 0, 1.5, 0.15); for (const x of [-0.8, 0.8]) for (const z of [-1.3, 1.3]) add(g, cyl(0.32, 0.32, 0.22, 14), M.dark, x, 0.32, z).rotation.z = Math.PI / 2; return g; }

// Aynı malzemeli parçaları tek çizime indirger
function collapse(g, skip = new Set()) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), old = [];
  g.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || skip.has(o) || Array.isArray(o.material)) return; const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) q.deleteAttribute(n); q.applyMatrix4(inv.clone().multiply(o.matrixWorld)); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(q); old.push(o); });
  old.forEach((o) => o.removeFromParent());
  for (const [m, l] of by) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}

export function buildHarbour(scene, world, ring) {
  const G = new THREE.Group(), Y = QUAY_Y, floats = [], blinkers = []; scene.add(G);
  const put = (o, px, py, ry = 0, y = Y) => { const [x, z] = P(px, py); o.position.set(x, y, z); o.rotation.y = ry; G.add(o); return o; };
  // rıhtım gövdesi
  const sh = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), sg = new THREE.ExtrudeGeometry(sh, { depth: 6, bevelEnabled: false }); sg.rotateX(-Math.PI / 2); sg.translate(0, Y - 6, 0);
  const ct = TX.concrete(); ct.repeat.set(1 / 6, 1 / 6); const slab = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95 })); slab.receiveShadow = true; G.add(slab);
  // mendirek kayaları (dış yüzler)
  const rk = [], rocks = (pts, w, n) => { for (let i = 1; i < pts.length; i++) { const a = P(...pts[i - 1]), b = P(...pts[i]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (let k = 0; k < l * n; k++) { const t = Math.random(), o = Math.random(); rk.push([a[0] + (b[0] - a[0]) * t + nx * (o * w - 1), Y + 0.7 - o * 2.7, a[1] + (b[1] - a[1]) * t + nz * (o * w - 1), 0.7 + Math.random() * 1.1]); } } };
  rocks([[668, 832], [535, 858], [480, 850], [435, 820], [397, 768], [345, 540], [292, 340], [300, 321], [320, 320]], 8, 1.9); rocks([[521, 455], [521, 437], [534, 433], [580, 431], [820, 388]], 5, 1.5);
  const dg = new THREE.DodecahedronGeometry(1, 0), rm = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ map: TX.rock(), roughness: 1, flatShading: true }), rk.length), O = new THREE.Object3D(), cc = new THREE.Color();
  rk.forEach((r, i) => { O.position.set(r[0], r[1], r[2]); O.rotation.set(i, i * 2.3, i * 0.7); O.scale.set(r[3], r[3] * 0.75, r[3] * 1.15); O.updateMatrix(); rm.setMatrixAt(i, O.matrix); rm.setColorAt(i, cc.setScalar(0.6 + ((i * 17) % 40) / 100)); }); rm.castShadow = rm.receiveShadow = true; rm.frustumCulled = false; G.add(rm);
  // fenerler: gerçek koordinatlar
  for (const [lat, lon, mt, hex, h] of [[40.699023, 26.048887, M.green, 0x33ff88, 5], [40.698187, 26.051241, M.red, 0xff4433, 5], [40.696575, 26.05294, M.red, 0xff4433, 4]]) {
    const [x, z] = toXZ(lon, lat), g = new THREE.Group(); add(g, cyl(1.3, 1.5, 0.8, 16), M.white, 0, 0.4, 0); add(g, cyl(0.55, 0.8, h, 16), mt, 0, h / 2 + 0.6, 0); add(g, cyl(0.75, 0.75, 0.12, 16), M.white, 0, h + 0.6, 0); const l = add(g, new THREE.SphereGeometry(0.32, 12, 8), new THREE.MeshBasicMaterial({ color: hex }), 0, h + 1.05, 0); add(g, new THREE.ConeGeometry(0.5, 0.45, 12), mt, 0, h + 1.6, 0); g.position.set(x, Y, z); G.add(g); blinkers.push(l);
  }
  // tekneler: baş/kıç rıhtıma dönük sıralar
  const cols = [[0x2d6ca8, 0xffffff], [0xf2f2ee, 0x2d6ca8], [0xf2f2ee, 0xb32d25], [0x2f7f6b, 0xffffff], [0xb8382c, 0xffffff], [0x274b73, 0xe9c04a]]; let n = 0;
  const row = (a, b, count, side, off, lo, hi) => { for (let i = 0; i < count; i++) { const t = (i + 0.5) / count, L = lo + ((n * 31) % 10) / 10 * (hi - lo), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = (-dy / l) * side, ny = (dx / l) * side, o = (off + L / 2) * 1.1, bt = collapse(fishingBoat(L, ...cols[n % 6])); put(bt, a[0] + dx * t + nx * o, a[1] + dy * t + ny * o, Math.atan2(-nx, -ny) + ((n * 7) % 5 - 2) * 0.03, 0); floats.push([bt, n++]); } };
  row([819, 452], [864, 745], 26, 1, 1.4, 6.5, 10); row([750, 626], [773, 758], 11, -1, 1.4, 6.5, 9.5); row([686, 445], [698, 548], 9, 1, 1.2, 6, 8.5); row([698, 445], [714, 548], 9, -1, 1.2, 6, 8.5);
  const qa = Math.atan2(17, 117); const pb = put(collapse(patrolBoat()), 668, 672, qa, 0); floats.push([pb, 60]);
  for (const [x, y, c] of [[560, 783, cols[4]], [610, 775, cols[0]]]) { const t = put(collapse(fishingBoat(19, ...c)), x, y, Math.PI / 2 + 0.16, 0); floats.push([t, n++]); }
  // iskele babaları + sarı çizgi + aydınlatma
  const edge = (a, b, step, fn, inn) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * inn, ny = ((b[0] - a[0]) / l) * inn; for (let s = step / 2; s < l; s += step) fn(a[0] + ((b[0] - a[0]) * s) / l + nx, a[1] + ((b[1] - a[1]) * s) / l + ny); };
  const bol = (x, y) => { const g = new THREE.Group(); add(g, cyl(0.2, 0.26, 0.55), M.dark, 0, 0.27, 0); add(g, cyl(0.33, 0.33, 0.16), M.dark, 0, 0.6, 0); put(g, x, y); };
  const lamp = (x, y) => { const g = new THREE.Group(); add(g, cyl(0.07, 0.11, 7), M.steel, 0, 3.5, 0); add(g, box(1.4, 0.08, 0.1), M.steel, 0.6, 7, 0); add(g, box(0.6, 0.1, 0.25), M.white, 1.2, 6.95, 0); put(g, x, y, qa); };
  const W1 = [673, 626], W2 = [692, 743], E1 = [748, 612], E2 = [774, 770], Q1 = [813, 420], Q2 = [865, 755];
  edge(W1, W2, 14, bol, -1.2); edge(E1, E2, 14, bol, 1.2); edge(Q1, Q2, 14, bol, -1.2); edge([503, 803], [686, 773], 16, bol, 1.2); edge(W1, W2, 45, lamp, -14); edge(Q1, Q2, 55, lamp, -9); edge([540, 822], [680, 798], 60, lamp, 0);
  { const a = P(681, 632), b = P(699, 742), l = Math.hypot(b[0] - a[0], b[1] - a[1]), o = add(G, box(0.15, 0.02, l), M.yellow, (a[0] + b[0]) / 2, Y + 0.02, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1])); o.castShadow = false; }
  // yapılar
  const wt = TX.facade(), solid = (px, py, w, d, ry) => { const [x, z] = P(px, py), c = Math.cos(ry), s = Math.sin(ry); world.solids.push([[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + (a * c + b * s) / 2, z + (-a * s + b * c) / 2])); };
  const hall = (px, py, w, h, d, ry, label, bg, roofM) => { const g = new THREE.Group(), t = wt.clone(); t.repeat.set(Math.round(d / 4), 1); const wm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); add(g, box(w, h, d), [wm, wm, M.white, M.white, M.white, M.white], 0, h / 2, 0);
    const s = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.7, 0), new THREE.Vector2(w / 2 + 0.7, 0), new THREE.Vector2(0, w * 0.17)]), rg = new THREE.ExtrudeGeometry(s, { depth: d + 1.4, bevelEnabled: false }); add(g, rg, roofM, 0, h, -d / 2 - 0.7); const sg2 = add(g, new THREE.PlaneGeometry(Math.min(d * 0.7, 14), Math.min(d * 0.7, 14) / 8), new THREE.MeshStandardMaterial({ map: TX.sign(label, bg), roughness: 0.6 }), -w / 2 - 0.05, h - 0.7, 0, -Math.PI / 2); sg2.castShadow = false; put(g, px, py, ry); solid(px, py, w, d, ry); return g; };
  const grey = std(0x9aa3a6, { roughness: 0.6 }), tile = std(0xa8553a, { roughness: 0.9 });
  hall(738, 700, 11, 4, 36, qa, 'SU ÜRÜNLERİ KOOPERATİFİ', '#0f4c81', grey); hall(728, 648, 8, 3.4, 12, qa, 'BALIK HALİ', '#14603f', grey); hall(822, 792, 9, 3.6, 16, qa - Math.PI / 2, 'LİMAN KAFE', '#7a2e1d', tile);
  // kafe masaları ve şemsiyeler
  for (let i = 0; i < 8; i++) { const g = new THREE.Group(); add(g, cyl(0.45, 0.45, 0.05, 16), M.plastic, 0, 0.75, 0); add(g, cyl(0.04, 0.04, 0.75), M.steel, 0, 0.37, 0); for (let k = 0; k < 4; k++) { const a = k * 1.57, c = add(g, box(0.42, 0.05, 0.42), M.wood, Math.cos(a) * 0.85, 0.45, Math.sin(a) * 0.85); add(g, box(0.4, 0.45, 0.04), M.wood, c.position.x * 1.24, 0.7, c.position.z * 1.24, Math.PI / 2 - a); add(g, box(0.36, 0.44, 0.36), M.dark, c.position.x, 0.22, c.position.z).scale.set(0.8, 1, 0.8); } if (i % 2) { add(g, cyl(0.03, 0.03, 2.5), M.steel, 0, 1.25, 0); add(g, new THREE.ConeGeometry(1.6, 0.55, 8), i % 4 === 1 ? M.blue : M.white, 0, 2.55, 0); } put(g, 798 + (i % 4) * 5 - (i > 3 ? 1 : 0), 776 - (i % 4) * 0.8 - (i > 3 ? 5 : 0), i); }
  // ağ yığınları, kasalar, arabalar, bayraklar
  for (let i = 0; i < 16; i++) { const g = new THREE.Group(), m = [M.net, M.blue, M.orange][i % 3]; add(g, new THREE.SphereGeometry(1, 12, 6, 0, 6.3, 0, 1.57), m, 0, 0, 0).scale.set(1.2, 0.6, 0.9); add(g, new THREE.TorusGeometry(0.7, 0.12, 6, 16), M.yellow, 0.4, 0.45, 0.1).rotation.x = 1.4; i < 9 ? put(g, 826 + i * 4.6 + 6, 460 + i * 30, i) : put(g, 757 - 6 + (i - 9) * 2.6, 640 + (i - 9) * 17, i); }
  for (let i = 0; i < 24; i++) add(G, box(0.6, 0.28, 0.4), i % 2 ? M.blue : M.plastic, P(716, 652)[0] + (i % 4) * 0.65, Y + 0.14 + ((i / 8) | 0) * 0.29, P(716, 652)[1] + ((i % 8) / 4 | 0) * 0.5);
  [[850, 780, 0xb8bcc0], [856, 779, 0x9b1c1c], [868, 777, 0xf0f0ee], [874, 776, 0x24466e], [712, 762, 0xf0f0ee], [719, 761, 0x34373a]].forEach(([x, y, c]) => put(car(c), x, y, qa));
  const flags = [], fm = new THREE.MeshStandardMaterial({ map: TX.flag(), side: THREE.DoubleSide, roughness: 0.8 });
  for (const [x, y] of [[690, 664], [812, 776], [725, 625]]) { const g = new THREE.Group(); add(g, cyl(0.05, 0.08, 9), M.white, 0, 4.5, 0); const w = add(g, new THREE.PlaneGeometry(2.4, 1.6, 12, 4), fm, 1.25, 8, 0); flags.push(w); put(g, x, y, -0.5); }
  const keep = new Set([...flags, ...blinkers]); for (const [b] of floats) b.traverse((o) => keep.add(o)); collapse(G, keep);
  return { update(t) {
    for (const [b, i] of floats) { b.position.y = Math.sin(t * 0.9 + i) * 0.07; b.rotation.z = Math.sin(t * 0.8 + i * 1.7) * 0.025; }
    for (const w of flags) { const a = w.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i) + 1.2; a.setZ(i, Math.sin(x * 3 - t * 6) * 0.13 * x); } a.needsUpdate = true; }
    blinkers.forEach((b, i) => { b.visible = i === 2 || t % 5 < 1; });
  } };
}
