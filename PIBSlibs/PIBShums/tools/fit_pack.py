"""fit_pack.py — единая автоматическая посадка всей одежды в humanvault.pack.gz.

Один универсальный алгоритм для ВСЕХ предметов пака, без ручных констант по предметам:

1. Ссылки на вершины тела вне карты _MH (покрыто 13380 из 19158) перепривязываются
   к ближайшей покрытой вершине; посадка в покое сохраняется точно (офсеты
   пересчитываются). Иначе перенос весов в движке падает в «кость бёдер» —
   вещь не следует за телом.
2. Посадка предмета: поиск (сдвиг dy по Y + равномерный масштаб) по робастной
   знаковой дистанции до поверхности тела — проникновение внутрь штрафуется x8,
   воздушные зазоры капаются на 50 мм. Применяется только при улучшении > 25%
   (признак подлинного смещения/несоответствия размера); среди почти-лучших
   кандидатов берётся наименьшее перемещение. Категорийные капы: низам dy <= 40 мм,
   бороды не двигаются, обуви — подошва к полу, очкам — передняя полоса линз
   на линию зрачков. Масштаб чинит предметы, чей размер не совпадает с телом
   (напр. топы меньше торса), вместо утаскивания их на другой этаж.
3. Перевёрнутые сетки: если нормали предмета в среднем противоположны нормалям
   тела — порядок треугольников разворачивается (иначе рендер только изнутри).
3.5) Подразделение редких сеток: треугольники с ребром > 30 мм делятся пополам
   (1 проход, только если медианное ребро > 20 мм) — иначе хорды срезают выпуклые
   части тела и кожа лезет сквозь середину треугольника даже при чистых вершинах.
4. Зазор ткань–тело: точный SDF по треугольникам тела (ближайшая точка + интерполированная
   нормаль); вершины ближе 14 мм выталкиваются наружу до гарантии >=2 мм снаружи у 99.8% вершин
   (потолок 16 мм/итерацию, до 8 итераций), поле сглаживается по сетке. Запас нужен потому, что
   движок морфит тело (женская голень +17% к базе) — 8 мм не хватало, кожа лезла сквозь ткань.
5. Скальп-подложка для волос: если причёска покрывает <40% купола головы
   (косы без шапочки и т.п.) — порог 50% купола, добавляется оболочка по коже головы в цвет предмета.
6. Свободная ткань: предметам cat=bottom/outfit с зазором p75 > 28 мм
   ставится cloth=1 — движок симулирует их верлет-тканью с коллизиями.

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
CLEAR, CAP, PEN = 0.014, 0.016, 8.0
EYE_FRONT_Y = 1.556
MAPPED_MAX = 13379
DY_CAPS = {'top': 0.30, 'bottom': 0.04, 'uw': 0.10, 'legwear': 0.10, 'gloves': 0.10,
           'outfit': 0.10, 'hat': 0.45, 'hair': 0.45, 'shoes': 0.45, 'beard': 0.0,
           'nails': 0.02, 'toenails': 0.02}
S_RANGE = {'top': (0.85, 1.50), 'bottom': (0.90, 1.30), 'uw': (0.90, 1.30),
           'legwear': (0.90, 1.30), 'outfit': (0.88, 1.40), 'hat': (0.90, 1.25),
           'hair': (0.90, 1.25), 'shoes': (0.90, 1.15), 'gloves': (0.90, 1.20),
           'beard': (1.0, 1.0), 'nails': (1.0, 1.0), 'toenails': (1.0, 1.0)}

base_pos = np.load('/tmp/base.npy').astype(np.float64)
mb = base_pos[:MAPPED_MAX + 1]
tris_body = np.load('/tmp/top_tris_base.npy')
fn = np.cross(mb[tris_body[:, 1]] - mb[tris_body[:, 0]], mb[tris_body[:, 2]] - mb[tris_body[:, 0]])
bn = np.zeros_like(mb)
for k in range(3):
    np.add.at(bn, tris_body[:, k], fn)
_ln = np.linalg.norm(bn, axis=1, keepdims=True); _ln[_ln == 0] = 1
bn = bn / _ln
tree = cKDTree(mb)

# --- точный SDF по треугольникам тела (для зазора ткань-тело) ---
_triA = mb[tris_body[:, 0]]; _triB = mb[tris_body[:, 1]]; _triC = mb[tris_body[:, 2]]
_triN = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
_triCen = (_triA + _triB + _triC) / 3.0
_triTree = cKDTree(_triCen)

def _seg_closest(P, A, B):
    AB = B - A
    t = np.einsum('ij,ij->i', P - A, AB) / np.maximum(np.einsum('ij,ij->i', AB, AB), 1e-18)
    t = np.clip(t, 0.0, 1.0)
    return A + AB * t[:, None]

def _parity_inside(P, D):
    """Inside/outside by ray-crossing parity along direction D -- robust at
    concave creases (ankle front, armpit, elbow) where the interpolated-
    normal sign lies because the closest triangle belongs to the adjacent
    surface sheet. Candidate triangles: centroids within 0.16 m of P."""
    res = np.zeros(len(P), dtype=bool)
    balls = _triTree.query_ball_point(P, r=0.16)
    for i, cand in enumerate(balls):
        if not cand:
            continue
        ti = np.asarray(cand)
        A = _triA[ti]; B = _triB[ti]; C = _triC[ti]
        d = D[i]
        e1 = B - A; e2 = C - A
        pv = np.cross(d, e2)
        det = np.einsum('ij,ij->i', e1, pv)
        ok = np.abs(det) > 1e-12
        if not ok.any():
            continue
        tv = P[i] - A
        inv = 1.0 / np.where(ok, det, 1.0)
        u = np.einsum('ij,ij->i', tv, pv) * inv
        q = np.cross(tv, e1)
        v = np.einsum('j,ij->i', d, q) * inv
        t = np.einsum('ij,ij->i', e2, q) * inv
        hit = ok & (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1.0 + 1e-9) & (t > 1e-6)
        res[i] = (int(hit.sum()) % 2) == 1
    return res

def tri_sdf(P, robust=False):
    """Знак по интерполированной нормали в ближайшей точке треугольника.
    robust=True: для точек ближе 40 мм к поверхности знак -- по чётности
    луча вдоль нормали (точная геометрия на вогнутых сгибах)."""
    _, cand = _triTree.query(P, k=10)
    n = len(P)
    best_d2 = np.full(n, np.inf); best_pt = np.zeros_like(P); best_n = np.zeros_like(P)
    for ci in range(10):
        ti = cand[:, ci]
        A = _triA[ti]; B = _triB[ti]; C = _triC[ti]; N = _triN[ti]
        # проекция на плоскость + барицентрика
        AB = B - A; AC = C - A
        AP = P - A
        d00 = np.einsum('ij,ij->i', AB, AB); d01 = np.einsum('ij,ij->i', AB, AC); d11 = np.einsum('ij,ij->i', AC, AC)
        d20 = np.einsum('ij,ij->i', AP, AB); d21 = np.einsum('ij,ij->i', AP, AC)
        den = d00 * d11 - d01 * d01
        den = np.where(np.abs(den) < 1e-18, 1e-18, den)
        v = (d11 * d20 - d01 * d21) / den; w = (d00 * d21 - d01 * d20) / den; u = 1 - v - w
        inside = (u >= -1e-6) & (v >= -1e-6) & (w >= -1e-6)
        face_pt = A + AB * v[:, None] + AC * w[:, None]
        # кандидаты: грань (если внутри) и три ребра
        cands = []
        d2f = np.einsum('ij,ij->i', P - face_pt, P - face_pt)
        cands.append((np.where(inside, d2f, np.inf), face_pt))
        for (X, Y) in ((A, B), (B, C), (C, A)):
            q = _seg_closest(P, X, Y)
            cands.append((np.einsum('ij,ij->i', P - q, P - q), q))
        for d2, q in cands:
            upd = d2 < best_d2
            if upd.any():
                best_d2[upd] = d2[upd]; best_pt[upd] = q[upd]
                # нормаль: интерполяция вершинных нормалей по барицентрике проекции,
                # для рёбер — нормаль грани (достаточно для направления выталкивания)
                na = bn[tris_body[ti, 0]]; nb = bn[tris_body[ti, 1]]; nc = bn[tris_body[ti, 2]]
                uu = np.clip(u, 0, 1); vv = np.clip(v, 0, 1); ww = np.clip(w, 0, 1)
                ss = np.maximum(uu + vv + ww, 1e-9)
                ni = (na * uu[:, None] + nb * vv[:, None] + nc * ww[:, None]) / ss[:, None]
                ln = np.linalg.norm(ni, axis=1, keepdims=True); ln[ln == 0] = 1
                best_n[upd] = (ni / ln)[upd]
    sdist = np.einsum('ij,ij->i', P - best_pt, best_n)
    if robust:
        ud = np.sqrt(np.maximum(best_d2, 0.0))
        # parity only where the interpolated normal is unreliable
        # (cos angle between (P-q) and n below 0.6) -- the common case
        # is aligned and the normal sign is trustworthy.
        near = (ud < 0.04) & (sdist < 0.6 * ud)
        if near.any():
            ins = _parity_inside(P[near], best_n[near])
            sdist = sdist.copy()
            sdist[near] = np.where(ins, -ud[near], ud[near])
    return sdist, best_n, best_pt


# --- кости в bind-позе (лабораторный дамп /tmp/bones.json): сегменты-оси
# конечностей/позвоночника для радиального теста «наружу» в шаге 4.5.
_BONES = {}
try:
    _BONES = json.loads(open('/tmp/bones.json', encoding='utf-8').read())
except Exception:
    _BONES = {}
_segs = []
def _seg(a, b):
    if a in _BONES and b in _BONES:
        _segs.append((np.array(_BONES[a], dtype=np.float64), np.array(_BONES[b], dtype=np.float64)))
for _side in ('Left', 'Right'):
    _seg(_side + 'UpLeg', _side + 'Leg'); _seg(_side + 'Leg', _side + 'Foot'); _seg(_side + 'Foot', _side + 'ToeBase')
    _seg(_side + 'Arm', _side + 'ForeArm'); _seg(_side + 'ForeArm', _side + 'Hand')
    _seg('Spine2', _side + 'Shoulder'); _seg(_side + 'Shoulder', _side + 'Arm')
_seg('Hips', 'Spine'); _seg('Spine', 'Spine1'); _seg('Spine1', 'Spine2'); _seg('Spine2', 'Neck'); _seg('Neck', 'Head')


def orient_winding(pos, idx):
    """Repair inverted winding: BFS over shared edges makes each connected
    component internally consistent; a per-component vote (radial-from-
    centroid + body-normal alignment) then decides the outward side.
    Returns (idx, flips_vs_source)."""
    nt = len(idx)
    if nt == 0:
        return idx, 0
    emap = {}
    for t in range(nt):
        a, b, c = int(idx[t, 0]), int(idx[t, 1]), int(idx[t, 2])
        for (x, y) in ((a, b), (b, c), (c, a)):
            k = (x, y) if x < y else (y, x)
            d = 1 if x < y else -1
            emap.setdefault(k, []).append((t, d))
    adj = [[] for _ in range(nt)]
    for lst in emap.values():
        for i in range(len(lst)):
            for j in range(i + 1, len(lst)):
                t1, d1 = lst[i]; t2, d2 = lst[j]
                if t1 != t2:
                    xr = 1 if d1 == d2 else 0
                    adj[t1].append((t2, xr))
                    adj[t2].append((t1, xr))
    A = pos[idx[:, 0]]; B = pos[idx[:, 1]]; C = pos[idx[:, 2]]
    tn = np.cross(B - A, C - A)
    tl = np.linalg.norm(tn, axis=1)
    area = 0.5 * tl
    ok = tl > 1e-12
    tn_n = np.zeros_like(tn)
    tn_n[ok] = tn[ok] / tl[ok][:, None]
    cen = (A + B + C) / 3.0
    sd_c, bn_c, _bp_c = tri_sdf(cen)
    from collections import deque
    comp_of = np.full(nt, -1, dtype=np.int64)
    flip_rel = np.zeros(nt, dtype=np.int64)
    comps = []
    for s0 in range(nt):
        if comp_of[s0] >= 0:
            continue
        cid = len(comps)
        q = deque([s0]); comp_of[s0] = cid
        members = []
        while q:
            t = q.popleft(); members.append(t)
            for (u, xr) in adj[t]:
                if comp_of[u] < 0:
                    comp_of[u] = cid
                    flip_rel[u] = flip_rel[t] ^ xr
                    q.append(u)
        comps.append(members)
    final_flip = np.zeros(nt, dtype=bool)
    for members in comps:
        mm = np.array(members)
        sg = np.where(flip_rel[mm] > 0, -1.0, 1.0)
        nn = tn_n[mm] * sg[:, None]
        ar = area[mm]
        asum = max(float(ar.sum()), 1e-18)
        cc = cen[mm]
        cbar = (cc * ar[:, None]).sum(axis=0) / asum
        rv = cc - cbar
        rl = np.linalg.norm(rv, axis=1); rl[rl == 0] = 1
        s_rad = float((ar * np.einsum('ij,ij->i', nn, rv / rl[:, None])).sum() / asum)
        near = np.abs(sd_c[mm]) < 0.08
        if near.any() and float(ar[near].sum()) > 1e-12:
            s_body = float((ar[near] * np.einsum('ij,ij->i', nn[near], bn_c[mm][near])).sum() / float(ar[near].sum()))
        else:
            s_body = 0.0
        do_flip = (s_rad + s_body) < -0.35
        f = sg < 0
        if do_flip:
            f = ~f
        final_flip[mm] = f
    if final_flip.any():
        idx = idx.copy()
        idx[final_flip] = idx[final_flip][:, [0, 2, 1]]
    return idx, int(final_flip.sum())


praw = gzip.open(SRC, 'rb').read()
hl = struct.unpack('<I', praw[:4])[0]
hdr = json.loads(praw[4:4 + hl])
bo = 4 + hl + ((4 - (4 + hl) % 4) % 4)
blobs_src = praw[bo:]

def robust_cost(pos):
    _, nidx = tree.query(pos, k=1)
    s = np.einsum('ij,ij->i', pos - mb[nidx], bn[nidx])
    return float(np.mean(np.where(s < 0, -PEN * s, np.minimum(s, 0.05))))

def signed_dists(pos):
    _, nidx = tree.query(pos, k=1)
    s = np.einsum('ij,ij->i', pos - mb[nidx], bn[nidx])
    return s, nidx

def search_transform(pos, cat):
    """(dy, s) по робастной стоимости; None если улучшение слабое."""
    if cat in ('beard', 'nails', 'toenails'):
        return 0.0, 1.0
    sub = pos[::max(1, len(pos) // 3000)]
    cen = sub.mean(axis=0)
    c0 = robust_cost(sub)
    slo, shi = S_RANGE.get(cat, (0.9, 1.2))
    scales = [s for s in np.arange(slo, shi + 1e-9, 0.05)]
    if 1.0 not in scales:
        scales.append(1.0)
    dys = np.arange(-0.45, 0.451, 0.02)
    results = []
    best = (c0, 0.0, 1.0)
    for s in scales:
        sp = cen + (sub - cen) * s
        for dy in dys:
            c = robust_cost(sp + np.array([0.0, dy, 0.0]))
            results.append((c, float(dy), float(s)))
            if c < best[0]:
                best = (c, float(dy), float(s))
    if best[0] > 0.75 * c0:
        return 0.0, 1.0
    # уточнение вокруг лучшей точки
    _, bdy, bs = best
    for s in np.arange(max(slo, bs - 0.05), min(shi, bs + 0.05) + 1e-9, 0.01):
        sp = cen + (sub - cen) * s
        for dy in np.arange(bdy - 0.02, bdy + 0.0201, 0.004):
            c = robust_cost(sp + np.array([0.0, float(dy), 0.0]))
            results.append((c, float(dy), float(s)))
            if c < best[0]:
                best = (c, float(dy), float(s))
    thresh = best[0] + 0.05 * (c0 - best[0])
    cand = [(abs(dy) + 0.35 * abs(np.log(s)) + (0.05 if s < 1.0 else 0.0), dy, s) for (c, dy, s) in results if c <= thresh]
    cand.sort()
    _, dy, s = cand[0]
    if s < 0.97 and best[0] > 0.62 * c0:
        # ужётие без веских оснований запрещено: повторяем выбор среди s>=0.97
        res2 = [r for r in results if r[2] >= 0.97]
        if res2:
            b2 = min(res2)
            if b2[0] < 0.75 * c0:
                th2 = b2[0] + 0.05 * (c0 - b2[0])
                cand2 = sorted((abs(d2) + 0.35 * abs(np.log(s2)), d2, s2) for (c2, d2, s2) in res2 if c2 <= th2)
                _, dy, s = cand2[0]
            else:
                return 0.0, 1.0
    cap = DY_CAPS.get(cat, 0.10)
    dy = float(np.clip(dy, -cap, cap))
    s = float(np.clip(s, slo, shi))
    return dy, s

def item_normals(pos, idx):
    nrm = np.zeros_like(pos)
    t3 = pos[idx]
    f = np.cross(t3[:, 1] - t3[:, 0], t3[:, 2] - t3[:, 0])
    for k in range(3):
        np.add.at(nrm, idx[:, k], f)
    ln = np.linalg.norm(nrm, axis=1)
    ok = ln > 1e-12
    nrm[ok] = nrm[ok] / ln[ok, None]
    return nrm, ok

# --- скальп-подложка: вершины кожи головы ---
_hc = np.array([0.0, 1.60, 0.0])
_scalp_mask = (bn[:, 1] > -0.25) & (mb[:, 1] > 1.495) & (np.abs(mb[:, 0]) < 0.13) \
    & ~((mb[:, 2] > 0.045) & (mb[:, 1] < 1.585))
scalp_verts = np.where(_scalp_mask)[0]
scalp_remap = {int(v): i for i, v in enumerate(scalp_verts)}
scalp_tris = []
for t in tris_body:
    if all(int(v) in scalp_remap for v in t):
        scalp_tris.append([scalp_remap[int(v)] for v in t])
scalp_tris = np.array(scalp_tris, dtype=np.int64)
scalp_pos = mb[scalp_verts] + bn[scalp_verts] * 0.0025
_rng = np.random.default_rng(0)
_dirs = _rng.normal(size=(800, 3)); _dirs[:, 1] = np.abs(_dirs[:, 1]) * 0.9 + 0.25
_dirs /= np.linalg.norm(_dirs, axis=1, keepdims=True)
_dome_samples = _hc + _dirs * 0.115

kept = [i for i in hdr['items'] if i['id'] not in DROP_IDS]
print('items in:', len(hdr['items']), 'kept:', len(kept))
blobs = bytearray()
moved, flipped, filled, clothed, subdivided = [], [], [], [], []
winding_fixed = []
fold_fixed = []

for it in kept:
    cat = it['cat']
    first_pos = None
    med_s = None
    for p in it['parts']:
        n = p['n']
        uv_arr = np.frombuffer(blobs_src, dtype='<u2', count=n * 2, offset=p['uv']).reshape(n, 2).copy()
        idx = np.frombuffer(blobs_src, dtype='<u2', count=p['m'], offset=p['idx']).reshape(-1, 3).astype(np.int64)
        refs = np.frombuffer(blobs_src, dtype='<u2', count=n * 3, offset=p['refs']).reshape(n, 3).astype(np.int64)
        w8b = np.frombuffer(blobs_src, dtype='<i2', count=n * 2, offset=p['w8']).reshape(n, 2).copy()
        offs = np.frombuffer(blobs_src, dtype='<i2', count=n * 3, offset=p['offs']).reshape(n, 3).astype(np.float64) * p['osc']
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
        # 2) placement: glasses -> eye line; others -> (dy, scale) search
        if cat == 'glasses':
            thr = np.percentile(pos[:, 2], 60)
            front = pos[pos[:, 2] >= thr]
            dy = float(np.clip(EYE_FRONT_Y - front[:, 1].mean(), -0.08, 0.08))
            s = 1.0
            cen = pos.mean(axis=0)
        else:
            dy, s = search_transform(pos, cat)
            cen = pos.mean(axis=0)
        if abs(dy) > 0.0005 or abs(s - 1.0) > 0.001:
            newpos = cen + (pos - cen) * s + np.array([0.0, dy, 0.0])
            offs = offs + (newpos - pos)
            pos = newpos
            moved.append((it['id'] + ':' + p.get('name', ''), round(dy, 3), round(s, 2)))
        if cat == 'shoes':
            miny = float(pos[:, 1].min())
            adj = float(np.clip(0.001 - miny, -0.02, 0.03))
            if abs(adj) > 0.0005:
                offs = offs + np.array([0.0, adj, 0.0])
                pos = pos + np.array([0.0, adj, 0.0])
        # 3) winding flip if item normals oppose body normals
        if len(idx) > 0 and n > 0:
            vn, ok = item_normals(pos, idx)
            _, nnidx = tree.query(pos, k=1)
            d_nn, _ = tree.query(pos, k=1)
            near = ok & (d_nn < 0.06)
            if near.sum() > 20:
                align = np.einsum('ij,ij->i', vn[near], bn[nnidx[near]])
                if float(np.median(align)) < -0.15:
                    idx = idx[:, [0, 2, 1]].copy()
                    flipped.append(it['id'] + ':' + p.get('name', ''))
        # 3.2) winding repair: sources contain inverted patches (backface-
        # culled holes). BFS-orient each component consistently, then vote
        # its outward side (radial + body-normal alignment).
        if len(idx) > 0 and cat not in ('hair', 'hat', 'glasses', 'beard', 'nails', 'toenails'):
            idx, _nf = orient_winding(pos, idx)
            if _nf:
                winding_fixed.append((it['id'] + ':' + p.get('name', ''), _nf, int(len(idx))))
        # 3.5) subdivision of sparse meshes: long triangles chord-cut convex
        # body parts (skin pokes through mid-triangle even when verts are outside)
        _sub_thr = [0.020, 0.011] if cat in ('legwear', 'bottom') else [0.020]
        for _pass, _thr in enumerate(_sub_thr):
            if len(idx) == 0 or cat in ('hair', 'glasses', 'beard', 'nails', 'toenails'):
                break
            ea = np.linalg.norm(pos[idx[:, 0]] - pos[idx[:, 1]], axis=1)
            eb = np.linalg.norm(pos[idx[:, 1]] - pos[idx[:, 2]], axis=1)
            ec = np.linalg.norm(pos[idx[:, 2]] - pos[idx[:, 0]], axis=1)
            _edges = np.concatenate([ea, eb, ec])
            if float(np.median(_edges)) <= _thr:
                break
            subdivided.append((it['id'] + ':' + p.get('name', ''), int(n), round(float(np.median(_edges)), 3)))
            pos_l = [row for row in pos]; refs_l = [row for row in refs]
            W_l = [row for row in W]; offs_l = [row for row in offs]
            uv_l = [row for row in uv_arr]; w8_l = [row for row in w8b]
            emap = {}
            def _mid(aa, bb):
                key = (aa, bb) if aa < bb else (bb, aa)
                if key in emap:
                    return emap[key]
                ia = len(pos_l); emap[key] = ia
                pm = 0.5 * (pos[aa] + pos[bb])
                ra = refs[aa, 0]; rb = refs[bb, 0]
                blend = 0.5 * base_pos[ra] + 0.5 * base_pos[rb]
                pos_l.append(pm); refs_l.append(np.array([ra, rb, ra]))
                W_l.append(np.array([0.5, 0.5, 0.0])); offs_l.append(pm - blend)
                uv_l.append(0.5 * (uv_arr[aa].astype(np.float64) + uv_arr[bb].astype(np.float64)))
                w8_l.append(np.array([4096, 4096], dtype='<i2'))
                return ia
            nidx = []
            for t in idx:
                a0, b0, c0 = int(t[0]), int(t[1]), int(t[2])
                ab = _mid(a0, b0); bc = _mid(b0, c0); ca = _mid(c0, a0)
                nidx += [[a0, ab, ca], [ab, b0, bc], [ca, bc, c0], [ab, bc, ca]]
            pos = np.array(pos_l); refs = np.array(refs_l); W = np.array(W_l)
            offs = np.array(offs_l); uv_arr = np.clip(np.round(np.array(uv_l)), 0, 65535).astype('<u2')
            w8b = np.array(w8_l, dtype='<i2')
            idx = np.array(nidx, dtype=np.int64)
            p['n'] = len(pos); p['m'] = len(idx) * 3
            n = p['n']
        # 3.6) long-edge repair: edges >28mm chord-cut convex body parts
        # even when every vertex clears (clearance pushes chord midpoints
        # sideways to the nearest sheet; the triangle still spans across
        # the surface). Split long edges, projecting midpoints onto the
        # body surface (+ clearance) with local 3-NN refs.
        if cat in CLEAR_CATS and cat != 'hat':
            for _rep in range(3):
                if len(idx) == 0:
                    break
                _el = np.concatenate([
                    np.linalg.norm(pos[idx[:, 0]] - pos[idx[:, 1]], axis=1),
                    np.linalg.norm(pos[idx[:, 1]] - pos[idx[:, 2]], axis=1),
                    np.linalg.norm(pos[idx[:, 2]] - pos[idx[:, 0]], axis=1)])
                _long = _el > 0.028
                if not _long.any():
                    break
                _pairs = []
                _seen_e = set()
                _off = 0
                for (_U, _V) in ((idx[:, 0], idx[:, 1]), (idx[:, 1], idx[:, 2]), (idx[:, 2], idx[:, 0])):
                    _m = _long[_off:_off + len(idx)]; _off += len(idx)
                    for _u, _v in zip(_U[_m].tolist(), _V[_m].tolist()):
                        _k = (_u, _v) if _u < _v else (_v, _u)
                        if _k not in _seen_e:
                            _seen_e.add(_k); _pairs.append(_k)
                _pos_l = [row for row in pos]; _refs_l = [row for row in refs]
                _W_l = [row for row in W]; _offs_l = [row for row in offs]
                _uv_l = [row for row in uv_arr]; _w8_l = [row for row in w8b]
                _emap = {}
                _n0 = len(pos)
                for (_u, _v) in _pairs:
                    _pm = 0.5 * (pos[_u] + pos[_v])
                    for _it2 in range(2):
                        _sd, _sdir, _bpq = tri_sdf(_pm[None, :], robust=True)
                        _push = float(np.clip(CLEAR - _sd[0], 0.0, 0.035))
                        if _push <= 1e-6:
                            break
                        _pm = _pm + _sdir[0] * _push
                    _ia = len(_pos_l); _emap[(_u, _v)] = _ia
                    _dd, _nn = tree.query(_pm, k=3)
                    _ww = 1.0 / np.maximum(_dd, 1e-4) ** 2; _ww = _ww / _ww.sum()
                    _blend = (_ww[:, None] * base_pos[_nn]).sum(0)
                    _pos_l.append(_pm); _refs_l.append(np.array(_nn)); _W_l.append(_ww); _offs_l.append(_pm - _blend)
                    _uv_l.append(0.5 * (uv_arr[_u].astype(np.float64) + uv_arr[_v].astype(np.float64)))
                    _w8_l.append(np.array([round(float(_ww[0]) * 8192), round(float(_ww[1]) * 8192)], dtype='<i2'))
                _nidx = []
                for _t in idx:
                    _a0, _b0, _c0 = int(_t[0]), int(_t[1]), int(_t[2])
                    _mab = _emap.get((_a0, _b0) if _a0 < _b0 else (_b0, _a0))
                    _mbc = _emap.get((_b0, _c0) if _b0 < _c0 else (_c0, _b0))
                    _mca = _emap.get((_c0, _a0) if _c0 < _a0 else (_a0, _c0))
                    _poly = [_a0]
                    if _mab is not None: _poly.append(_mab)
                    _poly.append(_b0)
                    if _mbc is not None: _poly.append(_mbc)
                    _poly.append(_c0)
                    if _mca is not None: _poly.append(_mca)
                    if len(_poly) == 3:
                        _nidx.append(_poly); continue
                    _cen = next(_v for _v in _poly if _v >= _n0)
                    _np = len(_poly)
                    for _i in range(_np):
                        _j = (_i + 1) % _np
                        if _poly[_i] == _cen or _poly[_j] == _cen:
                            continue
                        _nidx.append([_cen, _poly[_i], _poly[_j]])
                pos = np.array(_pos_l); refs = np.array(_refs_l); W = np.array(_W_l)
                offs = np.array(_offs_l); uv_arr = np.clip(np.round(np.array(_uv_l)), 0, 65535).astype('<u2')
                w8b = np.array(_w8_l, dtype='<i2')
                idx = np.array(_nidx, dtype=np.int64)
                p['n'] = len(pos); p['m'] = len(idx) * 3
                n = p['n']
        # 4) clearance from body surface along BODY normals, 2 iterations
        if cat in CLEAR_CATS and len(idx) > 0:
            eu = np.concatenate([idx[:, 0], idx[:, 1], idx[:, 2]])
            ev = np.concatenate([idx[:, 1], idx[:, 2], idx[:, 0]])
            for _cit in range(8):
                sdist, sdir, _bp3 = tri_sdf(pos, robust=True)
                if _cit >= 2 and float((sdist < 0.002).mean()) < 0.002:
                    break
                # inside verts: push radially toward the closest surface
                # point, NOT along the interpolated normal -- at creases
                # the closest triangle belongs to the adjacent sheet and
                # its normal shoves verts across limbs (twisted sleeves,
                # chord midpoints dumped sideways, stretched edges).
                _inm = sdist < 0
                if _inm.any():
                    _rv = _bp3 - pos
                    _rl = np.linalg.norm(_rv, axis=1); _rl[_rl == 0] = 1
                    sdir = sdir.copy()
                    sdir[_inm] = (_rv / _rl[:, None])[_inm]
                push = np.clip(CLEAR - sdist, 0.0, CAP if _cit < 2 else 0.024)
                acc = np.zeros_like(push); cnt = np.zeros_like(push)
                np.add.at(acc, eu, push[ev]); np.add.at(cnt, eu, 1.0)
                np.add.at(acc, ev, push[eu]); np.add.at(cnt, ev, 1.0)
                avg = np.where(cnt > 0, acc / np.maximum(cnt, 1.0), push)
                push = np.clip(0.5 * push + 0.5 * avg, 0.0, CAP if _cit < 2 else 0.024)
                offs = offs + sdir * push[:, None]
                pos = pos + sdir * push[:, None]
        if first_pos is None:
            first_pos = pos.copy()
            sfin, _ = signed_dists(pos)
            med_s = float(np.percentile(sfin, 75))
        osc = float(np.abs(offs).max()) / 30000.0 if np.abs(offs).max() > 0 else p['osc']
        p['osc'] = osc
        p['refs'] = len(blobs); blobs += refs.astype('<u2').tobytes()
        p['w8'] = len(blobs); blobs += w8b.tobytes()
        p['offs'] = len(blobs); blobs += np.clip(np.round(offs / osc), -32767, 32767).astype('<i2').tobytes()
        p['uv'] = len(blobs); blobs += uv_arr.astype('<u2').tobytes()
        p['idx'] = len(blobs); blobs += idx.astype('<u2').tobytes()
    # 5) hair scalp filler for low-coverage hairstyles
    if cat == 'hair' and first_pos is not None:
        t = cKDTree(first_pos)
        d, _ = t.query(_dome_samples, k=1)
        cov = float((d < 0.035).mean())
        if cov < 0.50:
            src = it['parts'][0]
            nu = len(scalp_verts)
            # mean uv from already-written blob copy
            uv_bytes_old = bytes(blobs[src['uv']:src['uv'] + src['n'] * 4])
            uarr = np.frombuffer(uv_bytes_old, dtype='<u2').reshape(-1, 2)
            mu, mv = int(uarr[:, 0].mean()), int(uarr[:, 1].mean())
            np_ = dict(src)
            np_['name'] = src.get('name', it['id']) + '+scalp'
            np_['n'] = int(nu)
            np_['m'] = int(len(scalp_tris) * 3)
            soffs = bn[scalp_verts] * 0.0025
            sosc = float(np.abs(soffs).max()) / 30000.0
            np_['osc'] = sosc
            srefs = np.repeat(scalp_verts[:, None], 3, axis=1)
            sw8 = np.zeros((nu, 2), dtype='<i2'); sw8[:, 0] = 8192
            suv = np.tile(np.array([mu, mv], dtype='<u2'), (nu, 1))
            np_['refs'] = len(blobs); blobs += srefs.astype('<u2').tobytes()
            np_['w8'] = len(blobs); blobs += sw8.tobytes()
            np_['offs'] = len(blobs); blobs += np.clip(np.round(soffs / sosc), -32767, 32767).astype('<i2').tobytes()
            np_['uv'] = len(blobs); blobs += suv.tobytes()
            np_['idx'] = len(blobs); blobs += scalp_tris.astype('<u2').tobytes()
            it['parts'].append(np_)
            filled.append((it['id'], round(cov, 2)))
    # 6) cloth flag for loose bottoms/outfits
    if cat in ('bottom', 'outfit') and med_s is not None and med_s > 0.028:
        it['cloth'] = 1
        clothed.append((it['id'], round(med_s, 3)))

hdr['items'] = kept
hj = json.dumps(hdr, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
pad = (4 - ((4 + len(hj)) % 4)) % 4
raw = struct.pack('<I', len(hj)) + hj + b'\x00' * pad + bytes(blobs)
gz = gzip.compress(raw, compresslevel=9, mtime=0)
open(DST, 'wb').write(gz)
print('out:', DST, 'gz', len(gz), 'items', len(kept))
print('moved:', moved)
print('flipped:', flipped)
print('winding_fixed:', winding_fixed)
print('fold_fixed:', fold_fixed)
print('scalp fillers:', filled)
print('cloth items:', clothed)
print('subdivided:', subdivided)
