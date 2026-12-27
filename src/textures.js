import * as THREE from 'three';
// Kodla üretilen dokular (dış görsel dosyası yok).
function canvas(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function speckle(g, w, h, n, lo, hi, a, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = rnd(lo, hi) | 0;
    g.fillStyle = `rgba(${v},${v},${v},${a})`;
    g.fillRect(rnd(0, w), rnd(0, h), rnd(1, size), rnd(1, size));
  }
}
export const concrete = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#c4b99f'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 16000, 120, 230, 0.16, 3);
  for (let i = 0; i < 16; i++) {
    const x = rnd(60, w - 60), y = rnd(60, h - 60), r = rnd(15, 55);
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(80,72,60,.2)'); s.addColorStop(1, 'rgba(80,72,60,0)');
    g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.strokeStyle = 'rgba(70,64,56,.55)'; g.lineWidth = 2;
  g.strokeRect(0, 0, w, h);
});
export const asphalt = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#55565a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 50, 150, 0.25);
});
export const ground = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h); speckle(g, w, h, 26000, 110, 255, 0.28, 4);
});
export const rock = () => canvas(128, 128, (g, w, h) => {
  g.fillStyle = '#a59f94'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3500, 70, 220, 0.25, 5);
});
// Bir kat x bir pencere aralığı (3 m x 3 m)
export const facade = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, 190, 255, 0.2, 3);
  g.fillStyle = '#ffffff'; g.fillRect(72, 58, 112, 122);
  const s = g.createLinearGradient(0, 66, 0, 172);
  s.addColorStop(0, '#6f8799'); s.addColorStop(1, '#26333d');
  g.fillStyle = s; g.fillRect(80, 66, 96, 106);
  g.fillStyle = '#fff'; g.fillRect(125, 66, 6, 106);
  g.fillStyle = '#cfc8bb'; g.fillRect(64, 180, 128, 9);
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 250, w, 6);
});
export const tiles = () => canvas(256, 256, (g, w, h) => {
  for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 16) {
    g.fillStyle = `rgb(${rnd(160, 192) | 0},${rnd(80, 102) | 0},${rnd(56, 74) | 0})`; g.fillRect(x, y, 16, 32);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y, 3, 32); g.fillRect(x, y + 28, 16, 4);
  }
});
export const flag = () => canvas(384, 256, (g) => {
  g.fillStyle = '#e30a17'; g.fillRect(0, 0, 384, 256);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 64, 0, 7); g.fill();
  g.fillStyle = '#e30a17'; g.beginPath(); g.arc(144, 128, 51, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI + (i * Math.PI) / 5, r = i % 2 ? 12.2 : 32;
    g.lineTo(205 + Math.cos(a) * r, 128 + Math.sin(a) * r);
  }
  g.fill();
}, { repeat: false });
export const sign = (text, bg = '#0f4c81', fg = '#fff') => canvas(1024, 128, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg;
  g.font = 'bold 70px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4, w - 40);
}, { repeat: false });
export const gateSign = () => canvas(2048, 205, (g, w, h) => {
  g.fillStyle = '#1d2a6b'; g.fillRect(0, 0, w, h);
  const f = flag().image; g.drawImage(f, 90, 38, 194, 129); g.drawImage(f, w - 284, 38, 194, 129);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 50px system-ui, sans-serif'; g.fillText('TÜRKİYE CUMHURİYETİ', w / 2, 52);
  g.font = '900 88px system-ui, sans-serif'; g.fillText('ENEZ DENİZ HUDUT KAPISI', w / 2, 134, 1380);
}, { repeat: false });
// Dikişsiz dalga normal haritası
export const waterNormal = () => {
  const N = 256, H = new Float32Array(N * N), W = [];
  for (let i = 0; i < 110; i++) {
    const k = 3 + 34 * Math.random() ** 1.4, a = 0.6 + rnd(-1.25, 1.25);
    W.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), rnd(0, 6.28), 0.55 / k ** 1.15]);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0; for (const [a, b, p, m] of W) v += Math.sin(((a * x + b * y) / N) * 6.28318 + p) * m;
    H[y * N + x] = v;
  }
  return canvas(N, N, (g) => {
    const im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)]) * 2.2;
      const dy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * 2.2;
      const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      im.data[i] = 128 - (dx / l) * 127; im.data[i + 1] = 128 + (dy / l) * 127; im.data[i + 2] = 128 + 127 / l; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, { srgb: false });
};
