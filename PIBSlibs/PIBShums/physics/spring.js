import { V3 } from '../core/math.js';

export class Spring {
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
