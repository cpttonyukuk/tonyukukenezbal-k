// Balık tutma: olta atma, ısırık, kanca, çekme ve konum ilerlemesi.
// Kurallar data/fish.json'dan okunur. Tutulan türler tarayıcıda saklanır.

const PROGRESS_KEY = 'enez-balik-caught';
const CAST_DISTANCES = [16, 22, 12, 30, 40]; // karakterin baktığı yönde denize mesafe (m)
const BITE_WAIT = [3, 7]; // saniye
const HOOK_WINDOW = 1.2; // saniye
const REEL_TIME = 1.6; // saniye

const RIG_NAMES = {
  'hafif-olta': 'Hafif olta',
  'orta-olta': 'Orta olta',
  'yuzey-olta': 'Yüzey oltası',
};
const BAIT_NAMES = {
  'yapay-yem-kucuk': 'Küçük yapay yem',
  'canli-kucuk-balik': 'Canlı küçük balık',
  midye: 'Midye',
  karides: 'Karides',
  'ekmek-hamuru': 'Ekmek hamuru',
};

export function initFishing({ THREE, scene, world, fishData, locations, getLocation, player, unlock, setHud }) {
  const fish = fishData.fish;
  const rigs = [...new Set(fish.map((f) => f.rig))];
  const baits = [...new Set(fish.flatMap((f) => f.baits))];

  const caught = loadCaught();
  let state = 'idle'; // idle | casting | waiting | biting | reeling
  let flight = null; // atıştaki şamandıranın uçuşu
  let fishT = 0;
  let biteAt = 0;
  let deadline = 0;
  let candidates = [];
  let pendingPick = null;
  let bobber = null;
  let line = null;
  const LINE_N = 20;
  const linePos = new Float32Array(LINE_N * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));

  // Panel
  const panel = document.createElement('div');
  panel.id = 'fish-panel';
  panel.innerHTML = `
    <label>Olta <select id="fp-rig"></select></label>
    <label>Yem <select id="fp-bait"></select></label>
    <button id="fp-cast">Olta at</button>
    <div id="fp-status"></div>
    <div id="fp-progress"></div>`;
  document.body.appendChild(panel);
  const rigSel = panel.querySelector('#fp-rig');
  const baitSel = panel.querySelector('#fp-bait');
  const castBtn = panel.querySelector('#fp-cast');
  const statusEl = panel.querySelector('#fp-status');
  const progressEl = panel.querySelector('#fp-progress');
  rigs.forEach((r) => rigSel.add(new Option(RIG_NAMES[r] || r, r)));
  baits.forEach((b) => baitSel.add(new Option(BAIT_NAMES[b] || b, b)));

  const status = (text) => { statusEl.textContent = text; };

  const isWater = (x, z) => world.isWater(x, z);

  const fishHere = (loc) => fish.filter((f) => f.locations.includes(loc.id));

  function renderProgress() {
    const loc = getLocation();
    if (!loc) {
      progressEl.innerHTML = '';
      return;
    }
    const here = fishHere(loc);
    const done = caught[loc.id] || [];
    const names = here.map((f) => `${done.includes(f.id) ? '✔' : '•'} ${f.name}`).join('<br>');
    progressEl.innerHTML = `<b>${loc.name}</b>: ${done.length}/${here.length} tür<br>${names}`;
  }

  function loadCaught() {
    try {
      return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    } catch (_) {
      return {};
    }
  }

  function saveCaught() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(caught));
    } catch (_) {
      // depolama yoksa ilerleme oturum boyunca kalır
    }
  }

  function removeGear() {
    flight = null;
    if (bobber) {
      scene.remove(bobber);
      bobber.geometry.dispose();
      bobber.material.dispose();
      bobber = null;
    }
    if (line) {
      scene.remove(line);
      line.material.dispose();
      line = null;
    }
  }

  function reset() {
    removeGear();
    state = 'idle';
    candidates = [];
    pendingPick = null;
    player.setFishing(false);
    player.setBite(false);
    player.setReeling(false);
    castBtn.textContent = 'Olta at';
  }

  function cancel(msg) {
    reset();
    status(msg || 'İptal edildi.');
  }

  function cast() {
    if (state !== 'idle') return;
    const loc = getLocation();
    if (!loc) {
      status('Balık tutmak için bir konuma yaklaş.');
      return;
    }
    const rig = rigSel.value;
    const bait = baitSel.value;
    candidates = fishHere(loc).filter((f) => f.rig === rig && f.baits.includes(bait));
    if (candidates.length === 0) {
      status('Bu yem ve olta ile bu konumda balık yok. Başka bir kombinasyon dene.');
      return;
    }

    // Karakterin baktığı yönde ilk suya düşen nokta
    const pos = player.getPosition();
    const fwd = player.getForward();
    let point = null;
    for (const d of CAST_DISTANCES) {
      const x = pos.x + fwd.x * d;
      const z = pos.z + fwd.z * d;
      if (isWater(x, z)) {
        point = { x, z };
        break;
      }
    }
    if (!point) {
      status('Önündeki su yok. Denize doğru dön.');
      return;
    }

    bobber = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    player.getRodTip(bobber.position);
    scene.add(bobber);
    line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xeef4f4, transparent: true, opacity: 0.65 }));
    line.frustumCulled = false;
    scene.add(line);

    player.setFishing(true);
    const wait = player.cast();
    const dist = Math.hypot(point.x - pos.x, point.z - pos.z);
    flight = { t0: fishT + wait, T: 0.55 + dist / 32, from: null, to: point, h: 1.5 + dist * 0.12 };
    state = 'casting';
    castBtn.textContent = 'Atılıyor…';
    status('Olta atılıyor…');
  }

  function landed() {
    flight = null;
    state = 'waiting';
    biteAt = fishT + BITE_WAIT[0] + Math.random() * (BITE_WAIT[1] - BITE_WAIT[0]);
    castBtn.textContent = 'İptal';
    status('Olta suda, bekleniyor…');
  }

  function bite() {
    state = 'biting';
    player.setBite(true);
    deadline = fishT + HOOK_WINDOW;
    status('Balık vurdu! Tıkla veya Boşluk’a bas.');
  }

  function hook() {
    if (state !== 'biting') return;
    pendingPick = candidates[Math.floor(Math.random() * candidates.length)];
    state = 'reeling';
    player.setBite(false);
    player.setReeling(true);
    deadline = fishT + REEL_TIME;
    status('Çekiliyor…');
  }

  function finish() {
    const pick = pendingPick;
    const loc = getLocation();
    reset();
    if (pick && loc) {
      caught[loc.id] = [...new Set([...(caught[loc.id] || []), pick.id])];
      saveCaught();
      status(`Tuttun: ${pick.name}!`);
      renderProgress();
      checkLocationDone(loc);
    } else {
      renderProgress();
    }
  }

  function checkLocationDone(loc) {
    const here = fishHere(loc);
    const done = caught[loc.id] || [];
    if (here.every((f) => done.includes(f.id))) {
      const sorted = [...locations].sort((a, b) => a.order - b.order);
      const next = sorted.find((l) => l.order === loc.order + 1);
      if (next) {
        unlock(next.id);
        status(`${loc.name} tamamlandı. Sıradaki konum açıldı: ${next.name}`);
        setHud(`${loc.name} tamamlandı`);
      } else {
        status(`${loc.name} tamamlandı. Tüm konumlar bitti.`);
      }
    }
  }

  // Her karede: zamanlayıcılar, şamandıra hareketi, olta çizgisi
  function update(dt) {
    fishT += dt;
    if (state === 'waiting' && fishT >= biteAt) bite();
    else if (state === 'biting' && fishT >= deadline) cancel('Balık kaçtı.');
    else if (state === 'reeling' && fishT >= deadline) finish();

    if (!bobber) return;
    const home = player.getPosition(), tip = player.getRodTip(new THREE.Vector3()), b = bobber.position;
    let sag = 0;
    if (state === 'casting') {
      const k = (fishT - flight.t0) / flight.T;
      if (k < 0) { b.copy(tip); b.y -= 0.35; } // yem kamışın ucunda sallanır
      else {
        if (!flight.from) flight.from = tip.clone();
        const c = Math.min(k, 1), a = flight.from;
        b.set(a.x + (flight.to.x - a.x) * c, a.y + (0.05 - a.y) * c + flight.h * 4 * c * (1 - c), a.z + (flight.to.z - a.z) * c);
        sag = 0.12 * c;
        if (k >= 1) landed();
      }
    } else {
      if (state === 'reeling') {
        b.x += (home.x - b.x) * dt * 2;
        b.z += (home.z - b.z) * dt * 2;
      }
      b.y = 0.05 + Math.sin(fishT * 2) * 0.05;
      if (state === 'biting') b.y -= 0.25 + Math.abs(Math.sin(fishT * 14)) * 0.15;
      sag = state === 'waiting' ? 0.1 : 0;
    }
    // misina: gerginliğe göre sarkar, suyun altına inmez
    const d = tip.distanceTo(b) * sag;
    for (let i = 0; i < LINE_N; i++) {
      const k = i / (LINE_N - 1);
      linePos[i * 3] = tip.x + (b.x - tip.x) * k;
      linePos[i * 3 + 1] = Math.max(tip.y + (b.y - tip.y) * k - d * 4 * k * (1 - k) * 0.5, Math.min(b.y, 0.03));
      linePos[i * 3 + 2] = tip.z + (b.z - tip.z) * k;
    }
    lineGeo.attributes.position.needsUpdate = true;
  }

  for (const el of [rigSel, baitSel]) el.addEventListener('change', () => el.blur()); // klavye oyunda kalsın
  castBtn.addEventListener('click', () => {
    castBtn.blur();
    if (state === 'idle') cast();
    else if (state === 'waiting') cancel('İptal edildi.');
    else if (state === 'biting') hook();
  });
  // Kamera sürüklemesi de ısırıkta kancaya sayılır
  renderer_dom().addEventListener('pointerdown', hook);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space') return;
    e.preventDefault();
    if (state === 'idle') cast();
    else if (state === 'waiting') cancel('İptal edildi.');
    else if (state === 'biting') hook();
  });

  renderProgress();
  return {
    update,
    isBusy: () => state !== 'idle',
    onLocationChange() {
      if (state === 'idle') status('');
      renderProgress();
    },
  };

  function renderer_dom() {
    return document.querySelector('canvas');
  }
}
