#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const emuDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(emuDir, "..");
const libDir = join(root, "PIBSlibs", "PIBShums");

const FILES = [
  "core/math.js",
  "engine/runtime.js",
  "state/state.js",
  "state/labels.js",
  "morphs/morphs.js",
  "pack/pack.js",
  "pack/textures.js",
  "shaders/shaders.js",
  "physics/spring.js",
  "physics/ragdoll.js",
  "body/character.js",
  "animation/mocap.js",
  "library/humanLibrary.js"
];

const EXPORTS = [
  "ASSET_BASES",
  "DEFAULT_LIMBS",
  "DEFAULT_SKIN",
  "defaultState",
  "mergeState",
  "RACES",
  "BUILDS",
  "makeState",
  "RU",
  "partTexture",
  "FIT_LOOSE",
  "HumanLibrary",
  "Character",
  "Ragdoll",
  "ANIM_CDN",
  "loadMocap"
];

const seenConst = new Set();
const chunks = ["import * as THREE from 'three';", ""];

for (const file of FILES) {
  const text = readFileSync(join(libDir, file), "utf8");
  const kept = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("import ")) continue;
    if (line.startsWith("export {")) continue;
    const constMatch = line.match(/^export const ([A-Za-z_$][\w$]*)\s*=/);
    if (constMatch && ["V3", "QT", "V4", "AX", "AY"].includes(constMatch[1])) {
      if (seenConst.has(constMatch[1])) continue;
      seenConst.add(constMatch[1]);
    }
    kept.push(line.replace(/^export\s+(?=(?:const|class|function|async function|let|var)\s)/, ""));
  }
  chunks.push(kept.join("\n").trim());
}

chunks.push("export { " + EXPORTS.join(", ") + " };");

const outPath = join(libDir, "human-library.js");
writeFileSync(outPath, chunks.join("\n\n") + "\n", "utf8");
console.log("Built PIBSlibs/PIBShums/human-library.js from " + FILES.length + " modules.");
