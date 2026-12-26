export const IMP = s => import(s);
const ESM = 'https://esm.sh/humanforge@0.9.0/X-ZXRocmVl/es2022/';
export const ASSET_BASES = [
  'https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@v0.9.0/assets/human',
  'https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@v0.5.0/assets/human',
  'https://raw.githubusercontent.com/abdulrehman043/humanforge/v0.9.0/assets/human'
];

export async function loadEngine() {
  try {
    const [rt, sl, cat] = await Promise.all([IMP(ESM + 'src/human/runtime.ts.mjs'), IMP(ESM + 'src/human/sliders.ts.mjs'), IMP(ESM + 'src/human/catalog.ts.mjs')]);
    return { ...rt, ...sl, ...cat };
  } catch (e) { console.warn('direct import failed', e); return await IMP('https://esm.sh/humanforge@0.9.0/human?external=three'); }
}
export async function pickBase(bases, onStatus) {
  const errs = [];
  for (const b of bases) {
    try { onStatus && onStatus('Подключение к хранилищу ассетов: ' + b.split('/')[2] + '…'); const r = await fetch(b + '/manifest.json'); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (j.proxies && j.bones) return b; throw new Error('bad manifest'); }
    catch (e) { errs.push(b + ' → ' + e.message); }
  }
  throw new Error('Хранилище ассетов недоступно:\n' + errs.join('\n'));
}
