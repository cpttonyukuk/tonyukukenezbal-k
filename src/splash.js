// Su efektleri: damlalar ve yayılan halkalar.
import * as THREE from 'three';

export function createSplash(scene) {
  const N = 420, pos = new Float32Array(N * 3).fill(-50), vel = new Float32Array(N * 3), life = new Float32Array(N); let head = 0;
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d'), gr = c.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(240,248,255,.7)'); gr.addColorStop(1, 'rgba(230,244,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.24, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.9 })); pts.frustumCulled = false; pts.userData.cards = true; scene.add(pts);
  const tex = (n, draw) => { const v = document.createElement('canvas'); v.width = v.height = n; const q = v.getContext('2d'), im = q.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { im.data.set([240, 248, 252, 255 * draw((x / n) * 2 - 1, (y / n) * 2 - 1)], (y * n + x) * 4); } q.putImageData(im, 0, 0); return new THREE.CanvasTexture(v); };
  // yumuşak dalga halkaları ve köpük
  const rt = tex(128, (x, y) => { const r = Math.hypot(x, y); if (r > 1) return 0; const w = Math.sin(r * 21) * 0.5 + 0.5, br = 0.65 + 0.35 * Math.sin(Math.atan2(y, x) * 3 + r * 5); return w ** 4 * Math.min(1, (1 - r) * 5) * r * br * 0.8; });
  const blobs = Array.from({ length: 260 }, () => { const a = Math.random() * 6.283, r = Math.random() * 0.92; return [Math.cos(a) * r, Math.sin(a) * r, 0.02 + Math.random() ** 3 * 0.13 * (1.1 - r)]; }), ft = tex(128, (x, y) => { let v = 0; for (const [a, b, r] of blobs) { const d = Math.hypot(x - a, y - b) / r; if (d < 1) v = Math.max(v, (1 - d * d) * 0.9); } return v * Math.min(1, (1 - Math.hypot(x, y)) * 3 > 0 ? (1 - Math.hypot(x, y)) * 3 : 0); });
  const foam = Array.from({ length: 10 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData.cards = true; s.t = 9; scene.add(s); return s; }); let fh = 0;
  const rg = new THREE.PlaneGeometry(2, 2); rg.rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: rt, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; m.userData.cards = true; m.t = 9; scene.add(m); return m; }); let rh = 0;
  return {
    ring(x, z, size = 1, T = 1.4) { const m = rings[rh = (rh + 1) % rings.length]; m.position.set(x, 0.035, z); m.t = 0; m.T = T; m.size = size; m.visible = true; },
    burst(x, z, k = 1) { for (let i = 0; i < 26 + 40 * k; i++) { const j = head = (head + 1) % N, a = Math.random() * 6.283, r = Math.random() ** 0.6; pos.set([x + Math.cos(a) * 0.12, 0.03, z + Math.sin(a) * 0.12], j * 3); vel.set([Math.cos(a) * r * 1.3 * k, (1 + Math.random() * 3) * Math.sqrt(k), Math.sin(a) * r * 1.3 * k], j * 3); life[j] = 1.4; } this.ring(x, z, 1.5 * k, 1.8); for (const h of [0.1, 0.32]) { const s = foam[fh = (fh + 1) % foam.length]; s.position.set(x, h * k, z); s.material.rotation = Math.random() * 6; s.t = 0; s.k = k; s.vy = h * 5; s.visible = true; } },
    update(dt) {
      for (let i = 0; i < N; i++) if (life[i] > 0) { life[i] -= dt; vel[i * 3 + 1] -= 9.8 * dt; for (let q = 0; q < 3; q++) pos[i * 3 + q] += vel[i * 3 + q] * dt; if (pos[i * 3 + 1] < 0 || life[i] <= 0) { life[i] = 0; pos[i * 3 + 1] = -50; } }
      g.attributes.position.needsUpdate = true;
      for (const s of foam) if (s.visible) { s.t += dt; const q = s.t / 0.55; if (q >= 1) { s.visible = false; continue; } s.vy -= 6 * dt; s.position.y = Math.max(0.05, s.position.y + s.vy * dt * s.k); s.scale.setScalar(s.k * (0.35 + 0.75 * Math.sqrt(q))); s.material.opacity = 0.6 * (1 - q) ** 1.3; }
      for (const m of rings) if (m.visible) { m.t += dt; const k = m.t / m.T; if (k >= 1) { m.visible = false; continue; } m.scale.setScalar(m.size * (0.15 + 1.1 * Math.sqrt(k))); m.material.opacity = 0.9 * (1 - k); }
    },
  };
}
