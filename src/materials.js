import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
// Ortak malzemeler: Poly Haven (CC0) dokuları + kodla üretilen cephe, yaprak ve kir haritaları.
const V = window.ENEZ_V || '';
export const A = {}; // yüklenen dokular
export const M = {}; // malzemeler
const SLOTS = ['concrete', 'asphalt', 'sand', 'grass', 'rock', 'plaster', 'tiles', 'planks', 'metal'];

export async function loadAssets(onProgress) {
  const L = new THREE.TextureLoader(), jobs = []; let done = 0;
  const add = (key, url, srgb, wrap = true) => jobs.push(L.loadAsync(`assets/${url}?v=${V}`).then((t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; A[key] = t; onProgress(++done / jobs.length); }));
  for (const s of SLOTS) { add(`${s}_d`, `${s}_diff.webp`, true); add(`${s}_n`, `${s}_nor.webp`); add(`${s}_r`, `${s}_rough.webp`); }
  add('sky', 'sky.webp', true, false); add('waterN', 'waternormals.jpg');
  jobs.push(new RGBELoader().loadAsync(`assets/sky.hdr?v=${V}`).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; A.env = t; }));
  await Promise.all(jobs); build();
}
const rnd = (a, b) => a + Math.random() * (b - a);
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function normalFrom(src, k) { // gri yükseklik tuvalinden normal haritası
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, H = (x, y) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  return canvasTex(w, h, (g) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; im.data[i] = 128 - (dx / l) * 127; im.data[i + 1] = 128 + (dy / l) * 127; im.data[i + 2] = 128 + 127 / l; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }, false);
}
const rep = (t, x, y = x) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
export function pbr(slot, r = 1, o = {}) { return new THREE.MeshStandardMaterial({ map: rep(A[`${slot}_d`], r), normalMap: rep(A[`${slot}_n`], r), roughnessMap: rep(A[`${slot}_r`], r), roughness: 1, ...o }); }
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
// Dünya konumunu parça gölgelendiriciye taşır
function worldShader(m, pars, body) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN;${pars.v || ''}`).replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvW = (modelMatrix * wq).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);${pars.vb || ''}`);
    Object.assign(s.uniforms, pars.u || {});
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN;\nfloat h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\nfloat vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\nfloat fbm(vec2 p){return vn(p)*.5+vn(p*2.1)*.27+vn(p*4.3)*.15+vn(p*9.1)*.08;}\n${pars.f || ''}`).replace('#include <map_fragment>', body.map || '#include <map_fragment>').replace('#include <normal_fragment_maps>', body.normal || '#include <normal_fragment_maps>').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${body.rough || ''}`);
  };
  return m;
}

function build() {
  // rıhtım betonu: 6 m derzler, leke, pano farkı, su çizgisinde yosun
  M.quay = worldShader(pbr('concrete', 1 / 3.2, { color: 0xffffff }), {}, {
    map: `#include <map_fragment>
      float cr=cos(.1625),sr=sin(.1625); vec2 qp=vec2(cr*vW.x-sr*vW.z, sr*vW.x+cr*vW.z); vec2 cell=floor(qp/6.); vec2 g=abs(fract(qp/6.)-.5)*6.; float jd=3.-max(g.x,g.y);
      float up=step(.5,vWN.y); vec3 tex=diffuseColor.rgb/vec3(.094,.096,.09); tex=mix(vec3(1.),tex,.85);
      float big=fbm(vW.xz*.07), st=fbm(vW.xz*.45+7.); vec3 base=mix(vec3(.27,.25,.215),vec3(.39,.367,.325),big)*(.93+.14*h21(cell));
      base*=mix(.66,1.,smoothstep(.22,.5,st)); base=mix(base,vec3(.17,.15,.125),smoothstep(.62,.8,fbm(vW.xz*.16+31.))*.45);
      float aw=fwidth(jd)+.012; base*=mix(1.,mix(.42,1.,smoothstep(.012,.012+aw,jd)),up*clamp(.05/aw,0.,1.));
      vec3 side=mix(vec3(.10,.13,.07),vec3(.36,.34,.30),smoothstep(.15,.95,vW.y+.35*vn(vec2(vW.x+vW.z,vW.y)*2.)))*(.75+.5*fbm(vec2(vW.x+vW.z,vW.y*.4)*.8));
      diffuseColor.rgb=tex*mix(side,base,up);`,
    rough: 'roughnessFactor=mix(.95,roughnessFactor*.6+.42,.6); roughnessFactor-=.22*smoothstep(.6,.8,fbm(vW.xz*.16+31.));' });
  M.conc = pbr('concrete', 1, { color: new THREE.Color(4, 3.85, 3.5) });
  // arazi: çim + kum karışımı, iki ölçekte örnekleme
  M.land = worldShader(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, map: A.grass_d, normalMap: A.grass_n }), {
    v: 'attribute float sand; varying float vS;', vb: 'vS=sand;', u: { sD: { value: A.sand_d }, sN: { value: A.sand_n } }, f: 'varying float vS; uniform sampler2D sD; uniform sampler2D sN;' }, {
    map: `vec2 lu=vW.xz; float lod=smoothstep(60.,500.,length(vW-cameraPosition));
      vec3 g1=texture2D(map,lu*.31).rgb, g2=texture2D(map,lu.yx*.047+.3).rgb; vec3 gr=mix(g1,g2,.35+.5*lod)*vec3(2.0,2.75,6.6);
      vec3 s1=texture2D(sD,lu*.23).rgb, s2=texture2D(sD,lu.yx*.031).rgb; vec3 sa=mix(s1,s2,.3+.5*lod)*vec3(1.9,1.95,2.05);
      float br=fbm(lu*.09); float k=smoothstep(.35,.65,vS+(br-.5)*.55); diffuseColor.rgb=mix(gr*vColor*(.7+.6*br),sa*mix(vec3(1.),vColor*2.,.12),k);
      float wet=1.-smoothstep(.12,.75,vW.y); diffuseColor.rgb*=mix(1.,.5,wet);`,
    normal: 'vec3 mapN=mix(texture2D(normalMap,vW.xz*.31).xyz,texture2D(sN,vW.xz*.23).xyz,smoothstep(.35,.65,vS))*2.-1.; mapN.xy*=1.-.8*lod; normal=normalize(normal+mat3(viewMatrix)*vec3(mapN.x,0.,-mapN.y)*.75);',
    rough: 'roughnessFactor=mix(roughnessFactor,.35,1.-smoothstep(.1,.5,vW.y));' });
  M.land.vertexColors = true;
  M.road = worldShader(pbr('asphalt', 1, { color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {}, { map: 'vec4 ta=texture2D(map,vW.xz*.22); diffuseColor.rgb=ta.rgb*(.95+.9*fbm(vW.xz*.12)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.29,.22),.35*smoothstep(.55,.8,fbm(vW.xz*.3+9.)));', normal: '' });
  M.rock = pbr('rock', 1, { color: 0xffffff });
  M.roof = pbr('tiles', 1, { color: new THREE.Color(1.25, 1.2, 1.2), side: THREE.DoubleSide });
  M.flat = pbr('concrete', 1, { color: new THREE.Color(3.4, 3.3, 3.1), side: THREE.DoubleSide });
  M.roofg = pbr('metal', 1, { color: new THREE.Color(2.6, 2.75, 2.9), metalness: 0.25 }); M.roofg.map.repeat.set(0.35, 0.35); M.roofg.normalMap.repeat.set(0.35, 0.35); M.roofg.roughnessMap.repeat.set(0.35, 0.35);
  M.deck = pbr('planks', 0.45, { color: new THREE.Color(1.8, 1.8, 1.8) }); M.wood = pbr('planks', 1, { color: new THREE.Color(2.2, 1.9, 1.5) });
  // cephe: 2 göz x 1 kat (6 x 3 m)
  const plas = A.plaster_d.image, W = 1024, Hh = 512, paint = (g, f) => { for (const x of [0, 512]) f(g, x); };
  const col = canvasTex(W, Hh, (g) => { g.fillStyle = '#efeae0'; g.fillRect(0, 0, W, Hh); g.globalAlpha = 0.5; g.globalCompositeOperation = 'multiply'; g.drawImage(plas, 0, 0, 512, 512); g.drawImage(plas, 512, 0, 512, 512); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    paint(g, (q, x) => { q.fillStyle = '#d8d2c6'; q.fillRect(x + 138, 372, 236, 18); q.fillStyle = '#f7f6f2'; q.fillRect(x + 150, 118, 212, 254); const s = q.createLinearGradient(0, 130, 0, 360); s.addColorStop(0, '#30414c'); s.addColorStop(1, '#121a20'); q.fillStyle = s; q.fillRect(x + 162, 130, 90, 230); q.fillRect(x + 260, 130, 90, 230); q.fillStyle = 'rgba(235,232,222,.5)'; q.fillRect(x + 162, 130, x ? 26 : 40, 230); q.fillRect(x + (x ? 318 : 324), 130, x ? 32 : 26, 230); const d = q.createLinearGradient(0, 390, 0, 500); d.addColorStop(0, 'rgba(90,80,65,.28)'); d.addColorStop(1, 'rgba(90,80,65,0)'); q.fillStyle = d; q.fillRect(x + 140, 390, 34, 110); q.fillRect(x + 340, 390, 30, 110); });
    q0(g); });
  function q0(g) { g.fillStyle = 'rgba(70,64,56,.25)'; g.fillRect(0, Hh - 8, W, 8); }
  const hc = document.createElement('canvas'); hc.width = W; hc.height = Hh; { const g = hc.getContext('2d'); g.fillStyle = '#999'; g.fillRect(0, 0, W, Hh); paint(g, (q, x) => { q.fillStyle = '#fff'; q.fillRect(x + 138, 372, 236, 18); q.fillStyle = '#bbb'; q.fillRect(x + 150, 118, 212, 254); q.fillStyle = '#333'; q.fillRect(x + 162, 130, 90, 230); q.fillRect(x + 260, 130, 90, 230); }); g.fillStyle = '#ccc'; g.fillRect(0, Hh - 8, W, 8); }
  const rgh = canvasTex(W, Hh, (g) => { g.fillStyle = 'rgb(255,235,0)'; g.fillRect(0, 0, W, Hh); paint(g, (q, x) => { q.fillStyle = 'rgb(255,120,0)'; q.fillRect(x + 150, 118, 212, 254); q.fillStyle = 'rgb(255,14,0)'; q.fillRect(x + 162, 130, 90, 230); q.fillRect(x + 260, 130, 90, 230); }); }, false);
  const hn = normalFrom(hc, 2.4);
  M.wall = new THREE.MeshStandardMaterial({ map: rep(col, 0.5, 1), normalMap: rep(hn, 0.5, 1), roughnessMap: rep(rgh, 0.5, 1), vertexColors: true, roughness: 1 });
  M.prefab = new THREE.MeshStandardMaterial({ map: rep(col, 6, 1), normalMap: rep(hn, 6, 1), roughnessMap: rep(rgh, 6, 1), color: 0xf4eedc, roughness: 1 });
  // boya: kir ve pas akıntısı
  const dirt = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = rnd(0, w), y = rnd(0, h * 0.7), l = rnd(30, 210), rust = Math.random() < 0.35, s = g.createLinearGradient(0, y, 0, y + l), a = rnd(0.05, rust ? 0.4 : 0.2); s.addColorStop(0, rust ? `rgba(120,62,24,${a})` : `rgba(70,70,64,${a})`); s.addColorStop(1, 'rgba(90,70,50,0)'); g.fillStyle = s; g.fillRect(x, y, rnd(1, rust ? 5 : 9), l); } for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(60,55,48,${rnd(0.03, 0.14)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 14), rnd(1, 4)); } });
  const dirtS = rep(dirt, 0.12, 0.2);
  M.hull = new THREE.MeshStandardMaterial({ vertexColors: true, map: dirtS, roughness: 0.42, side: THREE.DoubleSide });
  M.white = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, map: rep(dirt, 0.6, 0.7), roughness: 0.38 });
  M.trim = std(0xc9ccca, { roughness: 0.5 }); M.glass = std(0x0a1218, { roughness: 0.04, metalness: 0.1, envMapIntensity: 1.7 }); M.steel = std(0x8b9296, { metalness: 0.75, roughness: 0.42 }); M.dark = std(0x1d1f21, { roughness: 0.85 }); M.rubber = std(0x141414, { roughness: 0.95 });
  M.orange = std(0xdb5418, { roughness: 0.5 }); M.yellow = std(0xd9a51c, { roughness: 0.55 }); M.blue = std(0x1f5296, { roughness: 0.5 }); M.green = std(0x1c6b3e, { roughness: 0.75 }); M.red = std(0xa81f19, { roughness: 0.5 }); M.plastic = std(0xe4e1d7, { roughness: 0.55 }); M.tile = std(0xb8583a, { roughness: 0.9 }); M.navy = std(0x18245c, { roughness: 0.5 }); M.brick = std(0x8f4436, { roughness: 0.95 }); M.chrome = std(0xcfd3d6, { metalness: 1, roughness: 0.2 });
  const netT = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},.35)`; g.beginPath(); const x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); g.quadraticCurveTo(x + rnd(-20, 20), y + rnd(-20, 20), x + rnd(-34, 34), y + rnd(-34, 34)); g.stroke(); } });
  const nn = normalFrom(netT.image, 3); for (const [k, c] of [['net', [0.5, 1.5, 1.2]], ['netO', [2.6, 0.9, 0.35]], ['netD', [0.45, 0.45, 0.5]], ['netB', [0.4, 0.8, 1.9]]]) M[k] = new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), map: rep(netT, 3), normalMap: rep(nn, 3), roughness: 1 });
  M.fence = new THREE.MeshStandardMaterial({ color: 0x15171a, side: THREE.DoubleSide, alphaTest: 0.35, alphaMap: canvasTex(64, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(i * 16, 0, 3, 64); g.fillRect(0, 0, 64, 4); }, false), roughness: 0.6, metalness: 0.5 });
  // yaprak ve ot kartları
  const leaf = (n, hue, sat, li, len, wd) => canvasTex(512, 512, (g) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), r = 232 * Math.sqrt(Math.random()), x = 256 + Math.cos(a) * r * 0.93, y = 256 + Math.sin(a) * r * 0.93; g.save(); g.translate(x, y); g.rotate(rnd(0, 6.28)); g.fillStyle = `hsl(${rnd(hue - 12, hue + 12)},${sat}%,${rnd(li - 9, li + 11)}%)`; g.beginPath(); g.ellipse(0, 0, len * rnd(0.6, 1.2), wd, 0, 0, 6.3); g.fill(); g.restore(); } });
  // iki yüzü de aynı ışığı alır, arkadan gelen güneşi hafif geçirir
  const lm = (t, o = {}) => { const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, ...o }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .13;'); }; return m; };
  M.leaf = lm(leaf(620, 82, 34, 27, 15, 6)); M.leaf2 = lm(leaf(900, 95, 26, 20, 19, 2.6)); M.trunk = std(0x54432f, { roughness: 1 });
  M.grass = lm(canvasTex(256, 256, (g) => { for (let i = 0; i < 80; i++) { const c = Math.random() + Math.random() - 1, x = 128 + c * 92, h = rnd(70, 245) * (1 - Math.abs(c) * 0.55), b = c * 40 + rnd(-26, 26), w = rnd(1.8, 3.8); g.fillStyle = `hsl(${rnd(44, 78)},${rnd(30, 48)}%,${rnd(19, 37)}%)`; g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x + b * 0.3, 256 - h * 0.6, x + b, 256 - h); g.quadraticCurveTo(x + b * 0.3 + w, 256 - h * 0.55, x + w, 256); g.fill(); } }));
  M.grass.map.wrapS = M.grass.map.wrapT = THREE.ClampToEdgeWrapping;
}
