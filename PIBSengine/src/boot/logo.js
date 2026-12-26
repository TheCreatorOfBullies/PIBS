export class LogoScreen {
  constructor(renderer) {
    this.renderer = renderer;
    this.text = "PIBS";
    this.time = 0;
    this.duration = 2.4;
    this.done = false;
    this.onDone = null;
  }

  update(dt) {
    this.time += dt;
    if (this.time >= this.duration && !this.done) {
      this.done = true;
      if (this.onDone) this.onDone();
    }
  }

  draw() {
    const r = this.renderer;
    const cx = r.width / 2;
    const cy = r.height / 2;
    const size = Math.min(r.width, r.height) * 0.16;
    const spacing = size * 0.72;
    const total = spacing * (this.text.length - 1);
    r.begin(null);
    for (let i = 0; i < this.text.length; i++) {
      const start = 0.15 + i * 0.22;
      const t = Math.max(0, Math.min(1, (this.time - start) / 0.18));
      if (t <= 0) continue;
      const ease = 1 - Math.pow(1 - t, 3);
      const scale = 1.8 - 0.8 * ease;
      const x = cx - total / 2 + i * spacing;
      r.ctx.save();
      r.ctx.globalAlpha = ease;
      r.ctx.translate(x, cy);
      r.ctx.scale(scale, scale);
      r.ctx.fillStyle = "#f2f2f2";
      r.ctx.font = "bold " + size + "px monospace";
      r.ctx.textAlign = "center";
      r.ctx.textBaseline = "middle";
      r.ctx.fillText(this.text[i], 0, 0);
      r.ctx.restore();
    }
    const lineT = Math.max(0, Math.min(1, (this.time - 1.1) / 0.4));
    if (lineT > 0) {
      const w = total + size * 0.4;
      r.ctx.globalAlpha = lineT;
      r.rect(cx - (w * lineT) / 2, cy + size * 0.75, w * lineT, Math.max(2, size * 0.03), "#f2f2f2");
      r.ctx.globalAlpha = 1;
    }
    const subT = Math.max(0, Math.min(1, (this.time - 1.4) / 0.5));
    if (subT > 0) {
      r.ctx.globalAlpha = subT;
      r.text("E N G I N E", cx, cy + size * 1.15, size * 0.22, "#9a9a9a", "center");
      r.ctx.globalAlpha = 1;
    }
  }
}
