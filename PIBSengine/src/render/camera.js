export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 1;
    this.target = null;
    this.smooth = 0;
  }

  follow(target, smooth) {
    this.target = target;
    this.smooth = smooth || 0;
  }

  update(dt) {
    if (!this.target) return;
    const k = this.smooth > 0 ? 1 - Math.exp(-this.smooth * dt) : 1;
    this.x += (this.target.x - this.x) * k;
    this.y += (this.target.y - this.y) * k;
  }

  apply(ctx, width, height) {
    ctx.setTransform(this.zoom, 0, 0, this.zoom, width / 2 - this.x * this.zoom, height / 2 - this.y * this.zoom);
  }

  screenToWorld(sx, sy, width, height) {
    return {
      x: (sx - width / 2) / this.zoom + this.x,
      y: (sy - height / 2) / this.zoom + this.y
    };
  }
}
