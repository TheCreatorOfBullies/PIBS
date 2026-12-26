export class Input {
  constructor(element) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, pressed: false };
    this.element = element || window;
    this.attach();
  }

  attach() {
    window.addEventListener("keydown", (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.mouse.down = false;
    });
    this.element.addEventListener("mousemove", (e) => {
      const rect = this.element.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    });
    this.element.addEventListener("mousedown", () => {
      this.mouse.down = true;
      this.mouse.pressed = true;
    });
    window.addEventListener("mouseup", () => {
      this.mouse.down = false;
    });
  }

  isDown(code) {
    return this.keys.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  axis(xNegative, xPositive, yNegative, yPositive) {
    let x = 0;
    let y = 0;
    if (this.isDown(xNegative)) x -= 1;
    if (this.isDown(xPositive)) x += 1;
    if (this.isDown(yNegative)) y -= 1;
    if (this.isDown(yPositive)) y += 1;
    return { x, y };
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.pressed = false;
  }
}
