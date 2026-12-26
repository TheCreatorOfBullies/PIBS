import { clamp } from '../core/math.js';

export const DEFAULT_LIMBS = { head: 1, neckLen: 1, neckThick: 1, shoulderW: 1, armLen: 1, armThick: 1, hand: 1, thighThick: 1, calfThick: 1, legLen: 1, foot: 1, footW: 1 };
export const DEFAULT_SKIN = { freckles: 0, frecklesTone: '#9a5a36', blushCheeks: 0, blushNose: 0, blushBody: 0, blushColor: '#e0606a', sweat: 0, stubble: 0, bodyHair: 0, hairTone: '#2a1c14', lips: 0, lipColor: '#b0384a', eyeshadow: 0, eyeshadowColor: '#7a4a6a', moles: 0, tan: 0, veins: 0, scars: 0 };
export function defaultState() {
  return {
    presetId: null, sex: 'm', race: 'european', build: 'slim', gender: 1, age: 0.12, muscle: 0.5, weight: 0.5, height: 0.5, proportions: 0.5, cupSize: 0.5, firmness: 0.5,
    african: 0.02, asian: 0.04, caucasian: 0.94, detail: {}, tone: 'light', skinBright: 1,
    eyes: 'brownlight', eyebrows: 'eyebrow001', eyebrowColor: '#3a2a1c', eyelashes: 'eyelashes01',
    hair: null, hairColor: '#3d2618',
    clothes: { outfit: null, shoes: null, hat: null, headwear: null }, garmentColors: {},
    wear: { uw: null, legwear: null, top: null, bottom: null, gloves: null, glasses: null, beard: null, nails: null, toenails: null, hat2: null, shoes2: null }, wearColor: {},
    skin: { ...DEFAULT_SKIN }, tattoos: [], moleList: [], piercings: [], jewelry: [], nailColor: '#b0203a', toeColor: '#b0203a',
    limbs: { ...DEFAULT_LIMBS }, phys: { hair: 1, cloth: 1, body: 1, wind: 0 }
  };
}
export function mergeState(base, ...parts) {
  const out = JSON.parse(JSON.stringify(base));
  for (const p of parts) {
    if (!p) continue;
    for (const k of Object.keys(p)) {
      if (['detail', 'limbs', 'clothes', 'wear', 'phys', 'garmentColors', 'skin', 'wearColor'].includes(k)) out[k] = { ...out[k], ...p[k] };
      else out[k] = JSON.parse(JSON.stringify(p[k]));
    }
  }
  return out;
}
export const RACES = {
  european: { label: 'Европейская', african: .02, asian: .04, caucasian: .94, tone: 'light', eyes: 'lightblue', hair: '#6b4428', brow: '#4a3020', detail: { noseLength: .1, cheekBones: .1 } },
  african: { label: 'Африканская', african: .94, asian: .02, caucasian: .04, tone: 'deep', eyes: 'brown', hair: '#0f0b09', brow: '#0f0b09', detail: { noseWidth: .35, noseFlare: .25, lowerLip: .4, upperLip: .3, cheekVolume: .2, headRound: .2 } },
  asian: { label: 'Азиатская', african: .02, asian: .94, caucasian: .04, tone: 'beige', eyes: 'brown', hair: '#0f0b09', brow: '#0f0b09', detail: { eyeTilt: .3, eyeFold: .4, noseBridge: -.25, cheekBones: .35, headRound: .4, noseWidth: -.1, chinWidth: -.1 } },
  latino: { label: 'Латиноамериканская', african: .26, asian: .14, caucasian: .6, tone: 'tan', eyes: 'brown', hair: '#1a1210', brow: '#1a1210', detail: { noseWidth: .1, lowerLip: .2, cheekBones: .15 } },
  mideast: { label: 'Ближневосточная', african: .12, asian: .08, caucasian: .8, tone: 'olive', eyes: 'brownlight', hair: '#17100c', brow: '#17100c', detail: { noseLength: .3, noseHump: .25, browDepth: .3, eyeSize: .15 } }
};
export const BUILDS = {
  thin: { label: 'Худое', weight: .2, muscle: .35 },
  slim: { label: 'Стройное', weight: .38, muscle: .48 },
  athletic: { label: 'Атлетичное', weight: .46, muscle: .85 },
  full: { label: 'Полное', weight: .86, muscle: .45 }
};
export function makeState(sex = 'm', race = 'european', build = 'slim', keep = null) {
  const R = RACES[race], B = BUILDS[build], f = sex === 'f';
  const st = mergeState(defaultState(), {
    sex, race, build, gender: f ? 0 : 1, age: f ? 0.08 : 0.11, weight: B.weight, muscle: f ? Math.min(.8, B.muscle * .85 + .02) : B.muscle,
    height: f ? .5 : .62, proportions: f ? .78 : .6, cupSize: f ? clamp(.52 + B.weight * .35, .45, .85) : .5, firmness: f ? .72 : .5,
    african: R.african, asian: R.asian, caucasian: R.caucasian, tone: R.tone, eyes: R.eyes, hairColor: R.hair, eyebrowColor: R.brow,
    eyebrows: f ? 'eyebrow003' : 'eyebrow001', eyelashes: f ? 'eyelashes02' : 'eyelashes01',
    detail: Object.assign({}, R.detail, f
      ? { waist: -.38, hips: .35, buttocks: .3, shoulders: -.3, eyeSize: .3, lowerLip: (R.detail.lowerLip || 0) + .3, upperLip: (R.detail.upperLip || 0) + .22, cheekBones: (R.detail.cheekBones || 0) + .2, jaw: -.3, chinWidth: -.25, noseLength: (R.detail.noseLength || 0) - .15, browHeight: .12, cupSizeBoost: 0, glutes: .25, bustProj: .25 }
      : { shoulders: .25, vShape: .22, jaw: .25, neckWidth: .22, chest: .1, browDepth: (R.detail.browDepth || 0) + .2, chinProminence: .15 }),
    limbs: f ? { legLen: 1.03, neckLen: 1.05, neckThick: .92, shoulderW: .95, hand: .95, foot: .94 } : {},
    skin: f ? { lips: .0 } : { bodyHair: 0, stubble: .0 }
  });
  if (build === 'athletic') { st.detail.abs6 = .85; st.detail.biceps = .5; st.detail.pecs = f ? .0 : .5; st.detail.quads = .5; st.detail.calves = .4; st.detail.deltoids = .4; if (f) { st.detail.glutes = .5; st.detail.abs6 = .5; } }
  if (build === 'full') { st.detail.belly = f ? .25 : .45; if (!f) st.detail.chest = .2; }
  st.wear.uw = f ? 'uw_classic' : 'uw_trunks1';
  st.piercings = []; st.jewelry = [];
  if (keep) { for (const k of ['hair', 'hairColor', 'clothes', 'wear', 'garmentColors', 'wearColor', 'tattoos', 'piercings', 'jewelry', 'nailColor', 'toeColor']) if (keep[k] !== undefined) st[k] = JSON.parse(JSON.stringify(keep[k])); if (keep.wear && sex !== keep.sex) { st.wear = { ...st.wear, uw: st.wear.uw }; } }
  return st;
}
