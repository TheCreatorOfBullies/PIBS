// PIBSanmls demo — deliberate minimalism: one shared grid world with
// animals (and humans, if you spawn them). No editor chrome — just the
// grid, the creatures, and a spawn bar. Click a creature and it reacts;
// humans walk, talk, pet animals and socialize with each other on their
// own (see shared-world.js + npc-brain.js). The full character editor
// lives in the PIBShums demo next door.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ANIMALS, variantOf } from '../catalog.js';

const $ = (s, e = document) => e.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const k in props) { if (k === 'class') n.className = props[k]; else if (k === 'html') n.innerHTML = props[k]; else if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else n.setAttribute(k, props[k]); }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const icons = () => { try { window.lucide && window.lucide.createIcons(); } catch (e) {} };
const rand = (a, b) => a + Math.random() * (b - a);

const statusEl = $('#status'), bootEl = $('#boot'), bootText = $('#bootText');
function setMsg(m, busy = false) {
  statusEl.classList.toggle('busy', !!busy);
  statusEl.lastElementChild.textContent = m;
  statusEl.title = m;
  if (!window.__anmlsBooted) bootText.textContent = m;
}
addEventListener('unhandledrejection', e => setMsg('Ошибка: ' + (e.reason && e.reason.message || e.reason), true));
addEventListener('error', e => { if (e.message) setMsg('Ошибка: ' + e.message, true); });

['gesturestart', 'gesturechange', 'gestureend'].forEach(e => document.addEventListener(e, ev => ev.preventDefault()));
addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
document.addEventListener('selectstart', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
document.addEventListener('contextmenu', e => { if (e.target.id === 'stage') e.preventDefault(); });

/* ---------- renderer / scene ---------- */
const canvas = $('#stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
} catch (e) {
  window.__anmlsBooted = true; clearTimeout(window.__bootWatch);
  bootEl.classList.add('err');
  bootText.textContent = 'WebGL недоступен в этом браузере: ' + (e.message || e);
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
try {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
} catch (e) { console.warn('RoomEnvironment', e); }

const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 120);
camera.position.set(3.4, 2.0, 5.2);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, screenSpacePanning: true, minDistance: 0.5, maxDistance: 30, rotateSpeed: 0.75, zoomSpeed: 0.9, panSpeed: 0.9 });
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.target.set(0, 0.7, 0);

const keyLight = new THREE.DirectionalLight(0xfff0e4, 2.5);
keyLight.position.set(2.6, 4.2, 3.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
Object.assign(keyLight.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 20 });
keyLight.shadow.bias = -0.0004; keyLight.shadow.normalBias = 0.02; keyLight.shadow.radius = 4;
const fill = new THREE.DirectionalLight(0xdbe6ff, 0.7); fill.position.set(-3.5, 2.0, 2.2);
const rim = new THREE.DirectionalLight(0xffe0cc, 1.3); rim.position.set(-1.8, 3.0, -3.8);
scene.add(keyLight, fill, rim, new THREE.HemisphereLight(0xffffff, 0xcdb7a8, 0.35));

const gridTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); g.strokeStyle = 'rgba(90,64,48,.32)'; g.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7.5, 7.5);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
})();
const fadeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, '#fff'); gr.addColorStop(.55, '#999'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const floor = new THREE.Mesh(new THREE.CircleGeometry(7.5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gridTex, alphaMap: fadeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.9 }));
floor.position.y = -0.002;
scene.add(floor);
const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.28 }));
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

const POND = { x: 4.4, z: -3.2, r: 1.9, y: 0.02, orbitR: 1.15 };
{
  const P = POND;
  const rimDisc = new THREE.Mesh(new THREE.RingGeometry(P.r - 0.04, P.r + 0.16, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xcac2ae, roughness: 1 }));
  rimDisc.position.set(P.x, 0.003, P.z); rimDisc.receiveShadow = true;
  scene.add(rimDisc);
  const water = new THREE.Mesh(new THREE.CircleGeometry(P.r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6fb3c9, roughness: 0.3, transparent: true, opacity: 0.5 }));
  water.position.set(P.x, 0.006, P.z);
  scene.add(water);
}

/* ---------- world state ---------- */
let world = null, lib = null;
const humanActors = [];
let humanFlip = false;
const byId = id => ANIMALS.find(e => e.id === id);

function randomLandPos() {
  if (world) for (let i = 0; i < 20; i++) {
    const x = rand(-3.4, 3.4), z = rand(-3.4, 3.4);
    if (!world.isPond(x, z)) return { x, z };
  }
  return { x: -3, z: 2 };
}
async function spawnAnimalUI(entry) {
  if (!world) { setMsg('Мир ещё загружается…', true); return null; }
  setMsg('Загрузка: ' + entry.name + '…', true);
  try {
    const v = variantOf(entry, (entry.variants[0] || {}).id);
    const p = entry.temperament === 'fish' ? { x: POND.x, z: POND.z } : randomLandPos();
    const av = await world.spawnAnimal(entry, v, { params: { size: rand(0.92, 1.08) }, pos: p });
    setMsg(entry.name + ' в мире');
    return av;
  } catch (e) {
    console.error(e);
    setMsg('Ошибка загрузки ' + entry.name + ': ' + e.message, true);
    return null;
  }
}
async function spawnHumanUI(opts = {}) {
  if (!world) { setMsg('Мир ещё загружается…', true); return null; }
  if (!lib) { setMsg('Библиотека людей ещё загружается…', true); return null; }
  setMsg('Создание человека…', true);
  try {
    const actor = await world.spawnHuman(lib, {
      sex: opts.sex ?? (humanFlip = !humanFlip, humanFlip ? 'f' : 'm'),
      race: opts.race ?? 'european',
      build: opts.build ?? 'slim',
      pos: opts.pos || randomLandPos()
    });
    humanActors.push(actor);
    setMsg('Человек в мире');
    return actor;
  } catch (e) {
    console.error(e);
    setMsg('Ошибка создания человека: ' + e.message, true);
    return null;
  }
}
function clearWorld() {
  if (!world) return;
  for (const a of [...world.actors]) world.removeActor(a);
  humanActors.length = 0;
  setMsg('Мир очищен — сетка пуста');
}

/* ---------- spawn bar (the only UI) ---------- */
function buildSpawnBar() {
  const bar = $('#spawnBar');
  bar.replaceChildren();
  for (const e of ANIMALS) {
    bar.append(el('button', { class: 'sp', title: e.name, onclick: () => spawnAnimalUI(e) },
      el('span', { html: '<i data-lucide="paw-print"></i>' }), e.name));
  }
  bar.append(el('span', { class: 'sep' }));
  bar.append(el('button', { class: 'sp human', title: 'Заспавнить человека', onclick: () => spawnHumanUI() },
    el('span', { html: '<i data-lucide="user-plus"></i>' }), 'Человек'));
  bar.append(el('button', { class: 'sp clear', title: 'Убрать всех', onclick: clearWorld },
    el('span', { html: '<i data-lucide="trash-2"></i>' }), 'Очистить'));
  icons();
}
buildSpawnBar();

/* ---------- speech bubble ---------- */
const bubble = $('#bubble');
let bubbleActor = null, bubbleUntil = 0;
const _bv = new THREE.Vector3();
function updateBubble() {
  if (!bubbleActor || performance.now() / 1000 > bubbleUntil) { bubble.style.opacity = '0'; bubbleActor = null; return; }
  const p = bubbleActor.pos || bubbleActor.group.position;
  const h = bubbleActor.kind === 'human' ? 1.95 : ((bubbleActor.entry?.height || 1) * (bubbleActor.params?.size || 1)) + 0.4;
  _bv.set(p.x, (p.y || 0) + h, p.z).project(camera);
  if (_bv.z > 1) { bubble.style.opacity = '0'; return; }
  bubble.style.opacity = '1';
  bubble.style.left = Math.min(innerWidth - 100, Math.max(100, (_bv.x * 0.5 + 0.5) * innerWidth)) + 'px';
  bubble.style.top = ((-_bv.y * 0.5 + 0.5) * innerHeight - 10) + 'px';
}

const PHRASES_IDLE = ['Красивый денёк для прогулки.', 'Хорошо тут — просторно и спокойно.', 'Интересно, кого можно встретить в этом мире…', 'Пойду пройдусь, посмотрю окрестности.'];
function phraseFor(actor) {
  const near = world ? world.nearestActor(actor.group.position, 'animal', 7) : null;
  if (near) {
    const t = near.entry?.temperament;
    if (t === 'predator') return 'Осторожно! Рядом хищник… лучше держаться подальше.';
    if (t === 'pet') return 'Какой хороший пёс! Иди сюда.';
    if (t === 'fish') return 'А в пруду рыба плавает.';
    if (t === 'bold') return 'Бык выглядит серьёзно. Не буду близко подходить.';
    return 'Какое милое животное! И совсем меня не боится.';
  }
  return PHRASES_IDLE[Math.floor(Math.random() * PHRASES_IDLE.length)];
}

/* ---------- picking: click a creature — it reacts ---------- */
const ray = new THREE.Raycaster();
let downXY = null;
canvas.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!world || !downXY) return;
  if (Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 6) return; // it was a camera drag
  const rect = canvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1, ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  ray.setFromCamera({ x: nx, y: ny }, camera);
  const hits = ray.intersectObjects(scene.children, true);
  for (const h of hits) {
    let o = h.object, actor = null;
    while (o) { if (o.userData && o.userData.actor) { actor = o.userData.actor; break; } o = o.parent; }
    if (!actor) continue;
    if (actor.kind === 'animal') {
      world.pokeActor(actor, camera.position.clone());
      setMsg(actor.entry.name + ' отреагировал (' + actor.state + ')');
    } else if (actor.kind === 'human') {
      actor.state = 'idle'; actor.stateT = Math.max(actor.stateT || 0, 3);
      world.humanSay(actor, phraseFor(actor));
    }
    break;
  }
});

/* ---------- layout + main loop ---------- */
function layout() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', layout); layout(); setTimeout(layout, 300);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (world) { try { world.step(dt); } catch (e) { console.warn('world step', e); } }
  controls.update();
  updateBubble();
  try { renderer.render(scene, camera); } catch (e) { /* actor mid-spawn: skeleton not bound yet */ }
});

/* ---------- boot: world + starter horse & human, failures isolated ---------- */
window.__anmls = { world: null, scene, camera, renderer, controls, THREE, ANIMALS, lib: () => lib, ready: false };
function hideBoot() {
  window.__anmlsBooted = true;
  clearTimeout(window.__bootWatch);
  bootEl.style.display = 'none';
}
function fatalBoot(e) {
  console.error(e);
  window.__anmlsBooted = true;
  clearTimeout(window.__bootWatch);
  bootEl.classList.add('err');
  bootText.textContent = 'Не удалось загрузить мир: ' + (e && e.message || e) + '. Нажмите «Повторить».';
  setMsg('Ошибка загрузки', true);
}
(async () => {
  let SharedWorld;
  try {
    setMsg('Загрузка мира…', true);
    ({ SharedWorld } = await import('../../shared-world.js'));
  } catch (e) { fatalBoot(e); return; }
  world = new SharedWorld(scene, { boundsR: 7.2 });
  world.pond = { ...POND };
  world.onTalk = (text, actor) => {
    bubble.textContent = text;
    bubbleActor = actor;
    bubbleUntil = performance.now() / 1000 + 3.8;
    bubble.style.opacity = '1';
  };
  window.__anmls.world = world;

  const horse = byId('horse');
  const horseP = horse ? spawnAnimalUI(horse) : Promise.resolve(null);
  const humanP = (async () => {
    const HLm = await import('../../PIBShums/human-library.js');
    lib = await HLm.HumanLibrary.create({
      onStatus: m => setMsg(m, true),
      packUrl: new URL('../../PIBShums/assets/humanvault.pack.gz', import.meta.url).href
    });
    const h = await spawnHumanUI({ sex: 'm', race: 'european', build: 'slim', pos: { x: 1.6, z: 1.2 } });
    if (h) world.humanSay(h, 'Привет! Спавни ещё людей и животных — мы сами разберёмся, кто есть кто.');
  })().catch(e => {
    console.warn('humans boot', e);
    setMsg('Люди временно недоступны: ' + (e && e.message || e), true);
  });

  await Promise.allSettled([horseP, humanP]);
  window.__anmls.ready = true;
  hideBoot();
  setMsg('готов — клик по зверю или человеку');
})();
