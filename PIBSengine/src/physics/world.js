import { overlap, resolve } from "./collision.js";

export class World {
  constructor() {
    this.bodies = [];
    this.gravity = 1600;
  }

  add(body) {
    this.bodies.push(body);
    return body;
  }

  step(dt) {
    for (const body of this.bodies) {
      if (body.static) continue;
      body.vy += this.gravity * body.gravity * dt;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
    }
    for (const body of this.bodies) {
      if (body.static) continue;
      for (const solid of this.bodies) {
        if (!solid.static || solid === body) continue;
        if (overlap(body, solid)) resolve(body, solid);
      }
    }
  }

  draw(renderer) {
    for (const body of this.bodies) {
      renderer.rect(body.left, body.top, body.w, body.h, body.color);
    }
  }
}
