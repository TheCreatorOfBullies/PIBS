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
  }

  stimulus(kind, amount = 1, data = null) {
    if (kind === 'petRequest') { this.petTarget = data; this.stimuli.petRequest = amount; return; }
    this.stimuli[kind] = (this.stimuli[kind] || 0) + amount;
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
    }
    if (st.petRequest) { m.social = 1; m.curiosity = 1; }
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
  }

  _wanderPoint(S) {
    const B = (S.boundsR || 12) * 0.78;
    for (let i = 0; i < 8; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0.5, B);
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
    return this.kind === 'person' ? this._decidePerson(S) : this._decideAnimal(S);
  }

  _decideAnimal(S) {
    const m = this.m, T = this.temperament;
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
        if (d < 7 && m.hunger > 0.2 && m.energy > 0.2) return this._setMode('hunt', this._intent('hunt', { actor: S.prey.actor, tx: S.prey.x, tz: S.prey.z }));
        if (d < 13) return this._setMode('stalk', this._intent('stalk', { actor: S.prey.actor, tx: S.prey.x + rand(-0.8, 0.8), tz: S.prey.z + rand(-0.8, 0.8) }));
      }
      if (this.mem.prey && m.hunger > 0.45) return this._setMode('stalk', this._intent('stalk', { tx: this.mem.prey.x, tz: this.mem.prey.z }));
      if (m.anger > 0.65 && S.human && S.human.dist < 4) return this._setMode('charge', this._intent('charge', { actor: S.human.actor, tx: S.human.x, tz: S.human.z }));
    }
    if (T === 'bold' && m.anger > 0.45 && S.human && S.human.dist < 5)
      return this._setMode('charge', this._intent('charge', { actor: S.human.actor, tx: S.human.x, tz: S.human.z }));
    // --- bonded follow (pets stick to people, curious once bonded) ---
    if (S.human && (T === 'pet' || (T === 'curious' && m.bond > 0.3) || (T === 'docile' && m.bond > 0.55)))
      return this._setMode('follow', this._intent('follow', { actor: S.human.actor, faceActor: S.human.actor }));
    // --- utility candidates ---
    const cands = [];
    const caps = S.caps || {};
    if (caps.eat) cands.push(['graze', m.hunger * 1.25]);
    if (S.herd) cands.push(['herd', clamp((S.herd.dist - 4) / 7, 0, 1) * 0.75]);
    const near = S.anyActor || S.human;
    if (near && near.dist < 2.6) cands.push(['inspect', 0.85]);
    if (T === 'curious' && near && near.dist < 10) cands.push(['approach', m.curiosity * clamp((10 - near.dist) / 10, 0.2, 1)]);
    if (T === 'pet' && S.human && S.human.dist < 9 && m.bond <= 0.3) cands.push(['approach', 0.5 * m.curiosity]);
    if (caps.jump && (m.happy > 0.68 || (this.stimuli.petOnce))) cands.push(['play', 0.8]);
    cands.push(['wander', (0.22 + 0.45 * m.curiosity) * (m.energy > 0.15 ? 1 : 0.2)]);
    cands.push(['rest', (1 - m.energy) * 0.85 + 0.08]);
    if (S.predator && S.predator.dist < 9 && T !== 'predator' && T !== 'bold') cands.push(['inspect', 0.7]); // alert-stand facing threat before fleeing
    const pick = this._pick(cands);
    const mode = pick[0];
    if (mode === 'graze') return this._setMode('graze', this._intent('graze'));
    if (mode === 'inspect') {
      const target = (S.predator && S.predator.dist < 9 && T !== 'predator' && T !== 'bold') ? S.predator : near;
      return this._setMode('inspect', this._intent('inspect', { actor: target?.actor || null, faceActor: target?.actor || null }));
    }
    if (mode === 'approach' && near) {
      const p = this._approachPoint(S, near, 1.7);
      return this._setMode('approach', this._intent('approach', { actor: near.actor, faceActor: near.actor, tx: p.tx, tz: p.tz }));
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
      if (seen.dist > 1.45) {
        const p = this._approachPoint(S, seen, 1.25);
        return this._setMode('approachPet', this._intent('approachPet', { actor: pt.actor, tx: p.tx, tz: p.tz, clip: seen.dist > 5 ? 'run' : 'walk' }));
      }
      this.petTarget = null;
      return this._setMode('petact', this._intent('petact', { actor: pt.actor, faceActor: pt.actor, clip: 'crouch', dur: 2.6 }));
    }
    const cands = [];
    const animal = S.animal;
    const friendly = animal && animal.actor?.entry?.temperament !== 'predator';
    if (animal && friendly) {
      if (animal.dist < 2.3) cands.push(['chat', 0.35 + 0.55 * m.social]);
      else if (animal.dist < 9) cands.push(['greet', m.social * m.curiosity * clamp((9 - animal.dist) / 9, 0.25, 1) + 0.15]);
      if ((animal.height ?? 1) < 1.15 && animal.dist < 3.6) cands.push(['watch', 0.75 * m.curiosity]);
      if (animal.dist < 13 && m.curiosity > 0.45) cands.push(['approachPet', 0.35 * m.curiosity * clamp((13 - animal.dist) / 13, 0.2, 1)]);
    }
    if (S.otherHuman && S.otherHuman.dist < 2.4) cands.push(['chat', 0.5 * m.social + 0.15]);
    if (m.happy > 0.6 && m.energy > 0.4) cands.push(['dance', (m.happy - 0.45) * 1.6]);
    cands.push(['stroll', 0.28 + 0.4 * m.curiosity]);
    cands.push(['idle', 0.1]);
    const pick = this._pick(cands);
    const mode = pick[0];
    if (mode === 'dance') return this._setMode('dance', this._intent('dance', { clip: 'dance', dur: 3.8 }));
    if (mode === 'watch' && animal) return this._setMode('watch', this._intent('watch', { actor: animal.actor, faceActor: animal.actor, clip: 'crouch', dur: 3 }));
    if (mode === 'chat') {
      const target = S.otherHuman && S.otherHuman.dist < 2.4 ? S.otherHuman : animal;
      const say = this.sayT <= 0 ? '@chat' : null; if (say) this.sayT = rand(7, 12);
      return this._setMode('chat', this._intent('chat', { actor: target?.actor || null, faceActor: target?.actor || null, clip: 'talk', dur: 2.8, say }));
    }
    if (mode === 'greet' && animal) {
      const p = this._approachPoint(S, animal, 2.0);
      return this._setMode('greet', this._intent('greet', { actor: animal.actor, faceActor: animal.actor, tx: p.tx, tz: p.tz, clip: animal.dist > 6 ? 'run' : 'walk' }));
    }
    if (mode === 'approachPet' && animal) {
      const p = this._approachPoint(S, animal, 1.25);
      return this._setMode('approachPet', this._intent('approachPet', { actor: animal.actor, faceActor: animal.actor, tx: p.tx, tz: p.tz, clip: animal.dist > 5 ? 'run' : 'walk' }));
    }
    if (mode === 'idle') return this._setMode('idle', this._intent('idle', { clip: 'idle' }));
    // stroll (biased toward animals)
    let tx, tz;
    if (animal && Math.random() < 0.55) {
      const a = rand(0, Math.PI * 2), r = rand(2.2, 4.2);
      tx = clamp(animal.x + Math.cos(a) * r, -(S.boundsR || 12) * 0.85, (S.boundsR || 12) * 0.85);
      tz = clamp(animal.z + Math.sin(a) * r, -(S.boundsR || 12) * 0.85, (S.boundsR || 12) * 0.85);
      if (S.isPond && S.isPond(tx, tz)) { const w = this._wanderPoint(S); tx = w.tx; tz = w.tz; }
    } else { const w = this._wanderPoint(S); tx = w.tx; tz = w.tz; }
    const dist = Math.hypot(tx - S.pos.x, tz - S.pos.z);
    return this._setMode('stroll', this._intent('stroll', { tx, tz, clip: dist > 7 && m.energy > 0.45 ? 'run' : 'walk' }));
  }

  describe() {
    const m = this.m;
    const top = [['страх', m.fear], ['голод', m.hunger], ['любопытство', m.curiosity], ['привязанность', m.bond], ['злость', m.anger], ['радость', m.happy], ['энергия', m.energy]]
      .sort((a, b) => b[1] - a[1])[0];
    return `${this.mode} · ${top[0]} ${top[1].toFixed(2)}`;
  }
}
