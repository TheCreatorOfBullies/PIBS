// GORESIM FX — particle pool, blood decals/pools, tracers, muzzle flashes
// and fully synthesized WebAudio SFX (no external audio files needed).
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);

// ---------- canvas textures ----------
function blobTexture(inner = 'rgba(120,4,10,0.95)', outer = 'rgba(90,2,8,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, inner); grad.addColorStop(0.55, inner.replace('0.95', '0.8')); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
  for (let i = 0; i < 26; i++) { // satellites / drips
    const a = Math.random() * Math.PI * 2, r = rand(30, 60), s = rand(2, 9);
    g.fillStyle = `rgba(110,3,9,${rand(0.35, 0.85)})`;
    g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function splatTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() ** 2 * 52, s = rand(2, 15) * (1 - r / 80);
    g.fillStyle = `rgba(${110 + Math.random() * 30 | 0},3,9,${rand(0.4, 0.95)})`;
    g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, Math.max(1.2, s), 0, 7); g.fill();
  }
  for (let i = 0; i < 8; i++) { // drip streaks
    const x = rand(20, 108), y = rand(30, 70);
    g.fillStyle = `rgba(105,3,9,${rand(0.5, 0.9)})`;
    g.fillRect(x, y, rand(1.5, 4), rand(15, 55));
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,230,1)'); grad.addColorStop(0.25, 'rgba(255,190,80,0.9)');
  grad.addColorStop(0.6, 'rgba(255,110,30,0.35)'); grad.addColorStop(1, 'rgba(255,80,20,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand(-0.3, 0.3);
    g.strokeStyle = 'rgba(255,220,150,0.85)'; g.lineWidth = rand(3, 6);
    g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- particle pool (single THREE.Points, CPU sim) ----------
export class Particles {
  constructor(scene, cap = 6000) {
    this.cap = cap; this.head = 0;
    this.pos = new Float32Array(cap * 3); this.vel = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3); this.size = new Float32Array(cap);
    this.life = new Float32Array(cap); this.maxLife = new Float32Array(cap);
    this.grav = new Float32Array(cap); this.drag = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
    this.alpha = geo.getAttribute('aAlpha').array;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vC; varying float vA;
        void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0);
        float dist = max(0.12, -mv.z);
        vA = aAlpha * smoothstep(0.10, 0.38, dist);
        gl_PointSize = clamp(aSize * (13.0 / dist), 1.0, 42.0); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ vec2 uv = gl_PointCoord - 0.5; float d = length(uv);
        float a = smoothstep(0.5, 0.18, d) * vA; if(a < 0.01) discard;
        gl_FragColor = vec4(vC, a); }`,
    });
    this.mesh = new THREE.Points(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.geo = geo;
    const c = new THREE.Color();
    for (let i = 0; i < cap; i++) { this.pos[i * 3 + 1] = -50; c.setRGB(0, 0, 0); }
  }
  spawn(px, py, pz, vx, vy, vz, life, size, r, g, b, grav = 9.8, drag = 0.4) {
    const i = this.head; this.head = (this.head + 1) % this.cap;
    this.pos.set([px, py, pz], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.col.set([r, g, b], i * 3);
    this.life[i] = this.maxLife[i] = life; this.size[i] = size;
    this.grav[i] = grav; this.drag[i] = drag; this.alpha[i] = 1;
  }
  burstBlood(p, n = 26, power = 2.2, dir = null) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, up = rand(-0.4, 1.6);
      let vx = Math.cos(a) * rand(0.2, 1) * power, vy = up * power * 0.9, vz = Math.sin(a) * rand(0.2, 1) * power;
      if (dir) { vx += dir.x * power * 1.6; vy += dir.y * power * 1.6 + 1; vz += dir.z * power * 1.6; }
      const dark = rand(0.35, 0.75);
      this.spawn(p.x, p.y, p.z, vx, vy, vz, rand(0.35, 1.1), rand(0.65, 1.85),
        0.52 * dark + 0.1, 0.02, 0.04, 9.8, 0.55);
    }
  }
  burstSparks(p, n = 10, power = 3) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      const s = rand(0.4, 1) * power;
      this.spawn(p.x, p.y, p.z, Math.cos(a) * Math.cos(b) * s, Math.abs(Math.sin(b)) * s + 1, Math.sin(a) * Math.cos(b) * s,
        rand(0.15, 0.5), rand(0.45, 1.15), 1, rand(0.55, 0.8), 0.25, 9.8, 0.3);
    }
  }
  burstDust(p, n = 10, power = 1.1, tint = 0.62) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn(p.x, p.y, p.z, Math.cos(a) * rand(0.2, power), rand(0.1, power * 0.7), Math.sin(a) * rand(0.2, power),
        rand(0.4, 1.3), rand(1.2, 3.1), tint, tint * 0.97, tint * 0.9, -0.4, 1.6);
    }
  }
  burstDebris(p, color, n = 16, power = 2.6) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn(p.x, p.y, p.z, Math.cos(a) * rand(0.3, power), rand(1, power * 1.3), Math.sin(a) * rand(0.3, power),
        rand(0.5, 1.4), rand(0.9, 2.2), c.r, c.g, c.b, 9.8, 0.4);
    }
  }
  explosion(p) {
    for (let k = 0; k < 90; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, s = rand(2, 9);
      const hot = Math.random() < 0.55;
      this.spawn(p.x, p.y + 0.3, p.z, Math.cos(a) * Math.cos(b) * s, Math.abs(Math.sin(b)) * s + rand(1, 5), Math.sin(a) * Math.cos(b) * s,
        rand(0.3, 1.2), rand(1.4, 4.2), hot ? 1 : 0.35, hot ? rand(0.4, 0.75) : 0.3, hot ? 0.15 : 0.28, 3.2, 1.4);
    }
    this.burstDust(p, 26, 3.4, 0.5);
  }
  portalPuff(p, color = 0x8a5cff) {
    const c = new THREE.Color(color);
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2, r = rand(0.1, 0.55);
      this.spawn(p.x + Math.cos(a) * r, p.y + rand(0, 1.7), p.z + Math.sin(a) * r,
        Math.cos(a) * rand(0.4, 1.6), rand(0.6, 2.4), Math.sin(a) * rand(0.4, 1.6),
        rand(0.4, 1), rand(1.0, 2.5), c.r, c.g, c.b, -1.2, 1.2);
    }
  }
  update(dt) {
    if (dt <= 0) return;
    const { pos, vel, life, maxLife, grav, drag, alpha, size } = this;
    for (let i = 0; i < this.cap; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) { alpha[i] = 0; pos[i3 + 1] = -50; continue; }
      const dr = Math.max(0, 1 - drag[i] * dt);
      vel[i3] *= dr; vel[i3 + 2] *= dr;
      vel[i3 + 1] = vel[i3 + 1] * dr - grav[i] * dt;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 1] < 0.02 && vel[i3 + 1] < 0) { pos[i3 + 1] = 0.02; vel[i3 + 1] *= -0.25; vel[i3] *= 0.7; vel[i3 + 2] *= 0.7; }
      const t = life[i] / maxLife[i];
      alpha[i] = Math.min(1, t * 3);
    }
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('aColor').needsUpdate = true;
    this.geo.getAttribute('aSize').needsUpdate = true;
    this.geo.getAttribute('aAlpha').needsUpdate = true;
  }
}

// ---------- blood pools & decals ----------
export class BloodField {
  constructor(scene) {
    this.scene = scene;
    this.poolTex = blobTexture();
    this.splatTex = splatTexture();
    this.pools = []; this.decals = [];
    const poolGeo = new THREE.CircleGeometry(0.5, 22);
    for (let i = 0; i < 44; i++) {
      const m = new THREE.Mesh(poolGeo, new THREE.MeshStandardMaterial({
        map: this.poolTex, transparent: true, roughness: 0.25, metalness: 0,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0,
      }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 2; m.visible = false;
      scene.add(m); this.pools.push({ mesh: m, target: 0, grow: 0, life: 0 });
    }
    const decGeo = new THREE.PlaneGeometry(0.55, 0.55);
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(decGeo, new THREE.MeshBasicMaterial({
        map: this.splatTex, transparent: true, depthWrite: false, opacity: 0,
        polygonOffset: true, polygonOffsetFactor: -2,
      }));
      m.renderOrder = 3; m.visible = false; scene.add(m);
      this.decals.push({ mesh: m, life: 0 });
    }
    this.poolHead = 0; this.decHead = 0;
  }
  pool(p, radius = 0.55) {
    const slot = this.pools[this.poolHead]; this.poolHead = (this.poolHead + 1) % this.pools.length;
    const m = slot.mesh;
    m.position.set(p.x, 0.012 + Math.random() * 0.004, p.z);
    m.rotation.z = Math.random() * Math.PI * 2;
    m.visible = true; m.material.opacity = 0.92;
    slot.target = radius * rand(0.8, 1.35); slot.grow = 0; slot.life = 90;
    m.scale.setScalar(0.05);
  }
  growPoolNear(p, add = 0.06, maxR = 1.15) {
    let best = null, bd = 1e9;
    for (const s of this.pools) {
      if (!s.mesh.visible) continue;
      const d = s.mesh.position.distanceTo(p); if (d < bd) { bd = d; best = s; }
    }
    if (best && bd < 0.9) { best.target = Math.min(maxR, best.target + add); best.life = 90; }
    else this.pool(p, 0.4);
  }
  splat(p, normal, scale = 1) {
    const slot = this.decals[this.decHead]; this.decHead = (this.decHead + 1) % this.decals.length;
    const m = slot.mesh;
    m.position.copy(p).addScaledVector(normal, 0.015);
    m.lookAt(p.clone().add(normal));
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.setScalar(scale * rand(0.7, 1.5));
    m.material.opacity = rand(0.75, 0.98);
    m.visible = true; slot.life = 120;
  }
  update(dt) {
    for (const s of this.pools) {
      if (!s.mesh.visible) continue;
      s.life -= dt;
      const cur = s.mesh.scale.x;
      const nxt = Math.min(s.target * 2, cur + dt * 0.55);
      if (nxt !== cur) s.mesh.scale.setScalar(Math.max(0.05, nxt));
      if (s.life < 4) s.mesh.material.opacity = Math.max(0, s.life / 4) * 0.92;
      if (s.life <= 0) s.mesh.visible = false;
    }
    for (const d of this.decals) {
      if (!d.mesh.visible) continue;
      d.life -= dt;
      if (d.life < 3) d.mesh.material.opacity = Math.max(0, d.life / 3);
      if (d.life <= 0) d.mesh.visible = false;
    }
  }
}

// ---------- tracers & flashes ----------
export class Tracers {
  constructor(scene) {
    this.items = [];
    const geo = new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true);
    geo.rotateX(Math.PI / 2); geo.translate(0, 0, 0.5);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      m.visible = false; m.renderOrder = 6; scene.add(m);
      this.items.push({ mesh: m, life: 0 });
    }
    this.head = 0;
    this.flashTex = flashTexture();
    this.flashes = [];
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.flashTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.visible = false; s.renderOrder = 7; scene.add(s);
      this.flashes.push({ sprite: s, life: 0 });
    }
    this.flashHead = 0;
    this.light = new THREE.PointLight(0xffa040, 0, 9, 1.8);
    scene.add(this.light);
    this.boomLight = new THREE.PointLight(0xff7020, 0, 16, 1.6);
    scene.add(this.boomLight);
  }
  fire(from, to, color = 0xffd27a) {
    const dir = to.clone().sub(from), len = dir.length();
    if (!isFinite(len) || len < 0.05) return;
    const it = this.items[this.head]; this.head = (this.head + 1) % this.items.length;
    const m = it.mesh;
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(1, 1, Math.max(0.1, len));
    m.material.color.set(color);
    m.material.opacity = 0.95; m.visible = true; it.life = 0.07;
  }
  muzzle(p, dir, size = 0.34) {
    const f = this.flashes[this.flashHead]; this.flashHead = (this.flashHead + 1) % this.flashes.length;
    f.sprite.position.copy(p).addScaledVector(dir, size * 0.4);
    f.sprite.scale.setScalar(size * rand(0.85, 1.25));
    f.sprite.material.rotation = Math.random() * Math.PI * 2;
    f.sprite.material.opacity = 1; f.sprite.visible = true; f.life = 0.055;
    this.light.position.copy(f.sprite.position); this.light.intensity = 26;
  }
  boom(p) { this.boomLight.position.copy(p).y += 0.6; this.boomLight.intensity = 220; }
  update(dt) {
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.life -= dt;
      it.mesh.material.opacity = Math.max(0, it.life / 0.07) * 0.95;
      if (it.life <= 0) it.mesh.visible = false;
    }
    for (const f of this.flashes) {
      if (!f.sprite.visible) continue;
      f.life -= dt;
      f.sprite.material.opacity = Math.max(0, f.life / 0.055);
      if (f.life <= 0) f.sprite.visible = false;
    }
    this.light.intensity = Math.max(0, this.light.intensity - dt * 320);
    this.boomLight.intensity = Math.max(0, this.boomLight.intensity - dt * 520);
  }
}

// ---------- flying flesh chunks, innards & severed body parts ----------
// Pooled chunks (flesh/meat/bone/fat) plus dedicated physics props for
// severed limbs, heads and organs. When cannon-es is provided, chunks and
// props get real bodies in their own world (floor plane + the map
// colliders as static boxes) so they pile, roll and can be grabbed/thrown
// with the portal gun; without it everything falls back to the kinematic
// floor-bounce animation.
export class Gibs {
  constructor(scene, cap = 120) {
    this.scene = scene;
    this.items = []; this.head = 0;
    this.props = [];
    this.world = null; this.C = null; this.statics = [];
    this.geo = {
      chunk: new THREE.DodecahedronGeometry(1, 0),
      shard: new THREE.TetrahedronGeometry(1, 0),
      ball: new THREE.SphereGeometry(1, 9, 7),
      gut: new THREE.TorusGeometry(0.85, 0.3, 6, 12, 4.4),
      limb: new THREE.CapsuleGeometry(0.42, 1.4, 3, 8),
      hair: new THREE.SphereGeometry(1.12, 14, 10, 0, Math.PI * 2, 0, 2.0),
    };
    this.mat = {
      flesh: new THREE.MeshStandardMaterial({ color: 0xb38568, roughness: 0.55, flatShading: true }),
      meat: new THREE.MeshStandardMaterial({ color: 0x8f1f24, roughness: 0.32, flatShading: true }),
      bone: new THREE.MeshStandardMaterial({ color: 0xe6ddc8, roughness: 0.7, flatShading: true }),
      fat: new THREE.MeshStandardMaterial({ color: 0xe8d9c8, roughness: 0.5 }),
      heart: new THREE.MeshStandardMaterial({ color: 0xa01822, roughness: 0.22 }),
      gut: new THREE.MeshStandardMaterial({ color: 0xc86a72, roughness: 0.28 }),
      organ: new THREE.MeshStandardMaterial({ color: 0x6d1420, roughness: 0.25 }),
      brain: new THREE.MeshStandardMaterial({ color: 0xd9a0a8, roughness: 0.35 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc68863, roughness: 0.55 }),
      hairDark: new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.9 }),
      bloodWet: new THREE.MeshStandardMaterial({ color: 0x7d1218, roughness: 0.22 }),
    };
    for (let i = 0; i < cap; i++) {
      const m = new THREE.Mesh(this.geo.chunk, this.mat.flesh);
      m.castShadow = true; m.receiveShadow = true; m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.items.push({
        mesh: m, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(),
        life: 0, size: 0.05, base: new THREE.Vector3(1, 1, 1), settled: false, body: null,
      });
    }
  }
  setPhysics(C, mapLike) {
    if (!C) return;
    this.C = C;
    if (!this.world) {
      const w = new C.World({ gravity: new C.Vec3(0, -9.82, 0) });
      w.solver.iterations = 14;
      w.allowSleep = true;
      w.defaultContactMaterial.friction = 0.55;
      w.defaultContactMaterial.restitution = 0.22;
      const ground = new C.Body({ mass: 0, shape: new C.Plane() });
      ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      w.addBody(ground);
      this.world = w;
    }
    if (mapLike) this.setMapStatics(mapLike);
  }
  setMapStatics(mapLike) {
    if (!this.world || !mapLike) return;
    const C = this.C;
    for (const b of this.statics) { try { this.world.removeBody(b); } catch (e) {} }
    this.statics = [];
    const b = mapLike.bounds;
    const wall = (x, z, hx, hz) => {
      const body = new C.Body({ mass: 0 });
      body.addShape(new C.Box(new C.Vec3(hx, 1.6, hz)));
      body.position.set(x, 1.6, z);
      this.world.addBody(body); this.statics.push(body);
    };
    wall(-b.x - 0.6, 0, 0.6, b.z + 1); wall(b.x + 0.6, 0, 0.6, b.z + 1);
    wall(0, -b.z - 0.6, b.x + 1, 0.6); wall(0, b.z + 0.6, b.x + 1, 0.6);
    for (const c of mapLike.colliders || []) {
      const w = Math.max(0.1, c.x1 - c.x0), d = Math.max(0.1, c.z1 - c.z0);
      const h = (w * d > 3.2) ? 0.85 : 3.2; // big footprints = tables (land on top)
      const body = new C.Body({ mass: 0 });
      body.addShape(new C.Box(new C.Vec3(w / 2, h / 2, d / 2)));
      body.position.set((c.x0 + c.x1) / 2, h / 2, (c.z0 + c.z1) / 2);
      this.world.addBody(body); this.statics.push(body);
    }
  }
  removeProp(pr) {
    const i = this.props.indexOf(pr);
    if (i >= 0) this.props.splice(i, 1);
    try { pr.group.removeFromParent(); } catch (e) {}
    if (pr.body && this.world) { try { this.world.removeBody(pr.body); } catch (e) {} pr.body = null; }
  }
  clearProps() {
    for (const pr of [...this.props]) this.removeProp(pr);
  }
  stats() {
    let bodies = 0, sleeping = 0;
    for (const it of this.items) if (it.body) { bodies++; if (it.body.sleepState === 2) sleeping++; }
    for (const pr of this.props) if (pr.body) { bodies++; if (pr.body.sleepState === 2) sleeping++; }
    return { bodies, sleeping, props: this.props.length, chunks: this.items.filter(i => i.life > 0).length };
  }
  _kind() {
    const r = Math.random();
    if (r < 0.5) return ['chunk', 'flesh', [1, rand(0.6, 0.95), rand(0.7, 1.1)]];
    if (r < 0.72) return ['shard', 'meat', [1, rand(0.5, 0.8), rand(0.8, 1.3)]];
    if (r < 0.84) return ['shard', 'bone', [0.55, 0.55, rand(1.4, 2.1)]];
    if (r < 0.94) return ['ball', 'fat', [1, rand(0.7, 1), 1]];
    return ['chunk', 'meat', [rand(0.7, 1.2), rand(0.7, 1.1), rand(0.7, 1.2)]];
  }
  _spawnOne(p, dir, power, kind, big = false) {
    const it = this.items[this.head]; this.head = (this.head + 1) % this.items.length;
    if (it.body && this.world) { try { this.world.removeBody(it.body); } catch (e) {} it.body = null; }
    const m = it.mesh;
    let geo, mat, bs;
    if (kind === 'heart') { geo = this.geo.ball; mat = this.mat.heart; bs = [0.85, 1.15, 0.85]; }
    else if (kind === 'gut') { geo = this.geo.gut; mat = this.mat.gut; bs = [1, 1, 1]; }
    else if (kind === 'organ') { geo = this.geo.ball; mat = this.mat.organ; bs = [1.25, 0.7, 0.9]; }
    else if (kind === 'brain') { geo = this.geo.ball; mat = this.mat.brain; bs = [1, 0.85, 1.1]; }
    else if (kind === 'limb') { geo = this.geo.limb; mat = this.mat.flesh; bs = [1, 1, 1]; }
    else { const k = this._kind(); geo = this.geo[k[0]]; mat = this.mat[k[1]]; bs = k[2]; }
    m.geometry = geo; m.material = mat;
    const size = kind === 'limb' ? rand(0.07, 0.1)
      : (kind === 'heart' || kind === 'gut' || kind === 'organ' || kind === 'brain') ? rand(0.045, 0.075)
      : big ? rand(0.04, 0.1) : rand(0.02, 0.065);
    it.size = size;
    it.base.set(bs[0], bs[1], bs[2]);
    m.scale.set(size * bs[0], size * bs[1], size * bs[2]);
    m.position.set(p.x + rand(-0.06, 0.06), p.y + rand(-0.06, 0.06), p.z + rand(-0.06, 0.06));
    m.rotation.set(rand(0, 6.3), rand(0, 6.3), rand(0, 6.3));
    const sp = power * rand(0.5, 1.35);
    it.vel.set(
      dir.x * sp + rand(-1, 1) * power * 0.85,
      rand(0.8, 2.6) + Math.abs(dir.y) * sp * 0.5,
      dir.z * sp + rand(-1, 1) * power * 0.85,
    );
    it.rotVel.set(rand(-11, 11), rand(-11, 11), rand(-11, 11));
    it.life = it.settledLife = rand(7, 14);
    it.settled = false;
    if (this.world && this.C) {
      const C = this.C;
      const body = new C.Body({
        mass: 0.03 + size * 3,
        shape: new C.Sphere(Math.max(0.015, size * 0.95)),
        position: new C.Vec3(m.position.x, m.position.y, m.position.z),
        linearDamping: 0.05, angularDamping: 0.35,
        allowSleep: true, sleepSpeedLimit: 0.18, sleepTimeLimit: 0.5,
      });
      body.velocity.set(it.vel.x, it.vel.y, it.vel.z);
      body.angularVelocity.set(it.rotVel.x * 0.4, it.rotVel.y * 0.4, it.rotVel.z * 0.4);
      this.world.addBody(body);
      it.body = body;
    }
    m.visible = true;
    return it;
  }
  burst(p, dir, power = 2.6, count = 8, big = false) {
    for (let i = 0; i < count; i++) this._spawnOne(p, dir, power, null, big);
  }
  organs(p, dir, power = 3.2) {
    this._spawnOne(p, dir, power, 'heart');
    this._spawnOne(p, dir, power * 0.9, 'gut');
    this._spawnOne(p, dir, power * 0.8, 'organ');
    if (Math.random() < 0.5) this._spawnOne(p, dir, power * 0.85, 'gut');
  }
  brain(p, dir) {
    this._spawnOne(p, dir, 2.4, 'brain');
    this.burst(p, dir, 3.2, 7, true);
  }
  limb(p, dir) {
    this._spawnOne(p, dir, 2.6, 'limb', true);
    this.burst(p, dir, 2.4, 6, true);
  }
  // Dedicated grabbable body part: severed limb segment, head, heart, gut…
  // opts: { len, r } for limbs, { alignDir } to orient the part's long axis.
  bodyProp(kind, p, dir, power = 3, opts = {}) {
    const C = this.C, world = this.world;
    const group = new THREE.Group();
    const add = (mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
    };
    let body = null, size = 0.14, mass = 0.3;
    const d = (dir && dir.lengthSq && dir.lengthSq() > 1e-6) ? dir.clone().normalize() : new THREE.Vector3(0, 1, 0);
    if (kind === 'limb') {
      const len = opts.len || 0.42, r = opts.r || 0.05;
      size = Math.max(0.12, len / 2); mass = 0.4 + len * 0.5;
      add(new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.04, len - 2 * r), 3, 10), this.mat.skin));
      add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.98, 10, 8), this.mat.bloodWet), 0, -len / 2, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.32, r * 0.42, 0.07, 8), this.mat.bone), 0.012, -len / 2 - 0.025, 0, 0.3, 0, 0.25);
      add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 10, 8), this.mat.skin), 0, len / 2, 0);
      if (world) body = new C.Body({ mass, shape: new C.Box(new C.Vec3(r * 1.3, len / 2, r * 1.3)), linearDamping: 0.08, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.6 });
    } else if (kind === 'head') {
      size = 0.13; mass = 0.55;
      const skull = add(new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), this.mat.skin));
      skull.scale.set(0.88, 1.03, 0.95);
      const hair = add(new THREE.Mesh(this.geo.hair, this.mat.hairDark), 0, 0.014, -0.008);
      hair.scale.set(0.094, 0.1, 0.092);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.056, 0.07, 10), this.mat.bloodWet), 0, -0.105, 0);
      if (world) body = new C.Body({ mass, shape: new C.Sphere(0.1), linearDamping: 0.08, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.6 });
    } else if (kind === 'heart') {
      size = 0.07; mass = 0.09;
      const hm = add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), this.mat.heart));
      hm.scale.set(0.9, 1.2, 0.9);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.05, 8), this.mat.organ), 0.01, 0.06, 0, 0, 0, -0.3);
      if (world) body = new C.Body({ mass, shape: new C.Sphere(0.055), linearDamping: 0.08, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.6 });
    } else if (kind === 'gut') {
      size = 0.09; mass = 0.14;
      add(new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.03, 7, 14, 4.6), this.mat.gut), 0, 0, 0, 1.1, 0.4, 0.2);
      if (world) body = new C.Body({ mass, shape: new C.Sphere(0.085), linearDamping: 0.08, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.6 });
    } else {
      size = 0.07; mass = 0.12;
      const om = add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), this.mat.organ));
      om.scale.set(1.3, 0.75, 1);
      if (world) body = new C.Body({ mass, shape: new C.Sphere(0.06), linearDamping: 0.08, angularDamping: 0.3, allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.6 });
    }
    const align = (opts.alignDir && opts.alignDir.lengthSq() > 1e-6) ? opts.alignDir.clone().normalize() : d;
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), align);
    group.position.copy(p);
    const vel = new THREE.Vector3(
      d.x * power + rand(-0.7, 0.7),
      rand(1.2, 2.6) + Math.abs(d.y) * power * 0.4,
      d.z * power + rand(-0.7, 0.7));
    if (body) {
      body.position.set(p.x, p.y, p.z);
      const q = group.quaternion;
      body.quaternion.set(q.x, q.y, q.z, q.w);
      body.velocity.set(vel.x, vel.y, vel.z);
      body.angularVelocity.set(rand(-7, 7), rand(-7, 7), rand(-7, 7));
      world.addBody(body);
    }
    this.scene.add(group);
    const prop = {
      group, body, kind, size, life: opts.life || 60,
      vel, rotVel: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), settled: false,
    };
    group.userData.goreProp = prop;
    this.props.push(prop);
    if (this.props.length > 44) this.removeProp(this.props[0]);
    return prop;
  }
  update(dt) {
    if (dt <= 0) return;
    if (this.world) { try { this.world.step(1 / 60, Math.min(dt, 0.06), 3); } catch (e) {} }
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      const m = it.mesh;
      if (it.life <= 0) {
        if (it.body && this.world) { try { this.world.removeBody(it.body); } catch (e) {} it.body = null; }
        m.visible = false; continue;
      }
      if (it.body) {
        const bp = it.body.position, bq = it.body.quaternion;
        m.position.set(bp.x, bp.y, bp.z);
        m.quaternion.set(bq.x, bq.y, bq.z, bq.w);
        if (it.life < 1.2) { // shrink away: drop the invisible collider first
          try { this.world.removeBody(it.body); } catch (e) {}
          it.body = null;
        }
      } else if (!it.settled) {
        it.vel.y -= 9.8 * dt;
        m.position.addScaledVector(it.vel, dt);
        m.rotation.x += it.rotVel.x * dt;
        m.rotation.y += it.rotVel.y * dt;
        m.rotation.z += it.rotVel.z * dt;
        const floorY = Math.max(0.015, it.size * 0.65);
        if (m.position.y < floorY) {
          m.position.y = floorY;
          it.vel.y = Math.abs(it.vel.y) > 0.7 ? -it.vel.y * 0.38 : 0;
          it.vel.x *= 0.55; it.vel.z *= 0.55;
          it.rotVel.multiplyScalar(0.45);
          if (it.vel.length() < 0.4) it.settled = true;
        }
      }
      if (it.life < 1.2) {
        const s = Math.max(0.01, it.life / 1.2);
        m.scale.set(it.size * it.base.x * s, it.size * it.base.y * s, it.size * it.base.z * s);
      }
    }
    for (let i = this.props.length - 1; i >= 0; i--) {
      const pr = this.props[i];
      pr.life -= dt;
      if (pr.life <= 0) { this.removeProp(pr); continue; }
      if (pr.body) {
        const bp = pr.body.position, bq = pr.body.quaternion;
        pr.group.position.set(bp.x, bp.y, bp.z);
        pr.group.quaternion.set(bq.x, bq.y, bq.z, bq.w);
      } else if (!pr.settled) {
        pr.vel.y -= 9.8 * dt;
        pr.group.position.addScaledVector(pr.vel, dt);
        pr.group.rotateX(pr.rotVel.x * dt); pr.group.rotateY(pr.rotVel.y * dt); pr.group.rotateZ(pr.rotVel.z * dt);
        const floorY = Math.max(0.03, pr.size * 0.6);
        if (pr.group.position.y < floorY) {
          pr.group.position.y = floorY;
          pr.vel.y = Math.abs(pr.vel.y) > 0.8 ? -pr.vel.y * 0.35 : 0;
          pr.vel.x *= 0.55; pr.vel.z *= 0.55;
          pr.rotVel.multiplyScalar(0.45);
          if (pr.vel.length() < 0.4) pr.settled = true;
        }
      }
      if (pr.life < 2) pr.group.scale.setScalar(Math.max(0.05, pr.life / 2));
    }
  }
}

// ---------- screen blood overlay ----------
export class ScreenBlood {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.blobs = []; this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    this.cv.width = innerWidth; this.cv.height = innerHeight;
  }
  addBlobs(n = 6, power = 1) {
    const { width: w, height: h } = this.cv;
    for (let i = 0; i < n; i++) {
      const edge = Math.random();
      let x, y;
      if (edge < 0.5) { const a = Math.random() * Math.PI * 2; x = w / 2 + Math.cos(a) * w * rand(0.18, 0.48); y = h / 2 + Math.sin(a) * h * rand(0.18, 0.48); }
      else if (Math.random() < 0.5) { x = rand(0, w); y = Math.random() < 0.5 ? rand(0, h * 0.16) : rand(h * 0.84, h); }
      else { x = Math.random() < 0.5 ? rand(0, w * 0.14) : rand(w * 0.86, w); y = rand(0, h); }
      this.blobs.push({ x, y, r: rand(8, 46) * power, a: rand(0.5, 0.95), life: rand(2.5, 6) });
    }
  }
  update(dt) {
    const g = this.g; g.clearRect(0, 0, this.cv.width, this.cv.height);
    if (!this.blobs.length) return;
    for (let i = this.blobs.length - 1; i >= 0; i--) {
      const b = this.blobs[i]; b.life -= dt;
      if (b.life <= 0) { this.blobs.splice(i, 1); continue; }
      const fade = Math.min(1, b.life / 1.5);
      const grad = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r);
      grad.addColorStop(0, `rgba(130,4,10,${b.a * fade})`);
      grad.addColorStop(0.7, `rgba(110,3,8,${b.a * 0.75 * fade})`);
      grad.addColorStop(1, 'rgba(100,2,7,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
      if (Math.random() < 0.02) { // drip runs
        g.fillStyle = `rgba(120,4,10,${0.5 * fade})`;
        g.fillRect(b.x - 1, b.y, 2, rand(10, 60));
      }
    }
  }
}

// ---------- synthesized SFX ----------
export class Sfx {
  constructor() {
    this.ctx = null; this.master = null; this.muted = false; this.noiseBuf = null;
    this.humNodes = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 8;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1.2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  noise(dur, filterType, freq, gain, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = rand(0.85, 1.15);
    const f = this.ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  shot(kind = 'pistol') {
    if (kind === 'shotgun') {
      this.noise(0.34, 'lowpass', 900, 0.95); this.noise(0.1, 'highpass', 2200, 0.5);
      this.tone(120, 0.22, 'sine', 0.7, 40);
    } else if (kind === 'rifle') {
      this.noise(0.2, 'lowpass', 1500, 0.8); this.noise(0.06, 'highpass', 3000, 0.45);
      this.tone(150, 0.12, 'sine', 0.55, 55); this.noise(0.05, 'bandpass', 900, 0.4, 0.02);
    } else if (kind === 'smg') {
      this.noise(0.13, 'lowpass', 1900, 0.65); this.noise(0.05, 'highpass', 3200, 0.35);
      this.tone(170, 0.08, 'sine', 0.4, 70);
    } else {
      this.noise(0.16, 'lowpass', 1700, 0.75); this.noise(0.05, 'highpass', 2800, 0.4);
      this.tone(160, 0.1, 'sine', 0.5, 60);
    }
  }
  dryFire() { this.tone(2200, 0.04, 'square', 0.12); this.noise(0.04, 'highpass', 4000, 0.15); }
  reload() { this.noise(0.07, 'bandpass', 1200, 0.3); this.noise(0.06, 'bandpass', 700, 0.35, 0.16); this.noise(0.08, 'bandpass', 1600, 0.4, 0.38); }
  swing() { this.noise(0.16, 'bandpass', rand(500, 900), 0.32); }
  sawBuzz() { this.noise(0.12, 'bandpass', rand(1700, 2500), 0.15); this.tone(rand(115, 155), 0.1, 'sawtooth', 0.09, 85); }
  thwack(hard = 1) {
    this.tone(rand(120, 170), 0.14, 'sine', 0.6 * hard, 45);
    this.noise(0.12, 'lowpass', 700, 0.5 * hard);
  }
  splatHit() { this.noise(0.18, 'lowpass', 500, 0.6); this.tone(90, 0.16, 'sine', 0.5, 35); }
  explosion() {
    this.noise(0.9, 'lowpass', 500, 1.4); this.noise(0.5, 'lowpass', 1600, 0.9);
    this.tone(70, 0.8, 'sine', 1.1, 24); this.noise(0.25, 'highpass', 2500, 0.4);
  }
  hurt() { this.tone(rand(180, 240), 0.12, 'sawtooth', 0.22, 110); this.noise(0.1, 'lowpass', 800, 0.3); }
  inject() { this.noise(0.06, 'highpass', 3500, 0.25); this.tone(880, 0.09, 'sine', 0.16, 1320, 0.07); this.tone(1320, 0.14, 'sine', 0.14, 1760, 0.16); }
  portalSpawn() { this.tone(240, 0.35, 'sawtooth', 0.28, 980); this.noise(0.25, 'bandpass', 1400, 0.3); }
  zapDelete() { this.tone(1400, 0.3, 'sawtooth', 0.3, 90); this.noise(0.2, 'highpass', 2000, 0.3); }
  click() { this.tone(900, 0.05, 'square', 0.12); }
  heartbeat() { this.tone(55, 0.12, 'sine', 0.8); this.tone(48, 0.1, 'sine', 0.55, null, 0.18); }
  step() { this.noise(0.07, 'lowpass', rand(300, 500), 0.12); }
  grabStart() { this.tone(160, 0.2, 'sawtooth', 0.22, 420); }
  grabRelease() { this.tone(420, 0.16, 'sawtooth', 0.18, 150); }
  setHum(on) {
    if (!this.ctx) return;
    if (on && !this.humNodes) {
      const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 58;
      const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 116;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const g = this.ctx.createGain(); g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(this.muted ? 0 : 0.09, this.ctx.currentTime + 0.12);
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 7;
      const lg = this.ctx.createGain(); lg.gain.value = 90;
      lfo.connect(lg); lg.connect(f.frequency);
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
      o1.start(); o2.start(); lfo.start();
      this.humNodes = { o1, o2, g, lfo };
    } else if (!on && this.humNodes) {
      const h = this.humNodes; this.humNodes = null;
      h.g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.1);
      setTimeout(() => { try { h.o1.stop(); h.o2.stop(); h.lfo.stop(); } catch (e) {} }, 200);
    }
  }
}
