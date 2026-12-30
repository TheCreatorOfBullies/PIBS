// GORESIM weapons — detailed procedural models (primitives + PBR-ish mats).
// Local space: +Z = barrel forward, +Y = up, origin at the right-hand grip.
import * as THREE from 'three';

export const WEAPON_DEFS = [
  { id: 'portal', name: 'Портал', short: 'ПОРТАЛ', icon: 'sparkles' },
  { id: 'pistol', name: 'Пистолет', short: 'ПИСТОЛЕТ', icon: 'crosshair', kind: 'gun', dmg: 38, rof: 240, auto: false, mag: 12, reload: 850, pellets: 1, spread: 0.005, kick: 0.014, sfx: 'pistol', muzzleSize: 0.3 },
  { id: 'rifle', name: 'Винтовка', short: 'ВИНТОВКА', icon: 'target', kind: 'gun', dmg: 30, rof: 108, auto: true, mag: 30, reload: 1450, pellets: 1, spread: 0.013, kick: 0.02, sfx: 'rifle', muzzleSize: 0.36 },
  { id: 'shotgun', name: 'Дробовик', short: 'ДРОБОВИК', icon: 'shell', kind: 'gun', dmg: 13, rof: 780, auto: false, mag: 6, reload: 1900, pellets: 9, spread: 0.05, kick: 0.055, sfx: 'shotgun', muzzleSize: 0.55 },
  { id: 'smg', name: 'ПП', short: 'ПП', icon: 'zap', kind: 'gun', dmg: 17, rof: 64, auto: true, mag: 40, reload: 1200, pellets: 1, spread: 0.024, kick: 0.012, sfx: 'smg', muzzleSize: 0.3 },
  { id: 'bat', name: 'Бита', short: 'БИТА', icon: 'club', kind: 'melee', dmg: 55, range: 2.0, swing: 380, knock: 9, icon2: 'hammer' },
  { id: 'katana', name: 'Катана', short: 'КАТАНА', icon: 'sword', kind: 'melee', dmg: 85, range: 2.3, swing: 260, knock: 4, bleed: true },
  { id: 'sledge', name: 'Кувалда', short: 'КУВАЛДА', icon: 'hammer', kind: 'melee', dmg: 120, range: 2.1, swing: 520, knock: 16 },
  { id: 'saw', name: 'Циркулярная пила', short: 'ПИЛА', icon: 'disc-3', kind: 'melee', saw: true, dmg: 95, range: 1.75, swing: 0, knock: 2 },
];

const M = {
  gunmetal: new THREE.MeshStandardMaterial({ color: 0x2b2e35, metalness: 0.85, roughness: 0.36 }),
  gunmetal2: new THREE.MeshStandardMaterial({ color: 0x3a3e46, metalness: 0.9, roughness: 0.3 }),
  polymer: new THREE.MeshStandardMaterial({ color: 0x17181c, metalness: 0.15, roughness: 0.72 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0e0f11, metalness: 0.05, roughness: 0.95 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec8, metalness: 1.0, roughness: 0.24 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x4a4f58, metalness: 1.0, roughness: 0.42 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1.0, roughness: 0.32 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5a33, metalness: 0.0, roughness: 0.78 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x5d3b1f, metalness: 0.0, roughness: 0.85 }),
  blade: new THREE.MeshStandardMaterial({ color: 0xd9e0ea, metalness: 1.0, roughness: 0.13 }),
  glowViolet: new THREE.MeshStandardMaterial({ color: 0x2a0a44, emissive: 0x8a5cff, emissiveIntensity: 2.6, metalness: 0.2, roughness: 0.4 }),
  glowCyan: new THREE.MeshStandardMaterial({ color: 0x06222a, emissive: 0x37d5f0, emissiveIntensity: 1.8, metalness: 0.2, roughness: 0.4 }),
  redDot: new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2211, emissiveIntensity: 2.2 }),
};

function box(w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(r1, r2, len, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 18) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function sph(r, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}
function finish(g, muzzlePos, foreGrip = null, gripPos = null) {
  const mz = new THREE.Object3D(); mz.position.copy(muzzlePos); g.add(mz);
  g.userData.muzzle = mz;
  if (foreGrip) {
    const fg = new THREE.Object3D(); fg.position.copy(foreGrip); g.add(fg);
    g.userData.foreGrip = fg;
  }
  g.userData.grip = gripPos ? gripPos.clone() : new THREE.Vector3(0, -0.015, 0.03);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

function buildPistol() {
  const g = new THREE.Group();
  // frame + slide
  g.add(box(0.028, 0.03, 0.17, M.gunmetal, 0, 0.012, 0.045));            // frame
  g.add(box(0.03, 0.026, 0.185, M.gunmetal2, 0, 0.038, 0.045));          // slide
  for (let i = 0; i < 6; i++) g.add(box(0.032, 0.02, 0.004, M.gunmetal, 0, 0.036, -0.03 + i * 0.012)); // rear serrations
  for (let i = 0; i < 4; i++) g.add(box(0.032, 0.02, 0.004, M.gunmetal, 0, 0.036, 0.11 + i * 0.011));  // front serrations
  g.add(cyl(0.0085, 0.0085, 0.02, M.darkSteel, 0, 0.036, 0.145, Math.PI / 2)); // barrel crown
  g.add(box(0.006, 0.05, 0.012, M.gunmetal, 0, 0.03, 0.132));            // front sight blade area
  g.add(box(0.004, 0.014, 0.006, M.gunmetal, 0, 0.058, 0.125));          // front sight post
  g.add(box(0.02, 0.012, 0.008, M.gunmetal, 0, 0.057, -0.042));          // rear sight
  // grip (angled back)
  const grip = box(0.03, 0.11, 0.052, M.polymer, 0, -0.048, -0.018, 0.21);
  g.add(grip);
  for (let i = 0; i < 4; i++) g.add(box(0.032, 0.006, 0.05, M.rubber, 0, -0.025 - i * 0.022, -0.012 - i * 0.005, 0.21));
  g.add(box(0.034, 0.012, 0.058, M.gunmetal2, 0, -0.104, -0.03, 0.21));  // mag baseplate
  // trigger guard + trigger
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0035, 8, 20, Math.PI), M.gunmetal);
  guard.position.set(0, -0.012, 0.035); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.castShadow = true;
  g.add(guard);
  g.add(box(0.007, 0.026, 0.008, M.darkSteel, 0, -0.014, 0.028, 0.3));
  // hammer + beavertail + controls
  g.add(box(0.01, 0.02, 0.014, M.darkSteel, 0, 0.045, -0.052, -0.5));
  g.add(box(0.024, 0.01, 0.03, M.gunmetal2, 0, 0.008, -0.055));
  g.add(cyl(0.004, 0.004, 0.04, M.steel, 0, 0.02, -0.02, 0, 0, Math.PI / 2));
  g.add(box(0.008, 0.012, 0.02, M.darkSteel, 0.018, 0.028, -0.01));      // slide stop
  return finish(g, new THREE.Vector3(0, 0.036, 0.16), null, new THREE.Vector3(0, -0.055, -0.02));
}

function buildRifle() {
  const g = new THREE.Group();
  g.add(box(0.034, 0.045, 0.24, M.gunmetal, 0, 0.01, -0.02));            // lower receiver
  g.add(box(0.038, 0.04, 0.26, M.gunmetal2, 0, 0.048, -0.01));           // upper receiver
  g.add(box(0.02, 0.018, 0.05, M.darkSteel, 0.024, 0.045, 0.02));        // ejection port cover
  g.add(cyl(0.011, 0.011, 0.3, M.darkSteel, 0, 0.055, 0.27, Math.PI / 2)); // barrel
  const hg = cyl(0.024, 0.024, 0.24, M.polymer, 0, 0.052, 0.26, Math.PI / 2, 0, 0, 8); // handguard (octagonal)
  g.add(hg);
  for (let i = 0; i < 5; i++) g.add(box(0.05, 0.008, 0.012, M.gunmetal, 0, 0.078, 0.18 + i * 0.04)); // top rail ribs
  g.add(cyl(0.016, 0.016, 0.055, M.darkSteel, 0, 0.055, 0.44, Math.PI / 2)); // muzzle brake
  for (let i = 0; i < 3; i++) g.add(box(0.036, 0.01, 0.008, M.gunmetal, 0, 0.06, 0.435 + i * 0.014));
  g.add(box(0.008, 0.045, 0.014, M.gunmetal, 0, 0.095, 0.36));           // front sight post housing
  g.add(box(0.005, 0.02, 0.006, M.gunmetal, 0, 0.122, 0.36));
  g.add(box(0.03, 0.035, 0.06, M.gunmetal, 0, 0.085, -0.09));            // carry handle / rear sight block
  g.add(box(0.005, 0.018, 0.008, M.redDot, 0, 0.105, -0.09));            // rear aperture hint
  g.add(box(0.05, 0.012, 0.03, M.darkSteel, 0, 0.068, -0.16));           // charging handle
  // grip + trigger
  g.add(box(0.03, 0.095, 0.045, M.polymer, 0, -0.045, -0.045, 0.28));
  g.add(box(0.032, 0.008, 0.048, M.rubber, 0, -0.07, -0.05, 0.28));
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 8, 20, Math.PI), M.gunmetal);
  guard.position.set(0, -0.022, 0.005); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.castShadow = true;
  g.add(guard);
  // curved magazine
  g.add(box(0.026, 0.09, 0.055, M.gunmetal2, 0, -0.075, 0.045, 0.12));
  g.add(box(0.026, 0.09, 0.055, M.gunmetal2, 0, -0.145, 0.062, 0.32));
  g.add(box(0.03, 0.014, 0.06, M.darkSteel, 0, -0.185, 0.075, 0.32));
  // stock
  g.add(box(0.032, 0.055, 0.16, M.polymer, 0, 0.015, -0.22));
  g.add(box(0.028, 0.09, 0.03, M.rubber, 0, 0.0, -0.305));               // buttpad
  g.add(box(0.02, 0.02, 0.08, M.darkSteel, 0, -0.03, -0.2));             // buffer tube hint
  return finish(g, new THREE.Vector3(0, 0.055, 0.475), new THREE.Vector3(0, 0.02, 0.3), new THREE.Vector3(0, -0.06, -0.05));
}

function buildShotgun() {
  const g = new THREE.Group();
  g.add(box(0.04, 0.055, 0.2, M.gunmetal, 0, 0.0, -0.05));               // receiver
  g.add(cyl(0.0135, 0.0135, 0.52, M.darkSteel, 0, 0.032, 0.3, Math.PI / 2)); // barrel
  g.add(cyl(0.011, 0.011, 0.44, M.gunmetal2, 0, 0.004, 0.26, Math.PI / 2));  // mag tube
  const pump = cyl(0.021, 0.021, 0.11, M.woodDark, 0, 0.004, 0.33, Math.PI / 2); // pump
  g.add(pump);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0035, 8, 20), M.wood);
    rib.position.set(0, 0.004, 0.295 + i * 0.024); rib.castShadow = true; g.add(rib);
  }
  g.add(sph(0.006, M.brass, 0, 0.05, 0.545));                            // bead sight
  g.add(box(0.035, 0.04, 0.05, M.gunmetal2, 0, 0.035, 0.02));           // breech
  g.add(box(0.03, 0.09, 0.05, M.wood, 0, -0.035, -0.1, 0.22));           // grip/stock neck
  g.add(box(0.034, 0.07, 0.24, M.wood, 0, -0.02, -0.27, 0.1));           // stock
  g.add(box(0.036, 0.1, 0.018, M.rubber, 0, -0.035, -0.39, 0.1));        // recoil pad
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 8, 20, Math.PI), M.brass);
  guard.position.set(0, -0.032, -0.02); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.castShadow = true;
  g.add(guard);
  g.add(box(0.01, 0.02, 0.012, M.brass, 0, -0.02, 0.06));                // loading gate hint
  return finish(g, new THREE.Vector3(0, 0.032, 0.565), new THREE.Vector3(0, -0.012, 0.33), new THREE.Vector3(0, -0.05, -0.09));
}

function buildSmg() {
  const g = new THREE.Group();
  g.add(box(0.036, 0.055, 0.3, M.gunmetal, 0, 0.01, 0.0));               // receiver
  g.add(box(0.04, 0.03, 0.12, M.gunmetal2, 0, 0.045, 0.02));             // top cover
  g.add(cyl(0.022, 0.022, 0.03, M.darkSteel, 0, 0.048, 0.13, Math.PI / 2)); // charging knob housing
  g.add(cyl(0.011, 0.011, 0.14, M.darkSteel, 0, 0.032, 0.21, Math.PI / 2)); // barrel
  g.add(cyl(0.017, 0.017, 0.07, M.polymer, 0, 0.032, 0.24, Math.PI / 2));    // barrel shroud
  for (let i = 0; i < 4; i++) g.add(box(0.038, 0.006, 0.01, M.gunmetal, 0, 0.032, 0.215 + i * 0.018));
  g.add(box(0.005, 0.025, 0.008, M.gunmetal, 0, 0.072, 0.2));            // front sight
  g.add(box(0.024, 0.02, 0.03, M.gunmetal, 0, 0.068, -0.1));             // rear sight
  // straight mag ahead of trigger
  g.add(box(0.026, 0.16, 0.04, M.gunmetal2, 0, -0.095, 0.07));
  g.add(box(0.03, 0.012, 0.045, M.darkSteel, 0, -0.175, 0.07));
  // grip + guard
  g.add(box(0.03, 0.09, 0.042, M.polymer, 0, -0.045, -0.055, 0.24));
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0035, 8, 20, Math.PI), M.gunmetal);
  guard.position.set(0, -0.02, -0.005); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.castShadow = true;
  g.add(guard);
  // wire stock (collapsed look: two rods + buttplate)
  g.add(cyl(0.004, 0.004, 0.15, M.steel, 0.012, 0.02, -0.22, Math.PI / 2));
  g.add(cyl(0.004, 0.004, 0.15, M.steel, -0.012, 0.02, -0.22, Math.PI / 2));
  g.add(box(0.045, 0.06, 0.012, M.polymer, 0, 0.02, -0.3));
  return finish(g, new THREE.Vector3(0, 0.032, 0.285), new THREE.Vector3(0, -0.002, 0.16), new THREE.Vector3(0, -0.055, -0.055));
}

function buildPortalGun() {
  const g = new THREE.Group();
  g.add(box(0.09, 0.11, 0.3, M.gunmetal2, 0, 0.02, -0.08));              // main body
  g.add(box(0.1, 0.05, 0.16, M.polymer, 0, -0.055, -0.1));               // lower housing
  // glowing core in cage
  const core = sph(0.032, M.glowViolet, 0, 0.045, 0.02); g.add(core);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 10, 28), M.steel);
    ring.position.set(0, 0.045, 0.02);
    ring.rotation.set(i * 1.05, i * 0.7, 0); ring.castShadow = true; g.add(ring);
  }
  // three prongs
  const prongAngles = [[0, 0.055], [0.05, -0.028], [-0.05, -0.028]];
  for (const [px, py] of prongAngles) {
    const prong = cyl(0.008, 0.016, 0.26, M.darkSteel, px, 0.03 + py, 0.17, Math.PI / 2);
    prong.rotation.x = Math.PI / 2; prong.rotation.y = -px * 2.4;
    g.add(prong);
    const tip = sph(0.012, M.glowCyan, px * 1.9, 0.03 + py * 1.7, 0.3);
    g.add(tip);
  }
  g.add(cyl(0.02, 0.026, 0.1, M.gunmetal, 0, 0.03, 0.1, Math.PI / 2));   // barrel shroud
  // side tanks
  g.add(cyl(0.022, 0.022, 0.16, M.steel, 0.055, -0.01, -0.12, Math.PI / 2));
  g.add(cyl(0.022, 0.022, 0.16, M.steel, -0.055, -0.01, -0.12, Math.PI / 2));
  g.add(sph(0.014, M.glowCyan, 0.055, -0.01, -0.035));
  g.add(sph(0.014, M.glowCyan, -0.055, -0.01, -0.035));
  // grip + trigger
  g.add(box(0.04, 0.11, 0.055, M.polymer, 0, -0.115, -0.13, 0.18));
  g.add(box(0.008, 0.03, 0.01, M.steel, 0, -0.07, -0.045, 0.25));
  // rear dish + antenna
  const dish = cyl(0.055, 0.02, 0.04, M.darkSteel, 0, 0.045, -0.26, Math.PI / 2);
  g.add(dish);
  g.add(cyl(0.003, 0.003, 0.12, M.steel, 0.04, 0.12, -0.2, 0, 0, -0.3));
  g.add(sph(0.008, M.redDot, 0.058, 0.175, -0.2));
  g.add(box(0.05, 0.02, 0.08, M.glowViolet, 0, 0.085, -0.14));           // power cell strip
  return finish(g, new THREE.Vector3(0, 0.045, 0.3), null, new THREE.Vector3(0, -0.115, -0.13));
}

function buildBat() {
  const g = new THREE.Group();
  const body = cyl(0.016, 0.033, 0.82, M.wood, 0, 0, 0.3, Math.PI / 2);
  g.add(body);
  g.add(cyl(0.034, 0.034, 0.012, M.woodDark, 0, 0, 0.715, Math.PI / 2)); // barrel cap ring
  g.add(cyl(0.014, 0.014, 0.16, M.rubber, 0, 0, -0.02, Math.PI / 2));    // grip tape
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0028, 8, 18), M.polymer);
    rib.position.set(0, 0, -0.085 + i * 0.032); rib.castShadow = true; g.add(rib);
  }
  g.add(cyl(0.017, 0.017, 0.014, M.woodDark, 0, 0, -0.105, Math.PI / 2)); // knob
  return finish(g, new THREE.Vector3(0, 0, 0.73), null, new THREE.Vector3(0, 0, -0.03));
}

function buildKatana() {
  const g = new THREE.Group();
  // blade: two segments with slight curve + flattened tip
  const b1 = box(0.006, 0.028, 0.52, M.blade, 0, 0, 0.32); g.add(b1);
  const b2 = box(0.005, 0.026, 0.3, M.blade, 0, 0.012, 0.7, -0.07); g.add(b2);
  const edge = box(0.003, 0.006, 0.78, M.steel, 0, -0.013, 0.48, -0.035); g.add(edge);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.09, 4), M.blade);
  tip.scale.set(0.25, 1, 1); tip.rotation.set(0, Math.PI / 4, -Math.PI / 2 + 0.07);
  tip.position.set(0, 0.035, 0.885); tip.castShadow = true; g.add(tip);
  // tsuba (guard) + handle
  g.add(cyl(0.042, 0.042, 0.008, M.brass, 0, 0, 0.045, Math.PI / 2));
  const handle = cyl(0.016, 0.016, 0.26, M.rubber, 0, 0, -0.09, Math.PI / 2);
  g.add(handle);
  for (let i = 0; i < 6; i++) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0035, 8, 18), M.polymer);
    wrap.position.set(0, 0, -0.19 + i * 0.04); wrap.rotation.y = 0.5; wrap.castShadow = true; g.add(wrap);
  }
  g.add(cyl(0.017, 0.017, 0.016, M.brass, 0, 0, -0.225, Math.PI / 2));
  return finish(g, new THREE.Vector3(0, 0.02, 0.9), null, new THREE.Vector3(0, 0, -0.1));
}

function buildSledge() {
  const g = new THREE.Group();
  g.add(cyl(0.016, 0.019, 0.85, M.woodDark, 0, 0, 0.22, Math.PI / 2));   // handle
  g.add(cyl(0.02, 0.02, 0.14, M.rubber, 0, 0, -0.12, Math.PI / 2));      // grip
  const head = box(0.075, 0.075, 0.24, M.darkSteel, 0, 0, 0.68); g.add(head);
  g.add(box(0.082, 0.082, 0.03, M.steel, 0, 0, 0.795));
  g.add(box(0.082, 0.082, 0.03, M.steel, 0, 0, 0.565));
  g.add(box(0.05, 0.05, 0.05, M.gunmetal, 0, 0, 0.68));
  return finish(g, new THREE.Vector3(0, 0, 0.81), null, new THREE.Vector3(0, 0, -0.12));
}

function buildSaw() {
  const g = new THREE.Group();
  // motor housing + rear handle
  g.add(box(0.055, 0.09, 0.2, M.gunmetal2, 0, 0.01, -0.1));
  g.add(box(0.045, 0.05, 0.1, M.polymer, 0, -0.055, -0.13, 0.15));
  g.add(box(0.02, 0.03, 0.06, M.redDot, 0.032, 0.03, -0.16));            // power switch hint
  g.add(cyl(0.02, 0.02, 0.05, M.darkSteel, 0, 0.045, -0.2, Math.PI / 2)); // rear cap
  // front handle bar toward the disc
  g.add(box(0.025, 0.03, 0.16, M.polymer, 0, -0.01, 0.06));
  g.add(box(0.07, 0.025, 0.03, M.rubber, 0, -0.01, 0.13));               // front grip bar
  // safety guard over the top half of the blade
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 8, 22, Math.PI * 0.95), M.brass);
  guard.position.set(0, 0.02, 0.3); guard.rotation.set(0, Math.PI / 2, 0.1);
  guard.castShadow = true; g.add(guard);
  // spinning disc (teeth around the rim), axis = weapon-local X
  const disc = new THREE.Group();
  disc.position.set(0, 0.02, 0.3);
  const blade = cyl(0.115, 0.115, 0.007, M.steel, 0, 0, 0, 0, 0, Math.PI / 2, 28);
  disc.add(blade);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const tooth = box(0.009, 0.02, 0.016, M.darkSteel, 0, Math.cos(a) * 0.12, Math.sin(a) * 0.12, -a, 0, 0);
    disc.add(tooth);
  }
  disc.add(cyl(0.028, 0.028, 0.02, M.brass, 0, 0, 0, 0, 0, Math.PI / 2));
  g.add(disc);
  g.userData.disc = disc;
  return finish(g, new THREE.Vector3(0, 0.02, 0.42), null, new THREE.Vector3(0, -0.05, -0.12));
}

const BUILDERS = {
  portal: buildPortalGun, pistol: buildPistol, rifle: buildRifle, shotgun: buildShotgun,
  smg: buildSmg, bat: buildBat, katana: buildKatana, sledge: buildSledge, saw: buildSaw,
};

export function buildAllWeapons() {
  const out = {};
  for (const def of WEAPON_DEFS) {
    const g = BUILDERS[def.id]();
    g.visible = false;
    out[def.id] = g;
  }
  return out;
}
