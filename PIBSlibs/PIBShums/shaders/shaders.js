export const GLSL_DECL = `
uniform float uTime; uniform vec3 uHeadC; uniform vec3 uHipC; uniform vec3 uHairLag; uniform vec3 uClothLag; uniform vec3 uWind;
uniform vec3 uBustL; uniform vec3 uBustR; uniform vec3 uBustOff; uniform vec3 uBellyC; uniform vec3 uBellyOff;
uniform vec3 uGluteL; uniform vec3 uGluteR; uniform vec3 uGluteOff; uniform vec4 uMuscle[6]; uniform vec3 uStr; uniform float uFlare;
uniform float uKind; uniform float uLoose; uniform vec4 uPull[4]; uniform vec3 uPullV[4];
varying vec3 vHvPos;
`;
export const GLSL_BODY = `
{
  vec3 hp = transformed; vec3 hd = vec3(0.0);
  if (uKind < 0.5 || (uKind > 1.5 && uKind < 2.5)) {
    float bl = exp(-dot(hp-uBustL,hp-uBustL)/0.0121) + exp(-dot(hp-uBustR,hp-uBustR)/0.0121);
    hd += uBustOff * bl;
    hd += uBellyOff * exp(-dot(hp-uBellyC,hp-uBellyC)/0.02);
    hd += uGluteOff * (exp(-dot(hp-uGluteL,hp-uGluteL)/0.0144) + exp(-dot(hp-uGluteR,hp-uGluteR)/0.0144));
    for (int i = 0; i < 6; i++) { float mw = uMuscle[i].w; if (mw > 0.0001) { vec3 mc = uMuscle[i].xyz; hd += objectNormal * mw * exp(-dot(hp-mc,hp-mc)/0.0072); } }
  }
  if (uKind > 0.5 && uKind < 1.5) {
    float hw = smoothstep(0.075, 0.30, length(hp - uHeadC));
    hw *= 0.55 + 0.45 * smoothstep(-0.05, 0.35, uHeadC.y - hp.y);
    float ph = uTime*2.0 + hp.y*18.0 + hp.x*11.0;
    hd += (uHairLag + vec3(sin(ph),0.0,cos(ph*0.8))*0.0022 + uWind*(0.02+0.03*sin(uTime*1.3+hp.y*8.0))) * hw * uStr.x;
  }
  if (uKind > 1.5 && uKind < 2.5 && uLoose > 0.001) {
    float cw = smoothstep(0.02, 0.6, uHipC.y - hp.y) * uLoose * uStr.y;
    float pc = uTime*1.6 + hp.y*9.0 + hp.x*7.0 + hp.z*5.0;
    vec2 rad = hp.xz - uHipC.xz; float rl = length(rad) + 1e-4;
    hd += uClothLag * cw + vec3(sin(pc),0.0,cos(pc*1.1))*0.004*cw + uWind*0.035*cw;
    hd.xz += (rad/rl) * uFlare * cw * smoothstep(0.0, 0.6, uHipC.y - hp.y);
  }
  for (int k = 0; k < 4; k++) { vec4 pp = uPull[k]; if (pp.w > 0.0) { vec3 dd = transformed - pp.xyz; hd += uPullV[k] * exp(-dot(dd,dd)/(pp.w*pp.w)); } }
  transformed += hd;
  vHvPos = transformed;
}
`;
export const FRAG_DECL = `uniform sampler2D uOver; uniform sampler2D uSweat; uniform vec4 uHitP[4]; varying vec3 vHvPos;\n`;
export const FRAG_MAP = `
#ifdef USE_MAP
{ vec4 ov = texture2D(uOver, vMapUv); diffuseColor.rgb = diffuseColor.rgb * (1.0 - ov.a) + ov.rgb;
  for (int k = 0; k < 4; k++) { vec4 hp = uHitP[k]; if (hp.w > 0.001) { float d = distance(vHvPos, hp.xyz); float w = clamp(exp(-d*d/0.0022) * hp.w, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.2, 0.42, 0.38) + vec3(0.07, 0.0, 0.0), w); } } }
#endif
`;
export const FRAG_ROUGH = `
#ifdef USE_MAP
roughnessFactor = mix(roughnessFactor, 0.08, texture2D(uSweat, vMapUv).r);
#endif
`;
