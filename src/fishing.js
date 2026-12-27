// Balık tutma mantığı: olta atma, ısırık bekleme, kanca atma, ilerleme.
// Kurallar data/fish.json'dan okunur. Tutulan türler tarayıcıda saklanır.

const PROGRESS_KEY = 'enez-balik-caught';
const SEA_LEVEL_MAX = 0.5; // bu yüksekliğin altı deniz kabul edilir
const BITE_WAIT = [3, 7]; // saniye
const HOOK_WINDOW = 1.2; // saniye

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

export function initFishing({ THREE, scene, renderer, toXZ, toLonLat, sample, fishData, locations, getLocation, unlock, setHud }) {
  const fish = fishData.fish;
  const rigs = [...new Set(fish.map((f) => f.rig))];
  const baits = [...new Set(fish.flatMap((f) => f.baits))];

  const caught = loadCaught();
  let state = 'idle'; // idle | waiting | biting | done
  let timer = null;
  let bobber = null;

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

  function status(text) {
    statusEl.textContent = text;
  }

  function currentLoc() {
    return getLocation();
  }

  function fishHere(loc) {
    return fish.filter((f) => f.locations.includes(loc.id));
  }

  function renderProgress() {
    const loc = currentLoc();
    if (!loc) return;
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

  // Olta noktası: konumun etrafında denize bakan bir nokta
  function findCastPoint(loc) {
    const [cx, cz] = toXZ(loc.lon, loc.lat);
    for (let i = 0; i < 80; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 180;
      const x = cx + Math.cos(ang) * dist;
      const z = cz + Math.sin(ang) * dist;
      const [lon, lat] = toLonLat(x, z);
      if (sample(lon, lat) <= SEA_LEVEL_MAX) return new THREE.Vector3(x, 1.5, z);
    }
    return null;
  }

  function removeBobber() {
    if (bobber) {
      scene.remove(bobber);
      bobber.geometry.dispose();
      bobber.material.dispose();
      bobber = null;
    }
  }

  function cast() {
    if (state !== 'idle') return;
    const loc = currentLoc();
    if (!loc) return;
    const rig = rigSel.value;
    const bait = baitSel.value;

    // Bu yem ve olta ile bu konumda ısıracak balık var mı?
    const candidates = fishHere(loc).filter((f) => f.rig === rig && f.baits.includes(bait));
    if (candidates.length === 0) {
      status('Bu yem ve olta ile bu konumda balık yok. Başka bir kombinasyon dene.');
      return;
    }

    const point = findCastPoint(loc);
    if (!point) {
      status('Denize doğru atılacak bir yer bulunamadı. Kıyıya biraz daha yaklaş.');
      return;
    }

    removeBobber();
    bobber = new THREE.Mesh(
      new THREE.SphereGeometry(4, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    bobber.position.copy(point);
    scene.add(bobber);

    state = 'waiting';
    castBtn.disabled = true;
    const wait = BITE_WAIT[0] + Math.random() * (BITE_WAIT[1] - BITE_WAIT[0]);
    status('Olta suda, bekleniyor…');
    timer = setTimeout(() => bite(candidates), wait * 1000);
  }

  function bite(candidates) {
    state = 'biting';
    status('Balık vurdu! Tıkla veya Boşluk’a bas.');
    timer = setTimeout(() => {
      if (state !== 'biting') return;
      finish(null);
      status('Balık kaçtı.');
    }, HOOK_WINDOW * 1000);
    biteCandidates = candidates;
  }

  let biteCandidates = [];

  function hook() {
    if (state !== 'biting') return;
    clearTimeout(timer);
    const pick = biteCandidates[Math.floor(Math.random() * biteCandidates.length)];
    finish(pick);
  }

  function finish(pick) {
    clearTimeout(timer);
    removeBobber();
    state = 'idle';
    castBtn.disabled = false;
    const loc = currentLoc();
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

  castBtn.addEventListener('click', cast);
  renderer.domElement.addEventListener('pointerdown', hook);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (state === 'biting') hook();
      else if (state === 'idle') cast();
    }
  });

  // Konum değişince ilerleme ve durum güncellenir
  renderProgress();
  return {
    onLocationChange() {
      if (state !== 'biting' && state !== 'waiting') {
        removeBobber();
        status('');
      }
      renderProgress();
    },
  };
}
