const CATEGORIES = {
  tshirt:  { id: 'tshirt',  name: 'T-Shirts', short: 'T-Shirt', icon: '👕', color: 0x3b82f6, boxColor: 0x93c5fd, basePrice: 22, unlocked: true,  maxStock: 6 },
  cap:     { id: 'cap',     name: 'Caps',     short: 'Cap',     icon: '🧢', color: 0xf59e0b, boxColor: 0xfcd34d, basePrice: 18, unlocked: true,  maxStock: 6 },
  hoodie:  { id: 'hoodie',  name: 'Hoodies',  short: 'Hoodie',  icon: '🧥', color: 0x8b5cf6, boxColor: 0xc4b5fd, basePrice: 42, unlocked: false, maxStock: 6 },
  jacket:  { id: 'jacket',  name: 'Jackets',  short: 'Jacket',  icon: '🥼', color: 0xef4444, boxColor: 0xfca5a5, basePrice: 65, unlocked: false, maxStock: 6 },
  sneaker: { id: 'sneaker', name: 'Sneakers', short: 'Sneaker', icon: '👟', color: 0x10b981, boxColor: 0x6ee7b7, basePrice: 80, unlocked: false, maxStock: 6 }
};

const DECOR_PRICES = { table: 40, chair: 25, plant: 20, lamp: 35, wall: 15, frame: 25, window: 35, door: 40 };

const state = {
  started: false, cash: 180, served: 0, day: 1, maxDays: 7, dayTimer: 0, dayDuration: 90, dayPaused: false,
  dailyProfit: 0, dailyServed: 0, dailyCategorySales: {},
  priceLevel: 1, marketingLevel: 1, heldItem: null, rating: 3.5,
  profileName: 'Owner', shopName: 'AHZ INDIE GAME', profileGender: 'male',
  unlockedLocations: 1, floor2Unlocked: false, currentFloor: 1,
  buildMode: false, gridAssist: true, selectedMovable: null,
  cameraAngle: Math.PI * 0.25, targetCameraAngle: Math.PI * 0.25, zoomLevel: 1.0, targetZoomLevel: 1.0,
  spawnTimer: 1.6, playerTarget: null, interactTarget: null, interactProgress: 0
};
window.gameState = state;

let camera, renderer, raycaster, mouse, player, playerHeldBox, sceneRef;
const customers = [];
const keys = {};
let isDragging = false, lastMouseX = 0, dragDistance = 0, reportAutoTimer = null;
const clock = new THREE.Clock();

function setLoadingProgress(pct, text) {
  const bar = document.getElementById('loading-bar');
  const status = document.getElementById('loading-status');
  if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  if (status && text) status.textContent = text;
}

function hideLoadingScreen() {
  const el = document.getElementById('loading-screen');
  if (!el) return;
  el.style.opacity = '0';
  setTimeout(() => el.classList.add('hidden'), 500);
}

function showFloatingText(pos, text, color = '#059669') {
  const layer = document.getElementById('floating-layer');
  if (!layer || !camera) return;
  const proj = pos.clone().add(new THREE.Vector3(0, 2.3, 0)).project(camera);
  const el = document.createElement('div');
  el.className = 'floating-text text-lg';
  el.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
  el.style.color = color;
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

function spawnBurst(pos, colorHex = 0xfbbf24, count = 10) {
  if (!worldRefs?.scene) return;
  const geo = new THREE.OctahedronGeometry(0.12, 0);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, pos.y + 1.1, pos.z);
    const a = Math.random() * Math.PI * 2;
    const s = 1.5 + Math.random() * 2.5;
    m.userData = { vel: new THREE.Vector3(Math.cos(a) * s, 2.5 + Math.random() * 2.5, Math.sin(a) * s), life: 0.7 };
    worldRefs.scene.add(m);
    worldRefs.particles.push(m);
  }
}

function updateHUD() {
  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setT('hud-cash', `$${state.cash}`);
  setT('hud-served', `${state.served}`);
  setT('hud-day', `${state.day}/${state.maxDays}`);
  const stars = Math.max(1, Math.min(5, Math.round(state.rating)));
  setT('hud-stars', '★'.repeat(stars) + '☆'.repeat(5 - stars));
  setT('modal-cash', `$${state.cash}`);
  setT('hud-profile-icon', state.profileGender === 'female' ? '👩' : '👨');
  setT('hud-profile-name', state.profileName || 'Owner');

  const dot = document.getElementById('held-dot');
  const txt = document.getElementById('held-text');
  const drop = document.getElementById('btn-drop-item');
  if (dot && txt && drop) {
    if (state.heldItem) {
      const cat = CATEGORIES[state.heldItem];
      dot.style.backgroundColor = `#${cat.color.toString(16).padStart(6, '0')}`;
      txt.textContent = `Holding: ${cat.icon} ${cat.short} Box`;
      drop.classList.remove('hidden');
    } else {
      dot.style.backgroundColor = '#d6d3d1';
      txt.textContent = 'Hands Free';
      drop.classList.add('hidden');
    }
  }

  const fs = document.getElementById('floor-switcher');
  if (fs) {
    fs.classList.toggle('hidden', !state.floor2Unlocked);
    fs.classList.toggle('flex', state.floor2Unlocked);
  }
  const f1 = document.getElementById('btn-floor-1');
  const f2 = document.getElementById('btn-floor-2');
  if (f1) f1.className = `px-2.5 py-2 text-xs font-extrabold ${state.currentFloor === 1 ? 'bg-emerald-600 text-white' : 'text-stone-700 hover:bg-white'}`;
  if (f2) f2.className = `px-2.5 py-2 text-xs font-extrabold ${state.currentFloor === 2 ? 'bg-emerald-600 text-white' : 'text-stone-700 hover:bg-white'}`;
}

function spawnCustomer() {
  if (!worldRefs?.scene || !worldRefs?.racks) return;
  const avail = worldRefs.racks.filter(r => CATEGORIES[r.id].unlocked && r.stock > 0);
  if (!avail.length || customers.length >= 5 + state.marketingLevel * 2) return;
  const targetRack = avail[Math.floor(Math.random() * avail.length)];
  const isVIP = Math.random() < 0.18;
  const mesh = createChibiMesh(isVIP ? 0xfef08a : 0xf9a8d4, isVIP ? 0xd97706 : 0x5c3424, isVIP ? 0x78350f : 0x475569, isVIP);
  const halfD = worldRefs.halfD ?? HALF_D;
  mesh.position.set((Math.random() - 0.5) * 2.5, 0, halfD + 2.4);
  worldRefs.scene.add(mesh);
  customers.push({ mesh, state: 'entering', targetRack, desiredCat: targetRack.id, timer: 1.4, isVIP, queueIndex: -1, spawnTime: performance.now() });
  if (typeof sfx !== 'undefined' && sfx.door) sfx.door();
}

function completeCheckout(customer) {
  const cat = CATEGORIES[customer.desiredCat];
  const mult = customer.isVIP ? 2 : 1;
  const tip = customer.isVIP && (performance.now() - customer.spawnTime) < 18000 ? 15 : 0;
  const price = Math.round(cat.basePrice * (1 + (state.priceLevel - 1) * 0.25) * mult) + tip;
  state.cash += price;
  state.served += 1;
  state.dailyProfit += price;
  state.dailyServed += 1;
  state.dailyCategorySales[cat.id] = (state.dailyCategorySales[cat.id] || 0) + 1;
  state.rating = Math.min(5, 3.5 + state.served * 0.04);
  customer.state = 'leaving';
  if (typeof sfx !== 'undefined' && sfx.cash) sfx.cash();
  spawnBurst(worldRefs.checkoutZone, customer.isVIP ? 0xf59e0b : 0x10b981, 10);
  showFloatingText(worldRefs.checkoutZone, `+$${price}${customer.isVIP ? ' VIP!' : ''}`, '#059669');
  updateHUD();
  if (window.scheduleCloudSave) window.scheduleCloudSave();
}

function openDailyReport() {
  if (state.dayPaused) return;
  state.dayPaused = true;
  let bestLabel = 'None yet';
  let bestCount = 0;
  Object.entries(state.dailyCategorySales).forEach(([id, count]) => {
    if (count > bestCount) {
      bestCount = count;
      const c = CATEGORIES[id];
      bestLabel = c ? `${c.icon} ${c.name} (${count})` : `${id} (${count})`;
    }
  });
  const titleEl = document.getElementById('report-title');
  const profitEl = document.getElementById('report-profit');
  const servedEl = document.getElementById('report-served');
  const bestEl = document.getElementById('report-best');
  const modalEl = document.getElementById('daily-report-modal');
  if (titleEl) titleEl.textContent = `Day ${state.day} of ${state.maxDays} Complete`;
  if (profitEl) profitEl.textContent = `$${state.dailyProfit}`;
  if (servedEl) servedEl.textContent = `${state.dailyServed}`;
  if (bestEl) bestEl.textContent = bestLabel;
  if (modalEl) modalEl.classList.remove('hidden');

  let left = 4;
  const note = document.getElementById('report-auto-note');
  if (note) note.textContent = `Auto-starting next day in ${left}s...`;
  clearInterval(reportAutoTimer);
  reportAutoTimer = setInterval(() => {
    left -= 1;
    if (left > 0) {
      if (note) note.textContent = `Auto-starting next day in ${left}s...`;
    } else {
      startNextDay();
    }
  }, 1000);
}

function startNextDay() {
  clearInterval(reportAutoTimer);
  reportAutoTimer = null;
  const modalEl = document.getElementById('daily-report-modal');
  if (modalEl) modalEl.classList.add('hidden');
  state.day = state.day >= state.maxDays ? 1 : state.day + 1;
  state.dayTimer = 0;
  state.dayPaused = false;
  state.dailyProfit = 0;
  state.dailyServed = 0;
  state.dailyCategorySales = {};
  updateHUD();
  if (typeof sfx !== 'undefined' && sfx.upgrade) sfx.upgrade();
  if (window.scheduleCloudSave) window.scheduleCloudSave();
}

function updateCustomers(dt) {
  const halfD = worldRefs.halfD ?? HALF_D;
  const queue = customers.filter(c => c.state === 'queuing');
  queue.forEach((c, i) => { c.queueIndex = i; });
  for (let i = customers.length - 1; i >= 0; i--) {
    const c = customers[i];
    const moveTo = (tx, tz, spd, onArrive) => {
      const dx = tx - c.mesh.position.x;
      const dz = tz - c.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) onArrive();
      else {
        c.mesh.position.x += (dx / d) * spd * dt;
        c.mesh.position.z += (dz / d) * spd * dt;
      }
    };
    if (c.state === 'entering') moveTo(c.targetRack.pos.x, c.targetRack.pos.z + 1.4, 2.5, () => { c.state = 'browsing'; });
    else if (c.state === 'browsing') {
      c.timer -= dt;
      if (c.timer <= 0) {
        if (c.targetRack.stock > 0) {
          c.targetRack.stock -= 1;
          updateRackVisuals(c.targetRack, CATEGORIES);
          c.state = 'queuing';
        } else c.state = 'leaving';
      }
    } else if (c.state === 'queuing') moveTo(worldRefs.checkoutFrontQueue.x, worldRefs.checkoutFrontQueue.z + c.queueIndex * 1.15, 2.5, () => {});
    else if (c.state === 'leaving') moveTo(0, halfD + 6, 3.0, () => { worldRefs.scene.remove(c.mesh); customers.splice(i, 1); });
  }
}

function updateInteractions(dt) {
  let action = null, target = null, label = '', req = 0.5;
  const waiting = customers.find(c => c.state === 'queuing' && c.queueIndex === 0);
  if (waiting && player.position.distanceTo(worldRefs.checkoutZone) < 2.2) {
    action = 'checkout'; target = waiting; label = 'Ring Up Customer'; req = 0.7;
  } else if (state.heldItem) {
    const r = worldRefs.racks.find(x => x.id === state.heldItem && CATEGORIES[x.id].unlocked && x.stock < x.maxStock && player.position.distanceTo(x.pos) < 2.4);
    if (r) { action = 'restock'; target = r; label = `Restock ${CATEGORIES[r.id].short}`; req = 0.5; }
  } else {
    const b = worldRefs.stockBoxes.find(x => CATEGORIES[x.id].unlocked && player.position.distanceTo(x.pos) < 2.1);
    if (b) { action = 'pickup'; target = b; label = `Grab ${CATEGORIES[b.id].short} Box`; req = 0.4; }
  }

  const ring = document.getElementById('progress-ring');
  const circle = document.getElementById('progress-circle');
  const lbl = document.getElementById('progress-label');
  if (!ring || !circle || !lbl) return;

  if (action) {
    if (state.interactTarget !== target) { state.interactTarget = target; state.interactProgress = 0; }
    state.interactProgress += dt / req;
    circle.style.strokeDashoffset = `${150.796 * (1 - Math.min(1, state.interactProgress))}`;
    lbl.textContent = label;
    const proj = player.position.clone().add(new THREE.Vector3(0, 2.3, 0)).project(camera);
    ring.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
    ring.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
    ring.style.opacity = '1';
    if (state.interactProgress >= 1) {
      state.interactProgress = 0;
      if (action === 'pickup') { state.heldItem = target.id; sfx.pickup(); updateHUD(); }
      else if (action === 'restock') { target.stock = target.maxStock; updateRackVisuals(target, CATEGORIES); state.heldItem = null; sfx.restock(); updateHUD(); }
      else if (action === 'checkout') completeCheckout(target);
    }
  } else {
    state.interactTarget = null;
    state.interactProgress = 0;
    ring.style.opacity = '0';
  }
}

function init() {
  try {
    setLoadingProgress(45, 'Creating 3D boutique...');
    const canvas = document.getElementById('game-canvas');
    if (!canvas || typeof THREE === 'undefined') {
      hideLoadingScreen();
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe6dfd3);
    scene.fog = new THREE.Fog(0xe6dfd3, 30, 66);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 120);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene.add(new THREE.HemisphereLight(0xfff5e4, 0xb8a895, 0.58));
    const dir = new THREE.DirectionalLight(0xffe8c2, 0.68);
    dir.position.set(14, 24, 16);
    dir.castShadow = true;
    scene.add(dir);

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();
    buildShopWorld(scene, CATEGORIES, state.shopName);

    player = createChibiMesh(0xf5f0e6, 0x3b2618, 0x6b4c35, false);
    playerHeldBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.45, 0.58), new THREE.MeshStandardMaterial({ color: 0x93c5fd }));
    playerHeldBox.position.set(0, 1.0, 0.55);
    playerHeldBox.visible = false;
    player.add(playerHeldBox);
    player.position.set(0, 0, 1.5);
    scene.add(player);

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
    window.addEventListener('keydown', e => {
      keys[e.code] = true;
      if (e.code === 'KeyE' && state.started && state.heldItem) { state.heldItem = null; sfx.pickup(); updateHUD(); }
      if (e.code === 'KeyT' && state.buildMode) {
        state.gridAssist = !state.gridAssist;
        if (worldRefs.gridHelper) worldRefs.gridHelper.visible = state.gridAssist;
        const btn = document.getElementById('btn-grid-toggle');
        if (btn) btn.textContent = `Grid [T]: ${state.gridAssist ? 'ON' : 'OFF'}`;
      }
      if (e.code === 'KeyB' && state.started) toggleBuild();
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    canvas.addEventListener('pointerdown', e => { sfx.init(); isDragging = true; lastMouseX = e.clientX; dragDistance = 0; });
    window.addEventListener('pointermove', e => {
      if (!isDragging) return;
      const dx = e.clientX - lastMouseX;
      lastMouseX = e.clientX;
      dragDistance += Math.abs(dx);
      state.targetCameraAngle -= dx * 0.0065;
    });
    window.addEventListener('pointerup', e => {
      if (isDragging && dragDistance < 6 && state.started && worldRefs.floorMesh) {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObject(worldRefs.floorMesh);
        if (hits.length > 0) state.playerTarget = hits[0].point.clone();
      }
      isDragging = false;
    });
    window.addEventListener('wheel', e => {
      if (state.started) state.targetZoomLevel = Math.max(0.55, Math.min(1.65, state.targetZoomLevel + e.deltaY * 0.0008));
    }, { passive: true });
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => { state.targetZoomLevel = Math.max(0.55, state.targetZoomLevel - 0.15); });
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => { state.targetZoomLevel = Math.min(1.65, state.targetZoomLevel + 0.15); });

    document.getElementById('btn-play')?.addEventListener('click', () => {
      sfx.init();
      lofiMusic.start();
      state.started = true;
      document.getElementById('start-screen')?.classList.add('hidden');
      document.getElementById('hud')?.classList.remove('hidden');
      updateHUD();
      spawnCustomer();
    });
    document.getElementById('btn-drop-item')?.addEventListener('click', () => { state.heldItem = null; sfx.pickup(); updateHUD(); });
    document.getElementById('btn-sound')?.addEventListener('click', e => { sfx.enabled = !sfx.enabled; e.currentTarget.textContent = sfx.enabled ? '🔊' : '🔇'; });
    document.getElementById('btn-music')?.addEventListener('click', e => { const on = lofiMusic.toggle(); e.currentTarget.textContent = on ? '🎵' : '🎶'; });
    document.getElementById('btn-next-day')?.addEventListener('click', startNextDay);

    const toggleBuild = force => {
      state.buildMode = typeof force === 'boolean' ? force : !state.buildMode;
      document.getElementById('build-toolbar')?.classList.toggle('hidden', !state.buildMode);
      if (worldRefs.gridHelper) worldRefs.gridHelper.visible = state.buildMode && state.gridAssist;
    };
    document.getElementById('btn-build')?.addEventListener('click', () => toggleBuild());
    document.getElementById('btn-build-done')?.addEventListener('click', () => toggleBuild(false));
    document.getElementById('btn-grid-toggle')?.addEventListener('click', e => {
      state.gridAssist = !state.gridAssist;
      if (worldRefs.gridHelper) worldRefs.gridHelper.visible = state.buildMode && state.gridAssist;
      e.currentTarget.textContent = `Grid [T]: ${state.gridAssist ? 'ON' : 'OFF'}`;
    });
    document.getElementById('tab-build-items')?.addEventListener('click', () => {
      document.getElementById('build-panel-items')?.classList.remove('hidden');
      document.getElementById('build-panel-items')?.classList.add('flex');
      document.getElementById('build-panel-walls')?.classList.add('hidden');
    });
    document.getElementById('tab-build-walls')?.addEventListener('click', () => {
      document.getElementById('build-panel-walls')?.classList.remove('hidden');
      document.getElementById('build-panel-walls')?.classList.add('flex');
      document.getElementById('build-panel-items')?.classList.add('hidden');
    });
    document.getElementById('btn-build-rotate')?.addEventListener('click', () => { if (state.selectedMovable) state.selectedMovable.rotation.y += Math.PI / 2; });
    document.getElementById('btn-build-remove')?.addEventListener('click', () => {
      if (!state.selectedMovable) return;
      scene.remove(state.selectedMovable);
      worldRefs.movables = worldRefs.movables.filter(m => m !== state.selectedMovable);
      state.selectedMovable = null;
    });
    document.querySelectorAll('.build-buy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.buy;
        const cost = DECOR_PRICES[type] || 20;
        if (state.cash < cost) return;
        state.cash -= cost;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1, type === 'wall' ? 2.4 : 0.9, type === 'wall' ? 0.35 : 0.9),
          new THREE.MeshStandardMaterial({ color: type === 'wall' ? 0xe5dec9 : 0x94a3b8 })
        );
        mesh.position.set(player.position.x, mesh.geometry.parameters.height / 2, player.position.z - 1.5);
        scene.add(mesh);
        worldRefs.movables.push(mesh);
        state.selectedMovable = mesh;
        sfx.upgrade();
        updateHUD();
      });
    });

    const manageModal = document.getElementById('manage-modal');
    const renderUpgrades = () => {
      updateHUD();
      const upgrades = [
        { id: 'hoodie', title: 'Unlock Hoodies', desc: '$42 rack', cost: 120, owned: CATEGORIES.hoodie.unlocked, fn: () => { CATEGORIES.hoodie.unlocked = true; worldRefs.stockBoxes.find(x => x.id === 'hoodie').group.visible = true; const r = worldRefs.racks.find(x => x.id === 'hoodie'); r.group.visible = true; r.stock = 3; updateRackVisuals(r, CATEGORIES); } },
        { id: 'jacket', title: 'Unlock Jackets', desc: '$65 rack', cost: 240, owned: CATEGORIES.jacket.unlocked, fn: () => { CATEGORIES.jacket.unlocked = true; worldRefs.stockBoxes.find(x => x.id === 'jacket').group.visible = true; const r = worldRefs.racks.find(x => x.id === 'jacket'); r.group.visible = true; r.stock = 3; updateRackVisuals(r, CATEGORIES); } },
        { id: 'sneaker', title: 'Unlock Sneakers', desc: '$80 rack', cost: 360, owned: CATEGORIES.sneaker.unlocked, fn: () => { CATEGORIES.sneaker.unlocked = true; worldRefs.stockBoxes.find(x => x.id === 'sneaker').group.visible = true; const r = worldRefs.racks.find(x => x.id === 'sneaker'); r.group.visible = true; r.stock = 3; updateRackVisuals(r, CATEGORIES); } },
        { id: 'price', title: `Price Lv ${state.priceLevel}`, desc: '+25% price', cost: 140 * state.priceLevel, owned: state.priceLevel >= 5, fn: () => { state.priceLevel += 1; } },
        { id: 'marketing', title: `Marketing Lv ${state.marketingLevel}`, desc: 'More VIPs', cost: 110 * state.marketingLevel, owned: state.marketingLevel >= 5, fn: () => { state.marketingLevel += 1; } },
        { id: 'floor2', title: 'Unlock 2nd Floor', desc: 'Matches 1F size', cost: 450, owned: state.floor2Unlocked, fn: () => { state.floor2Unlocked = true; if (worldRefs.floor2Group) worldRefs.floor2Group.visible = true; } }
      ];
      const list = document.getElementById('upgrade-list');
      if (!list) return;
      list.innerHTML = upgrades.map(u => `<div class="bg-white/85 rounded-2xl p-4 border flex flex-col justify-between gap-2"><div><div class="font-bold text-sm">${u.title}</div><div class="text-xs text-stone-500">${u.desc}</div></div><button data-upg="${u.id}" type="button" class="py-2 rounded-xl font-bold text-xs ${u.owned ? 'bg-stone-200 text-stone-500' : 'btn-primary text-white'}" ${u.owned || state.cash < u.cost ? 'disabled' : ''}>${u.owned ? 'Unlocked' : `Buy $${u.cost}`}</button></div>`).join('');
      list.querySelectorAll('button[data-upg]').forEach(btn => {
        const u = upgrades.find(x => x.id === btn.dataset.upg);
        if (!u || u.owned) return;
        btn.addEventListener('click', () => {
          if (state.cash < u.cost) return;
          state.cash -= u.cost;
          u.fn();
          sfx.upgrade();
          renderUpgrades();
          if (window.scheduleCloudSave) window.scheduleCloudSave();
        });
      });
    };
    document.getElementById('btn-manage')?.addEventListener('click', () => { renderUpgrades(); manageModal?.classList.remove('hidden'); });
    document.getElementById('btn-close-modal')?.addEventListener('click', () => manageModal?.classList.add('hidden'));
    document.getElementById('btn-floor-1')?.addEventListener('click', () => { state.currentFloor = 1; updateHUD(); });
    document.getElementById('btn-floor-2')?.addEventListener('click', () => { if (state.floor2Unlocked) { state.currentFloor = 2; updateHUD(); } });

    document.getElementById('btn-profile')?.addEventListener('click', () => {
      document.getElementById('prof-level').textContent = `${Math.max(1, 1 + Math.floor(state.served / 5))}`;
      document.getElementById('prof-money').textContent = `$${state.cash}`;
      document.getElementById('prof-locations').textContent = `${state.unlockedLocations}/10`;
      document.getElementById('prof-name-input').value = state.profileName;
      document.getElementById('prof-shop-name-input').value = state.shopName;
      document.getElementById('profile-modal')?.classList.remove('hidden');
    });
    document.getElementById('btn-close-profile')?.addEventListener('click', () => document.getElementById('profile-modal')?.classList.add('hidden'));
    document.getElementById('prof-gender-male')?.addEventListener('click', () => { state.profileGender = 'male'; updateHUD(); });
    document.getElementById('prof-gender-female')?.addEventListener('click', () => { state.profileGender = 'female'; updateHUD(); });
    document.getElementById('btn-save-profile')?.addEventListener('click', () => {
      state.profileName = document.getElementById('prof-name-input').value.trim() || 'Owner';
      state.shopName = document.getElementById('prof-shop-name-input').value.trim() || 'AHZ INDIE GAME';
      updateShopSignTexture(state.shopName);
      updateHUD();
      document.getElementById('profile-modal')?.classList.add('hidden');
      sfx.upgrade();
      if (window.scheduleCloudSave) window.scheduleCloudSave();
    });

    window.gameAPI = { state, CATEGORIES, updateHUD, openDailyReport, startNextDay, sfx };
    window.gameReady = true;
    sceneRef = scene;
    setLoadingProgress(100, 'Ready!');
    setTimeout(hideLoadingScreen, 250);
    animate(scene);
  } catch (err) {
    console.error(err);
    hideLoadingScreen();
  }
}

function animate(scene = sceneRef) {
  if (!scene || !renderer || !camera) return;
  requestAnimationFrame(() => animate(scene));
  const dt = Math.min(clock.getDelta(), 0.05);
  state.cameraAngle += (state.targetCameraAngle - state.cameraAngle) * Math.min(1, dt * 6);
  state.zoomLevel += (state.targetZoomLevel - state.zoomLevel) * Math.min(1, dt * 8);
  const r = (window.innerWidth < 640 ? 27 : 22.5) * state.zoomLevel;
  const h = (window.innerWidth < 640 ? 20 : 16.5) * state.zoomLevel;
  const fx = player ? player.position.x * 0.28 : 0;
  const fy = (state.floor2Unlocked && state.currentFloor === 2) ? 4.8 : 0.5;
  const fz = player ? player.position.z * 0.28 + 0.5 : 0.5;
  camera.position.set(fx + Math.sin(state.cameraAngle) * r, fy + h, fz + Math.cos(state.cameraAngle) * r);
  camera.lookAt(fx, fy, fz);

  if (state.started && !state.dayPaused) {
    let ix = 0, iz = 0;
    if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    if (keys['KeyQ']) state.targetCameraAngle -= dt * 1.6;
    if (ix || iz) {
      state.playerTarget = null;
      const l = Math.hypot(ix, iz);
      ix /= l; iz /= l;
      const s = Math.sin(state.cameraAngle), c = Math.cos(state.cameraAngle);
      player.position.x += (ix * c + iz * s) * 5.4 * dt;
      player.position.z += (-ix * s + iz * c) * 5.4 * dt;
    } else if (state.playerTarget) {
      const dx = state.playerTarget.x - player.position.x;
      const dz = state.playerTarget.z - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) state.playerTarget = null;
      else {
        player.position.x += (dx / d) * 5.4 * dt;
        player.position.z += (dz / d) * 5.4 * dt;
      }
    }
    const playerHalfW = worldRefs.halfW ?? HALF_W;
    const playerHalfD = worldRefs.halfD ?? HALF_D;
    player.position.x = Math.max(-playerHalfW + 0.7, Math.min(playerHalfW - 0.7, player.position.x));
    player.position.z = Math.max(-playerHalfD + 0.7, Math.min(playerHalfD - 0.7, player.position.z));
    playerHeldBox.visible = Boolean(state.heldItem);
    if (state.heldItem) playerHeldBox.material.color.setHex(CATEGORIES[state.heldItem].boxColor);

    updateCustomers(dt);
    updateInteractions(dt);
    state.dayTimer += dt;
    if (state.dayTimer >= state.dayDuration) { state.dayTimer = 0; openDailyReport(); }
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) { spawnCustomer(); state.spawnTimer = Math.max(2.0, 5.5 - state.marketingLevel * 0.6); }
  }

  for (let i = worldRefs.particles.length - 1; i >= 0; i--) {
    const p = worldRefs.particles[i];
    p.userData.life -= dt;
    p.userData.vel.y -= 9.8 * dt;
    p.position.addScaledVector(p.userData.vel, dt);
    p.scale.setScalar(Math.max(0.01, p.userData.life));
    if (p.userData.life <= 0) { scene.remove(p); worldRefs.particles.splice(i, 1); }
  }
  renderer.render(scene, camera);
}

let gameInitialized = false;
function startGameOnce() {
  if (gameInitialized) return;
  gameInitialized = true;
  init();
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  setTimeout(startGameOnce, 0);
} else {
  window.addEventListener('DOMContentLoaded', startGameOnce, { once: true });
  window.addEventListener('load', startGameOnce, { once: true });
}