// GORESIM NPC characters — custom minds plugged into SharedWorld.
// The world asks mind.decide(dt, senses) for an intent {mode, clip, tx, tz};
// movement/clips/social acts are executed by shared-world itself.
// Types: doll (statue), passive (idle, flees when scared), social (walks,
// chats, pets animals, greets the player; gets angry when hurt),
// aggressive (always hunts, strikes in melee range).
import { NpcMind } from '../../PIBSlibs/npc-brain.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.random() * arr.length | 0];

export const CHAR_TYPES = {
  doll: { name: 'Кукла', desc: 'Стоит как вкопанная. Можно спокойно расстреливать.' },
  passive: { name: 'Пассив', desc: 'Мирный. Пугается выстрелов и убегает.' },
  social: { name: 'Ходок', desc: 'Ходит, болтает, гладит животных. Обидишь — разозлится.' },
  aggressive: { name: 'Агрессор', desc: 'Сразу злой. Бежит к тебе и бьёт.' },
};

const GREET_PHRASES = [
  'Привет! Ну как дела?',
  'О, привет! Что новенького?',
  'Здравствуй! Красивая сегодня погода.',
  'Привет-привет! Ты тоже тут в белье бегаешь?',
  'Хай! Не стреляй, ладно?',
  'Добрый день! Хорошая лаборатория, правда?',
];
const SCARED_YELL = ['ААА!', 'Помогите!', 'Не надо!', 'Мама!', 'Я сдаюсь! Ай!'];

export class GoreMind {
  /**
   * ctx: { playerPos():{x,y,z}, playerAlive():bool, bounds:{x,z},
   *        actors(): actor[], damageActor(actor, dmg, fromPos) }
   */
  constructor(type, actor, ctx) {
    this.type = type;
    this.actor = actor;
    this.ctx = ctx;
    this.inner = type === 'social' ? new NpcMind('person', 'person') : null;
    this.panicT = 0;            // seconds of fleeing left
    this.panicFrom = null;
    this.angerT = 0;            // seconds of chasing the player (social when hurt)
    this.strikeCd = 0;
    this.striking = false;
    this.greetCd = rand(2, 5);
    this.moodT = 0;
    this.wanderTarget = null;
    this.thinkAcc = 0;
  }

  // shared-world pokes minds with stimuli (pet/social/...): delegate to the
  // inner library brain for socials, ignore otherwise — must never throw.
  stimulus(kind, amount = 1, data = null) {
    try { this.inner?.stimulus?.(kind, amount, data); } catch (e) {}
  }

  // called by combat code
  panic(fromPos, dur = 5) {
    if (this.type === 'doll') return;
    this.panicT = Math.max(this.panicT, dur);
    this.panicFrom = fromPos ? { x: fromPos.x, z: fromPos.z } : null;
    if (this.type === 'passive' || this.type === 'social') {
      this.actor.ch.setMood('scared', 1);
      if (this.type === 'social' && Math.random() < 0.4)
        this._say(pick(SCARED_YELL));
    }
  }
  hurtByPlayer() {
    if (this.type === 'social') {
      this.angerT = 9;
      this.actor.ch.setMood('angry', 1);
      this._say('Эй! Ты что творишь?!');
    } else if (this.type === 'passive') {
      this.panic(null, 6);
    } else if (this.type === 'aggressive') {
      this.angerT = 999;
    }
  }
  _say(text) {
    if (this.ctx.onTalk) this.ctx.onTalk(this.actor, text);
  }
  _clamp(x, z) {
    const b = this.ctx.bounds, m = 0.9;
    return { x: Math.max(-b.x + m, Math.min(b.x - m, x)), z: Math.max(-b.z + m, Math.min(b.z - m, z)) };
  }
  // Next reachable waypoint toward (x,z); the straight target when clear.
  _route(x, z) {
    const p = this.actor.group.position;
    if (this.ctx.route) {
      try {
        const w = this.ctx.route(p, { x, z });
        if (w && isFinite(w.x) && isFinite(w.z)) return this._clamp(w.x, w.z);
      } catch (e) { /* fall through to the direct target */ }
    }
    return this._clamp(x, z);
  }
  _playerDist() {
    const p = this.ctx.playerPos(), a = this.actor.group.position;
    return { p, d: Math.hypot(p.x - a.x, p.z - a.z) };
  }

  decide(dt, S) {
    const actor = this.actor;
    this.strikeCd -= dt; this.greetCd -= dt; this.moodT -= dt;
    if (this.panicT > 0) this.panicT -= dt;
    if (this.angerT > 0 && this.angerT < 900) this.angerT -= dt;

    if (this.type === 'doll') return { mode: 'idle', clip: 'idle' };

    const pos = actor.group.position;

    // --- flee while panicked (passive/social) ---
    if (this.panicT > 0 && this.type !== 'aggressive' && this.angerT <= 0) {
      const from = this.panicFrom || S.predator || this.ctx.playerPos();
      let dx = pos.x - from.x, dz = pos.z - from.z;
      const l = Math.hypot(dx, dz);
      if (l < 0.01) { dx = rand(-1, 1); dz = rand(-1, 1); } else { dx /= l; dz /= l; }
      const side = rand(-0.5, 0.5);
      const t = this._route(pos.x + dx * 10 - dz * side * 6, pos.z + dz * 10 + dx * side * 6);
      if (this.moodT <= 0) { actor.ch.setMood('scared', 1); this.moodT = 1.5; }
      return { mode: 'flee', clip: 'run', tx: t.x, tz: t.z };
    }

    // --- aggressive / angered social: hunt the player (or nearest human) ---
    if (this.type === 'aggressive' || this.angerT > 0) {
      if (this.type === 'aggressive' && this.moodT <= 0) { actor.ch.setMood('angry', 1); this.moodT = 2; }
      let tx, tz, targetKind = 'player';
      if (this.ctx.playerAlive()) {
        const p = this.ctx.playerPos();
        tx = p.x; tz = p.z;
      } else if (S.otherHuman) {
        tx = S.otherHuman.x; tz = S.otherHuman.z; targetKind = 'human';
      } else {
        return { mode: 'idle', clip: 'idle' };
      }
      const d = Math.hypot(tx - pos.x, tz - pos.z);
      this.striking = d < 1.55;
      this.strikeTargetKind = targetKind;
      if (d < 0.7) return { mode: 'idle', clip: 'idle', faceActor: { pos: { x: tx, y: 0, z: tz } } };
      const t = this._route(tx, tz);
      return { mode: 'walk', clip: 'run', tx: t.x, tz: t.z };
    }

    // --- passive: mostly stands, occasional stroll ---
    if (this.type === 'passive') {
      if (Math.random() < 0.22) {
        const t = this._route(pos.x + rand(-6, 6), pos.z + rand(-6, 6));
        return { mode: 'walk', clip: 'walk', tx: t.x, tz: t.z };
      }
      if (Math.random() < 0.12) return { mode: 'idle', clip: pick(['wave', 'gesture']), dur: rand(1.6, 2.6) };
      return { mode: 'idle', clip: 'idle' };
    }

    // --- social: greet the player up close, otherwise delegate to NpcMind ---
    const { p, d } = this._playerDist();
    if (this.ctx.playerAlive() && d < 2.4 && this.greetCd <= 0) {
      this.greetCd = rand(14, 26);
      actor.ch.setMood(Math.random() < 0.6 ? 'smiling' : 'joy', 0.9);
      return {
        mode: 'idle', clip: Math.random() < 0.7 ? 'wave' : 'gesture', dur: 1.8,
        faceActor: { pos: { x: p.x, y: p.y, z: p.z } },
        say: pick(GREET_PHRASES),
      };
    }
    if (this.moodT <= 0) { actor.ch.setMood('neutral', 0.4); this.moodT = 6; }
    const S2 = { ...S };
    // keep the inner brain inside our rectangular map, not the world circle
    S2.boundsR = Math.min(this.ctx.bounds.x, this.ctx.bounds.z) - 0.8;
    const intent = this.inner.decide(dt, S2);
    if (intent && (intent.tx !== undefined || intent.tz !== undefined)) {
      const t = this._route(intent.tx ?? pos.x, intent.tz ?? pos.z);
      intent.tx = t.x; intent.tz = t.z;
    }
    return intent;
  }
}
