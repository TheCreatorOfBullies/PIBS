import { ASSET_BASES } from "./engine/runtime.js";
import { DEFAULT_LIMBS, DEFAULT_SKIN, defaultState, mergeState, RACES, BUILDS, makeState } from "./state/state.js";
import { RU } from "./state/labels.js";
import { partTexture, FIT_LOOSE } from "./pack/textures.js";
import { HumanLibrary } from "./library/humanLibrary.js";
import { Character } from "./body/character.js";
import { Ragdoll } from "./physics/ragdoll.js";
import { ANIM_CDN, loadMocap } from "./animation/mocap.js";

export { ASSET_BASES, DEFAULT_LIMBS, DEFAULT_SKIN, defaultState, mergeState, RACES, BUILDS, makeState, RU, partTexture, FIT_LOOSE, HumanLibrary, Character, Ragdoll, ANIM_CDN, loadMocap };

export const PIBShums = { ASSET_BASES, DEFAULT_LIMBS, DEFAULT_SKIN, defaultState, mergeState, RACES, BUILDS, makeState, RU, partTexture, FIT_LOOSE, HumanLibrary, Character, Ragdoll, ANIM_CDN, loadMocap };
