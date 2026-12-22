"""Jacht na oddalenie: dwa uproszczone poziomy złożone z brył, pomalowane tym, co widać na właściwym modelu.

blender --background --factory-startup --python-exit-code 1 -P oddalenie.py -- 1 | 2

1. `lekko.py` buduje te same bryły jeszcze rzadziej (`dal1`, `dal2`).
2. Promienie z kierunków, z których patrzy kamera, liczą warstwy brył pod każdym punktem ekranu. Bryła, za którą zaraz stoi
   następna, znika prawie bez śladu, więc odpadają kolejno te, których brak najmniej zmienia obraz na jeden trójkąt.
3. Ściany, których znikąd nie widać, wypadają.
4. Każdy trójkąt dostaje materiał z właściwego modelu, widziany przez szkło w tym samym miejscu; duże trójkąty dzielą się tam,
   gdzie barwy są różne. Różnica barwy przechodzi na sąsiada, więc rząd okien zachowuje średnią jasność, a nie ginie w tle.
   Normalne przechylają się do średniego nachylenia tego, co znikło (półek, ram, okien).
Szkła na tych poziomach nie ma: ogród i baseny widać wprost. Ludzi też nie ma."""
import heapq
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent)]
import materialy  # noqa: E402
import sklad  # noqa: E402
import warsztat as W  # noqa: E402

SKALA = .25
WYJ = sklad.PAM.with_name('lod')
# z: poziom generatora, bryly / razem: budżet trójkątów przed i po malowaniu, oko: najmniejszy podział farby [j.], T: odejście z pełną karą [j.]
POZIOMY = {1: dict(z='dal1', bryly=10500, razem=19500, oko=3.2, T=3.0, krok=2.3),
           2: dict(z='dal2', bryly=3900, razem=7000, oko=5.5, T=5.0, krok=2.6)}
WARSTW = 7                                  # tyle brył w głąb liczy jeden promień
KAT = 40                                    # ostrzejsza krawędź się nie wygładza
# po czym poznaje się okręt z daleka: te bryły odpadają później, niż wynika z samej powierzchni
WAZNE = {'Dysza': 4.0, 'Kołnierz': 2.0, 'Reaktor': 2.5, 'Osłona reaktora': 1.6, 'Płetwa': 2.0}


def bryly(F):
    """Numer bryły każdej ściany (bryły części leżą w tablicach jedna za drugą)."""
    mi, ma = np.array([min(s) for s in F]), np.array([max(s) for s in F])
    po = np.r_[np.minimum.accumulate(mi[::-1])[::-1][1:], 1 << 60]
    return np.r_[0, np.cumsum(np.maximum.accumulate(ma) < po)[:-1]]


class Siatka:
    """Wszystkie nieszklane bryły poziomu jako trójkąty w j. gry: T (n x 3), m (materiał), b (bryła), P i N rogów (n x 3 x 3)."""

    def __init__(s, poziom, normalne=False, bez=()):
        W.CZESCI.clear()
        sklad.LUDZIE.clear()
        sklad.POZIOM[0] = poziom
        sklad.zbuduj()
        V, F, M, B, G, nv, nb = [], [], [], [], [], 0, 0
        s.nazwy = []
        for c in W.CZESCI:
            if not c.f or c.nazwa.startswith(tuple(bez)):
                continue
            b = bryly(c.f)
            zost = [i for i, m in enumerate(c.m) if not m.startswith('szyba')]
            if not zost:
                continue
            V.append(np.array(c.v, float) * SKALA)
            F += [[q + nv for q in c.f[i]] for i in zost]
            M += [c.m[i] for i in zost]
            G += [c.g[i] for i in zost]
            B.append(b[zost] + nb)
            s.nazwy += [c.nazwa] * int(b[-1] + 1)
            nv += len(V[-1])
            nb += int(b[-1]) + 1
        V, B = np.concatenate(V), np.concatenate(B)
        me = bpy.data.meshes.new(poziom)
        dl = np.fromiter((len(f) for f in F), np.int32, len(F))
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', V.astype(np.float32).ravel())
        me.loops.add(int(dl.sum()))
        me.loops.foreach_set('vertex_index', np.fromiter((i for f in F for i in f), np.int32, int(dl.sum())))
        me.polygons.add(len(dl))
        me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(dl)[:-1]].astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.array(G, bool))
        me.update(calc_edges=True)
        me.set_sharp_from_angle(angle=math.radians(KAT))
        me.calc_loop_triangles()
        n = len(me.loop_triangles)
        ob, sc = np.empty(3 * n, np.int32), np.empty(n, np.int32)
        me.loop_triangles.foreach_get('loops', ob)
        me.loop_triangles.foreach_get('polygon_index', sc)
        w = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', w)
        s.T = w[ob].reshape(-1, 3)
        s.V = V
        s.P = V[s.T]
        s.m = np.array(M)[sc]
        s.b = B[sc]
        s.nb = nb
        if normalne:
            q = np.empty(3 * len(me.loops), np.float32)
            me.corner_normals.foreach_get('vector', q)
            s.N = q.reshape(-1, 3)[ob].reshape(-1, 3, 3).astype(float)
        bpy.data.meshes.remove(me)
        n = np.cross(s.P[:, 1] - s.P[:, 0], s.P[:, 2] - s.P[:, 0])
        s.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        s.drzewo = BVHTree.FromPolygons(V.tolist(), s.T.tolist(), all_triangles=True)


def kierunki():
    """(zwrot patrzenia, waga): najwięcej z wysokości kamery gry, trochę z góry, z boku i od spodu."""
    for el, n, waga in ((50, 10, 1.0), (89.9, 1, 2.0), (28, 6, .7), (70, 4, .7), (6, 6, .4), (-35, 5, .25)):
        for k in range(n):
            a = math.tau * (k + .37 + .5 * (el < 40)) / n
            e = math.radians(el)
            yield np.array([-math.cos(e) * math.cos(a), -math.cos(e) * math.sin(a), -math.sin(e)]), waga


def promienie(V, krok):
    """Siatka promieni z lekkim rozrzutem w każdym kierunku: początki, zwroty, wagi."""
    los = np.random.default_rng(7)
    O, D, Wg = [], [], []
    for d, waga in kierunki():
        a = np.cross(d, (0, 0, 1.0))
        a /= np.linalg.norm(a)
        g = np.cross(a, d)
        x, y, z = V @ a, V @ g, V @ d
        X, Y = np.meshgrid(np.arange(x.min(), x.max(), krok), np.arange(y.min(), y.max(), krok), indexing='ij')
        X, Y = X.ravel() + los.uniform(0, krok, X.size), Y.ravel() + los.uniform(0, krok, X.size)
        O.append(X[:, None] * a + Y[:, None] * g + d * (z.min() - 20))
        D.append(np.broadcast_to(d, (X.size, 3)))
        Wg.append(np.full(X.size, waga))
    return np.concatenate(O), np.concatenate(D), np.concatenate(Wg)


def pierwsze(drzewo, O, D):
    """Pierwsze trafienie każdego promienia: (trójkąt albo -1, odległość)."""
    t, l = np.full(len(O), -1, np.int32), np.zeros(len(O))
    f = drzewo.ray_cast
    for i, (o, d) in enumerate(zip(O.tolist(), D.tolist())):
        q = f(o, d)
        if q[2] is not None:
            t[i], l[i] = q[2], q[3]
    return t, l


def warstwy(S, O, D, lr, glebiej):
    """Kolejne bryły na drodze promienia: trójkąt i odległość każdej (r x WARSTW), najdalej `glebiej` za tym, co widać na wzorze."""
    n = len(O)
    T, L = np.full((n, WARSTW), -1, np.int32), np.zeros((n, WARSTW), np.float32)
    f, b = S.drzewo.ray_cast, S.b.tolist()
    for i, (o, d, kon) in enumerate(zip(O.tolist(), D.tolist(), (lr + glebiej).tolist())):
        byly, k, s = [], 0, 0.0
        dx, dy, dz = d
        while k < WARSTW and s < kon:
            q = f((o[0] + dx * s, o[1] + dy * s, o[2] + dz * s), d, kon - s)
            if q[2] is None:
                break
            s += q[3]
            c = b[q[2]]
            if c not in byly:
                byly.append(c)
                T[i, k], L[i, k] = q[2], s
                k += 1
            s += .004
    return T, L


def wybierz(S, T, koszt, budzet):
    """Które bryły zostają. koszt (r x WARSTW + 1): kara, gdy widać daną warstwę; ostatnia kolumna — dziura."""
    ma = T >= 0
    b = np.where(ma, S.b[T], -1)
    r, k = np.nonzero(ma)
    kto = b[r, k]
    kol = np.argsort(kto, kind='stable')
    r, k, kto = r[kol], k[kol], kto[kol]
    gr = np.searchsorted(kto, np.arange(S.nb + 1))
    widac = np.zeros(len(S.T), bool)
    widac[T[ma]] = True
    ile = np.bincount(S.b[widac], minlength=S.nb)
    jest = ile > 0
    suma = int(ile.sum())
    wazne = [next((k for n, k in WAZNE.items() if nz.startswith(n)), 1.0) for nz in S.nazwy]
    gl = np.zeros(len(T), np.int32)                             # która warstwa jest teraz pierwsza
    bz = np.concatenate([b, np.full((len(b), 1), -2)], 1)       # -2: nic już nie ma

    def nastepna(rr, kk):
        """Pierwsza zostająca warstwa za kk."""
        w = kk + 1
        for _ in range(WARSTW + 1):
            q = bz[rr, w]
            z = (q == -1) | (q >= 0) & ~jest[np.maximum(q, 0)]
            if not z.any():
                break
            w = np.where(z, np.minimum(w + 1, WARSTW), w)
        return w

    def cena(s):
        rr, kk = r[gr[s]:gr[s + 1]], k[gr[s]:gr[s + 1]]
        z = gl[rr] == kk
        rr, kk = rr[z], kk[z]
        if not len(rr):
            return 0.0, rr, kk
        w = nastepna(rr, kk)
        return float((koszt[rr, w] - koszt[rr, kk]).sum()) * wazne[s] / ile[s], rr, w

    kopiec = [(cena(s)[0], s) for s in np.flatnonzero(jest)]
    heapq.heapify(kopiec)
    while suma > budzet and kopiec:
        c, s = heapq.heappop(kopiec)
        n, rr, w = cena(s)
        if kopiec and n > kopiec[0][0] + 1e-9 and n > c + 1e-9:
            heapq.heappush(kopiec, (n, s))
            continue
        jest[s] = False
        suma -= int(ile[s])
        gl[rr] = w
    return jest, gl, bz


# ------------------------------------------------------------------ farba
def barwy(nazwy):
    """Materiał jako sześć liczb: barwa odbita i osobno świecenie, w skali zbliżonej do ekranu.
    Razem nie wystarczą: jasna ściana w cieniu gaśnie, a okno obok niej świeci dalej."""
    C = []
    for n in nazwy:
        bs = W.PALETA[n].node_tree.nodes['Principled BSDF']
        a = np.array(bs.inputs['Base Color'].default_value[:3]) * (1 - .45 * bs.inputs['Metallic'].default_value)
        e = np.array(bs.inputs['Emission Color'].default_value[:3]) * bs.inputs['Emission Strength'].default_value
        C.append(np.r_[1 - np.exp(-1.6 * a), 1.15 * (1 - np.exp(-.9 * e))])
    return np.array(C)


class Farba:
    """Dzieli trójkąty w połowie najdłuższego boku tam, gdzie próbki wzoru mają różne barwy."""

    def __init__(s, P, N, wlasny, probki, C, oko):
        s.C, s.oko = C, oko
        s.w = [dict(P=P[i], N=N[i], q=probki.get(i), wl=wlasny[i], dz=None) for i in range(len(P))]
        s.korzen = len(P)
        s.kopiec = []
        for i in range(len(P)):
            s._ocen(i)

    def _ocen(s, i):
        w = s.w[i]
        q = w['q']
        if q is None or not len(q[0]):
            w['sr'], w['n'] = None, 0.0
            return
        m, g = q[1], q[2]
        w['n'] = n = float(g.sum())
        w['sr'] = sr = (s.C[m] * g[:, None]).sum(0) / n
        k = np.linalg.norm(w['P'] - np.roll(w['P'], -1, 0), axis=1)
        w['bok'] = j = int(k.argmax())
        if len(m) >= 3 and k[j] > s.oko:
            e = float((((s.C[m] - sr) ** 2).sum(1) * g).sum())
            if e > .02:
                heapq.heappush(s.kopiec, (-e, i))

    def dziel(s, budzet):
        ile = s.korzen
        while ile < budzet and s.kopiec:
            _, i = heapq.heappop(s.kopiec)
            w = s.w[i]
            j = w['bok']
            P, N = np.roll(w['P'], -j, 0), np.roll(w['N'], -j, 0)          # teraz dzielony bok to 0–1
            sr, nr = (P[0] + P[1]) / 2, N[0] + N[1]
            nr /= max(np.linalg.norm(nr), 1e-9)
            X, m, g, nw = w['q']
            # strona względem prostej od środka boku do wierzchołka 2
            t = P[2] - sr
            pop = np.cross(np.cross(P[1] - P[0], t), t)
            a = (X - sr) @ pop * np.sign((P[0] - sr) @ pop) > 0
            w['dz'] = (len(s.w), len(s.w) + 1)
            for A, B, z in (((P[0], sr, P[2]), (N[0], nr, N[2]), a), ((sr, P[1], P[2]), (nr, N[1], N[2]), ~a)):
                s.w.append(dict(P=np.array(A), N=np.array(B), q=(X[z], m[z], g[z], nw[z]), wl=w['wl'], dz=None))
                s._ocen(len(s.w) - 1)
            ile += 1

    def _nachyl(s, w):
        """Normalne rogów przechylone o tyle, ile średnio różni się wzór: płaska ściana zamiast półek i okien łapie to samo światło."""
        if w['q'] is None or len(w['q'][0]) < 4:
            return w['N']
        g, nw = w['q'][2], w['q'][3]
        d = (nw * g[:, None]).sum(0) / g.sum() - w['N'].mean(0)
        if d @ d < .02:
            return w['N']
        n = np.cross(w['P'][1] - w['P'][0], w['P'][2] - w['P'][0])
        n /= max(np.linalg.norm(n), 1e-9)
        for k in (1.0, .7, .45, .25):       # normalna nie może odejść od ściany za daleko, bo ściana zrobiłaby się czarna
            N = w['N'] + d * k
            N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
            if (N @ n).min() > .45:
                return N
        return w['N']

    def maluj(s, grupa):
        """Liście w kolejności podziału; grupa[i] — bryła trójkąta wyjściowego. Zwraca P, N, materiał."""
        P, N, M = [], [], []
        reszta, bylo, poprz = np.zeros(6), None, None
        for i in range(s.korzen):
            if grupa[i] != bylo:
                reszta, bylo = np.zeros(6), grupa[i]
            stos = [i]
            while stos:
                w = s.w[stos.pop()]
                if w['dz']:
                    stos += [w['dz'][1], w['dz'][0]]
                    continue
                P.append(w['P'])
                N.append(s._nachyl(w))
                if w['n'] <= 0:
                    M.append(w['wl'] if poprz is None else poprz[1] if poprz[0] == grupa[i] else w['wl'])
                    continue
                m, g = w['q'][1], w['q'][2]
                ud = np.bincount(m, g, len(s.C)) / w['n']
                kand = np.flatnonzero(ud >= min(.12, ud.max()))
                # duży trójkąt widać osobno, więc bierze własną barwę; różnica przechodzi tylko między drobnymi
                duzy = np.linalg.norm(w['P'] - np.roll(w['P'], -1, 0), axis=1).max() > 2.2 * s.oko
                cel = w['sr'] + reszta * (not duzy)
                k = int(kand[((s.C[kand] - cel) ** 2).sum(1).argmin()])
                reszta = np.clip((cel - s.C[k]) * .85, -.7, .7) * (not duzy)
                M.append(k)
                poprz = (grupa[i], k)
        return np.array(P), np.array(N), np.array(M)


def widoczne(P, n, drzewo, D):
    """Trójkąty, do których z któregoś kierunku dochodzi wolny promień (sprawdzane w czterech punktach)."""
    f = drzewo.ray_cast
    ok = np.zeros(len(P), bool)
    for i, p in enumerate(P):
        s = p.mean(0)
        for q in (s, *(s * .4 + a * .6 for a in p)):
            for d in D:
                c = float(d @ n[i])
                if abs(c) < .05:
                    continue
                if f((q - d * .02).tolist(), (-d).tolist())[2] is None:
                    ok[i] = True
                    break
            if ok[i]:
                break
    return ok


# ------------------------------------------------------------------ całość
def zapisz(nr, P, N, M, nazwy):
    """Jedna siatka z własnymi normalnymi; do `lod/jacht-lodN.blend` i GLB."""
    V, w = np.unique(np.round(P.reshape(-1, 3), 4), axis=0, return_inverse=True)
    w = w.reshape(-1, 3)
    zle = (w[:, 0] == w[:, 1]) | (w[:, 1] == w[:, 2]) | (w[:, 0] == w[:, 2])
    w, N, M = w[~zle], N[~zle], M[~zle]
    me = bpy.data.meshes.new(f'Jacht oddalenie {nr}')
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(w.size)
    me.loops.foreach_set('vertex_index', w.astype(np.int32).ravel())
    me.polygons.add(len(w))
    me.polygons.foreach_set('loop_start', np.arange(0, w.size, 3, dtype=np.int32))
    uz = sorted(set(M.tolist()))
    for k in uz:
        me.materials.append(W.PALETA[nazwy[k]])
    me.polygons.foreach_set('material_index', np.searchsorted(uz, M).astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(w), bool))
    me.update(calc_edges=True)
    me.normals_split_custom_set(N.reshape(-1, 3).tolist())
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    WYJ.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(WYJ / f'jacht-lod{nr}.blend'), compress=True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=str(WYJ / f'jacht-tn-lod{nr}.glb'), export_format='GLB', use_selection=True, export_apply=True,
                              export_animations=False, export_lights=False, export_cameras=False)
    return len(w), len(V), len(uz)


def main(nr):
    q = POZIOMY[nr]
    t0 = time.time()
    czas = lambda co: print(f'> {time.time() - t0:5.1f} s  {co}', flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materialy.zbuduj(W.PALETA, prosto=True)
    R = Siatka('gra', bez=('Nazwa',))           # litery rozpadłyby się na przypadkowe plamki
    S = Siatka(q['z'], True, ('Nazwa',))
    nazwy = sorted(set(R.m) | set(S.m))
    numer = {n: i for i, n in enumerate(nazwy)}
    mr, ms = np.array([numer[n] for n in R.m]), np.array([numer[n] for n in S.m])
    czas(f'wzór {len(R.T)} trójkątów, bryły {len(S.T)} ({S.nb})')
    O, D, waga = promienie(R.V, q['krok'])
    tr, lr = pierwsze(R.drzewo, O, D)
    z = tr >= 0
    O, D, waga, tr, lr = O[z], D[z], waga[z], tr[z], lr[z]
    czas(f'promienie {len(z)}, w okręt {len(O)}')
    T, L = warstwy(S, O, D, lr, 5 * q['T'])
    czas(f'warstwy, średnio {(T >= 0).sum(1).mean():.1f}')
    # kara: przesunięcie w głąb i inne nachylenie; za dziurę dużo więcej
    n0 = R.n[tr] * -np.sign((R.n[tr] * D).sum(1, keepdims=True))
    n1 = S.n[T] * -np.sign((S.n[T] * D[:, None]).sum(2, keepdims=True))
    kara = .6 * np.minimum(1, np.abs(L - lr[:, None]) / q['T']) + .4 * (1 - np.clip((n1 * n0[:, None]).sum(2), 0, 1))
    kara = np.where(T >= 0, kara, 3.0)
    kara = np.concatenate([kara, np.full((len(T), 1), 3.0)], 1) * waga[:, None]
    jest, gl, bz = wybierz(S, T, kara, q['bryly'])
    dz = bz[np.arange(len(gl)), gl] < 0
    sr = lambda k: (kara[np.arange(len(gl)), k] * ~dz).sum() / (waga * ~dz).sum()
    czas(f'zostaje {jest.sum()} brył, dziury {dz.mean() * 100:.2f}% promieni, odejście {sr(gl):.3f} (przed wyborem {sr(np.zeros(len(gl), int)):.3f})')
    if 'opis' in sys.argv:                      # gdzie są dziury i co zajmuje budżet
        from collections import Counter
        c = Counter()
        for i in np.flatnonzero(dz):
            c[R.nazwy[R.b[tr[i]]]] += waga[i]
        w = waga.sum() / 100
        print(f'dziury już w bryłach: {(waga * (T[:, 0] < 0)).sum() / w:.2f}%')
        print('dziury:', ', '.join(f'{n} {k / w:.2f}%' for n, k in c.most_common(30)))
        c = Counter()
        for b in S.b[jest[S.b]]:
            c[S.nazwy[b]] += 1
        print('budżet:', ', '.join(f'{n} {k}' for n, k in c.most_common(45)))
    r = np.flatnonzero(~dz)
    t, l = T[r, gl[r]], L[r, gl[r]]
    # trójkąty bez próbek: czy na pewno znikąd ich nie widać
    mam = np.zeros(len(S.T), bool)
    mam[t] = True
    kand = np.flatnonzero(jest[S.b] & ~mam)
    zost = np.flatnonzero(jest[S.b])
    pom = BVHTree.FromPolygons(S.V.tolist(), S.T[zost].tolist(), all_triangles=True)
    mam[kand] = widoczne(S.P[kand], S.n[kand], pom, [d for d, _ in kierunki()])
    zost = np.flatnonzero(mam)
    czas(f'ścian widocznych {len(zost)} (bez próbek {int(mam[kand].sum())} z {len(kand)})')
    # próbki farby
    blisko = np.abs(l - lr[r]) < 3 * q['T']
    r, t, l = r[blisko], t[blisko], l[blisko]
    X = O[r] + D[r] * l[:, None]
    kol = np.argsort(t, kind='stable')
    t, X, m, g, nw = t[kol], X[kol], mr[tr[r[kol]]], waga[r[kol]], n0[r[kol]]
    a, b = np.searchsorted(t, zost), np.searchsorted(t, zost, 'right')
    probki = {i: (X[p:k], m[p:k], g[p:k], nw[p:k]) for i, (p, k) in enumerate(zip(a, b)) if k > p}
    C = barwy(nazwy)
    f = Farba(S.P[zost], S.N[zost], ms[zost], probki, C, q['oko'])
    f.dziel(q['razem'])
    P, N, M = f.maluj(S.b[zost])
    czas(f'farba: {len(P)} trójkątów')
    n, v, k = zapisz(nr, P, N, M, nazwy)
    ud = np.bincount(M, minlength=len(nazwy))
    print('materiały:', ', '.join(f'{nazwy[i]} {ud[i]}' for i in np.argsort(-ud)[:30] if ud[i]))
    czas(f'LOD{nr}: {n} trójkątów, {v} wierzchołków, {k} materiałów')


if __name__ == '__main__':
    main(int(sys.argv[sys.argv.index('--') + 1]))
