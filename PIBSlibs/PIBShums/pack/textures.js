import * as THREE from 'three';

const texCache = new Map();
export function partTexture(p, anis) {
  if (!p.tex) return null;
  if (texCache.has(p.name)) return texCache.get(p.name);
  const img = new Image(); img.src = p.tex;
  const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anis || 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  img.onload = () => { t.needsUpdate = true; };
  texCache.set(p.name, t); return t;
}
export const FIT_LOOSE = { tight: 0.0, loose1: 0.18, loose2: 0.45, loose3: 1.0 };
