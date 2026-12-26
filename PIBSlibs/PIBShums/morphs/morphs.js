import { clamp, sstep } from '../core/math.js';
import { RU } from '../state/labels.js';

export function installMorphs(engine, pkg) {
  const g = pkg.manifest.vertexCount, B = pkg.base;
  const P = i => [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]];
  const reg = (name, fn, mul = 1) => {
    const idx = [], d = []; let mx = 0;
    for (let i = 0; i < g; i++) {
      const r = fn(B[i * 3], B[i * 3 + 1], B[i * 3 + 2], i); if (!r) continue;
      const dx = r[0] * mul, dy = r[1] * mul, dz = r[2] * mul;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 2e-5) continue;
      idx.push(i); d.push(dx, dy, dz); mx = Math.max(mx, Math.abs(dx), Math.abs(dy), Math.abs(dz));
    }
    const sc = (mx || 1e-4) / 32000, dd = new Int16Array(d.length); for (let k = 0; k < d.length; k++) dd[k] = Math.round(d[k] / sc);
    pkg.morphs.set(name, { idx: Uint16Array.from(idx), d: dd, scale: sc });
  };
  const sl = (id, group, fn, neg = true, label) => {
    reg('x/' + id, fn, 1); if (neg) reg('x/' + id + '-', fn, -0.55);
    engine.DETAIL_SLIDERS.push({ id, label: label || RU[id] || id, group, neg: neg ? ['x/' + id + '-'] : [], pos: ['x/' + id] });
  };
  const bones = {}; pkg.manifest.bones.forEach(b => { const av = a => { const r = [0, 0, 0]; a.forEach(i => { r[0] += B[i * 3]; r[1] += B[i * 3 + 1]; r[2] += B[i * 3 + 2]; }); return r.map(x => x / a.length); }; bones[b.name.replace(/^mixamorig:/, '')] = { h: av(b.head), t: av(b.tail) }; });
  
  const limb = (name, pref, t0, t1, rad, amp, power = 1.2) => {
    const segs = ['Left' + name, 'Right' + name].map(n => bones[n]);
    return (x, y, z) => {
      for (const sg of segs) {
        if (!sg) continue;
        const A = sg.h, Bq = sg.t, ab = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
        const t = ((x - A[0]) * ab[0] + (y - A[1]) * ab[1] + (z - A[2]) * ab[2]) / L2;
        if (t < t0 - .05 || t > t1 + .05) continue;
        const cx = A[0] + ab[0] * t, cy = A[1] + ab[1] * t, cz = A[2] + ab[2] * t;
        let dx = x - cx, dy = y - cy, dz = z - cz; const r = Math.hypot(dx, dy, dz); if (r > rad || r < 1e-5) continue;
        dx /= r; dy /= r; dz /= r;
        const pw = Math.max(0, dx * pref[0] * (x > 0 ? 1 : -1) + dy * pref[1] + dz * pref[2]); if (pw <= 0) continue;
        const prof = Math.sin(Math.PI * clamp((t - t0) / (t1 - t0), 0, 1)) ** 0.8;
        const f = Math.pow(pw, power) * prof * (1 - sstep(rad * .6, rad, r)) * amp;
        return [dx * f, dy * f, dz * f];
      }
      return null;
    };
  };
  const blob = (cx, cy, cz, rx, ry, rz, dir, amp, mirror = true) => (x, y, z) => {
    let best = null;
    for (const s of mirror ? [1, -1] : [1]) {
      const px = (x - cx * s) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, q = px * px + py * py + pz * pz; if (q > 4) continue;
      const w = Math.exp(-q * 1.6) * amp; const dd = [dir[0] * s, dir[1], dir[2]];
      best = [(best ? best[0] : 0) + dd[0] * w, (best ? best[1] : 0) + dd[1] * w, (best ? best[2] : 0) + dd[2] * w];
    }
    return best;
  };
  
  sl('biceps', 'arms', limb('Arm', [0, .35, 1], .1, .85, .085, .0125));
  sl('triceps', 'arms', limb('Arm', [0, .25, -1], .1, .85, .085, .011));
  sl('deltoids', 'arms', blob(.2, 1.345, .025, .05, .045, .055, [.5, .55, .1], .014));
  sl('forearms', 'arms', limb('ForeArm', [0, .6, .7], .08, .75, .07, .009));
  sl('quads', 'legs', limb('UpLeg', [0, 0, 1], .08, .92, .13, .016, 1.1));
  sl('hams', 'legs', limb('UpLeg', [0, 0, -1], .08, .92, .13, .013, 1.1));
  sl('calves', 'legs', limb('Leg', [0, 0, -1], .06, .75, .09, .016));
  sl('glutes', 'torso', blob(.085, .915, -.085, .085, .075, .07, [0, .25, -1], .022));
  
  sl('pecs', 'chest', blob(.075, 1.3, .12, .075, .06, .05, [0, .1, 1], .016));
  sl('lats', 'torso', blob(.13, 1.2, -.07, .06, .1, .06, [.55, 0, -.6], .014));
  sl('traps', 'torso', blob(.06, 1.4, -.03, .08, .045, .06, [0, .5, -.2], .014));
  sl('serratus', 'torso', blob(.125, 1.19, .05, .035, .075, .045, [.75, 0, .5], .008));
  sl('vcut', 'torso', blob(.085, .985, .1, .028, .05, .04, [0, .1, 1], -.007));
  
  sl('bustProj', 'chest', blob(.085, 1.27, .125, .075, .07, .06, [0, 0, 1], .022));
  sl('bustUpper', 'chest', blob(.085, 1.32, .12, .075, .045, .06, [0, .25, 1], .014));
  sl('bustLow', 'chest', blob(.085, 1.215, .125, .075, .04, .055, [0, -.2, 1], .013));
  sl('bustSide', 'chest', blob(.085, 1.27, .1, .07, .07, .06, [1, 0, .15], .018));
  
  const absFn = (rows, hw, hh, gapx) => (x, y, z) => {
    const ax = Math.abs(x); if (ax > .105 || z < .06 || y < .86 || y > 1.27) return null;
    let f = 0;
    for (const r of rows) {
      const px = (ax - gapx) / hw, py = (y - r) / hh; const q = Math.pow(Math.abs(px), 3) + Math.pow(Math.abs(py), 3);
      if (q < 1.25) f = Math.max(f, Math.pow(Math.max(0, 1 - q / 1.25), 0.7));
    }
    f *= sstep(1.27, 1.17, y + 0.0) * 1 + (y < 1.17 ? 0 : 0);
    f *= 1 - sstep(.07, .1, ax) * .6;
    return f > 1e-3 ? [0, 0, f * .0105] : null;
  };
  const N0 = 1.02;
  sl('abs4', 'torso', absFn([N0 + .075, N0 + .015, N0 - .045], .031, .026, .033), false);
  sl('abs6', 'torso', absFn([N0 + .135, N0 + .075, N0 + .015, N0 - .05], .031, .026, .033), false);
  sl('abs8', 'torso', absFn([N0 + .195, N0 + .135, N0 + .075, N0 + .015, N0 - .05], .03, .024, .033), false);
  
  const NV = [0, N0 + .003, .139];
  const nv = (sx, sy, depth) => (x, y, z) => { const dx = (x - NV[0]) / sx, dy = (y - NV[1]) / sy; if (z < .09) return null; const q = dx * dx + dy * dy; if (q > 6) return null; return [0, 0, depth * Math.exp(-q * 1.3)]; };
  sl('nvDepth', 'navel', nv(.011, .011, -.0075), false);
  sl('nvWide', 'navel', nv(.02, .0065, -.0065), false);
  sl('nvTall', 'navel', nv(.0065, .021, -.0065), false);
  sl('nvOut', 'navel', nv(.0085, .0085, .009), false);
  sl('nvRing', 'navel', (x, y, z) => { const dx = x - NV[0], dy = y - NV[1]; if (z < .09) return null; const r = Math.hypot(dx, dy); if (r > .035) return null; const ring = Math.exp(-Math.pow((r - .016) / .006, 2)) * .0042; const dip = -Math.exp(-Math.pow(r / .008, 2)) * .003; return [0, 0, ring + dip]; }, false);
  return pkg;
}
