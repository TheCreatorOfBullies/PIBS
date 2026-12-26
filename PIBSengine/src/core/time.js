export class Clock {
  constructor() {
    this.elapsed = 0;
    this.delta = 0;
    this.last = performance.now();
  }

  tick() {
    const now = performance.now();
    this.delta = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.elapsed += this.delta;
    return this.delta;
  }

  reset() {
    this.elapsed = 0;
    this.delta = 0;
    this.last = performance.now();
  }
}
