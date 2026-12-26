import { V3, QT } from '../core/math.js';
import { IMP } from '../engine/runtime.js';
import { Character } from '../body/character.js';

export const ANIM_CDN = 'https://cdn.jsdelivr.net/gh/readyplayerme/animation-library@master/';
const clipCache = new Map(), tposeCache = new Map();
async function loadGLTF(url) { const { GLTFLoader } = await IMP('three/addons/loaders/GLTFLoader.js'); return await new GLTFLoader().loadAsync(url); }
function skeletonFrom(gltf) {
  const names = [], parent = [], T = [], restQ = [], ix = {}; const nodes = {}; gltf.scene.traverse(o => { if (o.name) nodes[o.name] = o; });
  const root = nodes.Hips; const walk = (o, p) => { if (!o.isBone && o !== root && !/Hips|Spine|Neck|Head|Left|Right|Toe/.test(o.name)) return; const n = names.length; names.push(o.name); parent.push(p); T.push(o.position.clone()); restQ.push(o.quaternion.clone()); ix[o.name] = n; for (const c of o.children) walk(c, n); };
  walk(root, -1); return { names, parent, T, restQ, ix };
}
export async function loadMocap(sexFolder, name) {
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
