// GORESIM — gore sandbox FPS on PIBS libraries (PIBShums people +
// PIBSanmls animals + shared-world). Player: suited man, first person
// (full body visible, head hidden). Portal gun spawns/grabs/deletes NPCs.
// 12 serums, woodoo AI characters: doll / passive / social / aggressive.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as HL from '../../PIBSlibs/PIBShums/human-library.js';
import { SharedWorld } from '../../PIBSlibs/shared-world.js';
import { ANIMALS, animalById } from '../../PIBSlibs/PIBSanmls/catalog.js';
import { GoreMind, CHAR_TYPES } from './ai.js';
import { WEAPON_DEFS, buildAllWeapons } from './weapons.js';
import { buildLab, buildWarehouse, makeBarrel, makeCrate, PROP_RADIUS } from './maps.js';
import { Particles, BloodField, Tracers, ScreenBlood, Sfx, Gibs } from './fx.js';

const { Character } = HL;
const $ = (s, e = document) => e.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.random() * arr.length | 0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const V3 = THREE.Vector3;
const coarse = matchMedia('(pointer:coarse)').matches || innerWidth < 760;

const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
Character.renderer = renderer;
Character.bakeSize = coarse ? 1024 : 2048;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0d10);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.03, 120);

const fx = {
  particles: new Particles(scene, coarse ? 3500 : 6000),
  blood: new BloodField(scene),
  gibs: new Gibs(scene, coarse ? 80 : 130),
  tracers: new Tracers(scene),
  screenBlood: new ScreenBlood($('#bloodCanvas')),
  sfx: new Sfx(),
};

// ---------------- state ----------------
const G = {
  playing: false, mapId: 'lab', map: null, lib: null, world: null,
  yaw: 0, pitch: 0, pos: new V3(0, 0, 6), velY: 0, grounded: true, bobPhase: 0, bobY: 0,
  hp: 100, dead: false, shake: 0, recoil: 0, recoilPitch: 0,
  weaponIdx: 0, ammo: {}, lastShot: 0, firing: false, swingT: -1, swingHitDone: false,
  reloading: 0, reloadDef: null,
  serums: new Map(), // id -> endsAt (performance.now-based game clock in seconds)
  time: 0, paused: false,
  spawnSel: { kind: 'human', sex: 'm', char: 'social' },
  grab: null, // {actor|animal|prop, prev:Vector3, vel:Vector3}
  beamMesh: null, beamMat: null,
  props: [], // {group, kind:'barrel'|'crate', hp, dead, center, r}
  exploding: [], // {pos, t}
  portalMode: 'spawn', // mobile
  soundOn: true,
  firstRun: true,
  keys: {},
  mouseDown: false, rmbDown: false, dragging: false, lastMX: 0, lastMY: 0,
};
const NPC_CAP = 24, ANIMAL_CAP = 16;
function defOf(i = G.weaponIdx) { return WEAPON_DEFS[i]; }
function serumActive(id) { const e = G.serums.get(id); return e !== undefined && e > G.time; }
function mod(name) {
  switch (name) {
    case 'speed': return (serumActive('spd') ? 1.65 : 1) * (serumActive('giant') ? 1.15 : 1);
    case 'jump': return serumActive('jump') ? 2.1 : 1;
    case 'grav': return serumActive('jump') ? 0.45 : 1;
    case 'meleeDmg': return (serumActive('str') ? 3 : 1) * (serumActive('rage') ? 1.6 : 1) * (serumActive('giant') ? 1.5 : 1);
    case 'gunDmg': return serumActive('rage') ? 1.6 : 1;
    case 'knock': return serumActive('str') ? 3 : serumActive('giant') ? 2 : 1;
    case 'range': return serumActive('magnet') ? 1.9 : 1;
    case 'giant': return serumActive('giant') ? 1.6 : 1;
    case 'timeScale': return serumActive('slow') ? 0.32 : 1;
    case 'invincible': return serumActive('titan');
    default: return 1;
  }
}

// ---------------- item finders ----------------
function findPackItem(cat, sex, regexes) {
  const list = G.lib.items(cat, sex === 'f' ? 'f' : 'm');
  for (const re of regexes) { const hit = list.find(i => re.test(i.id)); if (hit) return hit.id; }
  return list[0]?.id || null;
}
function findAnyItem(regexes) {
  const list = G.lib.pack.list || [];
  for (const re of regexes) { const hit = list.find(i => re.test(i.id)); if (hit) return hit.id; }
  return null;
}
function randomHairId(sex) {
  const hairs = (G.lib.catalog?.hair || []).filter(h => h.fit === sex || h.fit === 'unisex' || !h.fit);
  const pool = hairs.length ? hairs : (G.lib.catalog?.hair || []);
  if (!pool.length) return null;
  if (Math.random() < 0.5) {
    const pref = pool.find(h => /short|crop|buzz|bob|pixie|bun|pony|long|afro/i.test(h.id));
    if (pref) return pref.id;
  }
  return pick(pool).id;
}
function randomHairColor() {
  const cols = G.lib.catalog?.hairColors;
  if (Array.isArray(cols) && cols.length) { const c = pick(cols); return typeof c === 'string' ? c : (c.value || c.hex || '#3d2618'); }
  return pick(['#16100c', '#3d2618', '#6b4428', '#a8722f', '#c8a24a', '#8a8a8a', '#5a3a18', '#1c1c22', '#7a2e1c']);
}
function pickUnderwear(sex) {
  const uw = G.lib.items('uw', sex);
  const find = res => { for (const re of res) { const h = uw.find(i => re.test(i.id)); if (h) return h.id; } return null; };
  // women: white sports set; men: swim trunks. NOTE: avoid /bra/ — it matches "uw_brazil"!
  if (sex === 'f') return find([/^uw_sport$/i, /sport|athlet|gym/i]) || 'uw_classic';
  return find([/^uw_swimshort$/i, /swim/i, /trunk/i]) || 'uw_trunks1';
}

// ---------------- boot ----------------
let player = null; // {ch, group}
let weapons = {};
const setMsg = t => { const e = $('#ldMsg'); if (e) e.textContent = t; };

async function boot() {
  try {
    setMsg('Загружаем библиотеку людей…');
    G.lib = await HL.HumanLibrary.create({
      onStatus: setMsg, textureSize: coarse ? '1k' : '2k', anisotropy: coarse ? 4 : 8,
      packUrl: new URL('../../PIBSlibs/PIBShums/assets/humanvault.pack.gz', import.meta.url).href,
    });
    setMsg('Физика (cannon-es)…');
    try { Character.CANNON = await import('cannon-es'); } catch (e) { console.warn('cannon-es недоступен', e); }
    // gibs get their own cannon world (floor + map colliders as statics)
    if (Character.CANNON) { try { fx.gibs.setPhysics(Character.CANNON, null); } catch (e) { console.warn('gibs physics', e); } }
    G.world = new SharedWorld(scene, { boundsR: 10 });
    G.world.onTalk = (text, actor) => showBubble(actor, text);
    weapons = buildAllWeapons();
    for (const id in weapons) scene.add(weapons[id]);
    makeBeam();
    await spawnPlayerBody();
    buildWeaponBar(); buildSerumPanel(); buildAnimalMenu();
    selectSpawn(G.spawnSel);
    const bp = $('#btnPlay');
    bp.disabled = false; bp.textContent = '▶ ИГРАТЬ';
    setMsg('Готово: выбери карту и жми играть. WASD + мышь — движение и обзор.');
    window.__goresim = api;
    console.log('[goresim] boot ok');
  } catch (e) {
    console.error(e);
    setMsg('Ошибка загрузки: ' + (e.message || e) + ' — обнови страницу.');
  }
}

// Cloth-sim meshes (pants/jacket) are spring-chased in world space: after a
// teleport (map switch, respawn, portal throw) they lag behind like ghost
// clothes at the old spot. The rigid skinned versions look fine — disable
// the simulation layer for our characters.
function disableCloth(ch) {
  try {
    const pr = ch.avatar?.proxies;
    if (!pr) return;
    for (const rec of pr.values()) {
      if (rec.clothPending || rec._cloth) {
        rec.clothPending = false; rec._cloth = null;
        if (rec.clothMesh) { rec.clothMesh.removeFromParent(); rec.clothMesh = null; }
      }
    }
  } catch (e) { /* best effort */ }
}

// First-person body clipping: discard player-body fragments above a slanted
// waist plane in player-local space. The plane rises toward the front and
// toward the sides, so the torso/head (center, high) vanish while legs
// (low) and arms reaching forward/sideways to the weapon survive.
const FP_U = {
  uFpPos: { value: new V3() },
  uFpFwd: { value: new V3(0, 0, 1) },
  uFpRight: { value: new V3(1, 0, 0) },
  uFpH: { value: 0.86 },
};
function applyFpClip(ch) {
  const mats = new Set();
  ch.group.traverse(o => {
    if (o.isMesh) for (const m of [].concat(o.material || [])) if (m) mats.add(m);
  });
  for (const m of mats) {
    if (m.userData.__fpClip) continue;
    m.userData.__fpClip = 1;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = shader => {
      if (prev) { try { prev.call(m, shader); } catch (e) {} }
      Object.assign(shader.uniforms, FP_U);
      shader.vertexShader = 'varying vec3 vFpWorld;\n' + shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n vFpWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = ('varying vec3 vFpWorld;\nuniform vec3 uFpPos;\nuniform vec3 uFpFwd;\nuniform vec3 uFpRight;\nuniform float uFpH;\n'
        + shader.fragmentShader.replace('#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          { vec3 fpRel = vFpWorld - uFpPos;
            float fpLim = uFpH + 0.8 * dot(fpRel, uFpFwd) + 2.3 * abs(dot(fpRel, uFpRight));
            if (fpRel.y > fpLim) discard; }`));
    };
    const prevKey = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.customProgramCacheKey = () => 'fpclip1|' + prevKey;
    m.needsUpdate = true;
  }
}
function updateFpClip() {
  if (!player) return;
  FP_U.uFpPos.value.copy(player.ch.group.position);
  FP_U.uFpFwd.value.set(Math.sin(G.yaw), 0, Math.cos(G.yaw));
  FP_U.uFpRight.value.set(-Math.cos(G.yaw), 0, Math.sin(G.yaw));
  FP_U.uFpH.value = 0.86 * mod('giant');
}

async function spawnPlayerBody() {
  // The library adds the group to the scene before the skeleton is bound; keep
  // it hidden until spawn finishes so the renderer never sees an unbound mesh.
  const beforeChildren = new Set(scene.children);
  const spawned = G.lib.spawn('m', scene, 'european', 'athletic');
  const pendingGroup = scene.children.find(c => !beforeChildren.has(c));
  if (pendingGroup) pendingGroup.visible = false;
  let ch;
  try { ch = await spawned; } finally { if (pendingGroup) pendingGroup.visible = true; }
  const st = ch.toJSON();
  st.wear.top = findPackItem('top', 'm', [/blazer|suit/i, /jacket/i, /shirt/i, /tee/i]);
  st.wear.bottom = findPackItem('bottom', 'm', [/pants|trouser|suit/i, /chino/i, /jeans/i]);
  st.wear.shoes2 = findPackItem('shoes', 'm', [/sneak|trainer/i, /shoe/i]);
  st.wear.glasses = findAnyItem([/glass|shade/i]);
  st.hair = randomHairId('m');
  st.hairColor = '#241407';
  st.tone = 'light';
  st.wearColor = { top: '#22252c', bottom: '#22252c', shoes2: '#e9e9ec' };
  st.height = 0.62; st.muscle = 0.75; st.weight = 0.5;
  await ch.loadState(st);
  disableCloth(ch);
  // hide head (first person): collapse the head bone
  try {
    const hi = ch.idx.Head;
    if (hi !== undefined) ch.bones[hi].scale.setScalar(0.0001);
  } catch (e) { console.warn('head hide', e); }
  // first person shows legs + arms only: fragment-shader clipping (see
  // applyFpClip) discards the torso/head above the waist while keeping
  // arms/hands that reach forward or sideways to the weapon
  try { applyFpClip(ch); } catch (e) { console.warn('fp clip', e); }
  ch.group.visible = true;
  player = { ch, group: ch.group };
  // preload locomotion clips
  player.clips = {};
  for (const [kind, name] of [['idle', 'M_Standing_Idle_001'], ['walk', 'M_Walk_001'], ['run', 'M_Run_001'], ['jump', 'M_Walk_Jump_001']]) {
    HL.loadMocap('masculine', name).then(c => { player.clips[kind] = c; }).catch(() => {});
  }
}

function makeBeam() {
  const geo = new THREE.CylinderGeometry(0.03, 0.014, 1, 10, 1, true);
  geo.rotateX(Math.PI / 2); geo.translate(0, 0, 0.5);
  G.beamMat = new THREE.MeshBasicMaterial({
    color: 0x7a3cff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  G.beamMesh = new THREE.Mesh(geo, G.beamMat);
  G.beamMesh.visible = false; G.beamMesh.renderOrder = 8; G.beamMesh.frustumCulled = false;
  scene.add(G.beamMesh);
  G.beamCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xb493ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  G.beamCore.visible = false; G.beamCore.renderOrder = 8;
  scene.add(G.beamCore);
}

// ---------------- maps ----------------
let mapLights = [];
function loadMap(id) {
  // clear previous
  if (G.map) {
    scene.remove(G.map.group);
    for (const a of [...G.world.actors]) {
      try { a.ch?._ragStop?.(); } catch (e) {}
      G.world.removeActor(a);
    }
    for (const p of G.props) p.group.removeFromParent();
    G.props = [];
    for (const l of mapLights) l.removeFromParent();
    mapLights = [];
    scene.fog = null;
  }
  G.map = id === 'warehouse' ? buildWarehouse() : buildLab();
  G.mapId = id;
  fx.gibs.clearProps();
  if (fx.gibs.world) fx.gibs.setMapStatics(G.map);
  scene.add(G.map.group);
  scene.fog = G.map.fog;
  scene.background = new THREE.Color(id === 'warehouse' ? 0x14161a : 0xdfe8ee);
  scene.add(G.map.hemi); mapLights.push(G.map.hemi);
  G.world.boundsR = Math.min(G.map.bounds.x, G.map.bounds.z);
  const key = G.map.keyLight;
  key.target.position.set(0, 0, 0);
  G.map.group.add(key, key.target);
  mapLights.push(key);
  G.pos.copy(G.map.spawnPoint);
  G.velY = 0; G.yaw = Math.PI; G.pitch = 0; // face into the room (north)
  updateNpcCounter();
}

function resolveCollisions(pos, radius = 0.38) {
  if (!G.map) return;
  const b = G.map.bounds;
  pos.x = clamp(pos.x, -b.x + radius, b.x - radius);
  pos.z = clamp(pos.z, -b.z + radius, b.z - radius);
  for (const c of G.map.colliders) {
    if (pos.x > c.x0 - radius && pos.x < c.x1 + radius && pos.z > c.z0 - radius && pos.z < c.z1 + radius) {
      const dxl = pos.x - (c.x0 - radius), dxr = (c.x1 + radius) - pos.x;
      const dzl = pos.z - (c.z0 - radius), dzr = (c.z1 + radius) - pos.z;
      const m = Math.min(dxl, dxr, dzl, dzr);
      if (m === dxl) pos.x = c.x0 - radius; else if (m === dxr) pos.x = c.x1 + radius;
      else if (m === dzl) pos.z = c.z0 - radius; else pos.z = c.z1 + radius;
    }
  }
}

// ---------------- simple NPC navigation ----------------
// SharedWorld moves actors in a straight line toward their intent target,
// so without help they press against glass walls forever. When the direct
// segment is blocked, route via a BFS grid over the map colliders and hand
// back the next waypoint (~1.4 m ahead along the path).
function navBlocked(x, z, pad = 0.42) {
  if (!G.map) return false;
  const b = G.map.bounds;
  if (x < -b.x + pad || x > b.x - pad || z < -b.z + pad || z > b.z - pad) return true;
  for (const c of G.map.colliders) {
    if (x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) return true;
  }
  return false;
}
function navLineClear(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / 0.25));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (navBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
  }
  return true;
}
function navRoute(from, to) {
  if (!G.map) return { x: to.x, z: to.z };
  if (navLineClear(from.x, from.z, to.x, to.z)) return { x: to.x, z: to.z };
  const b = G.map.bounds, cell = 0.5;
  const nx = Math.max(2, Math.round((b.x * 2) / cell)), nz = Math.max(2, Math.round((b.z * 2) / cell));
  const cxOf = x => clamp(Math.round((x + b.x) / cell - 0.5), 0, nx - 1);
  const czOf = z => clamp(Math.round((z + b.z) / cell - 0.5), 0, nz - 1);
  const wx = i => -b.x + (i + 0.5) * cell, wz = j => -b.z + (j + 0.5) * cell;
  const nearestFree = (x, z) => {
    const ci = cxOf(x), cj = czOf(z);
    if (!navBlocked(wx(ci), wz(cj), 0.4)) return [ci, cj];
    for (let r = 1; r < 12; r++) {
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        if (!navBlocked(wx(i), wz(j), 0.4)) return [i, j];
      }
    }
    return [ci, cj];
  };
  const [si, sj] = nearestFree(from.x, from.z);
  const [ti, tj] = nearestFree(to.x, to.z);
  const start = sj * nx + si, goal = tj * nx + ti;
  const parent = new Int32Array(nx * nz).fill(-2);
  const queue = [start];
  parent[start] = -1;
  let head = 0;
  while (head < queue.length && parent[goal] === -2) {
    const cur = queue[head++];
    const ci = cur % nx, cj = Math.floor(cur / nx);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const id = j * nx + i;
      if (parent[id] !== -2 || navBlocked(wx(i), wz(j), 0.4)) continue;
      if (di && dj && (navBlocked(wx(ci + di), wz(cj), 0.4) || navBlocked(wx(ci), wz(cj + dj), 0.4))) continue;
      parent[id] = cur;
      queue.push(id);
    }
  }
  if (parent[goal] === -2) return { x: to.x, z: to.z }; // trapped: try direct anyway
  const path = [];
  for (let cur = goal; cur !== -1; cur = parent[cur]) path.push(cur);
  path.reverse();
  let acc = 0, px = from.x, pz = from.z;
  for (const id of path) {
    const x = wx(id % nx), z = wz(Math.floor(id / nx));
    acc += Math.hypot(x - px, z - pz);
    px = x; pz = z;
    // Require real progress away from the actor too: the path's first cells
    // can sit behind it (nearest free cell), which would otherwise hand back
    // a waypoint inside the world's 0.45 m arrival radius and freeze the NPC.
    if (acc >= 1.4 && Math.hypot(x - from.x, z - from.z) >= 0.9) return { x, z };
  }
  return { x: to.x, z: to.z };
}

// ---------------- NPC / animal / prop spawning ----------------
const mindCtx = {
  playerPos: () => camera.position,
  playerAlive: () => G.playing && !G.dead,
  bounds: { x: 11, z: 8 },
  route: (from, to) => navRoute(from, to),
  onTalk: (actor, text) => showBubble(actor, text),
};

async function spawnNPC(sex, charType, pos) {
  const humans = G.world.actors.filter(a => a.kind === 'human').length;
  if (humans >= NPC_CAP) { showHint('Лимит людей на карте (' + NPC_CAP + ')'); return null; }
  const race = pick(['european', 'european', 'african', 'asian', 'latino', 'mideast']);
  const build = pick(['thin', 'slim', 'athletic', 'full']);
  // Hide the freshly added group while the library binds its skeleton.
  const beforeChildren = new Set(scene.children);
  const spawned = G.world.spawnHuman(G.lib, { sex, race, build, dress: false, pos: { x: pos.x, z: pos.z } });
  const pendingGroup = scene.children.find(c => !beforeChildren.has(c));
  if (pendingGroup) pendingGroup.visible = false;
  let actor;
  try { actor = await spawned; } catch (e) { if (pendingGroup) pendingGroup.visible = true; throw e; }
  // Stay hidden and frozen until the hairstyle/underwear rebuild finishes:
  // the world pushes the actor into its actor list right away, and without
  // this the player sees (and can hit) the half-dressed fresh spawn.
  actor.group.visible = false;
  actor.group.position.set(pos.x, 0, pos.z);
  actor.pos = actor.group.position;
  actor.intent = { mode: 'idle', clip: 'idle' };
  actor.thinkT = 1e9;
  try {
    const st = actor.ch.toJSON();
    st.hair = randomHairId(sex);
    st.hairColor = randomHairColor();
    st.height = clamp((sex === 'm' ? 0.62 : 0.5) + rand(-0.18, 0.18), 0.25, 0.9);
    st.weight = clamp(st.weight + rand(-0.14, 0.14), 0.06, 0.97);
    st.wear.top = null; st.wear.bottom = null; st.wear.shoes2 = null; st.wear.legwear = null;
    st.wear.uw = pickUnderwear(sex);
    st.wearColor = { uw: sex === 'f' ? '#f4f4f6' : pick(['#1d3a6e', '#7a1622', '#175e4c', '#22242a', '#b8452e', '#3c2a6e']) };
    await actor.ch.loadState(st);
    // second commit pass: guarantees wear meshes synced to the new state
    try { await actor.ch.commit(); } catch (e) {}
    disableCloth(actor.ch);
    // safety net: if the underwear mesh failed to sync, rebuild once more
    // rather than letting a naked NPC walk around
    const hasUw = () => [...(actor.ch.avatar?.proxies?.keys() || [])].some(k => String(k).startsWith('x:uw'));
    if (!hasUw()) {
      try {
        const st2 = actor.ch.toJSON();
        st2.wear.uw = pickUnderwear(sex);
        st2.wear.top = null; st2.wear.bottom = null; st2.wear.shoes2 = null; st2.wear.legwear = null;
        await actor.ch.loadState(st2);
        await actor.ch.commit();
        disableCloth(actor.ch);
      } catch (e) { console.warn('npc uw retry', e); }
    }
    G.world._humanClip(actor, 'idle');
  } catch (e) { console.warn('npc dress', e); }
  // reveal only now: dressed, at the spawn point, brain unfrozen
  actor.group.position.set(pos.x, 0, pos.z);
  actor.pos = actor.group.position;
  actor.intent = null;
  actor.thinkT = 0;
  actor.group.visible = true;
  actor.gore = {
    hp: 100, charType, dead: false, bleedT: 0, grabbed: false, hitFlash: 0,
    parts: makeParts(), wounds: [], fractures: {}, crush: {}, bloodLoss: 0, squashT: 0, cause: null,
  };
  actor.mind = new GoreMind(charType, actor, mindCtx);
  if (charType === 'doll') { try { actor.ch.speed = 0; } catch (e) {} }
  actor.thinkT = 0;
  actor.group.userData.actor = actor;
  fx.particles.portalPuff(new V3(pos.x, 0, pos.z), 0x8a5cff);
  updateNpcCounter();
  return actor;
}

async function spawnAnimalById(id, pos) {
  const animals = G.world.actors.filter(a => a.kind === 'animal').length;
  if (animals >= ANIMAL_CAP) { showHint('Лимит животных (' + ANIMAL_CAP + ')'); return null; }
  const entry = animalById(id);
  if (!entry) return null;
  const av = await G.world.spawnAnimal(entry, entry.variants[0], { pos: { x: pos.x, z: pos.z } });
  av.gore = { hp: (entry.height || 1) * 90, animal: true, dead: false, grabbed: false, wounds: [], bloodLoss: 0, cause: null };
  fx.particles.portalPuff(new V3(pos.x, 0, pos.z), 0x53e0a0);
  updateNpcCounter();
  return av;
}

function spawnProp(kind, pos) {
  const mesh = kind === 'barrel' ? makeBarrel(true) : makeCrate(0.62);
  if (kind === 'crate') mesh.rotation.y = rand(-0.4, 0.4);
  mesh.position.set(pos.x, 0, pos.z);
  mesh.traverse(o => { o.userData.propRoot = mesh; });
  scene.add(mesh);
  const p = { group: mesh, kind, hp: kind === 'barrel' ? 30 : 40, dead: false, r: PROP_RADIUS[kind] || 0.4 };
  mesh.userData.prop = p;
  G.props.push(p);
  fx.particles.portalPuff(new V3(pos.x, 0.4, pos.z), 0xffb03c);
  return p;
}

async function spawnSelected(pos) {
  const s = G.spawnSel;
  fx.sfx.init(); fx.sfx.portalSpawn();
  if (s.kind === 'human') {
    const a = await spawnNPC(s.sex, s.char, pos);
    if (a) { showHint((s.sex === 'f' ? 'Женщина' : 'Мужчина') + ' · ' + CHAR_TYPES[s.char].name + ' — заспавнен(а)'); }
  } else if (s.kind === 'animal') {
    const a = await spawnAnimalById(s.id, pos);
    if (a) showHint('Животное заспавнено');
  } else if (s.kind === 'prop') {
    spawnProp(s.id, pos);
    showHint(s.id === 'barrel' ? 'Взрывная бочка готова' : 'Ящик поставлен');
  }
}

// ---------------- raycast helpers ----------------
const _ro = new V3(), _rd = new V3(), _tv = new V3(), _tv2 = new V3(), _tv3 = new V3();
function raySphere(ro, rd, c, r) {
  _tv.copy(c).sub(ro);
  const tca = _tv.dot(rd);
  if (tca < 0) return Infinity;
  const d2 = _tv.lengthSq() - tca * tca;
  if (d2 > r * r) return Infinity;
  return tca - Math.sqrt(r * r - d2);
}
function raySegment(ro, rd, a, b, r) {
  // closest approach between ray (ro + t·rd, rd normalized) and segment a..b.
  // Minimize |w0 + t·rd - s·ab|², w0 = ro - a:
  //   t = s·d1 - d2,  s = (d3 - d1·d2) / (abLen2 - d1²), clamped to [0,1].
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const aox = ro.x - a.x, aoy = ro.y - a.y, aoz = ro.z - a.z;
  const d1 = rd.x * abx + rd.y * aby + rd.z * abz;
  const d2 = rd.x * aox + rd.y * aoy + rd.z * aoz;
  const d3 = abx * aox + aby * aoy + abz * aoz;
  const abLen2 = abx * abx + aby * aby + abz * abz;
  const denom = abLen2 - d1 * d1;
  let t = 0, s = 0;
  if (Math.abs(denom) > 1e-9) {
    s = clamp((d3 - d1 * d2) / denom, 0, 1);
    t = d1 * s - d2;
    if (t < 0) { t = 0; s = clamp(d3 / (abLen2 || 1), 0, 1); }
  } else {
    t = Math.max(0, -d2);
    s = clamp(d3 / (abLen2 || 1), 0, 1);
  }
  const px = ro.x + rd.x * t - (a.x + abx * s);
  const py = ro.y + rd.y * t - (a.y + aby * s);
  const pz = ro.z + rd.z * t - (a.z + abz * s);
  const dist2 = px * px + py * py + pz * pz;
  return dist2 <= r * r ? t : Infinity;
}

function raycastWorld(ro, rd, maxDist = 60) {
  // returns {t, kind:'npc'|'animal'|'prop'|'map', actor, prop, point, head}
  let best = { t: Infinity, kind: null };
  // map meshes (accurate)
  if (G.map) {
    const rc = new THREE.Raycaster(ro, rd, 0.1, maxDist);
    const hits = rc.intersectObject(G.map.group, true);
    if (hits.length) {
      const h = hits[0];
      best = { t: h.distance, kind: 'map', point: h.point.clone(), normal: h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new V3(0, 1, 0) };
    }
  }
  // NPCs (capsule + head sphere; spheres along spine when ragdolled/lying)
  for (const a of G.world.actors) {
    if (a.kind === 'human') {
      const p = a.group.position;
      const ch = a.ch;
      const ragdoll = (ch.rag && ch.rag.active) || (a.gore && a.gore.dead);
      let tHit = Infinity, head = false;
      try {
        const hc = ch.headCenter(new V3());
        const th = raySphere(ro, rd, hc, 0.185);
        if (th < tHit) { tHit = th; head = true; }
        if (ragdoll) {
          for (const bn of ['Hips', 'Spine1']) {
            const bc = ch.bonePos(bn, new V3());
            const tb = raySphere(ro, rd, bc, 0.24);
            if (tb < tHit) { tHit = tb; head = false; }
          }
        } else {
          const top = _tv.set(p.x, p.y + (a.gore?.dead ? 0.5 : 1.52), p.z).clone();
          const bot = new V3(p.x, p.y + 0.25, p.z);
          const tc = raySegment(ro, rd, bot, top, 0.37);
          if (tc < tHit) { tHit = tc; head = false; }
        }
      } catch (e) { continue; }
      if (tHit < best.t && tHit <= maxDist) best = { t: tHit, kind: 'npc', actor: a, head, point: ro.clone().addScaledVector(rd, tHit) };
    } else if (a.kind === 'animal' && !a.gore?.dead) {
      const p = a.pos || a.group.position;
      const h = (a.entry?.height || 1) * 0.82;
      const bot = new V3(p.x, p.y + 0.15, p.z), top = new V3(p.x, p.y + h, p.z);
      const r = Math.max(0.34, (a.radius || 0.4) + 0.08);
      const tc = raySegment(ro, rd, bot, top, r);
      if (tc < best.t && tc <= maxDist) best = { t: tc, kind: 'animal', actor: a, point: ro.clone().addScaledVector(rd, tc) };
    }
  }
  // props
  for (const pr of G.props) {
    if (pr.dead) continue;
    const c = pr.group.position.clone(); c.y += pr.kind === 'barrel' ? 0.46 : 0.31;
    const t = raySphere(ro, rd, c, pr.r + 0.12);
    if (t < best.t && t <= maxDist) best = { t, kind: 'prop', prop: pr, point: ro.clone().addScaledVector(rd, t) };
  }
  return best;
}

// ---------------- combat ----------------
// Damage is tracked per body part (head / torso / arms / legs). Wounds keep
// bleeding: blood loss drains health until the victim exsanguinates. Heavy
// limb hits fracture (permanent bent bone) or crush (flattened, swollen
// bone); a part reduced to 0 HP comes off as a physical gib that can be
// grabbed and thrown. Death causes: headshot, destroyed organs, wounds or
// bleeding out. Corpses keep coming apart.
const SEVER_SEGS = [
  ['LeftArm', 'LeftForeArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand', 'LeftHand'],
  ['RightArm', 'RightForeArm', 'RightForeArm'], ['RightForeArm', 'RightHand', 'RightHand'],
  ['LeftUpLeg', 'LeftLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot', 'LeftFoot'],
  ['RightUpLeg', 'RightLeg', 'RightLeg'], ['RightLeg', 'RightFoot', 'RightFoot'],
];
function _segDist(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / Math.max(1e-6, abx * abx + aby * aby + abz * abz), 0, 1);
  const dx = p.x - (a.x + abx * t), dy = p.y - (a.y + aby * t), dz = p.z - (a.z + abz * t);
  return { d: Math.hypot(dx, dy, dz), t };
}
const PART_SEGS = {
  head: [['Neck', 'Head']],
  torso: [['Hips', 'Spine1'], ['Spine1', 'Spine2'], ['Spine2', 'Neck'], ['Hips', 'Neck']],
  armL: [['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand']],
  armR: [['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand']],
  legL: [['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot']],
  legR: [['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']],
};
const PART_HP = { head: 55, torso: 130, armL: 75, armR: 75, legL: 95, legR: 95 };
const LIMB_PARTS = ['armL', 'armR', 'legL', 'legR'];
const CAUSE_TXT = {
  headshot: 'смертельное ранение головы', organs: 'разрушены внутренние органы',
  bleedout: 'истёк кровью', wounds: 'смертельные раны', explosion: 'взрыв',
};
function makeParts() {
  const o = {};
  for (const k in PART_HP) o[k] = { hp: PART_HP[k], max: PART_HP[k] };
  return o;
}
function _boneW(ch, name) {
  const i = ch?.idx?.[name];
  return (i !== undefined && ch.bones[i]) ? ch.bones[i].getWorldPosition(new V3()) : null;
}
function partAtPoint(actor, p) {
  const ch = actor.ch;
  let best = { part: 'torso', a: 'Hips', b: 'Spine1', t: 0.5, d: 1e9 };
  if (!ch?.idx || !ch?.bones) return best;
  const hp = _boneW(ch, 'Head');
  if (hp) {
    const d = hp.distanceTo(p);
    if (d < 0.36) best = { part: 'head', a: 'Neck', b: 'Head', t: 0.6, d };
  }
  for (const part of ['torso', 'armL', 'armR', 'legL', 'legR']) {
    for (const [a, b] of PART_SEGS[part]) {
      const pa = _boneW(ch, a), pb = _boneW(ch, b);
      if (!pa || !pb) continue;
      const r = _segDist(p, pa, pb);
      const dd = r.d + (part === 'torso' ? 0.07 : 0); // spine is a fat centerline; limbs win ties
      if (dd < best.d) best = { part, a, b, t: r.t, d: r.d };
    }
  }
  return best;
}
function nearestSegPoint(actor, p) {
  const ch = actor.ch;
  if (!ch?.idx || !ch?.bones) return null;
  let best = null;
  for (const part in PART_SEGS) {
    for (const [a, b] of PART_SEGS[part]) {
      const pa = _boneW(ch, a), pb = _boneW(ch, b);
      if (!pa || !pb) continue;
      const r = _segDist(p, pa, pb);
      if (!best || r.d < best.d) best = { part, a, b, t: r.t, d: r.d, point: pa.lerp(pb, r.t) };
    }
  }
  return best;
}
function addWound(actor, part, bone, rate) {
  const gore = actor.gore;
  gore.wounds = gore.wounds || [];
  if (gore.wounds.length > 10) gore.wounds.shift();
  gore.wounds.push({ part, bone, rate, t: 0, clot: rate < 2.2 ? rand(14, 26) : rate < 4.5 ? rand(30, 60) : 1e9 });
}
function fractureLimb(actor, boneName, dir) {
  const gore = actor.gore;
  gore.fractures = gore.fractures || {};
  if (!boneName || gore.fractures[boneName]) return;
  let axis = new V3(rand(-1, 1), rand(-0.4, 0.4), rand(-1, 1));
  if (dir) axis.cross(dir.clone().setY(0));
  if (axis.lengthSq() < 0.05) axis.set(1, 0, 0);
  axis.normalize();
  gore.fractures[boneName] = new THREE.Quaternion().setFromAxisAngle(axis, rand(0.45, 0.9) * (Math.random() < 0.5 ? -1 : 1));
}
function crushLimb(actor, boneName) {
  const gore = actor.gore;
  gore.crush = gore.crush || {};
  if (!boneName || gore.crush[boneName]) return;
  gore.crush[boneName] = new V3(rand(1.15, 1.35), rand(0.85, 1), rand(0.55, 0.75));
}
// persistent deformation, re-applied after every animation update
function applyDeform(actor, dt) {
  const gore = actor.gore, ch = actor.ch;
  if (!gore || !ch?.idx || !ch?.bones) return;
  if (ch.rag && ch.rag.active) return; // physics owns the bones now
  if (gore.fractures) for (const bone in gore.fractures) {
    const bi = ch.idx[bone];
    if (bi !== undefined) ch.bones[bi].quaternion.multiply(gore.fractures[bone]);
  }
  if (gore.crush) for (const bone in gore.crush) {
    const bi = ch.idx[bone];
    if (bi !== undefined) ch.bones[bi].scale.copy(gore.crush[bone]);
  }
  if (gore.squashT > 0) {
    gore.squashT -= dt;
    const si = ch.idx.Spine1;
    if (si !== undefined && !(gore.crush && gore.crush.Spine1)) {
      ch.bones[si].scale.y *= 1 - 0.1 * clamp(gore.squashT / 0.16, 0, 1);
    }
  }
}
function severLimb(actor, hitPoint, dir, partHint) {
  const ch = actor.ch;
  if (!ch?.idx || !ch?.bones) return false;
  actor.gore.severed = actor.gore.severed || new Set();
  const segs = (partHint && PART_SEGS[partHint]) ? PART_SEGS[partHint].map(([a, b]) => [a, b, b]) : SEVER_SEGS;
  let best = null;
  for (const [a, b, collapse] of segs) {
    if (actor.gore.severed.has(collapse)) continue;
    const pa = _boneW(ch, a), pb = _boneW(ch, b);
    if (!pa || !pb) continue;
    const { d, t } = _segDist(hitPoint, pa, pb);
    if (!best || d < best.d) best = { d, t, a, b, collapse, pa, pb };
  }
  if (!best) return false;
  const bi = ch.idx[best.collapse];
  if (bi === undefined) return false;
  ch.bones[bi].scale.setScalar(0.01);
  actor.gore.severed.add(best.collapse);
  // the piece that comes off: from the wound to the limb's end bone,
  // landing as a grabbable physical prop
  const side = best.collapse.startsWith('Left') ? 'Left' : 'Right';
  const isLeg = /Leg|Foot/.test(best.collapse);
  const endName = isLeg ? side + 'Foot' : side + 'Hand';
  const cut = best.pa.clone().lerp(best.pb, best.t);
  const endP = _boneW(ch, endName) || best.pb;
  const segDir = endP.clone().sub(cut);
  const len = clamp(segDir.length() + 0.05, 0.14, 0.95);
  segDir.normalize();
  const mid = cut.clone().addScaledVector(segDir, len * 0.4);
  fx.gibs.bodyProp('limb', mid, dir, 2.8, { len, r: isLeg ? 0.062 : 0.046, alignDir: segDir });
  fx.particles.burstBlood(cut, 26, 3.4, dir);
  fx.blood.growPoolNear(cut, 0.1, 1.3);
  if (!actor.gore.dead) {
    const part = partHint || (side === 'Left' ? (isLeg ? 'legL' : 'armL') : (isLeg ? 'legR' : 'armR'));
    addWound(actor, part, best.a, 8.5); // stump haemorrhage
  }
  return true;
}
function severHead(actor, dir) {
  const ch = actor.ch;
  if (!ch?.idx || actor.gore.headless) return false;
  const hi = ch.idx.Head;
  if (hi === undefined) return false;
  const neck = ch.bonePos('Neck', new V3()); neck.y += 0.16;
  ch.bones[hi].scale.setScalar(0.01);
  actor.gore.headless = true;
  const headPos = _boneW(ch, 'Head');
  if (headPos) fx.gibs.bodyProp('head', headPos.clone().add(new V3(0, 0.02, 0)), dir, 3.0, {});
  fx.gibs.brain(neck, dir);
  fx.particles.burstBlood(neck, 30, 3.6, dir);
  fx.blood.pool(neck, 0.85);
  return true;
}

function damageNPC(actor, dmg, hitPoint, dir, opts = {}) {
  const gore = actor.gore;
  if (!gore) return;
  if (!gore.parts) gore.parts = makeParts();
  const info = partAtPoint(actor, hitPoint);
  const part = opts.part || (opts.head ? 'head' : info.part);
  if (!gore.parts[part]) gore.parts[part] = { hp: 80, max: 80 };
  // snap the fx point onto the struck segment (saw / melee accuracy)
  if (info.a && info.d < 0.6 && part !== 'head') {
    const pa = _boneW(actor.ch, info.a), pb = _boneW(actor.ch, info.b);
    if (pa && pb) hitPoint = pa.lerp(pb, info.t);
  }
  const partDmg = dmg * (part === 'head' ? 2.1 : part === 'torso' ? 1.15 : 1);
  if (gore.dead) {
    // corpses keep coming apart: parts break off, heads pop off
    gore.parts[part].hp -= partDmg;
    fx.particles.burstBlood(hitPoint, 6, 1.2, dir);
    fx.gibs.burst(hitPoint, dir, dmg > 40 ? 2.6 : 1.8, dmg > 40 ? 5 : 2, dmg > 30);
    if (part === 'head' && gore.parts.head.hp <= 0) severHead(actor, dir);
    else if (LIMB_PARTS.includes(part) && gore.parts[part].hp <= 0) severLimb(actor, hitPoint, dir, part);
    return;
  }
  gore.hp -= dmg;
  gore.parts[part].hp -= partDmg;
  gore.squashT = Math.max(gore.squashT || 0, dmg >= 45 ? 0.16 : 0.08);
  if (dmg >= 11) {
    addWound(actor, part, part === 'head' ? 'Head' : part === 'torso' ? 'Spine1' : info.b,
      clamp(dmg * 0.075, 0.9, 7.5));
  }
  if (LIMB_PARTS.includes(part)) {
    if (dmg >= 28) fractureLimb(actor, info.b, dir);
    if (dmg >= 48) crushLimb(actor, info.b);
  }
  fx.particles.burstBlood(hitPoint, Math.min(64, 10 + dmg * 0.7), clamp(dmg * 0.07, 1.4, 4), dir);
  const killed = gore.hp <= 0;
  const chunkN = killed ? 14 : dmg >= 70 ? 11 : dmg >= 40 ? 8 : dmg >= 18 ? 4 : 2;
  fx.gibs.burst(hitPoint, dir, clamp(1.4 + dmg * 0.035, 1.6, 4.4), chunkN, dmg >= 40);
  fx.blood.growPoolNear(hitPoint, 0.05, 1.25);
  const ch = actor.ch;
  const force = opts.force ?? 1.2;
  try {
    if (ch.rag && ch.rag.active) ch.rag.push(hitPoint, dir, force * 0.9);
    else ch.hit(hitPoint, _tv.copy(dir).multiplyScalar(-1), force);
  } catch (e) { /* reactions are best-effort */ }
  if (!opts.silent) fx.sfx.splatHit();
  if (opts.byPlayer) {
    try { actor.mind?.hurtByPlayer?.(); } catch (e) {}
  }
  panicNearby(hitPoint, 6.5, 3, actor);
  // destroyed parts have consequences
  let cause = null;
  if (part === 'head' && gore.parts.head.hp <= 0) { cause = 'headshot'; severHead(actor, dir); }
  else if (part === 'torso' && gore.parts.torso.hp <= 0) cause = 'organs';
  if (LIMB_PARTS.includes(part) && gore.parts[part].hp <= 0) {
    severLimb(actor, hitPoint, dir, part);
    if (part.startsWith('leg')) { try { ch._fall?.(dir.clone(), 0.9); } catch (e) {} }
  } else if (opts.saw && LIMB_PARTS.includes(part) && Math.random() < 0.3) {
    severLimb(actor, hitPoint, dir, part);
  } else if (opts.slice && LIMB_PARTS.includes(part) && dmg >= 40 && Math.random() < 0.55) {
    severLimb(actor, hitPoint, dir, part);
  }
  if (cause === 'organs') {
    fx.gibs.organs(hitPoint, dir, clamp(2.4 + dmg * 0.02, 2.6, 4));
    fx.gibs.bodyProp('heart', hitPoint.clone(), dir, 3.2, {});
    fx.gibs.bodyProp('gut', hitPoint.clone(), dir, 2.6, {});
  }
  if (gore.hp <= 0) {
    if (!cause) cause = opts.explosion ? 'explosion' : 'wounds';
    if (cause === 'wounds' && Math.random() < 0.4) severLimb(actor, hitPoint, dir);
    killNPC(actor, dir, force, cause);
  } else if (dmg >= 110 && LIMB_PARTS.includes(part)) {
    severLimb(actor, hitPoint, dir, part);
  }
  if (part === 'head' && !gore.dead) { try { actor.ch.setMood('scared', 1); } catch (e) {} }
}

function killNPC(actor, dir, force = 2, cause = null) {
  if (!actor.gore || actor.gore.dead) return;
  actor.gore.dead = true; actor.gore.hp = 0;
  actor.gore.cause = cause || 'wounds';
  actor.gore.bleedT = 8;
  const ch = actor.ch;
  try {
    if (ch._fall) ch._fall(dir.clone(), clamp(force, 1.2, 3));
    else ch.hit(actor.group.position.clone().setY(1.1), _tv.copy(dir).multiplyScalar(-1), 3.2);
  } catch (e) {}
  actor.mind = new GoreMind('doll', actor, mindCtx);
  fx.blood.pool(actor.group.position, 0.75);
  hitmark(true);
  if (serumActive('vamp')) healPlayer(18);
  if (serumActive('boom')) explodeAt(actor.group.position.clone().setY(1), 2.6, 26);
  showHint('NPC ликвидирован' + (CAUSE_TXT[actor.gore.cause] ? ' · ' + CAUSE_TXT[actor.gore.cause] : ''));
}

function killAnimal(av, cause) {
  if (!av.gore || av.gore.dead) return;
  av.gore.dead = true; av.gore.hp = 0; av.gore.cause = cause || 'wounds';
  try { av.thinkT = 1e9; av.state = 'sleep'; } catch (e) {}
  av.group.rotation.z = 1.45;
  av.group.position.y = Math.max(0, (av.pos?.y || 0)) + 0.12;
  const p = (av.pos || av.group.position).clone(); p.y += (av.entry?.height || 1) * 0.5;
  fx.gibs.organs(p, new V3(rand(-1, 1), 0.4, rand(-1, 1)).normalize(), 3.0);
  fx.blood.pool(av.pos || av.group.position, 0.7);
  hitmark(true);
  if (serumActive('vamp')) healPlayer(14);
}

function damageAnimal(av, dmg, hitPoint, dir) {
  if (!av.gore) return;
  if (av.gore.dead) { fx.gibs.burst(hitPoint, dir, 1.8, 2); return; }
  av.gore.hp -= dmg;
  if (dmg >= 11) addWound(av, 'body', null, clamp(dmg * 0.06, 0.8, 6));
  fx.particles.burstBlood(hitPoint, 16, 2.4, dir);
  fx.gibs.burst(hitPoint, dir, clamp(1.6 + dmg * 0.03, 1.8, 4), av.gore.hp <= 0 ? 12 : 5, dmg > 30);
  fx.blood.growPoolNear(hitPoint, 0.06, 1.1);
  fx.sfx.splatHit();
  try { av.poke && av.poke(hitPoint.clone().sub(dir.clone().multiplyScalar(2))); } catch (e) {}
  panicNearby(hitPoint, 7, 4);
  if (av.gore.hp <= 0) killAnimal(av, 'wounds');
}

// bleeding wounds: steady blood loss, pools growing under the victim and
// death by exsanguination when the blood runs out
function tickWounds(a, dt) {
  const gore = a.gore;
  const isAnimal = a.kind === 'animal';
  let drain = 0;
  for (let i = gore.wounds.length - 1; i >= 0; i--) {
    const w = gore.wounds[i];
    w.t += dt;
    if (w.t > w.clot) { gore.wounds.splice(i, 1); continue; }
    const rate = w.rate * (1 - 0.55 * clamp(w.t / w.clot, 0, 1));
    drain += rate;
    gore._bleedAcc = (gore._bleedAcc || 0) + rate * dt;
    if (gore._bleedAcc >= 1) {
      gore._bleedAcc -= 1;
      let p;
      if (isAnimal || !w.bone || !a.ch?.bonePos) {
        p = (a.pos || a.group.position).clone();
        p.y += (a.entry?.height || 1) * 0.55;
      } else {
        p = a.ch.bonePos(w.bone, new V3());
      }
      fx.particles.burstBlood(p, 2, 0.55);
    }
  }
  if (drain <= 0) return;
  gore.bloodLoss = clamp((gore.bloodLoss || 0) + drain * dt, 0, 100);
  gore.hp -= drain * dt * 0.55;
  gore.bleedT = Math.max(gore.bleedT || 0, 1);
  if (Math.random() < dt * 2) fx.blood.growPoolNear(a.group.position, drain * dt * 0.035, 1.25);
  if (drain > 3 && !isAnimal) { try { a.mind?.panic?.(a.group.position, 1.2); } catch (e) {} }
  if (gore.bloodLoss >= 100 || gore.hp <= 0) {
    const cause = gore.bloodLoss >= 100 ? 'bleedout' : 'wounds';
    if (isAnimal) killAnimal(a, cause);
    else killNPC(a, new V3(rand(-1, 1), 0, rand(-1, 1)).normalize(), 1, cause);
  }
}

function panicNearby(point, radius, dur, except = null) {
  for (const a of G.world.actors) {
    if (a.kind !== 'human' || a === except || a.gore?.dead) continue;
    const p = a.group.position;
    if (Math.hypot(p.x - point.x, p.z - point.z) < radius) {
      try { a.mind?.panic?.(point, dur); } catch (e) {}
    }
  }
}

function explodeAt(p, radius = 4.6, dmg = 90) {
  fx.particles.explosion(p);
  fx.tracers.boom(p);
  fx.sfx.explosion();
  G.shake = Math.max(G.shake, 0.5);
  const up = new V3(0, 1, 0);
  for (const a of G.world.actors) {
    const ap = (a.pos || a.group.position).clone(); ap.y += 1;
    const d = ap.distanceTo(p);
    if (d > radius + 1) continue;
    const fall = clamp(1 - d / (radius + 1), 0.15, 1);
    const dir = ap.clone().sub(p); dir.y += 0.7; dir.normalize();
    if (a.kind === 'human') {
      damageNPC(a, dmg * fall, ap.clone().setY(p.y + 1), dir, { force: 3.2 * fall + 0.6, byPlayer: true, silent: true, explosion: true });
      if (a.ch.rag?.active) a.ch.rag.push(ap, dir, 2.2 * fall);
    } else if (a.kind === 'animal') {
      damageAnimal(a, dmg * fall, ap, dir);
    }
  }
  // player
  const pd = camera.position.distanceTo(p);
  if (pd < radius + 1.2 && !mod('invincible')) {
    damagePlayer(Math.round(46 * clamp(1 - pd / (radius + 1.2), 0.1, 1)), p);
  }
  // chain barrels
  for (const pr of G.props) {
    if (pr.dead || pr.kind !== 'barrel') continue;
    if (pr.group.position.distanceTo(p) < radius + 0.5) {
      G.exploding.push({ prop: pr, t: 0.14 + Math.random() * 0.15 });
    }
  }
  panicNearby(p, 13, 6);
}

function damagePlayer(dmg, fromPos = null) {
  if (!G.playing || G.dead || mod('invincible')) return;
  if (serumActive('rage')) dmg *= 0.5;
  G.hp = Math.max(0, G.hp - dmg);
  G.shake = Math.max(G.shake, 0.35);
  G._dmgFlash = clamp(dmg / 45, 0.15, 0.65);
  fx.screenBlood.addBlobs(dmg > 25 ? 9 : 5, clamp(dmg / 18, 0.7, 1.5));
  fx.sfx.hurt();
  updateHpBar();
  if (G.hp <= 0) playerDie(fromPos);
}
function healPlayer(n) {
  if (G.dead) return;
  G.hp = clamp(G.hp + n, 0, 100);
  updateHpBar();
}
function playerDie(fromPos) {
  G.dead = true;
  fx.sfx.setHum(false);
  fx.screenBlood.addBlobs(16, 1.8);
  $('#deathOverlay').classList.add('on');
  document.exitPointerLock?.();
  try { player.ch._fall?.(new V3(0, 0, 1), 1.6); } catch (e) {}
}

function breakProp(pr, dir) {
  if (pr.dead) return;
  pr.dead = true;
  const p = pr.group.position.clone(); p.y += 0.4;
  if (pr.kind === 'barrel') {
    pr.group.visible = false;
    explodeAt(pr.group.position.clone().setY(0.5), 4.6, 95);
  } else {
    fx.particles.burstDebris(p, 0x9a744a, 22, 3);
    fx.sfx.thwack(0.7);
    pr.group.visible = false;
  }
}

// ---------------- weapons handling ----------------
function curDef() { return defOf(G.weaponIdx); }
function ensureWeaponVisible() {
  for (const id in weapons) weapons[id].visible = (id === curDef().id);
}
function switchWeapon(i, silent = false) {
  G.weaponIdx = ((i % WEAPON_DEFS.length) + WEAPON_DEFS.length) % WEAPON_DEFS.length;
  ensureWeaponVisible();
  if (G.grab) releaseGrab(false);
  G.swingT = -1; G._sawAcc = 0;
  document.querySelectorAll('.wslot').forEach((el, k) => el.classList.toggle('on', k === G.weaponIdx));
  $('#portalBtns').classList.toggle('on', coarse && curDef().id === 'portal');
  if (!silent) { fx.sfx.init(); fx.sfx.click(); }
  updateAmmoLabels();
}
function ammoOf(id) {
  if (G.ammo[id] === undefined) G.ammo[id] = defOf(WEAPON_DEFS.findIndex(d => d.id === id)).mag;
  return G.ammo[id];
}
function startReload() {
  const def = curDef();
  if (def.kind !== 'gun' || G.reloading > 0 || ammoOf(def.id) >= def.mag) return;
  G.reloading = def.reload / 1000; G.reloadDef = def;
  fx.sfx.reload();
}

const _muzzlePos = new V3(), _fwd = new V3(), _rightV = new V3(), _upV = new V3();
// Weapon models are built with +Z forward, while cameras look down -Z:
// rotate the model basis 180° around Y so barrels actually point where
// the player aims (otherwise they extend backwards through the camera).
const _Y180 = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);
function weaponOrigin() {
  const giant = mod('giant');
  camera.getWorldDirection(_fwd);
  _rightV.crossVectors(_fwd, camera.up).normalize();
  if (_rightV.lengthSq() < 0.01) _rightV.set(1, 0, 0);
  _upV.crossVectors(_rightV, _fwd).normalize();
  const def = curDef();
  const isMelee = def.kind === 'melee';
  const base = new V3(
    camera.position.x + _rightV.x * 0.23 * giant + _upV.x * -0.19 * giant + _fwd.x * 0.1,
    camera.position.y + _rightV.y * 0.23 * giant + _upV.y * -0.19 * giant + _fwd.y * 0.1,
    camera.position.z + _rightV.z * 0.23 * giant + _upV.z * -0.19 * giant + _fwd.z * 0.1);
  if (isMelee) { base.y -= 0.05 * giant; base.addScaledVector(_fwd, 0.16 * giant); }
  return base;
}

let swingFrom = null, swingTo = null;
function placeWeapon(dt) {
  const def = curDef();
  const g = weapons[def.id];
  if (!g) return;
  const origin = weaponOrigin();
  const recoilBack = G.recoil * 0.05;
  origin.addScaledVector(_fwd, -recoilBack);
  g.position.copy(origin);
  camera.getWorldDirection(_fwd);
  const e = new THREE.Euler(G.pitch + G.recoilPitch, G.yaw + Math.PI, 0, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(e);
  q.multiply(_Y180);
  if (def.kind === 'melee' && G.swingT >= 0) {
    // swing arc: raise, chop across, recover
    const t = clamp(G.swingT / (def.swing / 1000), 0, 1);
    const raise = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5);
    const chop = t > 0.35 ? Math.sin(clamp((t - 0.35) / 0.4, 0, 1) * Math.PI * 0.5) : 0;
    const qRaise = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9 * raise, 0.5 * raise, 0.35 * raise));
    const qChop = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7 * chop, -1.1 * chop, -0.3 * chop));
    q.multiply(qRaise).multiply(qChop);
    origin.addScaledVector(_fwd, 0.12 * raise);
    if (def.id === 'katana') origin.addScaledVector(_rightV, -0.15 * chop);
  } else if (def.kind === 'gun') {
    // slight cant toward center
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.06, 0.02)));
  } else if (def.id === 'portal') {
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, 0.05, 0)));
  }
  if (G.reloading > 0 && def.kind === 'gun') {
    const rt = 1 - G.reloading / (def.reload / 1000);
    const dip = Math.sin(clamp(rt, 0, 1) * Math.PI) * 0.55;
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-dip, 0, 0.25 * dip)));
  }
  g.quaternion.copy(q);
  if (def.saw && g.userData.disc) g.userData.disc.rotation.x += dt * (G.firing ? 44 : 9);
  g.updateMatrixWorld(true);
  // hands IK
  const ch = player.ch;
  try {
    const gripW = g.localToWorld((g.userData.grip || new V3(0, -0.015, 0.03)).clone());
    const poleR = ch._cs ? ch._cs(-0.55, -0.75, -0.35) : new V3(-0.55, -0.75, -0.35);
    ch.setIK('RightHand', { fn: () => gripW.clone(), w: 1, pole: poleR });
    if (g.userData.foreGrip && (def.id === 'rifle' || def.id === 'smg' || def.id === 'shotgun')) {
      const foreW = g.userData.foreGrip.getWorldPosition(new V3());
      const poleL = ch._cs ? ch._cs(0.55, -0.75, -0.35) : new V3(0.55, -0.75, -0.35);
      ch.setIK('LeftHand', { fn: () => foreW.clone(), w: 0.95, pole: poleL });
    } else if (ch.ctrl?.ik) {
      ch.ctrl.ik.LeftHand = undefined;
    }
  } catch (e) { /* IK best effort */ }
  g.userData.muzzle.getWorldPosition(_muzzlePos);
}

function playerFwdDir() {
  camera.getWorldDirection(_fwd);
  return _fwd;
}
function fireOnce() {
  const def = curDef();
  if (def.kind !== 'gun') return;
  const now = G.time;
  if (now - G.lastShot < def.rof / 1000) return;
  if (G.reloading > 0) return;
  if (ammoOf(def.id) <= 0) { fx.sfx.dryFire(); startReload(); G.lastShot = now; return; }
  G.lastShot = now;
  G.ammo[def.id]--;
  updateAmmoLabels();
  fx.sfx.shot(def.sfx);
  G.recoil = 1; G.recoilPitch += def.kick * (def.id === 'shotgun' ? 1.6 : 1);
  playerFwdDir();
  placeWeapon(0);
  fx.tracers.muzzle(_muzzlePos.clone(), _fwd.clone(), def.muzzleSize);
  const ro = camera.position.clone();
  for (let p = 0; p < def.pellets; p++) {
    const dir = _fwd.clone();
    dir.x += rand(-1, 1) * def.spread; dir.y += rand(-1, 1) * def.spread; dir.z += rand(-1, 1) * def.spread;
    dir.normalize();
    const res = raycastWorld(ro, dir, 70);
    const end = res.point || ro.clone().addScaledVector(dir, 70);
    fx.tracers.fire(_muzzlePos.clone(), end, def.id === 'shotgun' ? 0xffb36b : 0xffd27a);
    if (!res.kind) continue;
    if (res.kind === 'map') {
      fx.particles.burstSparks(res.point, 6, 2.2);
      fx.particles.burstDust(res.point, 4, 0.7, 0.75);
      if (serumActive('boom')) explodeAt(res.point, 2.2, 30);
    } else if (res.kind === 'npc') {
      damageNPC(res.actor, def.dmg * mod('gunDmg') * rand(0.85, 1.15), res.point, dir, { head: res.head, force: def.id === 'shotgun' ? 1.1 : def.id === 'rifle' ? 1.5 : 1.3, byPlayer: true });
      // blood spray continues to the surface behind the victim
      try {
        const rc2 = new THREE.Raycaster(ro, dir, res.t + 0.05, 4);
        const bh = rc2.intersectObject(G.map.group, true);
        if (bh.length) {
          const h2 = bh[0];
          const n2 = h2.face ? h2.face.normal.clone().transformDirection(h2.object.matrixWorld) : new V3(0, 1, 0);
          if (Math.abs(n2.y) < 0.7) fx.blood.splat(h2.point, n2, res.head ? 1.7 : 1.15);
          else fx.blood.pool(h2.point, 0.4);
        }
      } catch (e) {}
      if (serumActive('boom') && !res.actor.gore?.dead) explodeAt(res.point, 2.2, 30);
    } else if (res.kind === 'animal') {
      damageAnimal(res.actor, def.dmg * mod('gunDmg'), res.point, dir);
      if (serumActive('boom')) explodeAt(res.point, 2.2, 30);
    } else if (res.kind === 'prop') {
      if (res.prop.kind === 'barrel') { res.prop.hp -= def.dmg; if (res.prop.hp <= 0) breakProp(res.prop, dir); }
      else { res.prop.hp -= def.dmg * 0.6; fx.particles.burstDebris(res.point, 0x9a744a, 6, 1.6); if (res.prop.hp <= 0) breakProp(res.prop, dir); }
    }
  }
  if (def.id === 'shotgun') panicNearby(camera.position, 16, 4);
  if (ammoOf(def.id) === 0) setTimeout(() => startReload(), 260);
}

function meleeSwing() {
  const def = curDef();
  if (def.kind !== 'melee' || def.saw || G.swingT >= 0) return;
  G.swingT = 0; G.swingHitDone = false;
  fx.sfx.swing();
}
function meleeStrikeCheck() {
  const def = curDef();
  const ro = camera.position.clone();
  camera.getWorldDirection(_fwd);
  const range = def.range * mod('giant');
  let hitAny = false;
  const checkPt = (actorPos, actor) => {
    const to = _tv.copy(actorPos).sub(ro); to.y *= 0.6;
    const d = to.length();
    if (d > range + 0.4) return;
    to.normalize();
    if (to.dot(_fwd) < 0.25) return;
    const hitP = actorPos.clone(); hitP.y = clamp(camera.position.y - 0.25, actorPos.y + 0.4, actorPos.y + 1.6);
    const dmg = def.dmg * mod('meleeDmg') * rand(0.9, 1.15);
    const dir = _fwd.clone(); dir.y += 0.15; dir.normalize();
    if (actor.kind === 'human') {
      const aimP = ro.clone().addScaledVector(_fwd, Math.max(0.3, d));
      const ns = nearestSegPoint(actor, aimP);
      const useP = (ns && ns.d < 0.9) ? ns.point : hitP;
      const head = ns?.part === 'head' || (Math.abs(hitP.y - (camera.position.y - 0.2)) < 0.3 && Math.random() < 0.35);
      damageNPC(actor, dmg, useP, dir, { head, slice: !!def.bleed, part: ns?.part, force: (def.knock * mod('knock')) / 4 + 0.8, byPlayer: true });
      fx.sfx.thwack(clamp(def.knock / 7, 0.7, 1.8));
      if (def.bleed) fx.particles.burstBlood(useP, 30, 3.2, dir);
      if (def.knock >= 12 && !actor.gore?.dead) {
        try { actor.ch._fall?.(dir.clone(), 1.8 * mod('knock')); } catch (e) {}
      }
    } else if (actor.kind === 'animal') {
      damageAnimal(actor, dmg, hitP, dir);
      fx.sfx.thwack(1);
    }
    hitAny = true;
  };
  for (const a of [...G.world.actors]) {
    if (a.gore?.dead) continue;
    const p = (a.pos || a.group.position).clone(); p.y += 0.9;
    checkPt(p, a);
  }
  for (const pr of G.props) {
    if (pr.dead) continue;
    const p = pr.group.position.clone(); p.y += 0.45;
    const to = _tv.copy(p).sub(ro);
    if (to.length() < range + 0.3 && to.normalize().dot(_fwd) > 0.3) {
      pr.hp -= def.dmg * mod('meleeDmg');
      fx.particles.burstDebris(p, pr.kind === 'barrel' ? 0xa8231c : 0x9a744a, 8, 2);
      if (pr.hp <= 0) breakProp(pr, _fwd.clone());
      hitAny = true;
    }
  }
  if (hitAny) { G.shake = Math.max(G.shake, 0.22); }
}

// buzzsaw: continuous contact cutting — drains the struck part's HP fast,
// sprays blood and sparks, and frequently takes the limb clean off
function sawTick(dt) {
  const def = curDef();
  G._sawAcc = (G._sawAcc || 0) + dt;
  G._sawSfxT = (G._sawSfxT || 0) - dt;
  if (G._sawSfxT <= 0) { G._sawSfxT = 0.11; fx.sfx.sawBuzz(); }
  camera.getWorldDirection(_fwd);
  const range = def.range * mod('giant');
  const fwdFlat = _fwd.clone().setY(0).normalize();
  let target = null, bd = 1e9;
  for (const a of G.world.actors) {
    const p = a.pos || a.group.position;
    const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
    if (d > range + 0.45) continue;
    const to = _tv.copy(p).sub(camera.position).setY(0);
    if (to.lengthSq() < 1e-6 || to.normalize().dot(fwdFlat) < 0.3) continue;
    if (d < bd) { bd = d; target = a; }
  }
  if (!target) return;
  const blade = camera.position.clone().addScaledVector(_fwd, Math.max(0.5, bd));
  blade.y -= 0.18;
  if (G._sawAcc >= 0.11) {
    G._sawAcc = 0;
    const dir = _fwd.clone();
    const dmg = rand(10, 16) * mod('meleeDmg');
    if (target.kind === 'human') {
      const ns = nearestSegPoint(target, blade);
      const hitP = (ns && ns.d < 1.2) ? ns.point : blade;
      damageNPC(target, dmg, hitP, dir, { byPlayer: true, force: 0.45, saw: true, part: ns?.part });
      fx.particles.burstSparks(hitP, 4, 2);
      fx.particles.burstBlood(hitP, 5, 1.6, dir);
    } else {
      damageAnimal(target, dmg, blade, dir);
      fx.particles.burstSparks(blade, 4, 2);
    }
    G.shake = Math.max(G.shake, 0.12);
  }
}

// ---------------- portal gun ----------------
function portalAim() {
  const ro = camera.position.clone();
  camera.getWorldDirection(_rd);
  const grabRange = 13 * mod('range');
  // npc/animal candidate within grab range (capsule/spheres only)
  let grabTarget = null, grabT = Infinity;
  for (const a of G.world.actors) {
    if (a.kind === 'human') {
      const p = a.group.position;
      const bot = new V3(p.x, p.y + 0.2, p.z), top = new V3(p.x, p.y + 1.55, p.z);
      const t = raySegment(ro, _rd, bot, top, 0.5);
      if (t < grabT && t <= grabRange) { grabT = t; grabTarget = { kind: 'npc', actor: a }; }
    } else if (a.kind === 'animal' && !a.gore?.dead) {
      const p = a.pos || a.group.position;
      const bot = new V3(p.x, p.y + 0.1, p.z), top = new V3(p.x, p.y + (a.entry?.height || 1) * 0.85, p.z);
      const t = raySegment(ro, _rd, bot, top, Math.max(0.5, (a.radius || 0.4) + 0.15));
      if (t < grabT && t <= grabRange) { grabT = t; grabTarget = { kind: 'animal', actor: a }; }
    }
  }
  // severed limbs / heads / organs are grabbable props too
  for (const pr of fx.gibs.props) {
    const t = raySphere(ro, _rd, pr.group.position, (pr.size || 0.14) + 0.17);
    if (t < grabT && t <= grabRange) { grabT = t; grabTarget = { kind: 'gib', prop: pr }; }
  }
  // map hit for spawn point
  let mapHit = null;
  if (G.map) {
    const rc = new THREE.Raycaster(ro, _rd, 0.1, 45);
    const hits = rc.intersectObject(G.map.group, true);
    if (hits.length) mapHit = hits[0];
  }
  return { ro, rd: _rd.clone(), grabTarget, grabT, mapHit };
}

let portalCd = 0;
function portalAction(down) {
  const def = curDef();
  if (def.id !== 'portal') return;
  const aim = portalAim();
  fx.sfx.init();
  if (down) {
    if (G.time < portalCd) return;
    // desktop: LMB on an NPC grabs, on the floor spawns.
    // mobile: explicit mode buttons (portalMode) decide.
    const wantGrab = coarse ? (G.portalMode === 'grab') : (aim.grabTarget && aim.grabT < 12);
    if (wantGrab && aim.grabTarget) {
      startGrab(aim.grabTarget);
      portalCd = G.time + 0.15;
      return;
    }
    if (G.portalMode === 'delete' && aim.grabTarget) { deleteTarget(aim.grabTarget); portalCd = G.time + 0.3; return; }
    if (G.portalMode === 'spawn' || !coarse) {
      if (aim.mapHit && aim.mapHit.face) {
        const n = aim.mapHit.face.normal.clone().transformDirection(aim.mapHit.object.matrixWorld);
        if (n.y > 0.55 && Math.abs(aim.mapHit.point.x) < G.map.bounds.x && Math.abs(aim.mapHit.point.z) < G.map.bounds.z) {
          spawnSelected(aim.mapHit.point.clone());
          portalCd = G.time + 0.35;
          // beam flash to point
          fireBeamTo(aim.mapHit.point, 0.16);
        } else showHint('Портал ставит только на пол');
      }
    }
  }
}
function startGrab(target) {
  if (target.kind === 'gib') {
    const pr = target.prop;
    pr.settled = false;
    if (pr.body) pr.body.wakeUp();
    fx.sfx.grabStart(); fx.sfx.setHum(true);
    G.grab = { target, prev: pr.group.position.clone(), vel: new V3() };
    return;
  }
  const a = target.actor;
  a.gore = a.gore || {};
  a.gore.grabbed = true;
  if (a.kind === 'human') {
    try {
      if (!a.ch.rag?.active) a.ch._fall?.(new V3(rand(-1, 1), 0.4, rand(-1, 1)).normalize(), 0.55);
      a.ch.setMood('scared', 1);
    } catch (e) {}
    a.thinkT = 1e9;
    a.intent = { mode: 'idle', clip: 'idle' };
    a.actT = 0; a.social = null;
  } else if (a.kind === 'animal') {
    const i = G.world.actors.indexOf(a);
    if (i >= 0) G.world.actors.splice(i, 1);
    a.thinkT = 1e9;
  }
  fx.sfx.grabStart(); fx.sfx.setHum(true);
  G.grab = { target, prev: (a.pos || a.group.position).clone(), vel: new V3() };
}
function releaseGrab(throwIt = true) {
  if (!G.grab) return;
  const { target, vel } = G.grab;
  if (target.kind === 'gib') {
    // the physics body keeps its velocity: flick the wrist and it flies
    if (target.prop.body) target.prop.body.wakeUp();
    else target.prop.vel.copy(vel);
    target.prop.settled = false;
    G.grab = null;
    G.beamMesh.visible = false; G.beamCore.visible = false;
    fx.sfx.grabRelease(); fx.sfx.setHum(false);
    return;
  }
  const a = target.actor;
  a.gore.grabbed = false;
  a.thinkT = 0;
  if (a.kind === 'human') {
    try {
      const ch = a.ch;
      if (throwIt && ch.rag?.active) {
        if (vel.lengthSq() > 1.2) {
          for (const b of ch.rag.bodies) b.body.velocity.set(vel.x * 0.85, Math.max(vel.y * 0.85, 0.5), vel.z * 0.85);
        }
      } else if (ch.rag?.active && throwIt) {
        ch.rag.push(a.group.position, vel.clone().normalize(), 1.4);
      }
    } catch (e) {}
  } else if (a.kind === 'animal') {
    if (!G.world.actors.includes(a)) G.world.actors.push(a);
    a.pos.copy(a.group.position);
  }
  G.grab = null;
  G.beamMesh.visible = false; G.beamCore.visible = false;
  fx.sfx.grabRelease(); fx.sfx.setHum(false);
}
function deleteTarget(target) {
  if (target.kind === 'gib') {
    const p = target.prop.group.position.clone();
    fx.particles.portalPuff(p, 0xff4b6b);
    fx.particles.burstDebris(p, 0x8a5cff, 18, 2.4);
    fx.sfx.zapDelete();
    fx.gibs.removeProp(target.prop);
    if (G.grab?.target === target) { G.grab = null; G.beamMesh.visible = false; G.beamCore.visible = false; fx.sfx.setHum(false); }
    showHint('Удалено');
    return;
  }
  const a = target.actor;
  const p = (a.pos || a.group.position).clone(); p.y += 0.9;
  fx.particles.portalPuff(p, 0xff4b6b);
  fx.particles.burstDebris(p, 0x8a5cff, 26, 3);
  fx.sfx.zapDelete();
  if (a.kind === 'human') {
    try { a.ch._ragStop?.(); } catch (e) {}
  }
  G.world.removeActor(a);
  updateNpcCounter();
  if (G.grab?.target.actor === a) { G.grab = null; G.beamMesh.visible = false; G.beamCore.visible = false; fx.sfx.setHum(false); }
  showHint('Удалено');
}
function fireBeamTo(point, dur = 0.5) {
  placeWeapon(0);
  const from = _muzzlePos.clone();
  const dir = point.clone().sub(from);
  const len = dir.length();
  if (!isFinite(len) || len < 0.08) return;
  G.beamMesh.position.copy(from);
  G.beamMesh.lookAt(point);
  G.beamMesh.scale.set(1, 1, len);
  G.beamMesh.visible = true;
  G.beamCore.position.copy(point);
  G.beamCore.visible = true;
  G.beamUntil = G.time + dur;
}
function updateGrab(dt) {
  if (!G.grab) {
    if (G.beamMesh.visible && G.time > (G.beamUntil || 0)) { G.beamMesh.visible = false; G.beamCore.visible = false; }
    return;
  }
  const a = G.grab.target.actor;
  camera.getWorldDirection(_rd);
  const dist = clamp(3.2, 1.2, 13 * mod('range'));
  const target = camera.position.clone().addScaledVector(_rd, dist);
  target.y = Math.max(0.55, target.y);
  if (G.grab.target.kind === 'gib') {
    const pr = G.grab.target.prop;
    const cur = pr.group.position.clone();
    if (pr.body) {
      let vx = (target.x - cur.x) * 9, vy = (target.y - cur.y) * 9, vz = (target.z - cur.z) * 9;
      const sp = Math.hypot(vx, vy, vz);
      if (sp > 15) { const cl = 15 / sp; vx *= cl; vy *= cl; vz *= cl; }
      pr.body.velocity.set(vx, vy, vz);
      pr.body.angularVelocity.scale(0.7, pr.body.angularVelocity);
      pr.body.wakeUp();
      G.grab.vel.set(vx, vy, vz);
    } else {
      pr.group.position.lerp(target, clamp(dt * 9, 0, 1));
      G.grab.vel.copy(target).sub(cur).divideScalar(Math.max(dt, 0.001));
    }
    G.grab.prev.copy(pr.group.position);
    fireBeamTo(pr.group.position.clone(), 0.1);
    return;
  }
  const cur = (a.pos || a.group.position).clone();
  const delta = target.clone().sub(cur).multiplyScalar(clamp(dt * 7, 0, 1));
  const newPos = cur.clone().add(delta);
  // keep inside map
  newPos.x = clamp(newPos.x, -G.map.bounds.x, G.map.bounds.x);
  newPos.z = clamp(newPos.z, -G.map.bounds.z, G.map.bounds.z);
  newPos.y = clamp(newPos.y, 0.3, 4);
  const realDelta = newPos.clone().sub(cur);
  G.grab.vel.copy(realDelta).divideScalar(Math.max(dt, 0.001));
  if (G.grab.vel.lengthSq() > 144) G.grab.vel.setLength(12); // sane throw speed
  if (a.kind === 'human') {
    a.group.position.copy(newPos);
    a.pos = a.group.position;
    // move ragdoll bodies along so the pose follows the group
    try {
      if (a.ch.rag?.active) for (const b of a.ch.rag.bodies) { b.body.position.x += realDelta.x; b.body.position.y += realDelta.y; b.body.position.z += realDelta.z; }
    } catch (e) {}
  } else {
    a.group.position.copy(newPos);
    a.pos.copy(newPos);
  }
  G.grab.prev.copy(newPos);
  fireBeamTo(newPos.clone().setY(newPos.y + 0.8), 0.1);
  if (Math.random() < 0.5) fx.particles.portalPuff(newPos.clone().setY(newPos.y + 0.7), 0x8a5cff);
}

// ---------------- serums ----------------
const SERUMS = [
  { id: 'str', name: 'Сила', icon: 'dumbbell', dur: 25, color: '#ff8a3c', desc: 'Ближний бой ×3 и отброс ×3' },
  { id: 'spd', name: 'Скорость', icon: 'zap', dur: 20, color: '#ffd23e', desc: 'Бег ×1.7, шире обзор' },
  { id: 'giant', name: 'Гигант', icon: 'expand', dur: 30, color: '#ff5a8a', desc: 'Ты в 1.6 раза больше, удары длиннее' },
  { id: 'titan', name: 'Титан', icon: 'shield', dur: 15, color: '#7ab8ff', desc: 'Полная неуязвимость' },
  { id: 'slow', name: 'Замедление', icon: 'timer', dur: 12, color: '#53e0ff', desc: 'Мир в замедлении ×3' },
  { id: 'rage', name: 'Ярость', icon: 'flame', dur: 25, color: '#ff3b30', desc: 'Урон +60%, сопротивление 50%, сердце колотится' },
  { id: 'jump', name: 'Прыгун', icon: 'rocket', dur: 30, color: '#b493ff', desc: 'Прыжок ×2, лёгкая гравитация' },
  { id: 'regen', name: 'Регенерация', icon: 'heart-pulse', dur: 20, color: '#53e08a', desc: '+6 HP в секунду' },
  { id: 'boom', name: 'Взрывные удары', icon: 'bomb', dur: 20, color: '#ffa02e', desc: 'Попадания взрываются' },
  { id: 'magnet', name: 'Магнит', icon: 'magnet', dur: 25, color: '#8a5cff', desc: 'Портал-луч бьёт вдвое дальше' },
  { id: 'night', name: 'Ночное зрение', icon: 'eye', dur: 60, color: '#3aff7a', desc: 'Видеть в темноте' },
  { id: 'vamp', name: 'Вампиризм', icon: 'droplet', dur: 30, color: '#e02040', desc: 'Убийства лечат тебя' },
];
function injectSerum(id) {
  const s = SERUMS.find(x => x.id === id);
  if (!s || !G.playing || G.dead) return;
  G.serums.set(id, G.time + s.dur);
  fx.sfx.init(); fx.sfx.inject();
  showHint(s.name + ': ' + s.desc, 2.6);
  toastEl(s.name.toUpperCase(), s.color);
  updateSerumUI();
}
function updateSerumUI() {
  const now = G.time;
  for (const [id, ends] of [...G.serums]) if (ends <= now) G.serums.delete(id);
  document.querySelectorAll('.sbtn').forEach(btn => {
    const id = btn.dataset.serum;
    const ends = G.serums.get(id);
    const s = SERUMS.find(x => x.id === id);
    if (ends) {
      const left = ends - now;
      btn.classList.add('active');
      btn.style.setProperty('--p', clamp(1 - left / s.dur, 0, 1));
      btn.querySelector('.cd').style.setProperty('--p', clamp(1 - left / s.dur, 0, 1));
    } else {
      btn.classList.remove('active');
      btn.style.setProperty('--p', 0);
    }
  });
  // rebuild chips only when the signature changes (once per second per serum)
  const sig = [...G.serums].map(([id, e]) => id + Math.ceil(e - now)).join('|');
  if (sig !== G._chipSig) {
    G._chipSig = sig;
    const chips = $('#serumChips');
    chips.innerHTML = '';
    for (const [id, ends] of G.serums) {
      const s = SERUMS.find(x => x.id === id);
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.style.borderColor = s.color;
      chip.innerHTML = `<i data-lucide="${s.icon}"></i>${s.name} ${Math.ceil(ends - now)}с`;
      chips.appendChild(chip);
    }
    if (window.lucide) lucide.createIcons();
  }
  // tint priority: night > slow > rage
  const tint = $('#serumTint');
  if (serumActive('night')) { tint.style.background = 'rgba(60,255,130,0.16)'; tint.style.opacity = 1; }
  else if (serumActive('slow')) { tint.style.background = 'rgba(80,160,255,0.13)'; tint.style.opacity = 1; }
  else if (serumActive('rage')) { tint.style.background = 'rgba(255,40,30,0.10)'; tint.style.opacity = 1; }
  else tint.style.opacity = 0;
  const dmg = $('#dmgVin');
  const ragePulse = serumActive('rage') ? (0.35 + Math.sin(G.time * 6) * 0.12) : 0;
  const lowHp = G.hp < 35 && !G.dead ? 0.35 : 0;
  dmg.style.opacity = clamp(ragePulse + lowHp + (G._dmgFlash || 0), 0, 0.85);
  if (G.map?.hemi) G.map.hemi.intensity = (G.mapId === 'warehouse' ? 0.5 : 0.85) * (serumActive('night') ? 2.1 : 1);
}

// ---------------- HUD helpers ----------------
let hintTimer = null;
function showHint(text, dur = 2.2) {
  const h = $('#hint');
  h.textContent = text; h.classList.add('on');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.remove('on'), dur * 1000);
}
let toastTimer = null;
function toastEl(text, color = '#fff') {
  const t = $('#toast');
  t.textContent = text; t.style.color = color; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1400);
}
function updateHpBar() {
  const f = $('#hpFill');
  f.style.width = clamp(G.hp, 0, 100) + '%';
  f.classList.toggle('low', G.hp < 35);
  $('#hpLabel').textContent = 'ЗДОРОВЬЕ · ' + Math.ceil(G.hp);
}
let hitT = 0;
function hitmark(kill = false) {
  const h = $('#hitmark');
  h.classList.toggle('kill', kill);
  h.style.opacity = 1;
  hitT = 0.22;
}
function updateNpcCounter() {
  const el = $('#npcCounter');
  if (!el || !G.world) return;
  const h = G.world.actors.filter(a => a.kind === 'human').length;
  const dead = G.world.actors.filter(a => a.kind === 'human' && a.gore?.dead).length;
  const an = G.world.actors.filter(a => a.kind === 'animal').length;
  el.textContent = `Люди: ${h} (трупы: ${dead}) · Животные: ${an}`;
}
function updateAmmoLabels() {
  document.querySelectorAll('.wslot').forEach((el, i) => {
    const def = WEAPON_DEFS[i];
    const wk = el.querySelector('.wk');
    if (!wk) return;
    wk.textContent = def.kind === 'gun' ? `${ammoOf(def.id)}/${def.mag}` : def.kind === 'melee' ? 'ближний' : 'спаун/луч';
  });
}

// speech bubbles
const bubbles = [];
function showBubble(actor, text) {
  if (!actor || !G.playing) return;
  let b = bubbles.find(x => x.actor === actor);
  if (!b) {
    if (bubbles.length > 7) { const old = bubbles.shift(); old.el.remove(); }
    const el = document.createElement('div');
    el.className = 'glass';
    el.style.cssText = 'position:absolute;left:0;top:0;padding:5px 10px;font-size:12.5px;font-weight:600;border-radius:12px;pointer-events:none;max-width:230px;transform:translate(-50%,-100%);white-space:normal;';
    $('#hud').appendChild(el);
    b = { actor, el, until: 0 };
    bubbles.push(b);
  }
  b.el.textContent = text;
  b.until = G.time + 3.2;
  b.el.style.opacity = 1;
}
function updateBubbles() {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (G.time > b.until) { b.el.style.opacity = Math.max(0, parseFloat(b.el.style.opacity || 1) - 0.06); if (parseFloat(b.el.style.opacity || 0) <= 0.02) { b.el.remove(); bubbles.splice(i, 1); } continue; }
    const p = (b.actor.pos || b.actor.group.position).clone();
    const ch = b.actor.ch;
    let y = p.y + 2.0;
    try { if (ch && ch.headCenter) y = ch.headCenter(_tv).y + 0.35; } catch (e) {}
    _tv2.set(p.x, y, p.z).project(camera);
    if (_tv2.z > 1) { b.el.style.opacity = 0; continue; }
    b.el.style.opacity = 1;
    b.el.style.left = ((_tv2.x * 0.5 + 0.5) * innerWidth) + 'px';
    b.el.style.top = ((-_tv2.y * 0.5 + 0.5) * innerHeight) + 'px';
  }
}

// ---------------- player physics / movement ----------------
let stepAcc = 0;
function updatePlayer(dt) {
  const ch = player.ch;
  const sprint = G.keys['shift'] || serumActive('spd');
  const baseSpeed = (sprint ? 6.6 : 4.1) * mod('speed') * (G.grab ? 0.75 : 1);
  const fwdIn = (G.keys['w'] ? 1 : 0) - (G.keys['s'] ? 1 : 0) + joyVec.y;
  const strafeIn = (G.keys['d'] ? 1 : 0) - (G.keys['a'] ? 1 : 0) + joyVec.x;
  const sin = Math.sin(G.yaw), cos = Math.cos(G.yaw);
  // body forward = (sin, 0, cos); body right = (-cos, 0, sin)
  let mx = sin * fwdIn + -cos * strafeIn;
  let mz = cos * fwdIn + sin * strafeIn;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  const speedNow = Math.hypot(mx, mz) * baseSpeed;
  G.pos.x += mx * baseSpeed * dt;
  G.pos.z += mz * baseSpeed * dt;
  resolveCollisions(G.pos, 0.36);
  // vertical
  const grav = 22 * mod('grav');
  G.velY -= grav * dt;
  G.pos.y += G.velY * dt;
  if (G.pos.y <= 0) { G.pos.y = 0; G.velY = 0; G.grounded = true; } else G.grounded = false;
  // body follows
  const giant = mod('giant');
  ch.group.scale.setScalar(giant);
  ch.group.position.set(G.pos.x, G.pos.y, G.pos.z);
  ch.group.rotation.y = G.yaw;
  // locomotion clip sync (re-check identity each frame so late-loaded clips apply)
  const moving = ml > 0.05;
  const want = !G.grounded ? 'jump' : moving ? (speedNow > 5.2 ? 'run' : 'walk') : 'idle';
  const clip = player.clips[want] || player.clips.idle;
  if (clip) {
    if (ch.clip !== clip) ch.setAnimation('clip', { clip, force: true });
    if (want === 'idle') ch.speed = 1;
    else if (clip.speed) ch.speed = clamp(Math.max(speedNow, 1.2) / clip.speed, 0.25, 2.6);
  } else if (playingClip !== want) {
    playingClip = want;
    ch.setAnimation('idle', { force: true });
  }
  ch.update(dt);
  // head bob + camera
  if (moving && G.grounded) {
    G.bobPhase += dt * (speedNow > 5.2 ? 11 : 8);
    G.bobY = Math.sin(G.bobPhase) * 0.028;
    stepAcc += dt * speedNow;
    if (stepAcc > 2.6) { stepAcc = 0; fx.sfx.step(); }
  } else G.bobY *= 0.8;
  const eye = 1.62 * giant;
  camera.position.set(G.pos.x, G.pos.y + eye + G.bobY, G.pos.z);
  camera.position.addScaledVector(_tv.set(Math.sin(G.yaw), 0, Math.cos(G.yaw)), 0.07 * giant);
  // shake
  if (G.shake > 0.001) {
    camera.position.x += rand(-1, 1) * G.shake * 0.05;
    camera.position.y += rand(-1, 1) * G.shake * 0.05;
    G.shake = Math.max(0, G.shake - dt * 2.2);
  }
  const fov = 74 + (speedNow > 5.2 && moving ? 5 : 0) + (serumActive('spd') ? 6 : 0) + (serumActive('slow') ? -4 : 0);
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
  camera.quaternion.setFromEuler(_eul.set(G.pitch + G.recoilPitch + rand(-1, 1) * G.shake * 0.03, G.yaw + Math.PI + rand(-1, 1) * G.shake * 0.03, 0, 'YXZ'));
}
const _eul = new THREE.Euler();
let playingClip = 'idle';
const joyVec = { x: 0, y: 0 };

// ---------------- NPC tick (aggressor strikes, bleeding) ----------------
function tickNPCs(dt) {
  for (const a of [...G.world.actors]) {
    const gore = a.gore;
    if (!gore) continue;
    if (a.kind === 'animal') {
      if (!gore.dead && gore.wounds?.length) tickWounds(a, dt);
      continue;
    }
    if (a.kind !== 'human') continue;
    if (gore.dead) {
      a._punch = null;
      if (gore.bleedT > 0) {
        gore.bleedT -= dt;
        fx.blood.growPoolNear(a.group.position, dt * 0.05, 1.3);
        if (Math.random() < dt * 3) {
          const p = a.group.position.clone(); p.y += 0.25;
          fx.particles.burstBlood(p, 2, 0.5);
        }
      }
      continue;
    }
    // open wounds bleed continuously; enough blood loss is fatal
    if (gore.wounds?.length) tickWounds(a, dt);
    if (gore.dead) continue; // bled out just now
    applyDeform(a, dt);
    // grabbed by portal: world brain frozen (thinkT huge), skip strike
    if (gore.grabbed) continue;
    // aggressor / angered strikes
    const mind = a.mind;
    // angry NPCs don't stop to hug: cancel any social the world staged
    if (a.social && mind && (mind.type === 'aggressive' || mind.angerT > 0)) {
      try { G.world._endSocial?.(a); } catch (e) {}
      a.actT = 0; a.intent = null; a.thinkT = 0;
    }
    // start a visible punch: library boxing pose (jab/cross cycle) + body
    // lunge toward the victim; the damage lands at the extension moment
    if (mind && mind.striking && mind.strikeCd <= 0 && !a._punch) {
      mind.strikeCd = 0.95;
      const p = a.group.position.clone();
      const targetsPlayer = mind.strikeTargetKind !== 'human';
      let victim = null;
      if (!targetsPlayer) {
        let bd = 1.9;
        for (const o of G.world.actors) {
          if (o.kind !== 'human' || o === a || o.gore?.dead) continue;
          const d = o.group.position.distanceTo(p);
          if (d < bd) { bd = d; victim = o; }
        }
      }
      try { a.ch.setAnimation('boxing', { force: true }); } catch (e) {}
      a.actT = 0.55;
      const facePos = targetsPlayer ? camera.position : victim?.group.position;
      if (facePos) a._facePos = { x: facePos.x, z: facePos.z };
      const dir = facePos
        ? facePos.clone().sub(p).setY(0).normalize()
        : new V3(Math.sin(a.group.rotation.y), 0, Math.cos(a.group.rotation.y));
      a._punch = { t: 0, dur: 0.5, targetsPlayer, victim, dir, hitDone: false, prevLunge: 0 };
    }
    if (a._punch) {
      const pu = a._punch;
      pu.t += dt;
      const u = clamp(pu.t / pu.dur, 0, 1);
      const lunge = Math.sin(Math.PI * Math.min(1, u * 1.05)) * 0.22;
      const dl = lunge - pu.prevLunge;
      pu.prevLunge = lunge;
      if (dl) { a.group.position.addScaledVector(pu.dir, dl); a.pos = a.group.position; }
      if (!pu.hitDone && pu.t >= pu.dur * 0.4) {
        pu.hitDone = true;
        const p = a.group.position.clone();
        if (pu.targetsPlayer) {
          if (!G.dead && G.playing) {
            const d = Math.hypot(camera.position.x - p.x, camera.position.z - p.z);
            if (d < 2.1) { damagePlayer(Math.round(rand(7, 14))); fx.sfx.thwack(0.7); }
          }
        } else if (pu.victim && !pu.victim.gore?.dead && G.world.actors.includes(pu.victim)) {
          const hitP = pu.victim.group.position.clone(); hitP.y += 1.25;
          const dir = hitP.clone().sub(p).setY(0.1).normalize();
          damageNPC(pu.victim, rand(8, 14), hitP, dir, { force: 1.5, byPlayer: false });
          fx.sfx.thwack(0.6);
        }
      }
      if (pu.t >= pu.dur) a._punch = null;
    }
    // keep aggressive minds thinking fast for responsive chase
    if ((mind?.type === 'aggressive' || mind?.angerT > 0) && !gore.grabbed) a.thinkT = Math.min(a.thinkT, 0.05);
  }
}

// ---------------- main loop ----------------
function renderOnce() {
  updateFpClip();
  try { renderer.render(scene, camera); } catch (e) {
    if (!G._renderWarned) { G._renderWarned = true; console.warn('[goresim] render error', e); }
  }
}
let lastT = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now();
  let dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const overlaysOpen = document.querySelector('.overlay.on') !== null;
  if (!G.playing || G.paused || overlaysOpen) {
    if (G.playing) renderOnce();
    return;
  }
  const wdt = dt * mod('timeScale');
  G.time += dt;
  updateFpClip();
  // serums tick
  let changed = false;
  for (const [id, ends] of [...G.serums]) if (ends <= G.time) { G.serums.delete(id); changed = true; }
  if (changed) showHint('Сыворотка закончилась');
  if (serumActive('regen')) healPlayer(6 * dt);
  if (serumActive('rage') && (G.time % 1.1) < dt) fx.sfx.heartbeat();
  updateSerumUI();
  // player
  if (!G.dead) {
    player.ch.group.rotation.y = G.yaw;
    updatePlayer(dt);
    placeWeapon(dt);
  } else {
    // dead cam: sink to floor
    camera.position.y = Math.max(0.35, camera.position.y - dt * 0.6);
    try { player.ch.update(dt); } catch (e) {}
  }
  // jump input
  if (G.keys['jump'] && G.grounded && !G.dead) {
    G.velY = 7.4 * mod('jump'); G.grounded = false; G.keys['jump'] = false;
  }
  // world (guarded: one bad actor must never stall the whole game)
  try { G.world.step(wdt); } catch (e) {
    if (!G._worldWarned) { G._worldWarned = true; console.warn('[goresim] world.step error', e); }
  }
  // keep NPCs inside map colliders
  for (const a of G.world.actors) {
    if (a.kind === 'human' && !a.gore?.grabbed) {
      const p = a.group.position;
      const ox = p.x, oz = p.z;
      resolveCollisions(p, 0.38);
      a.pos = p;
      void ox; void oz;
    } else if (a.kind === 'animal' && !a.gore?.grabbed && !a.gore?.dead) {
      resolveCollisions(a.pos, a.radius || 0.4);
    }
  }
  tickNPCs(wdt);
  updateGrab(dt);
  // weapon timers
  if (G.reloading > 0) {
    G.reloading -= dt;
    if (G.reloading <= 0) { const d = G.reloadDef; if (d) G.ammo[d.id] = d.mag; updateAmmoLabels(); }
  }
  if (G.swingT >= 0) {
    const def = curDef();
    G.swingT += dt;
    const total = def.swing / 1000;
    if (!G.swingHitDone && G.swingT >= total * 0.42) { G.swingHitDone = true; meleeStrikeCheck(); }
    if (G.swingT >= total) G.swingT = -1;
  }
  G.recoil = Math.max(0, G.recoil - dt * 9);
  G.recoilPitch *= Math.exp(-dt * 7.5);
  // firing
  const def = curDef();
  if (G.firing && !G.dead) {
    if (def.id === 'portal') { /* handled on down + hold grab in updateGrab; repeat spawn on hold */ if (!G.grab) portalAction(true); }
    else if (def.kind === 'gun') { if (def.auto || !G._semiLocked) { fireOnce(); if (!def.auto) G._semiLocked = true; } }
    else if (def.kind === 'melee') { if (def.saw) sawTick(dt); else meleeSwing(); }
  }
  // particles mostly real-time; slow-mo drags them a little for feel
  fx.particles.update(dt * (0.45 + 0.55 * mod('timeScale')));
  fx.gibs.update(dt * (0.45 + 0.55 * mod('timeScale')));
  // chained barrel explosions
  for (let i = G.exploding.length - 1; i >= 0; i--) {
    const ex = G.exploding[i];
    ex.t -= dt;
    if (ex.t <= 0) {
      G.exploding.splice(i, 1);
      if (!ex.prop.dead) breakProp(ex.prop, new V3(0, 1, 0));
    }
  }
  fx.blood.update(dt);
  fx.tracers.update(dt);
  fx.screenBlood.update(dt);
  G._dmgFlash = Math.max(0, (G._dmgFlash || 0) - dt * 1.4);
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('#hitmark').style.opacity = 0; }
  updateBubbles();
  // portal hint
  if (def.id === 'portal' && !G.dead) {
    const aim = portalAim();
    if (G.grab) showHint('ЛКМ отпустить — бросок', 0.4);
    else if (aim.grabTarget) showHint('Держать ЛКМ — схватить лучом · ПКМ — удалить', 0.4);
    else if (aim.mapHit && aim.mapHit.face && aim.mapHit.face.normal.y > 0.4) showHint('ЛКМ — заспавнить: ' + spawnLabel(), 0.4);
  }
  renderOnce();
}

function spawnLabel() {
  const s = G.spawnSel;
  if (s.kind === 'human') return (s.sex === 'f' ? 'Женщина' : 'Мужчина') + ' (' + CHAR_TYPES[s.char].name + ')';
  if (s.kind === 'animal') return (animalById(s.id)?.name || s.id);
  return s.id === 'barrel' ? 'Бочка' : 'Ящик';
}

// ---------------- input ----------------
function bindInput() {
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    const overlay = document.querySelector('.overlay.on');
    $('#lockHint').classList.toggle('on', !locked && G.playing && !coarse && !overlay && !G.dead);
    if (!locked) { G.firing = false; if (G.grab) releaseGrab(false); }
  });
  $('#lockHint').addEventListener('click', () => {
    if (!coarse) canvas.requestPointerLock?.();
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('mousemove', e => {
    if (!G.playing || G.dead) return;
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      G.yaw -= e.movementX * 0.0021;
      G.pitch = clamp(G.pitch - e.movementY * 0.0021, -1.45, 1.45);
    } else if (G.dragging) {
      G.yaw -= (e.clientX - G.lastMX) * 0.005;
      G.pitch = clamp(G.pitch - (e.clientY - G.lastMY) * 0.005, -1.45, 1.45);
      G.lastMX = e.clientX; G.lastMY = e.clientY;
    }
  });
  canvas.addEventListener('mousedown', e => {
    if (!G.playing) return;
    fx.sfx.init();
    if (document.pointerLockElement !== canvas && !coarse) {
      // drag-look fallback (also lets the user re-lock by clicking)
      G.dragging = true; G.lastMX = e.clientX; G.lastMY = e.clientY;
      if (e.button === 0) canvas.requestPointerLock?.();
    }
    if (e.button === 0) {
      G.mouseDown = true; G.firing = true; G._semiLocked = false;
      if (document.querySelector('.overlay.on')) return;
      const def = curDef();
      if (def.id === 'portal') portalAction(true);
      else if (def.kind === 'melee') meleeSwing();
      else if (def.kind === 'gun' && !def.auto) { fireOnce(); G._semiLocked = true; }
    } else if (e.button === 2) {
      G.rmbDown = true;
      if (curDef().id === 'portal') {
        const aim = portalAim();
        if (aim.grabTarget) { deleteTarget(aim.grabTarget); portalCd = G.time + 0.3; }
      }
    }
  });
  addEventListener('mouseup', e => {
    if (e.button === 0) {
      G.mouseDown = false; G.firing = false; G.dragging = false; G._semiLocked = false;
      if (G.grab) releaseGrab(true);
    }
    if (e.button === 2) G.rmbDown = false;
  });
  addEventListener('wheel', e => {
    if (!G.playing || document.querySelector('.overlay.on')) return;
    switchWeapon(G.weaponIdx + (e.deltaY > 0 ? 1 : -1));
  }, { passive: true });
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if ([' ', 'tab'].includes(k)) e.preventDefault();
    G.keys[k] = true;
    if (k === ' ') G.keys.jump = true;
    if (k === 'shift') G.keys.shift = true;
    if (!G.playing) return;
    if (k >= '1' && k <= '9') switchWeapon(+k - 1);
    else if (k === 'r') startReload();
    else if (k === 'tab') { e.preventDefault(); toggleMenu(); }
    else if (k === 'escape') { /* pointer lock handles */ }
    else if (k === 'm') toggleSound();
    else if (k === 'h') toggleHelp(true);
    else if (k.toLowerCase() === 'f') {
      if (curDef().id === 'portal') { const aim = portalAim(); if (aim.grabTarget) deleteTarget(aim.grabTarget); }
    }
    // serums F1..F12 (e.key === 'F1'..)
    const fmatch = /^f(\d{1,2})$/.exec(e.key.toLowerCase());
    if (fmatch) {
      const n = +fmatch[1];
      if (n >= 1 && n <= 12) { e.preventDefault(); injectSerum(SERUMS[n - 1].id); }
    }
  });
  addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    G.keys[k] = false;
    if (k === ' ') G.keys.jump = false;
    if (k === 'shift') G.keys.shift = false;
  });
  // touch: floating joystick anywhere on the left part of the screen (the
  // base appears under the thumb), look-drag on the right part
  let lookId = null, lx = 0, ly = 0, joyId = null, joyCx = 0, joyCy = 0;
  const joyBase = $('#joyBase'), joyKnob = $('#joyKnob');
  const joySet = e => {
    let dx = (e.clientX - joyCx) / 52, dy = (e.clientY - joyCy) / 52;
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    if (l < 0.14) { joyVec.x = 0; joyVec.y = 0; } else { joyVec.x = dx; joyVec.y = -dy; }
    joyKnob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
  };
  const joyEnd = e => {
    if (e.pointerId === joyId) {
      joyId = null; joyVec.x = joyVec.y = 0;
      joyKnob.style.transform = 'translate(-50%,-50%)';
      joyBase.classList.remove('on');
    }
  };
  canvas.addEventListener('pointerdown', e => {
    if (!G.playing || e.pointerType !== 'touch') return;
    if (e.clientX <= innerWidth * 0.45 && joyId === null) {
      joyId = e.pointerId;
      joyCx = clamp(e.clientX, 60, Math.max(60, innerWidth * 0.45));
      joyCy = clamp(e.clientY, 60, Math.max(60, innerHeight - 60));
      joyBase.style.left = joyCx + 'px';
      joyBase.style.top = joyCy + 'px';
      joyBase.classList.add('on');
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      joySet(e);
    } else if (e.clientX > innerWidth * 0.45 && lookId === null) {
      lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === joyId && G.playing && !G.dead) { joySet(e); return; }
    if (e.pointerId !== lookId || !G.playing || G.dead) return;
    G.yaw -= (e.clientX - lx) * 0.0048;
    G.pitch = clamp(G.pitch - (e.clientY - ly) * 0.0048, -1.45, 1.45);
    lx = e.clientX; ly = e.clientY;
  });
  const endLook = e => { if (e.pointerId === lookId) lookId = null; };
  canvas.addEventListener('pointerup', e => { endLook(e); joyEnd(e); });
  canvas.addEventListener('pointercancel', e => { endLook(e); joyEnd(e); });
  // touch buttons
  const holdBtn = (id, down, up) => {
    const el = $(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); down(); });
    el.addEventListener('pointerup', e => { up && up(); });
    el.addEventListener('pointercancel', e => { up && up(); });
  };
  holdBtn('#btnFire', () => {
    fx.sfx.init();
    G.firing = true; G._semiLocked = false;
    const def = curDef();
    if (def.id === 'portal') portalAction(true);
    else if (def.kind === 'melee') meleeSwing();
    else if (def.kind === 'gun' && !def.auto) fireOnce();
  }, () => { G.firing = false; if (G.grab) releaseGrab(true); });
  holdBtn('#btnJump', () => { G.keys.jump = true; }, () => { G.keys.jump = false; });
  $('#btnWPrev').addEventListener('click', () => switchWeapon(G.weaponIdx - 1));
  $('#btnWNext').addEventListener('click', () => switchWeapon(G.weaponIdx + 1));
  document.querySelectorAll('.pbtn').forEach(b => {
    b.addEventListener('click', () => {
      G.portalMode = b.dataset.mode;
      document.querySelectorAll('.pbtn').forEach(x => x.classList.toggle('sel', x === b));
      if (G.grab && G.portalMode !== 'grab') releaseGrab(false);
    });
  });
}

function toggleSound() {
  G.soundOn = !G.soundOn;
  fx.sfx.muted = !G.soundOn;
  $('#btnSound').innerHTML = `<i data-lucide="${G.soundOn ? 'volume-2' : 'volume-x'}"></i>`;
  if (window.lucide) lucide.createIcons();
  if (!G.soundOn) fx.sfx.setHum(false);
  showHint(G.soundOn ? 'Звук включён' : 'Звук выключен');
}
function openOverlay(sel) {
  document.querySelectorAll('.overlay').forEach(o => o.classList.remove('on'));
  if (sel) $(sel).classList.add('on');
  $('#lockHint').classList.remove('on');
  if (sel) document.exitPointerLock?.();
}
function toggleMenu(force) {
  const m = $('#menuOverlay');
  const open = force === true ? true : !m.classList.contains('on');
  openOverlay(open ? '#menuOverlay' : null);
  if (!open && G.playing && !coarse) canvas.requestPointerLock?.();
}
function toggleHelp(force) {
  const m = $('#helpOverlay');
  const open = force === true ? true : force === false ? false : !m.classList.contains('on');
  openOverlay(open ? '#helpOverlay' : null);
  if (!open && G.playing && !coarse) canvas.requestPointerLock?.();
}

// ---------------- UI build ----------------
function buildWeaponBar() {
  const bar = $('#weapBar');
  bar.innerHTML = '';
  WEAPON_DEFS.forEach((def, i) => {
    const el = document.createElement('div');
    el.className = 'wslot' + (i === G.weaponIdx ? ' on' : '');
    el.innerHTML = `<i data-lucide="${def.icon}"></i><span class="wn">${def.short}</span><span class="wk"></span><span class="wk" style="opacity:.45">${i + 1}</span>`;
    el.addEventListener('click', () => { switchWeapon(i); });
    bar.appendChild(el);
  });
  if (window.lucide) lucide.createIcons();
  updateAmmoLabels();
}
function buildSerumPanel() {
  const panel = $('#serumPanel');
  SERUMS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'sbtn';
    b.dataset.serum = s.id;
    b.title = `${s.name} — ${s.desc} (F${i + 1})`;
    b.style.color = s.color;
    b.innerHTML = `<span class="cd"></span><i data-lucide="${s.icon}"></i><span class="sk">F${i + 1}</span>`;
    b.addEventListener('click', () => injectSerum(s.id));
    panel.appendChild(b);
  });
  if (window.lucide) lucide.createIcons();
}
const LAND_ANIMALS = ['dog', 'cat', 'horse', 'donkey', 'cow', 'bull', 'pig', 'sheep', 'alpaca', 'deer', 'wolf', 'fox', 'owl', 'moose', 'bear'];
function buildAnimalMenu() {
  const wrap = $('#spawnAnimals');
  wrap.innerHTML = '';
  for (const id of LAND_ANIMALS) {
    const e = animalById(id);
    if (!e || e.id !== id) continue;
    const b = document.createElement('button');
    b.className = 'gbtn';
    b.dataset.animal = id;
    b.innerHTML = `<i data-lucide="paw-print"></i>${e.name}`;
    b.addEventListener('click', () => selectSpawn({ kind: 'animal', id }));
    wrap.appendChild(b);
  }
  if (window.lucide) lucide.createIcons();
}
function selectSpawn(sel) {
  G.spawnSel = sel;
  document.querySelectorAll('#spawnHumans .gbtn, #spawnAnimals .gbtn, #spawnProps .gbtn').forEach(b => {
    const on = (sel.kind === 'human' && b.dataset.spawn && ((sel.sex === 'm' && b.dataset.spawn === 'man') || (sel.sex === 'f' && b.dataset.spawn === 'woman')))
      || (sel.kind === 'animal' && b.dataset.animal === sel.id)
      || (sel.kind === 'prop' && b.dataset.spawn === sel.id);
    b.classList.toggle('sel', !!on);
  });
  showHint('Портал ставит: ' + spawnLabel(), 1.6);
}
function bindMenu() {
  document.querySelectorAll('#spawnHumans .gbtn').forEach(b => {
    b.addEventListener('click', () => selectSpawn({ kind: 'human', sex: b.dataset.spawn === 'woman' ? 'f' : 'm', char: G.spawnSel.char || 'social' }));
  });
  document.querySelectorAll('#spawnChars .gbtn').forEach(b => {
    b.addEventListener('click', () => {
      const c = b.dataset.char;
      G.spawnSel.char = c;
      if (G.spawnSel.kind !== 'human') G.spawnSel = { kind: 'human', sex: G.spawnSel.sex || 'm', char: c };
      document.querySelectorAll('#spawnChars .gbtn').forEach(x => x.classList.toggle('sel', x === b));
      showHint('Характер: ' + CHAR_TYPES[c].name + ' — ' + CHAR_TYPES[c].desc, 2.2);
      selectSpawn(G.spawnSel);
    });
  });
  document.querySelectorAll('#spawnProps .gbtn').forEach(b => {
    b.addEventListener('click', () => selectSpawn({ kind: 'prop', id: b.dataset.spawn }));
  });
  $('#btnWave5').addEventListener('click', async () => {
    const c = G.map.bounds;
    for (let i = 0; i < 5; i++) {
      await spawnNPC(Math.random() < 0.5 ? 'f' : 'm', G.spawnSel.char || 'social', new V3(rand(-c.x * 0.6, c.x * 0.6), 0, rand(-c.z * 0.5, c.z * 0.5)));
    }
    showHint('Заспавнено 5 человек');
  });
  $('#btnWaveAgro').addEventListener('click', async () => {
    const c = G.map.bounds;
    for (let i = 0; i < 3; i++) {
      await spawnNPC(Math.random() < 0.5 ? 'f' : 'm', 'aggressive', new V3(rand(-c.x * 0.5, c.x * 0.5), 0, rand(-c.z * 0.4, c.z * 0.4)));
    }
    showHint('3 агрессора выпущены!');
  });
  $('#btnClearDead').addEventListener('click', () => {
    let n = 0;
    for (const a of [...G.world.actors]) {
      if (a.kind === 'human' && a.gore?.dead) {
        try { a.ch._ragStop?.(); } catch (e) {}
        fx.particles.portalPuff(a.group.position.clone().setY(0.6), 0xff4b6b);
        G.world.removeActor(a); n++;
      } else if (a.kind === 'animal' && a.gore?.dead) { G.world.removeActor(a); n++; }
    }
    showHint('Убрано трупов: ' + n);
    updateNpcCounter();
  });
  $('#btnClearAll').addEventListener('click', () => {
    for (const a of [...G.world.actors]) G.world.removeActor(a);
    for (const p of G.props) p.group.removeFromParent();
    G.props = [];
    updateNpcCounter();
    showHint('Карта очищена');
  });
  $('#btnMenuClose').addEventListener('click', () => toggleMenu(false));
  $('#btnHelpClose').addEventListener('click', () => toggleHelp(false));
  $('#btnMenu').addEventListener('click', () => toggleMenu());
  $('#btnHelp').addEventListener('click', () => toggleHelp());
  $('#btnSound').addEventListener('click', toggleSound);
  $('#btnExit').addEventListener('click', () => exitToBoot());
  $('#btnRespawn').addEventListener('click', respawn);
  $('#btnDeathExit').addEventListener('click', () => exitToBoot());
  document.querySelectorAll('.mapCard').forEach(c => {
    c.addEventListener('click', () => {
      G.mapId = c.dataset.map;
      document.querySelectorAll('.mapCard').forEach(x => x.classList.toggle('sel', x === c));
      fx.sfx.init(); fx.sfx.click();
    });
  });
  $('#btnPlay').addEventListener('click', () => startGame(G.mapId));
}

function spawnStarterNPCs() {
  const jobs = [
    ['f', 'social', -2.2, -1],
    ['m', 'passive', 2.4, 0.5],
    ['f', 'social', 0.5, 2.5],
  ];
  (async () => {
    for (const [sex, ct, x, z] of jobs) {
      try { await spawnNPC(sex, ct, new V3(x, 0, z)); } catch (e) { console.warn('starter npc', e); }
    }
  })();
}

function startGame(mapId) {
  fx.sfx.init();
  const fresh = !G.map || G.mapId !== mapId;
  loadMap(mapId);
  mindCtx.bounds = { ...G.map.bounds };
  G.playing = true; G.dead = false; G.hp = 100;
  updateHpBar();
  $('#bootOverlay').style.display = 'none';
  $('#hud').classList.add('on');
  if (coarse) $('#touchUI').classList.add('on');
  openOverlay(null);
  switchWeapon(G.weaponIdx, true);
  if (fresh || G.firstRun) { spawnStarterNPCs(); G.firstRun = false; }
  showHint(coarse ? 'Плавающий стик слева — движение, свайп справа — обзор. Портал-пушка уже в руках: тапай ОГОНЬ по полу для спавна.' : 'ЛКМ портал-пушки по полу — спавн · держи на NPC — захват · Tab — меню', 5);
  if (!coarse) canvas.requestPointerLock?.();
  else { $('#portalBtns').classList.toggle('on', curDef().id === 'portal'); }
  toastEl('GORESIM', '#ff5a48');
}
function exitToBoot() {
  G.playing = false;
  if (G.grab) releaseGrab(false);
  fx.sfx.setHum(false);
  document.exitPointerLock?.();
  $('#hud').classList.remove('on');
  $('#touchUI').classList.remove('on');
  $('#lockHint').classList.remove('on');
  openOverlay(null);
  $('#bootOverlay').style.display = 'flex';
}
function respawn() {
  G.dead = false; G.hp = 100; G.serums.clear();
  updateHpBar(); updateSerumUI();
  G.pos.copy(G.map.spawnPoint); G.velY = 0;
  try { player.ch.clearFx?.(); } catch (e) {}
  openOverlay(null);
  if (!coarse) canvas.requestPointerLock?.();
  showHint('Ты снова в деле');
}

// ---------------- debug API (for headless diagnostics) ----------------
const api = {
  THREE, scene, camera, renderer,
  get fx() { return fx; },
  damageNPC: (actor, dmg, p, d, o) => damageNPC(actor, dmg, p, d, o || {}),
  gibStats: () => fx.gibs.stats(),
  get G() { return G; },
  get world() { return G.world; },
  get lib() { return G.lib; },
  get player() { return player; },
  start: (map = 'lab') => startGame(map),
  spawnNPC: (sex, ct, x, z) => spawnNPC(sex, ct, new V3(x ?? 0, 0, z ?? -2)),
  spawnAnimalById: (id, x, z) => spawnAnimalById(id, new V3(x ?? 2, 0, z ?? 0)),
  spawnPropAt: (kind, x, z) => spawnProp(kind, new V3(x, 0, z)),
  setWeapon: i => switchWeapon(i, true),
  inject: id => injectSerum(id),
  fireBtn: down => {
    if (down) {
      G.firing = true; G._semiLocked = false;
      const def = curDef();
      if (def.id === 'portal') portalAction(true);
      else if (def.kind === 'melee') meleeSwing();
      else if (def.kind === 'gun' && !def.auto) { fireOnce(); G._semiLocked = true; }
    } else {
      G.firing = false; G._semiLocked = false;
      if (G.grab) releaseGrab(true);
    }
  },
  teleport: (x, y, z, yaw = 0, pitch = 0) => { G.pos.set(x, y, z); G.yaw = yaw; G.pitch = pitch; },
  lookAt: (x, y, z) => {
    const d = new V3(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    G.yaw = Math.atan2(d.x, d.z);
    G.pitch = Math.asin(clamp(d.y / (d.length() || 1), -1, 1));
  },
};

bindInput();
bindMenu();
selectSpawn(G.spawnSel);
if (window.lucide) lucide.createIcons();
loop();
boot();
