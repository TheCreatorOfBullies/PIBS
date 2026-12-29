// PIBS NPC mind — perception / memory / needs / utility decisions, shared by
// animals (PIBSanmls) and humans (PIBShums) in the shared world.
// GoreBox-style architecture: every tick the senses snapshot is fused into
// meters (fear, hunger, curiosity, bond, anger, energy, happy), memories of
// the last seen threat / human / prey decay over time, and the next action
// is chosen by utility scoring with hysteresis — not by raw dice rolls.
// Callers pass a plain senses snapshot and execute the returned intent:
//   S = { pos:{x,z}, boundsR, isPond(x,z),
//         human:{actor,x,z,dist}|null, predator:{...}|null, prey:{...}|null,
//         animal:{actor,x,z,dist,height}|null, anyActor:{...}|null,
//         herd:{x,z,dist}|null, otherHuman:{...}|null, petTarget:{actor,...}|null,
//         caps:{eat,jump} }
//   intent = { mode, tx, tz, actor, clip, dur, say }

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);

const PROFILES = {
  prey:     { fear: 0.35, hunger: 0.4, curiosity: 0.35, bond: 0, anger: 0.05, happy: 0.35 },
  docile:   { fear: 0.18, hunger: 0.5, curiosity: 0.35, bond: 0.1, anger: 0.05, happy: 0.35 },
  pet:      { fear: 0.12, hunger: 0.4, curiosity: 0.65, bond: 0.35, anger: 0.05, happy: 0.5 },
  curious:  { fear: 0.22, hunger: 0.35, curiosity: 0.85, bond: 0.15, anger: 0.05, happy: 0.4 },
  bold:     { fear: 0.05, hunger: 0.45, curiosity: 0.3, bond: 0.05, anger: 0.3, happy: 0.3 },
  predator: { fear: 0.05, hunger: 0.55, curiosity: 0.45, bond: 0, anger: 0.35, happy: 0.3 },
  person:   { fear: 0.1, hunger: 0.2, curiosity: 0.6, bond: 0.3, anger: 0.08, happy: 0.45, social: 0.65 }
};

export class NpcMind {
  constructor(kind, temperament) {
    this.kind = kind; // 'animal' | 'person'
    this.temperament = temperament;
    const p = PROFILES[temperament] || PROFILES.docile;
    this.m = {
      fear: p.fear, hunger: p.hunger, curiosity: p.curiosity, bond: p.bond,
      anger: p.anger, happy: p.happy, energy: 1, social: p.social ?? 0.3
    };
    this.fearBase = p.fear;
    this.curBase = p.curiosity;
    this.mode = 'idle';
    this.t = 0;
    this.sayT = rand(2, 6);
    this.stimuli = {};
    this.petTarget = null;
    this.mem = { threat: null, prey: null, human: null, animal: null }; // {x,z,t}
    this.log = []; // mode-change log (diagnostics / UI)
    this.lastIntent = this._intent('idle');
    this._socialPulse = 0;   // someone greeted us — answer back
    this._justGreeted = 0;   // we greeted someone — may follow them a while
    this._celebrate = 0;
  }

  stimulus(kind, amount = 1, data = null) {
    if (kind === 'petRequest') { this.petTarget = data; this.stimuli.petRequest = amount; return; }
    this.stimuli[kind] = (this.stimuli[kind] || 0) + amount;
    // a coupled social act (hug/kiss/hands/...) just happened with us:
    // don't chain another one immediately — wander off and mingle first
    if (kind === 'social') this._socialCd = Math.max(this._socialCd || 0, rand(9, 17));
  }

  _intent(mode, extra = {}) {
    return { mode, tx: null, tz: null, actor: null, clip: null, dur: 0, say: null, faceActor: null, ...extra };
  }

  _setMode(mode, intent) {
    if (mode !== this.mode) {
      this.log.push({ t: +this.t.toFixed(1), mode, m: { fear: +this.m.fear.toFixed(2), hunger: +this.m.hunger.toFixed(2), curiosity: +this.m.curiosity.toFixed(2), bond: +this.m.bond.toFixed(2), anger: +this.m.anger.toFixed(2), happy: +this.m.happy.toFixed(2), energy: +this.m.energy.toFixed(2) } });
      if (this.log.length > 48) this.log.shift();
    }
    this.mode = mode;
    intent.mode = mode;
    this.lastIntent = intent;
    return intent;
  }

  _tickMeters(dt) {
    const m = this.m, st = this.stimuli; this.stimuli = {};
    if (st.poke) {
      if (this.temperament === 'bold' || this.temperament === 'predator') { m.anger = clamp(m.anger + 0.6 * st.poke, 0, 1); m.fear = clamp(m.fear - 0.25 * st.poke, 0, 1); }
      else if (this.kind === 'animal') m.fear = clamp(m.fear + 0.45 * st.poke, 0, 1);
      else m.fear = clamp(m.fear + 0.3 * st.poke, 0, 1);
      m.curiosity = clamp(m.curiosity + 0.12 * st.poke, 0, 1);
    }
    if (st.pet) {
      m.bond = clamp(m.bond + 0.35 * st.pet, 0, 1);
      m.happy = clamp(m.happy + 0.4 * st.pet, 0, 1);
      m.fear = clamp(m.fear - 0.3 * st.pet, 0, 1);
      m.anger = clamp(m.anger - 0.4 * st.pet, 0, 1);
    }
    if (st.petSuccess) {
      m.happy = clamp(m.happy + 0.45, 0, 1);
      m.curiosity = clamp(m.curiosity - 0.3, 0, 1);
      m.social = clamp(m.social - 0.25, 0, 1);
      this._celebrate = 6;
    }
    if (st.petRequest) { m.social = 1; m.curiosity = 1; }
    if (st.social) { this._socialPulse = 2.5; m.social = clamp(m.social + 0.25, 0, 1); m.happy = clamp(m.happy + 0.15, 0, 1); }
    if (st.socialDone) { m.social = clamp(m.social - 0.5, 0, 1); m.happy = clamp(m.happy + 0.2, 0, 1); this._justGreeted = 5; }
    if (st.fed) { m.hunger = clamp(m.hunger - 0.75, 0, 1); m.anger = 0; m.happy = clamp(m.happy + 0.2, 0, 1); }
    if (this.mode === 'graze' || this.mode === 'eat') m.hunger = clamp(m.hunger - dt * 0.22, 0, 1);
    else if (this.kind === 'animal') m.hunger = clamp(m.hunger + dt * 0.01, 0, 1);
    if (this.mode === 'flee' || this.mode === 'hunt' || this.mode === 'charge' || this.mode === 'run') m.energy = clamp(m.energy - dt * 0.055, 0, 1);
    else m.energy = clamp(m.energy + dt * 0.022, 0, 1);
    m.fear = clamp(m.fear + (this.fearBase - m.fear) * Math.min(1, dt * 0.18), 0, 1);
    m.anger = clamp(m.anger - dt * 0.05, 0, 1);
    m.happy = clamp(m.happy + (0.35 - m.happy) * dt * 0.05, 0, 1);
    m.curiosity = clamp(m.curiosity + (this.curBase - m.curiosity) * dt * 0.03, 0, 1);
    m.social = clamp(m.social + (0.55 - m.social) * dt * 0.02, 0, 1);
    m.bond = clamp(m.bond - dt * 0.002, 0, 1);
    this.sayT -= dt;
    this.t += dt;
    if (this._socialPulse > 0) this._socialPulse -= dt;
    if (this._justGreeted > 0) this._justGreeted -= dt;
    if (this._celebrate > 0) this._celebrate -= dt;
    for (const k of ['threat', 'prey', 'human', 'animal']) {
      const mm = this.mem[k];
      if (mm) { mm.t -= dt; if (mm.t <= 0) this.mem[k] = null; }
    }
  }

  _senseUpdate(dt, S) {
    const m = this.m;
    if (S.predator) {
      this.mem.threat = { x: S.predator.x, z: S.predator.z, t: 6 };
      const prox = clamp((7 - S.predator.dist) / 7, 0, 1);
      m.fear = clamp(m.fear + prox * dt * 1.6, 0, 1);
    }
    if (S.prey) this.mem.prey = { x: S.prey.x, z: S.prey.z, t: 5 };
    if (S.human) {
      this.mem.human = { x: S.human.x, z: S.human.z, t: 8 };
      if (S.human.dist < 3.5 && this.kind === 'animal') m.bond = clamp(m.bond + dt * 0.012, 0, 1);
    }
    if (S.animal) this.mem.animal = { x: S.animal.x, z: S.animal.z, t: 8 };
    if (S.predator && this.kind === 'person') m.fear = clamp(m.fear + clamp((6 - S.predator.dist) / 6, 0, 1) * dt * 2, 0, 1);
    const nearAny = S.friend || S.anyActor || S.animal || S.otherHuman;
    if (!nearAny || nearAny.dist > 4) m.social = clamp(m.social + dt * 0.045, 0, 1);
  }

  _wanderPoint(S) {
    const B = (S.boundsR || 12) * 0.78;
    const near = S.friend || S.animal || S.anyActor;
    if (near && Math.random() < 0.55) {
      for (let i = 0; i < 6; i++) {
        const a = rand(0, Math.PI * 2), r = rand(1.8, 4.5);
        const x = near.x + Math.cos(a) * r, z = near.z + Math.sin(a) * r;
        if (Math.hypot(x, z) < B && (!S.isPond || !S.isPond(x, z))) return { tx: x, tz: z };
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0.5, B * 0.72);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!S.isPond || !S.isPond(x, z)) return { tx: x, tz: z };
    }
    return { tx: 0, tz: 0 };
  }

  _approachPoint(S, seen, inner) {
    const dx = S.pos.x - seen.x, dz = S.pos.z - seen.z;
    const L = Math.hypot(dx, dz) || 1;
    return { tx: seen.x + dx / L * inner, tz: seen.z + dz / L * inner };
  }

  _pick(cands) {
    let best = null, bs = -1;
    for (const c of cands) {
      let s = c[1];
      if (c[0] === this.mode) s += 0.15; // hysteresis
      if (s > bs) { bs = s; best = c; }
    }
    return best;
  }

  decide(dt, S) {
    this._tickMeters(dt);
    this._senseUpdate(dt, S);
    if (this._socialCd > 0) this._socialCd = Math.max(0, this._socialCd - dt);
    return this.kind === 'person' ? this._decidePerson(S) : this._decideAnimal(S);
  }

  _decideAnimal(S) {
    const m = this.m, T = this.temperament;
    // --- answered a greeting: face the greeter and respond ---
    if (this._socialPulse > 0 && S.anyActor && S.anyActor.dist < 3.4 && m.energy > 0.08)
      return this._setMode('greetBack', this._intent('greetBack', { actor: S.anyActor.actor, faceActor: S.anyActor.actor }));
    // --- urgent: flee (prey-like temperaments) ---
    if (S.predator && T !== 'predator') {
      const d = S.predator.dist;
      const fleeRange = T === 'bold' ? 1.7 : T === 'prey' ? 6 : 4.2;
      if ((d < fleeRange || (d < 9 && m.fear > 0.6)) && m.energy > 0.04)
        return this._setMode('flee', this._intent('flee', { actor: S.predator.actor }));
    }
    // --- predator: stalk / hunt / attack, memory search ---
    if (T === 'predator') {
      if (S.prey) {
        const d = S.prey.dist;
        if (d < 1.8 && (m.anger > 0.3 || m.hunger > 0.4)) return this._setMode('charge', this._intent('charge', { actor: S.prey.actor, tx: S.prey.x, tz: S.prey.z }));
        if (d < 6.5 && m.hunger > 0.35 && m.energy > 0.35) return this._setMode('hunt', this._intent('hunt', { actor: S.prey.actor, tx: S.prey.x, tz: S.prey.z }));
        if (d < 13 && m.hunger > 0.15) return this._setMode('stalk', this._intent('stalk', { actor: S.prey.actor, tx: S.prey.x + rand(-0.8, 0.8), tz: S.prey.z + rand(-0.8, 0.8) }));
      }
      if (this.mem.prey && m.hunger > 0.45) return this._setMode('stalk', this._intent('stalk', { tx: this.mem.prey.x, tz: this.mem.prey.z }));
      if (m.anger > 0.65 && S.human && S.human.dist < 4) return this._setMode('charge', this._intent('charge', { actor: S.human.actor, tx: S.human.x, tz: S.human.z }));
      // a fed predator socializes with its own kind instead of pacing alone
      if (S.friend && m.hunger < 0.45 && m.social > 0.55 && S.friend.dist > 2.4) {
        const pp = this._approachPoint(S, S.friend, 1.8);
        return this._setMode('approach', this._intent('approach', { actor: S.friend.actor, faceActor: S.friend.actor, tx: pp.tx, tz: pp.tz }));
      }
    }
    if (T === 'bold' && m.anger > 0.45 && S.human && S.human.dist < 5)
      return this._setMode('charge', this._intent('charge', { actor: S.human.actor, tx: S.human.x, tz: S.human.z }));
    // --- a dancing human draws a crowd of watchers ---
    if (S.human?.dancing && S.human.dist < 9 && T !== 'predator' && T !== 'bold' && m.energy > 0.15) {
      if (S.human.dist > 2.4) {
        const pp = this._approachPoint(S, S.human, 2.1);
        return this._setMode('approach', this._intent('approach', { actor: S.human.actor, faceActor: S.human.actor, tx: pp.tx, tz: pp.tz }));
      }
      return this._setMode('greetBack', this._intent('greetBack', { actor: S.human.actor, faceActor: S.human.actor }));
    }
    // --- social life with other animals first: greet, play, stick together ---
    const F = S.friend;
    if (F && m.energy > 0.15) {
      if (F.dist < 2.3 && m.social > 0.28)
        return this._setMode('greet', this._intent('greet', { actor: F.actor, faceActor: F.actor }));
      if (this._justGreeted > 0 && F.dist < 4.5 && m.social > 0.2 && Math.random() < 0.45)
        return this._setMode('follow', this._intent('follow', { actor: F.actor, faceActor: F.actor }));
      if (F.dist < 5 && m.energy > 0.55 && m.happy > 0.42 && (T === 'pet' || T === 'curious' || T === 'docile') && Math.random() < 0.4)
        return this._setMode('play', this._intent('play', { actor: F.actor, faceActor: F.actor }));
      const humanFar = !S.human || S.human.dist > 6;
      if (F.dist < 12 && F.dist > 2.3 && m.social > 0.3 && m.hunger < 0.68 && T !== 'predator' && (T !== 'pet' || humanFar || F.dist < 5)) {
        const pp = this._approachPoint(S, F, 1.6);
        return this._setMode('approach', this._intent('approach', { actor: F.actor, faceActor: F.actor, tx: pp.tx, tz: pp.tz }));
      }
    }
    // --- bonded follow: come to the human when left behind, free when near ---
    if (S.human && S.human.dist > 2.2 && (T === 'pet' || (T === 'curious' && m.bond > 0.3) || (T === 'docile' && m.bond > 0.55)))
      return this._setMode('follow', this._intent('follow', { actor: S.human.actor, faceActor: S.human.actor }));
    // --- a pet living with its human: greet them, sit, offer a paw,
    // and lie down to rest when tired (not stand like a statue) ---
    if (T === 'pet' && S.human && S.human.dist < 3.6 && m.energy > 0.12) {
      if (m.energy < 0.55 && Math.random() < 0.45)
        return this._setMode('rest', this._intent('rest'));
      if (m.energy > 0.3 && Math.random() < 0.5)
        return this._setMode('greetBack', this._intent('greetBack', { actor: S.human.actor, faceActor: S.human.actor }));
    }
    // --- curious creatures investigate the nearest actor ---
    const near = S.anyActor || S.human;
    if (T === 'curious' && near && near.dist < 10 && near.dist >= 2.6 && m.hunger < 0.7) {
      const pp = this._approachPoint(S, near, 1.7);
      return this._setMode('approach', this._intent('approach', { actor: near.actor, faceActor: near.actor, tx: pp.tx, tz: pp.tz }));
    }
    // --- utility candidates ---
    const cands = [];
    const caps = S.caps || {};
    if (caps.eat) cands.push(['graze', m.hunger * 1.25]);
    if (S.herd) cands.push(['herd', clamp((S.herd.dist - 4) / 7, 0, 1) * 0.75]);
    if (near && near.dist < 2.6 && m.social > 0.35) cands.push(['inspect', 0.8]);
    if (caps.jump && m.happy > 0.72) cands.push(['play', 0.65]);
    cands.push(['wander', (0.26 + 0.5 * m.curiosity) * (m.energy > 0.15 ? 1 : 0.25)]);
    if (m.energy < 0.32) cands.push(['rest', 0.55 + (0.32 - m.energy)]);
    if (S.predator && S.predator.dist < 9 && T !== 'predator' && T !== 'bold') cands.push(['inspect', 0.7]); // alert-stand facing threat before fleeing
    const pick = this._pick(cands);
    const mode = pick[0];
    if (mode === 'graze') return this._setMode('graze', this._intent('graze'));
    if (mode === 'inspect') {
      const target = (S.predator && S.predator.dist < 9 && T !== 'predator' && T !== 'bold') ? S.predator : near;
      return this._setMode('inspect', this._intent('inspect', { actor: target?.actor || null, faceActor: target?.actor || null }));
    }
    if (mode === 'play') return this._setMode('play', this._intent('play'));
    if (mode === 'herd' && S.herd) return this._setMode('herd', this._intent('herd', { tx: S.herd.x + rand(-1.5, 1.5), tz: S.herd.z + rand(-1.5, 1.5) }));
    if (mode === 'rest') return this._setMode('rest', this._intent('rest'));
    const w = this._wanderPoint(S);
    return this._setMode('wander', this._intent('wander', { tx: w.tx, tz: w.tz }));
  }

  _decidePerson(S) {
    const m = this.m;
    // --- flee predator ---
    if (S.predator && S.predator.dist < 3.8 && m.energy > 0.05) {
      const dx = S.pos.x - S.predator.x, dz = S.pos.z - S.predator.z;
      const L = Math.hypot(dx, dz) || 1, B = (S.boundsR || 12) * 0.85;
      let tx = S.pos.x + dx / L * 7, tz = S.pos.z + dz / L * 7;
      const dl = Math.hypot(tx, tz); if (dl > B) { tx *= B / dl; tz *= B / dl; }
      const say = this.sayT <= 0 ? '@flee' : null; if (say) this.sayT = 14;
      return this._setMode('flee', this._intent('flee', { actor: S.predator.actor, clip: 'run', tx, tz, say }));
    }
    // --- requested / chosen petting ---
    const pt = S.petTarget || this.petTarget;
    if (pt) {
      const seen = { x: pt.x, z: pt.z, dist: Math.hypot(pt.x - S.pos.x, pt.z - S.pos.z) };
      const inner = 0.8 + (pt.actor?.radius || 0.4);
      if (seen.dist > inner + 0.35) {
        const p = this._approachPoint(S, seen, inner);
        return this._setMode('approachPet', this._intent('approachPet', { actor: pt.actor, tx: p.tx, tz: p.tz, clip: seen.dist > 6 ? 'run' : 'walk' }));
      }
      this.petTarget = null;
      return this._setMode('petact', this._intent('petact', { actor: pt.actor, faceActor: pt.actor, clip: 'crouch', dur: 2.8 }));
    }
    // --- close-range social life with another person: gesture-talk,
    // hold hands, hug, kiss, massage, tickle, dance together (IK-coupled
    // authored mocap staging in the world). Gated by a cooldown since the
    // last coupled act, not by dice — people reliably mingle, then rest. ---
    const oh0 = S.otherHuman;
    if (oh0 && oh0.dist < 2.4 && m.social > 0.22 && m.energy > 0.15 && !(this._socialCd > 0)) {
      const o = oh0.actor;
      const free = o && !o.social && !(o.actT > 0.4) && o.intent?.mode !== 'flee' && o.intent?.mode !== 'petact';
      if (free) {
        const pool = [['talk2', 3], ['hands', 2], ['hug', 2], ['kiss', 1], ['massage', 1], ['belly', 1], ['dancePair', 1]];
        let tot = 0; for (const p of pool) tot += p[1];
        let r = Math.random() * tot, kind = 'talk2';
        for (const p of pool) { r -= p[1]; if (r <= 0) { kind = p[0]; break; } }
        const lines = { talk2: null, hands: 'Пойдём, погуляем?', hug: 'Обнимемся!', kiss: 'Привет! Давно не виделись.', massage: 'Давай сделаю массаж.', belly: 'Пощекочу!', dancePair: 'Танцуем!' };
        const say = this.sayT <= 0 ? lines[kind] : null;
        if (say) this.sayT = rand(9, 15);
        const dur = kind === 'talk2' ? rand(8, 12) : rand(6, 10);
        return this._setMode('social', this._intent('social', { actor: o, faceActor: o, socialKind: kind, dur, say }));
      }
    }
    // --- seek company: a sociable person walks over to a nearby person
    // instead of waiting for the utility lottery to pick 'greetHuman' ---
    if (oh0 && oh0.dist >= 2.0 && oh0.dist < 9 && m.social > 0.38 && m.energy > 0.2 && !(this._socialCd > 0)) {
      const o = oh0.actor;
      if (o && !o.social) {
        const p = this._approachPoint(S, oh0, 1.45);
        return this._setMode('greetHuman', this._intent('greetHuman', { actor: o, faceActor: o, tx: p.tx, tz: p.tz, clip: oh0.dist > 6.5 ? 'run' : 'walk' }));
      }
    }
    const cands = [];
    const animal = S.animal;
    const friendly = animal && animal.actor?.entry?.temperament !== 'predator';
    if (animal && friendly) {
      const rr = animal.radius || 0.4;
      if (animal.dist < rr + 1.35) {
        // in reach: crouch-pet the small ones, chat with the big ones
        if ((animal.height ?? 1) < 1.25) cands.push(['petact', 0.5 + 0.55 * m.social]);
        else cands.push(['chat', 0.42 + 0.5 * m.social]);
      }
      else if (animal.dist < 9) cands.push(['greet', 0.28 + 0.55 * m.social * m.curiosity]);
      if ((animal.height ?? 1) < 1.15 && animal.dist < 3.6) cands.push(['watch', 0.7 * m.curiosity]);
      if (animal.dist < 13) cands.push(['approachPet', (0.3 + 0.45 * m.curiosity) * clamp((13 - animal.dist) / 13, 0.25, 1)]);
    }
    if (S.otherHuman) {
      if (S.otherHuman.dist < 2.4) { cands.push(['chat', 0.38 + 0.5 * m.social]); cands.push(['social', 0.3 + 0.4 * m.social]); }
      else if (S.otherHuman.dist < 9) cands.push(['greetHuman', 0.2 + 0.4 * m.social]);
    }
    if (this._celebrate > 0) cands.push(['dance', 0.8]);
    else if (m.happy > 0.62 && m.energy > 0.4) cands.push(['dance', (m.happy - 0.5) * 1.6]);
    if (m.happy > 0.48 && m.energy > 0.35) cands.push(['gesture', 0.3]);
    cands.push(['stroll', 0.24 + 0.38 * m.curiosity]);
    if (m.energy < 0.3) cands.push(['rest', 0.5]);
    const pick = this._pick(cands);
    const mode = pick[0];
    if (mode === 'dance') return this._setMode('dance', this._intent('dance', { clip: 'dance', dur: 3.8 }));
    if (mode === 'rest') return this._setMode('rest', this._intent('rest', { clip: 'idle', dur: 2.2 }));
    if (mode === 'petact' && animal) return this._setMode('petact', this._intent('petact', { actor: animal.actor, faceActor: animal.actor, clip: 'crouch', dur: 2.8 }));
    if (mode === 'watch' && animal) return this._setMode('watch', this._intent('watch', { actor: animal.actor, faceActor: animal.actor, clip: 'crouch', dur: 3 }));
    if (mode === 'chat') {
      const target = S.otherHuman && S.otherHuman.dist < 2.4 ? S.otherHuman : animal;
      const say = this.sayT <= 0 ? '@chat' : null; if (say) this.sayT = rand(7, 12);
      return this._setMode('chat', this._intent('chat', { actor: target?.actor || null, faceActor: target?.actor || null, clip: 'talk', dur: 2.8, say }));
    }
    if (mode === 'greet' && animal) {
      if (animal.dist < 2.9) { // already here — chat face to face
        const say = this.sayT <= 0 ? '@chat' : null; if (say) this.sayT = rand(7, 12);
        return this._setMode('chat', this._intent('chat', { actor: animal.actor, faceActor: animal.actor, clip: 'talk', dur: 2.8, say }));
      }
      const p = this._approachPoint(S, animal, 1.9);
      return this._setMode('greet', this._intent('greet', { actor: animal.actor, faceActor: animal.actor, tx: p.tx, tz: p.tz, clip: animal.dist > 6.5 ? 'run' : 'walk' }));
    }
    if (mode === 'greetHuman' && S.otherHuman) {
      if (S.otherHuman.dist < 2.6) {
        // arrive, then wave hello (authored expression clip) or start chatting
        if (Math.random() < 0.55) {
          const say = this.sayT <= 0 ? 'Привет!' : null; if (say) this.sayT = rand(7, 12);
          return this._setMode('wave', this._intent('wave', { actor: S.otherHuman.actor, faceActor: S.otherHuman.actor, clip: 'wave', dur: 2.4, say }));
        }
        const say = this.sayT <= 0 ? '@chat' : null; if (say) this.sayT = rand(7, 12);
        return this._setMode('chat', this._intent('chat', { actor: S.otherHuman.actor, faceActor: S.otherHuman.actor, clip: 'talk', dur: 2.8, say }));
      }
      const p = this._approachPoint(S, S.otherHuman, 1.6);
      return this._setMode('greetHuman', this._intent('greetHuman', { actor: S.otherHuman.actor, faceActor: S.otherHuman.actor, tx: p.tx, tz: p.tz, clip: S.otherHuman.dist > 6.5 ? 'run' : 'walk' }));
    }
    if (mode === 'social' && S.otherHuman) {
      const o = S.otherHuman.actor;
      const free = o && !o.social && !(o.actT > 0.4);
      if (free) {
        const kinds = ['talk2', 'hands', 'hug', 'kiss', 'massage', 'belly'];
        const kind = kinds[(Math.random() * kinds.length) | 0];
        return this._setMode('social', this._intent('social', { actor: o, faceActor: o, socialKind: kind, dur: rand(6, 10) }));
      }
      const say = this.sayT <= 0 ? '@chat' : null; if (say) this.sayT = rand(7, 12);
      return this._setMode('chat', this._intent('chat', { actor: o, faceActor: o, clip: 'talk', dur: 2.8, say }));
    }
    if (mode === 'gesture') {
      const gs = ['gesture', 'point', 'gesture2', 'gesture3'];
      return this._setMode('gesture', this._intent('gesture', { clip: gs[(Math.random() * gs.length) | 0], dur: 3.4 }));
    }
    if (mode === 'approachPet' && animal) {
      const inner = 0.8 + (animal.radius || 0.4);
      const p = this._approachPoint(S, animal, inner);
      return this._setMode('approachPet', this._intent('approachPet', { actor: animal.actor, faceActor: animal.actor, tx: p.tx, tz: p.tz, clip: animal.dist > 6 ? 'run' : 'walk' }));
    }
    // stroll (biased toward animals, then toward other people)
    let tx, tz;
    if (!animal && S.otherHuman && Math.random() < 0.5) {
      const a = rand(0, Math.PI * 2), r = rand(2.2, 4.2);
      tx = clamp(S.otherHuman.x + Math.cos(a) * r, -(S.boundsR || 12) * 0.85, (S.boundsR || 12) * 0.85);
      tz = clamp(S.otherHuman.z + Math.sin(a) * r, -(S.boundsR || 12) * 0.85, (S.boundsR || 12) * 0.85);
      if (S.isPond && S.isPond(tx, tz)) { const w = this._wanderPoint(S); tx = w.tx; tz = w.tz; }
    } else if (animal && Math.random() < 0.6) {
      const a = rand(0, Math.PI * 2), r = rand(2.2, 4.2);
      tx = clamp(animal.x + Math.cos(a) * r, -(S.boundsR || 12) * 0.85, (S.boundsR || 12) * 0.85);
      tz = clamp(animal.z + Math.sin(a) * r, -(S.boundsR || 12) * 0.85, (S.boundsR || 12) * 0.85);
      if (S.isPond && S.isPond(tx, tz)) { const w = this._wanderPoint(S); tx = w.tx; tz = w.tz; }
    } else { const w = this._wanderPoint(S); tx = w.tx; tz = w.tz; }
    const dist = Math.hypot(tx - S.pos.x, tz - S.pos.z);
    return this._setMode('stroll', this._intent('stroll', { tx, tz, clip: dist > 8 && m.energy > 0.5 ? 'run' : 'walk' }));
  }

  describe() {
    const m = this.m;
    const top = [['страх', m.fear], ['голод', m.hunger], ['любопытство', m.curiosity], ['привязанность', m.bond], ['злость', m.anger], ['радость', m.happy], ['энергия', m.energy]]
      .sort((a, b) => b[1] - a[1])[0];
    return `${this.mode} · ${top[0]} ${top[1].toFixed(2)}`;
  }
}
