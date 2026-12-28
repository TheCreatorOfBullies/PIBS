// PIBSanmls demo — interface mirrors PIBShums demo exactly (glass panel,
// tabs, viewBar, hints); one shared world for animals and humans.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ANIMALS, SECTIONS, animalById, variantOf } from '../catalog.js';

const V3 = THREE.Vector3;
const $ = (s, e = document) => e.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const k in props) { if (k === 'class') n.className = props[k]; else if (k === 'html') n.innerHTML = props[k]; else if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else n.setAttribute(k, props[k]); }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const ic = (n, t) => el('span', { html: `<i data-lucide="${n}"></i>` + (t ? ' ' + t : ''), style: 'display:inline-flex;gap:6px;align-items:center' });
const icons = () => { try { window.lucide && window.lucide.createIcons(); } catch (e) {} };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const coarse = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 700;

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

/* ---------- renderer / scene (hums studio) ---------- */
const canvas = $('#stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
} catch (e) {
  window.__anmlsBooted = true; clearTimeout(window.__bootWatch);
  bootEl.classList.add('err');
  bootText.textContent = 'WebGL недоступен в этом браузере: ' + (e.message || e);
  $('#bootRetry').style.display = '';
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
let tween = null;
controls.addEventListener('start', () => { tween = null; });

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

/* ---------- state ---------- */
const TINTS = [
  { name: 'Родной', v: null, css: 'linear-gradient(135deg,#ddd,#999)' },
  { name: 'Белый', v: 0xffffff, css: '#ffffff' },
  { name: 'Чёрный', v: 0x4a4a4a, css: '#4a4a4a' },
  { name: 'Рыжий', v: 0xb06a3a, css: '#b06a3a' },
  { name: 'Серый', v: 0x9aa0a6, css: '#9aa0a6' },
  { name: 'Коричневый', v: 0x7a5c40, css: '#7a5c40' }
];
const SECTION_COLORS = { domestic: '#5b8def', farm: '#e0a83e', wild: '#7a9e4f', water: '#3aa6c9', prehistoric: '#b06ab0' };
const TONE_HEX = { porcelain: '#f4dccf', fair: '#efc9b0', light: '#e5b999', beige: '#e0b48c', warm: '#d6a679', olive: '#c2956a', tan: '#b07f55', caramel: '#9b6a46', chestnut: '#855a3b', mocha: '#6d4a31', brown: '#5b3c28', deep: '#47301f', ebony: '#35231a' };
const ui = {
  section: 'all', entry: animalById('horse'), variantId: 'bay', tint: null,
  params: { size: 1, length: 1, heightMul: 1, age: 1, tint: null },
  lastAnimal: null, hSex: 'm', hRace: 'european', hBuild: 'slim', objMode: 'wear'
};
let world = null, lib = null, HLmod = null, objFile = null;
const humanActors = [];
const temperamentLabel = t => ({ pet: 'верный друг человека', docile: 'спокойный', prey: 'пугливый', curious: 'любопытный', bold: 'упрямый, идёт в лобовую', predator: 'хищник', fish: 'плавает в пруду' }[t] || t);

/* ---------- UI helpers (same as PIBShums demo) ---------- */
function slider(label, get, set, min = 0, max = 1, step = 0.01, fmt) {
  const out = el('output'), inp = el('input', { type: 'range', min, max, step }); const show = v => { out.textContent = fmt ? fmt(v) : (+v).toFixed(2); };
  inp.value = get(); show(inp.value); inp.addEventListener('input', () => { show(inp.value); set(parseFloat(inp.value)); });
  return el('div', { class: 'row' }, el('label', {}, label), inp, out);
}
function slideBtn(c, btn, pad = 0) { c.querySelectorAll('.on').forEach(b => b.classList.remove('on')); btn.classList.add('on'); let ind = c.querySelector(':scope > .seg-ind'); if (!ind) { ind = el('span', { class: 'seg-ind' }); c.prepend(ind); } ind.style.left = (btn.offsetLeft - pad) + 'px'; ind.style.top = (btn.offsetTop - pad) + 'px'; ind.style.width = (btn.offsetWidth + pad * 2) + 'px'; ind.style.height = (btn.offsetHeight + pad * 2) + 'px'; }
function placeInds() { document.querySelectorAll('#body .seg, #body .segslide, #body .sws').forEach(c => { const btn = c.querySelector('button.on'); if (!btn) return; const pad = c.classList.contains('sws') ? 3 : 0; let ind = c.querySelector(':scope > .seg-ind'); if (!ind) { ind = el('span', { class: 'seg-ind noanim' }); c.prepend(ind); requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.remove('noanim'))); } ind.style.left = (btn.offsetLeft - pad) + 'px'; ind.style.top = (btn.offsetTop - pad) + 'px'; ind.style.width = (btn.offsetWidth + pad * 2) + 'px'; ind.style.height = (btn.offsetHeight + pad * 2) + 'px'; }); }
function placeTabInd(anim = true, btn) { const ind = $('#tabInd'); if (!ind) return; btn = btn || document.querySelector('#tabs button.on'); if (!btn) return; if (!anim) ind.classList.add('noanim'); ind.style.left = btn.offsetLeft + 'px'; ind.style.top = btn.offsetTop + 'px'; ind.style.width = btn.offsetWidth + 'px'; ind.style.height = btn.offsetHeight + 'px'; if (!anim) requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.remove('noanim'))); }
const seg = (opts, isOn, pick) => { const c = el('div', { class: 'seg' }); opts.forEach(([id, l]) => c.append(el('button', { class: 'btn' + (isOn(id) ? ' on' : ''), onclick: ev => { slideBtn(c, ev.currentTarget); pick(id); } }, l))); return c; };
const swatches = (list, isOn, pick) => { const w = el('div', { class: 'sws' }); list.forEach(([id, col, title]) => w.append(el('button', { title: title || String(id), style: `background:${col}`, class: isOn(id) ? 'on' : '', onclick: ev => { slideBtn(w, ev.currentTarget, 3); pick(id); } }))); return w; };
const accState = new Map();
const det = (title, open, ...kids) => {
  const key = tab + '|' + title, isOpen = accState.has(key) ? accState.get(key) : !!open;
  const head = el('button', { class: 'acc-h' }, el('span', {}, title), el('span', { class: 'chev' }, ic('chevron-down')));
  const inner = el('div', { class: 'acc-in' }); kids.flat().forEach(k => k && inner.append(k));
  const d = el('div', { class: 'acc' + (isOpen ? ' open' : '') }, head, el('div', { class: 'acc-b' }, inner));
  head.onclick = () => { const o = !d.classList.contains('open'); d.classList.toggle('open', o); accState.set(key, o); setTimeout(placeInds, 190); };
  return d;
};

/* ---------- world actions ---------- */
function randomLandPos() {
  if (world) for (let i = 0; i < 20; i++) {
    const x = rand(-3.4, 3.4), z = rand(-3.4, 3.4);
    if (!world.isPond(x, z)) return { x, z };
  }
  return { x: -3, z: 2 };
}
function applyParams() {
  if (ui.lastAnimal) ui.lastAnimal.setParams({ size: ui.params.size, length: ui.params.length, heightMul: ui.params.heightMul, age: ui.params.age, tint: ui.params.tint });
}
async function spawnAnimalUI(entry, variant, pos) {
  if (!world) { setMsg('Мир ещё загружается…', true); return null; }
  setMsg('Загрузка: ' + entry.name + '…', true);
  try {
    const p = pos || (entry.temperament === 'fish' ? { x: POND.x, z: POND.z } : randomLandPos());
    const av = await world.spawnAnimal(entry, variant, { params: { ...ui.params }, pos: p });
    ui.lastAnimal = av;
    setMsg(entry.name + ' в мире');
    if (tab === 'animals') render();
    return av;
  } catch (e) {
    console.error(e);
    setMsg('Ошибка загрузки ' + entry.name + ': ' + e.message, true);
    return null;
  }
}
function randomSpawn() {
  const e = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  spawnAnimalUI(e, variantOf(e, (e.variants[0] || {}).id));
}
function panic() {
  if (!world) { setMsg('Мир ещё загружается…', true); return; }
  const from = new THREE.Vector3(0, 0, 0);
  for (const a of world.actors) if (a.kind === 'animal') a.poke(from);
  setMsg('Паника! Животные отреагировали по характеру.');
}
function callToHuman() {
  if (!world) { setMsg('Мир ещё загружается…', true); return; }
  const h = humanActors[0];
  for (const a of world.actors) {
    if (a.kind !== 'animal') continue;
    if (h && ['pet', 'curious', 'docile', 'bold'].includes(a.entry.temperament)) { a.follow = h; a.followT = 18; a.state = 'follow'; a.stateT = 0; a.manual = null; }
    else if (!h) { a.state = 'walk'; a.target.set(rand(-2, 2), 0, rand(-2, 2)); a.stateT = 0; }
  }
  setMsg(h ? 'Животные идут к человеку.' : 'Животные собираются к центру.');
}
function clearAnimals() {
  if (!world) return;
  for (const a of [...world.actors]) if (a.kind === 'animal') world.removeActor(a);
  ui.lastAnimal = null;
  setMsg('Животных убрано.');
  if (tab === 'animals') render();
}
function clearWorld() {
  if (!world) return;
  for (const a of [...world.actors]) if (a.kind === 'animal') world.removeActor(a);
  for (const a of [...humanActors]) world.removeActor(a);
  humanActors.length = 0; ui.lastAnimal = null; objFile = null;
  setMsg('Мир очищен.');
  render();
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
async function spawnHumanUI(opts = {}) {
  if (!world) { setMsg('Мир ещё загружается…', true); return null; }
  if (!lib) { setMsg('Библиотека людей ещё загружается…', true); return null; }
  setMsg('Создание человека…', true);
  try {
    const actor = await world.spawnHuman(lib, {
      sex: opts.sex ?? ui.hSex,
      race: opts.race ?? ui.hRace,
      build: opts.build ?? ui.hBuild,
      pos: opts.pos || randomLandPos()
    });
    humanActors.push(actor);
    setMsg('Человек создан в общем мире');
    if (tab === 'people') render();
    return actor;
  } catch (e) {
    console.error(e);
    setMsg('Ошибка создания человека: ' + e.message, true);
    return null;
  }
}
async function importOBJUI() {
  if (!world) { setMsg('Мир ещё загружается…', true); return; }
  if (!objFile) { setMsg('Сначала выберите .obj файл', true); return; }
  const mode = ui.objMode;
  setMsg('Импорт OBJ и автопривязка…', true);
  try {
    const res = await world.importOBJ(objFile, { mode, human: humanActors[humanActors.length - 1], pos: { x: 0, z: 2.5 }, onStatus: m => setMsg(m, true) });
    setMsg(mode === 'wear' ? 'OBJ надет на человека (веса с тела).' : 'OBJ поставлен в мир как объект.');
    if (mode === 'wear' && res && res[0] && humanActors[humanActors.length - 1]) world.humanSay(humanActors[humanActors.length - 1], 'О, новая одежда! Как сидит?');
    if (tab === 'world') render();
  } catch (e) {
    console.error(e);
    setMsg('Ошибка импорта OBJ: ' + e.message, true);
  }
}

/* ---------- tabs content ---------- */
function clipsNode() {
  const av = ui.lastAnimal;
  if (!av) return el('p', { class: 'note' }, 'Заспавните животное — здесь появятся его настоящие авторские клипы (Idle, Walk, Run, Eat, Attack…). Клик по животному в мире — его реакция по характеру.');
  const g = el('div', { class: 'grid g2' });
  for (const name of av.clipNames) g.append(el('button', { class: 'btn sm', onclick: () => { if (av.playClipByName(name)) setMsg(av.entry.name + ': «' + name + '» (авторский клип)'); } }, name));
  return g;
}
function tabAnimals() {
  const n = [], e = ui.entry;
  n.push(el('h3', {}, ic('paw-print', 'Виды')));
  const sg = el('div', { class: 'grid g3 segslide' });
  for (const [id, nm] of [['all', 'Все'], ...SECTIONS.map(s => [s.id, s.name])]) sg.append(el('button', { class: 'btn' + (ui.section === id ? ' on' : ''), style: 'flex-direction:column;padding:8px 4px;min-width:0;font-size:11px', onclick: ev => { slideBtn(sg, ev.currentTarget); ui.section = id; setTimeout(render, 170); } }, nm));
  n.push(sg);
  const g = el('div', { class: 'grid g3' });
  for (const a of ANIMALS) {
    if (ui.section !== 'all' && a.section !== ui.section) continue;
    g.append(el('button', { class: 'card thumb' + (e.id === a.id ? ' on' : ''), onclick: () => { ui.entry = a; ui.variantId = (a.variants[0] || {}).id || 'main'; render(); } },
      el('div', { class: 'ph', style: `color:${SECTION_COLORS[a.section] || '#888'}` }, ic('paw-print')),
      el('div', {}, a.name)));
  }
  n.push(g);
  n.push(el('p', { class: 'note' }, e.name + ' · ' + temperamentLabel(e.temperament) + (e.variants.length > 1 ? ' · ' + e.variants.length + ' варианта' : '')));
  n.push(el('h3', {}, ic('shapes', 'Вариант')));
  const vg = el('div', { class: 'grid g3 segslide' });
  for (const v of e.variants || []) vg.append(el('button', { class: 'btn' + (ui.variantId === v.id ? ' on' : ''), style: 'flex-direction:column;padding:8px 4px', onclick: ev => { slideBtn(vg, ev.currentTarget); ui.variantId = v.id; } }, v.name));
  n.push(vg);
  n.push(el('h3', {}, ic('sliders-horizontal', 'Параметры')));
  n.push(slider('Размер', () => ui.params.size, v => { ui.params.size = v; applyParams(); }, 0.6, 1.6, 0.01, v => '×' + (+v).toFixed(2)));
  n.push(slider('Длина тела', () => ui.params.length, v => { ui.params.length = v; applyParams(); }, 0.75, 1.35, 0.01, v => '×' + (+v).toFixed(2)));
  n.push(slider('Высота', () => ui.params.heightMul, v => { ui.params.heightMul = v; applyParams(); }, 0.85, 1.15, 0.01, v => '×' + (+v).toFixed(2)));
  n.push(slider('Возраст', () => ui.params.age, v => { ui.params.age = v; applyParams(); }, 0, 1, 0.01, v => v < 0.25 ? 'детёныш' : v < 0.7 ? 'молодой' : 'взрослый'));
  n.push(el('h3', {}, ic('palette', 'Окрас')));
  n.push(swatches(TINTS.map(t => [t.v, t.css, t.name]), v => ui.tint === v, v => { ui.tint = v; ui.params.tint = v; if (ui.lastAnimal) ui.lastAnimal.setParams({ tint: v }); }));
  n.push(el('div', { class: 'grid g2', style: 'margin-top:12px' },
    el('button', { class: 'btn pri', onclick: () => spawnAnimalUI(ui.entry, variantOf(ui.entry, ui.variantId)) }, ic('plus', 'Спавнить в мир')),
    el('button', { class: 'btn', onclick: randomSpawn }, ic('dices', 'Случайное'))));
  n.push(el('h3', {}, ic('activity', 'Поведение')));
  n.push(el('div', { class: 'grid g2' },
    el('button', { class: 'btn sm', onclick: panic }, ic('siren', 'Паника')),
    el('button', { class: 'btn sm', onclick: callToHuman }, ic('megaphone', 'К человеку')),
    el('button', { class: 'btn sm', onclick: () => { const a = ui.lastAnimal; if (!world || !a) { setMsg('Сначала спавните животное', true); return; } const ok = world.requestPet(a); setMsg(ok ? 'Человек идёт гладить…' : 'Животное довольно (человека рядом нет)'); } }, ic('hand', 'Погладить')),
    el('button', { class: 'btn sm', onclick: clearAnimals }, ic('eraser', 'Убрать'))));
  n.push(det('Анимации животного', true, clipsNode()));
  return n;
}
function tabPeople() {
  const n = [];
  n.push(el('h3', {}, ic('users', 'Люди')));
  if (!HLmod) { n.push(el('p', { class: 'note' }, 'Загрузка библиотеки людей…')); return n; }
  n.push(el('h3', {}, 'Пол'));
  n.push(seg([['m', 'Мужчина'], ['f', 'Женщина']], id => ui.hSex === id, id => { ui.hSex = id; render(); }));
  n.push(el('h3', {}, 'Происхождение'));
  const rg = el('div', { class: 'grid g3 segslide' });
  for (const k of Object.keys(HLmod.RACES)) rg.append(el('button', { class: 'btn' + (ui.hRace === k ? ' on' : ''), style: 'flex-direction:column;padding:8px 4px;min-width:0', onclick: ev => { slideBtn(rg, ev.currentTarget); ui.hRace = k; } }, el('span', { class: 'chip', style: `background:${TONE_HEX[HLmod.RACES[k].tone] || '#ccc'};width:22px;height:22px;padding:0;border-radius:50%` }), el('span', { style: 'font-size:9.5px;line-height:1.15;overflow-wrap:anywhere' }, HLmod.RACES[k].label.replace('-американская', '').replace('Латиноамериканская', 'Латино-американская'))));
  n.push(rg);
  n.push(el('h3', {}, 'Комплекция'));
  n.push(seg(Object.entries(HLmod.BUILDS).map(([k, v]) => [k, v.label]), id => ui.hBuild === id, id => { ui.hBuild = id; render(); }));
  n.push(el('div', { class: 'grid g2', style: 'margin-top:10px' },
    el('button', { class: 'btn pri', onclick: async () => { const a = await spawnHumanUI({}); if (a && world) world.humanSay(a, 'Привет! Я только что из библиотеки людей — можно жить рядом с животными.'); } }, ic('user-plus', 'Создать человека')),
    el('button', { class: 'btn', onclick: async () => { const rs = Object.keys(HLmod.RACES), bs = Object.keys(HLmod.BUILDS); ui.hSex = Math.random() < .5 ? 'm' : 'f'; ui.hRace = rs[Math.random() * rs.length | 0]; ui.hBuild = bs[Math.random() * bs.length | 0]; await spawnHumanUI({ sex: ui.hSex, race: ui.hRace, build: ui.hBuild }); } }, ic('dices', 'Случайный'))));
  n.push(el('h3', {}, ic('footprints', 'В мире')));
  if (!humanActors.length) n.push(el('p', { class: 'note' }, 'Людей пока нет — создайте первого: он появится рядом с животными на том же поле.'));
  humanActors.forEach((actor, i) => {
    n.push(el('div', { class: 'row' },
      el('span', { class: 'grow' }, 'Человек ' + (i + 1)),
      el('button', { class: 'btn sm', onclick: () => world && world.humanSay(actor, phraseFor(actor)) }, ic('message-circle', 'Сказать')),
      el('button', { class: 'btn sm', onclick: () => { if (!world) return; world.removeActor(actor); humanActors.splice(humanActors.indexOf(actor), 1); actor.worn?.forEach(m => m.removeFromParent()); render(); } }, ic('x', 'Убрать'))));
  });
  n.push(det('Импорт OBJ', false,
    el('div', { class: 'row' }, el('input', { type: 'file', id: 'objFile', accept: '.obj', onchange: ev => { objFile = ev.target.files[0] || null; if (objFile) setMsg('Выбран OBJ: ' + objFile.name); } })),
    seg([['wear', 'Одежда на человека'], ['prop', 'Объект в мир']], id => ui.objMode === id, id => { ui.objMode = id; render(); }),
    el('button', { class: 'btn pri', style: 'width:100%', onclick: importOBJUI }, ic('upload', 'Импортировать')),
    el('p', { class: 'note' }, 'Режим «Одежда»: модель масштабируется под тело, веса переносятся с ближайших вершин тела человека — вещь следует за анимациями скелета. «Объект» просто ставит меш в мир с коллизией.')));
  return n;
}
function tabWorld() {
  const n = [];
  n.push(el('h3', {}, ic('globe', 'Мир')));
  n.push(el('div', { class: 'grid g2' },
    el('button', { class: 'btn pri', onclick: randomSpawn }, ic('dices', 'Случайное животное')),
    el('button', { class: 'btn', onclick: panic }, ic('siren', 'Паника у животных')),
    el('button', { class: 'btn', onclick: callToHuman }, ic('megaphone', 'Позвать к человеку')),
    el('button', { class: 'btn', onclick: clearWorld }, ic('trash-2', 'Очистить мир'))));
  const counts = world ? {
    a: world.actors.filter(x => x.kind === 'animal').length,
    h: world.actors.filter(x => x.kind === 'human').length,
    p: world.actors.filter(x => x.kind === 'prop').length
  } : { a: 0, h: 0, p: 0 };
  n.push(el('h3', {}, ic('layers', 'Состав мира')));
  n.push(el('div', { class: 'row' }, el('span', { class: 'grow' }, 'Животных'), el('output', {}, String(counts.a))));
  n.push(el('div', { class: 'row' }, el('span', { class: 'grow' }, 'Людей'), el('output', {}, String(counts.h))));
  n.push(el('div', { class: 'row' }, el('span', { class: 'grow' }, 'Объектов'), el('output', {}, String(counts.p))));
  n.push(el('h3', {}, ic('brain', 'Мозги NPC')));
  if (world) {
    let anyMind = false;
    for (const a of world.actors) {
      if (!a.mind) continue;
      anyMind = true;
      n.push(el('div', { class: 'row' }, el('span', { class: 'grow' }, a.kind === 'human' ? 'Человек' : (a.entry?.name || 'NPC')), el('output', { style: 'flex:1 1 auto;text-align:right' }, a.mind.describe())));
    }
    if (!anyMind) n.push(el('p', { class: 'note' }, 'Спавните животных и людей — здесь видно, что каждый из них сейчас «думает».'));
  }
  n.push(el('p', { class: 'note' }, 'Каждый NPC воспринимает мир (хищники, люди, стая), запоминает последнее виденное и выбирает действие по полезности: страх, голод, любопытство, привязанность, энергия. Люди болтают (Talking), гладят животных (Crouch), празднуют (Dances) и убегают от хищников.'));
  n.push(el('p', { class: 'note' }, 'Один мир на всех: у людей и животных есть физика (коллизии и расталкивание), животные ходят, пасутся, убегают от хищников и следуют за людьми, люди гуляют и болтают. Рыбы плавают в пруду справа. Анимации — только авторские клипы моделей (Бэрри — CC BY, Vuena — CC0, Quaternius — CC0; у людей — Ready Player Me mocap).'));
  return n;
}

/* ---------- tabs build + render (same pattern as hums) ---------- */
const tabs = [['animals', 'paw-print', 'Виды'], ['people', 'users', 'Люди'], ['world', 'globe', 'Мир']];
let tab = 'animals'; const body = $('#body'), tabsEl = $('#tabs');
for (const [k, i, l] of tabs) tabsEl.append(el('button', { 'data-t': k, onclick: ev => { placeTabInd(true, ev.currentTarget); tab = k; render(); body.scrollTop = 0; body.classList.remove('anim'); void body.offsetWidth; body.classList.add('anim'); } }, ic(i), l));
function render() {
  [...tabsEl.children].forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const fn = { animals: tabAnimals, people: tabPeople, world: tabWorld }[tab];
  const sc = body.scrollTop; body.replaceChildren(...fn()); body.scrollTop = sc; icons(); placeInds();
}

/* ---------- viewBar (same pattern as hums) ---------- */
function tweenTo(target, dist, az, elv) {
  const a = az * Math.PI / 180, e = elv * Math.PI / 180, dir = new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), endPos = target.clone().addScaledVector(dir, dist);
  const sp0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), sp1 = new THREE.Spherical().setFromVector3(endPos.clone().sub(target));
  let dth = sp1.theta - sp0.theta; dth = ((dth + Math.PI) % (2 * Math.PI) + 2 * Math.PI) - Math.PI;
  tween = { t: 0, t0: controls.target.clone(), t1: target.clone(), sp0, dth, sp1 };
}
function actorFocusPoint() {
  const a = ui.lastAnimal || humanActors[0];
  if (a) { const p = a.pos || a.group.position; const h = a.kind === 'human' ? 1.72 : (a.entry?.height || 1) * (a.params?.size || 1); return { c: new V3(p.x, h * 0.52, p.z), d: clamp(h * 2.4, 1.4, 9) }; }
  return { c: new V3(0, 0.7, 0), d: 8.5 };
}
function focus(kind) {
  document.querySelectorAll('#viewBar button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === kind));
  const { c, d } = actorFocusPoint();
  switch (kind) {
    case 'world': tweenTo(new V3(0, 0.7, 0), 8.5, 35, 16); break;
    case 'last': tweenTo(c, d, 24, 7); break;
    case 'human': { const h = humanActors[0]; if (h) { const p = h.group.position; tweenTo(new V3(p.x, 0.9, p.z), 4.2, 24, 6); } else tweenTo(c, d, 24, 7); break; }
    case 'side': tweenTo(c, d, 90, 5); break;
    case 'back': tweenTo(c, d, 180, 5); break;
    case 'above': tweenTo(c, d * 0.85, 14, 62); break;
    case 'below': tweenTo(c, d * 0.9, 18, -32); break;
  }
}
function shot() { renderer.render(scene, camera); const a = el('a', { href: renderer.domElement.toDataURL('image/png'), download: 'animals.png' }); a.click(); }
const views = [['world', 'scan', 'Мир'], ['last', 'paw-print', 'Животное'], ['human', 'user', 'Человек'], ['|'], ['below', 'arrow-up-from-line', 'Снизу'], ['above', 'arrow-down-to-line', 'Сверху'], ['side', 'rotate-3d', 'Сбоку'], ['back', 'undo-2', 'Сзади'], ['|'], ['shot', 'camera', 'Снимок']];
const vb = $('#viewBar');
for (const [k, i, l] of views) vb.append(k === '|' ? el('div', { class: 'sep' }) : el('button', { 'data-view': k, onclick: () => { if (k === 'shot') shot(); else focus(k); } }, ic(i, l)));
vb.append(el('div', { class: 'sep' }));
let tool = 'poke';
for (const [t, i, l] of [['orbit', 'mouse-pointer-2', 'Камера'], ['poke', 'hand', 'Трогать']]) vb.append(el('button', { 'data-tool': t, onclick: () => setTool(t) }, ic(i, l)));
function setTool(t) {
  tool = t;
  document.querySelectorAll('#viewBar button[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  canvas.style.cursor = t === 'poke' ? 'pointer' : '';
  const hint = $('#hint');
  hint.style.display = t === 'poke' ? 'block' : 'none';
  if (t === 'poke') hint.textContent = 'Клик по животному — его реакция · клик по человеку — реплика';
}
setTool('poke');

/* ---------- layout (same pattern as hums) ---------- */
function layout() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; const mobile = w <= 820;
  if (mobile) { const ph = $('#panel').getBoundingClientRect().height; camera.setViewOffset(w, h, 0, ph * 0.5, w, h); camera.fov = 42; }
  else { camera.setViewOffset(w, h, -180, 0, w, h); camera.fov = 36; }
  camera.updateProjectionMatrix(); requestAnimationFrame(() => { placeTabInd(false); placeInds(); });
}
addEventListener('resize', layout); layout(); setTimeout(layout, 300);
$('#collapse').onclick = () => { $('#panel').classList.toggle('min'); setTimeout(layout, 280); };

/* ---------- theme + news (same pattern as hums) ---------- */
function toggleTheme() { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? '' : 'dark'; try { localStorage.setItem('hv-theme', document.documentElement.dataset.theme); } catch (e) {} syncThemeIcons(); }
function syncThemeIcons() { const icn = document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'; $('#themeBtn').replaceChildren(ic(icn)); icons(); }
$('#themeBtn').onclick = toggleTheme; syncThemeIcons();
$('#newsBtn').onclick = () => { $('#news').classList.toggle('open'); icons(); };
$('#newsClose').onclick = () => $('#news').classList.remove('open');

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
  bubble.style.left = ((_bv.x * 0.5 + 0.5) * innerWidth) + 'px';
  bubble.style.top = ((-_bv.y * 0.5 + 0.5) * innerHeight - 10) + 'px';
}

/* ---------- picking (poke tool) ---------- */
const ray = new THREE.Raycaster();
let downXY = null;
canvas.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (tool !== 'poke' || !world) return;
  if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 6) return;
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
      if (actor === ui.lastAnimal && tab === 'animals') render();
    } else if (actor.kind === 'human') {
      actor.state = 'idle'; actor.stateT = Math.max(actor.stateT, 3);
      world.humanSay(actor, phraseFor(actor));
    }
    break;
  }
});

/* ---------- main loop ---------- */
const clock = new THREE.Clock();
const _off = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (world) { try { world.step(dt); } catch (e) { console.warn('world step', e); } }
  if (tween) {
    tween.t += dt / 0.9;
    const k = tween.t >= 1 ? 1 : 1 - Math.pow(1 - tween.t, 3);
    controls.target.lerpVectors(tween.t0, tween.t1, k);
    const r = tween.sp0.radius + (tween.sp1.radius - tween.sp0.radius) * k;
    const phi = tween.sp0.phi + (tween.sp1.phi - tween.sp0.phi) * k;
    const th = tween.sp0.theta + tween.dth * k;
    _off.setFromSphericalCoords(r, phi, th);
    camera.position.copy(controls.target).add(_off);
    camera.lookAt(controls.target);
    if (tween.t >= 1) tween = null;
  }
  controls.update();
  updateBubble();
  try { renderer.render(scene, camera); } catch (e) { /* actor mid-spawn: skeleton not bound yet */ }
});

/* ---------- boot: world + horse + human load in parallel, each failure isolated ---------- */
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
  $('#bootRetry').style.display = '';
  setMsg('Ошибка загрузки', true);
}
render(); icons(); placeTabInd(false);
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

  const horseP = spawnAnimalUI(ui.entry, variantOf(ui.entry, ui.variantId), { x: -1.2, z: 0.6 });
  const humanP = (async () => {
    const HLm = await import('../../PIBShums/human-library.js');
    HLmod = HLm;
    if (tab === 'people') render();
    lib = await HLm.HumanLibrary.create({
      onStatus: m => setMsg(m, true),
      packUrl: new URL('../../PIBShums/assets/humanvault.pack.gz', import.meta.url).href
    });
    const h = await spawnHumanUI({ sex: 'm', race: 'european', build: 'slim', pos: { x: 1.6, z: 1.2 } });
    if (h) world.humanSay(h, 'Привет! Я из библиотеки людей — теперь мы живём в одном мире с животными.');
  })().catch(e => {
    console.warn('humans boot', e);
    setMsg('Люди временно недоступны: ' + (e && e.message || e), true);
  });

  await Promise.allSettled([horseP, humanP]);
  window.__anmls.ready = true;
  hideBoot();
  if (ui.lastAnimal) setMsg(humanActors.length ? 'готов' : 'готов · люди: см. статус');
  else setMsg('Пустой мир — спавните животных', true);
  if (tab === 'world') render();
})();
