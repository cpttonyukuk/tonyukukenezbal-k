// Doğa sesleri: her konumun kendi ortamı, olta ve adım sesleri. İlk dokunuşta/tuşta başlar.
const SCENE = { // [dosya, seviye]; r: aralıklı çalan sesler
  'enez-limani': { loop: [['su', 0.75], ['liman', 0.4]], r: [['marti2', 0.3], ['marti', 0.22]] },
  'enez-altinkum': { loop: [['dalga', 0.8], ['cakil', 0.3]], r: [['marti2', 0.22]] },
  'meric-deltasi': { loop: [['saz', 0.4], ['kurbaga', 0.35], ['su', 0.2]], r: [['ibis', 0.25], ['saz2', 0.25]] },
  'enez-yarlar': { loop: [['orman', 0.65], ['dalga', 0.16]], r: [['bulbul', 0.3]] },
};
const FADE = 2.5;

export function createSound() {
  let ctx = null, master = null, on = true, cur = null, want = null, noise = null, timer = 0; const buf = {}, live = [], spots = {};
  try { on = localStorage.getItem('enez-balik-ses') !== '0'; } catch (_) { /* depolama yok */ }
  const load = (n) => (buf[n] = buf[n] || fetch(`assets/ses/${n}.mp3?v=${window.ENEZ_V || ''}`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)));
  const btn = document.createElement('button'); btn.id = 'ses'; document.body.appendChild(btn);
  const label = () => { btn.textContent = on ? 'Ses: Açık' : 'Ses: Kapalı'; };
  btn.addEventListener('click', () => { btn.blur(); on = !on; label(); try { localStorage.setItem('enez-balik-ses', on ? '1' : '0'); } catch (_) { /* depolama yok */ } if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.1); }); label();
  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; if (want) scene(want);
  }
  for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, start, true);
  document.addEventListener('visibilitychange', () => { if (ctx) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });
  // Eki duyulmayan döngü: her tekrar bir öncekinin üstüne yumuşakça biner
  function loop(name, vol, g) { const o = { g: ctx.createGain(), dead: false }; o.g.gain.value = g ? 0 : vol; o.g.connect(master); load(name).then((b) => { const play = (at, off) => { if (o.dead) return; const s = ctx.createBufferSource(), v = ctx.createGain(), L = b.duration - off; s.buffer = b; s.connect(v).connect(o.g); v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(1, at + FADE); v.gain.setValueAtTime(1, at + L - FADE); v.gain.linearRampToValueAtTime(0, at + L); s.start(at, off); s.stop(at + L); o.s = s; o.t = setTimeout(() => play(Math.max(ctx.currentTime, at + L - FADE), 0), Math.max(0, (at + L - FADE - ctx.currentTime - 0.6) * 1000)); }; play(ctx.currentTime + 0.05, Math.random() * b.duration * 0.4); }).catch(() => {}); return o; }
  const kill = (o) => { o.dead = true; clearTimeout(o.t); o.g.gain.setTargetAtTime(0, ctx.currentTime, 0.7); setTimeout(() => { try { o.s && o.s.stop(); } catch (_) { /* bitti */ } o.g.disconnect(); }, 4000); };
  function scene(id) { want = id; if (!ctx || cur === id) return; cur = id; while (live.length) kill(live.pop()); const S = SCENE[id]; if (!S) return; for (const [n, v] of S.loop) live.push(loop(n, v)); timer = 6; }
  function shot(name, vol, rate = 1, pan = 0) { if (!ctx) return; load(name).then((b) => { const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null, t = ctx.currentTime; s.buffer = b; s.playbackRate.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 1.2); s.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(master); } else g.connect(master); s.start(); }).catch(() => {}); }
  // Sentezlenen kısa sesler: süzülmüş gürültü
  function puff(f0, f1, q, len, vol, type = 'bandpass', delay = 0) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02); }
  let clk = 0, st = 0;
  return {
    scene, get id() { return cur; },
    splash(k = 1) { puff(1400, 380, 0.7, 0.35 + 0.35 * k, 0.32 * Math.min(1, k)); puff(4200, 1500, 0.6, 0.25 + 0.3 * k, 0.12 * Math.min(1, k), 'bandpass', 0.05); },
    whoosh() { puff(500, 2600, 1.6, 0.32, 0.22); },
    snap() { puff(3200, 900, 3, 0.09, 0.5); },
    // yere bağlı ses (kahve masası gibi): uzaklığa göre seviyesi update ile verilir
    spot(name, x, z, vol, near, far) { spots[name] = { x, z, vol, near, far, o: null }; },
    update(dt, p, v, reel) {
      if (!ctx || ctx.state !== 'running') return;
      timer -= dt; if (timer <= 0 && SCENE[cur]) { const r = SCENE[cur].r, [n, vol] = r[(Math.random() * r.length) | 0]; shot(n, vol * (0.6 + Math.random() * 0.5), 0.96 + Math.random() * 0.08, Math.random() * 1.4 - 0.7); timer = 32 + Math.random() * 30; }
      if (reel > 0.05) { clk -= dt * (10 + 26 * reel); if (clk <= 0) { clk = 1; puff(2900, 2500, 9, 0.022, 0.16); } }
      st += v * dt; if (st > (v > 3.5 ? 1.28 : 0.8)) { st = 0; puff(420, 150, 1, 0.09, 0.13, 'lowpass'); puff(2300, 1300, 1, 0.06, 0.03); }
      for (const [n, s] of Object.entries(spots)) { const d = Math.hypot(p.x - s.x, p.z - s.z), g = s.vol * Math.max(0, Math.min(1, (s.far - d) / (s.far - s.near))) ** 2; if (g > 0 && !s.o) s.o = loop(n, 0, true); if (s.o) { s.o.g.gain.setTargetAtTime(g, ctx.currentTime, 0.3); if (d > s.far * 2) { kill(s.o); s.o = null; } } }
    },
  };
}
