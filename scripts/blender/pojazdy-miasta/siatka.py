# POJAZDY MIASTA — bufor trójkątów i proste bryły (czysty numpy; Blender potrzebny dopiero do AO, napisów i podglądu).
# Układ pojazdu: +X przód, +Y lewa strona, +Z góra, metry, początek na gruncie pod środkiem (latające: spód kabiny).
# Każdy trójkąt niesie materiał, rodzaj światła i numer części ruchomej (koło, gondola, wirnik) — stałe na trójkącie.
import numpy as np

PI = np.pi
A = lambda *a: np.array(a, float)

# Materiały (numer idzie do bajtu w wierzchołku; barwy i połysk ma tabela strony `dema/pojazdy-miasta/dane.js`).
MATERIALY = ['lakier', 'ceramika', 'grafit', 'guma', 'stal', 'zloto', 'szyba', 'szybaPelna', 'polysk', 'czern',
             'skora', 'tapicerka', 'klosz', 'kloszTyl', 'pas', 'odblask', 'dach', 'ekran', 'lopata', 'ogien', 'smuga',
             'cialo', 'wlosy', 'tkanina', 'tkaninaDol',             # nowe dopisuj na końcu: gotowe zestawy niosą numery
             'pancerz', 'barwny', 'kompozyt', 'chrom', 'mieszek', 'szczotka', 'farba', 'pancerzSzary', 'zlotoPol']   # roboty
M = {n: i for i, n in enumerate(MATERIALY)}
# Światła: rodzaj mówi, które pole egzemplarza je zapala.
SWIATLA = ['brak', 'dzienne', 'glowne', 'tylne', 'stop', 'kierL', 'kierP', 'sygA', 'sygB', 'wnetrze', 'naped', 'akcent', 'tablica', 'cofania', 'pulpit', 'nawL', 'nawP', 'strob', 'znak', 'luk', 'zar']
S = {n: i for i, n in enumerate(SWIATLA)}
# Rodzaj ruchu części (tabela części modelu w manifeście).
RUCH = {'stala': 0, 'koloPrzod': 1, 'koloTyl': 2, 'gondola': 3, 'wirnik': 4, 'skret': 5, 'goleń': 6}


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def obrot(os, kat):
    """Macierz obrotu wokół osi (Rodrigues), kąt w stopniach."""
    k = norm(A(*os)); a = np.radians(kat); K = A([0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


class Siatka:
    def __init__(s, lod=0):
        s.lod = lod
        s.P, s.N, s.D, s.T = [], [], [], []  # (n,3,3), (n,3,3), (n,3): materiał, światło, część; (n,3): ton rogów
        s.czesci = [dict(nazwa='nadwozie', ruch='stala', os=[0, 0, 0])]
        s._cz = 0; s.naklejka = False       # naklejka: napisy i listwy na blasze, które nie zasłaniają światła otoczenia
        s._T = [(np.eye(3), np.zeros(3))]

    # ── stan ──
    def czesc(s, nazwa=None, ruch='stala', os=(0, 0, 0), **pola):
        """Przełącza numer części; bez nazwy wraca do nadwozia. Oś obrotu w układzie pojazdu."""
        if nazwa is None: s._cz = 0; return 0
        for i, c in enumerate(s.czesci):
            if c['nazwa'] == nazwa: s._cz = i; return i
        s.czesci.append(dict(nazwa=nazwa, ruch=ruch, os=[round(float(v), 4) for v in os], **pola)); s._cz = len(s.czesci) - 1
        return s._cz

    def wstaw(s, przes=(0, 0, 0), R=None):
        """Kontekst: przekształcenie brył dodawanych w środku."""
        s0 = s
        class K:
            def __enter__(k):
                R0, p0 = s0._T[-1]; Q = np.eye(3) if R is None else np.asarray(R, float)
                s0._T.append((R0 @ Q, p0 + R0 @ A(*przes)))
            def __exit__(k, *a): s0._T.pop()
        return K()

    # ── trójkąty ──
    def tr(s, P, mat, N=None, sw=0, ton=0.0, odwroc=False):
        P = np.asarray(P, float).reshape(-1, 3, 3)
        if not len(P): return
        f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); pole = np.linalg.norm(f, axis=-1)
        ok = pole > 1e-9
        if N is None: N = np.repeat(norm(f)[:, None], 3, 1)
        else: N = np.broadcast_to(np.asarray(N, float).reshape((-1, 3, 3) if np.asarray(N).ndim > 1 else (1, 1, 3)), P.shape)
        m = np.broadcast_to(np.asarray([M[mat]] if isinstance(mat, str) else mat, int).ravel(), len(P))
        w = np.broadcast_to(np.asarray([S[sw]] if isinstance(sw, str) else sw, int).ravel(), len(P))
        tn = np.asarray(ton, float); tn = np.broadcast_to(tn if tn.ndim == 2 else tn.reshape(-1, 1), (len(P), 3))
        P, N, m, w, tn = P[ok], N[ok], m[ok], w[ok], tn[ok]
        if odwroc: P, N, tn = P[:, ::-1], -N[:, ::-1], tn[:, ::-1]
        R, p = s._T[-1]
        if np.linalg.det(R) < 0: P, N, tn = P[:, ::-1], N[:, ::-1], tn[:, ::-1]
        s.P.append(P @ R.T + p); s.N.append(norm(N @ np.linalg.inv(R))); s.D.append(np.stack([m, w, np.full(len(P), s._cz + (128 if s.naklejka else 0))], 1)); s.T.append(np.array(tn))

    def kw(s, P, mat, N=None, sw=0, ton=0.0, odwroc=False):
        """Czworokąty (…,4,3), rogi przeciwnie do zegara od strony widza."""
        P = np.asarray(P, float).reshape(-1, 4, 3)
        if not len(P): return
        k = len(P)
        def dw(v): v = np.atleast_1d(v); return v if len(v) == 1 or isinstance(v[0], str) else np.concatenate([v.ravel(), v.ravel()])
        if N is None:
            # normalna całej ściany, nie każdego trójkąta osobno
            n = norm(np.cross(P[:, 2] - P[:, 0], P[:, 3] - P[:, 1])); N = np.repeat(n[:, None], 4, 1)
        else: N = np.broadcast_to(np.asarray(N, float).reshape((-1, 4, 3) if np.asarray(N).ndim > 1 else (1, 1, 3)), P.shape)
        T = np.concatenate([P[:, [0, 1, 2]], P[:, [0, 2, 3]]]); NT = np.concatenate([N[:, [0, 1, 2]], N[:, [0, 2, 3]]])
        tn = np.asarray(ton, float); tn = np.concatenate([tn[:, [0, 1, 2]], tn[:, [0, 2, 3]]]) if tn.ndim == 2 else dw(ton)
        s.tr(T, mat if isinstance(mat, str) else dw(mat), NT, sw if isinstance(sw, str) else dw(sw), tn, odwroc)

    def wielokat(s, P, mat, sw=0, ton=0.0, odwroc=False):
        P = np.asarray(P, float)
        s.tr([(P[0], P[i], P[i + 1]) for i in range(1, len(P) - 1)], mat, None, sw, ton, odwroc)

    def odbij(s, od):
        """Kopia trójkątów dodanych od znacznika `od` po drugiej stronie osi (y → −y)."""
        ile = len(s.P)
        for i in range(od, ile):
            O = A(1, -1, 1)
            s.P.append((s.P[i] * O)[:, ::-1]); s.N.append((s.N[i] * O)[:, ::-1]); s.D.append(s.D[i].copy()); s.T.append(s.T[i][:, ::-1])

    def przerzuc(s, od):
        """Trójkąty dodane od znacznika `od` przechodzą na drugą stronę osi (bez kopii)."""
        O = A(1, -1, 1)
        for i in range(od, len(s.P)): s.P[i] = (s.P[i] * O)[:, ::-1]; s.N[i] = (s.N[i] * O)[:, ::-1]; s.T[i] = s.T[i][:, ::-1]

    def znak(s): return len(s.P)

    def tablice(s):
        return np.concatenate(s.P), np.concatenate(s.N), np.concatenate(s.D), np.concatenate(s.T)

    def ile(s): return sum(len(p) for p in s.P)

    # ── bryły ──
    def pudlo(s, c, w, mat, faza=0.0, sw=0, ton=0.0, bez=''):
        """Prostopadłościan z jedną fazą i normalnymi ścian na jej brzegach (faza cieniuje się jak zaokrąglenie). `bez`: pomijane ściany z x X y Y z Z."""
        if 'zZ' in bez and not s.naklejka: s.naklejka = True; s.pudlo(c, w, mat, faza, sw, ton, bez); s.naklejka = False; return      # pas barwy otulający bryłę nie zasłania jej światła otoczenia
        c, h = A(*c), A(*w) / 2
        f = min(faza, *(h * .98)) if s.lod < 2 else 0
        g = h - f
        osie = [(0, 1, 2, 'xX'), (1, 2, 0, 'yY'), (2, 0, 1, 'zZ')]
        for a, b, d, lit in osie:
            for zn in (-1, 1):
                if lit[(zn + 1) // 2] in bez: continue
                q = np.zeros((4, 3)); q[:, a] = zn * h[a]
                rog = [(-1, -1), (1, -1), (1, 1), (-1, 1)] if zn > 0 else [(-1, -1), (-1, 1), (1, 1), (1, -1)]
                q[:, b] = [r[0] * g[b] for r in rog]; q[:, d] = [r[1] * g[d] for r in rog]
                s.kw(q + c, mat, None, sw, ton)
        if f <= 0: return
        e = np.eye(3)
        for a, b, d, _ in osie:                      # krawędzie równoległe do osi a
            for zb in (-1, 1):
                for zd in (-1, 1):
                    n1, n2 = e[b] * zb, e[d] * zd
                    p1, p2 = c + n1 * h[b] + n2 * g[d], c + n1 * g[b] + n2 * h[d]
                    u = e[a] * g[a]
                    q, n = [p1 - u, p1 + u, p2 + u, p2 - u], [n1, n1, n2, n2]
                    if zb * zd > 0: q, n = q[::-1], n[::-1]
                    s.kw([q], mat, [n], sw, ton)
        for zx in (-1, 1):
            for zy in (-1, 1):
                for zz in (-1, 1):
                    z = A(zx, zy, zz)
                    q = [c + z * A(h[0], g[1], g[2]), c + z * A(g[0], h[1], g[2]), c + z * A(g[0], g[1], h[2])]
                    n = [A(zx, 0, 0), A(0, zy, 0), A(0, 0, zz)]
                    if zx * zy * zz < 0: q, n = q[::-1], n[::-1]
                    s.tr([q], mat, [n], sw, ton)

    def obrotowa(s, prof, n, mat, os='z', c=(0, 0, 0), k0=0.0, k1=360.0, sw=0, ton=0.0, kat=32, odwroc=False, faza_kat=0.0):
        """Toczenie profilu [(promień, wysokość), …] wokół osi. Profil idzie z dołu do góry po zewnętrznej stronie (normalna na zewnątrz).
        Materiał, światło i ton mogą być listą na odcinek profilu; ton odcinka (a, b) przechodzi gładko."""
        prof = np.asarray(prof, float); m = len(prof) - 1
        th = np.radians(faza_kat + np.linspace(k0, k1, n + 1)); pelna = abs(k1 - k0 - 360) < 1e-6
        d = prof[1:] - prof[:-1]; nn = norm(np.stack([d[:, 1], -d[:, 0]], 1))          # normalna odcinka w (r, z)
        nA, nB = nn.copy(), nn.copy()
        for i in range(1, m):
            if nn[i - 1] @ nn[i] > np.cos(np.radians(kat)): nB[i - 1] = nA[i] = norm(nn[i - 1] + nn[i])
        if np.allclose(prof[0], prof[-1]) and nn[-1] @ nn[0] > np.cos(np.radians(kat)): nB[-1] = nA[0] = norm(nn[-1] + nn[0])
        cs, sn = np.cos(th), np.sin(th)
        def na(r, z, i): return np.stack([r * cs[i], r * sn[i], np.broadcast_to(z, np.shape(cs[i]))], -1)
        Q, NQ, mm, ww, tt = [], [], [], [], []
        I = np.arange(n)
        for j in range(m):
            (r0, z0), (r1, z1) = prof[j], prof[j + 1]
            Q.append(np.stack([na(r0, z0, I), na(r0, z0, I + 1), na(r1, z1, I + 1), na(r1, z1, I)], 1))
            NQ.append(np.stack([na(nA[j][0], nA[j][1], I), na(nA[j][0], nA[j][1], I + 1), na(nB[j][0], nB[j][1], I + 1), na(nB[j][0], nB[j][1], I)], 1))
            pole = lambda v: v[j] if isinstance(v, (list, tuple)) else v
            a, b = pole(mat), pole(sw)
            mm += [M[a] if isinstance(a, str) else a] * n; ww += [S[b] if isinstance(b, str) else b] * n; c_ = pole(ton); tt += [(c_[0], c_[0], c_[1], c_[1]) if isinstance(c_, tuple) else (c_,) * 4] * n
        Q, NQ = np.concatenate(Q), np.concatenate(NQ)
        if os == 'x': Q, NQ = Q[..., [2, 0, 1]], NQ[..., [2, 0, 1]]
        if os == 'y': Q, NQ = Q[..., [1, 2, 0]], NQ[..., [1, 2, 0]]
        s.kw(Q + A(*c), np.array(mm), NQ, np.array(ww), np.array(tt), odwroc)

    def walec(s, c, r, h, n, mat, os='z', faza=0.0, sw=0, ton=0.0, denka=True, r2=None):
        """Walec albo stożek ścięty od `c` wzdłuż osi, z fazą i denkami."""
        q = r if r2 is None else r2; f = 0 if s.lod > 1 else min(faza, h * .45, min(r, q) * .9)
        p = [(r, f), (q, h - f)]
        if f: p = [(r - f, 0)] + p + [(q - f, h)]
        elif not f: p = [(r, 0), (q, h)]
        if denka: p = [(0, 0)] + p + [(0, h)]
        s.obrotowa(p, n, mat, os, c, sw=sw, ton=ton, kat=60 if f else 32)

    def rura(s, pkt, r, n, mat, sw=0, zamknij=False, konce=True, splaszcz=1.0, ton=0.0):
        """Rura po łamanej z gładkim przekrojem; `r` liczba albo lista promieni."""
        P = np.asarray(pkt, float); k = len(P); r = np.broadcast_to(r, k)
        T = np.empty_like(P)
        T[1:-1] = P[2:] - P[:-2]; T[0] = P[1] - P[0]; T[-1] = P[-1] - P[-2]
        if zamknij: T[0] = T[-1] = P[1] - P[-2]
        T = norm(T); up = A(0, 0, 1) if abs(T[0][2]) < .9 else A(1, 0, 0)
        u = norm(np.cross(T[0], up)); R = []
        for i in range(k):
            u = norm(u - T[i] * (u @ T[i])); v = np.cross(T[i], u); R.append((u, v))
        th = np.arange(n) * 2 * PI / n
        kr = np.array([[P[i] + r[i] * (np.cos(a) * R[i][0] + splaszcz * np.sin(a) * R[i][1]) for a in th] for i in range(k)])
        no = np.array([[norm(np.cos(a) * R[i][0] * splaszcz + np.sin(a) * R[i][1]) for a in th] for i in range(k)])
        J = np.arange(n); J1 = (J + 1) % n
        for i in range(k - 1):
            s.kw(np.stack([kr[i, J], kr[i, J1], kr[i + 1, J1], kr[i + 1, J]], 1), mat, np.stack([no[i, J], no[i, J1], no[i + 1, J1], no[i + 1, J]], 1), sw, ton)
        if konce and not zamknij: s.wielokat(kr[0][::-1], mat, sw, ton); s.wielokat(kr[-1], mat, sw, ton)

    def loft(s, prz, mat, kat=35, denka=(True, True), sw=0, ton=0.0, zamkniete=True):
        """Bryła z przekrojów (k, n, 3); normalne gładkie poza załamaniami większymi niż `kat`. Zwrot ścian ustala się sam: na zewnątrz osi przekrojów."""
        P = np.asarray(prz, float); k, n = P.shape[:2]; J = np.arange(n if zamkniete else n - 1); J1 = (J + 1) % n
        if zamkniete:
            q, r = P[:-1], np.roll(P, -1, 1); w = np.cross(r[1:] - q, P[1:] - r[:-1]); c = P.mean(1); s_ = (q + r[:-1] + r[1:] + P[1:]) / 4 - ((c[:-1] + c[1:]) / 2)[:, None]
            if (w * s_).sum() < 0: P = P[:, ::-1]
        Q = np.concatenate([np.stack([P[i, J], P[i, J1], P[i + 1, J1], P[i + 1, J]], 1) for i in range(k - 1)])
        T = [Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]
        for c, war in ((P[0][::-1], denka[0]), (P[-1], denka[1])):
            if war and zamkniete:
                sr = c.mean(0); T.append(np.array([(sr, c[i], c[(i + 1) % n]) for i in range(n)]))
        T = np.concatenate(T)
        s.tr(T, mat, wygladz(T, kat), sw, ton)


def tnij(P, N, T, os, w):
    """Trójkąty (n,3,3) z normalnymi i tonem przecięte płaszczyzną `os` = w: żaden wynikowy nie leży po obu stronach."""
    d = P[..., os] - w; ok = (d.min(1) >= -1e-6) | (d.max(1) <= 1e-6); R = [(P[ok], N[ok], T[ok])]; P, N, T, d = P[~ok], N[~ok], T[~ok], d[~ok]
    if not len(P): return R[0]
    g = d > 0; sam = np.where(g.sum(1) == 1, g.argmax(1), (~g).argmax(1)); i = (sam[:, None] + np.arange(3)) % 3; w_ = np.arange(len(P))[:, None]; P, N, T, d = P[w_, i], N[w_, i], T[w_, i], d[w_, i]
    a, b = (d[:, 0] / (d[:, 0] - d[:, 1])), (d[:, 0] / (d[:, 0] - d[:, 2]))
    def m(X, f, j): f = f.reshape((-1,) + (1,) * (X.ndim - 2)); return X[:, 0] + (X[:, j] - X[:, 0]) * f
    pq = [(m(X, a, 1), m(X, b, 2)) for X in (P, N, T)]
    for f in (lambda X, p, q: (X[:, 0], p, q), lambda X, p, q: (p, X[:, 1], X[:, 2]), lambda X, p, q: (p, X[:, 2], q)): R.append(tuple(np.stack(f(X, *e), 1) for X, e in zip((P, N, T), pq)))
    P, N, T = (np.concatenate([r[j] for r in R]) for j in range(3)); return P, norm(N), T


def wygladz(T, kat=35):
    """Normalne rogów trójkątów (n,3,3): średnia ścian przy tym samym punkcie, których normalne różnią się o mniej niż `kat`."""
    T = np.asarray(T, float); f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); fn = norm(f)
    k = np.round(T.reshape(-1, 3) * 20000).astype(np.int64)
    _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.ravel()
    por = np.argsort(inv, kind='stable'); gr = np.split(por, np.flatnonzero(np.diff(inv[por])) + 1)
    N = np.repeat(fn[:, None], 3, 1).reshape(-1, 3); cs = np.cos(np.radians(kat))
    # waga: kąt przy wierzchołku razy pole
    e1, e2 = norm(T[:, [1, 2, 0]] - T), norm(T[:, [2, 0, 1]] - T)
    waga = (np.arccos(np.clip((e1 * e2).sum(-1), -1, 1)) * np.linalg.norm(f, axis=-1)[:, None]).ravel()
    ft = np.repeat(np.arange(len(T)), 3)
    for g in gr:
        if len(g) < 2: continue
        n = fn[ft[g]]; w = (n @ n.T > cs) * waga[g][None]
        N[g] = norm(w @ n)
    zle = np.linalg.norm(N, axis=-1) < .5
    if zle.any(): N[zle] = np.repeat(fn, 3, 0)[zle]
    return N.reshape(-1, 3, 3)
