import * as THREE from 'three';



const V3 = THREE.Vector3, QT = THREE.Quaternion, V4 = THREE.Vector4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0);

const IMP = s => import(s);
const ESM = 'https://esm.sh/humanforge@0.9.0/X-ZXRocmVl/es2022/';
const ASSET_BASES = [
  'https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@v0.9.0/assets/human',
  'https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@v0.5.0/assets/human',
  'https://raw.githubusercontent.com/abdulrehman043/humanforge/v0.9.0/assets/human'
];

async function loadEngine() {
  try {
    const [rt, sl, cat] = await Promise.all([IMP(ESM + 'src/human/runtime.ts.mjs'), IMP(ESM + 'src/human/sliders.ts.mjs'), IMP(ESM + 'src/human/catalog.ts.mjs')]);
    return { ...rt, ...sl, ...cat };
  } catch (e) { console.warn('direct import failed', e); return await IMP('https://esm.sh/humanforge@0.9.0/human?external=three'); }
}
async function pickBase(bases, onStatus) {
  const errs = [];
  for (const b of bases) {
    try { onStatus && onStatus('Подключение к хранилищу ассетов: ' + b.split('/')[2] + '…'); const r = await fetch(b + '/manifest.json'); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (j.proxies && j.bones) return b; throw new Error('bad manifest'); }
    catch (e) { errs.push(b + ' → ' + e.message); }
  }
  throw new Error('Хранилище ассетов недоступно:\n' + errs.join('\n'));
}

const DEFAULT_LIMBS = { head: 1, neckLen: 1, neckThick: 1, shoulderW: 1, armLen: 1, armThick: 1, hand: 1, thighThick: 1, calfThick: 1, legLen: 1, foot: 1, footW: 1 };
const DEFAULT_SKIN = { freckles: 0, frecklesTone: '#9a5a36', blushCheeks: 0, blushNose: 0, blushBody: 0, blushColor: '#e0606a', sweat: 0, stubble: 0, bodyHair: 0, hairTone: '#2a1c14', lips: 0, lipColor: '#b0384a', eyeshadow: 0, eyeshadowColor: '#7a4a6a', moles: 0, tan: 0, veins: 0, scars: 0 };
function defaultState() {
  return {
    presetId: null, sex: 'm', race: 'european', build: 'slim', gender: 1, age: 0.12, muscle: 0.5, weight: 0.5, height: 0.5, proportions: 0.5, cupSize: 0.5, firmness: 0.5,
    african: 0.02, asian: 0.04, caucasian: 0.94, detail: {}, tone: 'light', skinBright: 1,
    eyes: 'brownlight', eyebrows: 'eyebrow001', eyebrowColor: '#3a2a1c', eyelashes: 'eyelashes01',
    hair: null, hairColor: '#3d2618',
    clothes: { outfit: null, shoes: null, hat: null, headwear: null }, garmentColors: {},
    wear: { uw: null, legwear: null, top: null, bottom: null, gloves: null, glasses: null, beard: null, nails: null, toenails: null, hat2: null, shoes2: null }, wearColor: {},
    skin: { ...DEFAULT_SKIN }, tattoos: [], moleList: [], piercings: [], jewelry: [], nailColor: '#b0203a', toeColor: '#b0203a',
    limbs: { ...DEFAULT_LIMBS }, phys: { hair: 1, cloth: 1, body: 1, wind: 0 }
  };
}
function mergeState(base, ...parts) {
  const out = JSON.parse(JSON.stringify(base));
  for (const p of parts) {
    if (!p) continue;
    for (const k of Object.keys(p)) {
      if (['detail', 'limbs', 'clothes', 'wear', 'phys', 'garmentColors', 'skin', 'wearColor'].includes(k)) out[k] = { ...out[k], ...p[k] };
      else out[k] = JSON.parse(JSON.stringify(p[k]));
    }
  }
  return out;
}
const RACES = {
  european: { label: 'Европейская', african: .02, asian: .04, caucasian: .94, tone: 'light', eyes: 'lightblue', hair: '#6b4428', brow: '#4a3020', detail: { noseLength: .1, cheekBones: .1 } },
  african: { label: 'Африканская', african: .94, asian: .02, caucasian: .04, tone: 'deep', eyes: 'brown', hair: '#0f0b09', brow: '#0f0b09', detail: { noseWidth: .35, noseFlare: .25, lowerLip: .4, upperLip: .3, cheekVolume: .2, headRound: .2 } },
  asian: { label: 'Азиатская', african: .02, asian: .94, caucasian: .04, tone: 'beige', eyes: 'brown', hair: '#0f0b09', brow: '#0f0b09', detail: { eyeTilt: .3, eyeFold: .4, noseBridge: -.25, cheekBones: .35, headRound: .4, noseWidth: -.1, chinWidth: -.1 } },
  latino: { label: 'Латиноамериканская', african: .26, asian: .14, caucasian: .6, tone: 'tan', eyes: 'brown', hair: '#1a1210', brow: '#1a1210', detail: { noseWidth: .1, lowerLip: .2, cheekBones: .15 } },
  mideast: { label: 'Ближневосточная', african: .12, asian: .08, caucasian: .8, tone: 'olive', eyes: 'brownlight', hair: '#17100c', brow: '#17100c', detail: { noseLength: .3, noseHump: .25, browDepth: .3, eyeSize: .15 } }
};
const BUILDS = {
  thin: { label: 'Худое', weight: .2, muscle: .35 },
  slim: { label: 'Стройное', weight: .38, muscle: .48 },
  athletic: { label: 'Атлетичное', weight: .46, muscle: .85 },
  full: { label: 'Полное', weight: .86, muscle: .45 }
};
function makeState(sex = 'm', race = 'european', build = 'slim', keep = null) {
  const R = RACES[race], B = BUILDS[build], f = sex === 'f';
  const st = mergeState(defaultState(), {
    sex, race, build, gender: f ? 0 : 1, age: f ? 0.08 : 0.11, weight: B.weight, muscle: f ? Math.min(.8, B.muscle * .85 + .02) : B.muscle,
    height: f ? .5 : .62, proportions: f ? .78 : .6, cupSize: f ? clamp(.52 + B.weight * .35, .45, .85) : .5, firmness: f ? .72 : .5,
    african: R.african, asian: R.asian, caucasian: R.caucasian, tone: R.tone, eyes: R.eyes, hairColor: R.hair, eyebrowColor: R.brow,
    eyebrows: f ? 'eyebrow003' : 'eyebrow001', eyelashes: f ? 'eyelashes02' : 'eyelashes01',
    detail: Object.assign({}, R.detail, f
      ? { waist: -.38, hips: .35, buttocks: .3, shoulders: -.3, eyeSize: .3, lowerLip: (R.detail.lowerLip || 0) + .3, upperLip: (R.detail.upperLip || 0) + .22, cheekBones: (R.detail.cheekBones || 0) + .2, jaw: -.3, chinWidth: -.25, noseLength: (R.detail.noseLength || 0) - .15, browHeight: .12, cupSizeBoost: 0, glutes: .25, bustProj: .25 }
      : { shoulders: .25, vShape: .22, jaw: .25, neckWidth: .22, chest: .1, browDepth: (R.detail.browDepth || 0) + .2, chinProminence: .15 }),
    limbs: f ? { legLen: 1.03, neckLen: 1.05, neckThick: .92, shoulderW: .95, hand: .95, foot: .94 } : {},
    skin: f ? { lips: .0 } : { bodyHair: 0, stubble: .0 }
  });
  if (build === 'athletic') { st.detail.abs6 = .85; st.detail.biceps = .5; st.detail.pecs = f ? .0 : .5; st.detail.quads = .5; st.detail.calves = .4; st.detail.deltoids = .4; if (f) { st.detail.glutes = .5; st.detail.abs6 = .5; } }
  if (build === 'full') { st.detail.belly = f ? .25 : .45; if (!f) st.detail.chest = .2; }
  st.wear.uw = f ? 'uw_classic' : 'uw_trunks1';
  st.piercings = []; st.jewelry = [];
  if (keep) { for (const k of ['hair', 'hairColor', 'clothes', 'wear', 'garmentColors', 'wearColor', 'tattoos', 'piercings', 'jewelry', 'nailColor', 'toeColor']) if (keep[k] !== undefined) st[k] = JSON.parse(JSON.stringify(keep[k])); if (keep.wear && sex !== keep.sex) { st.wear = { ...st.wear, uw: st.wear.uw }; } }
  return st;
}

const RU = {
  headWidth: 'Ширина головы', headHeight: 'Высота головы', headDepth: 'Глубина головы', faceFat: 'Полнота лица', headOval: 'Овальное лицо', headRound: 'Круглое лицо', headSquare: 'Квадратное лицо', headHeart: 'Лицо-сердце', foreheadHeight: 'Высота лба', foreheadSlope: 'Наклон лба', jaw: 'Ширина челюсти', chinWidth: 'Ширина подбородка', chinHeight: 'Высота подбородка', chinProminence: 'Выступ подбородка', chinCleft: 'Ямочка на подбородке', cheekBones: 'Скулы', cheekVolume: 'Объём щёк',
  eyeSize: 'Размер глаз', eyeOpening: 'Раскрытие глаз', eyeSpacing: 'Расстояние между глаз', eyeHeight: 'Высота глаз', eyeTilt: 'Наклон глаз', eyeFold: 'Складка века', eyeBags: 'Мешки под глазами', browHeight: 'Высота бровей', browAngle: 'Наклон бровей', browDepth: 'Надбровные дуги',
  noseWidth: 'Ширина носа', noseLength: 'Длина носа', noseDepth: 'Выступ носа', noseBridge: 'Переносица', noseHump: 'Горбинка', noseTip: 'Кончик вверх/вниз', noseTipWidth: 'Ширина кончика', nostrils: 'Ноздри', noseFlare: 'Крылья носа',
  mouthWidth: 'Ширина рта', mouthHeight: 'Положение рта', upperLip: 'Верхняя губа', lowerLip: 'Нижняя губа', cupidsBow: 'Лук Купидона', mouthCorners: 'Уголки рта', mouthDepth: 'Глубина рта', dimples: 'Ямочки',
  earSize: 'Размер ушей', earAngle: 'Отстояние ушей', earLobe: 'Мочки', earPointed: 'Заострённые уши',
  neckWidth: 'Шея: толщина', neckLength: 'Шея: длина', shoulders: 'Плечи', chest: 'Грудная клетка', waist: 'Талия', hips: 'Бёдра', vShape: 'V-образный торс', belly: 'Живот', buttocks: 'Ягодицы',
  abs4: 'Пресс: 4 кубика', abs6: 'Пресс: 6 кубиков', abs8: 'Пресс: 8 кубиков', vcut: 'V-cut (косые)', serratus: 'Зубчатые мышцы', lats: 'Широчайшие', traps: 'Трапеции', pecs: 'Грудные мышцы', bustProj: 'Грудь: выступ', bustUpper: 'Грудь: верх', bustLow: 'Грудь: низ', bustSide: 'Грудь: разведение',
  nvDepth: 'Пупок: глубина', nvWide: 'Пупок: горизонтальный', nvTall: 'Пупок: вертикальный', nvRing: 'Пупок: валик', nvOut: 'Пупок: выпуклый',
  biceps: 'Бицепс', triceps: 'Трицепс', deltoids: 'Дельты', forearms: 'Предплечья', quads: 'Квадрицепс', hams: 'Бицепс бедра', calves: 'Икры', glutes: 'Ягодичные'
};

function installMorphs(engine, pkg) {
  const g = pkg.manifest.vertexCount, B = pkg.base;
  const P = i => [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]];
  const reg = (name, fn, mul = 1) => {
    const idx = [], d = []; let mx = 0;
    for (let i = 0; i < g; i++) {
      const r = fn(B[i * 3], B[i * 3 + 1], B[i * 3 + 2], i); if (!r) continue;
      const dx = r[0] * mul, dy = r[1] * mul, dz = r[2] * mul;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 2e-5) continue;
      idx.push(i); d.push(dx, dy, dz); mx = Math.max(mx, Math.abs(dx), Math.abs(dy), Math.abs(dz));
    }
    const sc = (mx || 1e-4) / 32000, dd = new Int16Array(d.length); for (let k = 0; k < d.length; k++) dd[k] = Math.round(d[k] / sc);
    pkg.morphs.set(name, { idx: Uint16Array.from(idx), d: dd, scale: sc });
  };
  const sl = (id, group, fn, neg = true, label) => {
    reg('x/' + id, fn, 1); if (neg) reg('x/' + id + '-', fn, -0.55);
    engine.DETAIL_SLIDERS.push({ id, label: label || RU[id] || id, group, neg: neg ? ['x/' + id + '-'] : [], pos: ['x/' + id] });
  };
  const bones = {}; pkg.manifest.bones.forEach(b => { const av = a => { const r = [0, 0, 0]; a.forEach(i => { r[0] += B[i * 3]; r[1] += B[i * 3 + 1]; r[2] += B[i * 3 + 2]; }); return r.map(x => x / a.length); }; bones[b.name.replace(/^mixamorig:/, '')] = { h: av(b.head), t: av(b.tail) }; });
  
  const limb = (name, pref, t0, t1, rad, amp, power = 1.2) => {
    const segs = ['Left' + name, 'Right' + name].map(n => bones[n]);
    return (x, y, z) => {
      for (const sg of segs) {
        if (!sg) continue;
        const A = sg.h, Bq = sg.t, ab = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
        const t = ((x - A[0]) * ab[0] + (y - A[1]) * ab[1] + (z - A[2]) * ab[2]) / L2;
        if (t < t0 - .05 || t > t1 + .05) continue;
        const cx = A[0] + ab[0] * t, cy = A[1] + ab[1] * t, cz = A[2] + ab[2] * t;
        let dx = x - cx, dy = y - cy, dz = z - cz; const r = Math.hypot(dx, dy, dz); if (r > rad || r < 1e-5) continue;
        dx /= r; dy /= r; dz /= r;
        const pw = Math.max(0, dx * pref[0] * (x > 0 ? 1 : -1) + dy * pref[1] + dz * pref[2]); if (pw <= 0) continue;
        const prof = Math.sin(Math.PI * clamp((t - t0) / (t1 - t0), 0, 1)) ** 0.8;
        const f = Math.pow(pw, power) * prof * (1 - sstep(rad * .6, rad, r)) * amp;
        return [dx * f, dy * f, dz * f];
      }
      return null;
    };
  };
  const blob = (cx, cy, cz, rx, ry, rz, dir, amp, mirror = true) => (x, y, z) => {
    let best = null;
    for (const s of mirror ? [1, -1] : [1]) {
      const px = (x - cx * s) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, q = px * px + py * py + pz * pz; if (q > 4) continue;
      const w = Math.exp(-q * 1.6) * amp; const dd = [dir[0] * s, dir[1], dir[2]];
      best = [(best ? best[0] : 0) + dd[0] * w, (best ? best[1] : 0) + dd[1] * w, (best ? best[2] : 0) + dd[2] * w];
    }
    return best;
  };
  
  sl('biceps', 'arms', limb('Arm', [0, .35, 1], .1, .85, .085, .0125));
  sl('triceps', 'arms', limb('Arm', [0, .25, -1], .1, .85, .085, .011));
  sl('deltoids', 'arms', blob(.2, 1.345, .025, .05, .045, .055, [.5, .55, .1], .014));
  sl('forearms', 'arms', limb('ForeArm', [0, .6, .7], .08, .75, .07, .009));
  sl('quads', 'legs', limb('UpLeg', [0, 0, 1], .08, .92, .13, .016, 1.1));
  sl('hams', 'legs', limb('UpLeg', [0, 0, -1], .08, .92, .13, .013, 1.1));
  sl('calves', 'legs', limb('Leg', [0, 0, -1], .06, .75, .09, .016));
  sl('glutes', 'torso', blob(.085, .915, -.085, .085, .075, .07, [0, .25, -1], .022));
  
  sl('pecs', 'chest', blob(.075, 1.3, .12, .075, .06, .05, [0, .1, 1], .016));
  sl('lats', 'torso', blob(.13, 1.2, -.07, .06, .1, .06, [.55, 0, -.6], .014));
  sl('traps', 'torso', blob(.06, 1.4, -.03, .08, .045, .06, [0, .5, -.2], .014));
  sl('serratus', 'torso', blob(.125, 1.19, .05, .035, .075, .045, [.75, 0, .5], .008));
  sl('vcut', 'torso', blob(.085, .985, .1, .028, .05, .04, [0, .1, 1], -.007));
  
  sl('bustProj', 'chest', blob(.085, 1.27, .125, .075, .07, .06, [0, 0, 1], .022));
  sl('bustUpper', 'chest', blob(.085, 1.32, .12, .075, .045, .06, [0, .25, 1], .014));
  sl('bustLow', 'chest', blob(.085, 1.215, .125, .075, .04, .055, [0, -.2, 1], .013));
  sl('bustSide', 'chest', blob(.085, 1.27, .1, .07, .07, .06, [1, 0, .15], .018));
  
  const absFn = (rows, hw, hh, gapx) => (x, y, z) => {
    const ax = Math.abs(x); if (ax > .105 || z < .06 || y < .86 || y > 1.27) return null;
    let f = 0;
    for (const r of rows) {
      const px = (ax - gapx) / hw, py = (y - r) / hh; const q = Math.pow(Math.abs(px), 3) + Math.pow(Math.abs(py), 3);
      if (q < 1.25) f = Math.max(f, Math.pow(Math.max(0, 1 - q / 1.25), 0.7));
    }
    f *= sstep(1.27, 1.17, y + 0.0) * 1 + (y < 1.17 ? 0 : 0);
    f *= 1 - sstep(.07, .1, ax) * .6;
    return f > 1e-3 ? [0, 0, f * .0105] : null;
  };
  const N0 = 1.02;
  sl('abs4', 'torso', absFn([N0 + .075, N0 + .015, N0 - .045], .031, .026, .033), false);
  sl('abs6', 'torso', absFn([N0 + .135, N0 + .075, N0 + .015, N0 - .05], .031, .026, .033), false);
  sl('abs8', 'torso', absFn([N0 + .195, N0 + .135, N0 + .075, N0 + .015, N0 - .05], .03, .024, .033), false);
  
  const NV = [0, N0 + .003, .139];
  const nv = (sx, sy, depth) => (x, y, z) => { const dx = (x - NV[0]) / sx, dy = (y - NV[1]) / sy; if (z < .09) return null; const q = dx * dx + dy * dy; if (q > 6) return null; return [0, 0, depth * Math.exp(-q * 1.3)]; };
  sl('nvDepth', 'navel', nv(.011, .011, -.0075), false);
  sl('nvWide', 'navel', nv(.02, .0065, -.0065), false);
  sl('nvTall', 'navel', nv(.0065, .021, -.0065), false);
  sl('nvOut', 'navel', nv(.0085, .0085, .009), false);
  sl('nvRing', 'navel', (x, y, z) => { const dx = x - NV[0], dy = y - NV[1]; if (z < .09) return null; const r = Math.hypot(dx, dy); if (r > .035) return null; const ring = Math.exp(-Math.pow((r - .016) / .006, 2)) * .0042; const dip = -Math.exp(-Math.pow(r / .008, 2)) * .003; return [0, 0, ring + dip]; }, false);
  return pkg;
}

async function loadPack(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const ds = new DecompressionStream('gzip');
  const buf = await new Response(new Blob([bin]).stream().pipeThrough(ds)).arrayBuffer();
  const dv = new DataView(buf), hl = dv.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = 4 + hl + ((4 - ((4 + hl) % 4)) % 4);
  const items = new Map();
  for (const it of header.items) {
    for (const p of it.parts) {
      p._refs = new Uint16Array(buf, base + p.refs, p.n * 3); p._w8 = new Int16Array(buf, base + p.w8, p.n * 2); p._offs = new Int16Array(buf, base + p.offs, p.n * 3);
      p._uv = new Uint16Array(buf, base + p.uv, p.n * 2); p._idx = new Uint16Array(buf, base + p.idx, p.m);
    }
    items.set(it.id, it);
  }
  return { items, list: header.items };
}

async function packB64FromUrl(url) {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let bin = '';
  const chunk = 16384;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}

const texCache = new Map();
function partTexture(p, anis) {
  if (!p.tex) return null;
  if (texCache.has(p.name)) return texCache.get(p.name);
  const img = new Image(); img.src = p.tex;
  const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anis || 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  img.onload = () => { t.needsUpdate = true; };
  texCache.set(p.name, t); return t;
}
const FIT_LOOSE = { tight: 0.0, loose1: 0.18, loose2: 0.45, loose3: 1.0 };

const GLSL_DECL = `
uniform float uTime; uniform vec3 uHeadC; uniform vec3 uHipC; uniform vec3 uHairLag; uniform vec3 uClothLag; uniform vec3 uWind;
uniform vec3 uBustL; uniform vec3 uBustR; uniform vec3 uBustOff; uniform vec3 uBellyC; uniform vec3 uBellyOff;
uniform vec3 uGluteL; uniform vec3 uGluteR; uniform vec3 uGluteOff; uniform vec4 uMuscle[6]; uniform vec3 uStr; uniform float uFlare;
uniform float uKind; uniform float uLoose; uniform vec4 uPull[4]; uniform vec3 uPullV[4];
varying vec3 vHvPos;
`;
const GLSL_BODY = `
{
  vec3 hp = transformed; vec3 hd = vec3(0.0);
  if (uKind < 0.5 || (uKind > 1.5 && uKind < 2.5)) {
    float bl = exp(-dot(hp-uBustL,hp-uBustL)/0.0121) + exp(-dot(hp-uBustR,hp-uBustR)/0.0121);
    hd += uBustOff * bl;
    hd += uBellyOff * exp(-dot(hp-uBellyC,hp-uBellyC)/0.02);
    hd += uGluteOff * (exp(-dot(hp-uGluteL,hp-uGluteL)/0.0144) + exp(-dot(hp-uGluteR,hp-uGluteR)/0.0144));
    for (int i = 0; i < 6; i++) { float mw = uMuscle[i].w; if (mw > 0.0001) { vec3 mc = uMuscle[i].xyz; hd += objectNormal * mw * exp(-dot(hp-mc,hp-mc)/0.0072); } }
  }
  if (uKind > 0.5 && uKind < 1.5) {
    float hw = smoothstep(0.075, 0.30, length(hp - uHeadC));
    hw *= 0.55 + 0.45 * smoothstep(-0.05, 0.35, uHeadC.y - hp.y);
    float ph = uTime*2.0 + hp.y*18.0 + hp.x*11.0;
    hd += (uHairLag + vec3(sin(ph),0.0,cos(ph*0.8))*0.0022 + uWind*(0.02+0.03*sin(uTime*1.3+hp.y*8.0))) * hw * uStr.x;
  }
  if (uKind > 1.5 && uKind < 2.5 && uLoose > 0.001) {
    float cw = smoothstep(0.02, 0.6, uHipC.y - hp.y) * uLoose * uStr.y;
    float pc = uTime*1.6 + hp.y*9.0 + hp.x*7.0 + hp.z*5.0;
    vec2 rad = hp.xz - uHipC.xz; float rl = length(rad) + 1e-4;
    hd += uClothLag * cw + vec3(sin(pc),0.0,cos(pc*1.1))*0.004*cw + uWind*0.035*cw;
    hd.xz += (rad/rl) * uFlare * cw * smoothstep(0.0, 0.6, uHipC.y - hp.y);
  }
  for (int k = 0; k < 4; k++) { vec4 pp = uPull[k]; if (pp.w > 0.0) { vec3 dd = transformed - pp.xyz; hd += uPullV[k] * exp(-dot(dd,dd)/(pp.w*pp.w)); } }
  transformed += hd;
  vHvPos = transformed;
}
`;
const FRAG_DECL = `uniform sampler2D uOver; uniform sampler2D uSweat; uniform vec4 uHitP[4]; varying vec3 vHvPos;\n`;
const FRAG_MAP = `
#ifdef USE_MAP
{ vec4 ov = texture2D(uOver, vMapUv); diffuseColor.rgb = diffuseColor.rgb * (1.0 - ov.a) + ov.rgb;
  for (int k = 0; k < 4; k++) { vec4 hp = uHitP[k]; if (hp.w > 0.001) { float d = distance(vHvPos, hp.xyz); float w = clamp(exp(-d*d/0.0022) * hp.w, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.2, 0.42, 0.38) + vec3(0.07, 0.0, 0.0), w); } } }
#endif
`;
const FRAG_ROUGH = `
#ifdef USE_MAP
roughnessFactor = mix(roughnessFactor, 0.08, texture2D(uSweat, vMapUv).r);
#endif
`;

class Spring {
  constructor() { this.x = new V3(); this.v = new V3(); this.pp = null; this.pv = new V3(); this.acc = new V3(); this._a = new V3(); this._b = new V3(); this._c = new V3(); }
  step(pos, dt, k, c, gain, maxLen) {
    if (!this.pp) { this.pp = pos.clone(); return this.x; }
    const vel = this._a.copy(pos).sub(this.pp).divideScalar(dt), acc = this._b.copy(vel).sub(this.pv).divideScalar(dt);
    this.pp.copy(pos); this.pv.copy(vel); this.acc.lerp(acc, Math.min(1, dt * 18));
    if (this.acc.length() > 60) this.acc.setLength(60);
    const a = this._c.copy(this.x).multiplyScalar(-k).addScaledVector(this.v, -c).addScaledVector(this.acc, -gain);
    this.v.addScaledVector(a, dt); this.x.addScaledVector(this.v, dt);
    if (this.x.length() > maxLen) { this.x.setLength(maxLen); this.v.multiplyScalar(0.5); }
    return this.x;
  }
}

class Ragdoll {
  constructor(ch) { this.ch = ch; this.active = false; this.bodies = []; this.cons = []; this.rel = []; this.off = []; this.calmT = 0; }
  static ensureWorld() {
    const C = Character.CANNON; if (!C) return null; if (Character._world) return Character._world;
    const w = new C.World({ gravity: new C.Vec3(0, -9.82, 0) }); w.solver.iterations = 22; w.defaultContactMaterial.friction = .7; w.defaultContactMaterial.restitution = .02; w.allowSleep = false;
    const ground = new C.Body({ mass: 0, shape: new C.Plane(), collisionFilterGroup: 1, collisionFilterMask: -1 }); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); w.addBody(ground);
    return (Character._world = w);
  }
  start(impulse) {
    const C = Character.CANNON, ch = this.ch, w = Ragdoll.ensureWorld(), s = ch.s, idx = ch.idx; this.w = w; ch.group.updateMatrixWorld(true);
    const grp = Ragdoll.nextGroup = ((Ragdoll.nextGroup || 1) % 28) + 2, bit = 1 << grp;
    const seg = [ 
      ['Hips', 'Spine1', .15, .1, 12, null], ['Spine1', 'Neck', .15, .1, 16, 'Hips', .7, .5], ['Head', null, .075, .09, 5, 'Spine1', .9, .8],
      ['LeftArm', 'LeftForeArm', .04, .04, 2, 'Spine1', 1.7, 1.0], ['LeftForeArm', 'LeftHand', .033, .033, 1.4, 'LeftArm', 1.9, .7], ['RightArm', 'RightForeArm', .04, .04, 2, 'Spine1', 1.7, 1.0], ['RightForeArm', 'RightHand', .033, .033, 1.4, 'RightArm', 1.9, .7],
      ['LeftUpLeg', 'LeftLeg', .075, .075, 7, 'Hips', 1.4, .7], ['LeftLeg', 'LeftFoot', .05, .05, 4, 'LeftUpLeg', 1.9, .4], ['LeftFoot', 'LeftToeBase', .04, .035, 1, 'LeftLeg', .6, .4],
      ['RightUpLeg', 'RightLeg', .075, .075, 7, 'Hips', 1.4, .7], ['RightLeg', 'RightFoot', .05, .05, 4, 'RightUpLeg', 1.9, .4], ['RightFoot', 'RightToeBase', .04, .035, 1, 'RightLeg', .6, .4]];
    const map = {}; const tmp = new V3(), tmp2 = new V3(), bq = new QT();
    for (const [key, child, hx, hz, mass, parent, cone, twist] of seg) {
      const bi = idx[key], b = ch.bones[bi]; const p0 = b.getWorldPosition(new V3()); let p1;
      if (child) p1 = ch.bones[idx[child]].getWorldPosition(new V3()); else p1 = p0.clone().add(new V3(0, 0.2 * s, 0).applyQuaternion(b.getWorldQuaternion(new QT())));
      const len = Math.max(0.05, p0.distanceTo(p1)), mid = p0.clone().add(p1).multiplyScalar(.5), q = b.getWorldQuaternion(new QT());
      if (key === 'Hips') {   }
      const body = new C.Body({ mass, position: new C.Vec3(mid.x, mid.y, mid.z), quaternion: new C.Quaternion(q.x, q.y, q.z, q.w), linearDamping: .12, angularDamping: .35, collisionFilterGroup: bit, collisionFilterMask: -1 ^ bit });
      body.addShape(new C.Box(new C.Vec3(hx * s, len / 2, hz * s)));
      w.addBody(body); map[key] = { body, key, bi, p0, p1, len, parent, cone, twist, mid, q };
      this.bodies.push(map[key]);
      
      const bw = b.getWorldPosition(new V3()), bqW = b.getWorldQuaternion(new QT()); map[key].relQ = q.clone().invert().multiply(bqW); map[key].boneOff = bw.clone().sub(mid).applyQuaternion(q.clone().invert());
    }
    for (const b of this.bodies) {
      if (!b.parent) continue; const P = map[b.parent], J = b.p0, bp = b.body, pp = P.body;
      const jv = new C.Vec3(J.x, J.y, J.z), pa = pp.pointToLocalFrame(jv, new C.Vec3()), pb = bp.pointToLocalFrame(jv, new C.Vec3());
      const axW = new V3(0, 1, 0).applyQuaternion(b.q), ax = pp.vectorToLocalFrame(new C.Vec3(axW.x, axW.y, axW.z), new C.Vec3());
      const con = new C.ConeTwistConstraint(pp, bp, { pivotA: pa, pivotB: pb, axisA: ax, axisB: new C.Vec3(0, 1, 0), angle: b.cone, twistAngle: b.twist, maxForce: 1e4 }); con.collideConnected = false;
      w.addConstraint(con); this.cons.push(con);
    }
    this.map = map; this.active = true; ch.rag = this; this.calmT = 0;
    const pel = map.Hips.body, v0 = ch.clip ? 0 : 0; const k = impulse || new V3(); for (const b of this.bodies) { b.body.velocity.set(k.x * .6, k.y * .6 + .2, k.z * .6); b.body.angularVelocity.set((Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2); }
    ch.fallDir = impulse;
  }
  push(pt, dir, force) { const b = this.nearest(pt); if (!b) return; b.body.applyImpulse(new Character.CANNON.Vec3(dir.x * 8 * force, dir.y * 8 * force + 2, dir.z * 8 * force), new Character.CANNON.Vec3(pt.x - b.body.position.x, pt.y - b.body.position.y, pt.z - b.body.position.z)); }
  nearest(pt) { let bd = 1e9, bb = null; for (const b of this.bodies) { const d = b.body.position.distanceTo(new Character.CANNON.Vec3(pt.x, pt.y, pt.z)); if (d < bd) { bd = d; bb = b; } } return bb; }
  step(dt) { if (!this.w) return; const fid = Character.frameId; if (fid !== undefined && Ragdoll._stepped === fid) return; Ragdoll._stepped = fid; this.w.step(1 / 60, dt, 4); }
  calm(dt) { let v = 0; for (const b of this.bodies) v += b.body.velocity.length() + b.body.angularVelocity.length() * .3; if (v / this.bodies.length < .25) this.calmT += dt; else this.calmT = 0; return this.calmT; }
  apply() {
    const ch = this.ch, gqi = ch.group.quaternion.clone().invert(); const qw = new QT();
    ch.hasFull.fill(0);
    for (const b of this.bodies) {
      const q = b.body.quaternion; qw.set(q.x, q.y, q.z, q.w).multiply(b.relQ); 
      const ql = gqi.clone().multiply(qw), i = b.bi; ch.fullQ[i].copy(ql).multiply(ch.Wr[i].clone().invert()); ch.hasFull[i] = 1;
    }
    const H = this.map.Hips, hq = new QT(H.body.quaternion.x, H.body.quaternion.y, H.body.quaternion.z, H.body.quaternion.w);
    const pos = new V3(H.body.position.x, H.body.position.y, H.body.position.z).add(H.boneOff.clone().applyQuaternion(hq));
    const loc = ch.group.worldToLocal(pos); ch.hipsOff.copy(loc).sub(ch.rpos[ch.idx.Hips]); ch.lift = 0;
  }
  stop() { if (!this.w) return; for (const c of this.cons) this.w.removeConstraint(c); for (const b of this.bodies) this.w.removeBody(b.body); this.cons = []; this.bodies = []; this.active = false; this.ch.rag = null; }
}

class Character {
  constructor(lib) {
    this.lib = lib; const E = lib.engine;
    this.avatar = new E.HumanAvatar(lib.pkg); this.avatar.textureSize = lib.textureSize; this.avatar.anisotropy = lib.anisotropy;
    this.group = this.avatar.group; this.state = defaultState();
    this.ready = false; this.mode = 'idle'; this.speed = 1; this.clip = null; this.clipT = 0;
    this._time = 0; this.phase = 0; this.blend = 1; this.mood = null;
    this.patched = new WeakMap(); this.F = 1; this.sx = 1; this.s = 1; this.height = 1.7;
    const A4 = () => Array.from({ length: 4 }, () => new V4()), A3 = () => Array.from({ length: 4 }, () => new V3());
    const emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); emptyTex.needsUpdate = true;
    this.overTex = emptyTex; this.sweatTex = emptyTex;
    this.U = {
      uTime: { value: 0 }, uHeadC: { value: new V3() }, uHipC: { value: new V3() }, uHairLag: { value: new V3() }, uClothLag: { value: new V3() }, uWind: { value: new V3() },
      uBustL: { value: new V3() }, uBustR: { value: new V3() }, uBustOff: { value: new V3() }, uBellyC: { value: new V3() }, uBellyOff: { value: new V3() },
      uGluteL: { value: new V3() }, uGluteR: { value: new V3() }, uGluteOff: { value: new V3() },
      uMuscle: { value: Array.from({ length: 6 }, () => new V4()) }, uStr: { value: new V3(1, 1, 1) }, uFlare: { value: 0 },
      uPull: { value: A4() }, uPullV: { value: A3() }
    };
    this.UB = { uOver: { value: emptyTex }, uSweat: { value: emptyTex }, uHitP: { value: A4() } };
    this.sHair = new Spring(); this.sCloth = new Spring(); this.sBust = new Spring(); this.sBelly = new Spring(); this.sGlute = new Spring();
    this.t1 = new V3(); this.t2 = new V3(); this.t3 = new V3(); this.t4 = new V3();
    this.blinkT = 2; this.blinking = false; this.blinkP = 0; this.hipsOff = new V3(); this.lift = 0; this.flare = 0;
    this._dirty = false; this._busy = false; this.onBusy = null; this.extras = new Map(); this.acc = new THREE.Group(); this.group.add(this.acc);
    this.fx = { pulls: [], hits: [], heat: 0 }; this.ctrl = { ik: {}, look: null, lean: null, airborne: false };
    this.mirror = false;
    const orig = this.avatar.reshape.bind(this.avatar);
    this.avatar.reshape = () => { this._beforeReshape(); orig(); this._afterReshape(); };
    const rm = this.avatar.removeProxy.bind(this.avatar);
    this.avatar._rm = rm; this.avatar.removeProxy = k => { if (String(k).startsWith('x:')) return; rm(k); };
    this._initDyn && this._initDyn();
  }
  async loadPreset(sex, race, build, keep) { return this.loadState(makeState(sex, race, build, keep)); }
  loadState(st) { this.state = mergeState(defaultState(), st); this.clearFx && this.clearFx(); return this.commit(); }
  fromJSON(j) { return this.loadState(j); }
  toJSON() { return JSON.parse(JSON.stringify(this.state)); }
  _patch() {
    const s = this.state, E = this.lib.engine;
    const tone = E.HUMAN_SKIN_TONES.find(t => t.id === s.tone) || E.HUMAN_SKIN_TONES[1];
    const skin = E.skinFor(this.lib.skins, tone.base, s.age, s.gender) || this.lib.skins[0];
    const tot = (s.african + s.asian + s.caucasian) || 1, detail = {}; for (const d of E.DETAIL_SLIDERS) detail[d.id] = 0; Object.assign(detail, s.detail);
    const b = clamp(s.skinBright, 0.5, 1.15), g = Math.round(clamp(b, 0, 1) * 255).toString(16).padStart(2, '0');
    return { gender: s.gender, age: s.age, muscle: s.muscle, weight: s.weight, height: s.height, proportions: s.proportions, cupSize: s.cupSize, firmness: s.firmness,
      african: s.african / tot, asian: s.asian / tot, caucasian: s.caucasian / tot, detail, skin, skinTint: E.multiplyHex(tone.tint, '#' + g + g + g), eyes: s.eyes, eyebrows: s.eyebrows, eyebrowColor: s.eyebrowColor, eyelashes: s.eyelashes,
      hair: s.hair, hairColor: s.hairColor, clothes: Object.values(s.clothes).filter(Boolean), garmentColors: s.garmentColors };
  }
  commit() {
    this._dirty = true;
    if (!this._busy && !this._queued) this._p = this._lite ? this._run() : this._runQueued();
    return this._p;
  }
  async _runQueued() {
    this._queued = true;
    const prev = Character._queue || Promise.resolve();
    let release = null;
    const mine = new Promise(r => { release = r; });
    Character._queue = prev.catch(() => {}).then(() => mine);
    try { await prev; } catch (e) {}
    try { await this._run(); } finally { this._queued = false; release(); }
  }
  async _run() {
    this._busy = true; this.onBusy && this.onBusy(true);
    try {
      while (this._dirty) {
        this._dirty = false;
        try {
          await this.avatar.setConfig(this._patch());
          if (this._syncWear()) this.avatar.reshape();
          this.paintDirty = true; this.onChange && this.onChange();
        } catch (e) { console.warn('rebuild', e); break; }
      }
    }
    finally { this._busy = false; this.onBusy && this.onBusy(false); }
  }
  setLimbs(p) {
    Object.assign(this.state.limbs, p); if (!this.ready) return;
    this.bones.forEach((b, i) => { b.quaternion.copy(this.restQ[i]); b.position.copy(this.restP[i]); });
    this._applyLimbScales(); this._measureRest();
  }
  bonePos(key, out = new V3()) { const i = this.idx[key]; if (i === undefined) return out.set(0, this.height * 0.5, 0); return this.bones[i].getWorldPosition(out); }
  headCenter(out = new V3()) { const i = this.idx.Head; this.bones[i].getWorldPosition(out); return out.add(this.t4.set(0, 1, 0).applyQuaternion(this.A[i]).multiplyScalar(0.095 * this.s).applyQuaternion(this.group.quaternion)); }
  toLocalPt(v) { return this.group.worldToLocal(v); }
  toWorldDir(v) { return v.applyQuaternion(this.group.quaternion); }
  toLocalDir(v) { return v.applyQuaternion(this._gqi.copy(this.group.quaternion).invert()); }

   
  _beforeReshape() { for (const b of this.avatar.bones) b.scale.set(1, 1, 1); }
  _afterReshape() {
    const bones = this.bones = this.avatar.bones, N = bones.length;
    if (!this.idx) { this._gqi = new QT(); this._index(); }
    for (let i = 0; i < N; i++) { this.restQ[i].copy(bones[i].quaternion); this.restP[i].copy(bones[i].position); }
    const gp = this.group.position.clone(), gq = this.group.quaternion.clone();
    this.group.position.set(0, 0, 0); this.group.quaternion.identity(); this.group.updateMatrixWorld(true);
    this._buildInv(); this._measureGround(); this._applyLimbScales(); this._measureRest();
    try { this._computeLandmarks(); this._buildAccessories(); } catch (e) { console.warn('landmarks', e); }
    this._postFit(); this._patchMaterials();
    this.avatar.skinMat.roughness = 0.5; this.avatar.skinMat.sheen = 0;
    this.group.position.copy(gp); this.group.quaternion.copy(gq); this.group.updateMatrixWorld(true);
    this.ready = true; this.paintDirty = true;
  }
  _index() {
    const bones = this.bones, N = bones.length; this.idx = {};
    bones.forEach((b, i) => { this.idx[b.name.replace(/^mixamorig[:_]?/i, '')] = i; });
    const map = new Map(bones.map((b, i) => [b, i]));
    this.parent = bones.map(b => (map.has(b.parent) ? map.get(b.parent) : -1));
    this.order = []; const seen = new Uint8Array(N);
    const visit = i => { if (seen[i]) return; if (this.parent[i] >= 0) visit(this.parent[i]); seen[i] = 1; this.order.push(i); };
    for (let i = 0; i < N; i++) visit(i);
    const mk = f => Array.from({ length: N }, f);
    this.restQ = mk(() => new QT()); this.restP = mk(() => new V3()); this.Wr = mk(() => new QT()); this.dirRest = mk(() => new V3());
    this.C = mk(() => new QT()); this.A = mk(() => new QT()); this.target = mk(() => new QT()); this.prevQ = mk(() => new QT());
    this.aimDir = mk(() => new V3()); this.curlV = mk(() => new V3()); this.extQ = mk(() => new QT()); this.fullQ = mk(() => new QT());
    this.hasAim = new Uint8Array(N); this.hasExt = new Uint8Array(N); this.hasCurl = new Uint8Array(N); this.hasFull = new Uint8Array(N);
    this.rpos = mk(() => new V3()); this.ov = mk(() => new QT()); this.hasOv = new Uint8Array(N);
    this.armSet = new Set(); bones.forEach((b, i) => { if (/Shoulder|Arm|Hand/.test(b.name)) this.armSet.add(i); });
    this.QI = new QT(); this.v1 = new V3(); this.v2 = new V3(); this.qR = new QT(); this.qT = new QT(); this.eul = new THREE.Euler();
    this.group.updateMatrixWorld(true);
    const P = k => (this.idx[k] !== undefined ? this.bones[this.idx[k]].getWorldPosition(new V3()) : null);
    const la = P('LeftArm'), hp = P('Hips'), ft = P('LeftFoot'), tb = P('LeftToeBase');
    this.sx = la && hp && Math.abs(la.x - hp.x) > 1e-4 ? Math.sign(la.x - hp.x) : 1;
    this.F = ft && tb && Math.abs(tb.z - ft.z) > 1e-4 ? Math.sign(tb.z - ft.z) : 1;
  }
  _buildInv() {
    const mh = this.avatar.mh, inv = new Int32Array(this.lib.pkg.manifest.vertexCount).fill(-1);
    for (let i = 0; i < mh.length; i++) if (inv[mh[i]] < 0) inv[mh[i]] = i;
    this.inv = inv;
  }
  restPos(full, out = new V3()) { const gi = this.inv[full]; const p = this.avatar.body.geometry.attributes.position; if (gi < 0) return null; return out.fromBufferAttribute(p, gi); }
  _measureGround() {
    const P = k => (this.idx[k] !== undefined ? this.bones[this.idx[k]].getWorldPosition(new V3()) : null);
    this.gA = {}; this.gT = {};
    for (const sd of ['Left', 'Right']) { const f = P(sd + 'Foot'), t = P(sd + 'ToeBase'); this.gA[sd] = f ? f.y : 0.08; this.gT[sd] = t ? t.y : null; }
  }
  _applyLimbScales() {
    const L = this.state.limbs, idx = this.idx, N = this.bones.length, D = new Array(N).fill(null), grp = new Uint8Array(N);
    const set = (key, x, y, z, g) => { const i = idx[key]; if (i === undefined) return; D[i] = [x, y, z]; if (g) grp[i] = 1; };
    for (const sd of ['Left', 'Right']) {
      set(sd + 'Shoulder', 1, L.shoulderW, 1); set(sd + 'Arm', L.armThick, L.armLen, L.armThick); set(sd + 'ForeArm', L.armThick, L.armLen, L.armThick); set(sd + 'Hand', L.hand, L.hand, L.hand, 1);
      set(sd + 'UpLeg', L.thighThick, L.legLen, L.thighThick); set(sd + 'Leg', L.calfThick, L.legLen, L.calfThick); set(sd + 'Foot', L.footW, L.foot, L.footW, 1);
    }
    set('Neck', L.neckThick, L.neckLen, L.neckThick); set('Head', L.head, L.head, L.head, 1);
    const A = new Array(N);
    for (const i of this.order) {
      const p = this.parent[i], Ap = p >= 0 ? A[p] : [1, 1, 1]; let d = D[i];
      if (!d && p >= 0 && grp[p]) { d = D[p]; grp[i] = 1; } if (!d) d = [1, 1, 1];
      this.bones[i].scale.set(d[0] / Ap[0], d[1] / Ap[1], d[2] / Ap[2]); A[i] = d;
    }
    this.group.updateMatrixWorld(true);
  }
  _measureRest() {
    const bones = this.bones, idx = this.idx, N = bones.length;
    for (const i of this.order) {
      const p = this.parent[i];
      if (p >= 0) this.Wr[i].copy(this.Wr[p]).multiply(this.restQ[i]); else this.Wr[i].copy(this.restQ[i]);
      this.dirRest[i].set(0, 1, 0).applyQuaternion(this.Wr[i]); bones[i].getWorldPosition(this.rpos[i]); this.A[i].copy(this.Wr[i]);
    }
    const g = this.avatar.body.geometry; g.computeBoundingBox(); this.height = g.boundingBox.max.y; this.s = this.height / 1.72;
    const P = k => this.rpos[idx[k]]; const s = this.s;
    this.att = null;
    const att = (bone, w) => { const i = idx[bone]; return { i, off: w.clone().sub(this.rpos[i]).applyQuaternion(this.Wr[i].clone().invert()) }; };
    const nv = this.restPos(4116, new V3()) || new V3(0, this.height * .59, .12 * s); this.navelRest = nv.clone();
    const yC = this.crotchY(), yShoulder = P('LeftArm').y; this.LM = { yCrotch: yC, yBust: yShoulder - 0.205 * s };
    const cxB = 0.088 * s, yB = this.LM.yBust, zB = this._surfZ(cxB, yB, true) - 0.012 * this.F, yBel = nv.y, zBel = this._surfZ(0, yBel, true) - 0.02 * this.F;
    const yGl = yC + 0.035 * s, zGl = this._surfZ(0.09 * s, yGl, false) + 0.02 * this.F;
    this.att = { head: att('Head', this.headCenterRest()), hips: att('Hips', new V3(0, yC + 0.12 * s, 0)),
      bustL: att('Spine2', new V3(this.sx * cxB, yB, zB)), bustR: att('Spine2', new V3(-this.sx * cxB, yB, zB)), belly: att('Spine', new V3(0, yBel, zBel)),
      gluteL: att('Hips', new V3(this.sx * 0.09 * s, yGl, zGl)), gluteR: att('Hips', new V3(-this.sx * 0.09 * s, yGl, zGl)) };
    this.hipsOff.set(0, 0, 0);
  }
  crotchY() {
    const pos = this.avatar.body.geometry.attributes.position.array, s = this.s; let yC = Infinity;
    for (let v = 0; v < pos.length; v += 3) if (Math.abs(pos[v]) < 0.006 * s && pos[v + 1] > 0.4 * this.height && pos[v + 1] < 0.6 * this.height) yC = Math.min(yC, pos[v + 1]);
    return isFinite(yC) ? yC : this.height * 0.47;
  }
  _surfZ(cx, cy, front, r = 0.03) {
    const pos = this.avatar.body.geometry.attributes.position.array, F = this.F; let best = null;
    for (let v = 0; v < pos.length; v += 3) if (Math.abs(pos[v] - cx) < r && Math.abs(pos[v + 1] - cy) < r) { const z = pos[v + 2] * F; if (best === null || (front ? z > best : z < best)) best = z; }
    return (best === null ? (front ? 0.1 : -0.1) : best) * F;
  }
  headCenterRest() { const i = this.idx.Head; return this.rpos[i].clone().add(this.dirRest[i].clone().multiplyScalar(0.095 * this.s)); }
  _att(a, out) { out.copy(a.off).applyQuaternion(this.A[a.i]).add(this.bones[a.i].getWorldPosition(this.t3)); return this.group.worldToLocal(out); }

   
  _wearList() {
    const s = this.state, out = [], lib = this.lib, fem = s.gender < .5;
    const add = (slot, id) => { if (!id) return; const it = lib.pack.items.get(id); if (it) it.parts.forEach(p => out.push({ key: 'x:' + slot + ':' + p.name, slot, it, p })); };
    const w = s.wear;
    add('uw', w.uw); add('legwear', w.legwear);
    if (!s.clothes.outfit) { add('top', w.top); add('bottom', w.bottom); }
    add('gloves', w.gloves); add('shoes2', w.shoes2); add('glasses', w.glasses); add('beard', w.beard); add('nails', w.nails); add('toenails', w.toenails); add('hat2', w.hat2);
    if (s.clothes.outfit) add('outfit2', null);
    return out;
  }
  _syncWear() {
    const want = this._wearList(), wantKeys = new Set(want.map(x => x.key)); let changed = false;
    for (const [k, rec] of [...this.avatar.proxies.entries()]) if (k.startsWith('x:') && (!wantKeys.has(k) || rec.stale)) { if (rec.clothMesh) { rec.clothMesh.removeFromParent(); rec.clothMesh.geometry.dispose(); rec.clothMesh.material.dispose(); } this.avatar._rm(k); changed = true; }
    for (const w of want) {
      const old = this.avatar.proxies.get(w.key);
      if (old) { this._tintRec(old, w); continue; }
      const rec = this._makeRec(w); this.avatar.proxies.set(w.key, rec); this.group.add(rec.mesh); changed = true;
    }
    return changed;
  }
  _tintRec(rec, w) { const c = this.state.wearColor[w.slot]; if (c) rec.mesh.material.color.set(c); else if (w.it.tint) rec.mesh.material.color.setRGB(...w.p.color); if (w.slot === 'nails') rec.mesh.material.color.set(this.state.nailColor); if (w.slot === 'toenails') rec.mesh.material.color.set(this.state.toeColor); if (rec.clothMesh) rec.clothMesh.material.color.copy(rec.mesh.material.color); }
  _makeRec(w) {
    const { p, it, slot } = w, n = p.n, mh = this.avatar.mh;
    
    const refs = Uint16Array.from(p._refs), refw = new Float32Array(n * 3), offs = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = p._w8[i * 2] / 8192, b = p._w8[i * 2 + 1] / 8192; refw[i * 3] = a; refw[i * 3 + 1] = b; refw[i * 3 + 2] = 1 - a - b; for (let k = 0; k < 3; k++) offs[i * 3 + k] = p._offs[i * 3 + k] * p.osc; }
    
    const bg = this.avatar.body.geometry, bsi = bg.attributes.skinIndex.array, bsw = bg.attributes.skinWeight.array, inv = this.inv;
    const SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
    const acc = new Map();
    for (let i = 0; i < n; i++) {
      acc.clear();
      for (let k = 0; k < 3; k++) {
        const w3 = refw[i * 3 + k]; if (w3 < 1e-3) continue; let gi = inv[refs[i * 3 + k]];
        if (gi < 0) { gi = inv[refs[i * 3]]; if (gi < 0) continue; }
        for (let j = 0; j < 4; j++) { const wv = bsw[gi * 4 + j]; if (wv > 0) acc.set(bsi[gi * 4 + j], (acc.get(bsi[gi * 4 + j]) || 0) + wv * w3); }
      }
      const arr = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4); let sum = 0; arr.forEach(a => sum += a[1]);
      if (!sum) { arr.length = 0; arr.push([0, 1]); sum = 1; }
      arr.forEach((a, j) => { SI[i * 4 + j] = a[0]; SW[i * 4 + j] = a[1] / sum; });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const uv = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) uv[i] = p._uv[i] / 65535;
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
    geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(p._idx), 1));
    const isHair = !!it.hair, tex = partTexture(p, this.lib.anisotropy);
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(...p.color), roughness: isHair ? .6 : slot === 'glasses' ? .25 : slot === 'nails' || slot === 'toenails' ? .2 : .82, metalness: 0, side: p.cull && !p.alpha && !isHair ? THREE.FrontSide : THREE.DoubleSide, vertexColors: false });
    if (p.alpha || isHair) { mat.alphaTest = .45; mat.alphaToCoverage = true; if (!p.alpha) mat.alphaTest = 0; }
    if (p.transparent && !p.alpha && slot === 'glasses') { mat.transparent = true; mat.opacity = .55; mat.depthWrite = false; }
    if (!tex && it.tint) mat.color.setRGB(...p.color);
    const mesh = new THREE.SkinnedMesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = (isHair ? 'hair-' : 'clothes-') + it.id;
    const lo = FIT_LOOSE[it.fit] || 0;
    mesh.userData.hv = slot === 'beard' ? { kind: -1 } : isHair ? { kind: 1, loose: 0 } : (slot === 'glasses' || slot === 'nails' || slot === 'toenails' || slot === 'gloves') ? { kind: -1 } : { kind: 2, loose: lo };
    mesh.userData.layer = slot;
    const rec = { meta: { kind: 'clothes', id: it.id + ':' + p.name, scale: p.scale, tintable: false }, mesh, refs, refw, offs, seams: undefined, x: true, slot, it };
    if (it.cloth) rec.clothPending = true;
    this._tintRec(rec, w);
    return rec;
  }
  _postFit() {
    
    const pr = this.avatar.proxies, hasShoes = !!this.state.clothes.shoes || !!this.state.wear.shoes2, hasSock = [...pr.keys()].some(k => k.startsWith('x:legwear'));
    const hasUw = [...pr.keys()].some(k => k.startsWith('x:uw'));
    for (const [k, rec] of pr) {
      let d = 0;
      if (k.startsWith('x:legwear') && hasShoes) d = -0.0032;
      else if (k.startsWith('x:top') || k.startsWith('x:bottom')) d = hasUw ? 0.0022 : 0.0005;
      else if (k.startsWith('x:uw')) d = 0.0003; else if (k.startsWith('x:gloves')) d = 0.0022; else if (k.startsWith('x:shoes2')) d = hasSock ? 0.005 : 0.0025;
      else if (rec.meta && rec.meta.kind === 'clothes' && !rec.x) { if (/^shoes/i.test(rec.meta.id) || (this.lib.catalog.clothes.find(c => c.id === rec.meta.id) || {}).slot === 'shoes') d = hasSock ? 0.005 : 0.0025; else if (hasUw) d = 0.002; }
      const g = rec.mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal;
      if (d) for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * d, pos.getY(i) + nor.getY(i) * d, pos.getZ(i) + nor.getZ(i) * d);
      if (rec.x) this._morphPush(rec);
      pos.needsUpdate = true;
    }
  }
  _morphPush(rec) {
    // DISABLED (2026-12-26): lab-verified (diag113/114) that pushing bind verts
    // against the body SDF tears tight cloth (suitie sleeves shredded at idle
    // with push ON in both signed and parity variants, clean with it OFF) and
    // does not fix the leggings chord hole (diag96/111). Pack-side clearance
    // plus sim capsules carry collision instead.
    return;
    // Push cloth verts out of the ACTUAL (morphed) body surface using an exact
    // triangle SDF in bind space. Pack clearance is fitted to the neutral base,
    // but gender/build morphs move the surface by up to ~20mm (female calf),
    // enough to poke through tight items. Vertex-nearest SDF lies on thin
    // limbs (shin front) — triangle SDF is exact everywhere.
    const bg = this.avatar.body.geometry, bp = bg.attributes.position, bnA = bg.attributes.normal;
    if (!bp || !bnA) return;
    if (!this._triHash || this._triHashSrc !== bg) {
      const cell = 0.04, hash = new Map(), tris = [];
      const idxA = bg.index ? bg.index.array : null;
      const nT = idxA ? idxA.length / 3 : bp.count / 3;
      for (let t = 0; t < nT; t++) {
        const a = idxA ? idxA[t * 3] : t * 3, b = idxA ? idxA[t * 3 + 1] : t * 3 + 1, c = idxA ? idxA[t * 3 + 2] : t * 3 + 2;
        const cx = (bp.getX(a) + bp.getX(b) + bp.getX(c)) / 3, cy = (bp.getY(a) + bp.getY(b) + bp.getY(c)) / 3, cz = (bp.getZ(a) + bp.getZ(b) + bp.getZ(c)) / 3;
        tris.push(a, b, c);
        const k = Math.floor(cx / cell) + ',' + Math.floor(cy / cell) + ',' + Math.floor(cz / cell);
        let arr = hash.get(k); if (!arr) { arr = []; hash.set(k, arr); } arr.push(tris.length / 3 - 1);
      }
      this._triHash = hash; this._triHashSrc = bg; this._bodyTris = tris; this._triCell = cell;
    }
    const hash = this._triHash, tris = this._bodyTris, cell = this._triCell;
    const pos = rec.mesh.geometry.attributes.position;
    const cp = (px, py, pz, a, b, c) => {
      const ax = bp.getX(a), ay = bp.getY(a), az = bp.getZ(a);
      const bx = bp.getX(b), by = bp.getY(b), bz = bp.getZ(b);
      const cx2 = bp.getX(c), cy2 = bp.getY(c), cz2 = bp.getZ(c);
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx2 - ax, acy = cy2 - ay, acz = cz2 - az;
      const apx = px - ax, apy = py - ay, apz = pz - az;
      const d00 = abx * abx + aby * aby + abz * abz, d01 = abx * acx + aby * acy + abz * acz, d11 = acx * acx + acy * acy + acz * acz;
      const d20 = apx * abx + apy * aby + apz * abz, d21 = apx * acx + apy * acy + apz * acz;
      const den = d00 * d11 - d01 * d01;
      let u = 0, v = 0, w = 1;
      if (Math.abs(den) > 1e-18) { v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den; u = 1 - v - w; }
      let qx, qy, qz, uu, vv, ww;
      if (u >= 0 && v >= 0 && w >= 0) {
        qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; uu = u; vv = v; ww = w;
      } else {
        let bd = 1e18; qx = ax; qy = ay; qz = az; uu = 1; vv = 0; ww = 0;
        const seg = (x0, y0, z0, x1, y1, z1, ua, ub, uc, va, vb, vc) => {
          const ex = x1 - x0, ey = y1 - y0, ez = z1 - z0;
          const ee = ex * ex + ey * ey + ez * ez;
          let t = ee > 1e-18 ? ((px - x0) * ex + (py - y0) * ey + (pz - z0) * ez) / ee : 0;
          t = Math.max(0, Math.min(1, t));
          const q2x = x0 + ex * t, q2y = y0 + ey * t, q2z = z0 + ez * t;
          const dd = (px - q2x) * (px - q2x) + (py - q2y) * (py - q2y) + (pz - q2z) * (pz - q2z);
          if (dd < bd) { bd = dd; qx = q2x; qy = q2y; qz = q2z; uu = ua + (va - ua) * t; vv = ub + (vb - ub) * t; ww = uc + (vc - uc) * t; }
        };
        seg(ax, ay, az, bx, by, bz, 1, 0, 0, 0, 1, 0);
        seg(bx, by, bz, cx2, cy2, cz2, 0, 1, 0, 0, 0, 1);
        seg(cx2, cy2, cz2, ax, ay, az, 0, 0, 1, 1, 0, 0);
      }
      return [qx, qy, qz, uu, vv, ww];
    };
    // Inside/outside by ray-crossing parity along the surface normal --
    // robust at concave creases (ankle front, armpits, elbow) where the
    // interpolated-normal sign lies about which side of the sheet the
    // point is on (closest triangle may belong to the adjacent sheet).
    const _mtHit = (ox, oy, oz, dx, dy, dz, a, b, c) => {
      const ax = bp.getX(a), ay = bp.getY(a), az = bp.getZ(a);
      const e1x = bp.getX(b) - ax, e1y = bp.getY(b) - ay, e1z = bp.getZ(b) - az;
      const e2x = bp.getX(c) - ax, e2y = bp.getY(c) - ay, e2z = bp.getZ(c) - az;
      const pvx = dy * e2z - dz * e2y, pvy = dz * e2x - dx * e2z, pvz = dx * e2y - dy * e2x;
      const det = e1x * pvx + e1y * pvy + e1z * pvz;
      if (Math.abs(det) < 1e-12) return false;
      const tvx = ox - ax, tvy = oy - ay, tvz = oz - az;
      const inv = 1 / det;
      const u = (tvx * pvx + tvy * pvy + tvz * pvz) * inv;
      if (u < -1e-9 || u > 1 + 1e-9) return false;
      const qx = tvy * e1z - tvz * e1y, qy = tvz * e1x - tvx * e1z, qz = tvx * e1y - tvy * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < -1e-9 || u + v > 1 + 1e-9) return false;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      return t > 1e-6;
    };
    const _insideParity = (px, py, pz, nx, ny, nz) => {
      const seen = new Set();
      for (let s = 1; s <= 16; s++) {
        const t = s * 0.02;
        const sx = Math.floor((px + nx * t) / cell), sy = Math.floor((py + ny * t) / cell), sz = Math.floor((pz + nz * t) / cell);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = hash.get((sx + dx) + ',' + (sy + dy) + ',' + (sz + dz));
          if (arr) for (const ti of arr) seen.add(ti);
        }
      }
      let cnt = 0;
      for (const ti of seen) {
        if (_mtHit(px, py, pz, nx, ny, nz, tris[ti * 3], tris[ti * 3 + 1], tris[ti * 3 + 2])) cnt++;
      }
      return (cnt % 2) === 1;
    };
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell);
        let bd2 = 1e18, bq = null;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = hash.get((cx + dx) + ',' + (cy + dy) + ',' + (cz + dz));
          if (!arr) continue;
          for (const ti of arr) {
            const a = tris[ti * 3], b = tris[ti * 3 + 1], c = tris[ti * 3 + 2];
            const q = cp(px, py, pz, a, b, c);
            const dd = (px - q[0]) * (px - q[0]) + (py - q[1]) * (py - q[1]) + (pz - q[2]) * (pz - q[2]);
            if (dd < bd2) { bd2 = dd; bq = [q, a, b, c]; }
          }
        }
        if (!bq) continue;
        const [q, a, b, c] = bq;
        let nx = bnA.getX(a) * q[3] + bnA.getX(b) * q[4] + bnA.getX(c) * q[5];
        let ny = bnA.getY(a) * q[3] + bnA.getY(b) * q[4] + bnA.getY(c) * q[5];
        let nz = bnA.getZ(a) * q[3] + bnA.getZ(b) * q[4] + bnA.getZ(c) * q[5];
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        const ud = Math.sqrt(bd2);
        let sdist = (px - q[0]) * nx + (py - q[1]) * ny + (pz - q[2]) * nz;
        let inside = sdist < 0;
        if (ud < 0.035) {
          inside = _insideParity(px, py, pz, nx, ny, nz);
          sdist = inside ? -ud : ud;
        }
        if (sdist < 0.010) {
          const push = Math.min(0.010 - sdist, 0.04);
          let dx = nx, dy = ny, dz = nz;
          if (inside && ud > 1e-9) { dx = (q[0] - px) / ud; dy = (q[1] - py) / ud; dz = (q[2] - pz) / ud; }
          pos.setXYZ(i, px + dx * push, py + dy * push, pz + dz * push);
        }
      }
    }
  }
  _patchMaterials() {
    const E = this.lib.engine;
    this.group.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const n = o.name || ''; let kind = -1, loose = 0, bodyMat = false;
      if (o.userData.hv) { kind = o.userData.hv.kind; loose = o.userData.hv.loose || 0; }
      else if (n === 'body') { kind = 0; bodyMat = true; }
      else if (n.startsWith('hair-')) kind = 1;
      else if (n.startsWith('clothes-')) {
        const id = n.slice(8), info = E.clothingInfo(id), slot = info && info.slot;
        if (slot === 'outfit') { kind = 2; loose = /dress|gown|skirt|abaya|jalabiya|maxi|camisole|halter|tiered|fluted|ruffle|cut_out|keyhole|shift|strapless|bodice/.test(id) ? 1 : /suit|casual|work|dinner|coat|jacket/.test(id) ? 0.28 : 0.1; }
        else if (slot === 'headwear') kind = 1; else if (slot === 'shoes') kind = -1;
      }
      if (kind < 0) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (this.patched.has(m)) { const r = this.patched.get(m); r.uKind.value = kind; r.uLoose.value = loose; continue; }
        const rec = { uKind: { value: kind }, uLoose: { value: loose } };
        this.patched.set(m, rec);
        const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
        m.onBeforeCompile = (sh, rd) => {
          prev && prev.call(m, sh, rd);
          Object.assign(sh.uniforms, this.U, rec); if (bodyMat) Object.assign(sh.uniforms, this.UB);
          sh.vertexShader = sh.vertexShader.replace('void main() {', GLSL_DECL + '\nvoid main() {').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + GLSL_BODY);
          if (bodyMat) sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_DECL + 'void main() {').replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAP).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGH);
          else sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vHvPos;\nvoid main() {');
        };
        m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + (bodyMat ? '|hl2b' : '|hl2');
        m.needsUpdate = true;
      }
    });
  }

   
  _physics(dt) {
    const U = this.U, st = this.state, ph = st.phys, t = this._time, s = this.s;
    U.uTime.value = t; U.uStr.value.set(ph.hair, ph.cloth, ph.body);
    const q = this._gqi.copy(this.group.quaternion).invert();
    U.uWind.value.set(Math.sin(t * 0.7) * 0.5 + 0.8, 0.05, Math.cos(t * 0.5) * 0.35).multiplyScalar(ph.wind * 0.7).applyQuaternion(q);
    const p = this.t2, W = this.group.position;
    this._att(this.att.head, U.uHeadC.value); this.t1.copy(U.uHeadC.value).applyQuaternion(this.group.quaternion).add(W);
    this.sHair.step(this.t1, dt, 38, 5.5, 1.0, 0.07 * s); U.uHairLag.value.copy(this.sHair.x).applyQuaternion(q);
    this._att(this.att.hips, U.uHipC.value); this.t1.copy(U.uHipC.value).applyQuaternion(this.group.quaternion).add(W);
    this.sCloth.step(this.t1, dt, 30, 4.2, 1.0, 0.1 * s); U.uClothLag.value.copy(this.sCloth.x).applyQuaternion(q);
    const tgtFlare = this.speedNow > 2.2 ? 0.04 : this.speedNow > 0.5 ? 0.02 : 0;
    this.flare += (tgtFlare - this.flare) * Math.min(1, dt * 4); U.uFlare.value = this.flare * s;
    this._att(this.att.bustL, U.uBustL.value); this._att(this.att.bustR, U.uBustR.value);
    p.copy(U.uBustL.value).add(U.uBustR.value).multiplyScalar(0.5).applyQuaternion(this.group.quaternion).add(W);
    this.sBust.step(p, dt, 150, 4.2, 0.95, 0.03 * s);
    const bustF = (0.25 + st.cupSize * 1.1) * (1 - st.gender * 0.75) * (1.15 - st.firmness * 0.6) + st.gender * st.weight * 0.25;
    U.uBustOff.value.copy(this.sBust.x).applyQuaternion(q).multiplyScalar(bustF * ph.body);
    this._att(this.att.belly, U.uBellyC.value); p.copy(U.uBellyC.value).applyQuaternion(this.group.quaternion).add(W);
    this.sBelly.step(p, dt, 85, 5, 1.0, 0.035 * s);
    const bellyF = 0.15 + Math.max(0, st.weight - 0.35) * 1.2 + Math.max(0, st.detail.belly || 0) * 0.9;
    U.uBellyOff.value.copy(this.sBelly.x).applyQuaternion(q).multiplyScalar(bellyF * ph.body);
    this._att(this.att.gluteL, U.uGluteL.value); this._att(this.att.gluteR, U.uGluteR.value);
    p.copy(U.uGluteL.value).add(U.uGluteR.value).multiplyScalar(0.5).applyQuaternion(this.group.quaternion).add(W);
    this.sGlute.step(p, dt, 120, 4, 0.9, 0.025 * s);
    const gluteF = 0.2 + st.weight * 0.9 + (st.detail.buttocks || 0) * 0.5;
    U.uGluteOff.value.copy(this.sGlute.x).applyQuaternion(q).multiplyScalar(Math.max(0, gluteF) * ph.body);
    const mus = clamp((st.muscle - 0.3) / 0.7, 0, 1), Wm = 0.013 * mus * mus * ph.body, M = U.uMuscle.value;
    const B = k => this.group.worldToLocal(this.bones[this.idx[k]].getWorldPosition(new V3()));
    let n = 0;
    for (const side of ['Left', 'Right']) {
      const a = B(side + 'Arm'), f = B(side + 'ForeArm'), h = B(side + 'Hand'), u1 = f.clone().sub(a).normalize(), u2 = h.clone().sub(f).normalize();
      const flex = clamp((1 - u1.dot(u2)) * 2.2, 0, 1); M[n].set(...a.lerp(f, 0.42).toArray(), Wm * (0.3 + 0.9 * flex)); n++;
    }
    for (const side of ['Left', 'Right']) {
      const u = B(side + 'UpLeg'), k = B(side + 'Leg'), f = B(side + 'Foot'), d1 = k.clone().sub(u).normalize(), d2 = f.clone().sub(k).normalize();
      const flex = clamp((1 - d1.dot(d2)) * 1.6, 0, 1);
      M[n].set(...u.lerp(k, 0.5).toArray(), Wm * (0.7 + 0.5 * flex)); n++; M[n].set(...k.lerp(f, 0.35).toArray(), Wm * 0.8 * (0.55 + 0.45 * flex)); n++;
    }
  }
  _blink(dt) {
    this.blinkT -= dt;
    if (!this.blinking && this.blinkT <= 0) { this.blinking = true; this.blinkP = 0; }
    if (this.blinking) {
      this.blinkP += dt / 0.17; const v = this.blinkP < 1 ? Math.sin(this.blinkP * Math.PI) : 0;
      this.avatar.setExpression('eyeBlinkLeft', v); this.avatar.setExpression('eyeBlinkRight', v);
      if (this.blinkP >= 1) { this.blinking = false; this.blinkT = 2 + Math.random() * 4.5; }
    }
  }
  setMood(m, k = 1) { this.mood = m; if (m) this.avatar.setMood(m, k); else this.avatar.setMood('neutral', 0); }


   
  _vp() { return this.avatar.body.geometry.attributes.position.array; }
  _surf(x, y, front, r, zmin) {
    const pos = this._vp(), F = this.F; let best = null, bz = 0, bi = -1;
    for (let v = 0; v < pos.length; v += 3) {
      if (Math.abs(pos[v] - x) < r && Math.abs(pos[v + 1] - y) < r) { const z = pos[v + 2] * F; if (best === null || (front ? z > bz : z < bz)) { bz = z; best = v; bi = v / 3; } }
    }
    if (best === null) return new V3(x, y, (front ? 0.1 : -0.1) * this.s * F);
    return new V3(pos[best], pos[best + 1], pos[best + 2]);
  }
  _computeLandmarks() {
    const s = this.s, sx = this.sx, F = this.F, idx = this.idx, L = {};
    const posH = this._vp();
    let crownY = -1e9, chinY = 1e9;
    for (let v = 1; v < posH.length; v += 3) if (posH[v] > crownY) crownY = posH[v];
    for (let v = 0; v < posH.length; v += 3) { const px = posH[v], py = posH[v + 1]; if (Math.abs(px) < 0.025 * s && posH[v + 2] * F > 0.1 * s && py > crownY - 0.3 * s && py < chinY) chinY = py; }
    let hb = this.rpos[idx.Head].y, hl = Math.max(0.15, this.height - hb);
    if (chinY < 1e8 && crownY > chinY) { hb = chinY; hl = Math.min(0.3 * s, Math.max(0.14 * s, crownY - chinY)); }
    L.hb = hb; L.hl = hl;
    const at = (f) => hb + f * hl, band = 0.011 * s;
    const nose = this._surf(0, at(0.34), true, 0.012 * s, 0); L.noseTip = nose;
    L.nostril = [1, -1].map(sd => { const p = this._surf(sx * sd * 0.017 * s, nose.y - 0.006 * s, true, band * .8); p.x = sx * sd * (Math.abs(p.x) + .002 * s) ; p.z -= .004 * s * F; return p; });
    L.septum = new V3(0, nose.y - 0.014 * s, nose.z - 0.012 * s * F);
    L.lipLow = this._surf(0, at(0.16), true, band * .8); L.lipUp = this._surf(0, at(0.28), true, band * .8);
    L.lipSide = [1, -1].map(sd => this._surf(sx * sd * 0.013 * s, at(0.18), true, band * .7));
    L.mouthC = this._surf(0, at(0.22), true, band * .8);
    L.mouthCorner = [1, -1].map(sd => this._surf(sx * sd * 0.027 * s, at(0.22), true, band));
    L.brow = [1, -1].map(sd => this._surf(sx * sd * 0.034 * s, at(0.52), true, band));
    L.eye = [1, -1].map(sd => this._surf(sx * sd * 0.031 * s, at(0.42), true, band));
    L.cheek = [1, -1].map(sd => this._surf(sx * sd * 0.052 * s, at(0.39), true, band * 1.5));
    L.chin = this._surf(0, at(0.05), true, band);
    L.forehead = this._surf(0, at(0.72), true, band);
    
    const pos = this._vp(); L.ear = [];
    for (const sd of [1, -1]) {
      let lobe = null, top = null, out = null;
      for (let v = 0; v < pos.length; v += 3) {
        const x = pos[v] * sx * sd, y = pos[v + 1], z = pos[v + 2] * F; if (x < 0.058 * s || y < at(0.1) || y > at(0.75) || Math.abs(z) > 0.12 * s) continue;
        if (!lobe || y < lobe.y) lobe = { y, v }; if (!top || y > top.y) top = { y, v }; if (!out || x > out.x) out = { x, v };
      }
      const P = o => o ? new V3(pos[o.v], pos[o.v + 1], pos[o.v + 2]) : new V3(sd * sx * 0.07 * s, at(0.4), 0);
      L.ear.push({ lobe: P(lobe), top: P(top), out: P(out) });
    }
    
    L.nip = [1, -1].map(sd => {
      let best = null; const yB = this.LM.yBust;
      for (let v = 0; v < pos.length; v += 3) { const x = pos[v] * sx * sd; if (x < 0.03 * s || x > 0.14 * s || Math.abs(pos[v + 1] - yB) > 0.07 * s) continue; const z = pos[v + 2] * F; if (best === null || z > best.z) best = { z, v }; }
      return best ? new V3(pos[best.v], pos[best.v + 1], pos[best.v + 2]) : new V3(sd * sx * 0.085 * s, yB, 0.12 * s * F);
    });
    L.navel = this.navelRest.clone();
    L.glute = [1, -1].map(sd => this._surf(sx * sd * 0.085 * s, this.LM.yCrotch + 0.06 * s, false, 0.03 * s));
    L.belly = this._surf(0, L.navel.y - 0.06 * s, true, 0.02 * s);
    L.shoulder = [1, -1].map(sd => this.rpos[idx[sd > 0 ? 'LeftArm' : 'RightArm']].clone());
    this.LMK = L;
  }
  _boneLocal(i, p) { const m = this._bm || (this._bm = new THREE.Matrix4()); m.copy(this.avatar.skeleton.boneInverses[i]).multiply(this.avatar.body.bindMatrix); return p.clone().applyMatrix4(m); }
  
  _slice(key, tFrac, maxR) {
    const i = this.idx[key], pos = this._vp(), s = this.s, ci = this.bones[i].children.find(c => c.isBone), len = ci ? ci.position.length() * 1 : 0.2 * s;
    const mtx = new THREE.Matrix4().copy(this.avatar.skeleton.boneInverses[i]).multiply(this.avatar.body.bindMatrix);
    const v = new V3(); let n = 0, cx = 0, cz = 0, y0 = tFrac * len; const pts = [];
    for (let k = 0; k < pos.length; k += 3) {
      v.set(pos[k], pos[k + 1], pos[k + 2]).applyMatrix4(mtx);
      if (Math.abs(v.y - y0) < 0.009 * s && Math.hypot(v.x, v.z) < maxR) { pts.push(v.x, v.z); cx += v.x; cz += v.z; n++; }
    }
    if (!n) return { c: new V3(0, y0, 0), rx: 0.03 * s, rz: 0.03 * s, bone: i };
    cx /= n; cz /= n; let rx = 0, rz = 0; for (let k = 0; k < pts.length; k += 2) { rx = Math.max(rx, Math.abs(pts[k] - cx)); rz = Math.max(rz, Math.abs(pts[k + 1] - cz)); }
    return { c: new V3(cx, y0, cz), rx, rz, bone: i, len };
  }

   
  _clearAcc() { for (const c of [...this.acc.children]) this.acc.remove(c); this.accObjs = (this.accObjs || []); for (const o of this.accObjs) { o.parent && o.parent.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); }); } this.accObjs = []; }
  _metal(kind) {
    const M = { gold: [0xe6b94a, .28], silver: [0xdadde2, .22], rose: [0xe0a090, .3], black: [0x1b1b20, .35], titan: [0x8a8f98, .32], steel: [0xbfc3c9, .25] }[kind] || [0xdadde2, .22];
    return new THREE.MeshStandardMaterial({ color: M[0], metalness: 1, roughness: M[1], envMapIntensity: 1.4 });
  }
  _gem(c) { return new THREE.MeshPhysicalMaterial({ color: c || 0xd8223a, roughness: .08, metalness: 0, transmission: .0, clearcoat: 1, envMapIntensity: 1.6 }); }
  _attach(boneKey, worldRest, obj, quatLocal) {
    const i = this.idx[boneKey]; obj.position.copy(this._boneLocal(i, worldRest)); if (quatLocal) obj.quaternion.copy(quatLocal);
    this.bones[i].add(obj); this.accObjs.push(obj); return obj;
  }
  _dirQ(dirRestWorld, boneIdx) { 
    const q = new QT().setFromUnitVectors(new V3(0, 0, 1), dirRestWorld.clone().normalize());
    const wq = this.Wr[boneIdx].clone().invert(); return wq.multiply(q);
  }
  _ringMesh(R, tube, mat, sx = 1, sz = 1) { const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 10, 40), mat); m.castShadow = true; return m; }
  _buildAccessories() {
    this._clearAcc(); const st = this.state, L = this.LMK, s = this.s, F = this.F, sx = this.sx, idx = this.idx;
    const front = new V3(0, 0, F);
    for (const p of st.piercings) {
      const mat = this._metal(p.metal || 'silver'), size = (p.size || 1) * s; let g = new THREE.Group();
      const stud = (r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat); return m; };
      const ring = (R, t) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R, t, 10, 36), mat); return m; };
      const bar = (len, r, ball) => { const gg = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat); c.rotation.z = Math.PI / 2; gg.add(c); const a = stud(ball), b = stud(ball); a.position.x = -len / 2; b.position.x = len / 2; gg.add(a, b); return gg; };
      let pos = null, bone = 'Head', q = null, side = p.side === 'R' ? 1 : 0;
      const sd = (side ? -1 : 1);
      switch (p.type) {
        case 'nostril': pos = L.nostril[side].clone(); g.add(p.style === 'ring' ? ring(0.0068 * size, 0.0011 * size) : stud(0.0022 * size)); if (p.style === 'ring') g.rotation.y = Math.PI / 2; if (p.gem) { const gm = new THREE.Mesh(new THREE.SphereGeometry(.0019 * size, 12, 8), this._gem(p.gem)); g.add(gm); } break;
        case 'septum': pos = L.septum.clone(); { const r = ring(0.0085 * size, 0.0012 * size); r.rotation.x = Math.PI / 2; r.position.y = -0.003 * size; g.add(r); } break;
        case 'brow': pos = L.brow[side].clone().add(new V3(0, 0.002 * s, 0)); { const b = bar(0.011 * size, 0.0009 * size, 0.0021 * size); b.rotation.z = -sd * 0.7; g.add(b); } break;
        case 'lip': pos = L.lipLow.clone().add(new V3(sd * 0.011 * s, -0.004 * s, 0)); g.add(ring(0.0065 * size, 0.0011 * size)); g.rotation.y = 0; break;
        case 'labret': pos = L.lipLow.clone().add(new V3(0, -0.009 * s, 0.0)); g.add(stud(0.0026 * size)); break;
        case 'monroe': pos = L.lipUp.clone().add(new V3(sd * -0.014 * s, 0.0, 0)); g.add(stud(0.0022 * size)); break;
        case 'tongue': break;
        case 'ear_lobe': pos = L.ear[side].lobe.clone().add(new V3(0, 0.0045 * s, 0)); if (p.style === 'hoop') { const r = ring(0.0095 * size, 0.0011 * size); r.rotation.y = Math.PI / 2; r.position.y = -0.0085 * size; g.add(r); } else if (p.style === 'drop') { g.add(stud(.0022 * size)); const gm = new THREE.Mesh(new THREE.OctahedronGeometry(.0042 * size), this._gem(p.gem || 0x9be3ff)); gm.scale.y = 1.7; gm.position.y = -.011 * size; g.add(gm); const ch = new THREE.Mesh(new THREE.CylinderGeometry(.0004 * size, .0004 * size, .008 * size, 6), mat); ch.position.y = -.0055 * size; g.add(ch); } else { g.add(stud(0.0033 * size)); } pos.x += sd * -0 ; g.userData.out = sd; break;
        case 'ear_helix': pos = L.ear[side].top.clone().add(new V3(0, -0.006 * s, 0)); { const r = ring(0.0072 * size, 0.0011 * size); r.rotation.x = Math.PI / 2; g.add(r); } break;
        case 'ear_tragus': pos = L.ear[side].out.clone().add(new V3(sd * -0.001 * s, -0.012 * s, 0.012 * s * F)); g.add(stud(0.0022 * size)); break;
        case 'ear_industrial': { const a = L.ear[side].top.clone().add(new V3(0, -0.004 * s, 0.012 * s * F)), b = L.ear[side].top.clone().add(new V3(0, -0.004 * s, -0.012 * s * F)); pos = a.clone().add(b).multiplyScalar(.5); const bb = bar(0.032 * size, 0.0009 * size, 0.0024 * size); bb.rotation.y = Math.PI / 2; g.add(bb); } break;
        case 'nipple': bone = 'Spine2'; pos = L.nip[side].clone(); { const b = bar(0.02 * size, 0.0011 * size, 0.0025 * size); g.add(b); if (p.style === 'ring') { g.clear(); const r = ring(0.0095 * size, 0.0013 * size); r.rotation.y = Math.PI / 2; g.add(r); } } break;
        case 'navel': bone = 'Spine'; pos = L.navel.clone(); {
          
          const top = stud(0.0028 * size); top.position.set(0, 0.012 * size, 0.0); const bot = new THREE.Mesh(new THREE.SphereGeometry(0.0032 * size, 14, 10), this._gem(p.gem || 0xff3b6b)); bot.position.set(0, -0.012 * size, 0.0035 * size);
          const curve = new THREE.QuadraticBezierCurve3(new V3(0, 0.012 * size, 0), new V3(0, 0, 0.0095 * size), new V3(0, -0.012 * size, 0.0035 * size));
          const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0009 * size, 6), mat); g.add(top, bot, tube);
          if (p.style === 'ring') { g.clear(); const r = ring(0.0095 * size, 0.0012 * size); r.position.y = -0.004 * size; r.position.z = 0.003 * size; g.add(r); }
          g.position.z = 0; }
          break;
      }
      if (!pos) continue;
      
      const out = new V3(0, 0, F);
      if (p.type.startsWith('ear')) out.set(sd * sx, 0, 0);
      const gp = pos.clone().addScaledVector(out, 0.0008 * s);
      const bi = this.idx[bone]; const wq = this.Wr[bi].clone().invert();
      
      const qq = new QT().setFromUnitVectors(new V3(0, 0, 1), out.clone().normalize());
      g.quaternion.premultiply(qq); g.quaternion.premultiply(wq);
      g.position.copy(this._boneLocal(bi, gp)); this.bones[bi].add(g); this.accObjs.push(g);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    }
    this._buildJewelry();
  }
  _chain(points, link, mat, closed = true) { 
    const n = points.length, segs = []; let total = 0;
    const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal'); const len = curve.getLength(), cnt = Math.max(8, Math.round(len / (link * 1.55)));
    const geo = new THREE.TorusGeometry(link * .55, link * .13, 6, 12); const im = new THREE.InstancedMesh(geo, mat, cnt); const m = new THREE.Matrix4(), q = new QT(), sc = new V3(1, 1.55, 1), tg = new V3();
    for (let i = 0; i < cnt; i++) {
      const u = i / cnt, p = curve.getPointAt(u); curve.getTangentAt(u, tg);
      q.setFromUnitVectors(new V3(0, 1, 0), tg); const roll = new QT().setFromAxisAngle(tg, (i % 2) * Math.PI / 2); q.premultiply(roll);
      m.compose(p, q, sc); im.setMatrixAt(i, m);
    }
    im.castShadow = true; return im;
  }
  _buildJewelry() {
    const st = this.state, L = this.LMK, s = this.s, F = this.F, sx = this.sx, idx = this.idx;
    for (const j of st.jewelry) {
      const mat = this._metal(j.metal || 'gold'), size = j.size || 1, side = j.side === 'R' ? 1 : 0, sd = side ? -1 : 1;
      const lr = side ? 'Right' : 'Left';
      const ringOn = (boneKey, t, pad, tube, maxR = 0.09) => { const sl = this._slice(boneKey, t, maxR * s); const r = this._ringMesh(1, tube * s * size, mat); r.scale.set(sl.rx + pad * s, sl.rz + pad * s, 1); const g = new THREE.Group(); r.rotation.x = Math.PI / 2; g.add(r); g.position.copy(sl.c); this.bones[sl.bone].add(g); this.accObjs.push(g); return { g, r, sl }; };
      switch (j.type) {
        case 'bracelet': ringOn(lr + 'ForeArm', .9, .003, .0034, .06); break;
        case 'bangles': for (let k = 0; k < 4; k++) ringOn(lr + 'ForeArm', .8 + k * .045, .003, .0018, .06); break;
        case 'watch': { const o = ringOn(lr + 'ForeArm', .9, .004, .0024, .06); o.r.material = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: .6 }); const face = new THREE.Mesh(new THREE.CylinderGeometry(.017 * s * size, .017 * s * size, .006 * s, 28), new THREE.MeshStandardMaterial({ color: 0x15151a, metalness: .8, roughness: .3 })); face.rotation.x = Math.PI / 2; face.position.set(0, 0, o.sl.rz + .004 * s); o.g.add(face); } break;
        case 'armband': ringOn(lr + 'Arm', .5, .004, .004, .09); break;
        case 'anklet': { const o = ringOn(lr + 'Leg', .93, .0035, .0016, .08); const g2 = new THREE.Mesh(new THREE.SphereGeometry(.0038 * s, 10, 8), this._gem(j.gem || 0x6ad)); g2.position.set(0, 0, 0); o.g.add(g2); g2.position.x = o.sl.rx + .004 * s; } break;
        case 'thighband': ringOn(lr + 'UpLeg', .35, .004, .0042, .14); break;
        case 'ring': { const fk = lr + 'Hand' + (j.finger || 'Ring') + '1'; if (idx[fk] === undefined) break; const o = ringOn(fk, .55, .0016, .0018, .03); if (j.gem !== false) { const gm = new THREE.Mesh(new THREE.OctahedronGeometry(.0034 * s * size), this._gem(j.gem || 0x4cc3ff)); gm.position.set(o.sl.rx + .0045 * s, 0, 0); gm.rotation.y = .6; o.g.add(gm); } } break;
        case 'choker': case 'necklace': case 'pendant': case 'long': {
          const nk = this.idx.Neck, sl = this._slice('Neck', j.type === 'choker' ? 0.35 : 0.1, 0.12 * s);
          const base = this.bones[nk]; const pts = [], N = 36;
          
          const sag = j.type === 'choker' ? 0.0 : j.type === 'necklace' ? 0.075 * s : j.type === 'pendant' ? 0.1 * s : 0.2 * s;
          const rx = sl.rx + .004 * s, rz = sl.rz + .004 * s;
          for (let k = 0; k < N; k++) {
            const a = k / N * Math.PI * 2, fr = Math.max(0, Math.cos(a - 0)); 
            const dir = new V3(Math.sin(a) * 1, 0, Math.cos(a));
            const x = sl.c.x + dir.x * rx, z = sl.c.z + dir.z * rz, y = sl.c.y - sag * Math.pow(fr, 2.2);
            
            const ext = sag > 0 ? Math.pow(fr, 2.2) * (0.012 * s + sag * 0.55) : 0;
            pts.push(new V3(x + dir.x * ext * 0.6, y, z + dir.z * (rz * 0 + ext) + (dir.z > 0 ? ext * 0.0 : 0)));
          }
          
          const mapped = pts.map(p => new V3(p.x * (F > 0 ? 1 : -1), p.y, (p.z - sl.c.z) * (F > 0 ? 1 : -1) + sl.c.z));
          const ch = this._chain(mapped, (j.type === 'choker' ? 0.0042 : 0.0036) * s * size, mat, true); base.add(ch); this.accObjs.push(ch);
          if (j.type === 'pendant' || j.type === 'long') { const gm = new THREE.Mesh(new THREE.OctahedronGeometry(.0085 * s * size), this._gem(j.gem || 0xd8223a)); gm.scale.y = 1.4; const lowest = mapped.reduce((a, b) => (b.y < a.y ? b : a)); gm.position.copy(lowest).add(new V3(0, -0.011 * s, 0.0)); base.add(gm); this.accObjs.push(gm); }
        } break;
        case 'bellychain': {
          const sl = this._slice('Spine', 0.0, 0.3 * s); const y0 = this.LMK.navel.y - 0.012 * s;
          const pts = []; const N = 40; const spine = this.idx.Spine; const rx = this._waistR(y0, 'x') + .004 * s, rz = this._waistR(y0, 'z') + .004 * s, cz = this._waistC(y0);
          for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2; const frontK = Math.cos(a); const p = new V3(Math.sin(a) * rx, y0 - (frontK > 0 ? Math.pow(frontK, 3) * 0.02 * s : 0), cz + Math.cos(a) * F * rz); pts.push(this._boneLocal(spine, p)); }
          const ch = this._chain(pts, .0032 * s * size, mat, true); this.bones[spine].add(ch); this.accObjs.push(ch);
          const gm = new THREE.Mesh(new THREE.OctahedronGeometry(.0065 * s), this._gem(j.gem || 0x3be08a)); const lowest = pts.reduce((a, b) => (b.y < a.y ? b : a)); gm.position.copy(lowest).add(new V3(0, -0.009 * s, 0)); this.bones[spine].add(gm); this.accObjs.push(gm);
        } break;
        case 'crown': case 'headband': {
          const hi = this.idx.Head, sl = this._slice('Head', j.type === 'crown' ? 0.78 : 0.66, 0.16 * s); const r = this._ringMesh(1, (j.type === 'crown' ? .0035 : .0028) * s, mat);
          r.rotation.x = Math.PI / 2; r.scale.set(sl.rx + 0.003 * s, sl.rz + 0.003 * s, 1); const gg = new THREE.Group(); gg.add(r); gg.position.copy(sl.c); this.bones[hi].add(gg); this.accObjs.push(gg);
        } break;
      }
    }
  }
  _waistR(y, ax) { const pos = this._vp(); let mx = 0; for (let v = 0; v < pos.length; v += 3) if (Math.abs(pos[v + 1] - y) < 0.008 * this.s && Math.abs(pos[v]) < 0.3 * this.s && Math.abs(pos[v + 2]) < 0.2 * this.s) mx = Math.max(mx, ax === 'x' ? Math.abs(pos[v]) : Math.abs(pos[v + 2] - this._waistC(y))); return mx || 0.14 * this.s; }
  _waistC(y) { const pos = this._vp(); let a = -1e9, b = 1e9; for (let v = 0; v < pos.length; v += 3) if (Math.abs(pos[v + 1] - y) < 0.008 * this.s && Math.abs(pos[v]) < 0.04 * this.s) { a = Math.max(a, pos[v + 2]); b = Math.min(b, pos[v + 2]); } return a > -1e8 ? (a + b) / 2 : 0; }

   
  _paintList() {
    const k = this.state.skin, L = this.LMK, s = this.s, sx = this.sx, F = this.F, out = [], idx = this.idx;
    const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
    const add = (A, B, r, col, a, mode, dens) => { if (a > 0.003) out.push({ A, B, r, col, a, mode, d: dens || 0 }); };
    const hairCol = hex(k.hairTone || '#2a1c14');
    if (k.freckles > 0.01) { const fc = hex(k.frecklesTone); const q = k.freckles; add(L.cheek[0], L.cheek[1], 0.04 * s, fc, q * .8, 1, 420 / s); add(L.noseTip || L.cheek[0], L.noseTip || L.cheek[0], 0.03 * s, fc, q * .8, 1, 420 / s); add(L.shoulder[0], L.shoulder[1], 0.1 * s, fc, q * .55, 1, 300 / s); add(L.shoulder[0], this.rpos[idx.LeftForeArm], 0.05 * s, fc, q * .4, 1, 300 / s); add(L.shoulder[1], this.rpos[idx.RightForeArm], 0.05 * s, fc, q * .4, 1, 300 / s); }
    const bc = hex(k.blushColor);
    if (k.blushCheeks > 0.01) { add(L.cheek[0], L.cheek[0], 0.034 * s, bc, k.blushCheeks * .55, 0); add(L.cheek[1], L.cheek[1], 0.034 * s, bc, k.blushCheeks * .55, 0); add(L.ear[0].lobe, L.ear[0].lobe, 0.016 * s, bc, k.blushCheeks * .4, 0); add(L.ear[1].lobe, L.ear[1].lobe, 0.016 * s, bc, k.blushCheeks * .4, 0); }
    if (k.blushNose > 0.01) add(L.noseTip, L.noseTip, 0.02 * s, bc, k.blushNose * .6, 0);
    if (k.blushBody > 0.01) {
      const q = k.blushBody * .42;
      add(L.glute[0], L.glute[0], 0.085 * s, bc, q, 0); add(L.glute[1], L.glute[1], 0.085 * s, bc, q, 0);
      add(this._surf(0, L.navel.y - 0.035 * s, true, 0.02 * s), this._surf(0, L.navel.y + 0.055 * s, true, 0.02 * s), 0.075 * s, bc, q * .8, 0);
      for (const sd of ['Left', 'Right']) {
        const f = this.rpos[idx[sd + 'Foot']], pos = this._vp(), cand = [];
        for (let v = 0; v < pos.length; v += 3) { const px = pos[v], py = pos[v + 1], pz = pos[v + 2]; if (Math.abs(px - f.x) > 0.062 * s || py > f.y - 0.012 * s) continue; const zf = (pz - f.z) * F; if (zf < -0.09 * s || zf > 0.26 * s) continue; cand.push([px, py, pz, zf]); }
        if (cand.length >= 12) {
          let z0 = 1e9, z1 = -1e9; for (const c of cand) { z0 = Math.min(z0, c[3]); z1 = Math.max(z1, c[3]); }
          const seg = (a, b) => { const sel = cand.filter(c => c[3] >= a && c[3] <= b).sort((p, q2) => p[1] - q2[1]).slice(0, 6); if (!sel.length) return null; const cc = new V3(); for (const p of sel) cc.add(new V3(p[0], p[1], p[2])); cc.multiplyScalar(1 / sel.length); cc.y -= 0.004 * s; return cc; };
          const w = z1 - z0, ph = seg(z0, z0 + w / 3), pm = seg(z0 + w / 3, z0 + 2 * w / 3), pt = seg(z0 + 2 * w / 3, z1 + 1e-6);
          if (ph) add(ph, ph, 0.042 * s, bc, q * .85, 0);
          if (pm) add(pm, pm, 0.05 * s, bc, q * 1.3, 0);
          if (pt) add(pt, pt, 0.04 * s, bc, q * .95, 0);
        } else add(new V3(f.x, 0.012 * s, f.z + 0.04 * s * F), new V3(f.x, 0.012 * s, f.z + 0.1 * s * F), 0.05 * s, bc, q * 1.3, 0);
        const kn = this.rpos[idx[sd + 'Leg']]; add(kn, kn, 0.04 * s, bc, q * .9, 0); const el = this.rpos[idx[sd + 'ForeArm']]; add(el, el, 0.035 * s, bc, q * .8, 0); const sh = this.rpos[idx[sd + 'Arm']]; add(sh, sh, 0.05 * s, bc, q * .5, 0);
      }
    }
    if (k.lips > 0.01) { const lc = hex(k.lipColor); add(L.mouthCorner[0].clone().multiplyScalar(0.8).add(L.mouthC.clone().multiplyScalar(.2)), L.mouthCorner[1].clone().multiplyScalar(0.8).add(L.mouthC.clone().multiplyScalar(.2)), 0.0105 * s, lc, k.lips * .85, 4); }
    if (k.eyeshadow > 0.01) { const ec = hex(k.eyeshadowColor); for (let sd = 0; sd < 2; sd++) { const e = L.eye[sd]; add(e.clone().add(new V3(0, .008 * s, 0)), e.clone().add(new V3(this.sx * (sd ? -1 : 1) * .014 * s, .012 * s, 0)), 0.013 * s, ec, k.eyeshadow * .6, 0); } }
    if (k.stubble > 0.01) { add(L.chin.clone().add(new V3(0, .006 * s, 0)), L.mouthC.clone().add(new V3(0, -.004 * s, -.01 * s * F)), 0.036 * s, hairCol, k.stubble * .75, 2, 900 / s); add(L.ear[0].lobe, L.ear[1].lobe, 0.05 * s, hairCol, k.stubble * .55, 2, 900 / s); add(L.mouthC.clone().add(new V3(0, .015 * s, 0)), L.mouthC.clone().add(new V3(0, .015 * s, 0)), 0.022 * s, hairCol, k.stubble * .6, 2, 900 / s); }
    if (k.bodyHair > 0.01) {
      const q = k.bodyHair * .62, ch = this.rpos[idx.Spine2];
      add(this.rpos[idx.Spine2].clone().add(new V3(0, 0.0, 0.07 * s * F)), this.rpos[idx.Spine1].clone().add(new V3(0, 0, 0.07 * s * F)), 0.085 * s, hairCol, q, 2, 620 / s);
      add(L.navel.clone().add(new V3(0, 0.07 * s, 0)), L.navel.clone().add(new V3(0, -0.07 * s, 0)), 0.02 * s, hairCol, q * 1.2, 2, 700 / s);
      for (const sd of ['Left', 'Right']) { add(this.rpos[idx[sd + 'ForeArm']], this.rpos[idx[sd + 'Hand']], 0.05 * s, hairCol, q * .7, 2, 650 / s); add(this.rpos[idx[sd + 'UpLeg']], this.rpos[idx[sd + 'Foot']], 0.075 * s, hairCol, q * .8, 2, 600 / s); }
    }
    if (k.sweat > 0.01) { const q = k.sweat; add(L.forehead, L.forehead, 0.05 * s, [1, 1, 1], q, 3, 150 / s); add(this.rpos[idx.Neck], L.belly, 0.13 * s, [1, 1, 1], q * .8, 3, 150 / s); add(this.rpos[idx.Spine2].clone().add(new V3(0, 0, -0.06 * s * F)), this.rpos[idx.Spine].clone().add(new V3(0, 0, -0.06 * s * F)), 0.12 * s, [1, 1, 1], q * .8, 3, 150 / s); add(L.shoulder[0], this.rpos[idx.LeftForeArm], 0.05 * s, [1, 1, 1], q * .5, 3, 150 / s); add(L.shoulder[1], this.rpos[idx.RightForeArm], 0.05 * s, [1, 1, 1], q * .5, 3, 150 / s); }
    return out.slice(0, 36);
  }
  _tattooFrame(t) { 
    const g = this.avatar.body.geometry, pos = g.attributes.position, nor = g.attributes.normal; const a = t.tri[0], b = t.tri[1], c = t.tri[2], w = t.bary;
    const C = new V3(), N = new V3();
    for (let k = 0; k < 3; k++) { const vi = t.tri[k]; C.x += pos.getX(vi) * w[k]; C.y += pos.getY(vi) * w[k]; C.z += pos.getZ(vi) * w[k]; N.x += nor.getX(vi) * w[k]; N.y += nor.getY(vi) * w[k]; N.z += nor.getZ(vi) * w[k]; }
    N.normalize(); const up = new V3(0, 1, 0); if (Math.abs(N.y) > .9) up.set(0, 0, -this.F); up.addScaledVector(N, -up.dot(N)).normalize();
    const R = new V3().crossVectors(up, N).normalize(); 
    const cs = Math.cos(t.rot || 0), sn = Math.sin(t.rot || 0); const U2 = up.clone().multiplyScalar(cs).addScaledVector(R, sn), R2 = R.clone().multiplyScalar(cs).addScaledVector(up, -sn);
    if (t.flip) R2.multiplyScalar(-1);
    return { C, N, U: U2, R: R2 };
  }
  bakePaint() {
    const rdr = Character.renderer; if (!rdr || !this.ready) return;
    const list = this._paintList(), st = this.state, tats = st.tattoos.filter(t => t.tri && Character.tattooTex && Character.tattooTex(t.id)), moles = st.moleList || [];
    const upos = (st.userMoles || []).filter(m => m && m.tri && m.bary).map(m => { const g = this.avatar.body.geometry.attributes.position, p = new V3(); for (let k = 0; k < 3; k++) p.addScaledVector(new V3().fromBufferAttribute(g, m.tri[k]), m.bary[k]); return { p, r: m.r || 1 }; });
    const have = list.length || tats.length || moles.length || upos.length;
    if (!have) { this.UB.uOver.value = this.sweatTex = this.overTex = this._empty || (this._empty = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; })()); this.UB.uSweat.value = this.UB.uOver.value; this.paintDirty = false; this._bakeErr = null; return; }
    const B = Character._bake || (Character._bake = Character._initBake());
    const size = Character.bakeSize || 2048;
    if (!this.rtC) { const o = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: THREE.NoColorSpace }; this.rtC = new THREE.WebGLRenderTarget(size, size, o); this.rtS = new THREE.WebGLRenderTarget(size >> 1, size >> 1, { ...o }); this.rtC.texture.anisotropy = 8; }
    const bg = this.avatar.body.geometry;
    if (B.mesh.geometry !== bg) { B.mesh.geometry = bg; B.mesh.updateMorphTargets(); }
    const M = B.blob, U = M.uniforms; const N = 36;
    for (let i = 0; i < N; i++) { const b = list[i]; if (b) { U.uA.value[i].copy(b.A); U.uB.value[i].copy(b.B); U.uC.value[i].set(...b.col); U.uQ.value[i].set(b.r, b.a, b.mode, b.d); } else U.uQ.value[i].set(1, 0, 0, 0); }
    U.uCount.value = list.length;
    const mall = upos.concat(moles.map(v => ({ p: this.restPos(v.i, new V3()), r: v.r || 1 })));
    for (let i = 0; i < 32; i++) { const m = mall[i]; if (m && m.p) U.uMole.value[i].set(m.p.x, m.p.y, m.p.z, m.r * 0.0022 * this.s); else U.uMole.value[i].set(0, 0, 0, 0); }
    U.uMoleN.value = Math.min(32, mall.length);
    const old = rdr.getRenderTarget(), oc = rdr.getClearColor(new THREE.Color()), oa = rdr.getClearAlpha(), oAuto = rdr.autoClear, ost = rdr.shadowMap.autoUpdate;
    rdr.shadowMap.autoUpdate = false; rdr.autoClear = false; rdr.setClearColor(0x000000, 0);
    const progSeen = new Set(rdr.info.programs);
    try {
      B.mesh.material = M; B.mesh.material.blending = THREE.NoBlending;
      U.uPass.value = 0; rdr.setRenderTarget(this.rtC); rdr.clear(); rdr.render(B.scene, B.cam);
    
      for (const t of tats) {
        const fr = this._tattooFrame(t), T = B.tat, TU = T.uniforms; TU.uTex.value = Character.tattooTex(t.id);
        TU.uC.value.copy(fr.C); TU.uN.value.copy(fr.N); TU.uU.value.copy(fr.U); TU.uR.value.copy(fr.R); TU.uSize.value = (t.size || 0.08) * this.s; TU.uAlpha.value = t.alpha === undefined ? .92 : t.alpha; TU.uTint.value.set(...(new THREE.Color(t.color || '#1b1a24')).toArray()); TU.uMono.value = t.mono === false ? 0 : 1;
        B.mesh.material = T; rdr.render(B.scene, B.cam);
      }
      if (list.some(b => b.mode === 3)) { U.uPass.value = 1; B.mesh.material = M; M.blending = THREE.NoBlending; rdr.setRenderTarget(this.rtS); rdr.clear(); rdr.render(B.scene, B.cam); this.UB.uSweat.value = this.rtS.texture; }
      else this.UB.uSweat.value = this._empty || (this._empty = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; })());
    } finally {
      rdr.setRenderTarget(old); rdr.setClearColor(oc, oa); rdr.autoClear = oAuto; rdr.shadowMap.autoUpdate = ost;
    }
    this.UB.uOver.value = this.rtC.texture; this.paintDirty = false; this._bakeErr = null;
    for (const pr of rdr.info.programs) if (progSeen.has(pr)) continue; else if (pr.diagnostics && pr.diagnostics.runnable === false) this._bakeErr = 'краска: шейдер не скомпилировался';
  }
  static _initBake() {
    const vs = `varying vec3 vP; varying vec3 vN; void main(){ vP = position; vN = normal; gl_Position = vec4(uv*2.0-1.0, 0.0, 1.0); }`;
    const fs = `varying vec3 vP; varying vec3 vN;
    uniform vec3 uA[36]; uniform vec3 uB[36]; uniform vec3 uC[36]; uniform vec4 uQ[36]; uniform int uCount; uniform vec4 uMole[32]; uniform int uMoleN; uniform int uPass;
    float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float sd(vec3 p, vec3 a, vec3 b){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-8),0.0,1.0); return length(pa-ba*h); }
    void main(){
      vec4 acc = vec4(0.0); float sweat = 0.0;
      for (int i=0;i<36;i++){
        if (i>=uCount) break; vec4 q=uQ[i]; float r=q.x; float d=sd(vP,uA[i],uB[i]); if (d>r*2.4) continue; float mode=q.z; float w=0.0;
        float m = exp(-(d*d)/(r*r));
        if (mode<0.5) w = m*q.y;
        else if (mode<1.5){ vec3 c=vP*q.w; vec3 id=floor(c); vec3 f=fract(c)-0.5; float rn=hash(id); vec3 off=(vec3(hash(id+1.1),hash(id+2.2),hash(id+3.3))-0.5)*0.55; float dd=length(f-off); w = smoothstep(0.26+0.1*hash(id+9.1),0.08,dd)*step(0.5,rn)*m*q.y; }
        else if (mode<2.5){ float n = vn(vP*q.w) * 0.6 + vn(vP*q.w*2.3)*0.4; w = smoothstep(0.52,0.72,n)*m*q.y; }
        else if (mode<3.5){ float dr = smoothstep(0.72,0.86,vn(vP*q.w*3.1)); sweat = max(sweat, clamp((m*0.45 + dr*m)*q.y,0.0,1.0)); continue; }
        else { w = smoothstep(r, r*0.7, d)*q.y; }
        if (uPass==1) continue;
        acc.rgb = uC[i]*w + acc.rgb*(1.0-w); acc.a = w + acc.a*(1.0-w);
      }
      if (uPass==0){ for (int j=0;j<32;j++){ if (j>=uMoleN) break; float dd=distance(vP,uMole[j].xyz); float w=smoothstep(uMole[j].w, uMole[j].w*0.55, dd)*0.9; vec3 mc=vec3(0.16,0.09,0.06); acc.rgb = mc*w + acc.rgb*(1.0-w); acc.a = w + acc.a*(1.0-w);} }
      gl_FragColor = (uPass==1) ? vec4(sweat,0.0,0.0,1.0) : acc;
    }`;
    const mk = () => Array.from({ length: 36 }, () => new V3());
    const blob = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { uA: { value: mk() }, uB: { value: mk() }, uC: { value: mk() }, uQ: { value: Array.from({ length: 36 }, () => new V4()) }, uCount: { value: 0 }, uMole: { value: Array.from({ length: 32 }, () => new V4()) }, uMoleN: { value: 0 }, uPass: { value: 0 } } });
    const tfs = `varying vec3 vP; varying vec3 vN; uniform sampler2D uTex; uniform vec3 uC,uN,uU,uR,uTint; uniform float uSize,uAlpha,uMono;
    void main(){ vec3 d=vP-uC; vec2 t=vec2(dot(d,uR),dot(d,uU))/(2.0*uSize)+0.5; if(t.x<0.0||t.x>1.0||t.y<0.0||t.y>1.0) discard; if(abs(dot(d,uN))>uSize*0.9) discard;
      float facing = smoothstep(0.15,0.6,dot(normalize(vN),uN)); vec4 tx=texture2D(uTex,t); float a=tx.a*uAlpha*facing; if(a<0.004) discard; vec3 col = uMono>0.5 ? uTint : tx.rgb; gl_FragColor=vec4(col*a,a); }`;
    const tat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: tfs, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTex: { value: null }, uC: { value: new V3() }, uN: { value: new V3() }, uU: { value: new V3() }, uR: { value: new V3() }, uTint: { value: new V3() }, uSize: { value: .08 }, uAlpha: { value: .9 }, uMono: { value: 1 } } });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), blob); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh);
    return { scene, mesh, blob, tat, cam: new THREE.Camera() };
  }
  
  tattooAnchorFromHit(hit) {
    const g = this.avatar.body.geometry, idx = g.index, pos = g.attributes.position; if (!hit || !hit.face) return null;
    const fi = hit.faceIndex; const a = idx.getX(fi * 3), b = idx.getX(fi * 3 + 1), c = idx.getX(fi * 3 + 2);
    const pa = new V3().fromBufferAttribute(pos, a), pb = new V3().fromBufferAttribute(pos, b), pc = new V3().fromBufferAttribute(pos, c);
    const lp = this.group.worldToLocal(hit.point.clone()); 
    const sa = this._skinnedVertex(a), sb = this._skinnedVertex(b), sc = this._skinnedVertex(c);
    const bar = new V3(); THREE.Triangle.getBarycoord(lp, sa, sb, sc, bar);
    return { tri: [a, b, c], bary: [bar.x, bar.y, bar.z] };
  }
  userMoleWorld(m) { const p = new V3(); for (let k = 0; k < 3; k++) p.addScaledVector(this._skinnedVertex(m.tri[k]), m.bary[k]); return this.avatar.body.localToWorld(p); }
  _skinnedVertex(i) { const m = this.avatar.body; const v = new V3().fromBufferAttribute(m.geometry.attributes.position, i); m.applyBoneTransform(i, v); return v; }


   
  _initDyn() { this.rag = null; this.react = { state: 'none', t: 0 }; this.speedNow = 0; this.clipSpeed = 0; this.poseName = null; this.fxLast = 0; this.air = false; this.snap = null; this.hitCount = 0; }
  setAnimation(m, opts = {}) {
    if (m === this.mode && !opts.force && !opts.clip) return;
    if (!opts.keepIK) this.ctrl.ik = {};
    if (this.ready) { this.bones.forEach((b, i) => this.prevQ[i].copy(b.quaternion)); this.blend = 0; }
    this.mode = m; this.clip = null; this.clipT = 0; this.air = false; this.ctrl.contact = 'feet'; this.speedNow = 0;
    if (opts.clip) { this.clip = opts.clip; this.mode = 'clip'; this.air = !!opts.clip.air; this.speedNow = opts.clip.speed || 0; }
  }
  _author(dt) {
    this.hasAim.fill(0); this.hasExt.fill(0); this.hasCurl.fill(0); this.hasFull.fill(0); this.hasOv.fill(0); this.hipsOff.set(0, 0, 0);
    this.ctrl.contact = 'feet';
    if (this.rag && this.rag.active) { this._ragPose(); return; }
    const rs = this.react.state;
    if (rs === 'getup') { this._getupPose(dt); return; }
    if (this.mode === 'base') return;
    if (this.mode === 'clip' && this.clip && this.clip.ready) this._clipPose(dt);
    else this._authorPose(this.mode === 'clip' ? 'idle' : this.mode, dt);
    this._reactOverlay(dt);
  }
   
  _sampleClip(clip, t) {
    const S = clip.sk, N = S.names.length, fr = clip.fps * t, i0 = Math.floor(fr) % clip.frames, i1 = (i0 + 1) % clip.frames, k = fr - Math.floor(fr);
    const q = clip.qbuf || (clip.qbuf = Array.from({ length: N }, () => new QT())), a = clip._a || (clip._a = new QT()), b = clip._b || (clip._b = new QT());
    for (let n = 0; n < N; n++) {
      const tr = clip.q[n]; if (!tr) { q[n].copy(S.restQ[n]); continue; }
      a.fromArray(tr, i0 * 4); b.fromArray(tr, i1 * 4); q[n].copy(a).slerp(b, k);
    }
    const hp = clip._hp || (clip._hp = new V3()); const h0 = clip.hips; hp.set(lerp(h0[i0 * 3], h0[i1 * 3], k), lerp(h0[i0 * 3 + 1], h0[i1 * 3 + 1], k), lerp(h0[i0 * 3 + 2], h0[i1 * 3 + 2], k));
    return { q, hp, u: fr / clip.frames };
  }
  static fk(S, q, hp, Wp, Wq) {
    for (let n = 0; n < S.names.length; n++) {
      const p = S.parent[n];
      if (p < 0) { Wq[n].copy(q[n]); Wp[n].copy(hp); }
      else { Wq[n].copy(Wq[p]).multiply(q[n]); Wp[n].copy(S.T[n]).applyQuaternion(Wq[p]).add(Wp[p]); }
    }
  }
  _frameQ(lat, up) { const x = lat.clone().normalize(), y = up.clone().addScaledVector(x, -up.dot(x)).normalize(), z = new V3().crossVectors(x, y); const m = new THREE.Matrix4().makeBasis(x, y, z); return new QT().setFromRotationMatrix(m); }
  _clipPose(dt) {
    const c = this.clip, S = c.sk, sx = this.sx, F = this.F; this.clipT += dt * this.speed; if (this.clipT > c.dur) this.clipT -= c.dur * Math.floor(this.clipT / c.dur);
    const N = S.names.length; const Wp = c._Wp || (c._Wp = Array.from({ length: N }, () => new V3())), Wq = c._Wq || (c._Wq = Array.from({ length: N }, () => new QT()));
    const sm = this._sampleClip(c, this.clipT); Character.fk(S, sm.q, sm.hp, Wp, Wq);
    const m = v => v.set(v.x * sx, v.y, v.z * F), P = k => Wp[S.ix[k]], d = new V3();
    const idx = this.idx, aim = (tk, a, b) => { const i = idx[tk], ia = S.ix[a], ib = S.ix[b]; if (i === undefined || ia === undefined || ib === undefined) return; d.copy(Wp[ib]).sub(Wp[ia]); m(d); if (d.lengthSq() < 1e-9) return; this.aimDir[i].copy(d).normalize(); this.hasAim[i] = 1; };
    for (const sd of ['Left', 'Right']) {
      aim(sd + 'Arm', sd + 'Arm', sd + 'ForeArm'); aim(sd + 'ForeArm', sd + 'ForeArm', sd + 'Hand'); aim(sd + 'Hand', sd + 'Hand', sd + 'HandMiddle1');
      aim(sd + 'UpLeg', sd + 'UpLeg', sd + 'Leg'); aim(sd + 'Leg', sd + 'Leg', sd + 'Foot'); aim(sd + 'Foot', sd + 'Foot', sd + 'ToeBase'); aim(sd + 'ToeBase', sd + 'ToeBase', sd + 'Toe_End');
      for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (let j = 1; j <= 3; j++) aim(`${sd}Hand${f}${j}`, `${sd}Hand${f}${j}`, `${sd}Hand${f}${j + 1}`);
    }
    
    const fr = (lat, up, a, b, c1, c2) => { const l = m(P(a).clone().sub(P(b))), u = m(P(c1).clone().sub(P(c2))); return this._frameQ(l, u); };
    const Fh = fr(0, 0, 'LeftUpLeg', 'RightUpLeg', 'Spine1', 'Hips'), Fc = fr(0, 0, 'LeftArm', 'RightArm', 'Neck', 'Spine1'), Fhd = S.ix.LeftEye !== undefined ? fr(0, 0, 'LeftEye', 'RightEye', 'HeadTop_End', 'Head') : Fc;
    const R = c.restF || (c.restF = (() => { const sk = S.restWp, g = k => sk[S.ix[k]]; const mm = v => v.set(v.x * sx, v.y, v.z * F); const f = (a, b, c1, c2) => this._frameQ(mm(g(a).clone().sub(g(b))), mm(g(c1).clone().sub(g(c2)))); return { h: f('LeftUpLeg', 'RightUpLeg', 'Spine1', 'Hips'), c: f('LeftArm', 'RightArm', 'Neck', 'Spine1'), hd: S.ix.LeftEye !== undefined ? f('LeftEye', 'RightEye', 'HeadTop_End', 'Head') : f('LeftArm', 'RightArm', 'Neck', 'Spine1') }; })());
    const Dh = Fh.clone().multiply(R.h.clone().invert()), Dc = Fc.clone().multiply(R.c.clone().invert()), Dhd = Fhd.clone().multiply(R.hd.clone().invert());
    for (const sd of ['Left', 'Right']) { const ci = idx[sd + 'Shoulder']; if (ci !== undefined && this.dirRest[ci]) { this.aimDir[ci].copy(this.dirRest[ci]).applyQuaternion(Dc); this.hasAim[ci] = 1; } }
    const full = (k, q) => { const i = idx[k]; if (i === undefined) return; this.fullQ[i].copy(q); this.hasFull[i] = 1; };
    const sl = (a, b, t) => a.clone().slerp(b, t);
    full('Hips', Dh); full('Spine', sl(Dh, Dc, .34)); full('Spine1', sl(Dh, Dc, .68)); full('Spine2', Dc); full('Neck', sl(Dc, Dhd, .5)); full('Head', Dhd);
    
    const hp0 = S.restWp[S.ix.Hips], ratio = this.rpos[idx.Hips].y / Math.max(0.3, hp0.y), u = sm.u;
    const drift = c.drift; const dx = sm.hp.x - c.h0.x - drift.x * u, dz = sm.hp.z - c.h0.z - drift.z * u, dy = sm.hp.y - c.hy0;
    this.hipsOff.set(dx * sx * ratio, dy * ratio, dz * F * ratio);
    this.ctrl.contact = 'feet'; this.air = !!c.air;
  }
   
  _cs(x, y, z) { return new V3(x * this.sx, y, z * this.F).normalize(); }
  _rotCS(ax, ay, az, ang) { return new QT().setFromAxisAngle(new V3(ax * this.sx, ay, az * this.F).normalize(), ang); }
  _torso(pitch, yaw, roll, w = [.28, .22, .2, .15, .1, .05]) {
    const idx = this.idx, keys = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']; let acc = new QT();
    keys.forEach((k, n) => { const i = idx[k]; if (i === undefined) return; const q = this._rotCS(1, 0, 0, pitch * w[n]).multiply(this._rotCS(0, 1, 0, yaw * w[n])).multiply(this._rotCS(0, 0, 1, roll * w[n])); acc = q.multiply(acc); this.fullQ[i].copy(acc); this.hasFull[i] = 1; });
  }
  _aimK(k, v) { const i = this.idx[k]; if (i === undefined) return; this.aimDir[i].copy(v); this.hasAim[i] = 1; }
  _fingers(sd, k) { const f = { Thumb: [0.1, 0.3], Index: [0.34, 0.12], Middle: [0.42, 0.14], Ring: [0.5, 0.15], Pinky: [0.58, 0.16] }; const side = sd > 0 ? 'Left' : 'Right'; for (const n in f) for (let j = 1; j <= 3; j++) { const i = this.idx[`${side}Hand${n}${j}`]; if (i === undefined) continue; this.curlV[i].set(-sd * this.sx * f[n][0] * k, 0, this.F * f[n][1] * k); this.hasCurl[i] = 1; } }
  _authorPose(name, dt) {
    const t = this._time, s = this.s, cs = (x, y, z) => this._cs(x, y, z), A = (k, v) => this._aimK(k, v), F = this.F, sx = this.sx;
    const both = (fn) => { fn('Left', 1); fn('Right', -1); };
    const st = this.state, wMus = Math.max(0, st.weight - .5) * 2, wMs = Math.max(0, st.muscle - .5) * 2, armOut = .1 + .1 * wMus + .09 * wMs;
    const armsDown = (k = 1) => both((S, d) => { A(S + 'Shoulder', cs(d * .98, -.3, .02)); A(S + 'Arm', cs(d * armOut, -1, .03)); A(S + 'ForeArm', cs(d * armOut * .6, -1, .2)); A(S + 'Hand', cs(d * armOut * .5, -1, .25)); this._fingers(d, k); });
    const legsStraight = (sp = .06) => both((S, d) => { A(S + 'UpLeg', cs(d * sp, -1, 0)); A(S + 'Leg', cs(d * sp * .3, -1, .0)); });
    const br = Math.sin(t * 1.5) * .5 + .5, sw = Math.sin(t * .5);
    this.poseName = name;
    switch (name) {
      case 'idle': default: {
        this._torso(.03 + br * .01, Math.sin(t * .3) * .04, sw * .02); armsDown(); legsStraight(); this.hipsOff.x = sw * .006 * s; break;
      }
      case 'sit': {
        this.ctrl.contact = 'body'; this._torso(.05, 0, 0); both((S, d) => { A(S + 'UpLeg', cs(d * .12, .02, 1)); A(S + 'Leg', cs(d * .14, -.25, 1)); A(S + 'Foot', cs(d * .12, -.3, 1)); A(S + 'Arm', cs(d * .25, -1, .25)); A(S + 'ForeArm', cs(d * .15, -.45, 1)); A(S + 'Hand', cs(d * .1, -.4, 1)); this._fingers(d, .8); }); break;
      }
      case 'sit_cross': {
        this.ctrl.contact = 'body'; this._torso(.03, 0, 0); both((S, d) => { A(S + 'UpLeg', cs(d * .95, -.08, .38)); A(S + 'Leg', cs(-d * .75, -.05, .66)); A(S + 'Foot', cs(-d * .9, -.1, .3)); A(S + 'Arm', cs(d * .35, -1, .1)); A(S + 'ForeArm', cs(d * .2, -.5, .85)); A(S + 'Hand', cs(d * .1, -.3, .95)); this._fingers(d, .5); }); break;
      }
      case 'lie_back': case 'lie_prone': {
        this.ctrl.contact = 'body'; const sup = name === 'lie_back', a = sup ? -Math.PI / 2 : Math.PI / 2; this._torso(a, 0, 0, [1, 0, 0, 0, 0, 0]); const fwd = sup ? 1 : -1;
        
        const L = sup ? 1 : -1; both((S, d) => { A(S + 'UpLeg', cs(d * .08, 0, L)); A(S + 'Leg', cs(d * .1, 0, L)); A(S + 'Foot', cs(d * .1, sup ? .5 : -.4, L)); A(S + 'Arm', cs(d * .35, 0, L * .95)); A(S + 'ForeArm', cs(d * .25, 0, L)); A(S + 'Hand', cs(d * .2, 0, L)); this._fingers(d, .6); });
        
        const hq = this._rotCS(1, 0, 0, sup ? 0 : -.6); const i = this.idx.Head; if (i !== undefined) { this.fullQ[i].multiply(hq); } break;
      }
      case 'pushup': {
        this.ctrl.contact = 'body'; const ph = (Math.sin(t * 2.2) * .5 + .5), phi = .2 + ph * .22; this._torso(Math.PI / 2 - phi, 0, 0, [1, 0, 0, 0, 0, 0]);
        const body = cs(0, Math.sin(phi), Math.cos(phi)); both((S, d) => { A(S + 'UpLeg', body.clone().multiplyScalar(-1).add(cs(d * .06, 0, 0)).normalize()); A(S + 'Leg', body.clone().multiplyScalar(-1)); A(S + 'Foot', cs(0, -.85, .3)); A(S + 'Arm', cs(d * .4, -.7, .7)); });
        this.ctrl.ik = { LeftHand: { fn: sh => sh.clone().setY(.035 * s), pole: cs(.6, -.1, -.6) }, RightHand: { fn: sh => sh.clone().setY(.035 * s), pole: cs(-.6, -.1, -.6) } }; break;
      }
      case 'situp': {
        this.ctrl.contact = 'body'; const ph = Math.sin(t * 1.8) * .5 + .5; this._torso(-Math.PI / 2, 0, 0, [1, 0, 0, 0, 0, 0]);
        [['Spine', .25], ['Spine1', .5], ['Spine2', .8], ['Neck', .9], ['Head', 1]].forEach(([k, f]) => { const i = this.idx[k]; this.fullQ[i].copy(this._rotCS(1, 0, 0, ph * 1.0 * f)).multiply(this.fullQ[this.idx.Hips]); this.hasFull[i] = 1; });
        both((S, d) => { A(S + 'UpLeg', cs(d * .22, .8, .55)); A(S + 'Leg', cs(d * .1, -.75, .65)); A(S + 'Foot', cs(d * .05, -.6, .75)); A(S + 'Arm', cs(d * .85, .35, -.3)); A(S + 'ForeArm', cs(d * .3, .6, -.7)); A(S + 'Hand', cs(d * .1, .3, -.9)); }); break;
      }
      case 'squat': {
        const ph = Math.sin(t * 1.5) * .5 + .5; this._torso(.2 + ph * .25, 0, 0, [.5, .2, .15, .1, 0, 0]);
        both((S, d) => { A(S + 'UpLeg', cs(d * .22, -1 + ph * .62, .15 + ph * .9)); A(S + 'Leg', cs(d * .12, -1 + ph * .05, -.1 - ph * .45)); A(S + 'Foot', cs(d * .12, -.15, .95)); A(S + 'Arm', cs(d * .2, -.4 + ph * .2, .4 + ph * .6)); A(S + 'ForeArm', cs(d * .15, -.2 + ph * .2, .8)); A(S + 'Hand', cs(d * .1, -.1, 1)); }); break;
      }
      case 'yoga_tree': {
        this._torso(0, 0, 0); A('LeftUpLeg', cs(.02, -1, 0)); A('LeftLeg', cs(.02, -1, 0)); A('RightUpLeg', cs(-.78, -.38, .45)); A('RightLeg', cs(.55, -.72, .3)); A('RightFoot', cs(.4, -.6, .6));
        both((S, d) => { A(S + 'Arm', cs(d * .12, 1, 0)); A(S + 'ForeArm', cs(d * .05, 1, 0)); A(S + 'Hand', cs(d * .02, 1, 0)); this._fingers(d, .15); }); this.hipsOff.x = -.01 * s * sx; break;
      }
      case 'yoga_warrior': {
        this._torso(0, .0, 0); A('LeftUpLeg', cs(.78, -.55, .08)); A('LeftLeg', cs(.1, -.99, 0)); A('LeftFoot', cs(.0, -.2, 1)); A('RightUpLeg', cs(-.55, -.84, 0)); A('RightLeg', cs(-.55, -.84, 0)); A('RightFoot', cs(-.3, -.2, 1));
        A('LeftArm', cs(1, 0, .02)); A('LeftForeArm', cs(1, .0, .02)); A('LeftHand', cs(1, 0, 0)); A('RightArm', cs(-1, 0, .02)); A('RightForeArm', cs(-1, 0, .02)); A('RightHand', cs(-1, 0, 0)); this._fingers(1, .1); this._fingers(-1, .1); break;
      }
      case 'yoga_fold': {
        const ph = Math.sin(t * .6) * .5 + .5; this._torso(1.35 + ph * .15, 0, 0, [.3, .3, .3, .2, .1, .1]); legsStraight(.04); both((S, d) => { A(S + 'Arm', cs(d * .1, -1, .1)); A(S + 'ForeArm', cs(d * .05, -1, .08)); A(S + 'Hand', cs(0, -1, 0)); }); break;
      }
      case 'boxing': {
        const bob = Math.sin(t * 5.2); this._torso(.16 + bob * .02, -.45, 0, [.3, .25, .25, .2, .1, .1]); this.hipsOff.y = -.07 * s + bob * .008 * s;
        A('LeftUpLeg', cs(.28, -.9, .32)); A('LeftLeg', cs(.08, -.98, -.18)); A('LeftFoot', cs(.0, -.2, 1)); A('RightUpLeg', cs(-.2, -.95, -.3)); A('RightLeg', cs(-.03, -.97, .22)); A('RightFoot', cs(-.2, -.2, 1));
        const cyc = (t * 1.2) % 2, jab = cyc < 1 ? Math.sin(Math.PI * clamp(cyc * 1.5, 0, 1)) : 0, cross = cyc >= 1 ? Math.sin(Math.PI * clamp((cyc - 1) * 1.5, 0, 1)) : 0;
        A('LeftArm', cs(.3 - jab * .15, -.45 + jab * .45, .55 + jab * .4)); A('LeftForeArm', cs(.15, .35 + jab * -.3, .8 + jab * .2)); A('LeftHand', cs(.05, .2, 1));
        A('RightArm', cs(-.3 + cross * .35, -.55 + cross * .55, .5 + cross * .5)); A('RightForeArm', cs(-.12, .5 - cross * .5, .75 + cross * .25)); A('RightHand', cs(-.05, .3 - cross * .3, 1)); this._fingers(1, 1.8); this._fingers(-1, 1.8); break;
      }
    }
  }
   
  _ik2(upKey, midKey, endKey, target, pole) {
    const iu = this.idx[upKey], im = this.idx[midKey]; if (iu === undefined || im === undefined) return;
    const p0 = this.bones[iu].getWorldPosition(new V3()), len1 = this.rpos[im].distanceTo(this.rpos[iu]);
    const ie = this.idx[endKey], len2 = this.rpos[ie].distanceTo(this.rpos[im]);
    const tg = this.group.localToWorld(target.clone()); 
    const toT = tg.clone().sub(p0), dist = clamp(toT.length(), Math.abs(len1 - len2) * 1.01 + 1e-3, (len1 + len2) * .999), dir = toT.normalize();
    const a = (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), ang = Math.acos(clamp(a, -1, 1));
    const pw = pole.clone().applyQuaternion(this.group.quaternion); const side = pw.clone().addScaledVector(dir, -pw.dot(dir)).normalize();
    const d1 = dir.clone().multiplyScalar(Math.cos(ang)).addScaledVector(side, Math.sin(ang)).normalize();
    const elbow = p0.clone().addScaledVector(d1, len1), d2 = tg.clone().sub(elbow).normalize();
    const q = this._gqi.copy(this.group.quaternion).invert();
    this.aimDir[iu].copy(d1).applyQuaternion(q); this.hasAim[iu] = 1; this.aimDir[im].copy(d2).applyQuaternion(q); this.hasAim[im] = 1;
    const ih = this.idx[endKey]; this.aimDir[ih].copy(d2).applyQuaternion(q); this.hasAim[ih] = 1;
  }
  _applyIK() {
    const ik = this.ctrl.ik; if (!ik) return; let any = false;
    for (const key of Object.keys(ik)) {
      const e = ik[key]; if (!e) continue; const side = key.startsWith('Left') ? 'Left' : key.startsWith('Right') ? 'Right' : null; if (!side) continue;
      const isLeg = /Foot|Toe/.test(key); const up = side + (isLeg ? 'UpLeg' : 'Arm'), mid = side + (isLeg ? 'Leg' : 'ForeArm'), end = side + (isLeg ? 'Foot' : 'Hand');
      const shw = this.bones[this.idx[up]].getWorldPosition(new V3()); let tl;
      if (e.fn) tl = this.group.worldToLocal(e.fn(shw.clone())); else if (e.pt) tl = this.group.worldToLocal(e.pt.clone()); else continue;
      if (e.w !== undefined && e.w < 1) {   const cur = this.bones[this.idx[end]].getWorldPosition(new V3()); tl = this.group.worldToLocal(cur).lerp(tl, e.w); }
      this._ik2(up, mid, end, tl, e.pole || this._cs(side === 'Left' ? .3 : -.3, -.2, -.6));
    }
  }
  setIK(key, e) { this.ctrl.ik[key] = e; }
  clearIK() { this.ctrl.ik = {}; }

  _solve() {
    for (const i of this.order) {
      const p = this.parent[i], Cp = p >= 0 ? this.C[p] : this.QI, Ap = p >= 0 ? this.A[p] : this.QI, Ci = this.C[i];
      if (this.hasFull[i]) Ci.copy(this.fullQ[i]);
      else if (this.hasAim[i]) { this.v1.copy(this.dirRest[i]).applyQuaternion(Cp); this.qR.setFromUnitVectors(this.v1, this.aimDir[i]); Ci.copy(this.qR).multiply(Cp); }
      else if (this.hasCurl[i]) { this.v1.copy(this.dirRest[i]).applyQuaternion(Cp); this.v2.copy(this.v1).add(this.curlV[i]).normalize(); this.qR.setFromUnitVectors(this.v1, this.v2); Ci.copy(this.qR).multiply(Cp); }
      else if (this.hasExt[i]) Ci.copy(this.extQ[i]).multiply(Cp);
      else Ci.copy(Cp);
      if (this.hasOv[i]) Ci.premultiply(this.ov[i]);
      this.A[i].copy(Ci).multiply(this.Wr[i]); this.target[i].copy(Ap).invert().multiply(this.A[i]);
    }
  }
  _setHips() { const h = this.idx.Hips, p = this.parent[h], q = p >= 0 ? this.qT.copy(this.A[p]).invert() : this.QI; this.bones[h].position.copy(this.restP[h]).add(this.t1.copy(this.hipsOff).applyQuaternion(q)); }
  _contactPts() {
    const s = this.s, pts = [['LeftFoot', 0, 'f'], ['RightFoot', 0, 'f'], ['LeftLeg', .05 * s], ['RightLeg', .05 * s]];
    if (this.ctrl.contact === 'body') pts.push(['Hips', .1 * s], ['Spine1', .1 * s], ['Spine2', .1 * s], ['Head', .1 * s], ['LeftHand', .035 * s], ['RightHand', .035 * s], ['LeftForeArm', .04 * s], ['RightForeArm', .04 * s], ['LeftLeg', .06 * s], ['RightLeg', .06 * s], ['LeftToeBase', .02 * s], ['RightToeBase', .02 * s], ['LeftArm', .05 * s], ['RightArm', .05 * s]);
    return pts;
  }
  _applyPose(dt, noGround) {
    const bones = this.bones; if (!noGround) this.blend = Math.min(1, this.blend + dt / 0.35); const k = this.blend * this.blend * (3 - 2 * this.blend);
    for (let i = 0; i < bones.length; i++) { if (k < 1) bones[i].quaternion.copy(this.prevQ[i]).slerp(this.target[i], k); else bones[i].quaternion.copy(this.target[i]); }
    if (this.rag && this.rag.active) { this._setHips(); this.avatar.body.updateMatrixWorld(true); return; }
    const base = this.hipsOff.y; this.hipsOff.y = base + this.lift; this._setHips(); this.avatar.body.updateMatrixWorld(true);
    if (noGround) { this.hipsOff.y = base; return; }
    let m = 1e9; const pts = this._contactPts();
    for (const [key, r, kind] of pts) {
      const ki = this.idx[key]; if (ki === undefined) continue; const y = bones[ki].getWorldPosition(this.t2).y - this.group.position.y; let c;
      if (kind === 'f') { const sd = key.startsWith('Left') ? 'Left' : 'Right'; c = y - this.gA[sd]; const ti = this.idx[sd + 'ToeBase']; if (ti !== undefined && this.gT[sd] !== null) c = Math.min(c, bones[ti].getWorldPosition(this.t2).y - this.group.position.y - this.gT[sd]); }
      else c = y - r;
      m = Math.min(m, c);
    }
    const want = this.air ? this.lift - Math.min(m, 0) : this.lift - m;
    this.lift += (clamp(want, -0.3, 0.9) - this.lift) * Math.min(1, dt * (this.air ? 12 : 40));
    this.hipsOff.y = base + this.lift; this._setHips(); this.avatar.body.updateMatrixWorld(true);
  }
  _aFromTarget() { for (const i of this.order) { const p = this.parent[i]; if (p >= 0) this.A[i].copy(this.A[p]).multiply(this.target[i]); else this.A[i].copy(this.target[i]); } }
  update(dt) {
    if (!this.ready) return;
    dt = clamp(dt, 1e-4, 1 / 20); this._dt = dt; this._time += dt; this.group.updateMatrixWorld();
    this._author(dt);
    if (this._skipSolve) { this._aFromTarget(); this._skipSolve = false; } else this._solve();
    if (Object.keys(this.ctrl.ik).length && !(this.rag && this.rag.active)) { this._applyPose(dt, true); this._applyIK(); this._solve(); }
    this._applyPose(dt); this._reactStep(dt); this._physics(dt); this._clothStep(dt); this._blink(dt); this._fxStep(dt);
    if (this.paintDirty && !this._busy) { const now = performance.now(); if (!this._lastBake || now - this._lastBake >= 120) { this._lastBake = now; try { this.bakePaint(); } catch (e) { console.warn('bake', e); this.paintDirty = false; this._bakeErr = 'краска: ' + String(e && e.message || e).slice(0, 110); } } }
  }

   

  _clothInit(rec) {
    const src = rec.mesh, geo = src.geometry, posA = geo.attributes.position;
    const n = posA.count, rest = Float32Array.from(posA.array);
    const idxA = geo.index.array;
    const eset = new Set(), eu = [], ev = [], estiff = [], apex = new Map();
    for (let f = 0; f < idxA.length; f += 3) {
      const tri = [idxA[f], idxA[f + 1], idxA[f + 2]];
      for (let e = 0; e < 3; e++) {
        let a = tri[e], b = tri[(e + 1) % 3]; if (a > b) { const t = a; a = b; b = t; }
        const key = a * n + b;
        if (!eset.has(key)) { eset.add(key); eu.push(a); ev.push(b); estiff.push(1); }
        let ap = apex.get(key); if (!ap) { ap = []; apex.set(key, ap); }
        const opp = tri[(e + 2) % 3]; if (!ap.includes(opp)) ap.push(opp);
      }
    }
    // Shear (diagonal) constraints across quads: stop sleeves/skirts from
    // collapsing and twisting into ragged tears under gravity.
    const sset = new Set();
    for (const [key, ap] of apex) {
      if (ap.length !== 2) continue;
      let a = ap[0], b = ap[1]; if (a > b) { const t = a; a = b; b = t; }
      const sk = a * n + b;
      if (a !== b && !sset.has(sk) && !eset.has(sk)) { sset.add(sk); eu.push(a); ev.push(b); estiff.push(0.45); }
    }
    const elen = new Float32Array(eu.length);
    for (let e = 0; e < eu.length; e++) { const a = eu[e] * 3, b = ev[e] * 3; elen[e] = Math.hypot(rest[b] - rest[a], rest[b + 1] - rest[a + 1], rest[b + 2] - rest[a + 2]); }
    const si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array;
    const anchor = new Set([this.idx.Hips, this.idx.Spine, this.idx.Spine1, this.idx.Spine2].filter(v => v !== undefined));
    if (!this._clothSegsRest) {
      const P = k => this.rpos[this.idx[k]] ? this.rpos[this.idx[k]].clone() : null;
      const S2 = [];
      const seg2 = (k1, k2, r) => { const a = P(k1), b = P(k2); if (a && b) S2.push([a, b, r]); };
      seg2('Hips', 'Spine', 0.16); seg2('Spine', 'Spine1', 0.17); seg2('Spine1', 'Spine2', 0.18); seg2('Spine2', 'Neck', 0.15); seg2('Neck', 'Head', 0.105);
      seg2('Spine2', 'LeftArm', 0.075); seg2('Spine2', 'RightArm', 0.075);
      for (const sd of ['Left', 'Right']) {
        seg2(sd + 'UpLeg', sd + 'Leg', 0.105); seg2(sd + 'Leg', sd + 'Foot', 0.08);
        seg2(sd + 'Arm', sd + 'ForeArm', 0.058); seg2(sd + 'ForeArm', sd + 'Hand', 0.05);
      }
      this._clothSegsRest = S2;
    }
    const pinned = new Uint8Array(n);
    const glue = new Float32Array(n);
    const looseV = FIT_LOOSE[rec.it && rec.it.fit] || 0;
    const tv = new V3();
    for (let i = 0; i < n; i++) {
      let bw = 0, bb = -1;
      for (let j = 0; j < 4; j++) { const w = sw[i * 4 + j]; if (w > bw) { bw = w; bb = si[i * 4 + j]; } }
      tv.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
      let clear = 1e9;
      for (const [a, b, r] of this._clothSegsRest) {
        const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
        const t = clamp(((tv.x - a.x) * abx + (tv.y - a.y) * aby + (tv.z - a.z) * abz) / Math.max(1e-9, abx * abx + aby * aby + abz * abz), 0, 1);
        const dx = tv.x - (a.x + abx * t), dy = tv.y - (a.y + aby * t), dz = tv.z - (a.z + abz * t);
        const dc = Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
        if (dc < clear) clear = dc;
      }
      if ((bw >= 0.35 && anchor.has(bb)) || clear < 0.028) { pinned[i] = 1; glue[i] = 1; continue; }
      // Skin-follow anchoring: particles near the body track their skinned
      // target closely (no sagging/torn holes at shoulders and sleeves);
      // far particles of loose items stay free to drape.
      let g = clear < 0.035 ? 0.75 : clear < 0.08 ? 0.55 : clear < 0.15 ? 0.35 : 0.18;
      // Suit-like (tight) garments hug the body with near-zero free swing;
      // loose garments keep their drape through the loose factor.
      g *= 1 - 0.5 * looseV;
      glue[i] = Math.max(0.08, Math.min(0.85, g));
    }
    const geo2 = geo.clone();
    geo2.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const mat2 = src.material.clone();
    mat2.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', ''); };
    mat2.customProgramCacheKey = () => 'clothsim1';
    mat2.side = THREE.DoubleSide; // folded flaps shade instead of culling to holes
    const vis = new THREE.Mesh(geo2, mat2);
    vis.frustumCulled = false; vis.castShadow = true; vis.receiveShadow = true;
    vis.name = 'clothsim-' + rec.it.id;
    this.group.add(vis);
    src.visible = false;
    rec.clothMesh = vis;
    rec._cloth = { n, rest, eu: Int32Array.from(eu), ev: Int32Array.from(ev), elen, estiff: Float32Array.from(estiff), pinned, glue, fresh: true, pos: Float32Array.from(rest), prev: Float32Array.from(rest), pt: Float32Array.from(rest), ppt: Float32Array.from(rest) };
  }
  _clothStep(dt) {
    const pr = this.avatar && this.avatar.proxies;
    if (!pr || !(dt > 0)) return;
    let any = false;
    for (const rec of pr.values()) if (rec.clothPending || rec._cloth) { any = true; break; }
    if (!any) return;
    this.group.updateMatrixWorld(true);
    const grav = new V3(0, -9.82, 0).applyQuaternion(this.group.quaternion.clone().invert());
    const seg = (k1, k2, r) => {
      const i1 = this.idx[k1], i2 = this.idx[k2];
      if (i1 === undefined || i2 === undefined) return null;
      return [this.group.worldToLocal(this.bones[i1].getWorldPosition(new V3())), this.group.worldToLocal(this.bones[i2].getWorldPosition(new V3())), r];
    };
    const segE = (k1, k2, rx, rz) => {
      const i1 = this.idx[k1], i2 = this.idx[k2];
      if (i1 === undefined || i2 === undefined) return null;
      return [this.group.worldToLocal(this.bones[i1].getWorldPosition(new V3())), this.group.worldToLocal(this.bones[i2].getWorldPosition(new V3())), rx, rz];
    };
    const segs = [segE('Hips', 'Spine', 0.168, 0.138), segE('Spine', 'Spine1', 0.174, 0.144), segE('Spine1', 'Spine2', 0.19, 0.154), seg('Spine2', 'Neck', 0.145), seg('Neck', 'Head', 0.115), seg('Spine2', 'LeftArm', 0.076), seg('Spine2', 'RightArm', 0.076), seg('LeftUpLeg', 'LeftLeg', 0.112), seg('LeftLeg', 'LeftFoot', 0.088), seg('RightUpLeg', 'RightLeg', 0.112), seg('RightLeg', 'RightFoot', 0.088), seg('LeftArm', 'LeftForeArm', 0.065), seg('LeftForeArm', 'LeftHand', 0.058), seg('RightArm', 'RightForeArm', 0.065), seg('RightForeArm', 'RightHand', 0.058)].filter(Boolean);
    const segB = segs.map(s => { const rr = Math.max(s[2], s[3] || s[2]) + 0.02; return [Math.min(s[0].x, s[1].x) - rr, Math.min(s[0].y, s[1].y) - rr, Math.min(s[0].z, s[1].z) - rr, Math.max(s[0].x, s[1].x) + rr, Math.max(s[0].y, s[1].y) + rr, Math.max(s[0].z, s[1].z) + rr]; });
    let floorY = 0;
    for (const s of ['Left', 'Right']) { const i = this.idx[s + 'Foot']; if (i !== undefined) floorY = Math.min(floorY, this.group.worldToLocal(this.bones[i].getWorldPosition(new V3())).y); }
    const tv = new V3();
    for (const rec of pr.values()) {
      if (rec.clothPending && !rec._cloth) {
        const pa = rec.mesh.geometry.attributes.position;
        if (!pa || Math.abs(pa.getX(0)) + Math.abs(pa.getY(0)) + Math.abs(pa.getZ(0)) < 1e-6) continue;
        try { this._clothInit(rec); } catch (e) { rec.clothPending = false; console.warn('cloth init', e); }
        if (!rec._cloth) continue;
      }
      const C = rec._cloth; if (!C) continue;
      const src = rec.mesh;
      try {
        if (!src.skeleton) throw new Error('no skeleton');
        src.skeleton.update();
        const { n, pos, prev, pt, ppt, pinned, glue, eu, ev, elen, estiff } = C;
        const bm = src.skeleton.boneMatrices;
        const gp0 = src.geometry.attributes.position.array, gsi = src.geometry.attributes.skinIndex.array, gsw = src.geometry.attributes.skinWeight.array;
        ppt.set(pt);
        for (let i = 0; i < n; i++) {
          const j = i * 3, rx = gp0[j], ry = gp0[j + 1], rz = gp0[j + 2];
          let x = 0, y = 0, z = 0;
          for (let k = 0; k < 4; k++) {
            const w = gsw[i * 4 + k]; if (!w) continue;
            const o = gsi[i * 4 + k] * 16;
            x += (bm[o] * rx + bm[o + 4] * ry + bm[o + 8] * rz + bm[o + 12]) * w;
            y += (bm[o + 1] * rx + bm[o + 5] * ry + bm[o + 9] * rz + bm[o + 13]) * w;
            z += (bm[o + 2] * rx + bm[o + 6] * ry + bm[o + 10] * rz + bm[o + 14]) * w;
          }
          pt[j] = x; pt[j + 1] = y; pt[j + 2] = z;
        }
        let bad = false;
        for (let i = 0; i < n; i += 16) { const j = i * 3; if (!isFinite(pt[j]) || !isFinite(pos[j]) || Math.abs(pos[j]) > 50) { bad = true; break; } }
        if (bad || C.fresh) { pos.set(pt); prev.set(pt); C.fresh = false; }
        for (let i = 0; i < n; i++) { const j = i * 3, dx = pos[j] - pt[j], dy = pos[j + 1] - pt[j + 1], dz = pos[j + 2] - pt[j + 2]; if (dx * dx + dy * dy + dz * dz > 0.2) { pos[j] = pt[j]; pos[j + 1] = pt[j + 1]; pos[j + 2] = pt[j + 2]; prev[j] = pt[j]; prev[j + 1] = pt[j + 1]; prev[j + 2] = pt[j + 2]; } }
        const sub = 3, h = Math.min(dt, 1 / 20) / sub, gxh = grav.x * h * h, gyh = grav.y * h * h, gzh = grav.z * h * h;
        const dynPin = C.dynPin || (C.dynPin = new Uint8Array(n));
        dynPin.fill(0);
        for (let i = 0; i < n; i++) { if (pinned[i]) continue; const j = i * 3, dx = pt[j] - ppt[j], dy = pt[j + 1] - ppt[j + 1], dz = pt[j + 2] - ppt[j + 2]; if (dx * dx + dy * dy + dz * dz > 0.0001) dynPin[i] = 1; }
        // Body collision: capsules for limbs, elliptical cross-sections for
        // the torso spine chain, clavicle segments for shoulders. Particles
        // are pushed out on the SAME side as their skinned target, so the
        // body can never cross the cloth surface. Runs on every particle
        // (pinned ones too — their targets may penetrate in some poses).
        const collide = () => {
          for (let i = 0; i < n; i++) {
            const j = i * 3; let x = pos[j], y = pos[j + 1], z = pos[j + 2]; let touched = false;
            for (let si = 0; si < segs.length; si++) {
              const bb = segB[si];
              if (x < bb[0] || y < bb[1] || z < bb[2] || x > bb[3] || y > bb[4] || z > bb[5]) continue;
              const s = segs[si], a = s[0], b = s[1];
              const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
              const t = clamp(((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / Math.max(1e-9, abx * abx + aby * aby + abz * abz), 0, 1);
              const cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
              if (s.length > 3) {
                const rx = s[2], rz = s[3];
                let ox = x - cx, oz = z - cz;
                const q = (ox / rx) * (ox / rx) + (oz / rz) * (oz / rz);
                if (q >= 1) continue;
                const tox = pt[j] - cx, toz = pt[j + 2] - cz;
                const tq = (tox / rx) * (tox / rx) + (toz / rz) * (toz / rz);
                if (tq >= 1 && (ox * tox + oz * toz < 0 || q < 1e-9)) { const f = 1.03 / Math.sqrt(tq); ox = tox * f; oz = toz * f; }
                else if (q < 1e-9) { ox = 0; oz = rz * 1.03; }
                else { const f = 1.03 / Math.sqrt(q); ox *= f; oz *= f; }
                x = cx + ox; z = cz + oz; touched = true;
              } else {
                const r = s[2];
                let ox = x - cx, oy = y - cy, oz = z - cz;
                const d2 = ox * ox + oy * oy + oz * oz;
                if (d2 >= r * r) continue;
                const tox = pt[j] - cx, toy = pt[j + 1] - cy, toz = pt[j + 2] - cz;
                const td2 = tox * tox + toy * toy + toz * toz;
                if (d2 < 1e-12 || (td2 >= r * r && ox * tox + oy * toy + oz * toz < 0)) {
                  if (td2 > 1e-12) { const f = r * 1.02 / Math.sqrt(td2); ox = tox * f; oy = toy * f; oz = toz * f; }
                  else { ox = 0; oy = 0; oz = r * 1.02; }
                } else { const f = r * 1.02 / Math.sqrt(Math.max(d2, 1e-12)); ox *= f; oy *= f; oz *= f; }
                x = cx + ox; y = cy + oy; z = cz + oz; touched = true;
              }
            }
            if (y < floorY + 0.006) y = floorY + 0.006;
            pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
            if (touched && !pinned[i] && !dynPin[i]) { prev[j] = pos[j] - (pos[j] - prev[j]) * 0.3; prev[j + 1] = pos[j + 1] - (pos[j + 1] - prev[j + 1]) * 0.3; prev[j + 2] = pos[j + 2] - (pos[j + 2] - prev[j + 2]) * 0.3; }
          }
        };
        for (let s2 = 0; s2 < sub; s2++) {
          for (let i = 0; i < n; i++) {
            const j = i * 3;
            if (pinned[i] || dynPin[i]) { pos[j] = pt[j]; pos[j + 1] = pt[j + 1]; pos[j + 2] = pt[j + 2]; prev[j] = ppt[j]; prev[j + 1] = ppt[j + 1]; prev[j + 2] = ppt[j + 2]; continue; }
            const x = pos[j], y = pos[j + 1], z = pos[j + 2];
            const gl0 = glue ? glue[i] : 0;
            const damp = 0.94 - 0.3 * gl0, vcap = 0.03 * (1 - 0.5 * gl0);
            let vx = (x - prev[j]) * damp, vy = (y - prev[j + 1]) * damp, vz = (z - prev[j + 2]) * damp;
            const vl = Math.sqrt(vx * vx + vy * vy + vz * vz); if (vl > vcap) { const f = vcap / vl; vx *= f; vy *= f; vz *= f; }
            prev[j] = x; prev[j + 1] = y; prev[j + 2] = z;
            const gf = 1 - 0.92 * gl0;
            pos[j] = x + vx + gxh * gf; pos[j + 1] = y + vy + gyh * gf; pos[j + 2] = z + vz + gzh * gf;
            const gl = glue ? glue[i] : 0;
            if (gl > 0) { pos[j] += (pt[j] - pos[j]) * gl; pos[j + 1] += (pt[j + 1] - pos[j + 1]) * gl; pos[j + 2] += (pt[j + 2] - pos[j + 2]) * gl; }
          }
          for (let it2 = 0; it2 < 4; it2++) {
            for (let e = 0; e < eu.length; e++) {
              const a = eu[e], b = ev[e], ja = a * 3, jb = b * 3;
              let dx = pos[jb] - pos[ja], dy = pos[jb + 1] - pos[ja + 1], dz = pos[jb + 2] - pos[ja + 2];
              const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-9) continue;
              const wa = (pinned[a] || dynPin[a]) ? 0 : 1, wb = (pinned[b] || dynPin[b]) ? 0 : 1, ws = wa + wb; if (!ws) continue;
              const f = (d - elen[e]) / d / ws * (estiff ? estiff[e] : 1);
              dx *= f; dy *= f; dz *= f;
              if (wa) { pos[ja] += dx * wa; pos[ja + 1] += dy * wa; pos[ja + 2] += dz * wa; }
              if (wb) { pos[jb] -= dx * wb; pos[jb + 1] -= dy * wb; pos[jb + 2] -= dz * wb; }
            }
            for (let i = 0; i < n; i++) if (pinned[i] || dynPin[i]) { const j = i * 3; pos[j] = pt[j]; pos[j + 1] = pt[j + 1]; pos[j + 2] = pt[j + 2]; }
          }
          collide();
          // One extra constraint pass after collision, then collide again so
          // the rendered state never has a particle inside the body.
          for (let e = 0; e < eu.length; e++) {
            const a = eu[e], b = ev[e], ja = a * 3, jb = b * 3;
            let dx = pos[jb] - pos[ja], dy = pos[jb + 1] - pos[ja + 1], dz = pos[jb + 2] - pos[ja + 2];
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-9) continue;
            const wa = (pinned[a] || dynPin[a]) ? 0 : 1, wb = (pinned[b] || dynPin[b]) ? 0 : 1, ws = wa + wb; if (!ws) continue;
            const f = (d - elen[e]) / d / ws * (estiff ? estiff[e] : 1);
            dx *= f; dy *= f; dz *= f;
            if (wa) { pos[ja] += dx * wa; pos[ja + 1] += dy * wa; pos[ja + 2] += dz * wa; }
            if (wb) { pos[jb] -= dx * wb; pos[jb + 1] -= dy * wb; pos[jb + 2] -= dz * wb; }
          }
          for (let i = 0; i < n; i++) if (pinned[i] || dynPin[i]) { const j = i * 3; pos[j] = pt[j]; pos[j + 1] = pt[j + 1]; pos[j + 2] = pt[j + 2]; }
          collide();
        }
        const gp = rec.clothMesh.geometry.attributes.position;
        gp.array.set(pos); gp.needsUpdate = true;
        rec.clothMesh.geometry.computeVertexNormals();
      } catch (e) {
        console.warn('cloth step disabled for', rec.it && rec.it.id, e);
        rec._cloth = null; rec.clothPending = false;
        if (rec.clothMesh) { rec.clothMesh.visible = false; }
        src.visible = true;
      }
    }
  }
  clearFx() { this.fx = { pulls: [], hits: [], heat: 0 }; this.react = { state: 'none', t: 0 }; if (this.rag && this.rag.active) this._ragStop(); this.hitCount = 0; if (this.ctrl) { this.ctrl.ik = {}; } }
  nearestBone(worldPt) {
    let best = null, bd = 1e9; const v = new V3(); const keys = ['Head', 'Neck', 'Spine2', 'Spine1', 'Spine', 'Hips', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
    for (const k of keys) { const i = this.idx[k]; const a = this.bones[i].getWorldPosition(v.clone()); const ch = this.bones[i].children.find(c => c.isBone); const b = ch ? ch.getWorldPosition(new V3()) : a; const ab = b.clone().sub(a); const t = clamp(worldPt.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1); const d = a.addScaledVector(ab, t).distanceTo(worldPt); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  _anchor(worldPt) { const k = this.nearestBone(worldPt), i = this.idx[k]; return { bone: i, key: k, off: this.bones[i].worldToLocal(worldPt.clone()) }; }
  _anchorWorld(a, out) { return this.bones[a.bone].localToWorld(out.copy(a.off)); }
  hit(worldPt, worldNormal, force = 1) {
    if (this.rag && this.rag.active) { this.rag.push(worldPt, worldNormal.clone().multiplyScalar(-1), force); this._addHitFx(worldPt, worldNormal, force); return; }
    this._addHitFx(worldPt, worldNormal, force);
    const r = this.react; this.fx.heat += .36 * force; this.hitCount++; this.lastHit = { pt: worldPt.clone(), n: worldNormal.clone(), a: this._anchor(worldPt) }; this.lastHitT = this._time;
    if (r.state === 'none' || r.state === 'flinch') { r.state = 'flinch'; r.t = 0; this.flinchDir = worldNormal.clone().multiplyScalar(-1).setY(0).normalize(); this.flinchAmp = .5 + force * .4; }
    if (r.state === 'grab') { if (this.fx.heat > 1.7) this._fall(worldNormal.clone().multiplyScalar(-1), force); }
    else if (this.fx.heat > 1.0 && r.state !== 'fall') { r.state = 'grab'; r.t = 0; r.hitAnchor = this.lastHit.a; this.flinchDir = worldNormal.clone().multiplyScalar(-1).setY(0).normalize(); this.fx.grabHeat = this.fx.heat; }
    if (force > 2.2) this._fall(worldNormal.clone().multiplyScalar(-1), force);
  }
  _addHitFx(pt, n, force) {
    const a = this._anchor(pt), loc = this.group.worldToLocal(pt.clone());
    const nl = n.clone().transformDirection(new THREE.Matrix4().copy(this.group.matrixWorld).invert()).normalize();
    const h = this.fx.hits; h.push({ a, s: 1, t: 0 }); if (h.length > 4) h.shift();
    const p = this.fx.pulls; p.push({ a, dir: nl.clone().multiplyScalar(-1), amp: .018 * Math.min(2, force), r: .055 * this.s, t: 0, kind: 'dent', v: 0, x: 1 }); if (p.length > 4) { const k = p.findIndex(q => q.kind === 'dent'); if (k >= 0) p.splice(k, 1); else p.shift(); }
  }
  
  grabStart(hit) { this.grab = { a: this._anchor(hit.point), n: hit.face ? hit.face.normal.clone() : new V3(0, 0, 1), disp: new V3(), v: new V3(), tgt: new V3(), r: .05 * this.s, active: true, k: 0 }; return this.grab; }
  grabMove(worldPt) { const g = this.grab; if (!g) return; const a = this._anchorWorld(g.a, new V3()); const d = worldPt.clone().sub(a); const mx = .14 * this.s; if (d.length() > mx) d.setLength(mx); g.tgt.copy(this.toLocalDir(d)); }
  grabEnd() { if (this.grab) { this.grab.active = false; this.grab.tgt.set(0, 0, 0); } }
  _fxStep(dt) {
    const U = this.U, UB = this.UB, W = new V3(), t = this._time;
    for (let k = 0; k < 4; k++) { U.uPull.value[k].set(0, 0, 0, 0); U.uPullV.value[k].set(0, 0, 0); UB.uHitP.value[k].set(0, 0, 0, 0); }
    let n = 0;
    for (let i = this.fx.pulls.length - 1; i >= 0; i--) { const p = this.fx.pulls[i]; p.t += dt; if (p.t > .6) { this.fx.pulls.splice(i, 1); continue; } }
    for (const p of this.fx.pulls) { if (n >= 3) break; this._anchorWorld(p.a, W); const loc = this.group.worldToLocal(W.clone()); const env = Math.exp(-p.t * 7) * Math.cos(p.t * 14) ; U.uPull.value[n].set(loc.x, loc.y, loc.z, p.r); U.uPullV.value[n].copy(p.dir).multiplyScalar(p.amp * env); n++; }
    const g = this.grab;
    if (g) {
      const k = g.active ? 1 : 1; const kk = 160, cc = g.active ? 18 : 5.5; const acc = g.tgt.clone().sub(g.disp).multiplyScalar(kk).addScaledVector(g.v, -cc); g.v.addScaledVector(acc, dt); g.disp.addScaledVector(g.v, dt);
      this._anchorWorld(g.a, W); const loc = this.group.worldToLocal(W.clone());
      if (n < 4) { U.uPull.value[n].set(loc.x, loc.y, loc.z, g.r * (1 + g.disp.length() * 4)); U.uPullV.value[n].copy(g.disp); n++; }
      if (!g.active && g.disp.length() < 1e-4 && g.v.length() < 1e-3) this.grab = null;
    }
    
    let m = 0; for (let i = this.fx.hits.length - 1; i >= 0; i--) { const h = this.fx.hits[i]; h.t += dt; h.s = Math.max(0, h.s - dt * 0.055); if (h.s <= 0) { this.fx.hits.splice(i, 1); continue; } }
    for (const h of this.fx.hits) { if (m >= 4) break; this._anchorWorld(h.a, W); const loc = this.group.worldToLocal(W.clone()); UB.uHitP.value[m].set(loc.x, loc.y, loc.z, h.s * .75); m++; }
    this.fx.heat = Math.max(0, this.fx.heat - dt * .28);
  }
  _reactOverlay(dt) {
    const r = this.react; if (r.state === 'none' || r.state === 'fall' || r.state === 'lie') return;
    const idx = this.idx; let amp = 0, fold = 0;
    if (r.state === 'flinch') { const u = r.t / .45; amp = Math.sin(Math.PI * clamp(u, 0, 1)) * (this.flinchAmp || 1) * .22; }
    if (r.state === 'grab') { const u = clamp(r.t / .35, 0, 1); amp = .16 * u; fold = .55 * u + Math.sin(r.t * 7) * .03; this.hipsOff.y -= .05 * this.s * u; if (r.hitAnchor) { const part = r.hitAnchor.key; const side = /Right/.test(part) ? 'Right' : 'Left'; const arm = (/Left/.test(part) ? 'Right' : /Right/.test(part) ? 'Left' : 'Right') + 'Hand'; this.ctrl.ik[arm] = { fn: () => this._anchorWorld(r.hitAnchor, new V3()), w: u, pole: this._cs(.4, -.4, -.5) }; if (/Spine|Hips|Neck/.test(part)) this.ctrl.ik[(side === 'Left' ? 'Right' : 'Left') + 'Hand'] = { fn: () => this._anchorWorld(r.hitAnchor, new V3()), w: u, pole: this._cs(-.4, -.4, -.5) }; } }
    if (amp <= 0) return;
    const d = this.flinchDir || new V3(0, 0, -1), ax = new V3().crossVectors(new V3(0, 1, 0), d).normalize(), q = new QT().setFromAxisAngle(ax, amp);
    const qf = new QT().setFromAxisAngle(this._cs(1, 0, 0).setY(0).normalize(), fold);
    for (const [k, w] of [['Spine', .4], ['Spine1', .6], ['Spine2', .8], ['Neck', .9], ['Head', 1]]) { const i = idx[k]; if (i === undefined) continue; this.ov[i].copy(new QT().slerp(q, w)).multiply(new QT().slerp(qf, w)); this.hasOv[i] = 1; }
    const hips = idx.Hips; if (fold > 0) { this.ov[hips].copy(new QT().slerp(qf, .3)); this.hasOv[hips] = 1; }
    const qc = this.ov[idx.Spine2];
    for (const i of this.armSet) if (this.hasAim[i]) this.aimDir[i].applyQuaternion(qc);
  }
  _reactStep(dt) {
    const r = this.react; r.t += dt;
    if (r.state === 'flinch' && r.t > .5) r.state = 'none';
    if (r.state === 'grab') {
      const back = this.toWorldDir(new V3(0, 0, -this.F)).setY(0); if (this.flinchDir) back.copy(this.flinchDir);
      if (r.t < 1.1) this.group.position.addScaledVector(back, dt * .32 * clamp(r.t * 3, 0, 1));
      if (r.t > 2.4 + Math.min(1.5, (this.fx.grabHeat || 1) - 1)) { r.state = 'none'; this.ctrl.ik = {}; }
      if (this.fx.heat > 1.9) this._fall(back.clone().multiplyScalar(-1), 1.4);
    } else if (r.state === 'none' && Object.keys(this.ctrl.ik || {}).length && !this.socialIK) this.ctrl.ik = this.ctrl.ik;
    if (r.state === 'fall') { if (this.rag && this.rag.active) { if ((r.t > 1.2 && this.rag.calm(dt) > 1.0) || r.t > 6) { r.state = 'lie'; r.t = 0; } } else if (r.t > .5) { r.state = 'lie'; r.t = 0; this.setAnimation(Math.random() < .5 ? 'lie_back' : 'lie_prone', { force: true }); } }
    else if (r.state === 'lie') { if (this.rag && this.rag.active) this.rag.calm(dt); if (r.t > 2.2) this._getupStart(); }
    else if (r.state === 'getup') { if (r.t > r.dur) { r.state = 'none'; this.snap = null; this.setAnimation('idle', { force: true }); this.lift = 0; this.clearIK(); this.fx.heat = 0; this.fightHealth = 1; } }
  }
  _fall(dir, force) {
    if (this.react.state === 'fall') return; this.react.state = 'fall'; this.react.t = 0; this.ctrl.ik = {}; this.fx.heat = 0;
    const R = Character.Ragdoll; if (R && Character.CANNON) { this.rag = new R(this); this.rag.start(dir.clone().setY(0.15).normalize().multiplyScalar(2.2 * force)); } else { this.setAnimation(Math.random() < .5 ? 'lie_back' : 'lie_prone', { force: true }); }
    this.onFall && this.onFall(this);
  }
  _ragStop() { if (this.rag) { this.rag.stop(); this.rag = null; } }
  _ragPose() { this.rag.step(this._dt || 1 / 60); this.rag.apply(); }
  _poseSnapshot(name) { const keep = this.mode; this.mode = name; this.hasAim.fill(0); this.hasFull.fill(0); this.hasCurl.fill(0); this.hasOv.fill(0); this.hipsOff.set(0, 0, 0); this._authorPose(name, 0); this._solve(); const out = { q: this.target.map(q => q.clone()), contact: this.ctrl.contact }; this.mode = keep; return out; }
  _getupStart() {
    const r = this.react; let wasRag = !!(this.rag && this.rag.active);
    
    const hq = this.bones[this.idx.Hips].getWorldQuaternion(new QT()), up = new V3(0, 1, 0).applyQuaternion(hq), fw = new V3(0, 0, this.F).applyQuaternion(hq);
    const supine = fw.y > 0; let lying = Math.abs(fw.y) > .45 ? (supine ? 'lie_back' : 'lie_prone') : (supine ? 'lie_back' : 'lie_prone');
    if (wasRag) {
      const hw = this.bones[this.idx.Hips].getWorldPosition(new V3()), faceDir = up.clone().setY(0).normalize().multiplyScalar(supine ? -1 : 1);
      const worldQ = {}, ps = []; this.bones.forEach((b, i) => { ps[i] = b.quaternion.clone(); });
      const Hq = this.bones[this.idx.Hips].getWorldQuaternion(new QT()); const Hp = this.bones[this.idx.Hips].getWorldPosition(new V3());
      this._ragStop();
      const yaw = Math.atan2(faceDir.x * this.F, faceDir.z * this.F); this.group.quaternion.setFromAxisAngle(AY, yaw); this.group.position.set(Hp.x - 0, 0, Hp.z - 0); this.group.updateMatrixWorld(true);
      
      const gqi = this.group.quaternion.clone().invert(); this.bones[this.idx.Hips].quaternion.copy(gqi.multiply(Hq));
      this.hipsOff.set(0, Hp.y - this.rpos[this.idx.Hips].y, 0); this.lift = 0;
      this.snap = { q: this.bones.map(b => b.quaternion.clone()) };
    } else this.snap = { q: this.bones.map(b => b.quaternion.clone()) };
    this.snapHipY = this.hipsOff.y; this.lying = lying;
    this.getupSeq = [{ t: .6, p: this._poseSnapshot(lying) }, { t: 1.0, p: this._poseSnapshot('squat') }, { t: .8, p: this._poseSnapshot('idle') }];
    r.state = 'getup'; r.t = 0; r.dur = .6 + 1.0 + .8 + .05;
  }
  _getupPose(dt) {
    const r = this.react, seq = this.getupSeq; let t = r.t, prev = this.snap, k = 0;
    for (const ph of seq) { if (t <= ph.t || ph === seq[seq.length - 1]) { k = clamp(t / ph.t, 0, 1); k = k * k * (3 - 2 * k); for (let i = 0; i < this.target.length; i++) this.target[i].copy(prev.q[i]).slerp(ph.p.q[i], k); this.ctrl.contact = 'body'; this._gu = ph; break; } t -= ph.t; prev = ph.p; }
    this.hasAim.fill(0); this.hasFull.fill(0); this.hasCurl.fill(0); this.blend = 1; this._gettingUp = true;
    
    this._skipSolve = true;
  }
   
  setLoose(i, v) { }
}
Character.Ragdoll = Ragdoll;

const ANIM_CDN = 'https://cdn.jsdelivr.net/gh/readyplayerme/animation-library@master/';
const clipCache = new Map(), tposeCache = new Map();
async function loadGLTF(url) { const { GLTFLoader } = await IMP('three/addons/loaders/GLTFLoader.js'); return await new GLTFLoader().loadAsync(url); }
function skeletonFrom(gltf) {
  const names = [], parent = [], T = [], restQ = [], ix = {}; const nodes = {}; gltf.scene.traverse(o => { if (o.name) nodes[o.name] = o; });
  const root = nodes.Hips; const walk = (o, p) => { if (!o.isBone && o !== root && !/Hips|Spine|Neck|Head|Left|Right|Toe/.test(o.name)) return; const n = names.length; names.push(o.name); parent.push(p); T.push(o.position.clone()); restQ.push(o.quaternion.clone()); ix[o.name] = n; for (const c of o.children) walk(c, n); };
  walk(root, -1); return { names, parent, T, restQ, ix };
}
async function loadMocap(sexFolder, name) {
  const key = sexFolder + '/' + name; if (clipCache.has(key)) return clipCache.get(key);
  const pr = (async () => {
    let tp = tposeCache.get(sexFolder);
    if (!tp) { tp = loadGLTF(ANIM_CDN + sexFolder + '/glb/' + (sexFolder === 'feminine' ? 'Feminine' : 'Masculine') + '_TPose.glb').then(g => { const sk = skeletonFrom(g); const q = sk.restQ, N = sk.names.length, Wp = Array.from({ length: N }, () => new V3()), Wq = Array.from({ length: N }, () => new QT()); const hp = g.scene.getObjectByName('Hips').position.clone(); Character.fk(sk, q, hp, Wp, Wq); sk.restWp = Wp; sk.restWq = Wq; return sk; }); tposeCache.set(sexFolder, tp); }
    const rest = await tp; const cat = /Idle/.test(name) && !/Falling/.test(name) ? 'idle' : /Dances/.test(name) ? 'dance' : /Talking|Expressions/.test(name) ? 'expression' : 'locomotion'; const g = await loadGLTF(ANIM_CDN + sexFolder + '/glb/' + cat + '/' + name + '.glb'); const sk = skeletonFrom(g); const an = g.animations[0];
    sk.restWp = rest.restWp; sk.restQ = rest.restQ; 
    
    if (sk.names.length !== rest.names.length) { const wp = []; sk.names.forEach(n => wp.push(rest.restWp[rest.ix[n]] || new V3())); sk.restWp = wp; sk.restQ = sk.names.map(n => (rest.ix[n] !== undefined ? rest.restQ[rest.ix[n]] : new QT())); }
    const fps = 30, dur = an.duration, frames = Math.max(2, Math.round(dur * fps)); const q = new Array(sk.names.length).fill(null); let hips = new Float32Array(frames * 3);
    for (const tr of an.tracks) {
      const [nm, prop] = [tr.name.split('.')[0], tr.name.split('.').pop()]; const n = sk.ix[nm]; if (n === undefined) continue; const it = tr.createInterpolant();
      if (prop === 'quaternion') { const arr = new Float32Array(frames * 4); for (let f = 0; f < frames; f++) { const r = it.evaluate(f / fps); arr.set(r, f * 4); } q[n] = arr; }
      else if (prop === 'position' && nm === 'Hips') { for (let f = 0; f < frames; f++) { const r = it.evaluate(f / fps); hips.set(r, f * 3); } }
    }
    const h0 = new V3(hips[0], hips[1], hips[2]), hN = new V3(hips[(frames - 1) * 3], hips[(frames - 1) * 3 + 1], hips[(frames - 1) * 3 + 2]);
    const drift = new V3(hN.x - h0.x, 0, hN.z - h0.z); const speed = Math.hypot(drift.x, drift.z) / dur;
    const clip = { name, sk, q, hips, fps, frames, dur: frames / fps, h0, hy0: rest.restWp[rest.ix.Hips].y, drift, speed, air: /Jump|Falling/.test(name), ready: true };
    
    return clip;
  })();
  clipCache.set(key, pr); pr.catch(() => clipCache.delete(key)); return pr;
}

class HumanLibrary {
  static async create(opts = {}) {
    const st = opts.onStatus || (() => {});
    st('Загрузка движка (MakeHuman runtime)…');
    const engine = await loadEngine();
    const base = opts.base || await pickBase(opts.bases || ASSET_BASES, st);
    st('Загрузка манифеста, тела, морфов, рига…');
    const pkg = await engine.loadHumanPackage(base);
    installMorphs(engine, pkg);
    let pack = { items: new Map(), list: [] };
    let packB64 = opts.packB64 || null;
    if (!packB64 && opts.packUrl) { try { packB64 = await packB64FromUrl(opts.packUrl); } catch (e) { console.error('pack fetch', e); } }
    if (packB64) { st('Распаковка пака мешей (одежда, бельё, борода…)'); try { pack = await loadPack(packB64); } catch (e) { console.error('pack', e); } }
    return new HumanLibrary(engine, pkg, base, opts, pack);
  }
  constructor(engine, pkg, base, opts, pack) {
    this.engine = engine; this.pkg = pkg; this.base = base; this.pack = pack;
    this.textureSize = opts.textureSize || '2k'; this.anisotropy = opts.anisotropy || 8;
    this.skins = pkg.manifest.skins.map(s => s.id);
    this.catalog = this._buildCatalog();
  }
  _buildCatalog() {
    const E = this.engine, P = this.pkg.manifest.proxies, b = this.base, prev = p => (p.preview ? b + '/' + p.preview : null);
    const hair = P.filter(p => p.kind === 'hair').map(p => { const i = E.hairInfo ? E.hairInfo(p.id) : { label: p.id, fit: 'unisex' }; return { id: p.id, label: i.label, fit: i.fit, preview: prev(p) }; });
    const clothes = P.filter(p => p.kind === 'clothes').map(p => { const i = E.clothingInfo(p.id); return { id: p.id, label: i.label, fit: i.fit, slot: i.slot, tintable: !!p.tintable, preview: prev(p), hidesHair: !!p.hidesHair }; });
    return { hair, clothes, eyebrows: P.filter(p => p.kind === 'eyebrows').map(p => ({ id: p.id, tex: b + '/' + p.texture })), eyelashes: P.filter(p => p.kind === 'eyelashes').map(p => ({ id: p.id, tex: b + '/' + p.texture })),
      eyes: this.pkg.manifest.eyes, tones: E.HUMAN_SKIN_TONES, details: E.DETAIL_SLIDERS, hairColors: E.HUMAN_HAIR_COLORS, garmentColors: E.GARMENT_COLORS, eyeLabels: E.EYE_LABELS, eyeSwatch: E.EYE_SWATCH };
  }
  items(cat, sex) { return this.pack.list.filter(i => i.cat === cat && (!sex || i.sex === 'u' || i.sex === sex || sex === 'any')); }
  async spawn(sex, parent, race, build) { const ch = new Character(this); if (parent) parent.add(ch.group); await ch.loadState(makeState(sex || 'm', race || 'european', build || 'slim')); return ch; }
}

export { ASSET_BASES, DEFAULT_LIMBS, DEFAULT_SKIN, defaultState, mergeState, RACES, BUILDS, makeState, RU, partTexture, FIT_LOOSE, HumanLibrary, Character, Ragdoll, ANIM_CDN, loadMocap };
