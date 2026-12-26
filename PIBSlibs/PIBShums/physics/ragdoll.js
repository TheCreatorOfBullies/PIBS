import { V3, QT } from '../core/math.js';
import { Character } from '../body/character.js';

export class Ragdoll {
  constructor(ch) { this.ch = ch; this.active = false; this.bodies = []; this.cons = []; this.rel = []; this.off = []; this.calmT = 0; }
  static ensureWorld() {
    const C = Character.CANNON; if (!C) return null; if (Character._world) return Character._world;
    const w = new C.World({ gravity: new C.Vec3(0, -9.82, 0) }); w.solver.iterations = 30; w.defaultContactMaterial.friction = .7; w.defaultContactMaterial.restitution = .02; w.defaultContactMaterial.contactEquationStiffness = 1e6; w.defaultContactMaterial.contactEquationRelaxation = 3; w.allowSleep = false;
    const ground = new C.Body({ mass: 0, shape: new C.Plane(), collisionFilterGroup: 1, collisionFilterMask: -1 }); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); w.addBody(ground);
    return (Character._world = w);
  }
  start(impulse) {
    const C = Character.CANNON, ch = this.ch, w = Ragdoll.ensureWorld(), s = ch.s, idx = ch.idx; this.w = w; ch.group.updateMatrixWorld(true);
    const grp = Ragdoll.nextGroup = ((Ragdoll.nextGroup || 1) % 28) + 2, bit = 1 << grp;
    const seg = [ 
      ['Hips', 'Spine1', .15, .1, 12, null], ['Spine1', 'Neck', .15, .1, 16, 'Hips', .55, .4], ['Head', null, .075, .09, 5, 'Spine1', .7, .55],
      ['LeftArm', 'LeftForeArm', .04, .04, 2, 'Spine1', 1.15, .55], ['LeftForeArm', 'LeftHand', .033, .033, 1.4, 'LeftArm', 1.3, .45], ['RightArm', 'RightForeArm', .04, .04, 2, 'Spine1', 1.15, .55], ['RightForeArm', 'RightHand', .033, .033, 1.4, 'RightArm', 1.3, .45],
      ['LeftUpLeg', 'LeftLeg', .075, .075, 7, 'Hips', 1.1, .45], ['LeftLeg', 'LeftFoot', .05, .05, 4, 'LeftUpLeg', 1.35, .3], ['LeftFoot', 'LeftToeBase', .04, .035, 1, 'LeftLeg', .5, .3],
      ['RightUpLeg', 'RightLeg', .075, .075, 7, 'Hips', 1.1, .45], ['RightLeg', 'RightFoot', .05, .05, 4, 'RightUpLeg', 1.35, .3], ['RightFoot', 'RightToeBase', .04, .035, 1, 'RightLeg', .5, .3]];
    const map = {}; const tmp = new V3(), tmp2 = new V3(), bq = new QT();
    for (const [key, child, hx, hz, mass, parent, cone, twist] of seg) {
      const bi = idx[key], b = ch.bones[bi]; const p0 = b.getWorldPosition(new V3()); let p1;
      if (child) p1 = ch.bones[idx[child]].getWorldPosition(new V3()); else p1 = p0.clone().add(new V3(0, 0.2 * s, 0).applyQuaternion(b.getWorldQuaternion(new QT())));
      const len = Math.max(0.05, p0.distanceTo(p1)), mid = p0.clone().add(p1).multiplyScalar(.5), q = b.getWorldQuaternion(new QT());
      if (key === 'Hips') {   }
      const body = new C.Body({ mass, position: new C.Vec3(mid.x, mid.y, mid.z), quaternion: new C.Quaternion(q.x, q.y, q.z, q.w), linearDamping: .25, angularDamping: .55, collisionFilterGroup: bit, collisionFilterMask: -1 });
      body.addShape(new C.Box(new C.Vec3(hx * s * .8, len / 2 * .88, hz * s * .8)));
      w.addBody(body); map[key] = { body, key, bi, p0, p1, len, parent, cone, twist, mid, q };
      this.bodies.push(map[key]);
      
      const bw = b.getWorldPosition(new V3()), bqW = b.getWorldQuaternion(new QT()); map[key].relQ = q.clone().invert().multiply(bqW); map[key].boneOff = bw.clone().sub(mid).applyQuaternion(q.clone().invert());
    }
    for (const b of this.bodies) {
      if (!b.parent) continue; const P = map[b.parent], J = b.p0, bp = b.body, pp = P.body;
      const jv = new C.Vec3(J.x, J.y, J.z), pa = pp.pointToLocalFrame(jv, new C.Vec3()), pb = bp.pointToLocalFrame(jv, new C.Vec3());
      const axW = new V3(0, 1, 0).applyQuaternion(b.q), ax = pp.vectorToLocalFrame(new C.Vec3(axW.x, axW.y, axW.z), new C.Vec3());
      const con = new C.ConeTwistConstraint(pp, bp, { pivotA: pa, pivotB: pb, axisA: ax, axisB: new C.Vec3(0, 1, 0), angle: b.cone, twistAngle: b.twist, maxForce: 1e4 }); con.collideConnected = true;
      w.addConstraint(con); this.cons.push(con);
    }
    this.map = map; this.active = true; ch.rag = this; this.calmT = 0; try { ch._capsuleRemove && ch._capsuleRemove(); } catch (e) {}
    const pel = map.Hips.body, v0 = ch.clip ? 0 : 0; const k = impulse || new V3(); for (const b of this.bodies) { b.body.velocity.set(k.x * .5, Math.min(.4, k.y * .5 + .05), k.z * .5); b.body.angularVelocity.set(0, 0, 0); }
    ch.fallDir = impulse;
  }
  push(pt, dir, force) { const b = this.nearest(pt); if (!b) return; b.body.applyImpulse(new Character.CANNON.Vec3(dir.x * 4.5 * force, dir.y * 4.5 * force + .6, dir.z * 4.5 * force), new Character.CANNON.Vec3(pt.x - b.body.position.x, pt.y - b.body.position.y, pt.z - b.body.position.z)); }
  nearest(pt) { let bd = 1e9, bb = null; for (const b of this.bodies) { const d = b.body.position.distanceTo(new Character.CANNON.Vec3(pt.x, pt.y, pt.z)); if (d < bd) { bd = d; bb = b; } } return bb; }
  step(dt) { if (!this.w) return; const fid = Character.frameId; if (fid !== undefined && Ragdoll._stepped === fid) return; Ragdoll._stepped = fid; this.w.step(1 / 60, dt, 4); }
  calm(dt) { let v = 0; for (const b of this.bodies) v += b.body.velocity.length() + b.body.angularVelocity.length() * .3; if (v / this.bodies.length < .25) this.calmT += dt; else this.calmT = 0; return this.calmT; }
  apply() {
    const ch = this.ch, gqi = ch.group.quaternion.clone().invert(); const qw = new QT();
    ch.hasFull.fill(0);
    for (const b of this.bodies) {
      const q = b.body.quaternion; qw.set(q.x, q.y, q.z, q.w).multiply(b.relQ); 
      const ql = gqi.clone().multiply(qw), i = b.bi; ch.fullQ[i].copy(ql).multiply(ch.Wr[i].clone().invert()); ch.hasFull[i] = 1;
    }
    const H = this.map.Hips, hq = new QT(H.body.quaternion.x, H.body.quaternion.y, H.body.quaternion.z, H.body.quaternion.w);
    const pos = new V3(H.body.position.x, H.body.position.y, H.body.position.z).add(H.boneOff.clone().applyQuaternion(hq));
    const loc = ch.group.worldToLocal(pos); ch.hipsOff.copy(loc).sub(ch.rpos[ch.idx.Hips]); ch.lift = 0;
  }
  stop() { if (!this.w) return; for (const c of this.cons) this.w.removeConstraint(c); for (const b of this.bodies) this.w.removeBody(b.body); this.cons = []; this.bodies = []; this.active = false; this.ch.rag = null; try { if (this.ch._capEver) this.ch._capsuleEnsure(); } catch (e) {} }
}
