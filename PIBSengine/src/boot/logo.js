export class LogoScreen {
  // Two modes:
  //  - engine: new LogoScreen(engineRenderer) — the Engine loop calls update()/draw(), onDone switches to the game.
  //  - standalone: new LogoScreen() — own full-screen black overlay. The white PIBS stamp falls as one piece,
  //    presses down, holds for a couple of seconds, then the screen brightens (overlay fades out).
  //    finish() only ARMS the fade-out: it never starts before the fall + hold have fully played,
  //    so fast asset loads can't cut the animation short. Click/tap lands the stamp instantly and,
  //    once armed, starts the fade right away.
  constructor(renderer = null) {
    this.renderer = renderer;
    this.text = "PIBS";
    this.sub = "E N G I N E";
    this.time = 0;
    this.duration = 2.4; // engine mode only
    this.done = false;
    this.onDone = null;
    this.status = "";
    this.finished = false;
    this.destroyed = false;
    this.fade = 0;
    this._raf = 0;
    this._last = 0;
    this._skip = false;
    // standalone timeline (seconds)
    this.fallStart = 0.15;
    this.fallDur = 0.85;
    this.landAt = this.fallStart + this.fallDur; // stamp lands at 1.0s
    this.hold = 2.0;                              // stamp holds ~2s after landing
    this.fadeDur = 0.55;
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
      this._onTap = () => { this._skip = true; this.time = Math.max(this.time, this.landAt); };
      this.el.addEventListener("pointerdown", this._onTap);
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

  // Arm the fade-out. The fade itself waits until the stamp has landed and held.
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

  _canFade() {
    return this.finished && (this._skip || this.time >= this.landAt + this.hold);
  }

  update(dt) {
    if (this.renderer) {
      this.time += dt;
      if (this.time >= this.duration && !this.done) {
        this.done = true;
        if (this.onDone) this.onDone();
        this._resolve();
      }
      return;
    }
    this.time += dt;
    if (this._canFade()) {
      this.fade += dt / this.fadeDur;
      if (this.fade >= 1) this.destroy();
    }
  }

  draw() {
    if (this.renderer) this._drawEngine();
    else this._drawStandalone();
  }

  _clamp01(v) { return Math.max(0, Math.min(1, v)); }

  _drawStandalone() {
    const ctx = this.ctx;
    const W = this.width, H = this.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);
    if (this.fade > 0 && this.el) this.el.style.opacity = String(Math.max(0, 1 - this.fade));
    const cx = W / 2;
    const cy = H / 2;
    const size = Math.min(W, H) * 0.17;
    const spacing = size * 0.78;
    const n = this.text.length;
    // fall progress: smoothstep so the stamp accelerates down and settles on landing
    const p = this._clamp01((this.time - this.fallStart) / this.fallDur);
    const ease = p * p * (3 - 2 * p);
    const drop = (1 - ease) * H * 0.45;
    // tiny squash right after landing, like a stamp pressing into the surface
    let squashY = 1;
    if (this.time >= this.landAt && this.time < this.landAt + 0.28) {
      const s = (this.time - this.landAt) / 0.28;
      squashY = 1 - 0.07 * Math.sin(s * Math.PI);
    }
    const scale = 1.14 - 0.14 * ease;
    if (this.time >= this.fallStart) {
      ctx.save();
      ctx.translate(cx, cy - drop);
      ctx.scale(scale * (1 + (1 - squashY) * 0.6), scale * squashY);
      ctx.globalAlpha = this._clamp01((this.time - this.fallStart) / 0.12);
      ctx.font = "bold " + size + "px monospace";
      ctx.fillStyle = "#f2f2f2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < n; i++) {
        ctx.fillText(this.text[i], (i - (n - 1) / 2) * spacing, 0);
      }
      ctx.restore();
    }
    const lineT = this._clamp01((this.time - this.landAt - 0.15) / 0.35);
    if (lineT > 0) {
      const w = spacing * (n - 1) + size * 0.55;
      ctx.globalAlpha = lineT;
      ctx.fillStyle = "#f2f2f2";
      ctx.fillRect(cx - (w * lineT) / 2, cy + size * 0.75, w * lineT, Math.max(2, size * 0.03));
      ctx.globalAlpha = 1;
    }
    const subT = this._clamp01((this.time - this.landAt - 0.3) / 0.4);
    if (subT > 0 && this.sub) {
      ctx.globalAlpha = subT;
      ctx.fillStyle = "#9a9a9a";
      ctx.font = (size * 0.22) + "px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.sub, cx, cy + size * 1.15);
      ctx.globalAlpha = 1;
    }
    if (this.status) {
      ctx.fillStyle = "#8e8e93";
      ctx.font = "12px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.status, cx, H - 44);
    }
  }

  _drawEngine() {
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
