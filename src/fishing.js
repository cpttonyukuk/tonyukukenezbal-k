// Balık tutma: güç ayarlı atış, vuruş, dirençli mücadele, balığı kaldırıp gösterme, kova.
import * as THREE from 'three';
import { makeFish, fishImage } from './fish3d.js';
import { RODS, BAITS, makeBait, gearIcons } from './gear.js';
import { createSplash } from './splash.js';

const K_DONE = 'enez-balik-caught', K_KOVA = 'enez-balik-kova', K_REC = 'enez-balik-rekor', K_GEAR = 'enez-balik-takim';
const HOOK_WINDOW = 1.5; // vuruşta basmak için süre (sn)
const CHARGE_T = 1.25; // gücün dolma süresi
// Boy (cm), kilo katsayısı (g = k·boy³), güç (0-1)
const BODY = { levrek: [28, 74, 0.0104, 0.8], cipura: [22, 48, 0.0148, 0.62], kefal: [27, 58, 0.0096, 0.45] };
const clamp = (v, a, b) => Math.min(Math.max(v, a), b), rnd = (a, b) => a + Math.random() * (b - a);
const kilo = (g) => (g >= 1000 ? `${(g / 1000).toFixed(2).replace('.', ',')} kg` : `${Math.round(g / 10) * 10} g`);
const KOVA_SVG = '<svg viewBox="0 0 64 64" width="46" height="46"><path d="M12 22C12 6 52 6 52 22" fill="none" stroke="#cfd6da" stroke-width="3"/><path d="M9 23h46l-6 35a4 4 0 0 1-4 3H19a4 4 0 0 1-4-3z" fill="#2f6fa5"/><path d="M9 23h46l-1.200 7H10.200z" fill="#3f86c0"/><ellipse cx="32" cy="23" rx="23" ry="6" fill="#173a57"/><path d="M20 23c3-9 7-12 11-14-1 5 0 9 1 14z" fill="#b9c6cc"/><path d="M36 23c0-7 4-10 9-11-2 4-2 7-1 11z" fill="#93a5ad"/></svg>';

export function initFishing({ sound, scene, world, fishData, locations, getLocation, player, unlock, setHud }) {
  const fish = fishData.fish, byId = Object.fromEntries(fish.map((f) => [f.id, f])), ps = player.state, coarse = matchMedia('(pointer: coarse)').matches;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* depolama yok */ } };
  const caught = load(K_DONE, {}), rec = load(K_REC, {}); let kova = load(K_KOVA, []); if (!Array.isArray(kova)) kova = []; kova = kova.filter((b) => b && byId[b.id]);
  const gear = { rig: 'hafif-olta', bait: 'yapay-yem-kucuk', ...load(K_GEAR, {}) }; if (!RODS[gear.rig]) gear.rig = 'hafif-olta'; if (!BAITS[gear.bait]) gear.bait = 'yapay-yem-kucuk';
  const icons = gearIcons(), fx = createSplash(scene), V = () => new THREE.Vector3();

  // idle | charging | casting | waiting | biting | fight | landing | show | stow
  let state = 'idle', T = 0, since = 0, power = 0, flight = null, cand = [], nib = [], biteAt = 0, F = null, holding = false, toastT = 0, hintT = 0, stow = null;
  const go = (s) => { state = s; since = T; body.dataset.durum = s; hints(); };

  // ---- sahne parçaları
  const float = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xe23a2a, roughness: 0.35 }), white = new THREE.MeshStandardMaterial({ color: 0xf4f4ee, roughness: 0.4 });
  { const a = new THREE.Mesh(new THREE.SphereGeometry(0.05, 18, 10, 0, 6.3, 0, 1.57), red), b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 18, 10, 0, 6.3, 1.57, 1.57), white), c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6), red); c.position.y = 0.09; float.add(a, b, c); float.traverse((o) => { o.castShadow = true; }); scene.add(float); }
  let bait = makeBait(gear.bait); scene.add(bait);
  const N = 24, lp = new Float32Array(N * 3), lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf2f7f7, transparent: true, opacity: 0.7 })); line.frustumCulled = false; scene.add(line);
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.userData.cards = true; mark.visible = false; scene.add(mark);
  // yerdeki kova
  const pail = new THREE.Group(), pin = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0x2c6ea6, roughness: 0.45, side: THREE.DoubleSide }), w = new THREE.Mesh(new THREE.CircleGeometry(0.128, 28), new THREE.MeshStandardMaterial({ color: 0x1d4256, roughness: 0.08, metalness: 0.1 })); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, 0.29, 28, 1, true), m), r = new THREE.Mesh(new THREE.TorusGeometry(0.151, 0.006, 8, 32), m), h = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.004, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0xb8bec2, roughness: 0.35, metalness: 0.8 })); b.position.y = 0.145; r.position.y = 0.29; r.rotation.x = Math.PI / 2; h.position.y = 0.285; h.rotation.x = 0.95; w.rotation.x = -Math.PI / 2; w.position.y = 0.22; pail.add(b, r, h, w, pin); pail.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); pail.visible = false; scene.add(pail); }
  function fillPail() { while (pin.children.length) pin.children[0].removeFromParent(); kova.slice(-4).forEach((b, i) => { const f = makeFish(b.id), l = Math.min(b.cm / 100, 0.42); f.group.scale.setScalar(l); f.group.rotation.set(0, i * 1.7 + 0.4, -Math.PI / 2 + 0.22 * (i % 2 ? 1 : -1)); f.group.position.set(Math.cos(i * 1.9) * 0.045, 0.2 + l * 0.12, Math.sin(i * 1.9) * 0.045); pin.add(f.group); }); }
  function putPail() { const f = player.getForward(), r = new THREE.Vector3(-f.z, 0, f.x), p = player.getPosition(); for (const [a, b] of [[0.62, 0.15], [-0.62, 0.15], [0.55, -0.45], [-0.55, -0.45], [0, -0.7]]) { const x = p.x + r.x * a + f.x * b, z = p.z + r.z * a + f.z * b; if (!world.isWater(x, z) && !world.blocked(x, z) && Math.abs(world.height(x, z) - ps.y) < 0.3) { pail.position.set(x, world.height(x, z), z); pail.visible = true; return; } } }

  // ---- arayüz
  const body = document.body, el = (id, html = '', p = body) => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; p.appendChild(d); return d; };
  const prog = el('ilerleme'), toast = el('mesaj'), help = el('yardim'), bucket = el('kova', `${KOVA_SVG}<b>0</b>`), chips = el('takim'), pw = el('guc', '<i></i><span></span>'), fg = el('mucadele', '<div class="ad"></div><div class="ger"><i></i></div><div class="alt"><span class="me"></span><span class="yo"></span></div>'), card = el('kart'), bag = el('canta');
  const act = document.createElement('button'), mod = document.createElement('button'), run = document.createElement('button'), bg = document.createElement('button'); act.id = 'b-ana'; mod.id = 'b-mod'; run.id = 'b-kos'; bg.id = 'b-canta'; run.textContent = 'Koş'; bg.textContent = 'Çanta'; const pad = el('tuslar'); pad.append(act, mod, run, bg);
  const say = (t, s = 2.6) => { toast.textContent = t; toast.className = t ? 'ac' : ''; toastT = T + s; };
  const fishHere = (l) => (l ? fish.filter((f) => f.locations.includes(l.id)) : []);
  const k = (t) => `<kbd>${t}</kbd>`;
  function hints() {
    const m = ps.mode, H = !m ? [['F', 'Oltayı çıkar'], ['WASD', 'Yürü'], ['Shift', 'Koş'], ['Tab', 'Çanta']] : { idle: [['Sol tık basılı', 'Olta at'], ['1-3', 'Olta'], ['Q', 'Yem'], ['F', 'Oltayı kaldır'], ['Tab', 'Çanta']], charging: [['Bırak', 'At'], ['Sağ tık', 'Vazgeç']], waiting: [['Sol tık basılı', 'Misinayı sar'], ['Sağ tık', 'Topla']], biting: [['Sol tık / Boşluk', 'Vur!']], fight: [['Sol tık / Boşluk', 'Arka arkaya bas, çek']], show: [['Sol tık', 'Kovaya koy'], ['Sağ tık', 'Suya bırak']] }[state] || [];
    help.innerHTML = player.ui.free && !player.ui.panel ? `<span>${k('Tıkla')} Oyuna dön</span>` : H.map(([a, b]) => `<span>${k(a)} ${b}</span>`).join('');
    act.textContent = { idle: 'At', charging: 'Bırak', casting: '…', waiting: 'Sar', biting: 'VUR!', fight: 'ÇEK', landing: '…', show: 'Kovaya', stow: '…' }[state]; act.style.display = m ? '' : 'none';
    mod.textContent = !m ? 'Olta çıkar' : state === 'show' ? 'Suya bırak' : state === 'idle' ? 'Oltayı kaldır' : 'Topla'; body.classList.toggle('olta', m);
  }
  function hud() {
    const l = getLocation(), here = fishHere(l), done = (l && caught[l.id]) || [];
    prog.innerHTML = l && here.length ? here.map((f) => `<span class="${done.includes(f.id) ? 'ok' : ''}">${done.includes(f.id) ? '✔ ' : ''}${f.name}</span>`).join('') : '';
    bucket.querySelector('b').textContent = kova.length;
    chips.innerHTML = `<div><img src="${icons[gear.rig]}" alt=""><small>${RODS[gear.rig].name}</small></div><div><img src="${icons[gear.bait]}" alt=""><small>${BAITS[gear.bait].name}</small></div>`;
  }
  function openBag(v) { player.ui.panel = v; bag.className = v ? 'ac' : ''; if (v) { player.unlock(); drawBag(); } else if (!coarse) player.lock(); hints(); }
  const locs = document.getElementById('locs');
  function drawBag() {
    const l = getLocation(), here = fishHere(l), likes = (q) => here.filter(q).map((f) => f.name).join(', '), tile = (t, id, n, sub, on) => `<button data-${t}="${id}" class="${on ? 'sec' : ''}"><img src="${icons[id]}" alt=""><b>${n}</b><small>${sub}</small></button>`;
    const G = {}; kova.forEach((b, i) => { (G[b.id] = G[b.id] || []).push([b, i]); });
    bag.innerHTML = `<div class="ic"><button class="kapa" data-kapa="1">Kapat</button><h3>Oltalar</h3><div class="iz">${Object.entries(RODS).map(([id, r]) => tile('rig', id, r.name, likes((f) => f.rig === id) || r.info, gear.rig === id)).join('')}</div><h3>Yemler</h3><div class="iz">${Object.entries(BAITS).map(([id, b]) => tile('bait', id, b.name, likes((f) => f.baits.includes(id)) || '—', gear.bait === id)).join('')}</div><h3>Kova (${kova.length})</h3><div class="iz bal">${kova.length ? Object.entries(G).map(([id, a]) => `<div class="tur"><img src="${fishImage(id)}" alt=""><b>${byId[id].name} × ${a.length}</b><small>En büyüğü ${Math.max(...a.map(([b]) => b.cm))} cm</small><button data-birak="${a[0][1]}">Birini suya bırak</button></div>`).join('') + '<button class="hep" data-hepsi="1">Hepsini suya bırak</button>' : '<small>Kova boş. Tuttuğun balıklar burada birikir.</small>'}</div><h3>Konumlar</h3><div class="yer"></div></div>`;
    if (locs) bag.querySelector('.yer').append(locs);
  }
  bag.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (e.target === bag) return openBag(false); if (!b) return; const d = b.dataset;
    if (d.kapa) openBag(false); else if (d.rig) { setGear({ rig: d.rig }); drawBag(); } else if (d.bait) { setGear({ bait: d.bait }); drawBag(); } else if (d.birak !== undefined) { kova.splice(+d.birak, 1); keep(); drawBag(); } else if (d.hepsi) { kova = []; keep(); drawBag(); } else if (b.closest('#locs')) openBag(false);
  });
  const keep = () => { save(K_KOVA, kova); fillPail(); hud(); };
  function setGear(o) { if (state !== 'idle') { say('Önce misinayı topla.'); return; } Object.assign(gear, o); save(K_GEAR, gear); if (o.rig) player.setRod(RODS[gear.rig].look); if (o.bait) { bait.removeFromParent(); bait = makeBait(gear.bait); scene.add(bait); } hud(); chips.classList.remove('vur'); void chips.offsetWidth; chips.classList.add('vur'); }

  // ---- oyun akışı
  function calm(msg) { if (F) { F.m.dispose(); F = null; } flight = null; mark.visible = false; holding = false; player.calm(); card.className = ''; go('idle'); if (msg) say(msg); }
  function setMode(v) { if (state !== 'idle') calm(); player.setMode(v); hints(); if (!v) pail.visible = false; }
  const target = () => { const d = 6 + 30 * RODS[gear.rig].power * power ** 1.15, a = player.getAim(), p = player.getPosition(); return { x: p.x + a.x * d, z: p.z + a.z * d, d }; };
  function press() {
    if (player.ui.panel) return; holding = true;
    if (!ps.mode) return;
    if (state === 'idle') { power = 0; player.windup(); ps.fishing = false; go('charging'); }
    else if (state === 'biting') strike();
    else if (state === 'fight') pull();
    else if (state === 'show' && T - since > 0.7) finish(true);
  }
  function release() {
    holding = false; if (state !== 'charging') return;
    const to = target(), wait = player.cast(); setTimeout(() => sound.whoosh(), Math.max(0, wait - 0.15) * 1000); ps.fishing = true; mark.visible = false;
    flight = { t0: T + wait, T: 0.5 + to.d / 30, from: null, to, h: 1.2 + to.d * 0.13 }; go('casting');
  }
  function back() { if (state === 'charging' || state === 'waiting' || state === 'biting') calm('Misina toplandı.'); else if (state === 'fight') calm('Balığı saldın.'); else if (state === 'show' && T - since > 0.7) finish(false); }
  function landed() {
    const { x, z } = flight.to; flight = null;
    if (!world.isWater(x, z)) return calm('Suya düşmedi. Denize doğru at.');
    fx.burst(x, z, 0.55); sound.splash(0.5); ps.target = float.position; go('waiting');
    cand = fishHere(getLocation()).filter((f) => f.rig === gear.rig && f.baits.includes(gear.bait)); biteAt = cand.length ? T + rnd(4, 9) : Infinity;
    nib = cand.length ? [rnd(1.2, 2.6), rnd(0.5, 1)].map((d) => biteAt - d) : []; hintT = T + 8;
    say(getLocation() ? 'Olta suda. Şamandırayı izle.' : 'Burada kayıtlı balık yok. Açık bir konuma git.');
  }
  function strike() {
    const f = cand[(Math.random() * cand.length) | 0], [a, b, c, str] = BODY[f.id], cm = Math.round(a + (b - a) * Math.random() ** 1.9), g = c * cm ** 3, big = (cm - a) / (b - a), p = player.getPosition();
    const m = makeFish(f.id); m.group.scale.setScalar(cm / 100); scene.add(m.group);
    F = { f, cm, g, m, p: clamp(str * (0.72 + 0.55 * big), 0.3, 1.1), D: Math.max(5, Math.hypot(float.position.x - p.x, float.position.z - p.z)), E: 1, T: 0.3, run: 1, runT: 0.7, vel: 0, a: Math.atan2(float.position.x - p.x, float.position.z - p.z), av: 0.2, over: 0, idle: 0, jump: -1, last: false, pos: float.position.clone(), face: V(), n: 0 };
    F.a0 = F.a; F.step = 0.65 + F.D * 0.028; ps.bite = false; ps.fight = true; ps.target = F.pos; fx.burst(F.pos.x, F.pos.z, 0.8); fg.querySelector('.ad').textContent = 'Balık oltada!'; toast.className = ''; go('fight');
  }
  function pull() { F.n += 1; F.idle = 0; ps.pump = Math.min(1, ps.pump + 0.75); F.vel += F.step * (F.run ? 0.35 : 1) * (1.15 - 0.4 * F.p) * 4; F.T += (0.085 + 0.055 * F.p) * (F.run ? 1.9 : 1); F.E = Math.max(0, F.E - (F.run ? 0.02 : 0.036) / (0.45 + F.p)); }
  function fight(dt) {
    const p = player.getPosition();
    F.runT -= dt; if (F.runT <= 0) { F.run = F.run ? 0 : Math.random() < 0.35 + F.E * 0.65 ? 1 : 0; F.runT = F.run ? rnd(0.8, 1.6) * (0.6 + 0.6 * F.E) : rnd(1.1, 2); if (F.run) { F.av = rnd(0.12, 0.3) * (Math.random() < 0.5 ? -1 : 1); fx.burst(F.pos.x, F.pos.z, 0.7); sound.splash(0.8); if (Math.random() < 0.7) F.jump = 0; } }
    if (!F.last && F.D < 7 && F.E > 0.12) { F.last = true; F.run = 1; F.runT = 1.2; F.jump = 0; say('Son bir hamle yaptı!', 1.6); }
    const out = F.run ? (1.4 + 2.4 * F.p) * (0.35 + 0.65 * F.E) : 0.12; F.vel *= Math.exp(-4 * dt); F.D = Math.min(F.D + (out - F.vel) * dt, 55);
    F.T += ((F.run ? 0.42 + 0.22 * F.p : 0.16) - F.T) * (1 - Math.exp(-1.7 * dt)); F.idle += dt; F.over = F.T > 1 ? F.over + dt : 0;
    if (F.idle > 3.5) F.E = Math.min(1, F.E + dt * 0.08);
    F.a += F.av * dt * (F.run ? 1.3 : 0.45); if (Math.abs(F.a - F.a0) > 0.5) F.av = -Math.sign(F.a - F.a0) * Math.abs(F.av);
    const nx = p.x + Math.sin(F.a) * F.D, nz = p.z + Math.cos(F.a) * F.D; let y = (F.run ? 0.01 : -0.03) + 0.03 * Math.sin(T * 5);
    if (F.jump >= 0) { F.jump += dt / 0.75; if (F.jump >= 1) { F.jump = -1; fx.burst(nx, nz, 1); sound.splash(1); } else y = 0.9 * F.p ** 0.5 * 4 * F.jump * (1 - F.jump); }
    const mv = V().set(nx - F.pos.x, (y - F.pos.y) * 0.8, nz - F.pos.z); F.pos.set(nx, y, nz); if (world.isWater(nx, nz) === false && F.D > 4) F.D -= dt * 2;
    const away = V().set(Math.sin(F.a), 0, Math.cos(F.a)).multiplyScalar(F.run ? 1 : -1).addScaledVector(mv, 0.4 / Math.max(dt, 1e-3)); F.face.lerp(away.normalize(), 1 - Math.exp(-7 * dt));
    orient(F.m.group, F.face, V().set(0, 1, 0)); F.m.group.position.copy(F.pos).addScaledVector(F.face, -0.4 * F.cm / 100 * (F.run ? 0 : 1)); F.m.group.scale.setScalar((F.cm / 100) * (1 + 0.4 * clamp((F.D - 4) / 8, 0, 1))); F.m.swim(T * (F.run ? 24 : 13), F.run ? 0.2 : 0.12);
    if (Math.random() < dt * (F.run ? 7 : 2.2)) fx.ring(nx + rnd(-0.2, 0.2), nz + rnd(-0.2, 0.2), rnd(0.5, 1)); if (F.run && Math.random() < dt * 5) fx.burst(nx + rnd(-0.3, 0.3), nz + rnd(-0.3, 0.3), 0.45);
    ps.tension = clamp(F.T, 0, 1); ps.reel = clamp(F.vel / 5, 0, 1.3);
    fg.className = `ac${F.run ? ' kac' : ''}`; const bar = fg.querySelector('.ger i'); bar.style.width = `${clamp(F.T, 0, 1) * 100}%`; bar.style.background = F.T > 0.8 ? '#e5432f' : F.T > 0.55 ? '#efb02e' : '#4fbf67'; fg.querySelector('.me').textContent = `${F.D.toFixed(0)} m`; fg.querySelector('.yo').textContent = F.T > 0.8 ? 'Misina kopacak, bekle!' : F.run ? 'Kaçıyor, zorlama!' : coarse ? 'Çek! Arka arkaya bas' : 'Çek! Arka arkaya tıkla';
    if (F.over > 0.45) { sound.snap(); fx.burst(nx, nz, 0.9); return calm('Misina koptu! Balık kaçarken fazla zorladın.'); }
    if (F.idle > 7) return calm('Misina boşaldı, balık kurtuldu.');
    if (F.D < 4.2) { F.from = F.m.group.position.clone(); F.q0 = F.m.group.quaternion.clone(); fx.burst(nx, nz, 1.1); sound.splash(1); fg.className = ''; ps.fight = false; ps.lift = true; ps.reel = 0.5; go('landing'); }
  }
  const mx = new THREE.Matrix4(); function orient(o, x, up) { const z = V().crossVectors(x, up); if (z.lengthSq() < 1e-5) z.set(0, 0, 1); z.normalize(); const y = V().crossVectors(z, x).normalize(); mx.makeBasis(V().copy(x).normalize(), y, z); o.quaternion.setFromRotationMatrix(mx); }
  function hang(dt, k) { // balık elde/misinada asılı: burun yukarı, yanı kameraya
    const f = player.getForward(), L = F.cm / 100, h = player.holdPoint(), wr = Math.max(0, Math.sin(T * 0.9)) ** 6, sw = Math.sin(T * 2.1) * 0.05 + Math.sin(T * 19) * 0.07 * wr;
    const up = V().set(f.z * sw, 1, -f.x * sw).normalize(), z = V().copy(f).addScaledVector(up, -f.dot(up)).normalize(), y = V().crossVectors(z, up); mx.makeBasis(up, y, z); const q = new THREE.Quaternion().setFromRotationMatrix(mx), pos = h.clone().addScaledVector(up, -L * 0.5 - 0.02);
    if (k < 1) { const e = k * k * (3 - 2 * k); F.m.group.position.lerpVectors(F.from, pos, e); F.m.group.position.y += Math.sin(e * Math.PI) * 1.1; F.m.group.position.x -= f.z * Math.sin(e * Math.PI) * 1.1; F.m.group.position.z += f.x * Math.sin(e * Math.PI) * 1.1; F.m.group.quaternion.slerpQuaternions(F.q0, q, Math.min(1, e * 1.5)); } else { F.m.group.position.copy(pos); F.m.group.quaternion.copy(q); }
    F.m.swim(T * (k < 1 ? 22 : 17), k < 1 ? 0.22 : 0.04 + 0.2 * wr);
  }
  function showCard() {
    const l = getLocation(), first = l && !(caught[l.id] || []).includes(F.f.id), best = !rec[F.f.id] || F.cm > rec[F.f.id].cm; if (best) { rec[F.f.id] = { cm: F.cm, g: Math.round(F.g) }; save(K_REC, rec); }
    card.innerHTML = `<img src="${fishImage(F.f.id)}" alt="${F.f.name}"><div><h2>${F.f.name}</h2><p>${F.cm} cm · ${kilo(F.g)}</p>${first ? '<em>Yeni tür</em>' : ''}${best ? '<em>En büyük balığın</em>' : ''}<small>${F.f.notes}</small></div>`; card.className = 'ac'; ps.lift = false; ps.reel = 0; ps.show = true; go('show');
    if (l) { caught[l.id] = [...new Set([...(caught[l.id] || []), F.f.id])]; save(K_DONE, caught); F.loc = l; hud(); }
  }
  function finish(keepIt) {
    card.className = ''; const f = player.getForward(), p = player.getPosition(); if (keepIt && !pail.visible) putPail();
    let to = pail.position.clone().add(V().set(0, 0.25, 0)); if (!keepIt) { let d = 1.2; while (d < 9 && !world.isWater(p.x + f.x * d, p.z + f.z * d)) d += 0.3; to = V().set(p.x + f.x * (d + 0.8), -0.1, p.z + f.z * (d + 0.8)); }
    stow = { keepIt, from: F.m.group.position.clone(), to, T: keepIt ? 0.6 : 0.85 }; ps.show = false; go('stow');
  }
  function stowed() {
    const { f, cm, g, loc } = F, kp = stow.keepIt; if (!kp) fx.burst(stow.to.x, stow.to.z, 1); sound.splash(kp ? 0.35 : 0.9);
    if (kp) { kova.push({ id: f.id, cm, g: Math.round(g) }); bucket.classList.remove('vur'); void bucket.offsetWidth; bucket.classList.add('vur'); }
    stow = null; calm(kp ? `${f.name} kovada.` : `${f.name} suya döndü.`); keep(); if (loc) checkDone(loc);
  }
  function checkDone(loc) {
    const here = fishHere(loc), done = caught[loc.id] || []; if (!here.length || !here.every((f) => done.includes(f.id))) return;
    const next = [...locations].sort((a, b) => a.order - b.order).find((l) => l.order === loc.order + 1); if (next && !checkDone[loc.id]) { checkDone[loc.id] = 1; if (unlock(next.id)) { say(`${loc.name} tamam! Yeni konum açıldı: ${next.name}`, 6); setHud(`${loc.name} tamamlandı`); } }
  }

  function update(dt) {
    T += dt; fx.update(dt); if (toastT && T > toastT) { toastT = 0; toast.className = ''; }
    const tip = player.getRodTip(V()), hand = ps.hold > 0.85, end = float.position; let sag = 0, showLine = hand, drop = 0.42;
    if (state === 'charging') { const q = (T - since) / CHARGE_T, w = q % 2; power = w > 1 ? 2 - w : w; const g = target(), ok = world.isWater(g.x, g.z); mark.visible = true; mark.position.set(g.x, ok ? 0.06 : world.height(g.x, g.z) + 0.05, g.z); mark.scale.setScalar(0.55 + 0.06 * Math.sin(T * 6) + g.d * 0.012); mark.material.color.set(ok ? 0xffffff : 0xff5a45); pw.className = 'ac'; pw.firstChild.style.width = `${power * 100}%`; pw.lastChild.textContent = `${g.d.toFixed(0)} m`; } else pw.className = '';
    if (state === 'idle' || state === 'charging' || (state === 'casting' && T < flight.t0) || state === 'stow') { const w = V().copy(tip); w.y -= 0.5; if (end.distanceTo(w) > 3) end.copy(w); else { end.lerp(w, 1 - Math.exp(-11 * dt)); const d = V().subVectors(end, tip); if (d.length() > 0.62) end.copy(tip).add(d.setLength(0.62)); } float.rotation.set(0, 0, 0); }
    else if (state === 'casting') { const c = (T - flight.t0) / flight.T, a = flight.from || (flight.from = end.clone()), u = Math.min(c, 1); end.set(a.x + (flight.to.x - a.x) * u, a.y + (0.03 - a.y) * u + flight.h * 4 * u * (1 - u), a.z + (flight.to.z - a.z) * u); float.rotation.x += dt * 5; sag = 0.1 * u; if (c >= 1) landed(); }
    else if (state === 'waiting' || state === 'biting') {
      float.rotation.set(Math.sin(T * 1.3) * 0.12, 0, Math.cos(T * 1.7) * 0.12); let y = 0.012 + Math.sin(T * 2) * 0.012; sag = 0.1; drop = 0; ps.reel = 0;
      if (state === 'waiting') {
        if (nib.length && T > nib[0]) { nib.shift(); fx.ring(end.x, end.z, 0.6, 1); since = T; float.dip = 1; } float.dip = Math.max(0, (float.dip || 0) - dt * 3.2); y -= Math.sin(float.dip * Math.PI) * 0.06;
        if (holding && T - since > 0.25) { const p = player.getPosition(), d = Math.hypot(end.x - p.x, end.z - p.z); ps.reel = 0.55; sag = 0.02; end.x += ((p.x - end.x) / d) * dt * 3; end.z += ((p.z - end.z) / d) * dt * 3; if (Math.random() < dt * 4) fx.ring(end.x, end.z, 0.4, 0.8); if (d < 4 || !world.isWater(end.x, end.z)) return calm('Misina toplandı.'); }
        if (T > hintT) { hintT = Infinity; if (!cand.length && getLocation()) say(coarse ? 'Bu takıma vuran yok. Çantadan yem ya da olta değiştir.' : 'Bu takıma vuran yok. Tab ile yem ya da olta değiştir.', 5); }
        if (T > biteAt) { ps.bite = true; fx.burst(end.x, end.z, 0.5); sound.splash(0.7); go('biting'); say(coarse ? 'Vurdu! Düğmeye bas!' : 'Vurdu! Tıkla ya da Boşluk’a bas!', HOOK_WINDOW); }
      } else { y = -0.16 + Math.sin(T * 17) * 0.05; sag = 0.03; if (Math.random() < dt * 8) fx.ring(end.x, end.z, 0.8, 0.9); if (T - since > HOOK_WINDOW) return calm('Geç kaldın, balık yemi alıp gitti.'); }
      end.y = y;
    } else if (state === 'fight') { fight(dt); if (state !== 'fight' && state !== 'landing') return; }
    if (state === 'landing') { const q = (T - since) / 1.25; hang(dt, Math.min(q, 0.9999)); if (Math.random() < dt * 14 && q < 0.6) fx.burst(F.m.group.position.x, F.m.group.position.z, 0.12); if (q >= 1) showCard(); }
    else if (state === 'show') { hang(dt, 1); if (T - since > 9) finish(true); }
    else if (state === 'stow') { const q = Math.min(1, (T - since) / stow.T), m = F.m.group; m.position.lerpVectors(stow.from, stow.to, q); m.position.y += Math.sin(q * Math.PI) * (stow.keepIt ? 0.25 : 0.9); m.rotateZ(dt * (stow.keepIt ? -2.5 : -4)); F.m.swim(T * 20, 0.2); if (q >= 1) stowed(); }
    // misina, şamandıra ve yem
    const inF = F && (state === 'fight' || state === 'landing' || state === 'show'), e = V(); if (inF) { F.m.group.updateMatrixWorld(true); e.set(0.49, 0, 0).applyMatrix4(F.m.group.matrixWorld); end.copy(e).lerp(tip, 0.16); } else e.copy(end);
    float.scale.setScalar(clamp(tip.distanceTo(end) / 13, 1, 2.6)); float.visible = hand && state !== 'show' && state !== 'landing'; bait.visible = hand && !inF && state !== 'waiting' && state !== 'biting'; bait.position.copy(end); bait.position.y -= 0.07; line.visible = showLine;
    if (inF) sag = state === 'fight' ? 0.05 * (1 - ps.tension) : 0; const d = tip.distanceTo(e) * sag, lo = Math.min(e.y, 0.03);
    for (let i = 0; i < N; i++) { const u = i / (N - 1); lp[i * 3] = tip.x + (e.x - tip.x) * u; lp[i * 3 + 1] = Math.max(tip.y + (e.y - tip.y) * u - d * 2 * u * (1 - u), lo); lp[i * 3 + 2] = tip.z + (e.z - tip.z) * u; } lg.attributes.position.needsUpdate = true;
    if (ps.mode && state === 'idle') { const p = player.getPosition(), far = Math.hypot(pail.position.x - p.x, pail.position.z - p.z); if (ps.v < 0.05 && ps.hold > 0.9 && (!pail.visible || far > 2.5)) putPail(); }
    if (state !== 'fight') fg.className = '';
  }

  // ---- girdi
  const cv = document.querySelector('canvas');
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') { if (state === 'biting' || state === 'fight') press(); return; }
    if (player.ui.panel) return; if (player.lock()) { hints(); return; } if (e.button === 0) press(); else if (e.button === 2) back();
  });
  window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 0) release(); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => { if (!player.locked() && state === 'charging') calm(); hints(); });
  const cyc = (o, c, n = 1) => { const a = Object.keys(o); return a[(a.indexOf(c) + n + a.length) % a.length]; };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'KeyB') { e.preventDefault(); if (!e.repeat) openBag(!player.ui.panel); return; }
    if (e.code === 'Escape' && player.ui.panel) { openBag(false); return; } if (player.ui.panel || e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    if (e.code === 'Space') { e.preventDefault(); press(); } else if (e.code === 'KeyF') { if (state === 'show') finish(true); else setMode(!ps.mode); } else if (e.code === 'KeyR') back(); else if (e.code === 'KeyQ') setGear({ bait: cyc(BAITS, gear.bait) }); else if (/^Digit[123]$/.test(e.code)) setGear({ rig: Object.keys(RODS)[+e.code[5] - 1] });
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') release(); });
  act.addEventListener('pointerdown', (e) => { e.preventDefault(); try { act.setPointerCapture(e.pointerId); } catch (_) { /* yok */ } press(); }); for (const n of ['pointerup', 'pointercancel']) act.addEventListener(n, release);
  mod.addEventListener('click', () => { if (state === 'idle') setMode(!ps.mode); else back(); }); run.addEventListener('click', () => { player.joy.run = !player.joy.run; run.classList.toggle('sec', player.joy.run); }); bg.addEventListener('click', () => openBag(true)); bucket.addEventListener('click', () => openBag(true)); chips.addEventListener('click', () => openBag(true));
  act.addEventListener('contextmenu', (e) => e.preventDefault());

  player.setRod(RODS[gear.rig].look); player.setMode(true); fillPail(); go('idle'); hud();
  return { update, isBusy: () => state !== 'idle', onLocationChange: hud, press, release, back, setMode, setGear, openBag, get: () => ({ state, power, F, kova, gear }), bite() { biteAt = T; } };
}
