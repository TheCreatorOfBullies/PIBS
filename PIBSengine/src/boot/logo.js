export class LogoScreen {
  // Two modes:
  //  - engine: new LogoScreen(engineRenderer) — the Engine loop calls update()/draw(), onDone switches to the game.
  //  - standalone: new LogoScreen() — own full-screen black overlay with falling "PIBS" stamp.
  //    Call start() to animate, setStatus(text) for loading messages, finish() to fade out and remove.
  constructor(renderer = null) {
    this.renderer = renderer;
    this.text = "PIBS";
    this.sub = "E N G I N E";
    this.time = 0;
    this.duration = 2.4;
    this.done = false;
    this.onDone = null;
    this.status = "";
    this.finished = false;
    this.destroyed = false;
    this.fade = 0;
    this._raf = 0;
    this._last = 0;
    this.promise = new Promise(res => { this._resolve = res; });
    if (renderer) {
      this.ctx = renderer.ctx;
    } else {
      this.el = document.createElement("div");
      this.el.style.cssText = "position:fixed;inset:0;background:#000;z-index:9999";
      this.canvas = document.createElement("canvas");
      this.canvas.style.cssText = "display:block;width:100%;height:100%";
      this.el.appendChild(this.canvas);
      document.body.appendChild(this.el);
      this.ctx = this.canvas.getContext("2d");
      this._resize = () => this.resize();
      this.resize();
      window.addEventListener("resize", this._resize);
      this._skip = () => { if (this.time < this.duration) this.time = this.duration; };
      this.el.addEventListener("pointerdown", this._skip);
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
  }

  setStatus(text) {
    if (!this.destroyed) this.status = String(text || "");
  }

  start() {
    if (this.renderer || this._raf) return;
    this._last = performance.now();
    const tick = now => {
      const dt = Math.min(0.05, (now - this._last) / 1000);
      this._last = now;
      this.update(dt);
      this.draw();
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  finish() {
    if (!this.renderer) this.finished = true;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
    if (!this.renderer) {
      window.removeEventListener("resize", this._resize);
      if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    }
    this._resolve();
  }

  update(dt) {
    if (!this.renderer && this.finished) {
      this.fade += dt / 0.4;
      if (this.fade >= 1) this.destroy();
      return;
    }
    this.time += dt;
    if (this.time >= this.duration && !this.done) {
      this.done = true;
      if (this.onDone) this.onDone();
      this._resolve();
    }
  }

  draw() {
    const ctx = this.ctx;
    const W = this.renderer ? this.renderer.width : this.width;
    const H = this.renderer ? this.renderer.height : this.height;
    if (this.renderer) {
      this.renderer.begin(null);
    } else {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
    }
    const fade = this.renderer
      ? Math.max(0, Math.min(1, (this.duration - this.time) / 0.3))
      : Math.max(0, 1 - this.fade);
    if (fade <= 0) return;
    const cx = W / 2;
    const cy = H / 2;
    const size = Math.min(W, H) * 0.16;
    const spacing = size * 0.72;
    const total = spacing * (this.text.length - 1);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < this.text.length; i++) {
      const start = 0.15 + i * 0.22;
      const t = Math.max(0, Math.min(1, (this.time - start) / 0.38));
      if (t <= 0) continue;
      const ease = 1 - Math.pow(1 - t, 3);
      const drop = (1 - ease) * size * 1.5;
      const scale = 1.55 - 0.55 * ease;
      const x = cx - total / 2 + i * spacing;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 3) * fade;
      ctx.translate(x, cy - drop);
      ctx.scale(scale, scale);
      ctx.fillStyle = "#f2f2f2";
      ctx.font = "bold " + size + "px monospace";
      ctx.fillText(this.text[i], 0, 0);
      ctx.restore();
    }
    const lineT = Math.max(0, Math.min(1, (this.time - 1.25) / 0.4));
    if (lineT > 0) {
      const w = total + size * 0.4;
      ctx.globalAlpha = lineT * fade;
      ctx.fillStyle = "#f2f2f2";
      ctx.fillRect(cx - (w * lineT) / 2, cy + size * 0.75, w * lineT, Math.max(2, size * 0.03));
      ctx.globalAlpha = 1;
    }
    const subT = Math.max(0, Math.min(1, (this.time - 1.5) / 0.5));
    if (subT > 0 && this.sub) {
      ctx.globalAlpha = subT * fade;
      ctx.fillStyle = "#9a9a9a";
      ctx.font = (size * 0.22) + "px monospace";
      ctx.fillText(this.sub, cx, cy + size * 1.15);
      ctx.globalAlpha = 1;
    }
    if (this.status) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = "#8e8e93";
      ctx.font = "12px monospace";
      ctx.fillText(this.status, cx, H - 44);
      ctx.globalAlpha = 1;
    }
  }
}
