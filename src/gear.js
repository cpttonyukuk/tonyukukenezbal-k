// Oltalar ve yemler: görünüşleri, 3B modelleri ve menüdeki resimleri.
import * as THREE from 'three';
import { createRod } from './rod.js';
import { A } from './materials.js';

export const RODS = {
  'hafif-olta': { name: 'Hafif olta', info: 'İnce ve esnek', power: 0.95, look: { blank: 0x15181d, accent: 0x9c1f1f, grip: 0xb08a5c, len: 2.15, reelS: 0.95 } },
  'orta-olta': { name: 'Orta olta', info: 'Uzağa atar', power: 1.2, look: { blank: 0x12263f, accent: 0xc99a2e, grip: 0x1c1c1c, metalC: 0xcaa75a, len: 2.6, reelS: 1.15 } },
  'yuzey-olta': { name: 'Yüzey oltası', info: 'Yüzeyde gezen balığa', power: 1.05, look: { blank: 0x2f4a2c, accent: 0xd8d4c4, grip: 0x8a5a36, metalC: 0x8f979c, len: 2.35, reelS: 1 } },
};
export const BAITS = {
  'yapay-yem-kucuk': { name: 'Yapay yem', make: lure }, 'canli-kucuk-balik': { name: 'Canlı küçük balık', make: minnow }, midye: { name: 'Midye', make: mussel }, karides: { name: 'Karides', make: shrimp }, 'ekmek-hamuru': { name: 'Ekmek hamuru', make: dough },
};

const mt = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const ball = (g, m, x, y, z, sx, sy, sz, n = 18) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
const tube = (g, m, pts, r) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 20, r, 6), m); g.add(o); return o; };
const hook = (g, x, y, s = 1) => tube(g, mt(0xb9bec4, 0.25, 0.95), [[x, y, 0], [x, y - 0.014 * s, 0], [x + 0.004 * s, y - 0.021 * s, 0], [x + 0.01 * s, y - 0.018 * s, 0], [x + 0.011 * s, y - 0.011 * s, 0]], 0.0008);
// Modeller metre; asılma noktası (0,0,0), gövde aşağıda
function lure(g) { const b = new THREE.Group(); b.position.y = -0.04; b.rotation.z = -Math.PI / 2; g.add(b); ball(b, mt(0xd5dde2, 0.2, 0.6), 0, 0, 0, 0.036, 0.009, 0.007); ball(b, mt(0x2a6fa8, 0.25, 0.5), 0.001, 0.0035, 0, 0.0345, 0.0068, 0.0066); ball(b, mt(0xc7392b, 0.35), -0.026, -0.003, 0, 0.009, 0.005, 0.0055); for (const s of [1, -1]) { ball(b, mt(0xf5d64a, 0.2), -0.025, 0.002, s * 0.0045, 0.0026, 0.0026, 0.0014, 10); ball(b, mt(0x111111, 0.2), -0.025, 0.002, s * 0.0056, 0.0013, 0.0013, 0.0008, 8); } hook(g, 0.006, -0.03, 0.9); hook(g, 0, -0.074, 0.9); }
function minnow(g) { const b = new THREE.Group(); b.position.y = -0.045; b.rotation.z = -Math.PI / 2; g.add(b); ball(b, mt(0xc9d3d6, 0.22, 0.55), 0, 0, 0, 0.038, 0.0085, 0.005); ball(b, mt(0x4d6a5c, 0.35, 0.3), 0, 0.003, 0, 0.036, 0.0062, 0.0046); const f = new THREE.Mesh(new THREE.CircleGeometry(0.012, 3, Math.PI * 0.75, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8fa09a, side: THREE.DoubleSide, roughness: 0.6 })); f.position.x = 0.046; f.rotation.z = Math.PI * 0; b.add(f); for (const s of [1, -1]) ball(b, mt(0x101010, 0.15), -0.028, 0.0015, s * 0.0034, 0.002, 0.002, 0.001, 8); hook(g, 0, -0.004); }
function mussel(g) { const b = new THREE.Group(); b.position.y = -0.03; b.rotation.z = 0.25; g.add(b); for (const s of [1, -1]) { const o = ball(b, mt(0x1b2333, 0.3, 0.15), 0, 0, s * 0.005, 0.015, 0.027, 0.007, 24); o.rotation.x = s * 0.16; } ball(b, mt(0xe08a3c, 0.45), 0.002, -0.003, 0, 0.012, 0.02, 0.0065); hook(g, 0, 0.002); }
function shrimp(g) { const m = mt(0xe59a7c, 0.35), d = mt(0xc8694c, 0.4); for (let i = 0; i < 8; i++) { const a = i * 0.33, r = 0.0085 * (1 - i * 0.075); ball(g, i % 2 ? m : d, Math.sin(a) * 0.022 - 0.006, -0.012 - i * 0.0072 + (1 - Math.cos(a)) * 0.004, 0, r, r * 0.8, r * 0.75, 14); } for (const s of [1, -1]) { tube(g, d, [[-0.006, -0.008, s * 0.003], [-0.018, 0.006, s * 0.006], [-0.034, 0.0, s * 0.01]], 0.0005); ball(g, mt(0x111111, 0.2), -0.01, -0.007, s * 0.006, 0.0017, 0.0017, 0.0017, 8); } for (let i = 0; i < 5; i++) tube(g, m, [[-0.004 + i * 0.003, -0.018 - i * 0.006, 0], [-0.015 + i * 0.002, -0.022 - i * 0.006, 0.003], [-0.02 + i * 0.002, -0.03 - i * 0.006, 0.003]], 0.0007); hook(g, 0.004, 0); }
function dough(g) { const m = mt(0xe9d9b0, 0.95), o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.014, 3), m), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.09 * Math.sin(x * 420) * Math.sin(y * 380 + 1) + 0.05 * Math.sin(z * 600); p.setXYZ(i, x * k, y * k, z * k); } o.geometry.computeVertexNormals(); o.position.y = -0.022; g.add(o); hook(g, 0, -0.02, 1.2); }

export const makeBait = (id) => { const g = new THREE.Group(); BAITS[id].make(g); return g; };

// Menü resimleri: modeller küçük bir sahnede bir kez çizilir
export function gearIcons() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, 0.01, 10), out = {}; s.environment = new THREE.PMREMGenerator(r).fromEquirectangular(A.env).texture;
  const l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(1, 2, 2); s.add(l, new THREE.HemisphereLight(0xffffff, 0x99a6ad, 2.2));
  const shot = (o, w, h, pos, at) => { r.setSize(w, h); c.aspect = w / h; c.updateProjectionMatrix(); c.position.set(...pos); c.lookAt(...at); s.add(o); r.render(s, c); const u = r.domElement.toDataURL('image/png'); s.remove(o); return u; };
  for (const id of Object.keys(BAITS)) { const g = makeBait(id); g.scale.setScalar(10); out[id] = shot(g, 200, 200, [0.9, -0.1, 2.1], [0, -0.36, 0]); }
  for (const [id, d] of Object.entries(RODS)) { const k = createRod(d.look); k.place(new THREE.Vector3(), new THREE.Vector3(0.94, 0.34, 0).normalize(), new THREE.Vector3(-0.34, 0.94, 0).normalize(), 0.1, 2.4); out[id] = shot(k.group, 320, 200, [0.03, -0.02, 0.98], [0.03, 0.01, 0]); }
  r.dispose(); r.forceContextLoss(); return out;
}
