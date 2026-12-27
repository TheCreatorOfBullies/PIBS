// PIBSanmls demo — animal explorer + shared world with the hums library.
// One field for everyone: animals and humans spawn into the same scene,
// collide, wander, react and talk (humans only, obviously).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ANIMALS, SECTIONS, animalById, variantOf } from '../catalog.js';
import { SharedWorld } from '../../shared-world.js';
import { HumanLibrary, RACES, BUILDS } from '../../PIBShums/human-library.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') n.className = props[k];
    else if (k === 'style') n.style.cssText = props[k];
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]);
    else if (k === 'text') n.textContent = props[k];
    else n.setAttribute(k, props[k]);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function setStatus(text, busy = false) {
  $('#statusText').textContent = text;
  $('#status').classList.toggle('busy', busy);
}

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('#stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9ebed);
scene.fog = new THREE.Fog(0xe9ebed, 34, 95);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 300);
camera.position.set(6.5, 4.2, 9.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);
controls.maxPolarAngle = Math.PI * 0.52;
controls.minDistance = 2; controls.maxDistance = 45;
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0xb8bec4, 0.95));
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.position.set(7, 13, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
sun.shadow.camera.far = 40;
sun.shadow.bias = -0.0004;
scene.add(sun);

const world = new SharedWorld(scene, {});
// ground
const ground = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshStandardMaterial({ color: 0xdfe2e5, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(28, 28, 0xc3c9cf, 0xccd1d6);
grid.position.y = 0.01; grid.material.transparent = true; grid.material.opacity = 0.35;
scene.add(grid);
// pond (fish live here) — raised discs above the ground plane so the
// fish stay visible through the translucent water from above
{
  const P = world.pond;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(P.r + 0.45, 40), new THREE.MeshStandardMaterial({ color: 0xd8cfbc, roughness: 1 }));
  bottom.rotation.x = -Math.PI / 2; bottom.position.set(P.x, 0.015, P.z); bottom.receiveShadow = true;
  scene.add(bottom);
  const water = new THREE.Mesh(new THREE.CircleGeometry(P.r, 40), new THREE.MeshStandardMaterial({ color: 0x6fb3c9, roughness: 0.35, transparent: true, opacity: 0.45 }));
  water.rotation.x = -Math.PI / 2; water.position.set(P.x, 0.11, P.z);
  scene.add(water);
}
// a few trees & rocks for scale (decorative v1)
{
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ color: 0x6f9e5a, roughness: 1 });
  const rockM = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 1, flatShading: true });
  const spots = [[-6.5, -4.5], [4.5, 5.5], [-4, 6.5], [-9, 1.5], [9, 2.5], [-2.5, -7.5]];
  for (const [x, z] of spots) {
    if (world.isPond(x, z)) continue;
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.1, 7), trunkM);
    trunk.position.y = 0.55; trunk.castShadow = true; g.add(trunk);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.0, 9), leafM);
    cone.position.y = 1.9; cone.castShadow = true; g.add(cone);
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.4, 9), leafM);
    cone2.position.y = 2.9; cone2.castShadow = true; g.add(cone2);
    g.position.set(x, 0, z); g.scale.setScalar(rand(0.85, 1.3));
    scene.add(g);
  }
  for (let i = 0; i < 7; i++) {
    const a = rand(0, Math.PI * 2), r = rand(5, 12), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (world.isPond(x, z)) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.18, 0.45)), rockM);
    rock.position.set(x, 0.1, z); rock.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    rock.castShadow = true; rock.receiveShadow = true;
    scene.add(rock);
  }
}

/* ---------- speech bubbles ---------- */
const bubble = $('#bubble');
let bubbleActor = null, bubbleUntil = 0;
world.onTalk = (text, actor) => {
  bubble.textContent = text;
  bubbleActor = actor;
  bubbleUntil = performance.now() / 1000 + 3.8;
  bubble.style.opacity = '1';
};
const _bv = new THREE.Vector3();
function updateBubble() {
  if (!bubbleActor || performance.now() / 1000 > bubbleUntil) { bubble.style.opacity = '0'; bubbleActor = null; return; }
  const p = bubbleActor.pos || bubbleActor.group.position;
  const h = bubbleActor.kind === 'human' ? 1.95 : ((bubbleActor.entry?.height || 1) * (bubbleActor.params?.size || 1)) + 0.4;
  _bv.set(p.x, (p.y || 0) + h, p.z).project(camera);
  if (_bv.z > 1) { bubble.style.opacity = '0'; return; }
  bubble.style.opacity = '1';
  bubble.style.left = ((_bv.x * 0.5 + 0.5) * innerWidth) + 'px';
  bubble.style.top = ((-_bv.y * 0.5 + 0.5) * innerHeight - 10) + 'px';
}

/* ---------- animals UI ---------- */
const TINTS = [
  { name: 'Родной', v: null, css: 'linear-gradient(135deg,#ddd,#999)' },
  { name: 'Белый', v: 0xffffff, css: '#ffffff' },
  { name: 'Чёрный', v: 0x4a4a4a, css: '#4a4a4a' },
  { name: 'Рыжий', v: 0xb06a3a, css: '#b06a3a' },
  { name: 'Серый', v: 0x9aa0a6, css: '#9aa0a6' },
  { name: 'Коричневый', v: 0x7a5c40, css: '#7a5c40' }
];
const SECTION_COLORS = { domestic: '#5b8def', farm: '#e0a83e', wild: '#7a9e4f', water: '#3aa6c9', prehistoric: '#b06ab0' };
const ui = {
  section: 'all', entry: animalById('horse'), variantId: 'bay', tint: null,
  params: { size: 1, length: 1, heightMul: 1, age: 1, tint: null },
  lastAnimal: null, humancount: 0,
};

function renderSectionChips() {
  const wrap = $('#sectionChips'); wrap.innerHTML = '';
  const all = [{ id: 'all', name: 'Все' }, ...SECTIONS];
  for (const s of all) {
    wrap.append(el('button', { class: 'chip' + (ui.section === s.id ? ' on' : ''), onclick: () => { ui.section = s.id; renderSectionChips(); renderSpecies(); } }, s.name));
  }
}
function renderSpecies() {
  const grid = $('#speciesGrid'); grid.innerHTML = '';
  for (const a of ANIMALS) {
    if (ui.section !== 'all' && a.section !== ui.section) continue;
    const col = SECTION_COLORS[a.section] || '#888';
    const card = el('button', { class: 'card' + (ui.entry.id === a.id ? ' on' : ''), onclick: () => selectSpecies(a) },
      el('div', { class: 'ava', style: `background:${col}` }, a.name.slice(0, 1)),
      el('b', {}, a.name),
      el('span', {}, (SECTIONS.find(s => s.id === a.section)?.name || '') + (a.variants.length > 1 ? ` · ${a.variants.length} варианта` : '')));
    grid.append(card);
  }
}
function selectSpecies(entry) {
  ui.entry = entry;
  ui.variantId = (entry.variants[0] || {}).id || 'main';
  renderSpecies(); renderVariants();
  $('#selTitle').textContent = entry.name + ' — ' + entry.temperamentLabel();
}
function temperamentLabel() {
  const m = { pet: 'верный друг человека', docile: 'спокойный', prey: 'пугливый', curious: 'любопытный', bold: 'упрямый, идёт в лобовую', predator: 'хищник', fish: 'плавает в пруду' };
  return m[this.temperament] || this.temperament;
}
for (const a of ANIMALS) a.temperamentLabel = temperamentLabel;

function renderVariants() {
  const wrap = $('#variantChips'); wrap.innerHTML = '';
  for (const v of ui.entry.variants || []) {
    wrap.append(el('button', { class: 'chip' + (ui.variantId === v.id ? ' on' : ''), onclick: () => { ui.variantId = v.id; renderVariants(); } }, v.name));
  }
}
function bindSlider(id, key, fmt) {
  const inp = $(id), lab = $('#v-' + id.split('-')[1]);
  const upd = () => {
    const v = parseFloat(inp.value);
    ui.params[key] = v;
    lab.textContent = fmt(v);
    if (ui.lastAnimal) ui.lastAnimal.setParams({ size: ui.params.size, length: ui.params.length, heightMul: ui.params.heightMul, age: ui.params.age, tint: ui.params.tint });
  };
  inp.addEventListener('input', upd); upd();
}
function renderTints() {
  const wrap = $('#tints'); wrap.innerHTML = '';
  for (const t of TINTS) {
    const b = el('button', { class: 'sw' + (ui.tint === t.v ? ' on' : ''), title: t.name, style: `background:${t.css}` });
    b.onclick = () => {
      ui.tint = t.v; ui.params.tint = t.v; renderTints();
      if (ui.lastAnimal) ui.lastAnimal.setParams({ tint: t.v });
    };
    wrap.append(b);
  }
}
function renderClips(av) {
  const wrap = $('#clipChips'); wrap.innerHTML = '';
  if (!av) { wrap.append(el('span', { class: 'note' }, 'Заспавните животное — здесь появятся его настоящие клипы.')); return; }
  for (const name of av.clipNames) {
    wrap.append(el('button', { class: 'chip', onclick: () => { if (av.playClipByName(name)) setStatus(av.entry.name + ': «' + name + '» (авторский клип)'); } }, name));
  }
}
function randomLandPos() {
  for (let i = 0; i < 20; i++) {
    const x = rand(-7, 7), z = rand(-7, 7);
    if (!world.isPond(x, z)) return { x, z };
  }
  return { x: -3, z: 2 };
}
async function spawnAnimalUI(entry, variant, pos) {
  setStatus('Загрузка ' + entry.name + '…', true);
  try {
    const av = await world.spawnAnimal(entry, variant, { params: { ...ui.params }, pos: pos || randomLandPos() });
    ui.lastAnimal = av;
    renderClips(av);
    setStatus(entry.name + ' в мире. Животных: ' + world.actors.filter(a => a.kind === 'animal').length);
    return av;
  } catch (e) {
    console.error(e);
    setStatus('Ошибка загрузки: ' + e.message);
    return null;
  }
}

/* ---------- humans UI ---------- */
let lib = null;
const humanActors = [];
const PHRASES_IDLE = ['Красивый денёк для прогулки.', 'Хорошо тут — просторно и спокойно.', 'Интересно, кого можно встретить в этом мире…', 'Пойду пройдусь, посмотрю окрестности.'];
function phraseFor(actor) {
  const near = world.nearestActor(actor.group.position, 'animal', 7);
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
function renderHumans() {
  const wrap = $('#humanList'); wrap.innerHTML = '';
  if (!humanActors.length) { wrap.append(el('span', { class: 'note' }, 'Людей пока нет — создайте первого, он появится рядом с животными на том же поле.')); return; }
  humanActors.forEach((actor, i) => {
    const chip = el('div', { class: 'hchip' },
      el('span', {}, 'Человек ' + (i + 1)),
      el('button', { onclick: () => world.humanSay(actor, phraseFor(actor)) }, 'Сказать'),
      el('button', { class: 'del', onclick: () => { world.removeActor(actor); humanActors.splice(humanActors.indexOf(actor), 1); actor.worn?.forEach(m => m.removeFromParent()); renderHumans(); } }, 'Убрать'));
    wrap.append(chip);
  });
}
function fillSelect(sel, arr, fallback) {
  const items = (Array.isArray(arr) ? arr : []).map(v => {
    if (typeof v === 'string') return { id: v, label: v };
    return { id: v.id || v.value || v.key || String(v), label: v.label || v.name || v.title || String(v.id || v.value || v.key) };
  });
  const list = items.length ? items : fallback;
  for (const it of list) sel.append(el('option', { value: it.id }, it.label));
}
async function spawnHumanUI(opts = {}) {
  if (!lib) { setStatus('Библиотека людей ещё загружается…', true); return null; }
  const actor = await world.spawnHuman(lib, {
    sex: opts.sex ?? $('#h-sex').value,
    race: opts.race ?? $('#h-race').value,
    build: opts.build ?? $('#h-build').value,
    pos: opts.pos || randomLandPos()
  });
  humanActors.push(actor);
  renderHumans();
  setStatus('Человек создан в общем мире (' + world.actors.length + ' акторов)');
  return actor;
}

/* ---------- tabs ---------- */
document.querySelectorAll('#tabs button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
    for (const t of ['animals', 'people', 'world']) $('#tab-' + t).hidden = t !== b.dataset.tab;
  };
});

/* ---------- wire up ---------- */
renderSectionChips();
renderSpecies();
renderVariants();
renderTints();
for (const a of ANIMALS) a.temperamentLabel = temperamentLabel;
$('#selTitle').textContent = ui.entry.name + ' — ' + ui.entry.temperamentLabel();
bindSlider('#p-size', 'size', v => '×' + v.toFixed(2));
bindSlider('#p-length', 'length', v => '×' + v.toFixed(2));
bindSlider('#p-height', 'heightMul', v => '×' + v.toFixed(2));
bindSlider('#p-age', 'age', v => v < 0.25 ? 'детёныш' : v < 0.7 ? 'молодой' : 'взрослый');
fillSelect($('#h-race'), RACES, [{ id: 'european', label: 'Европейская' }]);
fillSelect($('#h-build'), BUILDS, [{ id: 'slim', label: 'Стройное' }, { id: 'average', label: 'Обычное' }, { id: 'muscular', label: 'Мускулистое' }]);

$('#spawnBtn').onclick = () => spawnAnimalUI(ui.entry, variantOf(ui.entry, ui.variantId));
$('#bigSpawnBtn').onclick = () => {
  const e = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  spawnAnimalUI(e, variantOf(e, (e.variants[0] || {}).id));
};
$('#panicBtn').onclick = $('#wPanicBtn').onclick = () => {
  const from = new THREE.Vector3(0, 0, 0);
  for (const a of world.actors) if (a.kind === 'animal') a.poke(from);
  setStatus('Паника! Животные отреагировали по характеру.');
};
$('#callBtn').onclick = () => {
  const h = humanActors[0];
  for (const a of world.actors) {
    if (a.kind !== 'animal') continue;
    if (h && ['pet', 'curious', 'docile', 'bold'].includes(a.entry.temperament)) { a.follow = h; a.followT = 18; a.state = 'follow'; a.stateT = 0; a.manual = null; }
    else if (!h) { a.state = 'walk'; a.target.set(rand(-2, 2), 0, rand(-2, 2)); a.stateT = 0; }
  }
  setStatus(h ? 'Животные идут к человеку.' : 'Животные собираются к центру.');
};
$('#clearAnimalsBtn').onclick = () => {
  for (const a of [...world.actors]) if (a.kind === 'animal') world.removeActor(a);
  ui.lastAnimal = null; renderClips(null);
  setStatus('Животных убрано.');
};
$('#wClearBtn').onclick = () => {
  for (const a of [...world.actors]) if (a.kind === 'animal') world.removeActor(a);
  for (const a of [...humanActors]) { world.removeActor(a); }
  humanActors.length = 0; ui.lastAnimal = null;
  renderHumans(); renderClips(null);
  setStatus('Мир очищен.');
};
$('#spawnHumanBtn').onclick = async () => {
  const a = await spawnHumanUI({});
  if (a) world.humanSay(a, 'Привет! Я только что из библиотеки людей — можно жить рядом с животными.');
};
let objFile = null;
$('#objFile').addEventListener('change', e => { objFile = e.target.files[0] || null; if (objFile) setStatus('Выбран OBJ: ' + objFile.name); });
$('#objBtn').onclick = async () => {
  if (!objFile) { setStatus('Сначала выберите .obj файл', true); return; }
  const mode = $('#objMode').value;
  setStatus('Импорт OBJ и автопривязка…', true);
  try {
    const res = await world.importOBJ(objFile, { mode, human: humanActors[humanActors.length - 1], pos: { x: 0, z: 2.5 }, onStatus: setStatus });
    setStatus(mode === 'wear' ? 'OBJ надет на человека (веса с тела).' : 'OBJ поставлен в мир как объект.');
    if (mode === 'wear' && res && res[0] && humanActors[0]) world.humanSay(humanActors[humanActors.length - 1], 'О, новая одежда! Как сидит?');
  } catch (e) {
    console.error(e);
    setStatus('Ошибка импорта OBJ: ' + e.message, true);
  }
};

/* ---------- picking ---------- */
const ray = new THREE.Raycaster();
let downXY = null;
renderer.domElement.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 6) return;
  const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
  ray.setFromCamera({ x: nx, y: ny }, camera);
  const hits = ray.intersectObjects(scene.children, true);
  for (const h of hits) {
    let o = h.object, actor = null;
    while (o) { if (o.userData && o.userData.actor) { actor = o.userData.actor; break; } o = o.parent; }
    if (!actor) continue;
    if (actor.kind === 'animal') {
      world.pokeActor(actor, camera.position.clone());
      setStatus(actor.entry.name + ' отреагировал (' + actor.state + ')');
      if (actor === ui.lastAnimal) renderClips(actor);
    } else if (actor.kind === 'human') {
      actor.state = 'idle'; actor.stateT = Math.max(actor.stateT, 3);
      world.humanSay(actor, phraseFor(actor));
    }
    break;
  }
});

/* ---------- main loop ---------- */
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  try { world.step(dt); } catch (e) { console.warn('world step', e); }
  controls.update();
  updateBubble();
  try { renderer.render(scene, camera); } catch (e) { /* actor mid-spawn: skeleton not bound yet */ }
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------- boot: default horse + first human from hums ---------- */
window.__anmls = { world, scene, camera, renderer, controls, THREE, ANIMALS, lib: () => lib, ready: false };
(async () => {
  setStatus('Загрузка мира и первого животного…', true);
  selectSpecies(ui.entry);
  await spawnAnimalUI(ui.entry, variantOf(ui.entry, ui.variantId), { x: -1.2, z: 0.6 });
  try {
    setStatus('Подключение библиотеки людей (PIBShums)…', true);
    lib = await HumanLibrary.create({ onStatus: setStatus, packUrl: new URL('../../PIBShums/assets/humanvault.pack.gz', import.meta.url).href });
    const h = await spawnHumanUI({ sex: 'm', pos: { x: 1.6, z: 1.2 } });
    if (h) world.humanSay(h, 'Привет! Я из библиотеки людей — теперь мы живём в одном мире с животными.');
    setStatus('Готово: лошадь и человек в общем мире. Спавните кого угодно.');
  } catch (e) {
    console.error(e);
    setStatus('Мир животных работает, люди временно недоступны: ' + e.message, true);
  }
  window.__anmls.ready = true;
})();
