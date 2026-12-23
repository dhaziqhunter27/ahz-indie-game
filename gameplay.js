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
const pedestrians = [];
let cashierNPC = null;
let restockerNPC = null;
const keys = {};
let isDragging = false, isDraggingBuildItem = false, lastMouseX = 0, dragDistance = 0, reportAutoTimer = null;
let copiedColor = null;
const clock = new THREE.Clock();

const FITTING_BOOTH_POS = new THREE.Vector3(-6.8, 0, -1.2);
const CUSTOMER_PRESETS = [
  { shirt: 0xf9e5e5, hair: 0xf4a8c3, pants: 0xd9a7b8, bag: 0xfbcfe8, ribbon: 0xf472b6 },
  { shirt: 0x8b2635, hair: 0x7c4a2d, pants: 0x4b5d3f, bag: 0xffffff, ribbon: 0x94a3b8 },
  { shirt: 0xe0e7ff, hair: 0xc4b5fd, pants: 0xa5b4fc, bag: 0xe9d5ff, ribbon: 0xa855f7 },
  { shirt: 0x1e3a5f, hair: 0x3b2f2f, pants: 0x475569, bag: 0xf8fafc, ribbon: 0x38bdf8 }
];

function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, alpha);
}

function attachCharacterRig(mesh) {
  const kids = mesh.children || [];
  const legL = kids[0] || null;
  const legR = kids[1] || null;
  const armL = kids[5] || null;
  const armR = kids[6] || null;
  mesh.userData = {
    ...(mesh.userData || {}),
    legL,
    legR,
    armL,
    armR,
    walkPhase: 0,
    idlePhase: Math.random() * Math.PI * 2,
    vel: new THREE.Vector3(),
    speed: 0
  };
  return mesh;
}

function animateWalk(mesh, moving, dt) {
  const ud = mesh?.userData;
  if (!ud || !ud.legL || !ud.legR || !ud.armL || !ud.armR) return;
  const speedRatio = Math.min(1.4, (ud.speed || 0) / 2.6);
  if (moving && speedRatio > 0.08) {
    ud.walkPhase += dt * (7.5 + speedRatio * 5.2);
    const swing = Math.sin(ud.walkPhase) * 0.52 * speedRatio;
    ud.legL.rotation.x = swing;
    ud.legR.rotation.x = -swing;
    ud.armL.rotation.x = -swing * 0.72;
    ud.armR.rotation.x = swing * 0.72;
    mesh.position.y = Math.abs(Math.sin(ud.walkPhase)) * 0.08 * speedRatio;
  } else {
    ud.idlePhase += dt * 2.2;
    ud.legL.rotation.x *= 0.82;
    ud.legR.rotation.x *= 0.82;
    ud.armL.rotation.x *= 0.82;
    ud.armR.rotation.x *= 0.82;
    mesh.position.y = Math.sin(ud.idlePhase) * 0.02;
  }
}

function moveCharacterToward(mesh, target, maxSpeed, dt) {
  const ud = mesh.userData || (mesh.userData = { vel: new THREE.Vector3(), speed: 0 });
  if (!ud.vel) ud.vel = new THREE.Vector3();
  const dx = target.x - mesh.position.x;
  const dz = target.z - mesh.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.24) {
    ud.vel.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 10));
    ud.speed = ud.vel.length();
    animateWalk(mesh, false, dt);
    return true;
  }
  const desiredSpeed = maxSpeed * Math.min(1, dist / 1.25);
  const desiredVel = new THREE.Vector3((dx / dist) * desiredSpeed, 0, (dz / dist) * desiredSpeed);
  ud.vel.lerp(desiredVel, Math.min(1, dt * 6.5));
  ud.speed = ud.vel.length();
  mesh.position.x += ud.vel.x * dt;
  mesh.position.z += ud.vel.z * dt;
  if (ud.speed > 0.12) {
    mesh.rotation.y = lerpAngle(mesh.rotation.y, Math.atan2(ud.vel.x, ud.vel.z), dt * 9);
  }
  animateWalk(mesh, true, dt);
  return false;
}

function createShoppingBag(colorHex = 0xfbcfe8, ribbonHex = 0xf472b6) {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.14), new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.6 }));
  bag.castShadow = true;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 12, Math.PI), new THREE.MeshStandardMaterial({ color: ribbonHex, roughness: 0.5 }));
  handle.position.y = 0.17;
  g.add(bag, handle);
  g.position.set(0.45, 0.58, 0.22);
  g.visible = false;
  return g;
}

function hireCashierNPC() {
  if (cashierNPC || !worldRefs?.scene) return;
  cashierNPC = attachCharacterRig(createChibiMesh(0xf8fafc, 0x2c1e16, 0x1e293b, false));
  cashierNPC.position.set(worldRefs.checkoutZone.x + 0.5, 0, worldRefs.checkoutZone.z);
  const badge = createLabelSprite('Cashier', '#0f766e');
  badge.position.set(0, 2.25, 0);
  cashierNPC.add(badge);
  cashierNPC.userData.timer = 0;
  worldRefs.scene.add(cashierNPC);
}

function hireRestockerNPC() {
  if (restockerNPC || !worldRefs?.scene) return;
  restockerNPC = attachCharacterRig(createChibiMesh(0xfef3c7, 0x451a03, 0x334155, false));
  restockerNPC.position.set(0, 0, -4.8);
  const badge = createLabelSprite('Restocker', '#b45309');
  badge.position.set(0, 2.25, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), new THREE.MeshStandardMaterial({ color: 0xfcd34d }));
  box.position.set(0, 0.95, 0.45);
  box.visible = false;
  restockerNPC.add(badge, box);
  restockerNPC.userData.state = 'idle';
  restockerNPC.userData.boxMesh = box;
  worldRefs.scene.add(restockerNPC);
}

function updateNPCs(dt) {
  if (cashierNPC) {
    const waiting = customers.find(c => c.state === 'queuing' && c.queueIndex === 0);
    if (waiting && waiting.mesh.position.distanceTo(worldRefs.checkoutFrontQueue) < 1.55) {
      cashierNPC.userData.timer += dt;
      if (cashierNPC.userData.timer >= 1.35) {
        cashierNPC.userData.timer = 0;
        completeCheckout(waiting);
      }
    } else {
      cashierNPC.userData.timer = 0;
    }
    animateWalk(cashierNPC, false, dt);
  }

  if (restockerNPC) {
    const ud = restockerNPC.userData;
    if (ud.state === 'idle') {
      const low = worldRefs.racks.find(r => CATEGORIES[r.id].unlocked && r.stock <= 2);
      if (low) { ud.targetRack = low; ud.heldCat = low.id; ud.state = 'toBox'; }
      else animateWalk(restockerNPC, false, dt);
    } else if (ud.state === 'toBox') {
      const box = worldRefs.stockBoxes.find(b => b.id === ud.heldCat);
      if (box && moveCharacterToward(restockerNPC, box.pos, 3.2, dt)) {
        ud.boxMesh.material.color.setHex(CATEGORIES[ud.heldCat].boxColor);
        ud.boxMesh.visible = true;
        ud.state = 'toRack';
      }
    } else if (ud.state === 'toRack') {
      if (ud.targetRack && moveCharacterToward(restockerNPC, ud.targetRack.pos, 3.0, dt)) {
        ud.targetRack.stock = ud.targetRack.maxStock;
        updateRackVisuals(ud.targetRack, CATEGORIES);
        ud.boxMesh.visible = false;
        ud.targetRack = null;
        ud.heldCat = null;
        ud.state = 'idle';
      }
    }
  }
}

function updatePedestrians(dt) {
  if (!worldRefs?.scene) return;
  const halfD = worldRefs.halfD ?? HALF_D;
  for (let i = pedestrians.length - 1; i >= 0; i--) {
    const p = pedestrians[i];
    p.mesh.position.x += p.dir * p.speed * dt;
    p.mesh.userData.speed = p.speed;
    animateWalk(p.mesh, true, dt);
    if (Math.abs(p.mesh.position.x) > 26) {
      worldRefs.scene.remove(p.mesh);
      pedestrians.splice(i, 1);
    }
  }
  if (pedestrians.length < 4 && Math.random() < dt * 0.55) {
    const preset = CUSTOMER_PRESETS[Math.floor(Math.random() * CUSTOMER_PRESETS.length)];
    const dir = Math.random() > 0.5 ? 1 : -1;
    const mesh = attachCharacterRig(createChibiMesh(preset.shirt, preset.hair, preset.pants, false));
    mesh.position.set(dir === 1 ? -24 : 24, 0, halfD + 2.5 + (Math.random() - 0.5) * 1.2);
    mesh.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    worldRefs.scene.add(mesh);
    pedestrians.push({ mesh, dir, speed: 1.55 + Math.random() * 0.5 });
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
  const preset = CUSTOMER_PRESETS[Math.floor(Math.random() * CUSTOMER_PRESETS.length)];
  const isVIP = Math.random() < 0.18;
  const mesh = attachCharacterRig(createChibiMesh(
    isVIP ? 0xfef08a : preset.shirt,
    isVIP ? 0xd97706 : preset.hair,
    isVIP ? 0x78350f : preset.pants,
    isVIP
  ));
  if (isVIP) {
    const badge = createLabelSprite('👑 VIP 2×', '#b45309');
    badge.position.set(0, 2.38, 0);
    mesh.add(badge);
  }
  const bag = createShoppingBag(isVIP ? 0xfde68a : preset.bag, isVIP ? 0xd97706 : preset.ribbon);
  mesh.add(bag);
  const halfD = worldRefs.halfD ?? HALF_D;
  mesh.position.set((Math.random() - 0.5) * 2.5, 0, halfD + 2.4);
  worldRefs.scene.add(mesh);
  customers.push({
    mesh, bag, state: 'entering', targetRack, desiredCat: targetRack.id,
    timer: 1.35 + Math.random() * 0.9, fittingTimer: 2.0, wantsFitting: Math.random() < 0.32,
    isVIP, queueIndex: -1, spawnTime: performance.now(), exitDir: Math.random() > 0.5 ? 24 : -24
  });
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
    if (c.state === 'entering') {
      if (moveCharacterToward(c.mesh, new THREE.Vector3(c.targetRack.pos.x, 0, c.targetRack.pos.z + 1.4), 2.5, dt)) {
        c.state = 'browsing';
      }
    } else if (c.state === 'browsing') {
      c.timer -= dt;
      animateWalk(c.mesh, false, dt);
      const yaw = Math.atan2(c.targetRack.pos.x - c.mesh.position.x, c.targetRack.pos.z - c.mesh.position.z);
      c.mesh.rotation.y = lerpAngle(c.mesh.rotation.y, yaw + Math.sin(c.timer * 3) * 0.25, dt * 6);
      if (c.timer <= 0) {
        if (c.targetRack.stock > 0) {
          c.targetRack.stock -= 1;
          updateRackVisuals(c.targetRack, CATEGORIES);
          if (c.bag) c.bag.visible = true;
          c.state = c.wantsFitting ? 'fitting_walk' : 'queuing';
        } else c.state = 'leaving';
      }
    } else if (c.state === 'fitting_walk') {
      if (moveCharacterToward(c.mesh, FITTING_BOOTH_POS, 2.5, dt)) c.state = 'fitting';
    } else if (c.state === 'fitting') {
      c.fittingTimer -= dt;
      animateWalk(c.mesh, false, dt);
      if (c.fittingTimer <= 0) c.state = 'queuing';
    } else if (c.state === 'queuing') {
      const staggerX = (c.queueIndex % 2 === 0 ? -0.18 : 0.18);
      if (moveCharacterToward(c.mesh, new THREE.Vector3(worldRefs.checkoutFrontQueue.x + staggerX, 0, worldRefs.checkoutFrontQueue.z + c.queueIndex * 1.15), 2.5, dt)) {
        c.mesh.rotation.y = lerpAngle(c.mesh.rotation.y, Math.PI, dt * 6);
        animateWalk(c.mesh, false, dt);
      }
    } else if (c.state === 'leaving') {
      const dest = c.mesh.position.z < halfD + 0.8
        ? new THREE.Vector3(0, 0, halfD + 1.8)
        : new THREE.Vector3(c.exitDir, 0, halfD + 2.4);
      if (moveCharacterToward(c.mesh, dest, 3.0, dt) && Math.abs(c.mesh.position.x) > 20) {
        worldRefs.scene.remove(c.mesh);
        customers.splice(i, 1);
      }
    }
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

    player = attachCharacterRig(createChibiMesh(0xf5f0e6, 0x3b2618, 0x6b4c35, false));
    playerHeldBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.45, 0.58), new THREE.MeshStandardMaterial({ color: 0x93c5fd }));
    playerHeldBox.position.set(0, 1.0, 0.55);
    playerHeldBox.visible = false;
    player.add(playerHeldBox);
    player.position.set(0, 0, 1.5);
    scene.add(player);
    canvas.addEventListener('pointerdown', e => {
      sfx.init();
      isDragging = true;
      lastMouseX = e.clientX;
      dragDistance = 0;
      if (state.buildMode && state.started && raycaster) {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const candidates = [
          ...worldRefs.movables.map(m => ({ kind: 'decor', obj: m })),
          ...worldRefs.racks.filter(r => r.group.visible).map(r => ({ kind: 'rack', obj: r.group, ref: r })),
          ...worldRefs.stockBoxes.filter(b => b.group.visible).map(b => ({ kind: 'stock', obj: b.group, ref: b }))
        ];
        const hit = candidates.find(c => raycaster.intersectObject(c.obj, true).length > 0);
        if (hit) {
          state.selectedMovable = hit.obj;
          if (copiedColor && hit.kind === 'decor' && hit.obj.material?.color) {
            hit.obj.material.color.set(copiedColor);
            copiedColor = null;
          }
          isDraggingBuildItem = true;
          sfx.pickup();
        }
      }
    });
    window.addEventListener('pointermove', e => {
      if (!isDragging) return;
      if (isDraggingBuildItem && state.selectedMovable && state.buildMode && worldRefs.floorMesh) {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObject(worldRefs.floorMesh);
        if (hits.length > 0) {
          const p = hits[0].point;
          const hw = (worldRefs.halfW ?? HALF_W) - 0.6;
          const hd = (worldRefs.halfD ?? HALF_D) - 0.6;
          const snap = v => state.gridAssist ? Math.floor(v) + 0.5 : v;
          state.selectedMovable.position.x = Math.max(-hw, Math.min(hw, snap(p.x)));
          state.selectedMovable.position.z = Math.max(-hd, Math.min(hd, snap(p.z)));
          const rack = worldRefs.racks.find(r => r.group === state.selectedMovable);
          if (rack) rack.pos.copy(state.selectedMovable.position);
          const box = worldRefs.stockBoxes.find(b => b.group === state.selectedMovable);
          if (box) box.pos.copy(state.selectedMovable.position);
        }
        dragDistance += 10;
        return;
      }
      const dx = e.clientX - lastMouseX;
      lastMouseX = e.clientX;
      dragDistance += Math.abs(dx);
      state.targetCameraAngle -= dx * 0.0065;
    });
    window.addEventListener('pointerup', e => {
      if (isDraggingBuildItem) {
        isDraggingBuildItem = false;
        isDragging = false;
        sfx.restock();
        if (window.scheduleCloudSave) window.scheduleCloudSave();
        return;
      }
      if (isDragging && dragDistance < 6 && state.started && worldRefs.floorMesh && !state.buildMode) {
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
        { id: 'cashier', title: 'Hire Cashier NPC', desc: 'Auto checkout', cost: 220, owned: Boolean(cashierNPC), fn: () => hireCashierNPC() },
        { id: 'restocker', title: 'Hire Restocker NPC', desc: 'Auto restock', cost: 300, owned: Boolean(restockerNPC), fn: () => hireRestockerNPC() },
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

    window.gameAPI = { state, CATEGORIES, updateHUD, openDailyReport, startNextDay, hireCashierNPC, hireRestockerNPC, sfx };
    window.gameReady = true;
    sceneRef = scene;
    setLoadingProgress(100, 'Ready!');
    setTimeout(hideLoadingScreen, 250);
    animate(scene);
    let moving = false;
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
        const wx = ix * c + iz * s;
        const wz = -ix * s + iz * c;
        player.position.x += wx * 5.4 * dt;
        player.position.z += wz * 5.4 * dt;
        player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(wx, wz), dt * 10);
        player.userData.speed = 5.4;
        moving = true;
      } else if (state.playerTarget) {
        moving = !moveCharacterToward(player, state.playerTarget, 5.4, dt);
        if (!moving) state.playerTarget = null;
      } else {
        player.userData.speed = 0;
      }
      const playerHalfW = worldRefs.halfW ?? HALF_W;
      const playerHalfD = worldRefs.halfD ?? HALF_D;
      player.position.x = Math.max(-playerHalfW + 0.7, Math.min(playerHalfW - 0.7, player.position.x));
      player.position.z = Math.max(-playerHalfD + 0.7, Math.min(playerHalfD - 0.7, player.position.z));
      animateWalk(player, moving, dt);
      playerHeldBox.visible = Boolean(state.heldItem);
      if (state.heldItem) playerHeldBox.material.color.setHex(CATEGORIES[state.heldItem].boxColor);

      updateCustomers(dt);
      updateNPCs(dt);
      updatePedestrians(dt);
      updateInteractions(dt);
      state.dayTimer += dt;
      if (state.dayTimer >= state.dayDuration) { state.dayTimer = 0; openDailyReport(); }
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) { spawnCustomer(); state.spawnTimer = Math.max(2.0, 5.5 - state.marketingLevel * 0.6); }
    } else if (player) {
      animateWalk(player, false, dt);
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
