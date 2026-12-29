// PIBSanmls catalog — species, sections, variants, behaviour profiles.
// Models: Quaternius packs (CC0 1.0) — see LICENSES.md. Every entry ships
// with the author's own animation clips (idle/walk/run/eat/attack/...);
// PIBSanmls never fabricates animation, it only retargets playback speed
// and mixes clips with crossfades.
export const ASSET_BASE = new URL('./assets/', import.meta.url).href;

export const SECTIONS = [
  { id: 'domestic', name: 'Домашние' },
  { id: 'farm', name: 'Ферма' },
  { id: 'wild', name: 'Дикие' },
  { id: 'water', name: 'Водные' },
  { id: 'prehistoric', name: 'Доисторические' }
];

// fit: 'height' normalises bbox height to entry.height; 'length' uses bbox length.
// temperament drives the little brain in animal-library.js:
//   pet (follow humans), docile (calm grazer), prey (flees), curious (approaches),
//   bold (stands ground / charges when poked), predator (hunts, attacks when provoked),
//   fish (pond laps)
export const ANIMALS = [
  { id: 'dog', name: 'Собака', section: 'domestic', temperament: 'pet', height: 0.66, fit: 'height', radius: 0.34,
    gait: { walk: 1.4, run: 6.5 }, variants: [
      { id: 'barry', name: 'Бэрри (реальный пёс)', file: 'animals/BarryDog.glb', height: 0.62, fur: true, furLen: 0.016, clipMap: { look_left: 'look', look_right: 'look' } },
      { id: 'husky', name: 'Хаски', file: 'animals/Husky.glb', height: 0.78 },
      { id: 'shiba', name: 'Сиба-ину', file: 'animals/ShibaInu.glb', height: 0.52 } ] },
  { id: 'cat', name: 'Кошка', section: 'domestic', temperament: 'curious', height: 0.5, fit: 'height', radius: 0.28,
    gait: { walk: 0.38, run: 0.95 }, variants: [
      { id: 'vuena', name: 'Рыжая (Vuena)', file: 'animals/VuenaCat.glb' } ] },
  { id: 'horse', name: 'Лошадь', section: 'domestic', temperament: 'docile', height: 1.95, fit: 'height', radius: 0.58,
    gait: { walk: 1.7, run: 11 }, variants: [
      { id: 'vinish', name: 'Гнедая (vinish)', file: 'animals/VinishHorse.glb', clipMap: { graze: 'eat', rear: 'jump' } },
      { id: 'morph', name: 'Классическая (three.js, галоп)', file: 'animals/HorseMorph.glb', clipMap: { horse_A_: 'run' }, morphGait: true, stride: 4.5, idlePhase: 0.6 } ] },
  { id: 'donkey', name: 'Осёл', section: 'farm', temperament: 'docile', height: 1.3, fit: 'height', radius: 0.44,
    gait: { walk: 1.4, run: 5.0 }, variants: [ { id: 'main', name: 'Осёл', file: 'animals/Donkey.glb' } ] },
  { id: 'cow', name: 'Корова', section: 'farm', temperament: 'docile', height: 1.55, fit: 'height', radius: 0.62,
    gait: { walk: 1.3, run: 4.2 }, variants: [
      { id: 'vinish', name: 'Молочная (vinish)', file: 'animals/VinishCow.glb', clipMap: { graze: 'eat', trot: 'run' } },
      { id: 'main', name: 'Корова', file: 'animals/Cow.glb' } ] },
  { id: 'bull', name: 'Бык', section: 'farm', temperament: 'bold', height: 1.65, fit: 'height', radius: 0.64,
    gait: { walk: 1.3, run: 6.0 }, variants: [ { id: 'main', name: 'Бык', file: 'animals/Bull.glb' } ] },
  { id: 'pig', name: 'Свинья', section: 'farm', temperament: 'curious', height: 0.95, fit: 'height', radius: 0.46,
    gait: { walk: 1.0, run: 3.5 }, variants: [
      { id: 'main', name: 'Обычная', file: 'farm/Pig.gltf' },
      { id: 'boar', name: 'Дикий кабан', file: 'farm/Pig.gltf', tint: 0x8a7a68, lengthMul: 1.15 } ] },
  { id: 'sheep', name: 'Овца', section: 'farm', temperament: 'prey', height: 0.9, fit: 'height', radius: 0.42,
    gait: { walk: 1.0, run: 4.0 }, variants: [
      { id: 'vinish', name: 'Шерстяная (vinish)', file: 'animals/VinishSheep.glb', clipMap: { graze: 'eat', trot: 'run' } },
      { id: 'main', name: 'Овца', file: 'farm/Sheep.gltf' } ] },
  { id: 'alpaca', name: 'Альпака', section: 'farm', temperament: 'docile', height: 1.75, fit: 'height', radius: 0.46,
    gait: { walk: 1.4, run: 6.0 }, variants: [ { id: 'main', name: 'Альпака', file: 'animals/Alpaca.glb' } ] },
  { id: 'deer', name: 'Олень', section: 'wild', temperament: 'prey', height: 1.5, fit: 'height', radius: 0.52,
    gait: { walk: 1.56, run: 5.65 }, variants: [
      { id: 'fantasy', name: 'Олень', file: 'animals/FantasyDeer.glb', fur: true, furLen: 0.018 },
      { id: 'roe', name: 'Косуля (vinish)', file: 'animals/VinishRoeDeer.glb', height: 1.05, clipMap: { graze: 'eat', trot: 'run' } },
      { id: 'reindeer', name: 'Северный олень (vinish)', file: 'animals/VinishReindeer.glb', height: 1.35, clipMap: { graze: 'eat', trot: 'run' } } ] },
  { id: 'wolf', name: 'Волк', section: 'wild', temperament: 'predator', height: 0.85, fit: 'height', radius: 0.44,
    gait: { walk: 1.3, run: 8.5 }, variants: [
      { id: 'vinish', name: 'Серый волк (vinish)', file: 'animals/VinishWolf.glb', clipMap: { bark: 'attack' } },
      { id: 'main', name: 'Волк', file: 'animals/Wolf.glb' } ] },
  { id: 'fox', name: 'Лиса', section: 'wild', temperament: 'curious', height: 0.62, fit: 'height', radius: 0.32,
    gait: { walk: 0.9, run: 3.2 }, variants: [
      { id: 'vinish', name: 'Рыжая (vinish)', file: 'animals/VinishFox.glb', clipMap: { graze: 'eat', trot: 'run' } },
      { id: 'main', name: 'Рыжая (Khronos)', file: 'animals/FoxKhronos.glb' } ] },
  { id: 'moose', name: 'Лось', section: 'wild', temperament: 'prey', height: 1.9, fit: 'height', radius: 0.72,
    gait: { walk: 1.6, run: 7.0 }, variants: [
      { id: 'vinish', name: 'Лось (vinish)', file: 'animals/VinishMoose.glb', clipMap: { graze: 'eat', trot: 'run' } } ] },
  { id: 'bear', name: 'Медведь', section: 'wild', temperament: 'predator', height: 1.15, fit: 'height', radius: 0.55,
    gait: { walk: 1.2, run: 5.5 }, variants: [
      { id: 'vinish', name: 'Гризли (vinish)', file: 'animals/VinishBear.glb', clipMap: { roar: 'attack' } } ] },
  { id: 'owl', name: 'Сова', section: 'wild', temperament: 'curious', height: 0.45, fit: 'height', radius: 0.26,
    gait: { walk: 0.32, run: 0.85 }, variants: [
      { id: 'vuena', name: 'Сова (Vuena)', file: 'animals/VuenaOwl.glb', clipMap: { fly: 'run' }, stride: 0.55 } ] },

  { id: 'clownfish', name: 'Рыба-клоун', section: 'water', temperament: 'fish', height: 0.1, length: 0.22, fit: 'length', radius: 0.16,
    gait: { walk: 0.7, run: 2.0 }, variants: [ { id: 'main', name: 'Клоун-рыба', file: 'fish/Clownfish.glb' } ] },
  { id: 'bluetang', name: 'Голубой хирург', section: 'water', temperament: 'fish', height: 0.12, length: 0.3, fit: 'length', radius: 0.2,
    gait: { walk: 0.8, run: 2.4 }, variants: [ { id: 'main', name: 'Голубой хирург', file: 'fish/BlueTang.glb' } ] },
  { id: 'goldfish', name: 'Золотая рыбка', section: 'water', temperament: 'fish', height: 0.1, length: 0.26, fit: 'length', radius: 0.18,
    gait: { walk: 0.6, run: 1.8 }, variants: [ { id: 'main', name: 'Золотая рыбка', file: 'fish/Goldfish.glb' } ] },
  { id: 'koi', name: 'Карп кои', section: 'water', temperament: 'fish', height: 0.16, length: 0.55, fit: 'length', radius: 0.3,
    gait: { walk: 0.8, run: 2.2 }, variants: [ { id: 'main', name: 'Карп кои', file: 'fish/Koi.glb' } ] },
  { id: 'goblinshark', name: 'Акула-гоблин', section: 'water', temperament: 'fish', height: 0.3, length: 1.15, fit: 'length', radius: 0.55,
    gait: { walk: 1.0, run: 3.0 }, variants: [ { id: 'main', name: 'Акула-гоблин', file: 'fish/GoblinShark.glb' } ] },
  { id: 'anglerfish', name: 'Удильщик', section: 'water', temperament: 'fish', height: 0.28, length: 0.65, fit: 'length', radius: 0.4,
    gait: { walk: 0.7, run: 2.0 }, variants: [ { id: 'main', name: 'Удильщик', file: 'fish/Anglerfish.glb' } ] },

  { id: 'trex', name: 'Тираннозавр', section: 'prehistoric', temperament: 'predator', height: 3.4, fit: 'height', radius: 1.5,
    gait: { walk: 2.0, run: 7.0 }, variants: [ { id: 'main', name: 'Тираннозавр', file: 'dinosaurs/Trex.glb' } ] },
  { id: 'triceratops', name: 'Трицератопс', section: 'prehistoric', temperament: 'bold', height: 2.6, fit: 'height', radius: 1.4,
    gait: { walk: 1.6, run: 4.5 }, variants: [ { id: 'main', name: 'Трицератопс', file: 'dinosaurs/Triceratops.glb' } ] },
  { id: 'stegosaurus', name: 'Стегозавр', section: 'prehistoric', temperament: 'docile', height: 2.6, fit: 'height', radius: 1.3,
    gait: { walk: 1.2, run: 3.0 }, variants: [ { id: 'main', name: 'Стегозавр', file: 'dinosaurs/Stegosaurus.glb' } ] },
  { id: 'apatosaurus', name: 'Апатозавр', section: 'prehistoric', temperament: 'docile', height: 4.4, fit: 'height', radius: 2.0,
    gait: { walk: 1.5, run: 4.0 }, variants: [ { id: 'main', name: 'Апатозавр', file: 'dinosaurs/Apatosaurus.glb' } ] },
  { id: 'parasaurolophus', name: 'Параазауролоф', section: 'prehistoric', temperament: 'prey', height: 2.8, fit: 'height', radius: 1.2,
    gait: { walk: 1.8, run: 7.0 }, variants: [ { id: 'main', name: 'Параазауролоф', file: 'dinosaurs/Parasaurolophus.glb' } ] },
  { id: 'velociraptor', name: 'Велоцираптор', section: 'prehistoric', temperament: 'predator', height: 1.5, fit: 'height', radius: 0.7,
    gait: { walk: 2.0, run: 9.0 }, variants: [ { id: 'main', name: 'Велоцираптор', file: 'dinosaurs/Velociraptor.glb' } ] }
];

export const animalById = id => ANIMALS.find(a => a.id === id) || ANIMALS[0];
export const variantOf = (entry, vid) => (entry.variants || []).find(v => v.id === vid) || (entry.variants || [])[0] ||
  { id: 'main', name: entry.name, file: entry.file };
export const variantURL = v => new URL('./assets/' + v.file, import.meta.url).href;
