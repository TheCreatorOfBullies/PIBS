export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.background = "#000000";
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  begin(camera) {
    this.beginScreen();
    this.ctx.fillStyle = this.background;
    this.ctx.fillRect(0, 0, this.width, this.height);
    if (camera) camera.apply(this.ctx, this.width, this.height);
  }

  beginScreen() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  rect(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  circle(x, y, r, color) {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  line(x1, y1, x2, y2, color, width) {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width || 1;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }

  text(str, x, y, size, color, align, font) {
    this.ctx.fillStyle = color;
    this.ctx.font = size + "px " + (font || "monospace");
    this.ctx.textAlign = align || "left";
    this.ctx.textBaseline = "middle";
    this.ctx.fillText(str, x, y);
  }

  image(img, x, y, w, h) {
    this.ctx.drawImage(img, x, y, w, h);
  }
}
