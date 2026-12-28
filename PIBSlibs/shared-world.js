// PIBS shared world — the bridge between the PIBShums (people) and
// PIBSanmls (animals) libraries. One scene, one physics/actor registry:
// humans and animals coexist, collide (capsule separation), wander with
// their own brains, react to each other and can be poked by the user.
// Also hosts the OBJ importer: weight-transferred onto a human body
// (auto-rig by nearest body verts) or dropped into the world as a prop.
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { AnimalAvatar } from './PIBSanmls/animal-library.js';
import { variantURL } from './PIBSanmls/catalog.js';
import { loadMocap } from './PIBShums/human-library.js';
import { NpcMind } from './npc-brain.js';

const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const _qTmp = new THREE.Quaternion();
const _YUP = new THREE.Vector3(0, 1, 0);

export class SharedWorld {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.boundsR = opts.boundsR || 13;
    this.pond = { x: 6.2, z: -5.2, r: 3.4, y: 0.015, orbitR: 2.1 };
    this.actors = [];           // AnimalAvatar | human wrapper | prop wrapper
    this.onTalk = null;         // (text, actor) => void — speech bubbles in UI
    this.time = 0;
  }

  isPond(x, z) { const p = this.pond; return Math.hypot(x - p.x, z - p.z) < p.r; }
  groundHeight(x, z) { return this.isPond(x, z) ? 0.02 : 0; }

  async spawnAnimal(entry, variant, opts = {}) {
    const av = new AnimalAvatar(entry, variant, opts);
    await av.load(variantURL(variant));
    const p = opts.pos || { x: rand(-3, 3), z: rand(-3, 3) };
    av.pos.set(p.x, this.groundHeight(p.x, p.z), p.z);
    av.group.userData.actor = av;
    this.scene.add(av.group);
    this.actors.push(av);
    return av;
  }

  async spawnHuman(lib, opts = {}) {
    const sex = opts.sex || 'm';
    const ch = await lib.spawn(sex, this.scene, opts.race || 'european', opts.build || 'slim');
    // dress by default: casual top + bottom + shoes + hair from the hums pack
    if (opts.dress !== false) {
      try {
        const list = (lib.pack && lib.pack.list) || [];
        const sexKey = sex === 'f' ? 'f' : 'm';
        const pick = (cat, prefs) => {
          const cands = list.filter(i => i.cat === cat && (i.sex === 'u' || i.sex === sexKey || i.sex === 'any'));
          for (const p of prefs) { const hit = cands.find(i => p.test(i.id)); if (hit) return hit.id; }
          return cands[0] ? cands[0].id : null;
        };
        const w = ch.state.wear;
        w.top = pick('top', sexKey === 'f' ? [/tee/, /cami/, /tank/, /polo/] : [/tee/, /polo/, /tucked/, /shirt/]) || w.top;
        w.bottom = pick('bottom', sexKey === 'f' ? [/shorts/, /jeans/, /skirt_long/, /cargo/] : [/cargo/, /jeans/, /pants/, /shorts/, /wool/]) || w.bottom;
        w.uw = null;
        const shoes = pick('shoes', [/sneak/, /shoe/, /boot/, /trainer/]);
        if (shoes) w.shoes2 = shoes;
        const hairs = (lib.catalog && lib.catalog.hair) || [];
        const hair = hairs.find(h => /short|buzz|pixie|bob|crop|afro|bun|pony/i.test(h.id)) || hairs[0];
        if (hair) ch.state.hair = hair.id;
        await ch.commit();
      } catch (e) { console.warn('world dress human', e); }
    }
    const p = opts.pos || { x: rand(-3, 3), z: rand(-3, 3) };
    ch.group.position.set(p.x, 0, p.z);
    ch.group.rotation.y = rand(0, Math.PI * 2);
    const actor = {
      kind: 'human', ch, group: ch.group, pos: ch.group.position, entry: null, radius: 0.38,
      fem: (ch.state && ch.state.gender) === 1 || sex === 'f',
      state: 'idle', stateT: rand(1, 3), target: new THREE.Vector3(p.x, 0, p.z),
      heading: ch.group.rotation.y, clipName: null, clips: {}, worn: [],
      mind: new NpcMind('person', 'person'), petTarget: null, actT: 0, _facePos: null,
    };
    ch.group.userData.actor = actor;
    this.actors.push(actor);
    this._humanClip(actor, 'idle');
    return actor;
  }

  async _humanClip(actor, kind) {
    if (actor.clips[kind]) { this._applyHumanClip(actor, kind); return actor.clips[kind]; }
    if (actor.clipFailed && actor.clipFailed[kind]) return null;
    const fem = actor.fem;
    // names mirror the hums demo (its verified choices) + expression/dance clips
    const NAMES = fem ? {
      idle: 'F_Standing_Idle_001', walk: 'F_Walk_002', run: 'F_Run_001',
      talk: 'F_Talking_Variations_001', dance: 'F_Dances_001',
      crouch: 'F_Crouch_Walk_001', jump: 'F_Walk_Jump_001',
      wave: 'M_Standing_Expressions_001', point: 'M_Standing_Expressions_013',
      gesture: 'M_Standing_Expressions_008', gesture2: 'M_Standing_Expressions_017',
      gesture3: 'M_Standing_Expressions_002'
    } : {
      idle: 'M_Standing_Idle_001', walk: 'M_Walk_001', run: 'M_Run_001',
      talk: 'M_Talking_Variations_001', dance: 'M_Dances_001',
      crouch: 'M_Crouch_Walk_003', jump: 'M_Walk_Jump_001',
      wave: 'M_Standing_Expressions_001', point: 'M_Standing_Expressions_013',
      gesture: 'M_Standing_Expressions_008', gesture2: 'M_Standing_Expressions_017',
      gesture3: 'M_Standing_Expressions_002'
    };
    const name = NAMES[kind] || NAMES.idle;
    try {
      // folder follows the clip-name prefix: expression clips exist only in
      // the masculine set, and retargeting is by bone name (same skeleton),
      // so women play them from the masculine folder too.
      const clip = await loadMocap(name.startsWith('F_') ? 'feminine' : 'masculine', name);
      actor.clips[kind] = clip;
      this._applyHumanClip(actor, kind);
      return clip;
    } catch (e) {
      console.warn('world human clip', kind, name, e);
      (actor.clipFailed = actor.clipFailed || {})[kind] = true;
      if (kind !== 'idle') this._applyHumanClip(actor, 'idleFallback');
      return null;
    }
  }
  _applyHumanClip(actor, kind) {
    if (actor.clipName === kind) return;
    actor.clipName = kind;
    try {
      if (kind === 'idleFallback') actor.ch.setAnimation('idle', { force: true });
      else if (actor.clips[kind]) actor.ch.setAnimation('clip', { clip: actor.clips[kind], force: true });
      // Crouch_Walk is a moving clip; played in place for petting it must
      // crawl (near-frozen crouched stance), not march on the spot.
      if (actor.ch) {
        if (kind === 'crouch' && actor.clips.crouch) {
          actor.ch.speed = 0.12;
          if (actor.ch.clipT === 0 && actor.clips.crouch.dur) actor.ch.clipT = actor.clips.crouch.dur * 0.3;
        } else actor.ch.speed = 1;
      }
    } catch (e) { console.warn('human setAnimation', e); }
  }
  humanSay(actor, text) { if (this.onTalk) this.onTalk(text, actor); }

  removeActor(actor) {
    const i = this.actors.indexOf(actor);
    if (i >= 0) this.actors.splice(i, 1);
    if (actor.kind === 'animal') actor.dispose();
    else if (actor.group) actor.group.removeFromParent();
  }

  nearestActor(pos, kind = 'any', maxDist = 1e9, filter = null) {
    let best = null, bd = maxDist;
    for (const a of this.actors) {
      if (kind !== 'any' && a.kind !== kind) continue;
      if (filter && !filter(a)) continue;
      const p = a.pos || a.group.position;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  herdCenter(actor, radius) {
    let x = 0, z = 0, n = 0;
    for (const a of this.actors) {
      if (a === actor || a.kind !== 'animal' || !a.entry || a.entry.id !== actor.entry.id) continue;
      const p = a.pos;
      if (Math.hypot(p.x - actor.pos.x, p.z - actor.pos.z) > radius) continue;
      x += p.x; z += p.z; n++;
    }
    return n ? { x: x / n, z: z / n } : null;
  }

  pokeActor(actor, fromPos) {
    if (!actor) return;
    if (actor.kind === 'animal') actor.poke(fromPos);
    else if (actor.kind === 'human') {
      actor.state = 'idle'; actor.stateT = 0;
      this._humanClip(actor, 'idle');
    }
  }

  _personSenses(actor) {
    const p = actor.group.position;
    let predator = null, animal = null, otherHuman = null;
    for (const a of this.actors) {
      if (a === actor) continue;
      const q = a.pos || a.group.position;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (a.kind === 'animal') {
        if (a.entry?.temperament === 'predator' && (!predator || d < predator.dist))
          predator = { actor: a, x: q.x, z: q.z, dist: d };
        if (!animal || d < animal.dist)
          animal = { actor: a, x: q.x, z: q.z, dist: d, height: a.entry?.height || 1, radius: a.radius || 0.4 };
      } else if (a.kind === 'human' && (!otherHuman || d < otherHuman.dist)) {
        otherHuman = { actor: a, x: q.x, z: q.z, dist: d };
      }
    }
    let petTarget = null;
    if (actor.petTarget) {
      const q = actor.petTarget.pos || actor.petTarget.group.position;
      petTarget = { actor: actor.petTarget, x: q.x, z: q.z, dist: Math.hypot(q.x - p.x, q.z - p.z) };
    }
    return {
      pos: { x: p.x, z: p.z }, boundsR: this.boundsR,
      isPond: (x, z) => this.isPond(x, z), predator, animal, otherHuman, petTarget
    };
  }

  _humanFaceToward(actor, x, z, dt) {
    const g = actor.ch.group, F = actor.ch.F || 1;
    _qTmp.setFromAxisAngle(_YUP, Math.atan2((x - g.position.x) * F, (z - g.position.z) * F));
    g.quaternion.slerp(_qTmp, 1 - Math.exp(-dt * 4));
  }

  _personPhrase(actor, S) {
    if (S.predator && S.predator.dist < 7) return 'Осторожно, рядом хищник!';
    const an = S.animal;
    if (an) {
      const a = an.actor, nm = a.entry?.name || 'Животное', t = a.entry?.temperament;
      if (a.state === 'eat') return nm + ' сейчас пасётся.';
      if (t === 'predator') return nm + ' выглядит серьёзно… держу дистанцию.';
      if (t === 'pet') return 'Какой хороший ' + nm.toLowerCase() + '! Иди сюда.';
      if (t === 'fish') return 'Рыбы в пруду спокойны.';
      if (nm === 'Лошадь') return 'Красивая лошадь.';
      if (nm === 'Волк') return 'Волк как волк. Хищник.';
      return 'Интересное животное — ' + nm.toLowerCase() + '.';
    }
    if (S.otherHuman) return 'Хороший денёк для прогулки.';
    return 'Красивый денёк для прогулки.';
  }

  _petReaction(human, animal) {
    if (!animal) return;
    if (typeof animal.reactPet === 'function') animal.reactPet(human);
    else animal.mind?.stimulus('pet', 1);
    human.mind?.stimulus('petSuccess', 1);
    human.petTarget = null;
    const nm = (animal.entry?.name || 'животное').toLowerCase();
    this.humanSay(human, 'Глажу: ' + nm + ' в восторге.');
  }

  // ---- human–human social staging: hug / kiss / hold hands / massage /
  // tickle-belly / gesture-talk / dance pair. The coupled poses are IK over
  // authored internet mocap base clips (Ready Player Me idle/expressions) —
  // the same staging the PIBShums demo drives in its "interaction" tab.
  _socialBusy(actor) {
    return !!actor.social || actor.actT > 0.4 || actor.intent?.mode === 'flee' || actor.intent?.mode === 'petact';
  }

  _startSocial(a, b, kind, dur) {
    for (const [x, o, lead] of [[a, b, true], [b, a, false]]) {
      x.social = { partner: o, kind, t: 0, dur, lead, turn: 0, turnT: 0 };
      x.actT = dur;
      x.intent = null; x.clipName = null;
      this._humanClip(x, 'idle');
      try { x.ch.clearIK(); } catch (e) {}
    }
    if (kind === 'dancePair') { this._humanClip(a, 'dance'); this._humanClip(b, 'dance'); }
    else if (kind === 'talk2') { this._humanClip(a, 'talk'); a.social.turnT = 2.4; }
    a.mind?.stimulus('social', 1); b.mind?.stimulus('social', 1);
  }

  _endSocial(actor) {
    const s = actor.social;
    if (!s) return;
    const p = s.partner;
    actor.social = null; actor.actT = 0;
    try { actor.ch.clearIK(); actor.ch.setMood('neutral', 0); } catch (e) {}
    this._humanClip(actor, 'idle');
    if (p && p.social && p.social.partner === actor) {
      p.social = null; p.actT = 0;
      try { p.ch.clearIK(); p.ch.setMood('neutral', 0); } catch (e) {}
      this._humanClip(p, 'idle');
    }
  }

  _socialStep(actor, dt) {
    const s = actor.social;
    if (!s) return;
    const A = actor, B = s.partner;
    if (!B || !this.actors.includes(B)) { this._endSocial(actor); return; }
    s.t += dt;
    if (s.t >= s.dur) { this._endSocial(actor); return; }
    const kind = s.kind, t = s.t;
    const chA = A.ch, chB = B.ch, gA = chA.group, gB = chB.group;
    const D = { hug: .52, kiss: .44, hands: .8, belly: .64, massage: .62, dancePair: 1.25, talk2: 1.15 }[kind] || 1;
    let dx = gB.position.x - gA.position.x, dz = gB.position.z - gA.position.z;
    const dl = Math.hypot(dx, dz);
    if (dl > 3) { this._endSocial(actor); return; } // drifted apart — bail
    if (dl > 1e-4) { dx /= dl; dz /= dl; } else { dx = 1; dz = 0; }
    const mx = (gA.position.x + gB.position.x) / 2, mz = (gA.position.z + gB.position.z) / 2;
    const k = 1 - Math.exp(-dt * 2.4);
    gA.position.x += (mx - dx * D / 2 - gA.position.x) * k;
    gA.position.z += (mz - dz * D / 2 - gA.position.z) * k;
    gB.position.x += (mx + dx * D / 2 - gB.position.x) * k;
    gB.position.z += (mz + dz * D / 2 - gB.position.z) * k;
    this._humanFaceToward(A, gB.position.x, gB.position.z, dt);
    this._humanFaceToward(B, gA.position.x, gA.position.z, dt);
    const u = clamp(t / 1.2, 0, 1);
    const ik = (ch, key, e) => { try { ch.ctrl.ik[key] = e; } catch (err) {} };
    if (kind === 'hug' || kind === 'kiss') {
      for (const [c, o] of [[chA, chB], [chB, chA]]) {
        const back = o.toWorldDir(new THREE.Vector3(0, 0, -o.F)).normalize();
        const right = o.toWorldDir(new THREE.Vector3(o.sx, 0, 0)).normalize();
        const sp = o.bonePos('Spine2'), waist = o.bonePos('Spine');
        if (kind === 'hug') {
          ik(c, 'LeftHand', { fn: () => sp.clone().addScaledVector(back, .13).addScaledVector(right, -.1), w: u, pole: c._cs(.8, -.1, -.2) });
          ik(c, 'RightHand', { fn: () => sp.clone().addScaledVector(back, .13).addScaledVector(right, .1), w: u, pole: c._cs(-.8, -.1, -.2) });
        } else {
          ik(c, 'LeftHand', { fn: () => waist.clone().addScaledVector(back, .11).addScaledVector(right, -.1), w: u, pole: c._cs(.8, -.1, -.2) });
          ik(c, 'RightHand', { fn: () => o.bonePos('Neck').addScaledVector(back, .09), w: u, pole: c._cs(-.8, .1, -.2) });
          try { c.setMood('smiling', .5); } catch (e) {}
        }
      }
    } else if (kind === 'hands') {
      ik(chA, 'RightHand', { fn: () => chB.bonePos('LeftHand').add(new THREE.Vector3(0, -.015, 0)), w: u, pole: chA._cs(-.4, -.5, 0) });
      ik(chB, 'LeftHand', { fn: () => chA.bonePos('RightHand').add(new THREE.Vector3(0, -.015, 0)), w: u, pole: chB._cs(.4, -.5, 0) });
    } else if (kind === 'belly') {
      ik(chA, 'RightHand', { fn: () => { const p = chB.group.localToWorld(chB.LMK.belly.clone()); const ang = t * 2.4; return p.add(new THREE.Vector3(0, Math.sin(ang) * .035, 0)).addScaledVector(chB.toWorldDir(new THREE.Vector3(1, 0, 0)).normalize(), Math.cos(ang) * .035).addScaledVector(chB.toWorldDir(new THREE.Vector3(0, 0, chB.F)).normalize(), .035); }, w: u, pole: chA._cs(-.6, -.3, -.3) });
      try { chB.setMood('joy', .5); } catch (e) {}
    } else if (kind === 'massage') {
      const sq = Math.sin(t * 3) * .015;
      ik(chA, 'LeftHand', { fn: () => chB.bonePos('LeftArm').add(new THREE.Vector3(0, .03 + sq, 0)), w: u, pole: chA._cs(.7, -.2, -.3) });
      ik(chA, 'RightHand', { fn: () => chB.bonePos('RightArm').add(new THREE.Vector3(0, .03 - sq, 0)), w: u, pole: chA._cs(-.7, -.2, -.3) });
      try { chB.setMood('joy', .4); } catch (e) {}
    } else if (kind === 'talk2') {
      s.turnT -= dt;
      if (s.turnT <= 0) {
        s.turnT = rand(2.2, 3.2);
        s.turn ^= 1;
        const sp = s.turn ? B : A, li = s.turn ? A : B;
        const acts = ['wave', 'point', 'gesture', 'gesture2', 'gesture3', 'talk'];
        sp.clipName = null;
        this._humanClip(sp, acts[(Math.random() * acts.length) | 0]);
        li.clipName = null;
        this._humanClip(li, 'idle');
        try { sp.ch.setMood('neutral', 0); li.ch.setMood('smiling', .6); } catch (e) {}
      }
    }
  }

  /** Ask the nearest human to go pet this animal (UI button / interactions). */
  requestPet(animal) {
    if (!animal) return false;
    let best = null, bd = 1e9;
    const q = animal.pos || animal.group.position;
    for (const a of this.actors) {
      if (a.kind !== 'human') continue;
      const p = a.group.position, d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < bd) { bd = d; best = a; }
    }
    if (!best) {
      if (typeof animal.reactPet === 'function') animal.reactPet(null);
      else animal.mind?.stimulus('pet', 1);
      return false;
    }
    best.petTarget = animal;
    best.actT = 0; best.clipName = null;
    best.mind?.stimulus('petRequest', 1, animal);
    return true;
  }

  _humanThink(actor, dt) {
    // Coupled social act with another human (hug/kiss/hands/...): the
    // initiator drives placement + IK for both; the partner just stands.
    if (actor.social) {
      if (actor.social.lead) this._socialStep(actor, dt);
      return;
    }
    // Stationary clip action in progress (talk / dance / crouch-pet / watch): the human stands and plays an authored internet clip, facing its target.
    if (actor.actT > 0) {
      actor.actT -= dt;
      if (actor._facePos) this._humanFaceToward(actor, actor._facePos.x, actor._facePos.z, dt);
      if (actor.actT <= 0) { actor.clipName = null; this._humanClip(actor, 'idle'); }
      return;
    }
    const ch = actor.ch, g = ch.group;
    // Re-decide on a think timer (like animals), not every frame: per-frame
    // decisions made stroll/greet targets jump randomly and the human
    // dithered in place. Movement executes the cached intent between thinks.
    actor.thinkT = (actor.thinkT || 0) - dt;
    actor._decideDt = (actor._decideDt || 0) + dt;
    if (actor.thinkT <= 0 || !actor.intent) {
      actor.thinkT = rand(0.6, 1.1);
      const S = this._personSenses(actor);
      const intent = actor.mind ? actor.mind.decide(actor._decideDt, S) : { mode: 'idle', clip: 'idle' };
      actor._decideDt = 0;
      actor.intent = intent;
      const faceP = intent.faceActor ? (intent.faceActor.pos || intent.faceActor.group?.position) : null;
      actor._facePos = faceP || null;
      if (intent.say) this.humanSay(actor, intent.say === '@chat' ? this._personPhrase(actor, S) : intent.say === '@flee' ? 'Осторожно, хищник!' : intent.say);
      if (intent.mode === 'petact' && intent.actor) {
        this._humanClip(actor, 'crouch');
        actor.actT = intent.dur || 2.6;
        this._petReaction(actor, intent.actor);
        return;
      }
      if (intent.mode === 'social' && intent.actor) {
        const p = intent.actor;
        if (p && p !== actor && !this._socialBusy(p)) {
          this._startSocial(actor, p, intent.socialKind || 'talk2', intent.dur || rand(6, 10));
          return;
        }
        // partner busy — fall back to a friendly gesture-talk in place
        this._humanClip(actor, 'talk');
        actor.actT = 2.4;
        return;
      }
      if (['talk', 'dance', 'crouch', 'wave', 'point', 'gesture', 'gesture2', 'gesture3'].includes(intent.clip) || intent.mode === 'rest') {
        this._humanClip(actor, intent.mode === 'rest' ? 'idle' : intent.clip);
        actor.actT = intent.dur || 2.8;
        return;
      }
    }
    const intent = actor.intent;
    const need = intent.clip === 'run' ? 'run' : intent.clip === 'walk' ? 'walk' : intent.mode === 'flee' ? 'run' : null;
    if (!need) { this._humanClip(actor, 'idle'); return; }
    const clip = actor.clips[need];
    actor.target.set(intent.tx ?? g.position.x, 0, intent.tz ?? g.position.z);
    const dx = actor.target.x - g.position.x, dz = actor.target.z - g.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.45) {
      // arrived: stop and re-decide right away (chat / pet / next goal)
      if (actor.clipName) actor.clipName = null;
      this._humanClip(actor, 'idle');
      actor.thinkT = 0;
      return;
    }
    if (!clip) {
      this._humanClip(actor, need); // load; keep applying idle until ready
      if (actor.clipName !== 'idle' && !actor.clipFailed?.[need]) { actor.clipName = null; this._humanClip(actor, 'idle'); }
      return;
    }
    const speed = clip.speed || (need === 'run' ? 3.2 : 1.4);
    const F = ch.F || 1;
    _qTmp.setFromAxisAngle(_YUP, Math.atan2(dx * F, dz * F));
    g.quaternion.slerp(_qTmp, 1 - Math.exp(-dt * 5));
    const il = 1 / (dist || 1);
    const stepLen = Math.min(dist, speed * dt);
    g.position.x += dx * il * stepLen;
    g.position.z += dz * il * stepLen;
    actor.heading = Math.atan2(dx, dz);
    if (actor.clipName !== need) { actor.clipName = null; this._humanClip(actor, need); }
  }

  step(dt) {
    if (!(dt > 0)) return;
    this.time += dt;
    for (const a of this.actors) {
      if (a.kind === 'animal') a.update(dt, this);
      else if (a.kind === 'human') { this._humanThink(a, dt); try { a.ch.update(dt); } catch (e) {} }
    }
    // capsule separation on XZ (the "nobody walks through anybody" rule)
    const list = this.actors;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const A = list[i], B = list[j];
        // a coupled social pair (hug/kiss/hands) deliberately stands closer
        // than capsule distance — the social step owns their placement
        if (A.social && B.social && A.social.partner === B) continue;
        const pa = A.pos || A.group.position, pb = B.pos || B.group.position;
        const fa = A.entry?.temperament === 'fish', fb = B.entry?.temperament === 'fish';
        if (fa !== fb) continue; // fish stay in their pond plane
        let dx = pb.x - pa.x, dz = pb.z - pa.z;
        const rr = (A.radius || 0.4) + (B.radius || 0.4);
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) {
          // Coincident centers: deterministic golden-angle spread direction
          // (per index pair) so stacked actors always unfold, never stick.
          const ang = (i + 1) * 2.399963 + (j + 1) * 1.318116;
          dx = Math.cos(ang); dz = Math.sin(ang); d = 0;
        } else { dx /= d; dz /= d; }
        const half = (rr - d) * 0.5;
        const immA = A.kind === 'prop', immB = B.kind === 'prop';
        const mA = immA ? 0 : (immB ? 2 : 1), mB = immB ? 0 : (immA ? 2 : 1);
        pa.x -= dx * half * mA; pa.z -= dz * half * mA;
        pb.x += dx * half * mB; pb.z += dz * half * mB;
      }
    }
    // hard field bounds for land actors
    for (const a of list) {
      if (a.entry?.temperament === 'fish') continue;
      const p = a.pos || a.group.position;
      const d = Math.hypot(p.x, p.z);
      if (d > this.boundsR + 2) { p.x *= (this.boundsR + 2) / d; p.z *= (this.boundsR + 2) / d; }
      if (a.kind === 'animal') p.y = this.isPond(p.x, p.z) ? Math.max(p.y, this.pond.y) : p.y;
    }
  }

  // ---- OBJ import -------------------------------------------------------
  // mode 'wear': weight-transfer rig onto a human (nearest body verts ->
  // their bone weights), dressed on the character's own skeleton.
  // mode 'prop': plain mesh dropped into the world as a static obstacle.
  async importOBJ(file, opts = {}) {
    const text = await file.text();
    const root = new OBJLoader().parse(text);
    const meshes = [];
    root.traverse(o => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) throw new Error('В OBJ нет мешей');
    const onStatus = opts.onStatus || (() => {});
    if (opts.mode === 'wear') {
      const actor = opts.human;
      if (!actor || actor.kind !== 'human') throw new Error('Сначала создайте человека в мире');
      return this._wearOBJ(meshes, actor, opts, onStatus);
    }
    return this._propOBJ(meshes, opts);
  }

  _wearOBJ(meshes, actor, opts, onStatus) {
    const bodyMesh = actor.ch.avatar.body;
    const bg = bodyMesh.geometry;
    const bp = bg.attributes.position.array, siA = bg.attributes.skinIndex.array, swA = bg.attributes.skinWeight.array;
    const bCount = bg.attributes.position.count;
    const boneCount = (bodyMesh.skeleton && bodyMesh.skeleton.bones.length) || 64;
    // body bbox (bind frame)
    const bMin = [1e9, 1e9, 1e9], bMax = [-1e9, -1e9, -1e9];
    for (let i = 0; i < bCount; i++) for (let k = 0; k < 3; k++) { const v = bp[i * 3 + k]; if (v < bMin[k]) bMin[k] = v; if (v > bMax[k]) bMax[k] = v; }
    // spatial hash over body bind verts
    const cell = 0.06, hash = new Map();
    const keyOf = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
    for (let i = 0; i < bCount; i++) {
      const k = keyOf(bp[i * 3], bp[i * 3 + 1], bp[i * 3 + 2]);
      let arr = hash.get(k); if (!arr) { arr = []; hash.set(k, arr); } arr.push(i);
    }
    const nearest3 = (x, y, z) => {
      let best = [];
      for (let ring = 1; ring <= 3 && best.length < 3; ring++) {
        const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
        const cand = [];
        for (let ix = cx - ring; ix <= cx + ring; ix++) for (let iy = cy - ring; iy <= cy + ring; iy++) for (let iz = cz - ring; iz <= cz + ring; iz++) {
          const arr = hash.get(ix + ',' + iy + ',' + iz);
          if (arr) for (const vi of arr) cand.push(vi);
        }
        best = cand.map(vi => {
          const dx = bp[vi * 3] - x, dy = bp[vi * 3 + 1] - y, dz = bp[vi * 3 + 2] - z;
          return { vi, d2: dx * dx + dy * dy + dz * dz };
        }).sort((a, b) => a.d2 - b.d2).slice(0, 3);
      }
      if (!best.length) { // far from body: brute-force nearest three
        const all = [];
        for (let i = 0; i < bCount; i += 7) { const dx = bp[i * 3] - x, dy = bp[i * 3 + 1] - y, dz = bp[i * 3 + 2] - z; all.push({ vi: i, d2: dx * dx + dy * dy + dz * dz }); }
        all.sort((a, b) => a.d2 - b.d2);
        best = all.slice(0, 3);
      }
      return best;
    };

    const out = [];
    const acc = new Float32Array(boneCount);
    for (const mesh of meshes) {
      const geo = mesh.geometry.clone();
      const posA = geo.attributes.position;
      geo.computeBoundingBox();
      const gb = geo.boundingBox, gs = gb.getSize(new THREE.Vector3()), gc = gb.getCenter(new THREE.Vector3());
      const sFit = ((bMax[1] - bMin[1]) / Math.max(gs.y, 1e-6)) * (opts.scaleFit || 1);
      geo.scale(sFit, sFit, sFit);
      geo.computeBoundingBox();
      const gb2 = geo.boundingBox, gc2 = gb2.getCenter(new THREE.Vector3());
      geo.translate((bMin[0] + bMax[0]) / 2 - gc2.x, bMin[1] - gb2.min.y + (opts.lift || 0), (bMin[2] + bMax[2]) / 2 - gc2.z);
      const n = posA.count;
      const sIdx = new Uint16Array(n * 4), sW = new Float32Array(n * 4);
      const touched = [];
      for (let i = 0; i < n; i++) {
        const x = posA.getX(i), y = posA.getY(i), z = posA.getZ(i);
        const near = nearest3(x, y, z);
        let wsum = 0; const ws = near.map(nb => { const w = 1 / (nb.d2 + 1e-6); wsum += w; return w; });
        touched.length = 0;
        near.forEach((nb, k) => {
          const w0 = ws[k] / wsum, vi = nb.vi;
          for (let j = 0; j < 4; j++) {
            const bw = swA[vi * 4 + j]; if (!bw) continue;
            const bone = siA[vi * 4 + j];
            if (!acc[bone]) touched.push(bone);
            acc[bone] += bw * w0;
          }
        });
        const top = touched.map(b => [b, acc[b]]).sort((a, b) => b[1] - a[1]).slice(0, 4);
        let tw = 0; for (const [, w] of top) tw += w;
        if (tw <= 0) { top.push([0, 1]); tw = 1; }
        top.forEach(([b, w], j) => { sIdx[i * 4 + j] = b; sW[i * 4 + j] = w / tw; });
        for (const b of touched) acc[b] = 0;
      }
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4));
      const srcColor = mesh.material && mesh.material.color ? mesh.material.color.clone() : new THREE.Color(0x9aa7b5);
      const mat = new THREE.MeshStandardMaterial({ color: srcColor, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide });
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
      sm.frustumCulled = false;
      sm.castShadow = true; sm.receiveShadow = true;
      actor.ch.group.add(sm);
      actor.worn.push(sm);
      out.push(sm);
    }
    onStatus && onStatus('OBJ надет: автопривязка по ближайшим вершинам тела');
    return out;
  }

  _propOBJ(meshes, opts) {
    const group = new THREE.Group();
    const holder = new THREE.Group();
    holder.add(...meshes);
    meshes.forEach(m => { m.castShadow = true; m.receiveShadow = true; });
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    const targetH = opts.height || 1.2;
    const s = targetH / Math.max(size.y, 1e-6);
    holder.scale.set(s, s, s);
    const box2 = new THREE.Box3().setFromObject(holder);
    const c = box2.getCenter(new THREE.Vector3());
    holder.position.set(-c.x, -box2.min.y, -c.z);
    group.add(holder);
    const p = opts.pos || { x: 0, z: 0 };
    group.position.set(p.x, this.groundHeight(p.x, p.z), p.z);
    group.rotation.y = opts.yaw || 0;
    this.scene.add(group);
    const actor = {
      kind: 'prop', group, radius: Math.max(size.x, size.z) * s * 0.5,
      entry: null, pos: group.position, dispose() { group.removeFromParent(); },
    };
    group.userData.actor = actor;
    this.actors.push(actor);
    return actor;
  }
}
