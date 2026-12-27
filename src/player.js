// Oyuncu karakteri: kutu ve silindirlerden oluşan model, yürüme, olta pozları,
// üçüncü şahıs kamera ve klavye/dokunmatik girdisi.

const WALK_SPEED = 6; // m/s
const TURN_SPEED = 10;
const WATER_BLOCK = 0.3; // bu yüksekliğin altı su: karakter giremez
const JOY_R = 50;

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createPlayer({ THREE, scene, camera, renderer, sample, toLonLat, start }) {
  const root = new THREE.Group();
  scene.add(root);

  const mat = {
    shirt: new THREE.MeshLambertMaterial({ color: 0x2563eb }),
    pants: new THREE.MeshLambertMaterial({ color: 0x1f2937 }),
    skin: new THREE.MeshLambertMaterial({ color: 0xd6a87c }),
    hat: new THREE.MeshLambertMaterial({ color: 0xa16207 }),
    rod: new THREE.MeshLambertMaterial({ color: 0x8b5e34 }),
  };

  const addPart = (geo, m, x, y, z) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  addPart(new THREE.BoxGeometry(0.5, 0.7, 0.3), mat.shirt, 0, 1.15, 0); // gövde
  addPart(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat.skin, 0, 1.7, 0); // kafa
  addPart(new THREE.BoxGeometry(0.36, 0.08, 0.36), mat.hat, 0, 1.9, 0); // şapka

  // Uzuvlar: pivot üst uçta, kol/bacak aşağı doğru uzanır
  const limb = (w, len, m, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, w), m);
    mesh.position.y = -len / 2;
    pivot.add(mesh);
    root.add(pivot);
    return pivot;
  };
  const legL = limb(0.18, 0.8, mat.pants, -0.13, 0.8);
  const legR = limb(0.18, 0.8, mat.pants, 0.13, 0.8);
  const armL = limb(0.16, 0.65, mat.shirt, -0.33, 1.45);
  const armR = limb(0.16, 0.65, mat.shirt, 0.33, 1.45);
  const hand = new THREE.Object3D();
  hand.position.y = -0.65;
  armR.add(hand);

  // Olta: sahneye bağlı, her karede elin konumuna göre yerleşir
  const rod = new THREE.Group();
  rod.rotation.order = 'YXZ';
  scene.add(rod);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6), mat.rod);
  pole.position.y = 0.8;
  rod.add(pole);
  const tip = new THREE.Object3D();
  tip.position.y = 1.6;
  rod.add(tip);

  const s = {
    x: start.x,
    z: start.z,
    yaw: 0,
    fishing: false,
    bite: false,
    reeling: false,
    castT: -1,
    walkPhase: 0,
    amp: 0,
  };
  let t = 0;
  let camYaw = 0;
  let camPitch = 0.4;
  let camDist = 7;

  // Klavye
  const keys = {};
  window.addEventListener('keydown', (e) => { keys[e.code] = true; });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  // Sanal joystick (dokunmatik)
  const joy = { x: 0, y: 0 };
  const joyEl = document.createElement('div');
  joyEl.id = 'joy';
  const knob = document.createElement('div');
  knob.id = 'joy-knob';
  joyEl.appendChild(knob);
  document.body.appendChild(joyEl);
  let joyId = null;
  const moveJoy = (e) => {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    const k = len > JOY_R ? JOY_R / len : 1;
    dx *= k;
    dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / JOY_R;
    joy.y = -dy / JOY_R;
  };
  joyEl.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    joyEl.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) moveJoy(e); });
  const endJoy = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    joy.x = 0;
    joy.y = 0;
    knob.style.transform = 'translate(0px, 0px)';
  };
  joyEl.addEventListener('pointerup', endJoy);
  joyEl.addEventListener('pointercancel', endJoy);

  // Kamera: sürükleyerek döndür, tekerlekle yaklaş/uzaklaş
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    camYaw -= dx * 0.006;
    camPitch = clamp(camPitch + dy * 0.004, 0.15, 1.3);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  window.addEventListener('pointerup', () => { drag = null; });
  renderer.domElement.addEventListener('wheel', (e) => {
    camDist = clamp(camDist + e.deltaY * 0.01, 3, 25);
  }, { passive: true });

  camYaw = s.yaw;

  const isWater = (x, z) => {
    const [lon, lat] = toLonLat(x, z);
    return sample(lon, lat) <= WATER_BLOCK;
  };
  const groundAt = (x, z) => {
    const [lon, lat] = toLonLat(x, z);
    return Math.max(sample(lon, lat), 0);
  };

  function update(dt) {
    t += dt;

    // Hareket: W/S ileri-geri, A/D sağa-sola; kamera yönüne göre
    const fwdIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joy.y;
    const rightIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const dx = fx * fwdIn + rx * rightIn;
    const dz = fz * fwdIn + rz * rightIn;
    const len = Math.hypot(dx, dz);
    const moving = !s.fishing && len > 0.05;

    if (moving) {
      const ndx = dx / len, ndz = dz / len;
      s.yaw += wrap(Math.atan2(-ndx, -ndz) - s.yaw) * Math.min(1, TURN_SPEED * dt);
      const step = WALK_SPEED * dt * Math.min(len, 1);
      const nx = s.x + ndx * step;
      const nz = s.z + ndz * step;
      if (!isWater(nx, nz)) {
        s.x = nx;
        s.z = nz;
      } else if (!isWater(nx, s.z)) {
        s.x = nx; // kıyıda kaydır
      } else if (!isWater(s.x, nz)) {
        s.z = nz;
      }
    }

    root.position.set(s.x, groundAt(s.x, s.z), s.z);
    root.rotation.y = s.yaw;

    // Yürüme pozu
    s.amp += ((moving ? 1 : 0) - s.amp) * Math.min(1, 10 * dt);
    if (moving) s.walkPhase += dt * 9;
    const swing = Math.sin(s.walkPhase) * 0.7 * s.amp;
    legL.rotation.x = swing;
    legR.rotation.x = -swing;
    armL.rotation.x = -swing * 0.6;

    // Olta kolu: ileri (+0.9) tutulur, atışta geriden öne savrulur
    let armRot = 0.9;
    if (s.castT >= 0) {
      s.castT += dt;
      const k = Math.min(s.castT / 0.45, 1);
      armRot = -1.8 + (0.9 + 1.8) * k;
      if (s.castT > 0.6) s.castT = -1;
    } else if (s.reeling) {
      armRot = 0.9 - 0.45 * Math.abs(Math.sin(t * 10));
    }
    armR.rotation.x = armRot;

    // Olta: elden çıkar, ısırıkta eğilir
    root.updateMatrixWorld(true);
    const handPos = new THREE.Vector3();
    hand.getWorldPosition(handPos);
    rod.position.copy(handPos);
    const dip = s.bite ? Math.sin(t * 30) * 0.12 - 0.25 : 0;
    rod.rotation.set(-0.7 + dip, s.yaw, 0);

    // Kamera: karakterin arkasında, üç şahıs
    const tx = s.x;
    const ty = groundAt(s.x, s.z) + 1.6;
    const tz = s.z;
    const cp = Math.cos(camPitch);
    const sp = Math.sin(camPitch);
    camera.position.set(
      tx + Math.sin(camYaw) * cp * camDist,
      ty + sp * camDist,
      tz + Math.cos(camYaw) * cp * camDist
    );
    camera.lookAt(tx, ty, tz);
  }

  return {
    update,
    getPosition() {
      return { x: s.x, z: s.z };
    },
    getForward() {
      return new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    },
    getRodTip(out) {
      rod.updateMatrixWorld(true);
      return tip.getWorldPosition(out);
    },
    setPosition(x, z) {
      s.x = x;
      s.z = z;
      camYaw = s.yaw;
    },
    cast() {
      s.castT = 0;
    },
    setFishing(v) {
      s.fishing = v;
    },
    setBite(v) {
      s.bite = v;
    },
    setReeling(v) {
      s.reeling = v;
    },
  };
}
