import { ASSET_BASES, loadEngine, pickBase } from '../engine/runtime.js';
import { installMorphs } from '../morphs/morphs.js';
import { loadPack, loadPackBytes, packBytesFromUrl } from '../pack/pack.js';
import { makeState } from '../state/state.js';
import { Character } from '../body/character.js';

export class HumanLibrary {
  static async create(opts = {}) {
    const st = opts.onStatus || (() => {});
    st('Загрузка движка (MakeHuman runtime)…');
    const engine = await loadEngine();
    const base = opts.base || await pickBase(opts.bases || ASSET_BASES, st);
    st('Загрузка манифеста, тела, морфов, рига…');
    const pkg = await engine.loadHumanPackage(base);
    installMorphs(engine, pkg);
    let pack = { items: new Map(), list: [] };
    let packB64 = opts.packB64 || null;
    if (!packB64 && opts.packUrl) {
      const urls = [opts.packUrl, opts.packUrl.endsWith('.gz') ? opts.packUrl.slice(0, -3) : opts.packUrl + '.gz'];
      let lastErr = null;
      for (const u of urls) {
        try { pack = await loadPackBytes(await packBytesFromUrl(u)); lastErr = null; break; }
        catch (e) { console.error('pack', u, e); lastErr = e; }
      }
      if (!pack.list.length) st('Пак мешей не загрузился (' + (lastErr && lastErr.message || lastErr) + ') — одежды и бород из пака не будет');
    }
    if (packB64) { st('Распаковка пака мешей (одежда, бельё, борода…)'); try { pack = await loadPack(packB64); } catch (e) { console.error('pack', e); } }
    return new HumanLibrary(engine, pkg, base, opts, pack);
  }
  constructor(engine, pkg, base, opts, pack) {
    this.engine = engine; this.pkg = pkg; this.base = base; this.pack = pack;
    this.textureSize = opts.textureSize || '2k'; this.anisotropy = opts.anisotropy || 8;
    this.skins = pkg.manifest.skins.map(s => s.id);
    this.catalog = this._buildCatalog();
  }
  _buildCatalog() {
    const E = this.engine, P = this.pkg.manifest.proxies, b = this.base, prev = p => (p.preview ? b + '/' + p.preview : null);
    const hair = P.filter(p => p.kind === 'hair').map(p => { const i = E.hairInfo ? E.hairInfo(p.id) : { label: p.id, fit: 'unisex' }; return { id: p.id, label: i.label, fit: i.fit, preview: prev(p) }; });
    const clothes = P.filter(p => p.kind === 'clothes').map(p => { const i = E.clothingInfo(p.id); return { id: p.id, label: i.label, fit: i.fit, slot: i.slot, tintable: !!p.tintable, preview: prev(p), hidesHair: !!p.hidesHair }; });
    return { hair, clothes, eyebrows: P.filter(p => p.kind === 'eyebrows').map(p => ({ id: p.id, tex: b + '/' + p.texture })), eyelashes: P.filter(p => p.kind === 'eyelashes').map(p => ({ id: p.id, tex: b + '/' + p.texture })),
      eyes: this.pkg.manifest.eyes, tones: E.HUMAN_SKIN_TONES, details: E.DETAIL_SLIDERS, hairColors: E.HUMAN_HAIR_COLORS, garmentColors: E.GARMENT_COLORS, eyeLabels: E.EYE_LABELS, eyeSwatch: E.EYE_SWATCH };
  }
  items(cat, sex) { return this.pack.list.filter(i => i.cat === cat && (!sex || i.sex === 'u' || i.sex === sex || sex === 'any')); }
  async spawn(sex, parent, race, build) { const ch = new Character(this); if (parent) parent.add(ch.group); await ch.loadState(makeState(sex || 'm', race || 'european', build || 'slim')); return ch; }
}
