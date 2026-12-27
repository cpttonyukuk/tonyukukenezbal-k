import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { toXZ, QUAY_Y } from './world.js';
import { M } from './materials.js';
import { trawler, fishingBoat, dinghy, patrolBoat, car, cyl, add, rbox } from './boats.js';
// Enez Limanı. Rıhtım ve mendirek hattı OSM kıyı çizgisinden, fener yerleri gerçek koordinatlardan;
// yapıların ve teknelerin yerleri 2021-2026 basın ve Wikimedia Commons fotoğraflarına bakılarak ölçüldü.
const [OX, OZ] = toXZ(26.0525, 40.6965);
export const P = (px, py) => [OX + (px - 650) / 1.1, OZ + (py - 650) / 1.1]; // plan pikseli -> dünya
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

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

// Aynı malzemeli parçaları tek çizime indirger
function collapse(g, skip = new Set()) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), old = [];
  g.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || skip.has(o) || o.userData.cards || Array.isArray(o.material)) return; const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) q.deleteAttribute(n); q.applyMatrix4(inv.clone().multiply(o.matrixWorld)); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(q); old.push(o); });
  old.forEach((o) => o.removeFromParent());
  for (const [m, l] of by) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}

export function buildHarbour(scene, world, ring) {
  const G = new THREE.Group(), Y = QUAY_Y, floats = [], blinkers = []; scene.add(G);
  const put = (o, px, py, ry = 0, y = Y) => { const [x, z] = P(px, py); o.position.set(x, y, z); o.rotation.y = ry; G.add(o); return o; };
  // rıhtım gövdesi
  const sh = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), sg = new THREE.ExtrudeGeometry(sh, { depth: 6, bevelEnabled: false }); sg.rotateX(-Math.PI / 2); sg.translate(0, Y - 6, 0);
  const slab = new THREE.Mesh(sg, M.quay); slab.receiveShadow = true; G.add(slab);
  const Q = 0.1625, qa = Math.atan2(17, 117), qy = (x) => 803 - ((x - 503) * 30) / 183; // güney rıhtımı ekseni ve kuzey kenarı
  // kayalar: [çizgi, iç kenar, dış kenar (m, solda +), tepe yüksekliği, sıklık]
  const rk = [], rocks = (pts, o0, o1, top, n) => { for (let i = 1; i < pts.length; i++) { const a = P(...pts[i - 1]), b = P(...pts[i]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (let k = 0; k < l * n; k++) { const t = Math.random(), u = Math.random(), o = o0 + (o1 - o0) * u; rk.push([a[0] + (b[0] - a[0]) * t + nx * o, Y + top * (1 - u) - 2.4 * u, a[1] + (b[1] - a[1]) * t + nz * o, 0.6 + Math.random() * 1.1]); } } };
  const outer = [[668, 832], [535, 858], [480, 850], [435, 820], [397, 768], [345, 540], [292, 340], [300, 321], [320, 320]];
  rocks(outer, -3, 6, 2.6, 3.6); // açık deniz yüzü: yüksek
  rocks([[328, 330], [420, 750], [440, 790], [470, 815], [506, 826]].reverse(), -1.5, 5, 0.9, 2);
  rocks([[521, 455], [519, 440], [534, 433], [580, 431], [690, 412]], -5, 4, 1.4, 3.4); rocks([[690, 428], [525, 456]], -5, 4, 1.4, 3.4); // iç mendirek
  rocks([[686, 430], [699, 553]], -4, 4, 1.3, 3); rocks([[716, 553], [697, 428]], -4, 4, 1.3, 3); rocks([[697, 556], [718, 552]], -2, 3, 1.2, 3); // taş çıkıntı
  rocks([[650, 834], [806, 799.7]], -3.2, 2.2, 1.6, 2.4); // kumsal tarafındaki taş duvar (büfe girişi açık)
  const O = new THREE.Object3D(), cc = new THREE.Color();
  for (let v = 0; v < 3; v++) { // üç farklı kaya biçimi, küp izdüşümlü doku
    const g0 = new THREE.IcosahedronGeometry(1, 1), p = g0.attributes.position, uv = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 0.86 + 0.2 * Math.sin(x * 3.1 + v * 2) * Math.cos(z * 2.7 + v) + 0.13 * Math.sin(y * 5 + x * 4 + v * 5), m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)), k = 0.55 + 0.45 * (0.8 / m); p.setXYZ(i, x * f * k, y * f * k, z * f * k); }
    g0.computeVertexNormals(); for (let i = 0; i < p.count; i += 3) { const n = new THREE.Vector3(), a = new THREE.Vector3().fromBufferAttribute(p, i), b2 = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2); n.crossVectors(b2.clone().sub(a), c.clone().sub(a)); const ax = Math.abs(n.x) > Math.abs(n.y) && Math.abs(n.x) > Math.abs(n.z) ? 0 : Math.abs(n.y) > Math.abs(n.z) ? 1 : 2; for (const q of [a, b2, c]) uv.push((ax === 0 ? q.z : q.x) * 0.42 + v * 0.3, (ax === 1 ? q.z : q.y) * 0.42); } g0.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const list = rk.filter((_, i) => i % 3 === v), rm = new THREE.InstancedMesh(g0, M.rock, list.length); list.forEach((r, i) => { O.position.set(r[0], r[1], r[2]); O.rotation.set(i, i * 2.3, i * 0.7); O.scale.set(r[3] * 1.12, r[3] * 0.85, r[3] * 1.3); O.updateMatrix(); rm.setMatrixAt(i, O.matrix); const w = r[1] < 0.55 ? 0.42 : 0.72 + ((i * 17) % 40) / 110; rm.setColorAt(i, r[1] < 0.55 ? cc.setRGB(w * 0.8, w * 0.9, w * 0.62) : cc.setRGB(w, w * 0.93, w * 0.82)); }); rm.castShadow = rm.receiveShadow = true; rm.frustumCulled = false; G.add(rm);
  }
  // fenerler: ikisi mendirek uçlarında, küçüğü taş çıkıntının ucunda
  const light = (x, z, mt, hex, h) => { const g = new THREE.Group(); add(g, cyl(1.5, 1.7, 1.6, 16), M.white, 0, 0.8, 0); add(g, cyl(0.6, 0.95, h, 16), M.white, 0, h / 2 + 1.5, 0); add(g, cyl(0.72, 0.78, 1, 16), mt, 0, h * 0.62 + 1.5, 0); add(g, cyl(1, 1, 0.14, 16), M.white, 0, h + 1.5, 0); const l = add(g, new THREE.SphereGeometry(0.34, 12, 8), new THREE.MeshBasicMaterial({ color: hex }), 0, h + 2, 0); add(g, new THREE.ConeGeometry(0.55, 0.45, 12), mt, 0, h + 2.55, 0); g.position.set(x, Y, z); G.add(g); blinkers.push(l); };
  light(...toXZ(26.048887, 40.699023), M.green, 0x33ff88, 5); light(...toXZ(26.051241, 40.698187), M.red, 0xff4433, 5); light(...P(707.5, 550), M.red, 0xff4433, 3);

  // --- tekneler ---
  let n = 0; const afloat = (o, x, y, ry) => { put(collapse(o), x, y, ry, 0); floats.push([o, n++]); };
  afloat(patrolBoat(), 533, qy(533) - 5.4, Math.PI / 2 + Q);
  const C = { b: [0x1f3f86, 0xf0f0ec], k: [0x20242c, 0xe8e8e4], r: [0xb8231d, 0xf0f0ec], w: [0xeeeeea, 0x2a5f9e], g: [0x1f5f43, 0xd9b13a], y: [0xd99a1e, 0xf0f0ec] };
  // iskelenin batı yüzünde yan yana bağlı filo: [x, y, boy, renk, çatı]
  const wx = (y) => 673 + ((y - 626) * 19) / 117;
  [[599, 672, 20, 'k', 'white'], [611, 680, 26, 'r', 'white'], [622, 670, 21, 'w', 'white'], [632, 664, 22, 'b', 'white'], [642, 668, 21, 'k', 'blue'], [652, 662, 22, 'b', 'white'], [662, 660, 20, 'w', 'blue'],
    [627, 708, 23, 'b', 'white'], [638, 706, 23, 'w', 'white'], [649, 700, 21, 'k', 'white'], [660, 698, 22, 'b', 'blue'], [670, 696, 20, 'k', 'white'],
    [650, 736, 22, 'k', 'white'], [661, 734, 22, 'b', 'white'], [672, 732, 21, 'w', 'blue'], [681.5, 731, 20, 'b', 'white']].forEach(([x, y, L, c, r], i) => afloat(trawler(L, ...C[c], r, i), Math.min(x, wx(y) - 5), y, Math.PI + qa + ((i * 7) % 5 - 2) * 0.03));
  [[688, 'k'], [698, 'b'], [708, 'w'], [718, 'b'], [728, 'g']].forEach(([x, c], i) => afloat(trawler(19 + (i % 3), ...C[c], i % 2 ? 'blue' : 'white', i + 3), x, 609 - (x - 688) * 0.19, qa + 0.02 * i)); // kuzey ucu
  [[598, 1, 26, 'w', 'blue'], [596, 2, 23, 'g', 'blue'], [636, 1, 27, 'g', 'white'], [640, 2, 25, 'y', 'white'], [662, 3, 20, 'b', 'white']].forEach(([x, r, L, c, rf], i) => afloat(trawler(L, ...C[c], rf, i + 1), x, qy(x) - 5 - (r - 1) * 9.2, -Math.PI / 2 + Q)); // güney rıhtımına yanaşık
  for (let i = 0; i < 9; i++) { const y = 640 + i * 13.5, x = 748 + ((y - 612) * 26) / 158; afloat(i % 3 === 2 ? dinghy(5, 0xeeeeea, 0x2a5f9e) : fishingBoat(7 + (i % 3), ...[C.w, C.b, C.r][i % 3]), x + 4.2, y, qa + (i % 2 ? Math.PI : 0)); } // iskelenin doğu yüzü: küçük tekneler
  for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8; afloat(i % 2 ? dinghy(5, 0xeeeeea, 0x2f7f6b) : fishingBoat(7.5, ...[C.b, C.w][(i / 2) % 2 | 0]), 815 + 48 * t - 4, 432 + 300 * t, qa); }
  // karaya çekilmiş kayıklar
  const DC = [[0x2f4a3a, 0x20242c], [0x24272b, 0x3a3f44], [0x2f5f3f, 0x20242c], [0x3f7fa8, 0xeeeeea], [0xeeeeea, 0x9a7348], [0x2b2f34, 0x4a4f55], [0x3a5f90, 0xb8382c], [0xeeeeea, 0x2a5f9e], [0x2f5f3f, 0x24272b]];
  for (let i = 0; i < 13; i++) put(collapse(dinghy(5.4 + (i % 3) * 0.7, ...DC[i % 9])), 577 + i * 2.35, 814 - i * 0.38, Q + ((i * 5) % 7 - 3) * 0.05 + (i > 8 ? 0.25 : 0), Y + 0.2);
  for (const [x, y, c] of [[581, 822, 4], [588, 821, 2], [595, 820, 3]]) put(collapse(dinghy(5.6, ...DC[c])), x, y, Math.PI / 2 + Q, Y + 0.2);

  // --- rıhtım donatısı ---
  const edge = (a, b, step, fn, inn) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * inn, ny = ((b[0] - a[0]) / l) * inn; for (let s = step / 2; s < l; s += step) fn(a[0] + ((b[0] - a[0]) * s) / l + nx, a[1] + ((b[1] - a[1]) * s) / l + ny); };
  const bol = (x, y) => { const g = new THREE.Group(); add(g, cyl(0.2, 0.26, 0.55), M.dark, 0, 0.27, 0); add(g, cyl(0.33, 0.33, 0.16), M.dark, 0, 0.6, 0); put(g, x, y); };
  const lamp = (x, y, r = Q) => { const g = new THREE.Group(); add(g, cyl(0.08, 0.13, 9), M.steel, 0, 4.5, 0); add(g, box(0.1, 0.08, 1.8), M.steel, 0, 9, -0.8); add(g, box(0.3, 0.12, 0.7), M.white, 0, 8.95, -1.7); put(g, x, y, r); };
  edge([673, 626], [692, 743], 14, bol, -1.2); edge([748, 612], [774, 770], 14, bol, 1.2); edge([813, 420], [865, 755], 16, bol, -1.2); edge([503, 803], [686, 773], 14, bol, 1.2);
  lamp(569.6, 793.6); lamp(640, 829); lamp(700, 817); lamp(765, 803); lamp(712, 632); lamp(717, 690); [740, 775, 805].forEach((x) => lamp(x, 400 - (x - 740) * 0.17, Math.PI)); [470, 560, 650, 735].forEach((y) => lamp(826 + ((y - 440) * 46) / 300, y, Math.PI / 2 + qa));
  // iskelenin ortasındaki çim alan
  { const c = [[690, 643], [712, 639.5], [728, 736], [706, 739.5]].map((p) => P(...p)), sh2 = new THREE.Shape(c.map(([x, z]) => new THREE.Vector2(x, -z))), g2 = new THREE.ShapeGeometry(sh2); g2.rotateX(-Math.PI / 2); const n0 = g2.attributes.position.count; g2.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n0 * 3).fill(1), 3)); g2.setAttribute('sand', new THREE.Float32BufferAttribute(new Array(n0).fill(0), 1)); const m = new THREE.Mesh(g2, M.land); m.position.y = Y + 0.05; m.receiveShadow = true; G.add(m); c.forEach((p, i) => { const q = c[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]); add(G, box(0.25, 0.22, l), M.conc, (p[0] + q[0]) / 2, Y + 0.1, (p[1] + q[1]) / 2, Math.atan2(q[0] - p[0], q[1] - p[1])); });
    const tf = new THREE.InstancedMesh(world.tuft, M.grass, 2600); for (let i = 0; i < 2600; i++) { const u = 0.03 + Math.random() * 0.94, v = 0.01 + Math.random() * 0.98, L = (a, b) => (c[0][a] * (1 - u) + c[1][a] * u) * (1 - v) + (c[3][a] * (1 - u) + c[2][a] * u) * v; O.position.set(L(0), Y, L(1)); O.rotation.set(0, i, 0); O.scale.setScalar(0.18 + Math.random() * 0.35); O.updateMatrix(); tf.setMatrixAt(i, O.matrix); } tf.receiveShadow = true; tf.userData.cards = true; G.add(tf); }

  // --- yapılar ---
  const solid = (px, py, w, d, ry) => { const [x, z] = P(px, py), c = Math.cos(ry), s = Math.sin(ry); world.solids.push([[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + (a * c + b * s) / 2, z + (-a * s + b * c) / 2])); };
  const wall = (a, b, h, t, m, y0 = 0) => { const p = P(...a), q = P(...b), l = Math.hypot(q[0] - p[0], q[1] - p[1]); return add(G, box(t, h, l), m, (p[0] + q[0]) / 2, Y + y0 + h / 2, (p[1] + q[1]) / 2, Math.atan2(q[0] - p[0], q[1] - p[1])); };
  const wallSolid = (a, b) => { const p = P(...a), q = P(...b), l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (-(q[1] - p[1]) / l) * 0.4, nz = ((q[0] - p[0]) / l) * 0.4; world.solids.push([[p[0] + nx, p[1] + nz], [q[0] + nx, q[1] + nz], [q[0] - nx, q[1] - nz], [p[0] - nx, p[1] - nz]]); };
  // sahil güvenlik yerleşkesi: prefabrik uzun bina, iki konteyner, nöbet kulübesi, çit
  { const g = new THREE.Group(), L = 37, W = 12.5, wm = M.prefab; add(g, box(L, 3.2, W), [M.white, M.white, M.white, M.white, wm, wm], 0, 1.6, 0);
    const s = new THREE.Shape([new THREE.Vector2(-W / 2 - 0.4, 0), new THREE.Vector2(W / 2 + 0.4, 0), new THREE.Vector2(0, 1.9)]), rg = new THREE.ExtrudeGeometry(s, { depth: L + 0.6, bevelEnabled: false }); rg.translate(0, 0, -L / 2 - 0.3); add(g, rg, M.roofg, 0, 3.2, 0, Math.PI / 2); put(g, 524, 814, Q); solid(524, 814, L, W, Q); }
  for (const x of [556, 564.6]) { const g = new THREE.Group(); add(g, box(7.4, 2.6, 3), M.white, 0, 1.3, 0); add(g, box(7.5, 0.16, 3.1), M.roofg, 0, 2.66, 0); add(g, box(7.5, 0.14, 0.06), M.brick, 0, 2.5, 1.52); add(g, box(0.9, 2, 0.05), M.roofg, -1.5, 1.05, 1.52); add(g, box(1.1, 0.8, 0.05), M.glass, 1.5, 1.6, 1.52); put(g, x, 815.5 - (x - 556) * 0.164, Q); solid(x, 815.5 - (x - 556) * 0.164, 7.4, 3, Q); }
  { const g = new THREE.Group(); add(g, box(2.4, 2.5, 2.4), M.plastic, 0, 1.25, 0); add(g, box(2.44, 0.9, 1.6), M.glass, 0, 1.7, 0); add(g, new THREE.ConeGeometry(2.3, 1, 4), M.tile, 0, 3, 0, Math.PI / 4); put(g, 568.5, 801, Q); solid(568.5, 801, 2.4, 2.4, Q); }
  { const s0 = [503, 830], s1 = [573, 821], e0 = [570.8, 793]; wall(s0, s1, 0.7, 0.3, M.brick); wall(s0, s1, 1.6, 0.08, M.green, 0.7); wall(e0, s1, 1.1, 0.3, M.conc); wallSolid(s0, s1); wallSolid(e0, s1); edge(e0, s1, 3, (x, y) => { const g = new THREE.Group(); add(g, cyl(0.05, 0.05, 2.6, 6), M.steel, 0, 1.3, 0); put(g, x, y); }, 0); for (const h of [1.6, 2, 2.4]) wall(e0, s1, 0.04, 0.04, M.steel, h); }
  // yerleşke tabelaları: yola (güney) ve rıhtıma (doğu) bakan
  { const tm = new THREE.MeshStandardMaterial({ map: TX.sign('SAHİL GÜVENLİK KOMUTANLIĞI', '#f4f4f2', '#14264f'), roughness: 0.6 });
    for (const [x, y, r, w, h] of [[561, 823.6, Q, 9.6, 3.3], [573.3, 811, Math.PI / 2 + 0.08, 8, 2.7]]) { const g = new THREE.Group(); add(g, box(w + 0.24, w / 8 + 0.24, 0.1), M.orange, 0, h, 0); add(g, new THREE.PlaneGeometry(w, w / 8), tm, 0, h, 0.06).castShadow = false; for (const k of [-1, 1]) add(g, cyl(0.06, 0.06, h + 0.5), M.steel, k * w * 0.42, (h + 0.5) / 2, -0.1); put(g, x, y, r); } }
  // vinç: çelik kolon ve dönen kol
  { const g = new THREE.Group(); add(g, cyl(0.75, 0.85, 9, 20), M.steel, 0, 4.5, 0); add(g, box(1.8, 1.2, 1.8), M.steel, 0, 9.4, 0); const j = add(g, box(0.6, 0.8, 9), M.steel, 0, 10, -4); j.rotation.x = -0.05; const k = add(g, box(0.4, 0.4, 5), M.steel, 0, 8.4, -2); k.rotation.x = 0.75; add(g, cyl(0.02, 0.02, 6, 4), M.dark, 0, 6.8, -7.8); add(g, box(0.35, 0.6, 0.35), M.dark, 0, 3.8, -7.8); add(g, cyl(0.03, 0.03, 2, 4), M.white, 0, 11.2, 0); put(g, 507, 808, Q + 0.5); solid(507, 808, 1.8, 1.8, Q); }
  // kafes kule
  { const g = new THREE.Group(), H = 27, w = 1.5; for (const x of [-w, w]) for (const z of [-w, w]) add(g, box(0.16, H, 0.16), M.steel, x, H / 2, z); for (let y = 0; y < H - 1; y += 2.25) for (const [r, ox, oz] of [[0, 0, w], [0, 0, -w], [Math.PI / 2, w, 0], [Math.PI / 2, -w, 0]]) { add(g, box(2 * w, 0.09, 0.09), M.steel, ox, y + 2.25, oz, r); const d = add(g, box(3.75, 0.08, 0.08), M.steel, ox, y + 1.12, oz, r); d.rotation.order = 'YXZ'; d.rotation.z = (y / 2.25) % 2 ? 0.64 : -0.64; } for (const y of [13.5, 20, H]) { add(g, box(4.4, 0.12, 4.4), M.steel, 0, y, 0); for (const s of [-2.2, 2.2]) { add(g, box(4.4, 0.06, 0.06), M.steel, 0, y + 1, s); add(g, box(0.06, 0.06, 4.4), M.steel, s, y + 1, 0); } } add(g, box(3.4, 0.35, 0.4), M.white, 0, H + 1.6, 0); add(g, cyl(0.12, 0.12, 1.6), M.steel, 0, H + 0.8, 0); put(g, 546, 824.5, Q); solid(546, 824.5, 3.4, 3.4, Q); }
  // Enez Deniz Hudut Kapısı takı
  { const g = new THREE.Group(), W = 17; for (const s of [-1, 1]) { add(g, box(1.5, 6.2, 1.5), M.conc, s * (W / 2 - 0.75), 3.1, 0); for (const f of [-1, 1]) { add(g, box(0.75, 3.6, 0.04), M.navy, s * (W / 2 - 0.75), 2.7, f * 0.77); } } add(g, box(W + 0.4, 1.9, 1.3), M.navy, 0, 7.1, 0); add(g, box(W + 0.6, 0.25, 1.5), M.white, 0, 8.15, 0);
    const sm = new THREE.MeshStandardMaterial({ map: TX.gateSign(), roughness: 0.6 }); for (const f of [0, 1]) add(g, new THREE.PlaneGeometry(W, 1.7), sm, 0, 7.1, f ? -0.66 : 0.66, f ? Math.PI : 0).castShadow = false;
    put(g, 581, 835, Q - Math.PI / 2 + Math.PI); const c = [581, 835]; for (const s of [-1, 1]) solid(c[0] + s * 1.4, c[1] + s * 8.6, 1.6, 1.6, Q); }
  // kapıdan batıya: beton duvar ve üstü telli siyah çit
  { const a = [582, 846], b = [505, 851]; wall(a, b, 1.2, 0.35, M.conc); wallSolid(a, b); edge(a, b, 3, (x, y) => { const g = new THREE.Group(); add(g, box(0.09, 2.6, 0.09), M.dark, 0, 2.4, 0); for (const s of [-1, 1]) { const k = add(g, box(0.05, 0.7, 0.05), M.dark, 0, 3.95, s * 0.22); k.rotation.x = s * 0.7; } put(g, x, y); }, 0); for (const h of [1.6, 3.4, 3.9, 4.15]) wall(a, b, 0.05, 0.05, M.dark, h); const mesh = wall(a, b, 1.9, 0.02, M.fence, 1.5); M.fence.alphaMap.repeat.set(130, 1); mesh.castShadow = true; }
  { const g = new THREE.Group(); add(g, cyl(0.06, 0.06, 2.6), M.steel, -1.6, 1.3, 0); add(g, cyl(0.06, 0.06, 2.6), M.steel, 1.6, 1.3, 0); for (const f of [0, 1]) add(g, new THREE.PlaneGeometry(4, 0.6), new THREE.MeshStandardMaterial({ map: TX.sign('LİMAN BÜFE', '#a02418'), roughness: 0.6 }), 0, 2.4, f ? -0.05 : 0.05, f ? Math.PI : 0); put(g, 889, 797, -0.6); }
  // araçlar
  [[600, 793.5, 0xd8dadc, Q], [584, 796.1, 0xf2f2f0, Q], [588, 795.4, 0xf2f2f0, Q], [592, 794.8, 0x1b2a55, Q], [583, 804.5, 0xf2f2f0, 1.75], [595, 802, 0xd8dadc, 1.75], [616, 794, 0xf2f2f0, 0.7], [612, 821, 0x8d9296, 0.6], [618, 820, 0x3a3f45, 0.6], [628, 819, 0x2b2f34, 0.8], [556, 805, 0x15171a, 0.1], [548, 800, 0x15171a, 1.72], [716, 655, 0x3a3f45, qa], [760, 795, 0xf2f2f0, 1.5]].forEach(([x, y, c, r]) => put(collapse(car(c)), x, y, r));
  { const g = new THREE.Group(); add(g, box(2.3, 1.9, 1.9), M.white, 0, 1.6, -3); add(g, box(2.32, 0.7, 1.2), M.glass, 0, 2, -3.2); add(g, box(2.4, 2.2, 5), M.white, 0, 1.9, 0.8); add(g, box(2.5, 0.3, 7.4), M.dark, 0, 0.75, 0); for (const x of [-1, 1]) for (const z of [-2.8, 1, 2.2]) add(g, cyl(0.5, 0.5, 0.35, 14), M.dark, x, 0.5, z).rotation.z = Math.PI / 2; put(g, 617, 811, Math.PI / 2 + Q); solid(617, 811, 2.4, 7.4, Math.PI / 2 + Q); }
  const flags = [], fm = new THREE.MeshStandardMaterial({ map: TX.flag(), side: THREE.DoubleSide, roughness: 0.8 });
  { const g = new THREE.Group(); add(g, cyl(0.05, 0.08, 9), M.white, 0, 4.5, 0); const w = add(g, new THREE.PlaneGeometry(2.4, 1.6, 12, 4), fm, 1.25, 8, 0); flags.push(w); put(g, 548, 806, -0.5); }
  world.spawns['enez-limani'] = (() => { const [x, z] = P(577.5, 793.2); return { x, z, yaw: 0.02 }; })(); // rıhtım kenarı, liman ağzına bakar
  const keep = new Set([...flags, ...blinkers]); for (const [b] of floats) b.traverse((o) => keep.add(o)); collapse(G, keep);
  return { update(t) {
    for (const [b, i] of floats) { b.position.y = Math.sin(t * 0.9 + i) * 0.07; b.rotation.z = Math.sin(t * 0.8 + i * 1.7) * 0.025; }
    for (const w of flags) { const a = w.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i) + 1.2; a.setZ(i, Math.sin(x * 3 - t * 6) * 0.13 * x); } a.needsUpdate = true; }
    blinkers.forEach((b, i) => { b.visible = i === 2 || t % 5 < 1; });
  } };
}
