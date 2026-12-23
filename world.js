const SHOP_W = 18;
const SHOP_D = 16;
const HALF_W = SHOP_W / 2;
const HALF_D = SHOP_D / 2;

const worldRefs = {
  scene: null,
  camera: null,
  renderer: null,
  shopW: SHOP_W,
  shopD: SHOP_D,
  halfW: HALF_W,
  halfD: HALF_D,
  floorMesh: null,
  gridHelper: null,
  floor2Group: null,
  shopSignMesh: null,
  racks: [],
  stockBoxes: [],
  movables: [],
  particles: [],
  checkoutZone: new THREE.Vector3(-4.8, 0, 2.5),
  checkoutFrontQueue: new THREE.Vector3(-4.8, 0, 4.7)
};

function setShopBounds(width, depth) {
  worldRefs.shopW = width;
  worldRefs.shopD = depth;
  worldRefs.halfW = width / 2;
  worldRefs.halfD = depth / 2;

  if (worldRefs.floorMesh) {
    worldRefs.floorMesh.geometry.dispose();
    worldRefs.floorMesh.geometry = new THREE.PlaneGeometry(width, depth);
  }
  if (worldRefs.gridHelper && worldRefs.scene) {
    const visible = worldRefs.gridHelper.visible;
    worldRefs.scene.remove(worldRefs.gridHelper);
    worldRefs.gridHelper = new THREE.GridHelper(width, width, 0x2d6a4f, 0x8c7a6b);
    worldRefs.gridHelper.position.y = 0.02;
    worldRefs.gridHelper.visible = visible;
    worldRefs.scene.add(worldRefs.gridHelper);
  }
  if (worldRefs.floor2Group && worldRefs.floor2Group.children[0]) {
    const slab2 = worldRefs.floor2Group.children[0];
    slab2.geometry.dispose();
    slab2.geometry = new THREE.BoxGeometry(width, 0.24, depth);
  }
}

function createWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8a27c';
  ctx.fillRect(0, 0, 512, 512);
  const plankH = 32;
  for (let y = 0; y < 512; y += plankH) {
    const shade = (Math.random() - 0.5) * 18;
    ctx.fillStyle = `rgb(${200 + shade}, ${160 + shade}, ${120 + shade})`;
    ctx.fillRect(0, y, 512, plankH - 1);
    ctx.strokeStyle = 'rgba(110, 75, 45, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createAwningTexture(a = '#2d6a4f', b = '#faf3e8') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (Math.floor(x / 32) % 2 === 0) ? a : b;
    ctx.fillRect(x, 0, 32, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createSignTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d6a4f';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((text || 'AHZ INDIE GAME').slice(0, 22), 256, 66);
  return new THREE.CanvasTexture(c);
}

function updateShopSignTexture(shopName) {
  const mesh = worldRefs.shopSignMesh;
  if (!mesh) return;
  if (mesh.material.map) mesh.material.map.dispose();
  mesh.material.map = createSignTexture(shopName);
  mesh.material.needsUpdate = true;
}

function createLabelSprite(text, bg = '#1f2937') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  s.scale.set(2.0, 0.5, 1);
  return s;
}

function addEdgeLines(mesh, color = 0x3a2e28, opacity = 0.35) {
  const line = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, 28),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity })
  );
  mesh.add(line);
}

function createChibiMesh(shirtColor, hairColor, pantsColor, isVIP = false) {
  const g = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.75 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), legMat);
  legL.position.set(-0.13, 0.17, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), legMat);
  legR.position.set(0.13, 0.17, 0);
  legR.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.34), new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 }));
  torso.position.set(0, 0.62, 0);
  torso.castShadow = true;
  addEdgeLines(torso, 0x3a2e28, 0.25);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 18), new THREE.MeshStandardMaterial({ color: 0xfde2cf, roughness: 0.45 }));
  head.scale.set(1.06, 0.94, 0.98);
  head.position.set(0, 1.32, 0);
  head.castShadow = true;

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.55 }));
  hair.position.set(0, 1.38, -0.04);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x3b2618 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), eyeMat);
  eyeL.position.set(-0.15, 1.32, 0.35);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), eyeMat);
  eyeR.position.set(0.15, 1.32, 0.35);

  g.add(legL, legR, torso, head, hair, eyeL, eyeR);
  if (isVIP) {
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.4 })
    );
    crown.position.set(0, 1.9, 0);
    g.add(crown);
  }
  return g;
}

function buildShopWorld(scene, categories, shopName) {
  worldRefs.scene = scene;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf0e4cd, roughness: 0.88 });
  const sageMat = new THREE.MeshStandardMaterial({ color: 0xb2c8ad, roughness: 0.86 });

  const ext = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.96 }));
  ext.rotation.x = -Math.PI / 2;
  ext.position.y = -0.08;
  ext.receiveShadow = true;
  scene.add(ext);

  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(58, 0.12, 5.2), new THREE.MeshStandardMaterial({ color: 0xd9d2c7, roughness: 0.9 }));
  sidewalk.position.set(0, -0.05, HALF_D + 2.6);
  scene.add(sidewalk);

  const road = new THREE.Mesh(new THREE.BoxGeometry(70, 0.08, 7.2), new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.92 }));
  road.position.set(0, -0.08, HALF_D + 8.9);
  scene.add(road);

  worldRefs.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(SHOP_W, SHOP_D), new THREE.MeshStandardMaterial({ map: createWoodTexture(), roughness: 0.68 }));
  worldRefs.floorMesh.rotation.x = -Math.PI / 2;
  worldRefs.floorMesh.receiveShadow = true;
  scene.add(worldRefs.floorMesh);

  worldRefs.gridHelper = new THREE.GridHelper(SHOP_W, SHOP_W, 0x2d6a4f, 0x8c7a6b);
  worldRefs.gridHelper.position.y = 0.02;
  worldRefs.gridHelper.visible = false;
  scene.add(worldRefs.gridHelper);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(SHOP_W + 0.4, 4.2, 0.4), wallMat);
  backWall.position.set(0, 2.1, -HALF_D - 0.2);
  addEdgeLines(backWall);
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, SHOP_D + 0.4), sageMat);
  leftWall.position.set(-HALF_W - 0.2, 2.1, 0);
  addEdgeLines(leftWall);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, SHOP_D + 0.4), wallMat);
  rightWall.position.set(HALF_W + 0.2, 0.9, 0);
  addEdgeLines(rightWall);
  scene.add(rightWall);

  worldRefs.floor2Group = new THREE.Group();
  const slab2 = new THREE.Mesh(new THREE.BoxGeometry(SHOP_W, 0.24, SHOP_D), new THREE.MeshStandardMaterial({ map: createWoodTexture(), roughness: 0.72 }));
  slab2.position.set(0, 4.3, 0);
  worldRefs.floor2Group.add(slab2);
  worldRefs.floor2Group.visible = false;
  scene.add(worldRefs.floor2Group);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(SHOP_W - 0.8, 0.2, 1.85), new THREE.MeshStandardMaterial({ map: createAwningTexture('#2d6a4f', '#faf3e8'), roughness: 0.75 }));
  awning.position.set(0, 2.85, HALF_D + 0.9);
  awning.rotation.x = 0.26;
  awning.castShadow = true;
  scene.add(awning);

  worldRefs.shopSignMesh = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.95, 0.26),
    new THREE.MeshStandardMaterial({ map: createSignTexture(shopName), emissive: 0x1b4332, emissiveIntensity: 0.35 })
  );
  worldRefs.shopSignMesh.position.set(0, 3.65, HALF_D + 0.08);
  scene.add(worldRefs.shopSignMesh);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 1.1), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
  counter.position.set(worldRefs.checkoutZone.x, 0.525, worldRefs.checkoutZone.z + 1.0);
  counter.castShadow = true;
  addEdgeLines(counter);
  scene.add(counter);

  const checkLabel = createLabelSprite('CHECKOUT', '#2d6a4f');
  checkLabel.position.set(worldRefs.checkoutZone.x, 2.2, worldRefs.checkoutZone.z + 1.0);
  scene.add(checkLabel);

  const boxCoords = { tshirt: -5.8, cap: -2.9, hoodie: 0, jacket: 2.9, sneaker: 5.8 };
  Object.values(categories).forEach(cat => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 1.05), new THREE.MeshStandardMaterial({ color: cat.boxColor, roughness: 0.7 }));
    m.position.y = 0.36;
    m.castShadow = true;
    addEdgeLines(m, 0x3a2e28, 0.25);
    const lbl = createLabelSprite(`${cat.icon} ${cat.short}`, '#334155');
    lbl.position.set(0, 1.45, 0);
    g.add(m, lbl);
    g.position.set(boxCoords[cat.id], 0, -6.2);
    g.visible = cat.unlocked;
    scene.add(g);
    worldRefs.stockBoxes.push({ id: cat.id, group: g, pos: g.position.clone() });
  });

  [
    { id: 'tshirt', x: 0.2, z: -0.8 },
    { id: 'cap', x: 4.2, z: -0.8 },
    { id: 'hoodie', x: 0.2, z: 2.6 },
    { id: 'jacket', x: 4.2, z: 2.6 },
    { id: 'sneaker', x: -3.6, z: -1.0 }
  ].forEach(spec => {
    const cat = categories[spec.id];
    const g = new THREE.Group();
    const items = [];
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.2, 0.9), new THREE.MeshStandardMaterial({ color: 0xc89a69, roughness: 0.65 }));
    base.position.y = 0.1;
    base.castShadow = true;
    g.add(base);
    for (let i = 0; i < cat.maxStock; i++) {
      const item = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.7, 0.55), new THREE.MeshStandardMaterial({ color: cat.color, roughness: 0.6 }));
      item.position.set(-0.9 + i * 0.36, 0.75, 0);
      item.castShadow = true;
      g.add(item);
      items.push(item);
    }
    const lbl = createLabelSprite(`${cat.icon} ${cat.unlocked ? 4 : 0}/${cat.maxStock}`, '#1e293b');
    lbl.position.set(0, 2.0, 0);
    g.add(lbl);
    g.position.set(spec.x, 0, spec.z);
    g.visible = cat.unlocked;
    scene.add(g);
    worldRefs.racks.push({ id: spec.id, group: g, pos: g.position.clone(), stock: cat.unlocked ? 4 : 0, maxStock: cat.maxStock, items, label: lbl });
  });
}

function updateRackVisuals(rack, categories) {
  const cat = categories[rack.id];
  rack.items.forEach((m, idx) => { m.visible = idx < rack.stock; });
  const bg = rack.stock === 0 ? '#dc2626' : (rack.stock <= 2 ? '#d97706' : '#1e293b');
  const next = createLabelSprite(`${cat.icon} ${rack.stock}/${rack.maxStock}`, bg);
  next.position.copy(rack.label.position);
  rack.group.remove(rack.label);
  rack.label = next;
  rack.group.add(next);
}