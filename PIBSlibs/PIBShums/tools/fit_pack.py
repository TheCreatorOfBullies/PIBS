"""fit_pack.py — единая автоматическая посадка всей одежды в humanvault.pack.gz.

Один универсальный алгоритм для ВСЕХ предметов пака, без ручных констант по предметам:

1. Ссылки на вершины тела вне карты _MH (покрыто 13380 из 19158) перепривязываются
   к ближайшей покрытой вершине; посадка в покое сохраняется точно (офсеты
   пересчитываются). Иначе перенос весов в движке падает в «кость бёдер» —
   вещь не следует за телом.
2. Вертикальная посадка: сдвиг dy по Y, минимизирующий робастную стоимость
   знаковой дистанции до поверхности тела (проникновение внутрь штрафуется x8,
   воздушные зазоры капятся на 50 мм). Применяется только если улучшение > 8%.
   Для очков — выравнивание центра на линию глаз (y=1.537 из базовой сетки).
3. Зазор ткань–тело: вершины ближе 8 мм к поверхности выталкиваются по нормалям
   (потолок 10 мм), поле выталкивания сглаживается по сетке — без растянутых
   треугольников и вспышек кожи в движении.

Требует: /tmp/base.npy (19158x3), /tmp/top_tris_base.npy (трисы покрытых вершин).
Использование: python fit_pack.py [src.pack.gz] [dst.pack.gz]
По умолчанию обрабатывает репозиторийный пак на месте.
"""
import gzip, struct, json, sys
import numpy as np
from scipy.spatial import cKDTree

SRC = sys.argv[1] if len(sys.argv) > 1 else 'PIBSlibs/PIBShums/assets/humanvault.pack.gz'
DST = sys.argv[2] if len(sys.argv) > 2 else SRC

DROP_IDS = {'ocas_m1', 'ocas_m2', 'ocas_m3', 'ocas_m4', 'ocas_m5', 'ocas_m6',
            'ocas_f1', 'ocas_f2', 'oeleg_m', 'oeleg_f', 'owork_m', 'osport_f',
            'sh_hf1', 'sh_hf2', 'sh_hf3', 'sh_hf4', 'sh_hf5', 'sh_hf6', 'dr_gown',
            'ht_skull'}  # дубли humanforge + разорванный предмет
CLEAR_CATS = {'top', 'bottom', 'outfit', 'uw', 'legwear', 'shoes', 'gloves', 'hat'}
CLEAR, CAP, PEN = 0.008, 0.010, 8.0
EYE_Y = 1.537
MAPPED_MAX = 13379

base_pos = np.load('/tmp/base.npy')
mb = base_pos[:MAPPED_MAX + 1]
tris_body = np.load('/tmp/top_tris_base.npy')
fn = np.cross(mb[tris_body[:, 1]] - mb[tris_body[:, 0]], mb[tris_body[:, 2]] - mb[tris_body[:, 0]])
bn = np.zeros_like(mb)
for k in range(3):
    np.add.at(bn, tris_body[:, k], fn)
_ln = np.linalg.norm(bn, axis=1, keepdims=True); _ln[_ln == 0] = 1
bn = bn / _ln
tree = cKDTree(mb)

praw = gzip.open(SRC, 'rb').read()
hl = struct.unpack('<I', praw[:4])[0]
hdr = json.loads(praw[4:4 + hl])
bo = 4 + hl + ((4 - (4 + hl) % 4) % 4)
blobs_src = praw[bo:]
sizes = {'uv': lambda p: p['n'] * 4, 'idx': lambda p: p['m'] * 2}

def robust_cost(pos):
    _, nidx = tree.query(pos, k=1)
    s = np.einsum('ij,ij->i', pos - mb[nidx], bn[nidx])
    return float(np.mean(np.where(s < 0, -PEN * s, np.minimum(s, 0.05))))

DY_CAPS = {'top': 0.30, 'bottom': 0.04, 'uw': 0.10, 'legwear': 0.10, 'gloves': 0.10,
           'outfit': 0.10, 'hat': 0.45, 'hair': 0.45, 'beard': 0.0, 'nails': 0.02, 'toenails': 0.02}

def best_dy(pos, cat):
    """Наименьший по модулю сдвиг, дающий >=95% максимального улучшения стоимости.
    Категорийные ограничители: бороды не двигаем (лицо кривое, объектив врёт),
    обуви — подошва к полу, низу капаем 40 мм (несоответствие размера — не сдвиг)."""
    sub = pos[::max(1, len(pos) // 4000)]
    dys = np.arange(-0.45, 0.451, 0.005)
    cs = np.array([robust_cost(sub + np.array([0.0, dy, 0.0])) for dy in dys])
    c0 = robust_cost(sub)
    cb = float(cs.min())
    if cb >= 0.92 * c0:
        return 0.0
    thresh = cb + 0.05 * (c0 - cb)
    cand = dys[cs <= thresh]
    dy = float(cand[np.argmin(np.abs(cand))])
    # локальное уточнение вокруг выбранного сдвига
    best = (robust_cost(sub + np.array([0.0, dy, 0.0])), dy)
    for d2 in np.arange(dy - 0.005, dy + 0.0051, 0.001):
        c = robust_cost(sub + np.array([0.0, float(d2), 0.0]))
        if c < best[0]:
            best = (c, float(d2))
    dy = best[1]
    if cat == 'shoes':
        miny = float(pos[:, 1].min())
        dy = float(np.clip(dy, -0.01 - miny, 0.002 - miny))
    else:
        cap = DY_CAPS.get(cat, 0.10)
        dy = float(np.clip(dy, -cap, cap))
    return dy

kept = [i for i in hdr['items'] if i['id'] not in DROP_IDS]
print('items in:', len(hdr['items']), 'kept:', len(kept))
blobs = bytearray()
shifted = []
for it in kept:
    for p in it['parts']:
        n = p['n']
        uv_bytes = blobs_src[p['uv']:p['uv'] + sizes['uv'](p)]
        idx_bytes = blobs_src[p['idx']:p['idx'] + sizes['idx'](p)]
        refs = np.frombuffer(blobs_src, dtype='<u2', count=n * 3, offset=p['refs']).reshape(n, 3).astype(np.int64)
        w8b = np.frombuffer(blobs_src, dtype='<i2', count=n * 2, offset=p['w8']).reshape(n, 2).copy()
        offs = np.frombuffer(blobs_src, dtype='<i2', count=n * 3, offset=p['offs']).reshape(n, 3).astype(np.float64) * p['osc']
        idx = np.frombuffer(blobs_src, dtype='<u2', count=p['m'], offset=p['idx']).reshape(-1, 3).astype(np.int64)
        a = w8b[:, 0].astype(np.float64) / 8192.0
        b = w8b[:, 1].astype(np.float64) / 8192.0
        W = np.stack([a, b, 1.0 - a - b], axis=1)
        pos = (base_pos[refs] * W[:, :, None]).sum(axis=1) + offs
        # 1) remap refs into mapped range (rest positions preserved)
        bad = refs > MAPPED_MAX
        if bad.any():
            newrefs = refs.copy()
            _, nn = tree.query(base_pos[refs[bad]], k=1)
            newrefs[bad] = nn
            offs = offs + ((base_pos[refs] - base_pos[newrefs]) * W[:, :, None]).sum(axis=1)
            refs = newrefs
        # 2) vertical placement by robust signed-distance objective
        if it['cat'] == 'glasses':
            dy = float(np.clip(EYE_Y - pos[:, 1].mean(), -0.06, 0.06))
        else:
            dy = best_dy(pos, it['cat'])
        if abs(dy) > 0.001:
            offs = offs + np.array([0.0, dy, 0.0])
            pos = pos + np.array([0.0, dy, 0.0])
            shifted.append((it['id'], round(dy, 3)))
        # 3) clearance from body surface, smoothed
        if it['cat'] in CLEAR_CATS:
            nrm = np.zeros_like(pos)
            t3 = pos[idx]
            fn2 = np.cross(t3[:, 1] - t3[:, 0], t3[:, 2] - t3[:, 0])
            for k in range(3):
                np.add.at(nrm, idx[:, k], fn2)
            ln = np.linalg.norm(nrm, axis=1)
            ok = ln > 1e-12
            if ok.any():
                n_hat = np.zeros_like(pos)
                n_hat[ok] = nrm[ok] / ln[ok, None]
                _, nnidx = tree.query(pos, k=1)
                s = np.einsum('ij,ij->i', pos - mb[nnidx], n_hat)
                push = np.clip(CLEAR - s, 0.0, CAP)
                push[~ok] = 0.0
                eu = np.concatenate([idx[:, 0], idx[:, 1], idx[:, 2]])
                ev = np.concatenate([idx[:, 1], idx[:, 2], idx[:, 0]])
                for _ in range(2):
                    acc = np.zeros_like(push); cnt = np.zeros_like(push)
                    np.add.at(acc, eu, push[ev]); np.add.at(cnt, eu, 1.0)
                    np.add.at(acc, ev, push[eu]); np.add.at(cnt, ev, 1.0)
                    avg = np.where(cnt > 0, acc / np.maximum(cnt, 1.0), push)
                    push = np.clip(0.5 * push + 0.5 * avg, 0.0, CAP)
                offs = offs + n_hat * push[:, None]
        osc = float(np.abs(offs).max()) / 30000.0 if np.abs(offs).max() > 0 else p['osc']
        p['osc'] = osc
        p['refs'] = len(blobs); blobs += refs.astype('<u2').tobytes()
        p['w8'] = len(blobs); blobs += w8b.tobytes()
        p['offs'] = len(blobs); blobs += np.clip(np.round(offs / osc), -32767, 32767).astype('<i2').tobytes()
        p['uv'] = len(blobs); blobs += uv_bytes
        p['idx'] = len(blobs); blobs += idx_bytes
hdr['items'] = kept
hj = json.dumps(hdr, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
pad = (4 - ((4 + len(hj)) % 4)) % 4
raw = struct.pack('<I', len(hj)) + hj + b'\x00' * pad + bytes(blobs)
gz = gzip.compress(raw, compresslevel=9, mtime=0)
open(DST, 'wb').write(gz)
print('out:', DST, 'gz', len(gz), 'items', len(kept))
print('shifted items:', shifted)
