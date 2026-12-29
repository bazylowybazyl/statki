# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA (stadiony, kasyna, hotele city buildera): zbieranie ścian i bryły podstawowe.

Układ budowli: 1 j. = 1 m, +Z góra, środek działki na gruncie, front −Y. Ściana ma normalną tam, skąd się na nią patrzy;
zwrot ustawiają wskazówki `kier` (wektor), `od` (punkt, od którego normalna ucieka) i `do` (punkt, ku któremu patrzy).
Czysty numpy; Blender potrzebny dopiero w `obiekt()`. Każda tafla (okno, drzwi, ekran, trybuna) niesie własne UV.
"""
import math
import numpy as np

PI = math.pi


def A(*v):
    return np.array(v, float)


def jedn(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def obrot(os, stopnie):
    """Macierz obrotu wokół osi (Rodrigues)."""
    k = jedn(A(*os)); a = math.radians(stopnie)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def normalna(P):
    """Normalna wielokąta (Newell) razy podwojone pole."""
    Q = np.roll(P, -1, 0)
    return np.array([np.sum((P[:, 1] - Q[:, 1]) * (P[:, 2] + Q[:, 2])), np.sum((P[:, 2] - Q[:, 2]) * (P[:, 0] + Q[:, 0])),
                     np.sum((P[:, 0] - Q[:, 0]) * (P[:, 1] + Q[:, 1]))])


# ------------------------------------------------------------------------------------------------ krzywe

def owal(a, b, n, wyk=2.4, cx=0.0, cy=0.0, t0=0.0, t1=2 * PI, zamk=True):
    """Superelipsa: n punktów co równy kąt parametru (zamk: bez powtórzenia pierwszego)."""
    t = np.linspace(t0, t1, n, endpoint=not zamk)
    c, s = np.cos(t), np.sin(t)
    return np.stack([cx + a * np.sign(c) * np.abs(c) ** (2 / wyk), cy + b * np.sign(s) * np.abs(s) ** (2 / wyk)], 1)


def katy_rowne(a, b, n, wyk=2.4, przesun=0.0):
    """Parametry t, przy których punkty superelipsy leżą co równą drogę (żebra i sektory równej szerokości)."""
    g = np.linspace(0, 2 * PI, 4001)
    P = owal(a, b, 4001, wyk, zamk=False)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    return np.interp((np.arange(n) + przesun) / n * d[-1], d, g)


def na_owalu(a, b, t, wyk=2.4):
    c, s = np.cos(t), np.sin(t)
    return np.stack([a * np.sign(c) * np.abs(c) ** (2 / wyk), b * np.sign(s) * np.abs(s) ** (2 / wyk)], -1)


def zaokr(x0, x1, y0, y1, r, n=4):
    """Prostokąt z zaokrąglonymi narożami, przeciwnie do zegara od prawego dolnego."""
    r = min(r, (x1 - x0) / 2 - 1e-3, (y1 - y0) / 2 - 1e-3)
    P = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            P.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(P)


def odsun(P, d, zamk=True):
    """Obrys przeciwnie do zegara odsunięty na zewnątrz o d (ścięcie na styk)."""
    P = np.asarray(P, float)
    if zamk:
        t1 = jedn(P - np.roll(P, 1, 0)); t2 = jedn(np.roll(P, -1, 0) - P)
    else:
        e = jedn(np.diff(P, axis=0)); t1 = np.vstack([e[:1], e]); t2 = np.vstack([e, e[-1:]])
    n1, n2 = np.stack([t1[:, 1], -t1[:, 0]], 1), np.stack([t2[:, 1], -t2[:, 0]], 1)
    m = jedn(n1 + n2)
    return P + m * (np.asarray(d, float).reshape(-1, 1) if np.ndim(d) else d) / np.maximum(np.sum(m * n2, 1, keepdims=True), 0.35)


def krzywa(W, n):
    """Gładka krzywa Catmulla–Roma przez punkty W, n odcinków na przęsło."""
    W = np.asarray(W, float); Q = np.vstack([2 * W[:1] - W[1:2], W, 2 * W[-1:] - W[-2:-1]]); out = []
    for i in range(len(W) - 1):
        p0, p1, p2, p3 = Q[i:i + 4]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.vstack(out + [W[-1]])


def z_wys(P, z):
    """Punkty 2D na wysokości z (liczba albo tablica)."""
    P = np.asarray(P, float)
    return np.concatenate([P, np.broadcast_to(np.asarray(z, float).reshape(-1, 1) if np.ndim(z) else np.full((len(P), 1), float(z)), (len(P), 1))], 1)


# ------------------------------------------------------------------------------------------------ zbieranie ścian

BEZ_WNETRZA = ('w-', 'szyba', 'szklo', 'okno', 'drzwi', 'zarow', 'bebny', 'ekran', 'neon', 'linia', 'lampa', 'obrys', 'strumien', 'woda', 'tyl-')      # świecą same albo przepuszczają światło


class Siatka:
    def __init__(s, nazwa='glowny'):
        s.nazwa = nazwa
        s.wn = False             # wnętrze za szybą: zwykłe materiały dostają przedrostek `w-` (eksport wypieka na nich światło lamp budowli)
        s.F = []                 # (punkty, materiał, gładka, uv | None, grupa, normalne | None, metry faktury | None)
        s.g = 0
        s._T = [(np.eye(3), np.zeros(3))]

    # — przekształcenie brył dodawanych w środku `with s.wstaw(...)`
    def wstaw(s, przes=(0, 0, 0), kat=0.0, R=None, skala=1.0):
        s0 = s
        Q = (obrot((0, 0, 1), kat) if R is None else np.asarray(R, float)) * skala

        class K:
            def __enter__(k):
                R0, p0 = s0._T[-1]; s0._T.append((R0 @ Q, p0 + R0 @ A(*przes))); return s0

            def __exit__(k, *a):
                s0._T.pop()
        return K()

    def grupa(s):
        s.g += 1
        return s.g

    def trojkaty(s):
        return sum(len(f[0]) - 2 for f in s.F)

    def lico(s, P, mat, kier=None, od=None, do=None, gl=False, uv=None, grupa=None, nor=None, met=None):
        """Jeden wielokąt. uv: tablica (k,2), True = tafla 0..1 (czworokąt). nor: własne normalne narożników (k,3), wyznaczają też stronę ściany.
        met: położenie w metrach dla faktury (k,2); bez niego eksport rzutuje ścianę na oś."""
        P = np.asarray(P, float)
        if s.wn and not mat.startswith(BEZ_WNETRZA): mat = 'w-' + mat
        U = None; N = None if nor is None else np.asarray(nor, float); M = None if met is None else np.asarray(met, float)
        if uv is True:
            U = np.array(((0, 0), (1, 0), (1, 1), (0, 1)), float) if len(P) == 4 else None
        elif uv is not None:
            U = np.asarray(uv, float)
        k = [i for i in range(len(P)) if np.sum((P[i] - P[i - 1]) ** 2) > 1e-9]
        if len(k) < 3: return
        if len(k) < len(P): P = P[k]; U, N, M = (T[k] if T is not None else None for T in (U, N, M))
        n = normalna(P)
        if np.dot(n, n) < 1e-14: return
        h = N.sum(0) if N is not None else A(*kier) if kier is not None else P.mean(0) - A(*od) if od is not None else A(*do) - P.mean(0) if do is not None else None
        if h is not None and np.dot(n, h) < 0: P = P[::-1]; U, N, M = (T[::-1] if T is not None else None for T in (U, N, M))
        R, p = s._T[-1]
        P = P @ R.T + p
        if N is not None: N = jedn(N @ R.T)
        if np.linalg.det(R) < 0: P = P[::-1]; U, N, M = (T[::-1] if T is not None else None for T in (U, N, M))
        s.F.append((P, mat, gl, U, s.g if grupa is None else grupa, N, M))

    def plat(s, G, mat, kier=None, od=None, do=None, gl=True, uv=None, tafle=False, zi=False, zj=False, ostro=False):
        """Powierzchnia z siatki punktów G (n, m, 3). mat: nazwa albo funkcja(i, j) → nazwa | None.
        Zwrot wspólny dla całego płata (suma po polach). tafle: każde pole = osobna tafla z UV 0..1.
        uv: tablica (n, m, 2) albo 'pas' — u 0..1 wzdłuż całego pasa (także zamkniętego), v rośnie o 1 na rząd (neony, ekrany)."""
        G = np.asarray(G, float); n, m = G.shape[:2]; s.grupa()
        ii = range(n if zi else n - 1); jj = range(m if zj else m - 1)
        if isinstance(uv, str):
            H_ = np.concatenate([G, G[:, :1]], 1) if zj else G; d = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(H_, axis=1), axis=2), 1)], 1); d = d / np.maximum(d[:, -1:], 1e-9)
            U = np.stack([d, np.broadcast_to(np.arange(n, dtype=float)[:, None], d.shape)], 2)
        else: U = None if uv is None or uv is True else np.asarray(uv, float)
        Q, S = [], 0.0
        for i in ii:
            for j in jj:
                i2, j2 = (i + 1) % n, (j + 1) % m
                P = np.array([G[i, j], G[i2, j], G[i2, j2], G[i, j2]])
                nn = normalna(P)
                if kier is not None: S += np.dot(nn, kier)
                elif od is not None: S += np.dot(nn, P.mean(0) - A(*od))
                elif do is not None: S += np.dot(nn, A(*do) - P.mean(0))
                Q.append((i, j, i2, j2, P))
        odw = S < 0
        for i, j, i2, j2, P in Q:
            mt = mat(i, j) if callable(mat) else mat
            if mt is None: continue
            # tafla: u wzdłuż j, v wzdłuż i (i rośnie w górę)
            Uq = np.array(((0, 0), (0, 1), (1, 1), (1, 0)), float) if tafle else None if U is None else np.array([U[i, j], U[i2, j], U[i2, j + 1 if U.shape[1] > m else j2], U[i, j + 1 if U.shape[1] > m else j2]])
            if odw: P = P[::-1]; Uq = Uq[::-1] if Uq is not None else None
            if tafle or ostro: s.grupa()
            s.lico(P, mt, gl=gl and not (tafle or ostro), uv=Uq)

    def pas(s, P, Q, mat, **k):
        """Wstęga między łamanymi P (dół) i Q (góra)."""
        s.plat(np.stack([np.asarray(P, float), np.asarray(Q, float)]), mat, **k)

    # ---------------------------------------------------------------- bryły
    def bryla(s, P, z0, z1, mat, gora=None, dol=None, gl=False, maty=None):
        """Obrys (przeciwnie do zegara) wyciągnięty w pionie; gora / dol — materiał albo None; maty: {nr boku: materiał | None}."""
        P = np.asarray(P, float); n = len(P); s.grupa()
        for i in range(n):
            m = maty.get(i, mat) if maty else mat
            if m is None: continue
            a, b = P[i], P[(i + 1) % n]
            s.lico([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], m, gl=gl)
        if gora: s.grupa(); s.lico(z_wys(P, z1), gora, kier=(0, 0, 1))
        if dol: s.grupa(); s.lico(z_wys(P, z0), dol, kier=(0, 0, -1))

    def skrzynka(s, x0, x1, y0, y1, z0, z1, mat, gora=True, dol=None, bez=''):
        """bez: boki, których nie ma (S, E, N, W); gora: True = ten sam materiał."""
        s.bryla([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, mat, gora=mat if gora is True else gora, dol=dol,
                maty={i: None for i, k in enumerate('SENW') if k in bez})

    def obrotowa(s, x, y, prof, n, mat=None, gl=True, faza=0.0, kat=2 * PI):
        """Bryła obrotowa: prof = [(r, z, materiał odcinka do następnego punktu)] idąc od dołu / środka na zewnątrz i w górę."""
        pel = kat > 2 * PI - 1e-6
        a = faza + np.arange(n if pel else n + 1) * kat / n; c, q = np.cos(a), np.sin(a)
        for k in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[k][:2], prof[k + 1][:2]; m = prof[k][2] if len(prof[k]) > 2 else mat
            if m is None: continue
            s.grupa()
            if abs(z1 - z0) < 1e-6 and min(r0, r1) < 1e-6 and pel:
                r = max(r0, r1); s.lico(np.stack([x + r * c, y + r * q, np.full(len(a), z0)], 1), m, kier=(0, 0, 1 if r1 < r0 else -1)); continue
            P0, P1 = np.stack([x + r0 * c, y + r0 * q, np.full(len(a), float(z0))], 1), np.stack([x + r1 * c, y + r1 * q, np.full(len(a), float(z1))], 1)
            plaski = abs(z1 - z0) < 1e-6
            for i in range(n):
                j = (i + 1) % len(a); s.lico([P0[i], P0[j], P1[j], P1[i]], m, gl=gl and not plaski)

    def rura(s, P, r, mat, n=6, kap=(False, False), gl=True, faza=0.0):
        """Rura o promieniu r (liczba albo tablica) po łamanej 3D."""
        P = np.asarray(P, float); s.grupa(); r = np.broadcast_to(np.asarray(r, float), len(P))
        T = jedn(np.vstack([P[1:2] - P[:1], P[2:] - P[:-2], P[-1:] - P[-2:-1]])) if len(P) > 2 else jedn(np.vstack([P[1:] - P[:1]] * 2))
        u = np.cross((0, 0, 1) if abs(T[0][2]) < .95 else (1, 0, 0), T[0]); K = []
        for p, t, q in zip(P, T, r):
            u = jedn(u - t * np.dot(u, t)); v = np.cross(t, u); a = faza + np.arange(n) * 2 * PI / n
            K.append(p + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * q)
        for A0, B0 in zip(K, K[1:]):
            for i in range(n):
                j = (i + 1) % n; s.lico([A0[i], A0[j], B0[j], B0[i]], mat, gl=gl)
        if kap[0]: s.grupa(); s.lico(K[0], mat, kier=tuple(-T[0]))
        if kap[1]: s.grupa(); s.lico(K[-1], mat, kier=tuple(T[-1]))

    def belka(s, p0, p1, w, h=None, mat='rama', kap=False, gora=None):
        """Prostopadłościan między punktami; w — poziomo, h — w pionie."""
        p0, p1 = A(*p0), A(*p1); t = jedn(p1 - p0); h = h or w; s.grupa()
        u = A(1, 0, 0) if abs(t[2]) > .95 else jedn(np.cross((0, 0, 1), t)); v = np.cross(t, u)
        c = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        K0, K1 = [p0 + u * a + v * b for a, b in c], [p1 + u * a + v * b for a, b in c]; sr = (p0 + p1) / 2
        for i in range(4):
            j = (i + 1) % 4; s.lico([K0[i], K0[j], K1[j], K1[i]], gora if gora and i == 2 else mat, od=tuple(sr))
        if kap: s.lico(K0, mat, kier=tuple(-t)); s.lico(K1, mat, kier=tuple(t))

    def listwa(s, P, w, h, mat, zamk=False, gora=None, konce=True):
        """Listwa leżąca na nawierzchni wzdłuż łamanej 3D (wierzch i dwa boki)."""
        P = np.asarray(P, float); L, Rr = odsun(P[:, :2], -w / 2, zamk), odsun(P[:, :2], w / 2, zamk); z = P[:, 2]
        z0L, z0R, z1L, z1R = z_wys(L, z), z_wys(Rr, z), z_wys(L, z + h), z_wys(Rr, z + h); g = gora or mat
        s.plat(np.stack([z1L, z1R]), g, kier=(0, 0, 1), gl=False, zj=zamk)
        if h > 0.02:
            s.plat(np.stack([z0R, z1R]), mat, od=tuple(P.mean(0)) if zamk else None, gl=False, zj=zamk) if zamk else [s.lico([z0R[i], z0R[i + 1], z1R[i + 1], z1R[i]], mat) for i in range(len(P) - 1)]
            if zamk: s.plat(np.stack([z0L, z1L]), mat, do=tuple(P.mean(0)), gl=False, zj=True)
            else: [s.lico([z0L[i + 1], z0L[i], z1L[i], z1L[i + 1]], mat) for i in range(len(P) - 1)]
            if konce and not zamk:
                s.lico([z0L[0], z0R[0], z1R[0], z1L[0]], mat, kier=tuple(P[0] - P[1])); s.lico([z0L[-1], z0R[-1], z1R[-1], z1L[-1]], mat, kier=tuple(P[-1] - P[-2]))

    # ---------------------------------------------------------------- do Blendera
    def obiekt(s, nazwa, material, kat_ostry=48.0, os=None):
        """Obiekt Blendera: wierzchołki spawane, krawędzie ostre między grupami i powyżej kąta. os — początek obiektu (oś ruchu)."""
        import bpy
        o0 = np.zeros(3) if os is None else A(*os)
        ile = [len(f[0]) for f in s.F]; P = np.concatenate([f[0] for f in s.F]) - o0
        _, idx, inv = np.unique(np.round(P * 5000).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        mats = []; sc, mi, gl, gr, uv, nrm, met = [], [], [], [], [], [], []; k = 0; metry = any(f[6] is not None for f in s.F)
        for (pp, mat, g, u, grupa, nn, mm), m in zip(s.F, ile):
            w = inv[k:k + m]; k += m
            z = [i for i in range(m) if w[i] != w[i - 1]]
            if len(z) < 3 or len(set(w[z].tolist())) < 3: continue
            if mat not in mats: mats.append(mat)
            sc.append(w[z].tolist()); mi.append(mats.index(mat)); gl.append(bool(g)); gr.append(grupa); uv.append(np.zeros((len(z), 2)) if u is None else u[z]); nrm.append(np.zeros((len(z), 3)) if nn is None else nn[z]); met.append(np.zeros((len(z), 2)) if mm is None else mm[z])
        me = bpy.data.meshes.new(nazwa); me.from_pydata(P[idx].tolist(), [], sc)
        me.polygons.foreach_set('material_index', np.array(mi, np.int32)); me.polygons.foreach_set('use_smooth', np.array(gl, bool))
        ul = me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', np.concatenate(uv).astype(np.float32).ravel())
        if metry: um = me.uv_layers.new(name='metry'); um.data.foreach_set('uv', np.concatenate(met).astype(np.float32).ravel())
        for m in mats: me.materials.append(material(m))
        # krawędzie ostre
        nl = len(me.loops); le = np.empty(nl, np.int32); me.loops.foreach_get('edge_index', le)
        lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt); lp = np.repeat(np.arange(len(lt)), lt)
        nf = np.empty(len(lt) * 3, np.float32); me.polygons.foreach_get('normal', nf); nf = nf.reshape(-1, 3)
        kol = np.argsort(le, kind='stable'); le2, lp2 = le[kol], lp[kol]; pocz = np.flatnonzero(np.r_[True, le2[1:] != le2[:-1]]); lic = np.diff(np.r_[pocz, nl])
        ostre = np.ones(len(me.edges), bool); dw = lic == 2; a, b = lp2[pocz[dw]], lp2[pocz[dw] + 1]; G_, L_ = np.array(gr), np.array(gl)
        ostre[le2[pocz[dw]]] = ~((G_[a] == G_[b]) & L_[a] & L_[b] & (np.sum(nf[a] * nf[b], 1) > math.cos(math.radians(kat_ostry))))
        at = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE'); at.data.foreach_set('value', ostre)
        me.update(); nrm = np.concatenate(nrm)
        if np.any(nrm): me.normals_split_custom_set([tuple(v) for v in nrm])               # wektor zerowy zostawia normalną policzoną z krawędzi
        ob = bpy.data.objects.new(nazwa, me); ob.location = o0
        return ob
