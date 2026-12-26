let nextId = 1;

export class Body {
  constructor(x, y, w, h, options) {
    const opts = options || {};
    this.id = nextId++;
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.vx = 0;
    this.vy = 0;
    this.gravity = opts.gravity !== undefined ? opts.gravity : 1;
    this.static = !!opts.static;
    this.color = opts.color || "#ffffff";
    this.tag = opts.tag || "";
  }

  get left() { return this.x - this.w / 2; }
  get right() { return this.x + this.w / 2; }
  get top() { return this.y - this.h / 2; }
  get bottom() { return this.y + this.h / 2; }
}
