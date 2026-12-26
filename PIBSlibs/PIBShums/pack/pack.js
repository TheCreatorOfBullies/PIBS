export async function loadPack(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const ds = new DecompressionStream('gzip');
  const buf = await new Response(new Blob([bin]).stream().pipeThrough(ds)).arrayBuffer();
  const dv = new DataView(buf), hl = dv.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = 4 + hl + ((4 - ((4 + hl) % 4)) % 4);
  const items = new Map();
  for (const it of header.items) {
    for (const p of it.parts) {
      p._refs = new Uint16Array(buf, base + p.refs, p.n * 3); p._w8 = new Int16Array(buf, base + p.w8, p.n * 2); p._offs = new Int16Array(buf, base + p.offs, p.n * 3);
      p._uv = new Uint16Array(buf, base + p.uv, p.n * 2); p._idx = new Uint16Array(buf, base + p.idx, p.m);
    }
    items.set(it.id, it);
  }
  return { items, list: header.items };
}

export async function packB64FromUrl(url) {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let bin = '';
  const chunk = 16384;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}
