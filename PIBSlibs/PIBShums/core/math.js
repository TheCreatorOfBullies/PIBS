import * as THREE from 'three';

export const V3 = THREE.Vector3, QT = THREE.Quaternion, V4 = THREE.Vector4;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0);
