import { Clock } from "./time.js";
import { Input } from "./input.js";
import { Renderer } from "../render/renderer.js";
import { Camera } from "../render/camera.js";
import { World } from "../physics/world.js";
import { LogoScreen } from "../boot/logo.js";

export class Engine {
  constructor(canvas, options) {
    const opts = options || {};
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.camera = new Camera();
    this.input = new Input(canvas);
    this.clock = new Clock();
    this.world = new World();
    this.scene = null;
    this.running = false;
    this.bootLogo = opts.bootLogo !== false;
    this.logo = null;
    this.onUpdate = null;
    this.onDraw = null;
  }

  setScene(scene) {
    this.scene = scene;
    if (scene && scene.enter) scene.enter(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.reset();
    if (this.bootLogo) {
      this.logo = new LogoScreen(this.renderer);
      this.logo.onDone = () => {
        this.logo = null;
      };
    }
    const loop = () => {
      if (!this.running) return;
      const dt = this.clock.tick();
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
  }

  frame(dt) {
    if (this.logo) {
      if (this.input.pressed.size > 0 || this.input.mouse.pressed) {
        this.logo.time = this.logo.duration;
      }
      this.logo.update(dt);
      this.logo.draw();
      this.input.endFrame();
      return;
    }
    if (this.scene && this.scene.update) this.scene.update(dt, this);
    if (this.onUpdate) this.onUpdate(dt, this);
    this.world.step(dt);
    this.camera.update(dt);
    this.renderer.begin(this.camera);
    if (this.scene && this.scene.draw) this.scene.draw(this.renderer, this);
    if (this.onDraw) this.onDraw(this.renderer, this);
    this.input.endFrame();
  }
}
