// GORESIM maps — white glass lab + warehouse. Builders return axis-aligned
// colliders ({x0,x1,z0,z1}) and a group to raycast against.
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function labFloorTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#eef1f4'; g.fillRect(0, 0, w, h);
    const tile = 128;
    for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) {
      const v = rand(-7, 7) | 0;
      g.fillStyle = `rgb(${234 + v},${238 + v},${242 + v})`;
      g.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      g.fillStyle = 'rgba(120,130,140,0.55)';
      g.fillRect(x, y, tile, 2); g.fillRect(x, y, 2, tile);
    }
    for (let i = 0; i < 240; i++) { // scuffs
      g.fillStyle = `rgba(90,100,110,${rand(0.03, 0.1)})`;
      g.beginPath(); g.arc(rand(0, w), rand(0, h), rand(1, 6), 0, 7); g.fill();
    }
  }, 8, 6);
}
function concreteTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#4a4b4d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = rand(58, 96) | 0;
      g.fillStyle = `rgba(${v},${v},${v + 3},${rand(0.15, 0.5)})`;
      g.fillRect(rand(0, w), rand(0, h), rand(1, 5), rand(1, 5));
    }
    for (let i = 0; i < 22; i++) { // stains
      const x = rand(0, w), y = rand(0, h), r = rand(18, 70);
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, `rgba(28,28,30,${rand(0.12, 0.3)})`); gr.addColorStop(1, 'rgba(28,28,30,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(20,20,22,0.6)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 256); g.lineTo(w, 256); g.moveTo(256, 0); g.lineTo(256, h); g.stroke();
  }, 6, 4);
}
function corrugatedTex(base = '#5a6068') {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const gr = g.createLinearGradient(x, 0, x + 32, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0.05)');
      g.fillStyle = gr; g.fillRect(x, 0, 32, h);
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(30,30,32,${rand(0.05, 0.22)})`;
      g.fillRect(rand(0, w), rand(0, h), rand(1, 4), rand(6, 30));
    }
  }, 6, 1);
}
function hazardSignTex(text, sub, bg = '#c81623') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#fff'; g.fillRect(8, 8, 240, 112);
  g.fillStyle = '#14161a'; g.font = '900 34px system-ui'; g.textAlign = 'center';
  g.fillText(text, 128, 58);
  g.font = '700 17px system-ui'; g.fillStyle = '#b3121f';
  g.fillText(sub, 128, 88);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const MAT = {
  labWall: new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.55, metalness: 0.05 }),
  labTrim: new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.4, metalness: 0.6 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9c0c9, roughness: 0.32, metalness: 0.9 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x3c4149, roughness: 0.5, metalness: 0.8 }),
  whitePlastic: new THREE.MeshStandardMaterial({ color: 0xe8ebee, roughness: 0.42, metalness: 0.05 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xbfe0ee, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.32, side: THREE.DoubleSide }),
  glassDark: new THREE.MeshStandardMaterial({ color: 0x18222c, roughness: 0.15, metalness: 0.4 }),
  redPaint: new THREE.MeshStandardMaterial({ color: 0xb3121f, roughness: 0.5, metalness: 0.2 }),
  crateWood: new THREE.MeshStandardMaterial({ color: 0x9a744a, roughness: 0.85 }),
  crateDark: new THREE.MeshStandardMaterial({ color: 0x6e5638, roughness: 0.9 }),
  barrelRed: new THREE.MeshStandardMaterial({ color: 0xa8231c, roughness: 0.45, metalness: 0.5 }),
  barrelBlue: new THREE.MeshStandardMaterial({ color: 0x2456a8, roughness: 0.45, metalness: 0.5 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x141519, roughness: 0.95 }),
};

export function makeBarrel(explosive = true) {
  const g = new THREE.Group();
  const mat = explosive ? MAT.barrelRed : MAT.barrelBlue;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.92, 22), mat);
  body.position.y = 0.46; body.castShadow = body.receiveShadow = true; g.add(body);
  for (const y of [0.18, 0.46, 0.74]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.014, 8, 26), mat);
    rib.rotation.x = Math.PI / 2; rib.position.y = y; rib.castShadow = true; g.add(rib);
  }
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 22), MAT.darkSteel);
  lid.position.y = 0.935; lid.castShadow = true; g.add(lid);
  if (explosive) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.308, 0.308, 0.1, 22, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6 }));
    band.position.y = 0.62; g.add(band);
  }
  g.userData.explosive = explosive;
  return g;
}
export function makeCrate(size = 0.62) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.08, rand(0.3, 0.45), rand(0.32, 0.45)), roughness: 0.85 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), m);
  box.position.y = size / 2; box.castShadow = box.receiveShadow = true; g.add(box);
  const edge = MAT.crateDark;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, size, 0.05), edge);
    post.position.set(x * (size / 2 - 0.025), size / 2, z * (size / 2 - 0.025)); post.castShadow = true; g.add(post);
  }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(size * 1.02, 0.04, size * 1.02), edge);
  lid.position.y = size - 0.02; lid.castShadow = true; g.add(lid);
  return g;
}

class MapBuilder {
  constructor() {
    this.group = new THREE.Group();
    this.colliders = [];
  }
  box(w, h, d, x, y, z, mat, collide = true, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
    if (collide) {
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
      this.colliders.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
    }
    return m;
  }
  cyl(rt, rb, h, x, y, z, mat, collide = false, seg = 20) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
    if (collide) this.colliders.push({ x0: x - rb, x1: x + rb, z0: z - rb, z1: z + rb });
    return m;
  }
}

export function buildLab() {
  const B = new MapBuilder();
  const W = 24, D = 18, H = 3.6; // room size
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: labFloorTex(), roughness: 0.32, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; B.group.add(floor);
  // red zone markings painted into a second plane
  const zoneTex = canvasTex(512, 384, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(184,18,31,0.85)'; g.lineWidth = 7;
    g.strokeRect(96, 84, 320, 216);
    g.fillStyle = 'rgba(184,18,31,0.85)'; g.font = '900 26px system-ui'; g.textAlign = 'center';
    g.fillText('ЗОНА ИСПЫТАНИЙ', w / 2, 66);
    g.save(); g.translate(w / 2, h - 40); g.fillText('GORESIM LAB · 07', 0, 0); g.restore();
  });
  const zone = new THREE.Mesh(new THREE.PlaneGeometry(W, D),
    new THREE.MeshBasicMaterial({ map: zoneTex, transparent: true, depthWrite: false }));
  zone.rotation.x = -Math.PI / 2; zone.position.y = 0.004; zone.renderOrder = 1; B.group.add(zone);
  // perimeter walls
  B.box(W, H, 0.3, 0, H / 2, -D / 2 - 0.15, MAT.labWall);
  B.box(W, H, 0.3, 0, H / 2, D / 2 + 0.15, MAT.labWall);
  B.box(0.3, H, D, -W / 2 - 0.15, H / 2, 0, MAT.labWall);
  B.box(0.3, H, D, W / 2 + 0.15, H / 2, 0, MAT.labWall);
  // grey base trim + dark window band
  for (const s of [-1, 1]) {
    B.box(W, 0.35, 0.06, 0, 0.18, s * (D / 2 - 0.03), MAT.labTrim, false);
    B.box(0.06, 0.35, D, s * (W / 2 - 0.03), 0.18, 0, MAT.labTrim, false);
    B.box(W, 0.8, 0.05, 0, 2.55, s * (D / 2 - 0.02), MAT.glassDark, false);
    B.box(0.05, 0.8, D, s * (W / 2 - 0.02), 2.55, 0, MAT.glassDark, false);
  }
  // entrance doors (south)
  B.box(2.2, 2.6, 0.12, 0, 1.3, D / 2 - 0.05, MAT.steel, false);
  B.box(0.06, 2.6, 0.14, 0, 1.3, D / 2 - 0.05, MAT.darkSteel, false);
  // ceiling + light panels
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), MAT.labWall);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; B.group.add(ceil);
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4fbff, emissiveIntensity: 2.4 });
  for (const px of [-7.5, -2.5, 2.5, 7.5]) for (const pz of [-4.5, 0, 4.5]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.9), panelMat);
    p.position.set(px, H - 0.05, pz); B.group.add(p);
  }
  // central glass containment (U-shape, opening south)
  const gh = 2.6;
  B.box(9, gh, 0.08, 0, gh / 2, -3.4, MAT.glass);
  B.box(0.08, gh, 6.4, -4.5, gh / 2, -0.4, MAT.glass);
  B.box(0.08, gh, 6.4, 4.5, gh / 2, -0.4, MAT.glass);
  B.box(9.2, 0.12, 0.24, 0, gh + 0.02, -3.4, MAT.steel);
  B.box(0.24, 0.12, 6.6, -4.5, gh + 0.02, -0.4, MAT.steel);
  B.box(0.24, 0.12, 6.6, 4.5, gh + 0.02, -0.4, MAT.steel);
  for (const px of [-4.5, -1.5, 1.5, 4.5]) B.box(0.16, gh, 0.16, px, gh / 2, -3.4, MAT.steel, false);
  // containment pods inside
  for (const px of [-2.6, 2.6]) {
    B.cyl(0.85, 0.95, 0.25, px, 0.12, -2.2, MAT.darkSteel, true);
    const pod = B.cyl(0.78, 0.78, 2.1, px, 1.3, -2.2, MAT.glass);
    pod.castShadow = false;
    B.cyl(0.85, 0.85, 0.12, px, 2.42, -2.2, MAT.steel);
    B.cyl(0.1, 0.1, 0.18, px, 2.57, -2.2, MAT.redPaint);
  }
  // lab tables row (north) + side benches
  for (const tx of [-5.5, -2.75, 2.75, 5.5]) {
    B.box(2.4, 0.08, 1.0, tx, 0.92, -6.4, MAT.steel);
    for (const [lx, lz] of [[-1.1, -0.4], [1.1, -0.4], [-1.1, 0.4], [1.1, 0.4]])
      B.box(0.08, 0.88, 0.08, tx + lx, 0.44, -6.4 + lz, MAT.darkSteel, false);
    B.box(0.5, 0.35, 0.4, tx - 0.6, 1.14, -6.6, MAT.whitePlastic, false);
    B.box(0.34, 0.28, 0.3, tx + 0.5, 1.1, -6.2, MAT.glassDark, false);
  }
  // colliders for tables (full footprint)
  for (const tx of [-5.5, -2.75, 2.75, 5.5]) B.colliders.push({ x0: tx - 1.2, x1: tx + 1.2, z0: -6.9, z1: -5.9 });
  // pillars
  for (const [px, pz] of [[-8, -4], [8, -4], [-8, 4], [8, 4], [-8, 0], [8, 0]]) {
    B.box(0.55, H, 0.55, px, H / 2, pz, MAT.whitePlastic);
    B.box(0.65, 0.3, 0.65, px, 0.15, pz, MAT.labTrim, false);
  }
  // signs
  const sign1 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2),
    new THREE.MeshBasicMaterial({ map: hazardSignTex('БИОЛАБОРАТОРИЯ', 'ОСТОРОЖНО · ЗОНА 07') }));
  sign1.position.set(0, 2.2, -D / 2 + 0.03); B.group.add(sign1);
  const sign2 = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0),
    new THREE.MeshBasicMaterial({ map: hazardSignTex('GORESIM', 'НЕ ОТКРЫВАТЬ КАМЕPЫ', '#14161a') }));
  sign2.position.set(-W / 2 + 0.03, 2.1, 0); sign2.rotation.y = Math.PI / 2; B.group.add(sign2);
  // ceiling pipes
  for (let i = 0; i < 3; i++) {
    const pipe = B.cyl(0.09, 0.09, W - 1, 0, H - 0.35 - i * 0.22, -D / 2 + 1.2 + i * 0.3, MAT.steel, false);
    pipe.rotation.z = Math.PI / 2;
  }
  // props: crates + barrels corners
  const crateSpots = [[-10, -7], [-10, -6.2], [-10.6, -6.6], [9.8, 6.8], [10.6, 6]];
  for (const [cx, cz] of crateSpots) {
    const c = makeCrate(0.62); c.position.set(cx, 0, cz); c.rotation.y = rand(-0.3, 0.3);
    B.group.add(c); B.colliders.push({ x0: cx - 0.45, x1: cx + 0.45, z0: cz - 0.45, z1: cz + 0.45 });
  }
  for (const [bx, bz] of [[10.4, -7.6], [-10.4, 7.6]]) {
    const b = makeBarrel(true); b.position.set(bx, 0, bz); B.group.add(b);
    B.colliders.push({ x0: bx - 0.32, x1: bx + 0.32, z0: bz - 0.32, z1: bz + 0.32 });
  }
  B.group.userData.floorY = 0;
  return {
    group: B.group, colliders: B.colliders,
    bounds: { x: 11.75, z: 8.75 }, // playable half-extents (walls sit just outside)
    spawnPoint: new THREE.Vector3(0, 0, 6.4),
    fog: new THREE.Fog(0xdfe8ee, 26, 60),
    hemi: new THREE.HemisphereLight(0xeaf4ff, 0x8a939c, 0.85),
    keyLight: (() => {
      const d = new THREE.DirectionalLight(0xffffff, 2.1);
      d.position.set(8, 11, 6); d.castShadow = true;
      d.shadow.mapSize.set(2048, 2048);
      d.shadow.camera.left = -14; d.shadow.camera.right = 14;
      d.shadow.camera.top = 12; d.shadow.camera.bottom = -12;
      d.shadow.camera.far = 40; d.shadow.bias = -0.0004; d.shadow.normalBias = 0.02;
      return d;
    })(),
    spots: [],
  };
}

export function buildWarehouse() {
  const B = new MapBuilder();
  const W = 28, D = 20, H = 5;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 0.9, metalness: 0.02 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; B.group.add(floor);
  const corr = new THREE.MeshStandardMaterial({ map: corrugatedTex('#5d646d'), roughness: 0.6, metalness: 0.55 });
  const corrRust = new THREE.MeshStandardMaterial({ map: corrugatedTex('#6d5a48'), roughness: 0.8, metalness: 0.3 });
  B.box(W, H, 0.25, 0, H / 2, -D / 2 - 0.12, corr);
  B.box(W, H, 0.25, 0, H / 2, D / 2 + 0.12, corrRust);
  B.box(0.25, H, D, -W / 2 - 0.12, H / 2, 0, corr);
  B.box(0.25, H, D, W / 2 + 0.12, H / 2, 0, corrRust);
  // roof beams (open dark ceiling)
  for (let i = -2; i <= 2; i++) B.box(W, 0.3, 0.25, 0, H - 0.2, i * 4, MAT.darkSteel, false);
  // roller door on north wall
  const doorTex = corrugatedTex('#7d8894');
  const door = new THREE.Mesh(new THREE.BoxGeometry(5, 3.4, 0.1),
    new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.45, metalness: 0.7 }));
  door.position.set(-6, 1.7, -D / 2 + 0.05); door.castShadow = door.receiveShadow = true; B.group.add(door);
  // containers
  const contMat = (col) => new THREE.MeshStandardMaterial({ map: corrugatedTex(col), roughness: 0.55, metalness: 0.6 });
  B.box(6, 2.6, 2.4, -8.5, 1.3, -6.5, contMat('#8a4a34'));
  B.box(6, 2.6, 2.4, -8.5, 3.9, -6.5, contMat('#34608a'));
  B.box(2.4, 2.6, 6, 10, 1.3, -4.5, contMat('#4a7a3c'));
  B.box(6, 2.6, 2.4, 7.5, 1.3, 7.8, contMat('#7a6a34'));
  // shelving racks east wall
  for (let r = 0; r < 3; r++) {
    const cz = -4 + r * 4.2;
    for (const lvl of [0.5, 1.6, 2.7]) {
      B.box(0.9, 0.07, 3.6, 12.6, lvl, cz, MAT.darkSteel, false);
      for (let k = 0; k < 3; k++) {
        const c = makeCrate(0.55);
        c.position.set(12.6, lvl + 0.04, cz - 1.1 + k * 1.1); c.rotation.y = rand(-0.15, 0.15);
        B.group.add(c);
      }
    }
    B.colliders.push({ x0: 12.1, x1: 13.1, z0: cz - 1.9, z1: cz + 1.9 });
  }
  // crate stacks
  const stacks = [[-3, 6.5], [2.5, 5], [-11, 2], [5.5, -7]];
  for (const [sx, sz] of stacks) {
    for (let i = 0; i < 3; i++) {
      const c = makeCrate(rand(0.55, 0.7));
      c.position.set(sx + rand(-0.15, 0.15), i * 0.62, sz + rand(-0.15, 0.15));
      c.rotation.y = rand(-0.35, 0.35); B.group.add(c);
    }
    B.colliders.push({ x0: sx - 0.55, x1: sx + 0.55, z0: sz - 0.55, z1: sz + 0.55 });
  }
  // barrels cluster (explosive) + tires
  for (const [bx, bz] of [[-5, -8], [-4.3, -8.2], [-4.65, -7.4], [11.5, 7.5]]) {
    const b = makeBarrel(true); b.position.set(bx, 0, bz); B.group.add(b);
    B.colliders.push({ x0: bx - 0.32, x1: bx + 0.32, z0: bz - 0.32, z1: bz + 0.32 });
  }
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.13, 10, 22), MAT.tire);
    t.rotation.x = Math.PI / 2; t.position.set(12, 0.14 + i * 0.26, 5.5);
    t.castShadow = t.receiveShadow = true; B.group.add(t);
  }
  B.colliders.push({ x0: 11.5, x1: 12.5, z0: 5, z1: 6 });
  // hanging lamps
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffc98a, emissiveIntensity: 2.2 });
  const spots = [];
  for (const [lx, lz] of [[-6, -3], [4, 2], [-2, 6]]) {
    B.cyl(0.02, 0.02, 1.1, lx, H - 0.6, lz, MAT.darkSteel, false);
    const shade = B.cyl(0.08, 0.34, 0.24, lx, H - 1.25, lz, MAT.darkSteel);
    shade.castShadow = false;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), lampMat);
    bulb.position.set(lx, H - 1.38, lz); B.group.add(bulb);
    const sp = new THREE.SpotLight(0xffd9a0, 60, 22, 0.85, 0.5, 1.4);
    sp.position.set(lx, H - 1.3, lz);
    sp.target.position.set(lx, 0, lz);
    B.group.add(sp, sp.target);
    spots.push(sp);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5),
    new THREE.MeshBasicMaterial({ map: hazardSignTex('СКЛАД №7', 'ВЗРЫВООПАСНО · БАРРЕЛИ!', '#8a5a10') }));
  sign.position.set(3.5, 2.6, -D / 2 + 0.03); B.group.add(sign);
  B.group.userData.floorY = 0;
  return {
    group: B.group, colliders: B.colliders,
    bounds: { x: 13.7, z: 9.7 },
    spawnPoint: new THREE.Vector3(0, 0, 7.5),
    fog: new THREE.Fog(0x14161a, 18, 46),
    hemi: new THREE.HemisphereLight(0x8a97ad, 0x2a241d, 0.5),
    keyLight: (() => {
      const d = new THREE.DirectionalLight(0xbfd0e8, 0.55);
      d.position.set(-10, 14, -6); d.castShadow = true;
      d.shadow.mapSize.set(2048, 2048);
      d.shadow.camera.left = -16; d.shadow.camera.right = 16;
      d.shadow.camera.top = 13; d.shadow.camera.bottom = -13;
      d.shadow.camera.far = 45; d.shadow.bias = -0.0004; d.shadow.normalBias = 0.03;
      return d;
    })(),
    spots,
  };
}

export const PROPS = {
  barrel: () => makeBarrel(true),
  crate: () => makeCrate(0.62),
};
export const PROP_RADIUS = { barrel: 0.34, crate: 0.46 };
