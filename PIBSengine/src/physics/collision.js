export function overlap(a, b) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
}

export function resolve(body, solid) {
  const dx = body.x - solid.x;
  const dy = body.y - solid.y;
  const px = (body.w + solid.w) / 2 - Math.abs(dx);
  const py = (body.h + solid.h) / 2 - Math.abs(dy);
  if (px <= 0 || py <= 0) return false;
  if (px < py) {
    body.x += dx > 0 ? px : -px;
    body.vx = 0;
  } else {
    body.y += dy > 0 ? py : -py;
    body.vy = 0;
  }
  return true;
}
