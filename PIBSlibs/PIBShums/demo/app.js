import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as HL from '../PIBShums.js';
import { TATS, TAT_LABEL, tatCanvas } from './tattoos.js';
import { PRESETS, ANIM, POSES, ACTS } from './data.js';
import { LogoScreen } from '../../../PIBSengine/src/boot/logo.js';

const V3 = THREE.Vector3; const IMP = s => import(s);
const $ = (s, e = document) => e.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const k in props) { if (k === 'class') n.className = props[k]; else if (k === 'html') n.innerHTML = props[k]; else if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else n.setAttribute(k, props[k]); }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const ic = (n, t) => el('span', { html: `<i data-lucide="${n}"></i>` + (t ? ' ' + t : ''), style: 'display:inline-flex;gap:6px;align-items:center' });
const icons = () => { try { window.lucide && window.lucide.createIcons(); } catch (e) {} };
const setMsg = m => { const e = $('#ldMsg'); if (e) e.textContent = m; const b = window.__boot; if (b) b.setStatus(m); };
addEventListener('unhandledrejection', e => setMsg('Ошибка: ' + (e.reason && e.reason.message || e.reason)));
addEventListener('error', e => { if (e.message) setMsg('Ошибка: ' + e.message); });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const coarse = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 700;

['gesturestart', 'gesturechange', 'gestureend'].forEach(e => document.addEventListener(e, ev => ev.preventDefault()));
addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });

document.addEventListener('selectstart', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
document.addEventListener('contextmenu', e => { if (e.target.id === 'stage') e.preventDefault(); });

const bootLogo = new LogoScreen();
window.__boot = bootLogo;
bootLogo.start();
let lib;
try {
  lib = await HL.HumanLibrary.create({ onStatus: setMsg, textureSize: coarse ? '1k' : '2k', anisotropy: coarse ? 4 : 8, packUrl: new URL('../assets/humanvault.pack.gz', import.meta.url).href });
} catch (e) {
  console.error(e); bootLogo.setStatus('Не удалось загрузить ассеты: ' + String(e.message || e));
  const rb = el('button', { onclick: () => location.reload() }, 'Повторить');
  rb.style.cssText = 'position:absolute;left:50%;bottom:76px;transform:translateX(-50%);background:transparent;border:1px solid rgba(255,255,255,.5);color:#fff;border-radius:999px;padding:8px 18px;font-size:12px;cursor:pointer';
  bootLogo.el.append(rb);
  throw e;
}
const { Character, RU } = HL;

 
const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
Character.renderer = renderer; Character.bakeSize = coarse ? 1024 : 2048;
setMsg('Физика (cannon-es)…'); try { Character.CANNON = await IMP('cannon-es'); } catch (e) { console.warn('cannon-es недоступен', e); }
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(30, 1, 0.03, 60); camera.position.set(0, 1.1, 5);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, screenSpacePanning: true, minDistance: 0.14, maxDistance: 9, rotateSpeed: 0.75, zoomSpeed: 0.9, panSpeed: 0.9 });
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }; controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
let tween = null; controls.addEventListener('start', () => { tween = null; });
const key = new THREE.DirectionalLight(0xfff0e4, 2.5); key.position.set(2.2, 3.6, 3.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -0.4, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
const fill = new THREE.DirectionalLight(0xdbe6ff, 0.7); fill.position.set(-3, 1.8, 2); const rim = new THREE.DirectionalLight(0xffe0cc, 1.3); rim.position.set(-1.5, 2.6, -3.2);
scene.add(key, fill, rim, new THREE.HemisphereLight(0xffffff, 0xcdb7a8, 0.35));
const gridTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.strokeStyle = 'rgba(90,64,48,.32)'; g.lineWidth = 2; for (let i = 0; i <= 512; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const fadeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(.55, '#999'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gridTex, alphaMap: fadeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .9 })); floor.position.y = -0.002; scene.add(floor);
const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.28 })); shadowPlane.receiveShadow = true; scene.add(shadowPlane);

 
const social = { mode: null, t: 0, rel: 0, auto: false, timer: 0, tool: 'orbit' };
const chars = []; let cur = 0; const C = () => chars[cur] || chars[0];
const statusEl = $('#status');
const setBusy = b => { statusEl.classList.toggle('busy', b); statusEl.lastElementChild.textContent = b ? 'обновление…' : 'готов'; };
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); statusEl.lastElementChild.textContent = 'рендер потерян, восстанавливаю…'; setTimeout(() => { try { renderer.forceContextRestore(); } catch (err) {} }, 700); });
canvas.addEventListener('webglcontextrestored', () => { for (const c of chars) c.paintDirty = true; statusEl.lastElementChild.textContent = 'готов'; });
const awaitB = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => { const t = setTimeout(r, ms); if (t && t.unref) t.unref(); })]);
let _spawning = false;
async function addChar(sex = 'm', race = 'european', build = 'slim') {
  if (_spawning) return chars[chars.length - 1];
  _spawning = true;
  try {
    const ch = new Character(lib); scene.add(ch.group); ch.onBusy = b => setBusy(chars.some(c => c._busy)); ch.onChange = () => { ch._thumbSig = null; };
    chars.push(ch); layoutChars();
    await awaitB(ch.loadState(HL.makeState(sex, race, build)), 12000);
    playByName(ch, defaultIdle(ch)).catch(() => {});
    return ch;
  } catch (e) { console.warn('addChar', e); return chars[chars.length - 1]; }
  finally { _spawning = false; }
}
function layoutChars() { chars.forEach((c, i) => { const x = chars.length === 1 ? 0 : (i === 0 ? -.55 : .55); if (!social.mode) { c.group.position.x = x; c.group.position.z = 0; c.group.quaternion.identity(); c.spawnPos = c.group.position.clone(); c.spawnYaw = 0; } }); }
const sexOf = ch => (ch.state.gender < .5 ? 'f' : 'm');
const defaultIdle = ch => (sexOf(ch) === 'f' ? 'F_Standing_Idle_001' : 'M_Standing_Idle_001');
async function playByName(ch, name, opts = {}) {
  ch.animName = name;
  try {
    const clip = await Promise.race([HL.loadMocap(sexOf(ch) === 'f' ? 'feminine' : 'masculine', name), new Promise((_, rej) => { const t = setTimeout(() => rej(new Error('clip load timeout')), 6000); if (t && t.unref) t.unref(); })]);
    if (ch.animName !== name) return; ch.setAnimation('clip', { clip, force: true, keepIK: opts.keepIK });
  }
  catch (e) { console.warn('clip', name, e); try { ch.setAnimation('idle', { force: true }); } catch (e2) {} }
}
setMsg('Сборка первого персонажа…');
await addChar('m', 'european', 'slim');
let speedMul = 1;

 
function tweenTo(target, dist, az, elv) {
  const F = C().F, a = az * Math.PI / 180, e = elv * Math.PI / 180, dir = new V3(Math.sin(a) * Math.cos(e), Math.sin(e), F * Math.cos(a) * Math.cos(e)), endPos = target.clone().addScaledVector(dir, dist);
  const sp0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), sp1 = new THREE.Spherical().setFromVector3(endPos.clone().sub(target));
  let dth = sp1.theta - sp0.theta; dth = ((dth + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  tween = { t: 0, t0: controls.target.clone(), t1: target.clone(), sp0, dth, sp1 };
}
function focus(kind) { document.querySelectorAll('#viewBar button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === kind));
  const c = C(), s = c.s, h = c.height, P = k => c.bonePos(k), mid = (a, b) => P(a).add(P(b)).multiplyScalar(.5), gp = c.group.position;
  if (!c.ready) { const ch = c; let tries = 0; const retry = () => { if (chars[cur] !== ch) return; if (ch.ready) focus(kind); else if (tries++ < 48) setTimeout(retry, 250); }; setTimeout(retry, 250); return; }
  const base = chars.length > 1 ? 1.5 : 1;
  switch (kind) {
    case 'full': tweenTo(new V3(chars.length > 1 ? 0 : gp.x, h * .52, 0), h * 2.45 * base, 0, 5); break;
    case 'face': tweenTo(c.headCenter().add(new V3(0, .01, 0)), .6 * s, 0, 2); break;
    case 'torso': tweenTo(P('Spine1').add(new V3(0, .03, 0)), 1.35 * s, 0, 5); break;
    case 'hand': tweenTo(P('LeftHand'), .5 * s, 20, 28); break;
    case 'leg': tweenTo(mid('LeftUpLeg', 'LeftFoot'), 1.45 * s, 12, 4); break;
    case 'foot': tweenTo(P('LeftFoot'), .62 * s, 32, 30); break;
    case 'below': tweenTo(new V3(0, h * .5, 0), h * 2.1 * base, 18, -38); break;
    case 'above': tweenTo(new V3(0, h * .6, 0), h * 1.7 * base, 14, 64); break;
    case 'side': tweenTo(new V3(0, h * .52, 0), h * 2.45 * base, 90, 5); break;
    case 'back': tweenTo(new V3(0, h * .52, 0), h * 2.45 * base, 180, 5); break;
  }
}
const views = [['full', 'user', 'Всё тело'], ['face', 'smile', 'Лицо'], ['torso', 'shirt', 'Торс'], ['hand', 'hand', 'Рука'], ['leg', 'footprints', 'Нога'], ['foot', 'move-down', 'Стопа'], ['|'], ['below', 'arrow-up-from-line', 'Снизу'], ['above', 'arrow-down-to-line', 'Сверху'], ['side', 'rotate-3d', 'Сбоку'], ['back', 'undo-2', 'Сзади'], ['|'], ['base', 'rotate-ccw', 'Базовая поза'], ['shot', 'camera', 'Снимок']];
const vb = $('#viewBar');
for (const [k, i, l] of views) vb.append(k === '|' ? el('div', { class: 'sep' }) : el('button', { 'data-view': k, onclick: () => { if (k === 'base') { C().setAnimation('base'); focus('full'); } else if (k === 'shot') shot(); else focus(k); } }, ic(i, l)));
vb.append(el('div', { class: 'sep' }));
for (const [t, i, l] of [['orbit', 'mouse-pointer-2', 'Камера'], ['hit', 'hand-metal', 'Бить'], ['touch', 'hand', 'Трогать']]) vb.append(el('button', { 'data-tool': t, onclick: () => setTool(t) }, ic(i, l)));
vb.append(el('div', { class: 'sep' }));
vb.append(el('button', { 'data-world': '', title: 'Жизнь людей на сетке', onclick: () => setWorldMode(!worldMode) }, ic('globe', 'Мир')));
function shot() { renderer.render(scene, camera); const a = el('a', { href: renderer.domElement.toDataURL('image/png'), download: 'character.png' }); a.click(); }
function layout() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; const mobile = w <= 820;
  if (mobile) { const ph = $('#panel').getBoundingClientRect().height; camera.setViewOffset(w, h, 0, ph * 0.5, w, h); camera.fov = 36; }
  else { camera.setViewOffset(w, h, -180, 0, w, h); camera.fov = 30; }
  camera.updateProjectionMatrix(); requestAnimationFrame(() => { placeTabInd(false); placeInds(); });
}
addEventListener('resize', layout); layout(); setTimeout(layout, 300); $('#collapse').onclick = () => { $('#panel').classList.toggle('min'); setTimeout(layout, 280); };
focus('full'); tween.t = 1;

const whenVisible = (node, fn) => { if (!('IntersectionObserver' in window)) return fn(); const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: '120px' }); io.observe(node); };
 
const thumbCache = new Map(), thumbQ = []; let thumbBusy = false;
function matchLights(sc) { const k = new THREE.DirectionalLight(0xfff0e4, 2.5); k.position.set(2.2, 3.6, 3.4); const fl = new THREE.DirectionalLight(0xdbe6ff, 0.7); fl.position.set(-3, 1.8, 2); const rm = new THREE.DirectionalLight(0xffe0cc, 1.3); rm.position.set(-1.5, 2.6, -3.2); sc.add(k, fl, rm, new THREE.HemisphereLight(0xffffff, 0xcdb7a8, 0.35)); sc.environment = scene.environment; sc.environmentIntensity = 0.55; }
const prevScene = new THREE.Scene(); matchLights(prevScene);
const prevRT = new THREE.WebGLRenderTarget(200, 200, { samples: 4 }); prevRT.texture.colorSpace = THREE.SRGBColorSpace;
function shapedBase(sexF) {
  const E = lib.engine, pkg = lib.pkg, d = {}; for (const s of E.DETAIL_SLIDERS) d[s.id] = 0;
  const cfg = { gender: sexF ? 0 : 1, age: .1, muscle: sexF ? .45 : .55, weight: .4, height: .5, proportions: sexF ? .75 : .6, cupSize: .55, firmness: .7, african: 0, asian: 0, caucasian: 1, detail: d };
  const e = E.evaluateShape(pkg, cfg, new Float32Array(pkg.base.length)); let r = 0; for (const i of pkg.manifest.groundVerts) r += e[i * 3 + 1]; r /= pkg.manifest.groundVerts.length; for (let i = 1; i < e.length; i += 3) e[i] -= r; return e;
}
const bases = {};
function fitPart(p, e) {
  const n = p.n, pos = new Float32Array(n * 3), f = p.scale.map(([a, b, dist], k) => Math.abs(e[a * 3 + k] - e[b * 3 + k]) / dist);
  for (let i = 0; i < n; i++) {
    const a = p._refs[i * 3] * 3, b = p._refs[i * 3 + 1] * 3, c = p._refs[i * 3 + 2] * 3, w1 = p._w8[i * 2] / 8192, w2 = p._w8[i * 2 + 1] / 8192, w3 = 1 - w1 - w2;
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = w1 * e[a + k] + w2 * e[b + k] + w3 * e[c + k] + p._offs[i * 3 + k] * p.osc * f[k];
  }
  return pos;
}
async function makeThumb(item, sex) {
  const sf = sex ? sex === 'f' : item.sex !== 'm'; const e = bases[sf ? 'f' : 'm'] || (bases[sf ? 'f' : 'm'] = shapedBase(sf)); const grp = new THREE.Group(); const box = new THREE.Box3();
  for (const p of item.parts) {
    const g = new THREE.BufferGeometry(); const pos = fitPart(p, e); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const uv = new Float32Array(p.n * 2); for (let i = 0; i < uv.length; i++) uv[i] = p._uv[i] / 65535;
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(p._idx), 1)); g.computeVertexNormals();
    const tex = HL.partTexture(p, 4); const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...p.color), map: tex, side: THREE.DoubleSide, roughness: .7, alphaTest: p.alpha || item.hair ? .4 : 0 });
    if (item.tint && !tex) m.color.setRGB(...p.color); const mesh = new THREE.Mesh(g, m); grp.add(mesh); box.expandByObject(mesh);
  }
  for (const o of grp.children) { const t = o.material.map; if (t && t.image && t.image.decode) { try { await t.image.decode(); t.needsUpdate = true; } catch (e) {} } }
  const c = box.getCenter(new V3()), sz = box.getSize(new V3()), h = Math.max(sz.y, sz.x * 1.15, .05) * 1.12; const cam = new THREE.OrthographicCamera(-h / 2, h / 2, h / 2, -h / 2, .01, 10); cam.position.set(c.x, c.y, 3); cam.lookAt(c.x, c.y, 0);
  prevScene.add(grp); const old = renderer.getRenderTarget(); const oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(); renderer.setRenderTarget(prevRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(prevScene, cam); renderer.setClearColor(oc, oa);
  const buf = new Uint8Array(200 * 200 * 4); renderer.readRenderTargetPixels(prevRT, 0, 0, 200, 200, buf); renderer.setRenderTarget(old); prevScene.remove(grp); grp.traverse(o => { o.geometry && o.geometry.dispose(); });
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200; const g2 = cv.getContext('2d'), id = g2.createImageData(200, 200); for (let y = 0; y < 200; y++) id.data.set(buf.subarray((199 - y) * 800, (200 - y) * 800), y * 800); g2.putImageData(id, 0, 0); return cv.toDataURL('image/png');
}
function thumbFor(item, sex) { const k = item.id + (sex || ''); if (thumbCache.has(k)) return thumbCache.get(k); const p = new Promise(res => { thumbQ.push([item, sex, res]); pump(); }); thumbCache.set(k, p); return p; }
async function pump() { if (thumbBusy) return; thumbBusy = true; while (thumbQ.length) { const [it, sx, res] = thumbQ.shift(); try { res(await makeThumb(it, sx)); } catch (e) { console.warn('thumb', e); res(null); } await new Promise(r => setTimeout(r, 8)); } thumbBusy = false; }
function thumbEl(item, on, pick, sex) {
  const img = el('img', { alt: item.label, style: 'opacity:.0;transition:.3s' }); const b = el('button', { class: 'card thumb' + (on ? ' on' : ''), onclick: pick }, img, el('div', {}, item.label));
  whenVisible(b, () => thumbFor(item, sex).then(u => { if (u) { img.src = u; img.style.opacity = 1; } })); return b;
}

 
let pv = null; const pvScene = new THREE.Scene(); matchLights(pvScene);
const pvRT = new THREE.WebGLRenderTarget(200, 200, { samples: 4 }); pvRT.texture.colorSpace = THREE.SRGBColorSpace; const pvCache = new Map(), pvQ = []; let pvBusy = false;
async function pvRender(sig, st, frame) {
  if (!pv) { pv = new Character(lib); pv._lite = true; pv.bakeSize = 512; pv.group.position.set(0, 0, 0); pvScene.add(pv.group); pv.setAnimation('base'); }
  await pv.loadState(st); pv.setAnimation('base', { force: true }); for (let i = 0; i < 3; i++) pv.update(.016);
  const c = pv, s = c.s, P = k => c.bonePos(k); let tg, dist, el_ = 0;
  if (frame === 'face') { tg = c.headCenter().add(new V3(0, .0, 0)); dist = .55 * s; } else if (frame === 'navel') { tg = c.group.localToWorld(c.LMK.navel.clone()); dist = .42 * s; } else if (frame === 'chest') { tg = P('Spine2'); dist = .75 * s; } else if (frame === 'torso') { tg = P('Spine1'); dist = 1.0 * s; }
  else if (frame === 'arm') { tg = P('LeftForeArm'); dist = .85 * s; } else if (frame === 'leg') { tg = P('LeftLeg'); dist = 1.2 * s; } else if (frame === 'glute') { tg = P('Hips'); dist = .9 * s; el_ = 0; } else { tg = P('Spine1'); dist = 2.2 * s; }
  const cam = new THREE.PerspectiveCamera(24, 1, .01, 20); const back = frame === 'glute' ? -1 : 1; cam.position.copy(tg).add(new V3(0, 0, dist * back * c.F)); cam.lookAt(tg);
  const old = renderer.getRenderTarget(), oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(); renderer.setRenderTarget(pvRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(pvScene, cam); renderer.setClearColor(oc, oa);
  const buf = new Uint8Array(200 * 200 * 4); renderer.readRenderTargetPixels(pvRT, 0, 0, 200, 200, buf); renderer.setRenderTarget(old);
  const cv = document.createElement('canvas'); cv.width = cv.height = 200; const g2 = cv.getContext('2d'), id = g2.createImageData(200, 200); for (let y = 0; y < 200; y++) id.data.set(buf.subarray((199 - y) * 800, (200 - y) * 800), y * 800); g2.putImageData(id, 0, 0); return cv.toDataURL('image/png');
}
function bodySig(ch) { const s = ch.state; return [s.gender.toFixed(1), s.weight.toFixed(1), s.muscle.toFixed(1), s.race, s.tone, s.age.toFixed(1), s.height.toFixed(1)].join('|'); }
function pvThumb(kind, id, over, frame) {
  const ch = C(), sig = bodySig(ch) + '|' + kind + id; if (pvCache.has(sig)) return pvCache.get(sig);
  const p = new Promise(res => { pvQ.push(async () => { const st = JSON.parse(JSON.stringify(ch.state)); st.hair = null; st.clothes = { outfit: null, shoes: null, hat: null, headwear: null }; st.wear = { uw: null, legwear: null, top: null, bottom: null, gloves: null, glasses: null, beard: null, nails: null, toenails: null, hat2: null }; st.tattoos = []; st.piercings = []; st.jewelry = []; st.skin = { ...HL.DEFAULT_SKIN }; Object.assign(st.detail, over.reset || {}, over.d || {}); if (over.top) Object.assign(st, over.top); res(await pvRender(sig, st, frame)); }); pvRun(); });
  pvCache.set(sig, p); return p;
}
async function pvRun() { if (pvBusy) return; pvBusy = true; while (pvQ.length) { const f = pvQ.shift(); try { await f(); } catch (e) { console.warn('pv', e); } await new Promise(r => setTimeout(r, 16)); } pvBusy = false; }
function presetCard(kind, group, p, frame, on, pick) {
  const img = el('img', { alt: p.l, style: 'opacity:0;transition:.3s' }); const reset = {}; for (const k of group.keys) reset[k] = 0;
  const b = el('button', { class: 'card thumb' + (on ? ' on' : ''), style: 'aspect-ratio:1/1', onclick: pick }, img, el('div', {}, p.l));
  whenVisible(b, () => pvThumb(kind, p.id, { d: p.d, reset }, frame).then(u => { if (u) { img.src = u; img.style.opacity = 1; } })); return b;
}

 
function magHair(st, sex) { try { const hs = lib.catalog.hair || []; const want = sex === 'f' ? /long|длин/i : /short|корот/i; const h = hs.find(x => want.test(x.id + ' ' + (x.label || '')) && (sex === 'f' ? x.fit !== 'male' : x.fit !== 'female')) || hs.find(x => x.fit === sex) || hs[0]; if (h) st.hair = h.id; } catch (e) {} }
function magOutfit(st, sex) { try { const cs = lib.catalog.clothes || []; const o = cs.find(c => c.slot === 'outfit' && c.fit === sex) || cs.find(c => c.slot === 'outfit' && c.fit !== 'male' && c.fit !== 'female') || cs.find(c => c.slot === 'outfit'); if (o) { st.clothes.outfit = o.id; st.wear.top = null; st.wear.bottom = null; } const sh = cs.find(c => c.slot === 'shoes' && c.fit === sex) || cs.find(c => c.slot === 'shoes'); if (sh) st.clothes.shoes = sh.id; } catch (e) {} }
const MAG = [
  { v: 'v0.0.1', no: '01', title: 'Собираем человека с нуля', cover: ['ONE STEP', 'CLOSER'], pose: 'M_Standing_Idle_001', yaw: 0, c1: '#31506e', c2: '#182635', cl: '#8fb4d6', sex: 'm', dress: st => { st.wear.uw = 'uw_trunks1'; st.eyes = 'brown'; magHair(st, 'm'); },
    added: [
      'Редактор персонажей: тело, лицо, кожа, волосы, одежда.',
      'Родинки и татуировки на теле персонажа.',
      'Пирсинг.',
      'Второй персонаж на сцене.',
      'Сцены взаимодействия между персонажами: разговор, рукопожатие, борьба, массаж.',
      'Библиотека анимаций и поз.',
      'Тёмная тема интерфейса.',
      'Журнал обновлений.',
      'Снимок сцены.',
      'Экспорт проекта в один HTML-файл.'
    ],
    fixed: [
      'Зависание при добавлении второго персонажа.',
      'Сбой интерфейса при добавлении второго персонажа.',
      'Задержки при работе интерфейса.',
      'Пропажа изменений кожи при перестройке персонажа.',
      'Выход превью за границы карточек.',
      'Отображение логотипа при загрузке.'
    ] },
  { v: 'v0.0.2', no: '02', title: 'Одежда с открытых источников', cover: ['SECOND', 'SKIN'], pose: 'F_Dances_001', yaw: 0, c1: '#7a2440', c2: '#2a0e1a', cl: '#f2b8cc', sex: 'f', dress: st => { st.wear.uw = null; st.wear.top = 'dr_camisole'; st.wear.shoes2 = 'sh_overknee'; st.wear.hair2 = 'hr_o4long'; st.hair = null; st.clothes.outfit = null; st.eyes = 'brown'; },
    added: [
      '59 новых предметов одежды из открытых источников: свитеры, халаты, платья, костюмы, брюки, обувь и причёски.',
      'Вкладка одежды разбита по типам вещей.',
      'Второй выпуск журнала.',
      'Тела персонажей стали физическими объектами и для соседей: сквозь друг друга больше не пройти.'
    ],
    fixed: [
      'Проход персонажей друг через друга в совместных сценах.',
      'Кривая одежда с битым ригом в библиотеку не попала.'
    ] }
];
const coverRT = new THREE.WebGLRenderTarget(648, 912, { samples: 4 }); coverRT.texture.colorSpace = THREE.SRGBColorSpace;
const coverCache = new Map();
function coverThumb(issue) {
  if (coverCache.has(issue.v)) return coverCache.get(issue.v);
  const p = new Promise(res => {
    const task = async () => {
      try {
        if (!pv) { pv = new Character(lib); pv._lite = true; pv.bakeSize = 512; pv.group.position.set(0, 0, 0); pvScene.add(pv.group); pv.setAnimation('base'); }
        const st = HL.makeState(issue.sex, issue.race || 'european', issue.build || 'slim');
        try { issue.dress && issue.dress(st); } catch (e) {}
        await pv.loadState(st);
        pv.group.rotation.y = issue.yaw || 0;
        try {
          const fem = sexOf(pv) === 'f';
          const clip = await Promise.race([HL.loadMocap(fem ? 'feminine' : 'masculine', issue.pose || (fem ? 'F_Standing_Idle_001' : 'M_Standing_Idle_001')), new Promise((_, rej) => { const t = setTimeout(() => rej(new Error('cover clip timeout')), 6000); if (t && t.unref) t.unref(); })]);
          pv.setAnimation('clip', { clip, force: true });
          for (let i = 0; i < 60; i++) pv.update(.016);
        } catch (e) { pv.setAnimation('idle', { force: true }); for (let i = 0; i < 10; i++) pv.update(.016); }
        const tg = pv.bonePos('Hips').setY(pv.height * 0.705);
        const cam = new THREE.PerspectiveCamera(26, 648 / 912, .01, 20);
        cam.position.set(tg.x, tg.y, tg.z + pv.height * 1.42 * pv.F); cam.lookAt(tg);
        try { pvScene.environment = scene.environment; pvScene.environmentIntensity = .55; } catch (e) {}
        const old = renderer.getRenderTarget(), oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
        renderer.setRenderTarget(coverRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(pvScene, cam); renderer.setClearColor(oc, oa);
        const buf = new Uint8Array(648 * 912 * 4); renderer.readRenderTargetPixels(coverRT, 0, 0, 648, 912, buf); renderer.setRenderTarget(old); pv.group.rotation.y = 0;
        const cv = document.createElement('canvas'); cv.width = 648; cv.height = 912; const g2 = cv.getContext('2d'), id = g2.createImageData(648, 912);
        for (let y = 0; y < 912; y++) id.data.set(buf.subarray((911 - y) * 2592, (912 - y) * 2592), y * 2592);
        g2.putImageData(id, 0, 0); return cv.toDataURL('image/png');
      } catch (e) { console.warn('cover', e); try { pv.group.rotation.y = 0; } catch (e2) {} return null; }
    };
    pvQ.unshift(async () => { res(await task()); });
    pvRun();
  });
  p.then(u => { if (!u) coverCache.delete(issue.v); });
  coverCache.set(issue.v, p); return p;
}
// --- magazine: every page is its own sheet in a stack (content built once, never swapped) ---
const magSheets = [];
let magCur = 0, magZ = 3;
function sheetSet(sh, x, y, z, anim) {
  sh.style.transition = anim ? '' : 'none';
  sh.style.zIndex = z;
  sh.style.transform = 'translate(' + x + '%, ' + y + '%)';
  if (!anim) { void sh.offsetWidth; sh.style.transition = ''; }
}
function magEntry(dir) { return dir === 'back' ? [-103, 0] : dir === 'down' ? [0, -103] : dir === 'up' ? [0, 103] : [103, 0]; }
function magShow(idx, dir) {
  idx = Math.max(0, Math.min(magSheets.length - 1, idx));
  if (idx === magCur) return;
  const inSheet = magSheets[idx], outEl = magSheets[magCur].el, prev = magCur;
  magCur = idx;
  const e = magEntry(dir);
  sheetSet(inSheet.el, e[0], e[1], ++magZ, false);
  sheetSet(inSheet.el, 0, 0, magZ, true);
  if (inSheet.kind === 'cover') coverThumb(MAG[inSheet.issue]).then(u => { if (u) inSheet.img.src = u; });
  setTimeout(() => { if (idx === magCur) magSheets.forEach((sh, i) => { if (i !== magCur) sheetSet(sh.el, i < magCur ? -103 : 103, 0, 2, false); }); }, 460);
  try { localStorage.setItem('hv-mag-pos', String(idx)); } catch (err) {}
}
function magIssue(step) {
  const n = MAG.length, cur = magSheets[magCur].issue;
  magShow(((((cur + step) % n) + n) % n) * 2, step > 0 ? 'up' : 'down');
}
function magBuildSheets() {
  MAG.forEach((m, i) => {
    const img = el('img', { class: 'mag-person', alt: '' });
    const titleWrap = el('div', { class: 'mag-titlewrap' });
    titleWrap.innerHTML = '<svg viewBox="0 0 1000 470" role="img" aria-label="' + m.cover.join(' ') + '"><text x="6" y="218" textLength="975" lengthAdjust="spacingAndGlyphs">' + m.cover[0].toUpperCase() + '</text><text x="6" y="458" textLength="975" lengthAdjust="spacingAndGlyphs">' + m.cover[1].toUpperCase() + '</text></svg>';
    const cover = el('div', { class: 'mag-sheet mag-cover' },
      titleWrap,
      img);
    coverThumb(m).then(u => { if (u) img.src = u; });
    const text = el('div', { class: 'mag-sheet mag-text' },
      el('div', { class: 'mag-textin' },
        el('div', { class: 'mag-ver' }, m.v),
        el('h2', {}, 'Добавлено'),
        el('ul', { class: 'mag-list' }, m.added.map(t => el('li', {}, t))),
        el('h2', {}, 'Исправлено'),
        el('ul', { class: 'mag-list' }, m.fixed.map(t => el('li', {}, t)))));
    [cover, text].forEach(sh => sh.style.setProperty('--mag1', m.c1));
    magSheets.push({ el: cover, issue: i, kind: 'cover', img }, { el: text, issue: i, kind: 'text' });
  });
}
magBuildSheets();
const mag = el('div', { id: 'mag' }, magSheets.map(sh => sh.el),
  el('button', { class: 'mag-close', 'aria-label': 'Закрыть', onclick: () => mag.classList.remove('open') }, '×'));
try { magCur = Math.max(0, Math.min(magSheets.length - 1, parseInt(localStorage.getItem('hv-mag-pos') || '0', 10) || 0)); } catch (e) {}
magSheets.forEach((sh, i) => sheetSet(sh.el, i === magCur ? 0 : 103, 0, i === magCur ? 3 : 2, false));
$('#newsBtn').onclick = () => {
  const coverIdx = magSheets[magCur].issue * 2;
  magZ = 3; magCur = coverIdx;
  magSheets.forEach((sh, i) => sheetSet(sh.el, i === coverIdx ? 0 : 103, 0, i === coverIdx ? 3 : 2, false));
  mag.classList.add('open'); icons();
  const sh = magSheets[magCur];
  coverThumb(MAG[sh.issue]).then(u => { if (u) sh.img.src = u; });
};
let magTouch = null;
mag.addEventListener('pointerdown', e => { magTouch = { x: e.clientX, y: e.clientY }; });
mag.addEventListener('pointerup', e => {
  if (!magTouch) return;
  const dx = e.clientX - magTouch.x, dy = e.clientY - magTouch.y; magTouch = null;
  if (e.target.closest && e.target.closest('button')) return;
  const cur = magSheets[magCur];
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
    if (cur.kind === 'cover' && dx < 0) magShow(magCur + 1, 'fwd');
    else if (cur.kind === 'text') magShow(magCur - 1, 'back');
    return;
  }
  if (Math.abs(dy) > 56 && Math.abs(dy) > Math.abs(dx)) { magIssue(dy < 0 ? 1 : -1); return; }
  if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && cur.kind === 'cover') magShow(magCur + 1, 'fwd');
});
mag.addEventListener('pointercancel', () => { magTouch = null; });
addEventListener('keydown', e => {
  if (!mag.classList.contains('open')) return;
  if (e.key === 'Escape') mag.classList.remove('open');
  else if (e.key === 'ArrowRight' && magSheets[magCur].kind === 'cover') magShow(magCur + 1, 'fwd');
  else if (e.key === 'ArrowLeft' && magSheets[magCur].kind === 'text') magShow(magCur - 1, 'back');
  else if (e.key === 'ArrowUp') magIssue(1);
  else if (e.key === 'ArrowDown') magIssue(-1);
});
document.body.appendChild(mag);
const TONE_HEX = { porcelain: '#f4dccf', fair: '#efc9b0', light: '#e5b999', beige: '#e0b48c', warm: '#d6a679', olive: '#c2956a', tan: '#b07f55', caramel: '#9b6a46', chestnut: '#855a3b', mocha: '#6d4a31', brown: '#5b3c28', deep: '#47301f', ebony: '#35231a' };
const tabs = [['chars', 'users', 'Модель'], ['body', 'person-standing', 'Тело'], ['face', 'smile', 'Лицо'], ['skin', 'droplets', 'Кожа'], ['hair', 'scissors', 'Волосы'], ['cloth', 'shirt', 'Одежда'], ['acc', 'gem', 'Пирсинг'], ['tat', 'pen-tool', 'Тату'], ['anim', 'activity', 'Анимации'], ['inter', 'heart-handshake', 'Взаимодействие'], ['file', 'save', 'Файл']];
let tab = 'chars'; const body = $('#body'), tabsEl = $('#tabs');
for (const [k, i, l] of tabs) tabsEl.append(el('button', { 'data-t': k, onclick: ev => { placeTabInd(true, ev.currentTarget); tab = k; render(); body.scrollTop = 0; body.classList.remove('anim'); void body.offsetWidth; body.classList.add('anim'); } }, ic(i), l));
requestAnimationFrame(() => placeTabInd(false));
function toggleTheme() { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? '' : 'dark'; try { localStorage.setItem('hv-theme', document.documentElement.dataset.theme); } catch (e) {} syncThemeIcons(); }
function syncThemeIcons() { const icn = document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'; $('#themeBtn').replaceChildren(ic(icn)); icons(); }
$('#themeBtn').onclick = toggleTheme;
syncThemeIcons();
const S = () => C().state; let _cAt = 0, _cTimer = null; const commit = () => { const now = performance.now(); if (now - _cAt >= 100) { _cAt = now; C().commit(); } else { clearTimeout(_cTimer); _cTimer = setTimeout(() => { _cAt = performance.now(); C().commit(); }, 110); } };
function slider(label, get, set, min = 0, max = 1, step = 0.01, fmt) {
  const out = el('output'), inp = el('input', { type: 'range', min, max, step }); const show = v => { out.textContent = fmt ? fmt(v) : (+v).toFixed(2); };
  inp.value = get(); show(inp.value); inp.addEventListener('input', () => { show(inp.value); set(parseFloat(inp.value)); });
  return el('div', { class: 'row' }, el('label', {}, label), inp, out);
}
const dsl = (id, label, min = -1, max = 1) => { const d = lib.catalog.details.find(x => x.id === id); return slider(label || RU[id] || (d && d.label) || id, () => S().detail[id] || 0, v => { S().detail[id] = v; commit(); }, min, max); };
const swatches = (list, isOn, pick) => { const w = el('div', { class: 'sws' }); list.forEach(([id, col, title]) => w.append(el('button', { title: title || id, style: `background:${col}`, class: isOn(id) ? 'on' : '', onclick: ev => { slideBtn(w, ev.currentTarget, 3); pick(id); } }))); return w; };
function slideBtn(c, btn, pad = 0) { c.querySelectorAll('.on').forEach(b => b.classList.remove('on')); btn.classList.add('on'); let ind = c.querySelector(':scope > .seg-ind'); if (!ind) { ind = el('span', { class: 'seg-ind' }); c.prepend(ind); } ind.style.left = (btn.offsetLeft - pad) + 'px'; ind.style.top = (btn.offsetTop - pad) + 'px'; ind.style.width = (btn.offsetWidth + pad * 2) + 'px'; ind.style.height = (btn.offsetHeight + pad * 2) + 'px'; }
function placeInds() { document.querySelectorAll('#body .seg, #body .segslide, #body .sws').forEach(c => { const btn = c.querySelector('button.on'); if (!btn) return; const pad = c.classList.contains('sws') ? 3 : 0; let ind = c.querySelector(':scope > .seg-ind'); if (!ind) { ind = el('span', { class: 'seg-ind noanim' }); c.prepend(ind); requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.remove('noanim'))); } ind.style.left = (btn.offsetLeft - pad) + 'px'; ind.style.top = (btn.offsetTop - pad) + 'px'; ind.style.width = (btn.offsetWidth + pad * 2) + 'px'; ind.style.height = (btn.offsetHeight + pad * 2) + 'px'; }); }
function placeTabInd(anim = true, btn) { const ind = $('#tabInd'); if (!ind) return; btn = btn || document.querySelector('#tabs button.on'); if (!btn) return; if (!anim) ind.classList.add('noanim'); ind.style.left = btn.offsetLeft + 'px'; ind.style.top = btn.offsetTop + 'px'; ind.style.width = btn.offsetWidth + 'px'; ind.style.height = btn.offsetHeight + 'px'; if (!anim) requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.remove('noanim'))); }
const seg = (opts, isOn, pick) => { const c = el('div', { class: 'seg' }); opts.forEach(([id, l]) => c.append(el('button', { class: 'btn' + (isOn(id) ? ' on' : ''), onclick: ev => { slideBtn(c, ev.currentTarget); pick(id); } }, l))); return c; };
const accState = new Map();
const det = (title, open, ...kids) => {
  const key = tab + '|' + title, isOpen = accState.has(key) ? accState.get(key) : !!open;
  const head = el('button', { class: 'acc-h' }, el('span', {}, title), el('span', { class: 'chev' }, ic('chevron-down')));
  const inner = el('div', { class: 'acc-in' }); kids.flat().forEach(k => k && inner.append(k));
  const d = el('div', { class: 'acc' + (isOpen ? ' open' : '') }, head, el('div', { class: 'acc-b' }, inner));
  head.onclick = () => { const o = !d.classList.contains('open'); d.classList.toggle('open', o); accState.set(key, o); };
  return d;
};
const fitOk = f => f === 'unisex' || f === 'any' || (f === 'female') === (C().state.gender < .5) || f === 'u' || f === (C().state.gender < .5 ? 'f' : 'm');
const sexTag = s => (s === 'f' ? 'Ж' : s === 'm' ? 'М' : 'общ.');

 
function presetBlock(name, kind) {
  const P = PRESETS[name], g = el('div', { class: 'grid g3' }); const d = S().detail;
  const isOn = p => { const ks = P.keys; return ks.every(k => Math.abs((d[k] || 0) - (p[2][k] || 0)) < .05); };
  P.list.forEach(p => g.append(presetCard(name, P, { id: p[0], l: p[1], d: p[2] }, P.frame, isOn(p), () => { for (const k of P.keys) d[k] = 0; Object.assign(d, p[2]); commit(); render(); })));
  return g;
}
const scaleRow = (label, key, min, max) => slider(label, () => S().limbs[key], v => C().setLimbs({ [key]: v }), min, max, .01, v => (+v).toFixed(2) + '×');

function tabChars() {
  const c = C(), s = c.state, n = [];
  n.push(el('h3', {}, ic('users', 'Персонажи')));
  n.push(el('div', { class: 'seg' }, chars.map((x, i) => el('button', { class: 'btn' + (i === cur ? ' on' : ''), onclick: ev => { slideBtn(ev.currentTarget.parentElement, ev.currentTarget); setTimeout(() => { cur = i; render(); focus('full'); }, 170); } }, ic(x.state.sex === 'f' ? 'venus' : 'mars', 'NPC ' + (i + 1))))));
  if (chars.length < 2) n.push(el('button', { class: 'btn', style: 'width:100%', onclick: async () => { const ch = await addChar(s.sex === 'm' ? 'f' : 'm', 'european', 'slim'); if (ch && chars.includes(ch)) { cur = chars.indexOf(ch); render(); focus('full'); } } }, ic('user-plus', 'Добавить второго NPC')));
  else n.push(el('button', { class: 'btn', style: 'width:100%', onclick: () => removeChar() }, ic('user-minus', 'Убрать NPC ' + (cur + 1))));
  n.push(el('h3', {}, 'Пол')); n.push(seg([['m', 'Мужчина'], ['f', 'Женщина']], id => s.sex === id, id => load(id, s.race, s.build)));
  n.push(el('h3', {}, 'Происхождение'));
  const rg = el('div', { class: 'grid g3 segslide' }); for (const k of Object.keys(HL.RACES)) rg.append(el('button', { class: 'btn' + (s.race === k ? ' on' : ''), style: 'flex-direction:column;padding:8px 4px', onclick: ev => { slideBtn(rg, ev.currentTarget); load(s.sex, k, s.build); } }, el('span', { class: 'chip', style: `background:${TONE_HEX[HL.RACES[k].tone]};width:22px;height:22px;padding:0;border-radius:50%` }), HL.RACES[k].label.replace('-американская', '')));
  n.push(rg);
  n.push(el('h3', {}, 'Комплекция')); n.push(seg(Object.entries(HL.BUILDS).map(([k, v]) => [k, v.label]), id => s.build === id, id => load(s.sex, s.race, id)));
  n.push(el('div', { class: 'grid g2', style: 'margin-top:10px' }, el('button', { class: 'btn', onclick: () => { const rs = Object.keys(HL.RACES), bs = Object.keys(HL.BUILDS); load(Math.random() < .5 ? 'm' : 'f', rs[Math.random() * rs.length | 0], bs[Math.random() * bs.length | 0]); } }, ic('dices', 'Случайный')), el('button', { class: 'btn', onclick: () => focus('full') }, ic('scan', 'Целиком'))));
  return n;
}
async function load(sex, race, build) { const c = C(), keep = c.toJSON(); const st = HL.makeState(sex, race, build, keep); if (sex !== keep.sex) { st.wear.uw = sex === 'f' ? 'uw_classic' : 'uw_trunks1'; st.wear.top = null; st.wear.bottom = null; st.hair = null; st.wear.beard = null; } await awaitB(c.loadState(st), 12000); render(); }
function removeChar() { const c = chars.splice(cur, 1)[0]; scene.remove(c.group); cur = 0; social.mode = null; layoutChars(); render(); }

function tabBody() {
  const s = S(), n = [];
  n.push(det('Общее', true, slider('Возраст', () => s.age, v => { s.age = v; commit(); }, 0, 1, .01, v => Math.round(18 + 72 * v)), slider('Рост', () => s.height, v => { s.height = v; commit(); }), slider('Вес', () => s.weight, v => { s.weight = v; commit(); }), slider('Мышечная масса', () => s.muscle, v => { s.muscle = v; commit(); }), slider('Пропорции', () => s.proportions, v => { s.proportions = v; commit(); }), slider('Пол (♀ → ♂)', () => s.gender, v => { s.gender = v; commit(); })));
  n.push(det('1 · Голова', false, scaleRow('Размер головы', 'head', .82, 1.22), dsl('headWidth'), dsl('headHeight'), dsl('headDepth')));
  n.push(det('2 · Шея', false, dsl('neckWidth'), dsl('neckLength'), scaleRow('Длина шеи (кости)', 'neckLen', .7, 1.4), scaleRow('Толщина шеи (кости)', 'neckThick', .75, 1.4), slider('Трапеции', () => s.detail.traps || 0, v => { s.detail.traps = v; commit(); }, -1, 1)));
  n.push(det('3 · Грудь', false, el('h3', {}, 'Форма'), presetBlock('bust'), slider('Размер', () => s.cupSize, v => { s.cupSize = v; commit(); }), slider('Упругость', () => s.firmness, v => { s.firmness = v; commit(); }), dsl('bustProj'), dsl('bustUpper'), dsl('bustLow'), dsl('bustSide'), dsl('pecs'), dsl('chest'), dsl('shoulders'), scaleRow('Ширина плеч (кости)', 'shoulderW', .8, 1.3)));
  n.push(det('4 · Торс', false, el('h3', {}, 'Пресс'), presetBlock('abs'), dsl('abs4', null, 0, 1), dsl('abs6', null, 0, 1), dsl('abs8', null, 0, 1), dsl('vcut'), dsl('serratus'), el('h3', {}, 'Пупок'), presetBlock('navel'), dsl('nvDepth', null, 0, 1), dsl('nvWide', null, 0, 1), dsl('nvTall', null, 0, 1), dsl('nvRing', null, 0, 1), dsl('nvOut', null, 0, 1),
    el('h3', {}, 'Корпус'), dsl('belly'), dsl('waist'), dsl('hips'), dsl('vShape'), dsl('lats'), el('h3', {}, 'Ягодицы'), presetBlock('glutes'), dsl('glutes'), dsl('buttocks')));
  n.push(det('5 · Руки', false, presetBlock('arms'), dsl('biceps'), dsl('triceps'), dsl('deltoids'), dsl('forearms'), scaleRow('Длина рук', 'armLen', .85, 1.2), scaleRow('Толщина рук', 'armThick', .75, 1.45), scaleRow('Размер кистей', 'hand', .8, 1.3)));
  n.push(det('6 · Ноги', false, presetBlock('legs'), dsl('quads'), dsl('hams'), dsl('calves'), scaleRow('Длина ног', 'legLen', .85, 1.2), scaleRow('Толщина бёдер', 'thighThick', .75, 1.4), scaleRow('Толщина голеней', 'calfThick', .75, 1.4), scaleRow('Длина стоп', 'foot', .82, 1.25), scaleRow('Ширина стоп', 'footW', .8, 1.3)));
  n.push(el('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => { C().setLimbs({ ...HL.DEFAULT_LIMBS }); render(); } }, ic('rotate-ccw', 'Сбросить пропорции костей')));
  return n;
}
function tabFace() {
  const s = S(), n = [], cat = lib.catalog;
  for (const [k, title, open] of [['faceShape', 'Форма лица', true], ['eyes', 'Глаза', false], ['nose', 'Нос', false], ['mouth', 'Губы и рот', false], ['chin', 'Подбородок и челюсть', false], ['ears', 'Уши', false]]) {
    const sl = { faceShape: ['headWidth', 'headHeight', 'headDepth', 'faceFat', 'headOval', 'headRound', 'headSquare', 'headHeart', 'foreheadHeight', 'foreheadSlope', 'cheekBones', 'cheekVolume'], eyes: ['eyeSize', 'eyeOpening', 'eyeSpacing', 'eyeHeight', 'eyeTilt', 'eyeFold', 'eyeBags', 'browHeight', 'browAngle', 'browDepth'], nose: ['noseWidth', 'noseLength', 'noseDepth', 'noseBridge', 'noseHump', 'noseTip', 'noseTipWidth', 'nostrils', 'noseFlare'], mouth: ['mouthWidth', 'mouthHeight', 'upperLip', 'lowerLip', 'cupidsBow', 'mouthCorners', 'mouthDepth', 'dimples'], chin: ['jaw', 'chinWidth', 'chinHeight', 'chinProminence', 'chinCleft'], ears: ['earSize', 'earAngle', 'earLobe', 'earPointed'] }[k];
    n.push(det(title, open, presetBlock(k), el('div', { style: 'height:6px' }), sl.map(id => dsl(id))));
  }
  const eyeCol = el('div', {}, swatches(cat.eyes.map(id => [id, cat.eyeSwatch[id] || '#654', cat.eyeLabels[id] || id]), id => s.eyes === id, id => { s.eyes = id; commit(); }));
  const brow = el('div', { class: 'grid g4' }); [{ id: null }, ...cat.eyebrows].forEach((b, i) => brow.append(el('button', { class: 'card thumb' + (s.eyebrows === b.id ? ' on' : ''), style: 'aspect-ratio:2/1', onclick: () => { s.eyebrows = b.id; commit(); render(); } }, b.id ? el('div', { style: `flex:1;background:url(${b.tex}) center/200% no-repeat` }) : el('div', { style: 'flex:1' }, '∅'), el('div', { style: 'min-height:0;padding:2px' }, b.id ? i : 'нет'))));
  const lash = el('div', { class: 'grid g4' }); [{ id: null }, ...cat.eyelashes].forEach((b, i) => lash.append(el('button', { class: 'btn sm' + (s.eyelashes === b.id ? ' on' : ''), onclick: () => { s.eyelashes = b.id; commit(); render(); } }, b.id ? 'Тип ' + i : 'Нет')));
  n.push(det('Цвет глаз, брови, ресницы', false, eyeCol, el('h3', {}, 'Брови'), brow, swatches(cat.hairColors.map(c => [c.color, c.color, c.label]), c => s.eyebrowColor === c, c => { s.eyebrowColor = c; commit(); }), el('h3', {}, 'Ресницы'), lash));
  const mg = el('div', { class: 'grid g4' }); [['neutral', 'Нейтр.'], ['smiling', 'Улыбка'], ['joy', 'Радость'], ['sad', 'Грусть'], ['angry', 'Злость'], ['surprised', 'Удивл.'], ['scared', 'Испуг'], ['thoughtful', 'Думает']].forEach(([m, l]) => mg.append(el('button', { class: 'btn sm', onclick: () => C().setMood(m, .9) }, l)));
  n.push(det('Выражение лица', false, mg));
  return n;
}
function tabSkin() {
  const s = S(), k = s.skin, n = []; const set = (key, v) => { k[key] = v; C().paintDirty = true; };
  const sk = (label, key, max = 1) => slider(label, () => k[key], v => set(key, v), 0, max);
  n.push(el('h3', {}, 'Тон кожи'), swatches(lib.catalog.tones.map(t => [t.id, TONE_HEX[t.id] || '#ccc']), id => s.tone === id, id => { s.tone = id; commit(); }), slider('Яркость', () => s.skinBright, v => { s.skinBright = v; commit(); }, .6, 1.1));
  n.push(el('h3', {}, 'Смесь происхождения')); for (const [kk, l] of [['african', 'Африканское'], ['asian', 'Азиатское'], ['caucasian', 'Европейское']]) n.push(slider(l, () => s[kk], v => { s[kk] = v; commit(); }));
  n.push(det('Веснушки и родинки', true, sk('Веснушки', 'frackles'.replace('ck', 'ck') && 'freckles'), el('div', { class: 'sws', style: 'margin:4px 0' }, ['#9a5a36', '#b8764a', '#7a4630', '#c68a5e'].map(c => el('button', { style: `background:${c}`, class: k.frecklesTone === c ? 'on' : '', onclick: ev => { slideBtn(ev.currentTarget.parentElement, ev.currentTarget, 3); set('frecklesTone', c); } }))), slider('Родинки случайно (шт.)', () => (s.moleList || []).length, v => setMoles(Math.round(v)), 0, 24, 1, v => v | 0), slider('Размер своей родинки', () => (moleSelCh === C() && moleSel >= 0 && (C().state.userMoles || [])[moleSel]) ? C().state.userMoles[moleSel].r : (k.moleSize || 1), v => { k.moleSize = v; const c = C(); if (moleSelCh === c && moleSel >= 0 && (c.state.userMoles || [])[moleSel]) c.state.userMoles[moleSel].r = v; c.paintDirty = true; }, 0.3, 3, 0.1, v => '×' + (+v).toFixed(1)), el('button', { class: 'btn' + (tool === 'mole' ? ' on' : ''), style: 'width:100%;margin-top:6px', onclick: () => setTool(tool === 'mole' ? 'orbit' : 'mole') }, ic('circle-dot', tool === 'mole' ? 'Готово — кликайте по телу' : 'Ставить родинки кликом')), el('p', { class: 'note' }, 'Своих родинок: ' + ((s.userMoles || []).length) + '. Клик по телу ставит новую, клик по своей — выбирает; тяните, чтобы двигать.'), el('div', { style: 'display:flex;gap:6px;margin-top:4px' }, el('button', { class: 'btn sm', onclick: () => { const c = C(), U = c.state.userMoles || []; if (moleSelCh === c && moleSel >= 0 && U[moleSel]) { U.splice(moleSel, 1); moleSel = -1; } else U.pop(); c.paintDirty = true; render(); } }, ic('undo-2', 'Убрать последнюю')), el('button', { class: 'btn sm', onclick: () => { const c = C(); c.state.userMoles = []; moleSel = -1; moleSelCh = null; c.paintDirty = true; render(); } }, ic('trash-2', 'Очистить свои')))));
  n.push(det('Румянец', true, sk('Щёки', 'blushCheeks'), sk('Нос и уши', 'blushNose'), sk('Тело: ягодицы, живот, колени, ступни', 'blushBody'), swatches([['#e0606a', '#e0606a'], ['#d9737a', '#d9737a'], ['#c9505a', '#c9505a'], ['#e89a8a', '#e89a8a'], ['#a8455a', '#a8455a']], c => k.blushColor === c, c => set('blushColor', c))));
  n.push(det('Пот, щетина, волосы на теле', false, sk('Пот / блеск', 'sweat'), sk('Щетина', 'stubble'), sk('Волосы на теле', 'bodyHair'), swatches([['#2a1c14', '#2a1c14'], ['#5a3a22', '#5a3a22'], ['#0f0b09', '#0f0b09'], ['#8a6a44', '#8a6a44'], ['#8a8680', '#8a8680']], c => k.hairTone === c, c => set('hairTone', c))));
  n.push(det('Макияж', false, sk('Помада', 'lips'), swatches([['#b0384a', '#b0384a'], ['#7c1f2c', '#7c1f2c'], ['#d9737a', '#d9737a'], ['#c0602c', '#c0602c'], ['#4a1a2a', '#4a1a2a'], ['#d49a9a', '#d49a9a']], c => k.lipColor === c, c => set('lipColor', c)), sk('Тени', 'eyeshadow'), swatches([['#7a4a6a', '#7a4a6a'], ['#3a4a7a', '#3a4a7a'], ['#8a6a44', '#8a6a44'], ['#2a2a2e', '#2a2a2e'], ['#5a8a7a', '#5a8a7a']], c => k.eyeshadowColor === c, c => set('eyeshadowColor', c))));
  return n;
}
function setMoles(n) { const c = C(), L = c.state.moleList || (c.state.moleList = []); let seed = 12345 + (c.state.age * 1000 | 0); const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; while (L.length > n) L.pop(); const g = c.avatar.body.geometry.attributes.position, mh = c.avatar.mh; let guard = 0; while (L.length < n && ++guard <= 10000) { const gi = Math.floor(rnd() * g.count), y = g.getY(gi); if (y < c.height * .08 || y > c.height * .98) continue; L.push({ i: mh[gi], r: .7 + rnd() * .8 }); } c.paintDirty = true; }

function hairRow(list, cur_, pick) { const g = el('div', { class: 'grid g3' }); list.forEach(h => g.append(el('button', { class: 'card thumb' + (cur_ === h.id ? ' on' : ''), onclick: () => pick(h.id) }, h.preview ? el('img', { src: h.preview, loading: 'lazy', alt: h.label }) : el('div', { class: 'ph' }, '·'), el('div', {}, h.label)))); return g; }
function tabHair() {
  const s = S(), n = [], cat = lib.catalog;
  n.push(el('div', { class: 'grid g2' }, el('button', { class: 'btn' + (!s.hair && !s.wear.hair2 ? ' on' : ''), onclick: () => { s.hair = null; s.wear.hair2 = null; commit(); render(); } }, ic('circle', 'Лысый')), el('button', { class: 'btn', onclick: () => focus('face') }, ic('scan-face', 'Голова'))));
  n.push(el('h3', {}, 'Цвет волос'), swatches(cat.hairColors.map(c => [c.color, c.color, c.label]), c => s.hairColor === c, c => { s.hairColor = c; s.eyebrowColor = c; s.skin.hairTone = c; commit(); }));
  n.push(el('div', { class: 'row' }, el('label', {}, 'Свой цвет'), el('input', { type: 'color', value: s.hairColor, style: 'flex:1;height:28px;background:none;border:0', oninput: e => { s.hairColor = e.target.value; commit(); } })));
  const fem = s.gender < .5;
  const sec = (t, f, open, sx2) => { const l = cat.hair.filter(h => f(h.fit)); const pk = sx2 ? lib.items('hair', 'any').filter(i => i.sex === sx2 || i.sex === 'u') : []; if (!l.length && !pk.length) return; const kids = []; if (l.length) kids.push(hairRow(l, s.wear.hair2 ? '' : s.hair, id => { s.hair = id; s.wear.hair2 = null; s.clothes.headwear = null; commit(); render(); })); if (pk.length) { const g = el('div', { class: 'grid g3' }); pk.forEach(i => g.append(thumbEl(i, s.wear.hair2 === i.id, () => { s.wear.hair2 = i.id; s.hair = null; s.clothes.headwear = null; commit(); render(); }, i.sex === 'u' ? sx2 : i.sex))); kids.push(g); } n.push(det(t + ' · ' + (l.length + pk.length), open, ...kids)); };
  sec(fem ? 'Женские' : 'Мужские', f => f === (fem ? 'female' : 'male'), true, fem ? 'f' : 'm'); sec('Общие', f => f === 'unisex', true, null); sec(fem ? 'Мужские' : 'Женские', f => f === (fem ? 'male' : 'female'), false, fem ? 'm' : 'f');
  const bi = lib.items('beard', 'any'); n.push(el('h3', {}, 'Борода и усы'));
  const g = el('div', { class: 'grid g3' }); g.append(el('button', { class: 'card thumb' + (!s.wear.beard ? ' on' : ''), onclick: () => { s.wear.beard = null; commit(); render(); } }, el('div', { class: 'ph' }, '∅'), el('div', {}, 'Нет'))); bi.forEach(b => g.append(thumbEl(b, s.wear.beard === b.id, () => { s.wear.beard = b.id; commit(); render(); }, 'm'))); n.push(g);
  n.push(el('h3', {}, 'Цвет бороды'), swatches(cat.hairColors.map(c => [c.color, c.color, c.label]), c => s.wearColor.beard === c, c => { s.wearColor.beard = c; commit(); }));
  n.push(el('p', { class: 'note' }, 'Щетина рисуется на коже (вкладка «Кожа»). Волосы реагируют на движение головы и ветер.'));
  return n;
}
function packGrid(cat, slot, title, sexForThumb, none = 'Нет') {
  const s = S(), items = lib.items(cat, 'any'), out = []; if (!items.length) return out;
  out.push(el('h3', {}, title)); const g = el('div', { class: 'grid g3' }); g.append(el('button', { class: 'card thumb' + (!s.wear[slot] ? ' on' : ''), onclick: () => { s.wear[slot] = null; commit(); render(); } }, el('div', { class: 'ph' }, '∅'), el('div', {}, none)));
  const sx = C().state.gender < .5 ? 'f' : 'm'; const ord = items.filter(i => i.sex === sx || i.sex === 'u').concat(items.filter(i => !(i.sex === sx || i.sex === 'u')));
  ord.forEach(i => g.append(thumbEl(i, s.wear[slot] === i.id, () => { s.wear[slot] = i.id; if (slot === 'top' || slot === 'bottom') s.clothes.outfit = null; if (slot === 'gloves') s.clothes.gloves = null; if (slot === 'shoes2') s.clothes.shoes = null; if (slot === 'hat2') s.clothes.hat = null; commit(); render(); }, i.sex === 'u' ? sx : i.sex))); out.push(g);
  const it = lib.pack.items.get(s.wear[slot]); if (it && (it.tint || slot === 'gloves' || slot === 'shoes2' || slot === 'top' || slot === 'bottom')) out.push(swatches(['#f1ede8', '#141416', '#7c2945', '#1f3a5f', '#b56f7b', '#6b6a3a', '#c0602c', '#3a3c42', '#8a1c2a', '#2c6a4a'].map(c => [c, c]), c => s.wearColor[slot] === c, c => { s.wearColor[slot] = c; commit(); }));
  return out;
}
const ERA = { ot_monk: 'old', ot_monk_hood: 'old', dr_kimono: 'old', tp_viking_tunic: 'old', tp_bodice: 'old', bt_skirt_long: 'old', bt_skirt_tier: 'old', gown01: 'old', toigo_bodice_dress_with_lace_ruffle_skirt: 'old', toigo_camisole_dress_with_full_skirt: 'old', toigo_dress_with_tiered_skirt: 'old', toigo_strapless_ruffle_top_dress: 'old', toigo_keyhole_neck_dress: 'old', dr_flapper: 'retro', tp_tucked: 'retro', bt_wool: 'retro', bt_harem: 'retro', bt_skirt_lace: 'retro', toigo_shift_dress: 'retro', toigo_halter_dress_knee_length: 'retro', tp_cami: 'trend', tp_halter: 'trend', bt_skirt_mini: 'trend', ot_sequin: 'trend' };
function tabCloth() {
  const s = S(), cat = lib.catalog, n = [], fem = s.gender < .5, sx = fem ? 'f' : 'm';
  const ownP = i => i.sex === 'u' || i.sex === sx;
  const eraOf = id => ERA[id] || 'modern';
  const heads = [['old', 'Былые эпохи'], ['retro', 'Уже немодно'], ['modern', 'В самый раз'], ['trend', 'Писк моды']];
  const SWC = ['#f1ede8', '#141416', '#7c2945', '#1f3a5f', '#b56f7b', '#6b6a3a', '#c0602c', '#3a3c42', '#8a1c2a', '#2c6a4a'];
  const pg = (items, slot, none) => { const out = []; if (!items.length) return out; const g = el('div', { class: 'grid g3' }); g.append(el('button', { class: 'card thumb' + (!s.wear[slot] ? ' on' : ''), onclick: () => { s.wear[slot] = null; commit(); render(); } }, el('div', { class: 'ph' }, '∅'), el('div', {}, none))); items.forEach(i => g.append(thumbEl(i, s.wear[slot] === i.id, () => { s.wear[slot] = i.id; if (slot === 'top' || slot === 'bottom') s.clothes.outfit = null; if (slot === 'gloves') s.clothes.gloves = null; if (slot === 'shoes2') s.clothes.shoes = null; if (slot === 'hat2') s.clothes.hat = null; commit(); render(); }, i.sex === 'u' ? sx : i.sex))); out.push(g); const it = lib.pack.items.get(s.wear[slot]); if (it && (it.tint || slot === 'gloves' || slot === 'shoes2' || slot === 'top' || slot === 'bottom')) out.push(swatches(SWC.map(c => [c, c]), c => s.wearColor[slot] === c, c => { s.wearColor[slot] = c; commit(); })); return out; };
  const hfGrid = (items, slot, none) => { const out = []; if (!items.length) return out; const g = el('div', { class: 'grid g3' }); g.append(el('button', { class: 'card thumb' + (!s.clothes[slot] ? ' on' : ''), onclick: () => { s.clothes[slot] = null; commit(); render(); } }, el('div', { class: 'ph' }, '∅'), el('div', {}, none))); items.forEach(c => g.append(el('button', { class: 'card thumb' + (s.clothes[slot] === c.id ? ' on' : ''), onclick: () => { s.clothes[slot] = c.id; if (slot === 'outfit') { s.wear.top = null; s.wear.bottom = null; } if (slot === 'headwear') s.hair = null; if (slot === 'shoes') s.wear.shoes2 = null; if (slot === 'hat') s.wear.hat2 = null; commit(); render(); } }, c.preview ? el('img', { src: c.preview, loading: 'lazy' }) : el('div', { class: 'ph' }), el('div', {}, c.label)))); out.push(g); const sel = items.find(c => c.id === s.clothes[slot]); if (sel && sel.tintable) out.push(swatches(cat.garmentColors.map(c => [c.color, c.color, c.label]), c => s.garmentColors[slot] === c, c => { s.garmentColors[slot] = c; commit(); })); return out; };
  const eraPack = (catName, slot, none) => heads.flatMap(([e, t]) => { const items = lib.items(catName, 'any').filter(i => ownP(i) && eraOf(i.id) === e); return items.length ? [el('h3', {}, t), ...pg(items, slot, none)] : []; });
  const topTypes = [[/sweater|hoodie|fisherman/, 'Свитеры и худи'], [/jacket|bomber|blazer/, 'Куртки и бомберы'], [/coat|cloak|cape|labcoat|lab_coat/, 'Халаты, пальто и плащи'], [/t-?shirt|tee|tank|tube|cami|halter|bodice|bra|футболк/, 'Футболки и майки'], [/polo|shirt/, 'Рубашки и поло'], [/./, 'Прочий верх']];
  const botTypes = [[/jeans|denim/, 'Джинсы'], [/shorts/, 'Шорты'], [/skirt/, 'Юбки'], [/pants|trousers|cargo|leggings|football/, 'Брюки и штаны'], [/./, 'Прочий низ']];
  const outTypes = [[/swim/, 'Купальники'], [/dress|gown|abaya|jalabiya|kimono|flapper|sequin|bodikon|платье/, 'Платья'], [/suit|jacket|tie|bowtie/, 'Костюмы и пиджаки'], [/./, 'Прочие наряды']];
  const typeHf = (slot, types, suf = '') => { const used = new Set(); return types.flatMap(([re, t]) => { const items = cat.clothes.filter(c => c.slot === slot && fitOk(c.fit) && !used.has(c.id) && re.test((c.id + ' ' + (c.label || '')).toLowerCase())); items.forEach(c => used.add(c.id)); return items.length ? [el('h3', {}, t + suf), ...hfGrid(items, slot, 'Нет')] : []; }); };
  const typePack = (catName, slot, types) => { const used = new Set(); return types.flatMap(([re, t]) => { const items = lib.items(catName, 'any').filter(i => ownP(i) && !used.has(i.id) && re.test((i.id + ' ' + (i.parts[0] ? i.parts[0].name : '') + ' ' + (i.label || '')).toLowerCase())); items.forEach(i => used.add(i.id)); return items.length ? [el('h3', {}, t), ...pg(items, slot, 'Нет')] : []; }); };
  const eraHf = slot => heads.flatMap(([e, t]) => { const items = cat.clothes.filter(c => c.slot === slot && fitOk(c.fit) && eraOf(c.id) === e); return items.length ? [el('h3', {}, t), ...hfGrid(items, slot, 'Нет')] : []; });
  const hfSec = (slot, none) => { const items = cat.clothes.filter(c => c.slot === slot && fitOk(c.fit)); return items.length ? hfGrid(items, slot, none) : []; };
  n.push(det('Бельё', true, el('h3', {}, 'Нижнее бельё'), ...pg(lib.items('uw', 'any').filter(i => i.sex === sx), 'uw', 'Без белья'), el('h3', {}, 'Носки и чулки'), ...pg(lib.items('legwear', 'any').filter(ownP), 'legwear', 'Нет')));
  n.push(det('Верх', true, ...typePack('top', 'top', topTypes)));
  n.push(det('Низ', true, ...typePack('bottom', 'bottom', botTypes)));
  n.push(det('Наряды', false, ...typePack('outfit', 'top', outTypes), ...typeHf('outfit', outTypes, ' · классика')));
  n.push(det('Обувь', false, el('h3', {}, 'Обувь'), ...hfSec('shoes', 'Босиком'), ...pg(lib.items('shoes', 'any').filter(ownP), 'shoes2', 'Босиком')));
  n.push(det('Аксессуары', false, el('h3', {}, 'Перчатки'), ...pg(lib.items('gloves', 'any').filter(ownP), 'gloves', 'Нет'), el('h3', {}, 'Очки'), ...pg(lib.items('glasses', 'any').filter(ownP), 'glasses', 'Нет'), el('h3', {}, 'Шапки'), ...pg(lib.items('hat', 'any').filter(ownP), 'hat2', 'Без шапки'), ...hfSec('hat', 'Без шляпы'), el('h3', {}, 'Платки / хиджаб'), ...hfSec('headwear', 'Нет')));
  return n;
}
const METALS = [['gold', '#e6b94a'], ['silver', '#dadde2'], ['rose', '#e0a090'], ['black', '#1b1b20'], ['steel', '#bfc3c9']];
const PIERC = [['nostril', 'Нос (крыло)', 'circle-dot'], ['septum', 'Септум', 'circle'], ['brow', 'Бровь', 'minus'], ['lip', 'Губа (кольцо)', 'circle'], ['labret', 'Лабрет', 'dot'], ['monroe', 'Монро', 'dot'], ['ear_lobe', 'Мочка', 'circle-dot'], ['ear_helix', 'Хеликс', 'circle'], ['ear_tragus', 'Трагус', 'dot'], ['ear_industrial', 'Индастриал', 'minus'], ['nipple', 'Соски', 'circle-dot'], ['navel', 'Пупок', 'gem']];
const JEWEL = [['necklace', 'Цепочка', 'link'], ['choker', 'Чокер', 'circle'], ['pendant', 'Подвеска', 'gem'], ['long', 'Длинная цепь', 'link-2'], ['bracelet', 'Браслет', 'circle'], ['bangles', 'Браслеты', 'circle'], ['watch', 'Часы', 'watch'], ['armband', 'Повязка на плечо', 'circle'], ['ring', 'Кольцо', 'circle'], ['anklet', 'Ножной браслет', 'circle'], ['thighband', 'На бедро', 'circle'], ['bellychain', 'Цепь на талию', 'link'], ['crown', 'Корона', 'crown'], ['headband', 'Обруч', 'circle']];
let accSel = { metal: 'silver', size: 1, side: 'L', style: 'stud', gem: null };
function tabAcc() {
  const s = S(), n = [];
  n.push(el('h3', {}, 'Металл и параметры'), swatches(METALS.map(([id, c]) => [id, c, id]), id => accSel.metal === id, id => { accSel.metal = id; }), seg([['L', 'Левая'], ['R', 'Правая']], id => accSel.side === id, id => { accSel.side = id; }), seg([['stud', 'Штифт'], ['ring', 'Кольцо'], ['hoop', 'Серьга-кольцо'], ['drop', 'Серьга-капля']], id => accSel.style === id, id => { accSel.style = id; }), slider('Размер', () => accSel.size, v => { accSel.size = v; }, .6, 1.8));
  n.push(el('h3', {}, 'Пирсинг (меши, по замеру тела)')); const g = el('div', { class: 'grid g3' });
  PIERC.forEach(([t, l, i]) => g.append(el('button', { class: 'card', style: 'text-align:center;padding:10px 4px', onclick: () => { s.piercings.push({ type: t, ...accSel, gem: t === 'navel' ? 0xff3b6b : null }); C()._buildAccessories(); C().avatar.body.updateMatrixWorld(true); render(); } }, ic(i), el('div', { style: 'font-size:10.5px;margin-top:3px' }, l)))); n.push(g);
  n.push(el('h3', {}, 'Украшения')); const g2 = el('div', { class: 'grid g3' });
  JEWEL.forEach(([t, l, i]) => g2.append(el('button', { class: 'card', style: 'text-align:center;padding:10px 4px', onclick: () => { s.jewelry.push({ type: t, metal: accSel.metal, side: accSel.side, size: accSel.size, finger: 'Ring' }); C()._buildAccessories(); render(); } }, ic(i), el('div', { style: 'font-size:10.5px;margin-top:3px' }, l)))); n.push(g2);
  const all = [...s.piercings.map((p, i) => ['piercings', i, PIERC.find(x => x[0] === p.type)[1] + ' · ' + p.metal + (p.side ? ' ' + p.side : '')]), ...s.jewelry.map((p, i) => ['jewelry', i, JEWEL.find(x => x[0] === p.type)[1] + ' · ' + p.metal + ' ' + p.side])];
  if (all.length) { n.push(el('h3', {}, 'Надето')); const w = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' }); all.forEach(([k, i, l]) => w.append(el('span', { class: 'chip' }, l, el('button', { class: 'btn sm', style: 'padding:2px 5px', onclick: () => { s[k].splice(i, 1); C()._buildAccessories(); render(); } }, '✕')))); n.push(w, el('button', { class: 'btn sm', style: 'margin-top:6px', onclick: () => { s.piercings = []; s.jewelry = []; C()._buildAccessories(); render(); } }, 'Снять всё')); }
  n.push(...packGrid('nails', 'nails', 'Ногти (меши)', null, 'Без ногтей')); n.push(...packGrid('toenails', 'toenails', 'Ногти на ногах', null, 'Нет'));
  n.push(el('h3', {}, 'Лак'), swatches(['#b0203a', '#e8c4c8', '#141416', '#f1ede8', '#3a4a8a', '#2c6a4a', '#8a4ab0', '#d4a020'].map(c => [c, c]), c => s.nailColor === c, c => { s.nailColor = c; s.toeColor = c; commit(); }));
  return n;
}
let tatSel = null, tatPending = null, moleSel = -1, moleSelCh = null;
function tabTat() {
  const s = S(), n = [];
  const g = el('div', { class: 'grid g4' }); Object.keys(TATS).forEach(id => { const cv = tatCanvas(id, 140, '#8f8f96'); cv.style.cssText = 'width:100%;aspect-ratio:1;display:block'; g.append(el('button', { class: 'card', style: 'padding:3px', title: TAT_LABEL[id], onclick: () => { tatPending = id; setTool('tattoo'); render(); } }, cv)); }); n.push(g);
  if (tatPending) n.push(el('div', { class: 'chip', style: 'margin-top:8px;background:rgba(232,180,143,.2)' }, ic('mouse-pointer-click', 'Коснитесь тела: ' + TAT_LABEL[tatPending])));
  if (s.tattoos.length) { n.push(el('h3', {}, 'На теле')); const w = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' }); s.tattoos.forEach((t, i) => w.append(el('button', { class: 'btn sm' + (tatSel === i ? ' on' : ''), onclick: () => { tatSel = i; setTool('tattoo'); render(); } }, TAT_LABEL[t.id]))); n.push(w);
    const t = s.tattoos[tatSel]; if (t) { n.push(slider('Размер', () => t.size || .08, v => { t.size = v; C().paintDirty = true; }, .02, .3), slider('Поворот', () => t.rot || 0, v => { t.rot = v; C().paintDirty = true; }, -3.14, 3.14), slider('Прозрачность', () => t.alpha === undefined ? .92 : t.alpha, v => { t.alpha = v; C().paintDirty = true; }, .1, 1), el('div', { class: 'grid g2', style: 'margin-top:6px' }, el('button', { class: 'btn', onclick: () => { t.flip = !t.flip; C().paintDirty = true; } }, ic('flip-horizontal', 'Зеркало')), el('button', { class: 'btn', onclick: () => { s.tattoos.splice(tatSel, 1); tatSel = null; C().paintDirty = true; render(); } }, ic('trash-2', 'Удалить'))), swatches(['#1b1a24', '#2a1a3a', '#3a1a1a', '#1a2a3a', '#2a3a1a', '#5a2a3a'].map(c => [c, c]), c => (t.color || '#1b1a24') === c, c => { t.color = c; C().paintDirty = true; })); } }
  return n;
}
 
function tabAnim() {
  const c = C(), n = [], sx = sexOf(c) === 'f' ? 'f' : 'm';
  n.push(slider('Скорость', () => c.speed, v => { c.speed = v; }, .4, 1.8, .01, v => (+v).toFixed(2) + '×'));
  for (const [grp, d] of Object.entries(ANIM)) { const g = el('div', { class: 'grid g3' }); d[sx].forEach(([nm, l]) => g.append(el('button', { class: 'btn sm' + (c.animName === nm && c.mode === 'clip' ? ' on' : ''), onclick: async () => { await playByName(c, nm); render(); } }, l))); n.push(det(grp, grp === 'Idle', g)); }
  for (const [t, list] of POSES) { const g = el('div', { class: 'grid g2' }); list.forEach(([id, l, i]) => g.append(el('button', { class: 'btn sm' + (c.mode === id ? ' on' : ''), onclick: () => { c.animName = id; c.setAnimation(id, { force: true }); render(); } }, ic(i, l)))); g.append(el('button', { class: 'btn sm' + (c.mode === 'base' ? ' on' : ''), onclick: () => { c.setAnimation('base'); render(); } }, ic('rotate-ccw', 'Базовая поза'))); n.push(det(t, false, g)); }
  const ph = S().phys;
  n.push(det('Физика', false, slider('Волосы', () => ph.hair, v => { ph.hair = v; }, 0, 2.5), slider('Ткань', () => ph.cloth, v => { ph.cloth = v; }, 0, 2.5), slider('Тело (грудь, живот, мышцы)', () => ph.body, v => { ph.body = v; }, 0, 3), slider('Ветер', () => ph.wind, v => { ph.wind = v; }, 0, 2)));
  return n;
}
 
function tabInter() {
  const n = [];
  if (chars.length < 2) { n.push(el('button', { class: 'btn pri', style: 'width:100%', onclick: async () => { const ch = await addChar(S().sex === 'm' ? 'f' : 'm', 'european', 'slim'); if (ch && chars.includes(ch)) { cur = chars.indexOf(ch); render(); focus('full'); } } }, ic('user-plus', 'Добавить второго NPC'))); return n; }
  n.push(slider('Отношения', () => social.rel, v => { social.rel = v; }, -1, 1, .01, v => v < -.3 ? 'враги' : v > .3 ? 'любовь' : 'нейтр.'));
  const g = el('div', { class: 'grid g2', style: 'margin-top:8px' }); ACTS.forEach(([id, l, i]) => g.append(el('button', { class: 'btn' + (social.mode === id ? ' on' : ''), onclick: () => { startSocial(id); render(); } }, ic(i, l)))); n.push(g);
  n.push(el('div', { class: 'grid g2', style: 'margin-top:8px' }, el('button', { class: 'btn' + (social.auto ? ' on' : ''), onclick: () => { social.auto = !social.auto; if (social.auto) social.timer = 0; render(); } }, ic('brain', 'Авто')), el('button', { class: 'btn', onclick: () => { stopSocial(); render(); } }, ic('square', 'Стоп'))));
  return n;
}
let tool = 'orbit';
function setTool(t) { tool = social.tool = t; document.querySelectorAll('#viewBar button[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); canvas.style.cursor = t === 'orbit' ? '' : t === 'hit' ? 'crosshair' : t === 'tattoo' || t === 'mole' ? 'copy' : 'grab'; const hint = $('#hint'); hint.style.display = t === 'mole' ? 'block' : 'none'; if (t === 'mole') hint.textContent = 'Клик по телу — новая родинка, по своей — выбрать'; if (tab === 'inter' || tab === 'tat' || tab === 'skin') render(); }
function download(blob, name) { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function libraryBundleText() { return await (await fetch(new URL('../human-library.js', import.meta.url))).text(); }
async function pageHtml() { const r = await fetch(location.href); return await r.text(); }
function tabFile() {
  const n = [], c = C();
  n.push(el('h3', {}, 'Файлы'), el('div', { class: 'grid' },
    el('button', { class: 'btn pri', onclick: async e => { const b = e.currentTarget; try { download(new Blob([await pageHtml()], { type: 'text/html' }), 'PIBS.html'); } catch (er) { alert('Откройте страницу по http(s) или сохраните через Ctrl+S'); } } }, ic('download', 'Скачать весь HTML (одним файлом)')),
    el('button', { class: 'btn', onclick: async e => { try { await navigator.clipboard.writeText(await pageHtml()); e.currentTarget.textContent = 'Скопировано в буфер'; } catch (er) { const ta = $('#codeBox'); ta.style.display = 'block'; pageHtml().then(t => { ta.value = t; ta.select(); }); } } }, ic('copy', 'Скопировать код HTML текстом')),
    el('button', { class: 'btn', onclick: async () => download(new Blob([await libraryBundleText()], { type: 'text/javascript' }), 'human-library.js') }, ic('file-code', 'Библиотека human-library.js')),
    el('button', { class: 'btn', onclick: async e => { const b = e.currentTarget; b.textContent = 'Экспорт…'; try { download(await exportGLB(c), 'character.glb'); } catch (er) { console.error(er); alert('Ошибка экспорта: ' + er.message); } b.textContent = 'GLB: тело + одежда + риг'; } }, ic('box', 'GLB: тело + одежда + риг')),
    el('button', { class: 'btn', onclick: () => download(new Blob([JSON.stringify(c.toJSON(), null, 2)], { type: 'application/json' }), 'character.json') }, ic('save', 'Сохранить настройки (.json)')),
    el('label', { class: 'btn', style: 'cursor:pointer' }, ic('upload', 'Загрузить настройки'), el('input', { type: 'file', accept: '.json', style: 'display:none', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { await c.fromJSON(JSON.parse(await f.text())); render(); } catch (er) { alert('Неверный файл'); } } }))));
  n.push(el('textarea', { id: 'codeBox', style: 'display:none;margin-top:8px', readonly: '' }));
  const cr = new Set(); lib.pack.list.forEach(i => i.parts.forEach(p => cr.add((p.author || '?') + ' — ' + (p.license || '').replace(/\(.*\)/, '').trim()))); 
  n.push(el('h3', {}, 'Источники'), el('p', { class: 'note', html: 'Тело и риг — <b>MakeHuman / MPFB2</b> (CC0), <b>humanforge</b> (MIT). Меши — MakeHuman community (<b>CC0 / CC-BY</b>). Анимации — <b>Ready Player Me</b>. Иконки — <b>Lucide</b>.' }));
  return n;
}
async function exportGLB(c) { const { GLTFExporter } = await IMP('three/addons/exporters/GLTFExporter.js'); const prev = c.mode; c.setAnimation('base'); c.blend = 1; for (let i = 0; i < 3; i++) c.update(.016); const buf = await new GLTFExporter().parseAsync(c.group, { binary: true, onlyVisible: true, maxTextureSize: 2048 }); c.setAnimation(prev); return new Blob([buf], { type: 'model/gltf-binary' }); }
function render() {
  [...tabsEl.children].forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const fn = { chars: tabChars, body: tabBody, face: tabFace, skin: tabSkin, hair: tabHair, cloth: tabCloth, acc: tabAcc, tat: tabTat, anim: tabAnim, inter: tabInter, file: tabFile }[tab];
  const sc = body.scrollTop; body.replaceChildren(...fn()); body.scrollTop = sc; icons(); placeInds();
}
render(); icons();

 
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let drag = null;
function targets(bodyOnly) { const out = []; for (const c of chars) { out.push(c.avatar.body); if (!bodyOnly) for (const [k, r] of c.avatar.proxies) if (r.mesh && r.mesh.visible && /clothes|hair/.test(r.mesh.name) && r.mesh.isSkinnedMesh) out.push(r.mesh); } return out; }
function ownerOf(o) { while (o) { const c = chars.find(x => x.group === o); if (c) return c; o = o.parent; } return null; }
function pick(ev, bodyOnly) { const r = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(targets(bodyOnly), false); return h[0] || null; }
canvas.addEventListener('pointerdown', ev => {
  if (tool === 'orbit' || ev.button !== 0) return;
  const h = pick(ev, tool === 'tattoo' || tool === 'mole'); if (!h) return; const ch = ownerOf(h.object); if (!ch) return;
  const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new V3(0, 0, 1);
  controls.enabled = false; canvas.setPointerCapture(ev.pointerId);
  if (tool === 'hit') { ch.hit(h.point, n, 1 + (ev.pressure > .6 ? .4 : 0)); drag = { kind: 'hit' }; }
  else if (tool === 'touch') { const g = ch.grabStart({ point: h.point, face: h.face }); const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V3()).negate(), h.point); drag = { kind: 'touch', ch, plane }; }
  else if (tool === 'tattoo') {
    if (h.object !== ch.avatar.body) return; cur = chars.indexOf(ch); const a = ch.tattooAnchorFromHit(h); if (!a) return;
    if (tatPending) { ch.state.tattoos.push({ id: tatPending, tri: a.tri, bary: a.bary, size: .08, rot: 0, alpha: .92 }); tatSel = ch.state.tattoos.length - 1; tatPending = null; render(); }
    else if (tatSel !== null && ch.state.tattoos[tatSel]) Object.assign(ch.state.tattoos[tatSel], a);
    ch.paintDirty = true; drag = { kind: 'tattoo', ch };
  }
  else if (tool === 'mole') {
    if (h.object !== ch.avatar.body) return; cur = chars.indexOf(ch);
    const UM = ch.state.userMoles || (ch.state.userMoles = []), rect = canvas.getBoundingClientRect();
    let found = -1;
    UM.forEach((m, i) => { const w = ch.userMoleWorld(m).project(camera); if (w.z < 1 && Math.hypot((w.x * .5 + .5) * rect.width + rect.left - ev.clientX, (-w.y * .5 + .5) * rect.height + rect.top - ev.clientY) < 26) found = i; });
    if (found >= 0) moleSel = found;
    else { const a = ch.tattooAnchorFromHit(h); if (!a) { controls.enabled = true; return; } UM.push({ tri: a.tri, bary: a.bary, r: ch.state.skin.moleSize || 1 }); moleSel = UM.length - 1; }
    moleSelCh = ch; ch.paintDirty = true; drag = { kind: 'mole', ch }; if (tab === 'skin') render();
  }
});
canvas.addEventListener('pointermove', ev => {
  if (!drag) return; const r = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  if (drag.kind === 'touch') { const p = new V3(); if (ray.ray.intersectPlane(drag.plane, p)) drag.ch.grabMove(p); }
  else if (drag.kind === 'tattoo') { const h = pick(ev, true); if (h && h.object === drag.ch.avatar.body && tatSel !== null) { const a = drag.ch.tattooAnchorFromHit(h); if (a) { Object.assign(drag.ch.state.tattoos[tatSel], a); drag.ch.paintDirty = true; } } }
  else if (drag.kind === 'mole') { const h = pick(ev, true); if (h && h.object === drag.ch.avatar.body && moleSelCh === drag.ch && moleSel >= 0 && (drag.ch.state.userMoles || [])[moleSel]) { const a = drag.ch.tattooAnchorFromHit(h); if (a) { Object.assign(drag.ch.state.userMoles[moleSel], a); drag.ch.paintDirty = true; } } }
});
const endDrag = () => { if (!drag) return; if (drag.kind === 'touch') drag.ch.grabEnd(); drag = null; controls.enabled = true; };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

 
const yawTo = (ch, dir) => Math.atan2(dir.x * ch.F, dir.z * ch.F);
function placePair(A, B, d, dt, offB = 0) {
  const mid = new V3((A.group.position.x + B.group.position.x) / 2, 0, (A.group.position.z + B.group.position.z) / 2); mid.x = clamp(mid.x, -.6, .6); mid.z = clamp(mid.z, -.4, .4);
  const ta = new V3(mid.x - d / 2, 0, mid.z), tb = new V3(mid.x + d / 2, 0, mid.z + offB), k = 1 - Math.exp(-dt * 2.2);
  for (const [c, t, dirv] of [[A, ta, new V3(1, 0, 0)], [B, tb, new V3(-1, 0, 0)]]) { if (c.react.state !== 'none' && c.react.state !== 'flinch') continue; c.group.position.lerp(t, k); const q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yawTo(c, dirv)); c.group.quaternion.slerp(q, k); }
}
function startSocial(m) {
  if (chars.length < 2) return; const [A, B] = chars; social.mode = m; social.t = 0; social.turn = 0; for (const c of chars) { c.clearIK(); }
  const idle = c => playByName(c, defaultIdle(c));
  if (m === 'dance') { const nm = sexOf(A) === 'f' ? 'F_Dances_001' : 'M_Dances_001'; playByName(A, nm); playByName(B, sexOf(B) === 'f' ? 'F_Dances_001' : 'M_Dances_001'); }
  else if (m === 'fight') { for (const c of chars) { c.animName = 'boxing'; c.setAnimation('boxing', { force: true }); c.fightHealth = 1; c.nextPunch = 1 + Math.random(); } B._time += .8; }
  else { idle(A); idle(B); }
  if (m === 'talk') playByName(A, sexOf(A) === 'f' ? 'F_Talking_Variations_001' : 'M_Talking_Variations_001');
}
function stopSocial() { social.mode = null; social.auto = false; for (const c of chars) { c.clearIK(); playByName(c, defaultIdle(c)); } layoutChars(); }
const wpt = (c, k, off) => { const p = c.bonePos(k); if (off) p.add(off); return p; };
function stepSocial(dt) {
  if (chars.length < 2) return; const [A, B] = chars; const m = social.mode;
  if (social.auto) { social.timer -= dt; if (social.timer <= 0) { const r = social.rel, pool = r < -.3 ? ['fight'] : r > .35 ? ['hug', 'kiss', 'hands', 'belly', 'massage', 'dance', 'talk'] : ['talk', 'dance', 'talk', 'hands']; startSocial(pool[Math.random() * pool.length | 0]); social.timer = 9 + Math.random() * 6; if (tab === 'inter') render(); } }
  if (!m) return; social.t += dt; const t = social.t, ik = (c, k, e) => { c.ctrl.ik[k] = e; };
  const dirAB = () => B.group.position.clone().sub(A.group.position).setY(0).normalize();
  if (m === 'talk') { placePair(A, B, 1.0, dt); if (t > 5 + (social.turn || 0) * 0) { social.t = 0; social.turn = (social.turn || 0) ^ 1; const sp = social.turn ? B : A, li = social.turn ? A : B; playByName(sp, sexOf(sp) === 'f' ? 'F_Talking_Variations_00' + (1 + Math.random() * 5 | 0) : 'M_Talking_Variations_00' + (1 + Math.random() * 9 | 0)); playByName(li, defaultIdle(li)); li.setMood('smiling', .6); sp.setMood('neutral', 0); } }
  else if (m === 'dance') placePair(A, B, 1.0, dt);
  else if (m === 'hug' || m === 'kiss') {
    const d = m === 'hug' ? .5 : .4; placePair(A, B, d, dt); const u = clamp(t / 1.8, 0, 1);
    for (const [c, o] of [[A, B], [B, A]]) { const back = o.toWorldDir(new V3(0, 0, -o.F)).normalize(), right = o.toWorldDir(new V3(o.sx, 0, 0)).normalize(); const sp = o.bonePos('Spine2'); const waist = o.bonePos('Spine');
      if (m === 'hug') { ik(c, 'LeftHand', { fn: () => sp.clone().addScaledVector(back, .13).addScaledVector(right, -.1), w: u, pole: c._cs(.8, -.1, -.2) }); ik(c, 'RightHand', { fn: () => sp.clone().addScaledVector(back, .13).addScaledVector(right, .1), w: u, pole: c._cs(-.8, -.1, -.2) }); }
      else { ik(c, 'LeftHand', { fn: () => waist.clone().addScaledVector(back, .11).addScaledVector(right, -.1), w: u, pole: c._cs(.8, -.1, -.2) }); ik(c, 'RightHand', { fn: () => o.bonePos('Neck').addScaledVector(back, .09), w: u, pole: c._cs(-.8, .1, -.2) }); c.setMood('smiling', .5); } }
  }
  else if (m === 'hands') { placePair(A, B, .75, dt); const u = clamp(t / 1.2, 0, 1); ik(A, 'RightHand', { fn: () => B.bonePos('LeftHand').add(new V3(0, -.015, 0)), w: u, pole: A._cs(-.4, -.5, 0) }); ik(B, 'LeftHand', { fn: () => A.bonePos('RightHand').add(new V3(0, -.015, 0)), w: u, pole: B._cs(.4, -.5, 0) }); }
  else if (m === 'belly') { placePair(A, B, .62, dt); const u = clamp(t / 1.2, 0, 1); ik(A, 'RightHand', { fn: () => { const p = B.group.localToWorld(B.LMK.belly.clone()); const ang = t * 2.4; return p.add(new V3(0, Math.sin(ang) * .035, 0)).addScaledVector(B.toWorldDir(new V3(1, 0, 0)).normalize(), Math.cos(ang) * .035).addScaledVector(B.toWorldDir(new V3(0, 0, B.F)).normalize(), .035); }, w: u, pole: A._cs(-.6, -.3, -.3) }); B.setMood('joy', .5); }
  else if (m === 'massage') { if (A.react.state === 'none' || A.react.state === 'flinch') { const back = B.toWorldDir(new V3(0, 0, -B.F)).setY(0).normalize(); const kPos = 1 - Math.exp(-dt * 2.2); A.group.position.lerp(B.group.position.clone().addScaledVector(back, .44), kPos); A.group.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yawTo(A, B.group.position.clone().sub(A.group.position).setY(0))), kPos); } const u = clamp(t / 1.2, 0, 1); const sq = Math.sin(t * 3) * .015;
    ik(A, 'LeftHand', { fn: () => B.bonePos('LeftArm').add(new V3(0, .03 + sq, 0)), w: u, pole: A._cs(.7, -.2, -.3) }); ik(A, 'RightHand', { fn: () => B.bonePos('RightArm').add(new V3(0, .03 - sq, 0)), w: u, pole: A._cs(-.7, -.2, -.3) }); B.setMood('joy', .4); }
  else if (m === 'fight') {
    { const pa = A.group.position, pb = B.group.position; const mid = pa.clone().add(pb).multiplyScalar(.5).setY(0);
      const dir = pb.clone().sub(pa).setY(0); const dl = dir.length(); if (dl > 1e-4) dir.normalize(); else dir.set(1, 0, 0);
      const perp = new V3(-dir.z, 0, dir.x); const d = .9 + Math.sin(t * 1.4) * .13 + ((A.react.state === 'flinch' || B.react.state === 'flinch') ? .18 : 0);
      const sway = Math.sin(t * .8) * .28, kk = 1 - Math.exp(-dt * 2.6);
      for (const [c, sgn] of [[A, -1], [B, 1]]) { if (c.react.state !== 'none' && c.react.state !== 'flinch') continue;
        const tg = mid.clone().addScaledVector(dir, sgn * d / 2).addScaledVector(perp, sway * sgn);
        c.group.position.lerp(tg, kk);
        c.group.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yawTo(c, dir.clone().multiplyScalar(-sgn))), kk); } }
    for (const [at, df] of [[A, B], [B, A]]) {
      if (at.react.state !== 'none' || df.react.state === 'fall' || df.react.state === 'lie' || df.react.state === 'getup') continue; at.nextPunch -= dt; const cyc = (at._time * 1.2) % 2;
      const peak = (cyc > .3 && cyc < .4) || (cyc > 1.3 && cyc < 1.4);
      if (peak && !at._punched) { at._punched = true; if (Math.random() < .8) { const tgt = df.bonePos(Math.random() < .35 ? 'Head' : 'Spine2'); const fist = at.bonePos(cyc < 1 ? 'LeftHand' : 'RightHand'); if (fist.distanceTo(tgt) < .5) { const n = at.group.position.clone().sub(df.group.position).setY(0).normalize(); df.hit(tgt, n, .85 + Math.random() * .5); } } } if (!peak) at._punched = false;
    }
  }
}
window.addEventListener('keydown', e => { if (e.key === 'Escape') setTool('orbit'); });

 
function stepWander(dt) {
  if (social.mode || chars.length < 2) return;
  for (const c of chars) {
    if (c === C() || !c.ready) continue;
    if (c.react && c.react.state !== 'none' && c.react.state !== 'flinch') continue;
    if (c.rag && c.rag.active) continue;
    const w = c._wander || (c._wander = { tgt: null, wait: 1 + Math.random() * 3, clipName: null, spd: 1.05 });
    if (w.tgt) {
      const p = c.group.position, to = w.tgt.clone().sub(p).setY(0), d = to.length();
      if (d < .14) { w.tgt = null; w.wait = 2.5 + Math.random() * 4; playByName(c, defaultIdle(c)); continue; }
      to.normalize();
      const sp = (c.clip && c.animName === w.clipName && c.clip.speed) ? c.clip.speed : w.spd;
      p.addScaledVector(to, Math.min(d, sp * dt));
      const k = 1 - Math.exp(-dt * 4);
      c.group.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yawTo(c, to)), k);
    } else {
      w.wait -= dt;
      if (w.wait <= 0) {
        const fem = sexOf(c) === 'f';
        w.clipName = Math.random() < .12 ? (fem ? 'F_Run_001' : 'M_Run_001') : (fem ? 'F_Walk_002' : 'M_Walk_001');
        w.spd = /Run/.test(w.clipName) ? 2.6 : 1.05;
        const a = Math.random() * Math.PI * 2, r = .7 + Math.random() * 1.2;
        w.tgt = new V3(Math.cos(a) * r, 0, Math.sin(a) * r * .75);
        playByName(c, w.clipName);
      }
    }
  }
}
function separateChars(dt) {
  for (const c of chars) { try { c._capsuleEnsure && c._capsuleEnsure(); c._capsuleSync && c._capsuleSync(dt); } catch (e) {} }
  if (chars.length < 2) return;
  const MIN = .40;
  for (let i = 0; i < chars.length; i++) for (let j = i + 1; j < chars.length; j++) {
    const A = chars[i], B = chars[j];
    const aRag = !!(A.rag && A.rag.active), bRag = !!(B.rag && B.rag.active);
    if (aRag && bRag) continue;
    const pa = A.group.position, pb = B.group.position;
    let dx = pb.x - pa.x, dz = pb.z - pa.z; const d2 = dx * dx + dz * dz;
    if (d2 >= MIN * MIN) continue;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { dx = 1; dz = 0; d = 1; } else { dx /= d; dz /= d; }
    const push = MIN - d;
    if (!aRag && !bRag) { pa.x -= dx * push / 2; pa.z -= dz * push / 2; pb.x += dx * push / 2; pb.z += dz * push / 2; }
    else if (aRag) { pb.x += dx * push; pb.z += dz * push; }
    else { pa.x -= dx * push; pa.z -= dz * push; }
  }
}
const clock = new THREE.Clock(); let frameId = 0;
renderer.setAnimationLoop(() => { try {
  const dt = Math.min(clock.getDelta(), .05); Character.frameId = ++frameId;
  if (worldMode && worldScene) {
    if (worldObj) { try { worldObj.step(dt); } catch (e) { if (!window.__we1) { window.__we1 = 1; console.error('world', e); } } }
    tween = null; controls.update(); updateWorldBubble();
    try { renderer.render(worldScene, camera); } catch (e) {}
    return;
  }
  try { stepSocial(dt); } catch (e) { if (!window.__e1) { window.__e1 = 1; console.error('social', e); } }
  try { stepWander(dt); } catch (e) { if (!window.__e3) { window.__e3 = 1; console.error('wander', e); } }
  try { separateChars(dt); } catch (e) { if (!window.__e2) { window.__e2 = 1; console.error('separate', e); } }
  for (const c of chars) { try { c.update(dt); } catch (err) { if (!window.__errShown) { window.__errShown = 1; console.error('update error', err); } } }
  const be = C()._bakeErr; if (be && statusEl.lastElementChild.textContent !== be) statusEl.lastElementChild.textContent = be; else if (!be && statusEl.lastElementChild.textContent.startsWith('краска:')) statusEl.lastElementChild.textContent = 'готов';
  const c0 = C(), sp = c0.clip && c0.mode === 'clip' && c0.rpos && c0.idx ? c0.clip.speed * (c0.rpos[c0.idx.Hips] ? c0.rpos[c0.idx.Hips].y / .98 : 1) : 0; gridTex.offset.y -= (sp * c0.speed * dt) / 2.4 * c0.F;
  if (tween) { tween.t = Math.min(1, tween.t + dt / 0.85); const k = tween.t < .5 ? 4 * tween.t ** 3 : 1 - ((-2 * tween.t + 2) ** 3) / 2; controls.target.lerpVectors(tween.t0, tween.t1, k); const sp0 = tween.sp0, sp1 = tween.sp1; const sph = new THREE.Spherical(THREE.MathUtils.lerp(sp0.radius, sp1.radius, k), THREE.MathUtils.lerp(sp0.phi, sp1.phi, k), sp0.theta + tween.dth * k); camera.position.copy(controls.target).add(new V3().setFromSpherical(sph)); if (tween.t >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera); } catch (e) { if (!window.__loopErr) { window.__loopErr = 1; console.error('loop', e); } }
});
/* ---------- Мир: свой сеточный мир людей (общий SharedWorld) ----------
   Люди живут сами: ходят, разговаривают жестами, обнимаются, целуются,
   держатся за руки, гладят животных. Редактор выше — для сборки внешности. */
let worldMode = false, worldObj = null, worldScene = null, worldStarted = false, savedCam = null;
const wBubble = $('#wBubble');
let wBubbleActor = null, wBubbleUntil = 0;
const _wbv = new THREE.Vector3();
function updateWorldBubble() {
  if (!wBubbleActor || performance.now() / 1000 > wBubbleUntil) { wBubble.style.opacity = '0'; wBubbleActor = null; return; }
  const p = wBubbleActor.pos || wBubbleActor.group.position;
  const h = wBubbleActor.kind === 'human' ? 1.95 : ((wBubbleActor.entry?.height || 1) * (wBubbleActor.params?.size || 1)) + 0.4;
  _wbv.set(p.x, (p.y || 0) + h, p.z).project(camera);
  if (_wbv.z > 1) { wBubble.style.opacity = '0'; return; }
  wBubble.style.opacity = '1';
  wBubble.style.left = Math.min(innerWidth - 100, Math.max(100, (_wbv.x * 0.5 + 0.5) * innerWidth)) + 'px';
  wBubble.style.top = ((-_wbv.y * 0.5 + 0.5) * innerHeight - 10) + 'px';
}
function worldPhrase(actor) {
  const w = worldObj;
  const near = w ? w.nearestActor(actor.group.position, 'animal', 7) : null;
  if (near) {
    const t = near.entry?.temperament;
    if (t === 'predator') return 'Осторожно! Рядом хищник…';
    if (t === 'pet') return 'Какой хороший пёс! Иди сюда.';
    if (t === 'fish') return 'А в пруду рыба плавает.';
    if (t === 'bold') return 'Бык выглядит серьёзно. Не подойду близко.';
    return 'Какое милое животное!';
  }
  const other = w ? w.nearestActor(actor.group.position, 'human', 7) : null;
  return other ? 'Привет! Хороший денёк.' : ['Красивый денёк для прогулки.', 'Хорошо тут — просторно и спокойно.', 'Пойду пройдусь, посмотрю окрестности.'][(Math.random() * 3) | 0];
}
function buildWorldScene() {
  worldScene = new THREE.Scene();
  try { worldScene.environment = scene.environment; worldScene.environmentIntensity = .55; } catch (e) {}
  const k2 = new THREE.DirectionalLight(0xfff0e4, 2.5); k2.position.set(2.6, 4.2, 3.8); k2.castShadow = true; k2.shadow.mapSize.set(2048, 2048);
  Object.assign(k2.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: .5, far: 20 }); k2.shadow.bias = -0.0004; k2.shadow.normalBias = .02; k2.shadow.radius = 4;
  const f2 = new THREE.DirectionalLight(0xdbe6ff, .7); f2.position.set(-3.5, 2, 2.2);
  const r2 = new THREE.DirectionalLight(0xffe0cc, 1.3); r2.position.set(-1.8, 3, -3.8);
  worldScene.add(k2, f2, r2, new THREE.HemisphereLight(0xffffff, 0xcdb7a8, .35));
  const wt = gridTex.clone(); wt.needsUpdate = true; wt.repeat.set(7.5, 7.5);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(7.5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wt, alphaMap: fadeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .9 }));
  fl.position.y = -0.002; worldScene.add(fl);
  const shp = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .28 })); shp.receiveShadow = true; worldScene.add(shp);
  const P = { x: 4.4, z: -3.2, r: 1.9, y: .02, orbitR: 1.15 };
  const rim2 = new THREE.Mesh(new THREE.RingGeometry(P.r - .04, P.r + .16, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xcac2ae, roughness: 1 }));
  rim2.position.set(P.x, .003, P.z); rim2.receiveShadow = true; worldScene.add(rim2);
  const wat = new THREE.Mesh(new THREE.CircleGeometry(P.r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6fb3c9, roughness: .3, transparent: true, opacity: .5 }));
  wat.position.set(P.x, .006, P.z); worldScene.add(wat);
  return P;
}
async function spawnWorldHuman(opts = {}) {
  if (!worldObj) return null;
  try { return await worldObj.spawnHuman(lib, { sex: opts.sex || (Math.random() < .5 ? 'm' : 'f'), race: 'european', build: 'slim', pos: opts.pos || worldObj._randPos() }); }
  catch (e) { console.warn('world human', e); return null; }
}
async function spawnWorldAnimal(entry) {
  if (!worldObj) return null;
  try {
    const v = worldObj._variantOf(entry, (entry.variants[0] || {}).id);
    const p = entry.temperament === 'fish' ? { ...worldObj._pondDef } : worldObj._randPos();
    return await worldObj.spawnAnimal(entry, v, { params: { size: .92 + Math.random() * .16 }, pos: p });
  } catch (e) { console.warn('world animal', e); return null; }
}
async function ensureWorld() {
  if (worldObj || worldStarted) return worldObj;
  worldStarted = true;
  const P = buildWorldScene();
  const { SharedWorld } = await import('../../shared-world.js');
  const { ANIMALS: AN2, variantOf: vo2 } = await import('../../PIBSanmls/catalog.js');
  worldObj = new SharedWorld(worldScene, { boundsR: 7.2 });
  worldObj.pond = { ...P };
  worldObj._pondDef = P; worldObj._ANIMALS = AN2; worldObj._variantOf = vo2;
  worldObj._randPos = () => { for (let i = 0; i < 20; i++) { const x = Math.random() * 6.8 - 3.4, z = Math.random() * 6.8 - 3.4; if (!worldObj.isPond(x, z)) return { x, z }; } return { x: -2, z: 2 }; };
  worldObj.onTalk = (text, actor) => { wBubble.textContent = text; wBubbleActor = actor; wBubbleUntil = performance.now() / 1000 + 3.8; wBubble.style.opacity = '1'; };
  await spawnWorldHuman({ sex: 'm', pos: { x: -1.4, z: .8 } });
  await spawnWorldHuman({ sex: 'f', pos: { x: 1.2, z: -.6 } });
  const dog = AN2.find(e => e.id === 'dog'), cat = AN2.find(e => e.id === 'cat');
  if (dog) await spawnWorldAnimal(dog);
  if (cat) await spawnWorldAnimal(cat);
  return worldObj;
}
function buildWorldBar() {
  const bar = $('#worldBar'); bar.replaceChildren();
  bar.append(el('button', { class: 'sp back', onclick: () => setWorldMode(false) }, ic('arrow-left', 'Редактор')));
  bar.append(el('span', { class: 'sep' }));
  bar.append(el('button', { class: 'sp human', onclick: () => spawnWorldHuman() }, ic('user-plus', 'Человек')));
  for (const e of (worldObj?._ANIMALS || [])) bar.append(el('button', { class: 'sp', title: e.name, onclick: () => spawnWorldAnimal(e) }, ic('paw-print', e.name)));
  bar.append(el('span', { class: 'sep' }));
  bar.append(el('button', { class: 'sp clear', onclick: () => { if (worldObj) for (const a of [...worldObj.actors]) worldObj.removeActor(a); } }, ic('trash-2', 'Очистить')));
  icons();
}
async function setWorldMode(on) {
  if (on === worldMode) return;
  worldMode = on;
  document.body.classList.toggle('world-mode', on);
  document.querySelectorAll('#viewBar button[data-world]').forEach(b => b.classList.toggle('on', on));
  if (on) {
    savedCam = { pos: camera.position.clone(), tgt: controls.target.clone(), max: controls.maxDistance };
    try { bootLogo.finished = true; bootLogo._skip = true; if (bootLogo.el) bootLogo.el.remove(); } catch (e) {}
    try { stopSocial(); } catch (e) {}
    controls.maxDistance = 30;
    controls.target.set(0, .7, 0); camera.position.set(3.4, 2, 5.2); tween = null;
    await ensureWorld();
    buildWorldBar();
    if (worldObj) setMsg('Мир людей: они живут сами — подходят, обнимаются, гладят животных');
  } else {
    if (savedCam) { camera.position.copy(savedCam.pos); controls.target.copy(savedCam.tgt); controls.maxDistance = savedCam.max; }
    wBubble.style.opacity = '0'; wBubbleActor = null;
  }
}
/* world-mode picking: click a creature — it reacts / says something */
const wRay = new THREE.Raycaster();
let wDown = null;
canvas.addEventListener('pointerdown', e => { if (worldMode) wDown = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!worldMode || !worldObj || !wDown) return;
  const was = wDown; wDown = null;
  if (Math.hypot(e.clientX - was[0], e.clientY - was[1]) > 6) return;
  const rect = canvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1, ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  wRay.setFromCamera({ x: nx, y: ny }, camera);
  const hits = wRay.intersectObjects(worldScene.children, true);
  for (const h of hits) {
    let o = h.object, actor = null;
    while (o) { if (o.userData && o.userData.actor) { actor = o.userData.actor; break; } o = o.parent; }
    if (!actor) continue;
    if (actor.kind === 'animal') worldObj.pokeActor(actor, camera.position.clone());
    else if (actor.kind === 'human') worldObj.humanSay(actor, worldPhrase(actor));
    break;
  }
});

bootLogo.finish();
window.__hv = { chars, lib, scene, camera, controls, HL, social, startSocial, render, C, setWorldMode: on => setWorldMode(on), worldMode: () => worldMode, hvWorld: () => worldObj, worldScene: () => worldScene };
