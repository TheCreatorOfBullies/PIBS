export async function loadPackBytes(buf) {
  let raw = new Uint8Array(buf);
  if (raw[0] === 0x1f && raw[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('gzip pack unsupported in this browser');
    const ds = new DecompressionStream('gzip');
    raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer());
  }
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const hl = dv.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(raw.buffer, raw.byteOffset + 4, hl)));
  const base = 4 + hl + ((4 - ((4 + hl) % 4)) % 4);
  const items = new Map();
  for (const it of header.items) {
    for (const p of it.parts) {
      p._refs = new Uint16Array(raw.buffer, raw.byteOffset + base + p.refs, p.n * 3);
      p._w8 = new Int16Array(raw.buffer, raw.byteOffset + base + p.w8, p.n * 2);
      p._offs = new Int16Array(raw.buffer, raw.byteOffset + base + p.offs, p.n * 3);
      p._uv = new Uint16Array(raw.buffer, raw.byteOffset + base + p.uv, p.n * 2);
      p._idx = new Uint16Array(raw.buffer, raw.byteOffset + base + p.idx, p.m);
    }
    items.set(it.id, it);
  }
  return { items, list: header.items };
}

export async function loadPack(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return loadPackBytes(bin.buffer);
}

export async function packBytesFromUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('pack ' + res.status + ' ' + url);
  return res.arrayBuffer();
}

export async function packB64FromUrl(url) {
  const bytes = new Uint8Array(await packBytesFromUrl(url));
  let bin = '';
  const chunk = 16384;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}
