import { Engine, Body } from "../../src/index.js";

const canvas = document.getElementById("game");
const engine = new Engine(canvas);

engine.world.add(new Body(0, 320, 2600, 60, { static: true, color: "#333333" }));
engine.world.add(new Body(-340, 130, 260, 28, { static: true, color: "#454545" }));
engine.world.add(new Body(360, 50, 260, 28, { static: true, color: "#454545" }));
engine.world.add(new Body(30, -120, 220, 28, { static: true, color: "#454545" }));

const player = engine.world.add(new Body(0, 0, 44, 44, { color: "#f2f2f2" }));
const ball = engine.world.add(new Body(-520, -260, 26, 26, { color: "#8a8a8a" }));
ball.vx = 140;

engine.camera.follow(player, 5);

function grounded(body) {
  return engine.world.bodies.some((b) => {
    if (!b.static) return false;
    const overlapX = Math.abs(b.x - body.x) * 2 < b.w + body.w;
    const gap = b.top - body.bottom;
    return overlapX && gap >= -2 && gap <= 4;
  });
}

engine.onUpdate = (dt, eng) => {
  const axis = eng.input.axis("KeyA", "KeyD", "KeyW", "KeyS");
  player.vx = axis.x * 320;
  if (axis.y < 0 && grounded(player)) player.vy = -820;
  if (grounded(ball) && ball.vy === 0) ball.vy = -580;
  if (ball.x > 1250) ball.x = -1250;
  if (ball.y > 900) {
    ball.y = -400;
    ball.vy = 0;
  }
  if (eng.input.wasPressed("KeyR")) {
    player.x = 0;
    player.y = 0;
    player.vx = 0;
    player.vy = 0;
  }
};

engine.onDraw = (renderer, eng) => {
  for (let x = -1200; x <= 1200; x += 100) {
    renderer.line(x, -600, x, 600, "#141414", 1);
  }
  for (let y = -600; y <= 600; y += 100) {
    renderer.line(-1200, y, 1200, y, "#141414", 1);
  }
  eng.world.draw(renderer);
  renderer.beginScreen();
  renderer.text("WASD move   W jump   R reset   click skips logo", renderer.width / 2, 26, 15, "#666666", "center");
};

engine.start();
