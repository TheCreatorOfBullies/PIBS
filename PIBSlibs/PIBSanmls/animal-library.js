// PIBSanmls animal avatar: loads a sourced (Quaternius CC0) skinned GLB,
// normalises it to the catalog size, plays ONLY the author's own clips
// (idle/walk/run/eat/attack/death/jump/swim...) and drives a small
// behaviour brain: wander, graze, flee, follow, stalk, charge, swim laps.
// Locomotion is in-place in the clips — the avatar root moves, turns and
// gets separated by the shared world (PIBSlibs/shared-world.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { NpcMind } from '../npc-brain.js';

const _loader = new GLTFLoader();
const _cache = new Map();
function loadGLTF(url) {
  if (!_cache.has(url)) _cache.set(url, _loader.loadAsync(url));
  return _cache.get(url);
}
/** True visual bbox of a skinned model: replicates the skinning shader math
 *  on sampled vertices. Needed because Quaternius GLBs ship with wild
 *  authored scales (root ×100, armature ×100, geometry ~0.05) — plain
 *  Box3.setFromObject on geometry gives nonsense for these. */
function skinnedBBox(root) {
  const min = new THREE.Vector3(1e9, 1e9, 1e9), max = new THREE.Vector3(-1e9, -1e9, -1e9);
  const v = new THREE.Vector3(), tmp = new THREE.Vector3(), acc = new THREE.Vector3();
  let found = false;
  root.traverse(o => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const sk = o.skeleton; sk.update();
    const geo = o.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    if (!pos || !si || !sw) return;
    found = true;
    const bm = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]));
    const step = Math.max(1, Math.floor(pos.count / 900));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
      acc.set(0, 0, 0);
      for (let j = 0; j < 4; j++) {
        const bi = si.getComponent(i, j), bw = sw.getComponent(i, j);
        if (!bw) continue;
        tmp.copy(v).applyMatrix4(bm[bi]);
        acc.addScaledVector(tmp, bw);
      }
      acc.applyMatrix4(o.bindMatrixInverse).applyMatrix4(o.matrixWorld);
      min.min(acc); max.max(acc);
    }
  });
  if (!found || !isFinite(min.x)) {
    const b = new THREE.Box3().setFromObject(root);
    return { min: b.min.clone(), max: b.max.clone() };
  }
  return { min, max };
}

const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);

function classifyClip(name) {
  const s = name.split('|').pop().toLowerCase();
  if (/death|die/.test(s)) return 'death';
  if (/attack|bite|headbutt|kick/.test(s)) return 'attack';
  if (/hitreact|hit/.test(s)) return 'hit';
  if (/swim/.test(s)) return /fast|impulse/.test(s) ? 'swimFast' : 'swim';
  if (/eat/.test(s)) return 'eat';
  if (/gallop(?!_jump)|(^|_)run/.test(s)) return 'run';
  if (/jump/.test(s)) return 'jump';
  if (/walk/.test(s)) return /slow/.test(s) ? 'walkSlow' : 'walk';
  if (/survey/.test(s)) return 'idle'; // Khronos Fox: Survey is its idle
  if (/idle/.test(s)) return /headlow/.test(s) ? 'idleLow' : 'idle';
  return 'other';
}

export class AnimalAvatar {
  constructor(entry, variant, opts = {}) {
    this.kind = 'animal';
    this.entry = entry;
    this.variant = variant;
    this.group = new THREE.Group();
    this.group.name = 'animal-' + entry.id;
    this.params = { size: 1, length: 1, heightMul: 1, age: 1, tint: null, ...(opts.params || {}) };
    this.state = 'idle';           // idle|walk|run|eat|follow|flee|charge|swim|attack|manual
    this.heading = rand(0, Math.PI * 2);
    this.yawFix = 0;
    this.vel = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.thinkT = rand(0, 0.5);
    this.stateT = 0;
    this.threat = null; this.threatT = 0;
    this.follow = null; this.followT = 0;
    this.manual = null;
    this.hopT = -1;
    this.speedNow = 0;
    this.group.userData.actor = this;
    this._tmpA = new THREE.Vector3(); this._tmpB = new THREE.Vector3();
  }

  get radius() { return this._radius || this.entry.radius || 0.4; }
  get pos() { return this.group.position; }
  get clipNames() { return this._clipNames || []; }

  async load(url) {
    const gltf = await loadGLTF(url);
    const model = SkeletonUtils.clone(gltf.scene);
    this._mats = [];
    model.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        if (o.material) {
          o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.userData._origColor = m.color ? m.color.clone() : null; this._mats.push(m); });
        }
      }
    });
    this.model = model;
    this.body = new THREE.Group();       // scale/offset wrapper
    this.body.add(model);
    this.group.add(this.body);

    this._authoredRootScale = model.scale.clone();

    // Animation mixer — author's clips, untouched. Root motion: Quaternius
    // clips are in-place (only body bob/sway tracks), so we just play them.
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {}; this.idles = [];
    this._clipNames = [];
    for (const clip of gltf.animations || []) {
      const short = clip.name.split('|').pop();
      this._clipNames.push(short);
      const act = this.mixer.clipAction(clip);
      const key = classifyClip(clip.name);
      act.userData = { key, short };
      if (key === 'idle') this.idles.push(act);
      if (!this.actions[key]) this.actions[key] = act;
    }
    this._cur = null;
    this.mixer.addEventListener('finished', e => {
      if (this._oneShot && e.action === this._oneShot) { this._oneShot = null; this.stateT = 0; this._resumeState(); }
    });

    // Measure the TRUE visual size & facing in authored space (idle pose).
    this.play('idle');
    this.mixer.update(0.001);
    this.group.updateMatrixWorld(true);
    const vis = skinnedBBox(model);
    this._vis = vis;
    const size = vis.max.clone().sub(vis.min);
    const fitLen = Math.max(size.x, size.z);
    const tgtLen = (this.variant && this.variant.length) || this.entry.length || 1;
    const tgtH = (this.variant && this.variant.height) || this.entry.height || 1;
    this._scaleBase = (this.entry.fit === 'length' ? tgtLen / Math.max(fitLen, 1e-9) : tgtH / Math.max(size.y, 1e-9));

    // Forward axis from the bind pose: head bone vs body bone (world, detached).
    const findBone = names => { for (const n of names) { const o = model.getObjectByName(n); if (o) return o; } return null; };
    const findBoneFuzzy = re => { let hit = null; model.traverse(o => { if (!hit && o.isBone && re.test(o.name)) hit = o; }); return hit; };
    const headO = findBone(['Head_end', 'Head']) || model.getObjectByName('head') || findBoneFuzzy(/head/i) || findBoneFuzzy(/neck|muzzle|snout/i);
    const bodyO = findBone(['Body', 'Torso', 'root', 'Root', 'Hips']) || findBoneFuzzy(/root|hips/i) || findBoneFuzzy(/body|torso|chest|spine/i);
    if (headO && bodyO) {
      const hp = headO.getWorldPosition(new THREE.Vector3());
      const bp = bodyO.getWorldPosition(new THREE.Vector3());
      const fx = hp.x - bp.x, fz = hp.z - bp.z;
      if (Math.hypot(fx, fz) > 1e-9) { this.yawFix = -Math.atan2(fx, fz); this._fwdX = Math.abs(fx) > Math.abs(fz); const fl = Math.hypot(fx, fz); this._fwdVec = { x: fx / fl, z: fz / fl }; }
    }

    this.applyParams();
    this._measureGaits();
    this.mind = this.entry.temperament === 'fish' ? null : new NpcMind('animal', this.entry.temperament);
    this._facePos = null;
    this.play('idle');
    return this;
  }

  applyParams() {
    if (!this.model) return;
    const p = this.params, e = this.entry;
    const ageS = 0.55 + 0.45 * clamp(p.age, 0, 1);
    const s = this._scaleBase * p.size * ageS;
    const ar = this._authoredRootScale || new THREE.Vector3(1, 1, 1);
    const lm = (this.variant && this.variant.lengthMul) || 1;
    const sx = ar.x * s * (this._fwdX ? p.length * lm : 1);
    const sy = ar.y * s * p.heightMul * (0.88 + 0.12 * clamp(p.age, 0, 1));
    const sz = ar.z * s * (this._fwdX ? 1 : p.length * lm);
    this.model.scale.set(sx, sy, sz);
    // body wrapper recentres the measured authored visual bbox on the group
    // origin (feet on y=0). Visual size scales ~linearly with root scale.
    const rel = { x: sx / ar.x, y: sy / ar.y, z: sz / ar.z };
    const vis = this._vis;
    if (vis) {
      const cx = (vis.min.x + vis.max.x) / 2, cz = (vis.min.z + vis.max.z) / 2;
      this.body.position.set(-cx * rel.x, -vis.min.y * rel.y, -cz * rel.z);
    }
    if (vis) {
      const foot = Math.max(vis.max.x - vis.min.x, vis.max.z - vis.min.z);
      this._radius = Math.min(2.2, Math.max(0.12, foot * 0.5 * Math.max(rel.x, rel.z) * 0.8));
    } else this._radius = Math.max(0.12, (e.radius || 0.4) * p.size * ageS);
    // tint multiplies the author's colours (vertex-colour materials multiply too)
    const tint = p.tint ? new THREE.Color(p.tint) : null;
    for (const m of this._mats) if (m.color && m.userData._origColor) m.color.copy(m.userData._origColor).multiply(tint || new THREE.Color(1, 1, 1));
    if (tint === null && this.variant && this.variant.tint) {
      const vt = new THREE.Color(this.variant.tint);
      for (const m of this._mats) if (m.color && m.userData._origColor) m.color.copy(m.userData._origColor).multiply(vt);
    }
  }

  setParams(patch) { Object.assign(this.params, patch); this.applyParams(); }

  _playAction(act, fade = 0.3, oneShot = false) {
    if (!act || this._cur === act) { if (act) this._cur = act; return; }
    const prev = this._cur;
    act.reset();
    act.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    act.clampWhenFinished = oneShot;
    act.enabled = true;
    act.setEffectiveWeight(1);
    act.fadeIn(fade);
    if (prev) prev.fadeOut(fade);
    this._cur = act;
    this._oneShot = oneShot ? act : null;
  }
  play(key, fade = 0.3) {
    if (key === 'idle' && this.idles.length) { const a = this.idles[Math.floor(Math.random() * this.idles.length)]; a.timeScale = 1; this._playAction(a, fade); return a; }
    const a = this.actions[key] || this.actions.idle || this.idles[0];
    if (!a) return a; // fish rigs may have no idle/walk actions at all
    a.timeScale = (this._gaitTs && this._gaitTs[key]) || 1;
    this._playAction(a, fade);
    return a;
  }
  playClipByName(short, fade = 0.3) {
    for (const k in this.actions) { const a = this.actions[k]; if (a.userData.short === short) { this.manual = { act: a, short }; this.state = 'manual'; this._playAction(a, fade, a.userData.key === 'attack' || a.userData.key === 'death' || a.userData.key === 'jump' || a.userData.key === 'hit'); return true; } }
    for (const a of this.idles) if (a.userData.short === short) { this.manual = { act: a, short }; this.state = 'manual'; this._playAction(a, fade); return true; }
    return false;
  }

  _resumeState() {
    if (this.manual && this._cur === this.manual.act && this._cur.isRunning?.()) return;
    this.manual = null;
    const want = this.state === 'eat' ? 'eat' : (this.state === 'walk' || this.state === 'follow') ? 'walk' : this.state === 'run' || this.state === 'flee' || this.state === 'charge' ? 'run' : this.entry.temperament === 'fish' ? 'swim' : 'idle';
    this.play(want, 0.25);
  }

  /** External stimulus: a human/animal poked it. Reaction depends on temperament. */
  poke(fromPos, strength = 1) {
    this.manual = null;
    const t = this.entry.temperament;
    const threat = fromPos ? fromPos.clone() : this.pos.clone();
    if (t === 'fish') { this._fishFast = 2.5; this.mind?.stimulus('poke', strength); return; }
    this.mind?.stimulus('poke', strength);
    const roll = Math.random();
    if (t === 'predator' && roll < (this.entry.id === 'wolf' ? 0.35 : 0.55)) {
      this.state = 'charge'; this.stateT = 0; this.threat = threat; this.threatT = 3;
      this.target.copy(threat);
    } else if (t === 'bold' && roll < 0.7) {
      this.state = 'charge'; this.stateT = 0; this.threat = threat; this.threatT = 3; this.target.copy(threat);
    } else if (t === 'pet') {
      this._hop();
    } else if (t === 'curious') {
      this.state = 'walk'; this.stateT = 0; this.target.copy(threat); this._approach = true;
    } else {
      this.state = 'flee'; this.stateT = 0; this.threat = threat; this.threatT = rand(1.8, 3) * strength;
    }
    this.thinkT = 0;
  }

  _hop() { if (this.hopT < 0) { this.hopT = 0; const a = this.actions.jump || this.actions.idle; if (a) this._playAction(a, 0.15, true); } }

  /** A human petted this animal: bond grows, happy hop (or stick to the human). */
  reactPet(humanActor) {
    this.manual = null;
    this.mind?.stimulus('pet', 1);
    if (humanActor && (this.entry.temperament === 'pet' || this.entry.temperament === 'curious')) {
      this.follow = humanActor; this.followT = 10; this.state = 'follow'; this.stateT = 0;
    } else this._hop();
  }

  /** Forward-axis scale relative to authored (for converting measured speeds). */
  _relFwd() {
    const ar = this._authoredRootScale || { x: 1, z: 1 };
    return this._fwdX ? this.model.scale.x / ar.x : this.model.scale.z / ar.z;
  }

  /** Measured natural speed of an in-place locomotion clip: during foot
   *  contact the foot travels backward relative to the body at exactly the
   *  ground speed — regress forward-coordinate over contact windows. */
  _measureGait(action) {
    const clip = action.getClip(), dur = clip.duration;
    if (!dur || dur <= 0 || !this._fwdVec) return null;
    // Terminal leg bones (Quaternius rigs end at *LowerLegL/R etc.)
    const legBones = [];
    this.model.traverse(o => { if (o.isBone && /foot|toe|paw|hoof|leg|shin|cannon|fetlock/i.test(o.name) && !/upper/i.test(o.name)) legBones.push(o); });
    const isDesc = (o, anc) => { for (let n = o.parent; n; n = n.parent) if (n === anc) return true; return false; };
    let feet = legBones.filter(b => !legBones.some(o => o !== b && isDesc(o, b)));
    if (!feet.length) feet = legBones;
    if (!feet.length) return null;
    // Hoof vertices: verts dominated by each terminal bone. The hoof vertex
    // is stationary on the ground during stance, so its backward travel
    // speed IS the ground speed (lower-leg bone origins under-read ~2.4x).
    const meshes = [];
    this.model.traverse(o => { if (o.isSkinnedMesh && o.skeleton && o.geometry.attributes.skinIndex) meshes.push(o); });
    const footVerts = feet.map(bone => {
      const out = [];
      for (const m of meshes) {
        const bi = m.skeleton.bones.indexOf(bone);
        if (bi < 0) continue;
        const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, pos = m.geometry.attributes.position;
        const stride = Math.max(1, Math.floor(pos.count / 4000));
        for (let i = 0; i < pos.count && out.length < 240; i += stride) {
          let bw = 0, bb = -1;
          for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; bb = si.getComponent(i, j); } }
          if (bb === bi && bw > 0.35) out.push({ m, i });
        }
        if (out.length) break;
      }
      return out;
    });
    if (footVerts.every(v => !v.length)) return null;
    const prevAct = this._cur;
    // play directly (fadeIn(0) would zero the weight in three): stop others, play this
    if (prevAct && prevAct !== action) prevAct.stop();
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.play();
    this.mixer.update(dur); // warmup loop
    const N = 110, dtS = dur / N, fv = this._fwdVec;
    const data = feet.map(() => []);
    const v = new THREE.Vector3(), tmp = new THREE.Vector3(), acc = new THREE.Vector3();
    const boneMatsCache = new Map();
    const vertWorld = (m, i) => {
      let bm = boneMatsCache.get(m);
      if (!bm) { bm = m.skeleton.bones.map((b, idx) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[idx])); boneMatsCache.set(m, bm); }
      const pos = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix);
      acc.set(0, 0, 0);
      for (let j = 0; j < 4; j++) { const bi2 = si.getComponent(i, j), bw = sw.getComponent(i, j); if (!bw) continue; tmp.copy(v).applyMatrix4(bm[bi2]); acc.addScaledVector(tmp, bw); }
      acc.applyMatrix4(m.bindMatrixInverse).applyMatrix4(m.matrixWorld);
      return acc;
    };
    for (let i = 0; i <= N; i++) {
      this.model.updateMatrixWorld(true);
      boneMatsCache.clear();
      feet.forEach((b, bi) => {
        const verts = footVerts[bi];
        if (!verts.length) return;
        let best = null;
        for (const { m, i: vi } of verts) {
          const w = vertWorld(m, vi);
          if (!best || w.y < best.y) best = { y: w.y, f: w.x * fv.x + w.z * fv.z };
        }
        if (best) data[bi].push({ t: i * dtS, f: best.f, y: best.y });
      });
      this.mixer.update(dtS);
    }
    action.stop();
    if (prevAct) this._playAction(prevAct, 0.1);
    const speeds = [];
    for (const arr of data) {
      if (arr.length < 10) continue;
      let mn = 1e9, mx = -1e9;
      for (const q of arr) { if (q.y < mn) mn = q.y; if (q.y > mx) mx = q.y; }
      const thr = mn + 0.25 * (mx - mn);
      let run = [];
      const flush = () => {
        if (run.length >= 3) {
          const a = run[0], b = run[run.length - 1];
          const sl = (b.f - a.f) / Math.max(1e-6, b.t - a.t);
          if (sl < -0.05) speeds.push(-sl);
        }
        run = [];
      };
      for (const q of arr) { if (q.y <= thr) run.push(q); else flush(); }
      flush();
    }
    if (!speeds.length) return null;
    speeds.sort((a, b) => a - b);
    const med = speeds[Math.floor(speeds.length / 2)];
    return (med > 0.15 && med < 45) ? med : null;
  }

  _measureGaits() {
    this._gait = {}; this._gaitTs = {};
    for (const key of ['walk', 'run']) {
      const act = this.actions[key];
      if (!act) continue;
      const v = this._measureGait(act);
      if (!v) continue;
      this._gait[key] = v;
      // Quaternius gaits are authored gentle (toy-slow). Raise playback rate
      // toward the catalog's realistic target speed; root speed scales by the
      // same factor, so hoof contact stays slide-free at any tempo.
      const target = (this.entry.gait || {})[key] ?? v;
      this._gaitTs[key] = Math.min(2.2, Math.max(1, target / v));
    }
    this._gaitRel = this._relFwd();
  }

  /** World speed for a gait key: measured clip speed rescaled to current
   *  params, or the catalog fallback (fish, unmeasurable rigs). */
  _speedFor(key) {
    const m = this._gait && this._gait[key];
    if (m && this._gaitRel > 0) return m * (this._gaitTs?.[key] || 1) * (this._relFwd() / this._gaitRel);
    const g = (this.entry.gait || {})[key === 'swim' ? 'walk' : key === 'swimFast' ? 'run' : key];
    const base = (g !== undefined ? g : (key.includes('run') || key === 'swimFast' ? 5 : 1.4));
    return base * this.params.size * (0.55 + 0.45 * clamp(this.params.age, 0, 1));
  }

  _steer(dt, tx, tz, speed) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) {
      const want = Math.atan2(dx, dz);
      const turn = clamp(wrapPi(want - this.heading), -2.4 * dt, 2.4 * dt);
      this.heading += turn;
      const align = Math.max(0, Math.cos(wrapPi(want - this.heading)));
      this.speedNow = speed * (0.35 + 0.65 * align);
      this.pos.x += Math.sin(this.heading) * this.speedNow * dt;
      this.pos.z += Math.cos(this.heading) * this.speedNow * dt;
    } else this.speedNow = 0;
    return dist;
  }

  update(dt, world) {
    if (!this.mixer) return;
    this.stateT += dt;
    this.thinkT -= dt;
    if (this.threatT > 0) this.threatT -= dt;
    if (this.followT > 0) this.followT -= dt; else this.follow = null;
    if (this._fishFast > 0) this._fishFast -= dt;

    const isFish = this.entry.temperament === 'fish';
    if (isFish && world && world.pond) {
      const P = world.pond;
      this._orbit = (this._orbit ?? rand(0, 6.28)) + dt * (this._fishFast > 0 ? this._speedFor('swimFast') : this._speedFor('swim')) / Math.max(0.5, P.orbitR || P.r * 0.6);
      const R = (P.orbitR || P.r * 0.6) * (0.8 + 0.3 * Math.sin(this._orbit * 0.7 + (this._seed = this._seed ?? rand(0, 9))));
      const nx = P.x + Math.cos(this._orbit) * R, nz = P.z + Math.sin(this._orbit) * R;
      const dx = nx - this.pos.x, dz = nz - this.pos.z;
      const want = Math.atan2(dx, dz);
      this.heading += clamp(wrapPi(want - this.heading), -3 * dt, 3 * dt);
      const fsp = this._fishFast > 0 ? this._speedFor('swimFast') : this._speedFor('swim');
      this.pos.x += Math.sin(this.heading) * fsp * dt;
      this.pos.z += Math.cos(this.heading) * fsp * dt;
      this.pos.y = P.y + Math.sin(this.orbitPhase = (this.orbitPhase || 0) + dt * 2) * 0.02;
      this.group.rotation.set(0, this.heading + this.yawFix, 0);
      if (!this.manual) this.play(this._fishFast > 0 ? 'swimFast' : 'swim', 0.3);
      this.mixer.update(dt);
      return;
    }

    // --- brain tick ---
    if (this.thinkT <= 0 && !this.manual) {
      this.thinkT = rand(0.5, 1.4);
      this._brainTick(world);
    }

    // --- act on state ---
    const gait = this.entry.gait || { walk: 1.4, run: 5 };
    let clipWant = null;
    if (this.manual) {
      // user-triggered clip plays; locomotion paused
      this.speedNow = 0;
      clipWant = null;
    } else if (this.state === 'flee' && this.threat) {
      const dx = this.pos.x - this.threat.x, dz = this.pos.z - this.threat.z;
      const L = Math.hypot(dx, dz) || 1;
      this._steer(dt, this.pos.x + dx / L * 4, this.pos.z + dz / L * 4, this._speedFor('run'));
      clipWant = 'run';
      if (this.threatT <= 0) { this.state = 'idle'; this.stateT = 0; }
    } else if (this.state === 'charge') {
      const d = this._steer(dt, this.target.x, this.target.z, this._speedFor('run') * 1.05);
      clipWant = this.actions.run ? 'run' : 'attack';
      if (d < 0.9 || this.stateT > 2.2) {
        this.state = 'attack'; this.stateT = 0;
        const a = this.actions.attack;
        if (a) this._playAction(a, 0.12, true);
        const av = this._speedFor('run') * 0.7;
        this.vel.set(Math.sin(this.heading) * av, 0, Math.cos(this.heading) * av);
      }
    } else if (this.state === 'attack') {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 3));
      clipWant = null; // attack action keeps playing (one-shot)
      if (this.stateT > 1.2) { this.state = 'idle'; this.stateT = 0; this._resumeState(); }
    } else if (this.state === 'follow' && this.follow) {
      const fp = this.follow.pos || this.follow.group?.position;
      if (fp) {
        const dx = fp.x - this.pos.x, dz = fp.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.6) {
          const sp = d > 5 ? this._speedFor('run') : this._speedFor('walk');
          this._steer(dt, fp.x, fp.z, sp);
          clipWant = d > 5 ? 'run' : 'walk';
        } else { this.speedNow = 0; clipWant = 'idle'; }
      }
    } else if (this.state === 'walk') {
      const d = this._steer(dt, this.target.x, this.target.z, this._speedFor('walk'));
      clipWant = 'walk';
      if (d < 0.5 || this.stateT > 14) { this.state = 'idle'; this.stateT = 0; this._approach = false; }
    } else if (this.state === 'run') {
      const d = this._steer(dt, this.target.x, this.target.z, this._speedFor('run'));
      clipWant = 'run';
      if (d < 0.6 || this.stateT > 12) { this.state = 'idle'; this.stateT = 0; }
    } else if (this.state === 'eat') {
      this.speedNow = 0;
      clipWant = this.actions.eat ? 'eat' : 'idleLow';
      if (this.stateT > rand(2.2, 4)) { this.state = 'idle'; this.stateT = 0; }
    } else {
      this.speedNow = 0;
      clipWant = 'idle';
      if (this.stateT > rand(3, 7) && Math.random() < 0.25) this._hop();
    }
    if (clipWant && !this.manual && this.state !== 'attack') this.play(clipWant, 0.3);

    // world bounds: stay inside the shared field
    if (world && world.boundsR) {
      const d = Math.hypot(this.pos.x, this.pos.z);
      if (d > world.boundsR) {
        this.target.set(-this.pos.x * 0.4, 0, -this.pos.z * 0.4);
        this.state = 'walk'; this.stateT = 0; this.thinkT = Math.max(this.thinkT, 1);
      }
    }

    // hop arc (jump clip flourish) + heading apply
    if (this.hopT >= 0) {
      this.hopT += dt * 1.8;
      const gy = world ? world.groundHeight(this.pos.x, this.pos.z) : 0;
      const arc = this.hopT < 1 ? Math.sin(this.hopT * Math.PI) * 0.22 * this.params.size : 0;
      this.pos.y = gy + arc;
      if (this.hopT >= 1) this.hopT = -1;
    } else {
      this.pos.y = world ? world.groundHeight(this.pos.x, this.pos.z) : 0;
    }
    if (this._facePos && this.speedNow < 0.05 && !this.manual) {
      const wantF = Math.atan2(this._facePos.x - this.pos.x, this._facePos.z - this.pos.z);
      this.heading += clamp(wrapPi(wantF - this.heading), -2.5 * dt, 2.5 * dt);
    }
    this.group.rotation.set(0, this.heading + this.yawFix, 0);
    this.mixer.update(dt);
  }

  _senses(world) {
    const pos = this.pos, self = this;
    const wrap = a => {
      if (!a) return null;
      const p = a.pos || a.group.position;
      return { actor: a, x: p.x, z: p.z, dist: Math.hypot(p.x - pos.x, p.z - pos.z) };
    };
    const human = wrap(world.nearestActor(pos, 'human', 15));
    const predator = wrap(world.nearestActor(pos, 'any', 16, a => a !== self && a.kind === 'animal' && a.entry?.temperament === 'predator'));
    const prey = this.entry.temperament === 'predator'
      ? wrap(world.nearestActor(pos, 'any', 16, a => a !== self && a.kind === 'animal' && a.entry?.temperament !== 'predator')) : null;
    let anyActor = null;
    for (const a of world.actors) {
      if (a === self || a.kind === 'prop') continue;
      const w = wrap(a);
      if (w && (!anyActor || w.dist < anyActor.dist)) anyActor = w;
    }
    const hc = world.herdCenter ? world.herdCenter(this, 18) : null;
    return {
      pos: { x: pos.x, z: pos.z }, boundsR: world.boundsR || 12,
      isPond: (x, z) => world.isPond ? world.isPond(x, z) : false,
      human, predator, prey, anyActor,
      animal: (anyActor && anyActor.actor.kind === 'animal') ? anyActor : null,
      herd: hc ? { x: hc.x, z: hc.z, dist: Math.hypot(hc.x - pos.x, hc.z - pos.z) } : null,
      caps: { eat: !!this.actions.eat || !!this.actions.idleLow, jump: !!this.actions.jump }
    };
  }

  _applyIntent(intent, S) {
    const fp = intent.faceActor ? (intent.faceActor.pos || intent.faceActor.group?.position) : null;
    this._facePos = fp || null;
    switch (intent.mode) {
      case 'flee':
        if (!this.threat) this.threat = new THREE.Vector3();
        if (S.predator) this.threat.set(S.predator.x, 0, S.predator.z);
        this.state = 'flee'; this.stateT = 0; this.threatT = Math.max(this.threatT, 2.5); break;
      case 'charge':
        this.state = 'charge'; this.stateT = 0;
        if (intent.tx != null) this.target.set(intent.tx, 0, intent.tz);
        if (intent.actor) { if (!this.threat) this.threat = new THREE.Vector3(); const p = intent.actor.pos || intent.actor.group.position; this.threat.copy(p); }
        this.threatT = 2.5; break;
      case 'stalk': this.state = 'walk'; this.stateT = 0; this.target.set(intent.tx, 0, intent.tz); break;
      case 'hunt': this.state = 'run'; this.stateT = 0; this.target.set(intent.tx, 0, intent.tz); break;
      case 'follow':
        if (S.human) { this.follow = S.human.actor; this.followT = 6; }
        this.state = 'follow'; this.stateT = 0; break;
      case 'approach': this.state = 'walk'; this.stateT = 0; this.target.set(intent.tx, 0, intent.tz); this._approach = true; break;
      case 'inspect': this.state = 'idle'; this.stateT = 0; break;
      case 'graze': this.state = 'eat'; this.stateT = 0; break;
      case 'herd': case 'wander': this.state = 'walk'; this.stateT = 0; this.target.set(intent.tx, 0, intent.tz); break;
      case 'play': this._hop(); this.state = 'idle'; this.stateT = 0; break;
      default: this.state = 'idle'; this.stateT = 0;
    }
  }

  _brainTick(world) {
    // poke-triggered flee/charge plays out first; the mind resumes after
    if (this.threatT > 0 && (this.state === 'flee' || this.state === 'charge')) return;
    if (!world || !this.mind) return;
    const S = this._senses(world);
    const intent = this.mind.decide(0.8, S);
    this._applyIntent(intent, S);
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of this._mats || []) m.dispose();
    this.mixer?.stopAllAction();
  }
}
