# PARKI I WESOŁE MIASTECZKO — bufor trójkątów, bryły i zapis GLB w umowie tn-1 (czysty numpy, bez Blendera).
# Układ modelu: metry, +Z góra, początek na gruncie pośrodku, front −Y. Każdy narożnik niesie komplet danych materiału
# `materialTn`: pozycja, normalna, uv [m], uv1 (tafla 0…1), barwa, rola, id, par, numer ruchu — 19 liczb. Umowa: `scripts/blender/budowle_osobne_tn.py`.
import json, math, struct
import numpy as np

PI = math.pi
A = lambda *a: np.array(a, float)
PALETA = ('okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia', 'meble', 'panel-pv', 'swiatlo',
          'szklo', 'drzwi', 'swietlik', 'zielen', 'ekran', 'szyld', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna',
          'okno-biuro', 'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy')
R = {n: i for i, n in enumerate(PALETA)}
J1 = (1.0, 1.0, 1.0)
# materiał → (rola, barwa liniowo, par, krok szprosów tafli [m] albo None)
MAT = {
    'biel':     ('okladzina', (.93, .86, .75), J1, None),        # ciepła ceramika Terra Novy, z cienkimi szwami płyt
    'biel2':    ('okladzina', (.76, .70, .61), J1, None),
    'gladka':   ('meble', (.90, .84, .74), J1, None),            # ta sama ceramika bez szwów: skorupy, wagony, małe rzeczy
    'gladka2':  ('meble', (.62, .58, .51), J1, None),
    'grafit':   ('grafit', (.082, .088, .096), J1, None),
    'zloto':    ('zloto', (.857, .558, .13), J1, None),
    'metal':    ('urzadzenia', (.62, .65, .68), (1., 0., 0.), None),
    'turkus':   ('meble', (.035, .27, .27), J1, None),
    'turkus2':  ('meble', (.11, .46, .44), J1, None),
    'koral':    ('meble', (.72, .17, .085), J1, None),
    'miod':     ('meble', (.80, .42, .085), J1, None),
    'skora':    ('meble', (.52, .33, .22), J1, None),
    'granat':   ('meble', (.028, .055, .13), J1, None),
    'drewno':   ('meble', (.36, .21, .105), J1, None),           # jasne drewno siedzisk i pomostów
    'plyty':    ('nawierzchnia', (.52, .48, .42), J1, None),
    'beton':    ('wneka', (.55, .52, .47), (0., 0., 0.), None),
    'szklo':    ('szklo', (.055, .15, .16), J1, None),
    'woda':     ('szklo', (.012, .10, .115), J1, None),
    'lisc':     ('zielen', (.055, .13, .04), J1, None),
    'trawa':    ('zielen', (.062, .115, .046), J1, None),
    'kwiat':    ('meble', (.86, .42, .50), J1, None),
    'piana':    ('swiatlo', (.62, .80, .84), (.035, 0., 1.), None),       # strugi wody: w dzień jak ceramika, nocą lekko podświetlone
    'okno':     ('okno-biuro', (.071, .074, .085), None, 1.6),
    'szkloHali': ('szklo-hali', (.071, .074, .085), None, 1.6),
    'drzwi':    ('drzwi', (.071, .074, .085), None, 1.2),
    'lampa':    ('swiatlo', (.95, .72, .44), (.70, .32, .68), None),      # oprawy
    'linia':    ('swiatlo', (1., .74, .42), (.42, .30, .60), None),       # cienkie linie światła przy ziemi i pod dachami
    'liniaT':   ('swiatlo', (.20, .86, .90), (.36, .30, .60), None),      # to samo, turkus: brzegi wody, tor
    'basen':    ('swiatlo', (.05, .46, .50), (.10, .10, 1.), None),       # podświetlone dno
}
KOL = 19


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def obrot(os, kat):
    k = norm(A(*os)); K = A([0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0])
    return np.eye(3) + math.sin(kat) * K + (1 - math.cos(kat)) * K @ K


def krzywa(P, n, zamknieta=False):
    """Gładka krzywa Catmulla–Roma przez punkty, n próbek co równą drogę."""
    P = np.asarray(P, float); m = len(P)
    if zamknieta: Q = np.concatenate([P[-1:], P, P[:2]]); k = m
    else: Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]]); k = m - 1
    u = np.linspace(0, k, k * 40 + 1); i = np.minimum(u.astype(int), k - 1); t = (u - i)[:, None]
    a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
    X = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
    s = np.concatenate([[0], np.linalg.norm(np.diff(X, axis=0), axis=1).cumsum()])
    q = np.linspace(0, s[-1], n + (1 if zamknieta else 0)); W = np.stack([np.interp(q, s, X[:, j]) for j in range(X.shape[1])], 1)
    return W[:-1] if zamknieta else W


def ramy(P, zamknieta=False, gora=None):
    """Rama wzdłuż łamanej: T, bok, góra. Bez `gora` góra jest najbliższa pionowi."""
    P = np.asarray(P, float)
    if zamknieta: T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    else: T = np.gradient(P, axis=0)
    T = norm(T); U = np.broadcast_to(A(0, 0, 1) if gora is None else np.asarray(gora, float), P.shape).copy()
    zle = np.abs((T * U).sum(1)) > .985
    if zle.any(): U[zle] = A(1, 0, 0) if abs(T[zle][0][0]) < .9 else A(0, 1, 0)
    B = norm(np.cross(U, T)); return T, B, np.cross(T, B)


class Siatka:
    def __init__(s, lod=0): s.lod, s.cz, s._M, s.ruch, s._ruch = lod, [], [(np.eye(3), np.zeros(3))], [], 0

    # ── stan ──
    def wstaw(s, przes=(0, 0, 0), kat=0.0, M=None, skala=1.0):
        """`with s.wstaw((x, y, z), kat):` — bryły w środku stoją w przesuniętym i obróconym układzie."""
        class K:
            def __enter__(k):
                M0, p0 = s._M[-1]; Q = (obrot((0, 0, 1), kat) if M is None else np.asarray(M, float)) * skala; s._M.append((M0 @ Q, p0 + M0 @ A(*przes))); return s
            def __exit__(k, *a): s._M.pop()
        return K()

    def czesc(s, **opis):
        """`with s.czesc(typ='obrot', srodek=…, os=…, okres=…):` — bryły w środku ruszają się według wpisu `ruch` modelu (`ruchTn.js`).
        Bez opisu, za to z `nr`, dokłada do istniejącego wpisu."""
        class K:
            def __enter__(k):
                k.przed = s._ruch
                if 'nr' in opis: s._ruch = opis['nr']
                else: s.ruch.append(dict(zakres=0, postoj=0, rodzic=0, cien=False, **opis)); s._ruch = len(s.ruch)
                return s._ruch
            def __exit__(k, *a): s._ruch = k.przed
        return K()

    def ile(s): return sum(len(c) for c in s.cz) // 3

    # ── trójkąty ──
    def tr(s, P, mat, N=None, uv1=None, par=None, ident=0, barwa=None, uv0=None):
        P = np.asarray(P, float).reshape(-1, 3, 3)
        if not len(P): return
        f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); pole = np.linalg.norm(f, axis=1); ok = pole > 1e-8
        M, p = s._M[-1]; rola, kol, par0, _ = MAT[mat]; fn = norm(f)
        N = np.repeat(fn[:, None], 3, 1) if N is None else norm(np.broadcast_to(np.asarray(N, float).reshape((-1, 3, 3) if np.size(N) > 3 else (1, 1, 3)), P.shape))
        X = P @ M.T + p; NX = norm(N @ np.linalg.inv(M)); FX = norm(fn @ np.linalg.inv(M))
        W = np.zeros((len(P), 3, KOL)); W[..., 0:3] = X; W[..., 3:6] = NX
        if uv0 is None:
            os = np.argmax(np.abs(FX), 1)[:, None]; W[..., 6] = np.where(os == 0, X[..., 1], X[..., 0]); W[..., 7] = np.where(os == 2, X[..., 1], X[..., 2])
        else: W[..., 6:8] = np.asarray(uv0, float).reshape(-1, 3, 2)
        if uv1 is not None: W[..., 8:10] = np.asarray(uv1, float).reshape(-1, 3, 2)
        W[..., 10:13] = kol if barwa is None else (np.asarray(barwa, float).reshape(-1, 3, 3) if np.ndim(barwa) > 1 else barwa)
        W[..., 13] = R[rola]; W[..., 14] = np.asarray(ident, float).reshape(-1, 1) if np.ndim(ident) else ident
        W[..., 15:18] = (par0 or J1) if par is None else (np.asarray(par, float).reshape(-1, 1, 3) if np.ndim(par) > 1 else par)
        W[..., 18] = s._ruch; s.cz.append(W[ok].reshape(-1, KOL))

    def kw(s, Q, mat, N=None, uv1=None, **k):
        """Czworokąty (n, 4, 3), rogi przeciwnie do zegara od strony widza."""
        Q = np.asarray(Q, float).reshape(-1, 4, 3); i = [0, 1, 2, 0, 2, 3]
        if N is None: n = norm(np.cross(Q[:, 2] - Q[:, 0], Q[:, 3] - Q[:, 1])); N = np.repeat(n[:, None], 4, 1)
        else: N = np.broadcast_to(np.asarray(N, float).reshape((-1, 4, 3) if np.size(N) > 3 else (1, 1, 3)), Q.shape)
        for q in ('ident',):
            if np.ndim(k.get(q, 0)): k[q] = np.repeat(np.asarray(k[q]), 2)
        if k.get('par') is not None and np.ndim(k['par']) > 1: k['par'] = np.repeat(np.asarray(k['par'], float), 2, 0)
        s.tr(Q[:, i], mat, N[:, i], None if uv1 is None else np.broadcast_to(np.asarray(uv1, float).reshape(-1, 4, 2), (len(Q), 4, 2))[:, i], **k)

    def tafla(s, Q, mat, krok=None):
        """Okna i drzwi: jeden czworokąt (lewy dół, prawy dół, prawy górny, lewy górny), szprosy co `krok` m, własne id."""
        Q = np.asarray(Q, float).reshape(-1, 4, 3); W = np.linalg.norm(Q[:, 1] - Q[:, 0], axis=1); H = np.linalg.norm(Q[:, 3] - Q[:, 0], axis=1)
        k = krok or MAT[mat][3]; n = np.maximum(1, np.round(W / k)); c = Q.mean(1); ident = 1 + (np.abs(np.round(c[:, 0] * 131 + c[:, 1] * 7919 + c[:, 2] * 104729)).astype(np.int64) % 1048573)
        s.kw(Q, mat, uv1=[(0, 1), (1, 1), (1, 0), (0, 0)], par=np.stack([W, H, n], 1), ident=ident.astype(float))

    # ── bryły ──
    def siec(s, G, mat, zu=False, zv=False, odwroc=False, gladko=True, od=None, **k):
        """Powierzchnia z siatki punktów G (nu, nv, 3): normalne wygładzone z sąsiadów. zu / zv — domknięta w u / v. Prawa strona zależy od
        kolejności punktów (`odwroc` ją zmienia); z `od` — punktami wewnątrz bryły — ustawia się sama, na zewnątrz."""
        G = np.asarray(G, float); nu, nv = G.shape[:2]
        du = np.roll(G, -1, 0) - np.roll(G, 1, 0); dv = np.roll(G, -1, 1) - np.roll(G, 1, 1)
        if not zu: du[0], du[-1] = G[1] - G[0], G[-1] - G[-2]
        if not zv: dv[:, 0], dv[:, -1] = G[:, 1] - G[:, 0], G[:, -1] - G[:, -2]
        N = norm(np.cross(du, dv))
        # biegun: pierwszy i ostatni rząd ściągnięty do punktu bierze normalną sąsiada
        for a, b in ((0, 1), (-1, -2)):
            if np.linalg.norm(G[a] - G[a][:1], axis=1).max() < 1e-6: N[a] = norm(N[b].mean(0))
            if np.linalg.norm(G[:, a] - G[:1, a], axis=1).max() < 1e-6: N[:, a] = norm(N[:, b].mean(0))
        if od is not None: odwroc = float((N * (G - np.asarray(od, float))).sum()) < 0
        i = np.arange(nu if zu else nu - 1); j = np.arange(nv if zv else nv - 1); I, K = np.meshgrid(i, j, indexing='ij'); I, K = I.ravel(), K.ravel(); I1, K1 = (I + 1) % nu, (K + 1) % nv
        q = lambda X: np.stack([X[I, K], X[I1, K], X[I1, K1], X[I, K1]], 1)
        Q, NQ = q(G), q(N)
        if odwroc: Q, NQ = Q[:, ::-1], -NQ[:, ::-1]
        s.kw(Q, mat, NQ if gladko else None, **k)

    def pudlo(s, x, y, z, sx, sy, sz, mat, kat=0.0, faza=0.0, gora=None, spod=False):
        """Prostopadłościan: środek x, y, spód z. `faza` ścina górne i pionowe krawędzie (cieniuje się jak zaokrąglenie)."""
        f = min(faza, sx * .45, sy * .45, sz * .45) if s.lod == 0 else 0
        hx, hy = sx / 2, sy / 2; ob = [(-hx + f, -hy), (hx - f, -hy), (hx, -hy + f), (hx, hy - f), (hx - f, hy), (-hx + f, hy), (-hx, hy - f), (-hx, -hy + f)] if f else [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
        with s.wstaw((x, y, z), kat): s.slup(ob, 0, sz, mat, gora, faza=f, spod=spod)

    def slup(s, obrys, z0, z1, mat, gora=None, faza=0.0, spod=False, zwez=1.0):
        """Wyciągnięty obrys wypukły (n, 2), przeciwnie do zegara."""
        o = np.asarray(obrys, float); n = len(o); c = o.mean(0); g = c + (o - c) * zwez; zg = z1 - faza
        a, b = np.column_stack([o, np.full(n, z0)]), np.column_stack([g, np.full(n, zg)]); i = np.arange(n); j = (i + 1) % n
        s.kw(np.stack([a[i], a[j], b[j], b[i]], 1), mat)
        if faza > 0:
            w = np.abs(g - c).max(0); t = np.column_stack([c + (g - c) * np.maximum(1 - faza / np.maximum(w, 1e-6), 0), np.full(n, z1)]); s.kw(np.stack([b[i], b[j], t[j], t[i]], 1), mat); b = t
        s.tr(np.stack([np.broadcast_to(b[0], (n - 2, 3)), b[1:-1], b[2:]], 1), gora or mat)
        if spod: s.tr(np.stack([np.broadcast_to(a[0], (n - 2, 3)), a[2:], a[1:-1]], 1), mat)

    def plyta(s, obrys, z, mat, h=0.0, mat_bok=None):
        """Dowolny wielokąt poziomy (uszy), z bokiem o wysokości h w dół."""
        o = np.asarray(obrys, float)
        if pole2(o) < 0: o = o[::-1]
        T = uszy(o); P = np.column_stack([o, np.full(len(o), z)]); s.tr(P[T], mat, (0, 0, 1))
        if h: q = np.roll(P, -1, 0); d = A(0, 0, h); s.kw(np.stack([P - d, q - d, q, P], 1), mat_bok or mat)

    def pierscien(s, wew, zew, z, mat, h=0.0, mat_bok=None, hw=None):
        """Pas między dwoma obrysami o tej samej liczbie punktów (poziomy), z bokami w dół: zewnętrznym h, wewnętrznym hw."""
        a, b = (np.column_stack([np.asarray(q, float), np.full(len(q), z)]) for q in (wew, zew)); a1, b1 = np.roll(a, -1, 0), np.roll(b, -1, 0); s.kw(np.stack([b, b1, a1, a], 1), mat, (0, 0, 1))
        if h: d = A(0, 0, h); s.kw(np.stack([b - d, b1 - d, b1, b], 1), mat_bok or mat)
        if hw or h: d = A(0, 0, hw or h); s.kw(np.stack([a1 - d, a - d, a, a1], 1), mat_bok or mat)

    def toczona(s, prof, n=24, od=0.0, do=2 * PI, prog=40.0, a=1.0, b=1.0):
        """Bryła obrotowa: prof = [(r, z, materiał odcinka do następnego punktu), …] od dołu do góry (zewnętrzna strona na zewnątrz).
        Załamanie profilu ostrzejsze niż `prog` stopni zostaje krawędzią."""
        pelna = do - od > 2 * PI - 1e-6; f = np.linspace(od, do, n, endpoint=not pelna); c, q = np.cos(f), np.sin(f); m = len(f); rz = A(*[(p[0], p[1]) for p in prof]); d = np.diff(rz, axis=0); no = norm(np.column_stack([d[:, 1], -d[:, 0]])); k = len(d)
        for i in range(k):
            mat = prof[i][2] if len(prof[i]) > 2 else None
            if mat is None: continue
            na = no[i] if i == 0 or no[i] @ no[i - 1] < math.cos(math.radians(prog)) else norm(no[i] + no[i - 1]); nb = no[i] if i == k - 1 or no[i] @ no[i + 1] < math.cos(math.radians(prog)) else norm(no[i] + no[i + 1])
            p = lambda r, z: np.column_stack([a * c * r, b * q * r, np.full(m, z)]); w = lambda v: np.column_stack([c * v[0] / a, q * v[0] / b, np.full(m, v[1])])
            P0, P1, N0, N1 = p(*rz[i]), p(*rz[i + 1]), w(na), w(nb); I = np.arange(m if pelna else m - 1); I1 = (I + 1) % m
            s.kw(np.stack([P0[I], P0[I1], P1[I1], P1[I]], 1), mat, np.stack([N0[I], N0[I1], N1[I1], N1[I]], 1))

    def rura(s, P, r, mat, n=6, zamknieta=False, czapki=False, splaszcz=1.0, gora=None):
        """Rura po łamanej P; r — liczba albo tablica; `splaszcz` — wysokość przekroju względem szerokości."""
        P = np.asarray(P, float); T, B, U = ramy(P, zamknieta, gora); f = np.linspace(0, 2 * PI, n, endpoint=False); r = np.broadcast_to(np.asarray(r, float), (len(P),))[:, None, None]
        G = P[:, None] + r * (np.cos(f)[None, :, None] * B[:, None] + splaszcz * np.sin(f)[None, :, None] * U[:, None]); s.siec(G, mat, zu=zamknieta, zv=True, odwroc=True, gladko=n > 4)
        if czapki:
            for g, zn in ((G[0], 1), (G[-1], -1)): g = g if zn > 0 else g[::-1]; s.tr(np.stack([np.broadcast_to(g[0], (n - 2, 3)), g[1:-1], g[2:]], 1)[:, ::-1], mat)

    def przekroj(s, P, ob, mat, zamknieta=False, gora=None, konce=False, ostro=True):
        """Obrys (m, 2) [bok, góra] przeciągnięty po łamanej P: listwy, tory, żebra. `mat` — jeden albo lista na krawędź."""
        P = np.asarray(P, float); T, B, U = ramy(P, zamknieta, gora); ob = np.asarray(ob, float); G = P[:, None] + ob[None, :, :1] * B[:, None] + ob[None, :, 1:] * U[:, None]; m = len(ob); n = len(P)
        i = np.arange(n if zamknieta else n - 1); i1 = (i + 1) % n
        for k in range(m):
            w = mat if isinstance(mat, str) else mat[k]
            if w is None: continue
            k1 = (k + 1) % m; Q = np.stack([G[i, k], G[i1, k], G[i1, k1], G[i, k1]], 1)[:, ::-1]; d = ob[k1] - ob[k]; nn = norm(d[1] * B - d[0] * U); s.kw(Q, w, np.stack([nn[i], nn[i1], nn[i1], nn[i]], 1)[:, ::-1])
        if konce and not zamknieta:
            w = mat if isinstance(mat, str) else next(q for q in mat if q)
            for g in (G[0][::-1], G[-1]): s.tr(np.stack([np.broadcast_to(g[0], (m - 2, 3)), g[1:-1], g[2:]], 1), w)

    def dodaj(s, inna, przes=(0, 0, 0), kat=0.0, M=None):
        """Dokłada gotową siatkę w innym miejscu (powtórzenia)."""
        Q = obrot((0, 0, 1), kat) if M is None else np.asarray(M, float); M0, p0 = s._M[-1]; Q = M0 @ Q; p = p0 + M0 @ A(*przes)
        for c in inna.cz: c = c.copy(); c[:, :3] = c[:, :3] @ Q.T + p; c[:, 3:6] = norm(c[:, 3:6] @ np.linalg.inv(Q)); c[:, 18] = s._ruch; s.cz.append(c)

    def tablica(s): return np.concatenate(s.cz) if s.cz else np.zeros((0, KOL))


def pole2(o): o = np.asarray(o, float); q = np.roll(o, -1, 0); return float((o[:, 0] * q[:, 1] - q[:, 0] * o[:, 1]).sum())


def uszy(o):
    """Podział wielokąta prostego (przeciwnie do zegara) na trójkąty: numery wierzchołków."""
    o = np.asarray(o, float); I = list(range(len(o))); T = []
    x = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(I) > 3:
        naj = None
        for k in range(len(I)):
            i, j, l = I[k - 1], I[k], I[(k + 1) % len(I)]; a, b, c = o[i], o[j], o[l]; w = x(a, b, c)
            if w <= 1e-12: continue
            q = o[[m for m in I if m not in (i, j, l)]]
            if len(q) and ((((b[0] - a[0]) * (q[:, 1] - a[1]) - (b[1] - a[1]) * (q[:, 0] - a[0])) > -1e-12) & (((c[0] - b[0]) * (q[:, 1] - b[1]) - (c[1] - b[1]) * (q[:, 0] - b[0])) > -1e-12) & (((a[0] - c[0]) * (q[:, 1] - c[1]) - (a[1] - c[1]) * (q[:, 0] - c[0])) > -1e-12)).any(): continue
            jak = w / (np.sum((a - c) ** 2) + np.sum((a - b) ** 2) + np.sum((b - c) ** 2))
            if naj is None or jak > naj[0]: naj = (jak, k, (i, j, l))
        if naj is None: break
        T.append(naj[2]); I.pop(naj[1])
    if len(I) == 3: T.append(tuple(I))
    return np.array(T, int)


def zapisz_glb(plik, poziomy):
    """`poziomy` — {'lod0': (tablica, ao), 'lod1': …}: siatki umowy tn-1 (góra pliku = +Y), wierzchołki scalone po komplecie danych."""
    bufor, widoki, akc, siatki, wezly, liczby = b'', [], [], [], [], {}
    def dodaj(a, typ, komp, cel, norma=False, zakres=False):
        nonlocal bufor
        bufor += b'\0' * (-len(bufor) % 4); widoki.append(dict(buffer=0, byteOffset=len(bufor), byteLength=a.nbytes, target=cel)); bufor += a.tobytes(); w = dict(bufferView=len(widoki) - 1, componentType=komp, count=len(a), type=typ)
        if norma: w['normalized'] = True
        if zakres: w['min'], w['max'] = a.min(0).tolist(), a.max(0).tolist()
        akc.append(w); return len(akc) - 1
    for nazwa, (D, ao) in poziomy.items():
        D = np.column_stack([D, np.ones(len(D)) if ao is None else ao]); _, pi, od = np.unique(np.round(D, 3), axis=0, return_index=True, return_inverse=True); V = D[pi]; F = od.reshape(-1)
        naY = lambda q: np.column_stack([q[:, 0], q[:, 2], -q[:, 1]]).astype(np.float32); kol = np.clip(np.column_stack([V[:, 10:13] * .5, V[:, 19]]), 0, 1)
        at = {'POSITION': dodaj(naY(V[:, 0:3]), 'VEC3', 5126, 34962, zakres=True), 'NORMAL': dodaj(naY(V[:, 3:6]), 'VEC3', 5126, 34962), 'TEXCOORD_0': dodaj(V[:, 6:8].astype(np.float32), 'VEC2', 5126, 34962), 'TEXCOORD_1': dodaj(V[:, 8:10].astype(np.float32), 'VEC2', 5126, 34962),
              'COLOR_0': dodaj(np.round(kol * 65535).astype(np.uint16), 'VEC4', 5123, 34962, True), '_ROLA': dodaj(V[:, 13:15].astype(np.float32), 'VEC2', 5126, 34962), '_PAR': dodaj(V[:, 15:18].astype(np.float32), 'VEC3', 5126, 34962), **({'_RUCH': dodaj(V[:, 18].astype(np.float32), 'SCALAR', 5126, 34962)} if D[:, 18].any() else {})}
        i32 = len(V) > 65535; ix = dodaj(F.astype(np.uint32 if i32 else np.uint16), 'SCALAR', 5125 if i32 else 5123, 34963); siatki.append(dict(name=nazwa, primitives=[dict(attributes=at, indices=ix)])); wezly.append(dict(name=nazwa, mesh=len(siatki) - 1)); liczby[nazwa] = dict(trojkaty=len(F) // 3, wierzcholki=len(V))
    j = json.dumps(dict(asset=dict(version='2.0', generator='miasto-parki'), scene=0, scenes=[dict(nodes=list(range(len(wezly))))], nodes=wezly, meshes=siatki, accessors=akc, bufferViews=widoki, buffers=[dict(byteLength=len(bufor) + (-len(bufor) % 4))]), separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4); bufor += b'\0' * (-len(bufor) % 4)
    with open(plik, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(bufor)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bufor), 0x004E4942) + bufor)
    return liczby
