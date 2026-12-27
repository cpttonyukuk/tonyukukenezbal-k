// Gerçek balık fotoğraflarından üretilen 3B balıklar: gövde kabarık, yüzgeç ve kuyruk ince.
import * as THREE from 'three';

const FAT = { levrek: 0.5, cipura: 0.36, kefal: 0.62 }; // gövde kalınlığı / yüksekliği
let DATA = null; const MAT = {};
export const fishImage = (id) => `assets/fish/${id}.webp?v=${window.ENEZ_V || ''}`;

export async function loadFish() {
  DATA = await (await fetch(`assets/fish/hat.json?v=${window.ENEZ_V || ''}`)).json();
  await Promise.all(Object.keys(DATA).map(async (id) => {
    const t = await new THREE.TextureLoader().loadAsync(fishImage(id)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const o = { map: t, roughness: 0.34, metalness: 0.18, envMapIntensity: 1.2, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.14 };
    MAT[id] = [new THREE.MeshStandardMaterial(o), new THREE.MeshStandardMaterial({ ...o, alphaTest: 0.5, side: THREE.DoubleSide })];
  }));
}

// Burun +x, sırt +y; boy 1 birim, merkez gövdenin ortasında
export function makeFish(id) {
  const { oran, hat } = DATA[id], g = new THREE.Group(), N = hat.length, M = 14, P = [], U = [], I = [];
  const px = (u) => 0.5 - u, py = (v) => (0.5 - v) * oran;
  hat.forEach(([u, a, b], i) => {
    const k = i / (N - 1), mid = (a + b) / 2, h = (b - a) / 2, w = h * oran * FAT[id] * (k > 0.55 ? 1 - ((k - 0.55) / 0.45) ** 1.6 * 0.92 : 1) * Math.min(1, 0.55 + k * 4);
    for (let j = 0; j <= M; j++) { const q = (j / M) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); P.push(px(u), py(mid - h * c), w * Math.sign(s) * Math.abs(s) ** 0.85); U.push(u, 1 - (mid - h * c)); }
    if (i) for (let j = 0; j < M; j++) { const o = (i - 1) * (M + 1) + j, e = o + M + 1; I.push(o, o + 1, e, o + 1, e + 1, e); }
  });
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); body.setIndex(I); body.computeVertexNormals();
  const fin = new THREE.PlaneGeometry(1, oran, 24, 1); { const uv = fin.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
  const parts = [new THREE.Mesh(body, MAT[id][0]), new THREE.Mesh(fin, MAT[id][1])]; parts.forEach((m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); });
  const base = parts.map((m) => m.geometry.attributes.position.array.slice());
  return {
    group: g,
    // t: faz, amp: kıvrılma (kuyrukta en çok)
    swim(t, amp) { parts.forEach((m, n) => { const a = m.geometry.attributes.position, b = base[n]; for (let i = 0; i < a.count; i++) { const k = 0.5 - b[i * 3]; a.array[i * 3 + 2] = b[i * 3 + 2] + Math.sin(t - k * 3.4) * amp * (0.12 + k * k); } a.needsUpdate = true; }); },
    dispose() { parts.forEach((m) => m.geometry.dispose()); g.removeFromParent(); },
  };
}
