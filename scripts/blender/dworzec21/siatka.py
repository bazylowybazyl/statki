# BUFOR BRYŁ DWORCA: czworokąty i trójkąty z własnymi normalnymi w tablicach numpy, bez Blendera (czysty numpy, da się testować w Pythonie).
# Układ lokalny: x wzdłuż kanału, g w głąb ściany (od osi kanału), z w górę, metry. Widz stoi w kanale i patrzy w +g, więc lico ma normalną −g.
# Ściany podajemy przeciwnie do ruchu wskazówek zegara, patrząc z zewnątrz. `gotowe(strona)` oddaje wierzchołki w układzie ringu
# (y = strona · g): strona +1 to brzeg kosmosu, −1 brzeg miasta (odbicie, więc odwraca też kolejność wierzchołków).
import numpy as np

PI = np.pi
A = lambda *a: np.array(a, float)


def _norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Bufor:
    def __init__(self):
        self.p, self.n, self.m = [], [], []            # po 4 rogi; trójkąt ma ostatni róg powtórzony
        self.drzewa = []                               # (x, g, z, wysokość, promień korony, gatunek z atlasu toru): w grze obrazek, tu bryła zastępcza

    # ── podstawy ──
    def kw(self, P, m, N=None):
        """Czworokąty (…, 4, 3). m — numer materiału albo tablica na ścianę. N — normalne rogów (domyślnie płaskie)."""
        P = np.asarray(P, float).reshape(-1, 4, 3)
        if not len(P): return
        if N is None:
            n = np.cross(P[:, 2] - P[:, 0], P[:, 3] - P[:, 1]); N = np.repeat(_norm(n)[:, None], 4, 1)
        else: N = np.broadcast_to(np.asarray(N, float).reshape(-1, 4, 3) if np.asarray(N).ndim > 1 else np.asarray(N, float), P.shape)
        m = np.broadcast_to(np.asarray(m, int).ravel() if np.ndim(m) else m, len(P))
        self.p.append(P); self.n.append(np.array(N)); self.m.append(np.array(m, int))

    def tr(self, P, m, N=None):
        P = np.asarray(P, float).reshape(-1, 3, 3)
        if not len(P): return
        if N is None: N = np.repeat(_norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]))[:, None], 3, 1)
        N = np.asarray(N, float).reshape(-1, 3, 3)
        self.kw(np.concatenate([P, P[:, 2:]], 1), m, np.concatenate([N, N[:, 2:]], 1))

    def wielokat(self, P, m):
        """Wypukły, płaski wielokąt (k, 3)."""
        P = np.asarray(P, float)
        self.tr([(P[0], P[i], P[i + 1]) for i in range(1, len(P) - 1)], m)

    def siec(self, P, m, gladko=False, zwin_u=False, zwin_v=False):
        """Powierzchnia z siatki punktów (u, v, 3): normalna = d/du × d/dv. m — liczba, tablica na kolumny v albo (u, v)."""
        P = np.asarray(P, float)
        if zwin_u: P = np.concatenate([P, P[:1]], 0)
        if zwin_v: P = np.concatenate([P, P[:, :1]], 1)
        u, v = P.shape[0] - 1, P.shape[1] - 1
        Q = np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]], 2)
        M = np.broadcast_to(np.asarray(m, int), (u, v)) if np.ndim(m) else np.full((u, v), m)
        N = None
        if gladko:
            n = np.cross(Q[:, :, 2] - Q[:, :, 0], Q[:, :, 3] - Q[:, :, 1]); w = np.zeros_like(P)
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)): w[a:a + u, b:b + v] += n
            if zwin_u: w[0] += w[-1]; w[-1] = w[0]
            if zwin_v: w[:, 0] += w[:, -1]; w[:, -1] = w[:, 0]
            w = _norm(w); N = np.stack([w[:-1, :-1], w[1:, :-1], w[1:, 1:], w[:-1, 1:]], 2).reshape(-1, 4, 3)
            zle = np.linalg.norm(N, axis=-1) < .5
            if zle.any(): f = np.repeat(_norm(n.reshape(-1, 3))[:, None], 4, 1); N[zle] = f[zle]
        self.kw(Q.reshape(-1, 4, 3), M.ravel(), N)

    # ── bryły ──
    def skrzynie(self, S, R, m, bez=''):
        """Prostopadłościany: S (n, 3) środek podstawy, R (n, 3) rozmiary. `bez` — pominięte ściany, np. 'z- g+'."""
        S, R = np.atleast_2d(np.asarray(S, float)), np.atleast_2d(np.asarray(R, float))
        S, R = np.broadcast_arrays(S, R); lo = S - R * A(.5, .5, 0); hi = S + R * A(.5, .5, 1)
        k = np.stack([lo, hi], 1); w = lambda i, j, l: np.stack([k[:, i, 0], k[:, j, 1], k[:, l, 2]], 1)
        sc = {'g-': [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)], 'g+': [(1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)],
              'x-': [(0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)], 'x+': [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)],
              'z+': [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], 'z-': [(0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0)]}
        for s, r in sc.items():
            if s not in bez: self.kw(np.stack([w(*q) for q in r], 1), m)

    def pudlo(self, x0, x1, g0, g1, z0, z1, m, bez='', faza=0.0):
        if faza <= 0: return self.skrzynie(A((x0 + x1) / 2, (g0 + g1) / 2, z0), A(x1 - x0, g1 - g0, z1 - z0), m, bez)
        f = min(faza, (x1 - x0) * .3, (g1 - g0) * .3, (z1 - z0) * .45)
        o = [(x0 + f, g0), (x1 - f, g0), (x1, g0 + f), (x1, g1 - f), (x1 - f, g1), (x0 + f, g1), (x0, g1 - f), (x0, g0 + f)]
        s = [(x0 + 2 * f, g0 + f), (x1 - 2 * f, g0 + f), (x1 - f, g0 + 2 * f), (x1 - f, g1 - 2 * f), (x1 - 2 * f, g1 - f), (x0 + 2 * f, g1 - f), (x0 + f, g1 - 2 * f), (x0 + f, g0 + 2 * f)]
        self.slup([(o, z0), (o, z1 - f), (s, z1)], m, dol='z-' not in bez)

    def slup(self, warstwy, m, dol=True, gora=True, gladko=False):
        """Bryła z warstw: [(obrys [(x, g)…] przeciwnie do zegara z góry, z), …]; m — liczba albo lista na pas."""
        P = np.array([[(x, g, z) for x, g in o] for o, z in warstwy], float)       # (warstwa, punkt, 3)
        ms = m if isinstance(m, (list, tuple)) else [m] * (len(P) - 1)
        self.siec(P.transpose(1, 0, 2), np.array(ms)[None, :].repeat(P.shape[1], 0), gladko, zwin_u=True)
        if gora: self.wielokat(P[-1], ms[-1])
        if dol: self.wielokat(P[0][::-1], ms[0])

    def profil(self, pts, x0, x1, m, zamkniety=True, czapki=True, gladko=False, dziel=1):
        """Wyciągnięcie przekroju (g, z) wzdłuż x. Kolejność punktów dowolna przy zamkniętym (sam poprawia zwrot); otwarty: od
        lica idź tak, żeby zewnętrzna strona była po prawej ręce, patrząc w +x (np. lico od dołu do góry: g stałe, z rośnie)."""
        p = np.asarray(pts, float); ms = np.asarray(m if np.ndim(m) else [m] * (len(p) if zamkniety else len(p) - 1), int)
        if zamkniety:
            pole = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
            if pole > 0: p = p[::-1]; ms = np.roll(ms[::-1], -1)
        xs = np.linspace(x0, x1, dziel + 1)
        P = np.stack([np.column_stack([np.full(len(p), x), p]) for x in xs])
        self.siec(P, ms[None, :].repeat(dziel, 0), gladko, zwin_v=zamkniety)
        if zamkniety and czapki:
            self.wielokat(P[0], int(ms[0])); self.wielokat(P[-1][::-1], int(ms[0]))

    def prety(self, a, b, szer, wys, m, gora=(0, 0, 1), konce=False):
        """Belki o przekroju prostokątnym między punktami a i b (n, 3)."""
        a, b = np.atleast_2d(np.asarray(a, float)), np.atleast_2d(np.asarray(b, float)); a, b = np.broadcast_arrays(a, b)
        t = _norm(b - a); g = np.broadcast_to(np.asarray(gora, float), t.shape).copy()
        zle = np.abs(np.sum(t * g, 1)) > .98; g[zle] = A(0, 1, 0)
        u = _norm(np.cross(t, g)); v = np.cross(u, t)
        u, v = u * np.reshape(szer, (-1, 1)) / 2, v * np.reshape(wys, (-1, 1)) / 2
        r = [-u - v, u - v, u + v, -u + v]
        for i in range(4): self.kw(np.stack([a + r[(i + 1) % 4], a + r[i], b + r[i], b + r[(i + 1) % 4]], 1), m)
        if konce:
            self.kw(np.stack([a + q for q in r], 1), m); self.kw(np.stack([b + q for q in r[::-1]], 1), m)

    def lamana(self, P, szer, wys, m, gora=(0, 0, 1), zamknij=False):
        """Belka wzdłuż łamanej z równymi ścięciami na załamaniach."""
        P = np.asarray(P, float); Q = np.concatenate([P, P[:1]]) if zamknij else P
        t = _norm(np.diff(Q, axis=0)); s = np.zeros_like(P)
        if zamknij: s = _norm(t + np.roll(t, 1, 0)); c = np.sum(s * t, 1)
        else: s[0], s[-1] = t[0], t[-1]; s[1:-1] = _norm(t[1:] + t[:-1]); c = np.ones(len(P)); c[1:-1] = np.sum(s[1:-1] * t[1:], 1)
        g = np.asarray(gora, float) if np.ndim(gora) > 1 else np.broadcast_to(np.asarray(gora, float), P.shape)
        u = _norm(np.cross(s, g)); v = np.cross(u, s); k = 1 / np.maximum(c, .3)
        plaski = np.abs(np.sum(np.cross(t[0], t[-1]) * u[0])) > .5
        u, v = u * szer / 2 * (1 if plaski else k[:, None]), v * wys / 2 * (k[:, None] if plaski else 1)
        r = np.stack([P - u - v, P + u - v, P + u + v, P - u + v], 1)
        self.siec(r, m, zwin_u=zamknij, zwin_v=True)

    def rura(self, P, r, m, n=8, zamknij=False):
        P = np.asarray(P, float); d = np.gradient(P, axis=0) if not zamknij else np.roll(P, -1, 0) - np.roll(P, 1, 0); t = _norm(d)
        g = np.where(np.abs(t[:, 2:]) > .95, A(0, 1, 0), A(0, 0, 1)); u = _norm(np.cross(t, g)); v = np.cross(u, t)
        k = np.arange(n) * 2 * PI / n; r = np.broadcast_to(np.asarray(r, float), len(P))[:, None, None]
        self.siec(P[:, None] + r * (u[:, None] * np.cos(k)[None, :, None] + v[:, None] * np.sin(k)[None, :, None]), m, True, zwin_u=zamknij, zwin_v=True)

    def toczenie(self, s, prof, m, n=24, os='z', gladko=True, kat=(0, 2 * PI), sx=1.0, sg=1.0):
        """Bryła obrotowa: prof [(r, h)…] od dołu do góry (na zewnątrz), oś 'z', 'g' (h rośnie ku widzowi, czyli −g) albo 'x'."""
        pr = np.asarray(prof, float); pelny = abs(kat[1] - kat[0] - 2 * PI) < 1e-6
        k = np.linspace(kat[0], kat[1], n + 1)[:-1] if pelny else np.linspace(kat[0], kat[1], n + 1)
        c, si = np.cos(k)[:, None], np.sin(k)[:, None]; r, h = pr[None, :, 0], pr[None, :, 1]
        if os == 'z': P = np.stack([r * c * sx, r * si * sg, h + 0 * c], -1)
        elif os == 'g': P = np.stack([r * c * sx, -h + 0 * c, r * si * sg], -1)
        else: P = np.stack([h + 0 * c, r * c * sx, r * si * sg], -1)
        ms = np.asarray(m if np.ndim(m) else [m] * (len(pr) - 1), int)
        self.siec(P + np.asarray(s, float), ms[None, :].repeat(len(P) if pelny else len(P) - 1, 0), gladko, zwin_u=pelny)

    # ── łuki ──
    def sciana_z_lukami(self, x0, x1, z0, z1, g0, g1, luki, m, m_wnetrze=None, n=16, dol=None):
        """Ściana licem ku kanałowi (g0) z otworami; luki [(cx, polowa, wezglowie, strzalka)…], otwór zaczyna się na `dol` (domyślnie z0).
        g1 — tył glifu; same ściany otworów i lico, bez tyłu."""
        dol = z0 if dol is None else dol; mw = m if m_wnetrze is None else m_wnetrze; x = x0; t = np.linspace(0, PI, n + 1)
        F = lambda a, b, c, d: [(a, g0, c), (b, g0, c), (b, g0, d), (a, g0, d)]
        for cx, w, zs, h in sorted(luki):
            self.kw([F(x, cx - w, z0, z1)], m)
            if dol > z0: self.kw([F(cx - w, cx + w, z0, dol)], m); self.kw([[(cx - w, g0, dol), (cx + w, g0, dol), (cx + w, g1, dol), (cx - w, g1, dol)]], mw)
            X, Z = cx - w * np.cos(t), zs + h * np.sin(t); g = np.full(n + 1, g0)
            self.kw(np.stack([np.stack([X[:-1], g[1:], Z[:-1]], 1), np.stack([X[1:], g[1:], Z[1:]], 1), np.stack([X[1:], g[1:], 0 * X[1:] + z1], 1), np.stack([X[:-1], g[1:], 0 * X[1:] + z1], 1)], 1), m)
            X, Z = np.concatenate([[cx - w], X, [cx + w]]), np.concatenate([[dol], Z, [dol]])
            P = np.stack([np.stack([X, 0 * X + g1, Z], 1), np.stack([X, 0 * X + g0, Z], 1)], 1)
            self.siec(P, mw, False)
            x = cx + w
        self.kw([F(x, x1, z0, z1)], m)

    def archiwolta(self, cx, w, zs, h, g, m, szer=10.0, wystaje=5.0, n=16, dol=None):
        """Obramienie łuku: listwa o szerokości `szer` wokół otworu, wystająca ku widzowi; `dol` — do jakiej wysokości schodzą nogi."""
        t = np.linspace(0, PI, n + 1); wn = np.stack([cx - w * np.cos(t), zs + h * np.sin(t)], 1); ze = np.stack([cx - (w + szer) * np.cos(t), zs + (h + szer) * np.sin(t)], 1)
        if dol is not None:
            wn = np.concatenate([[[cx - w, dol]], wn, [[cx + w, dol]]]); ze = np.concatenate([[[cx - w - szer, dol]], ze, [[cx + w + szer, dol]]])
        q = lambda a, y: np.column_stack([a[:, 0], np.full(len(a), y), a[:, 1]])
        self.siec(np.stack([q(wn, g), q(wn, g - wystaje), q(ze, g - wystaje), q(ze, g)], 1), m)

    def witraz(self, cx, w, zs, h, z0, g, m_szklo, m_pret, piony=5, poziomy=(), gr=2.4, gl=3.0, wachlarz=9, pierscienie=(.55,), n=16, szyba=True):
        """Okno łukowe: szyba na g, szprosy przed nią; w półkolu wachlarz promieni i pierścienie, niżej piony i poziomy."""
        t = np.linspace(0, PI, n + 1); X, Z = cx - w * np.cos(t), zs + h * np.sin(t)
        if szyba:
            P = np.stack([np.stack([X, 0 * X + g, 0 * X + z0], 1), np.stack([X, 0 * X + g, Z], 1)], 1)
            self.kw(np.stack([P[:-1, 0], P[1:, 0], P[1:, 1], P[:-1, 1]], 1), m_szklo)
        gp = g - gl / 2 - .3
        if piony:
            xs = cx + w * (np.arange(1, piony + 1) / (piony + 1) * 2 - 1); self.prety(np.column_stack([xs, 0 * xs + gp, 0 * xs + z0]), np.column_stack([xs, 0 * xs + gp, 0 * xs + zs]), gr, gl, m_pret)
        for z in poziomy: self.prety(A(cx - w, gp, z), A(cx + w, gp, z), gl, gr, m_pret)
        self.prety(A(cx - w, gp, zs), A(cx + w, gp, zs), gl * 1.4, gr * 1.7, m_pret)
        if wachlarz:
            k = np.arange(1, wachlarz + 1) / (wachlarz + 1) * PI; f = pierscienie[0] * .42 if pierscienie else .2
            self.prety(np.column_stack([cx - w * f * np.cos(k), 0 * k + gp, zs + h * f * np.sin(k)]), np.column_stack([cx - w * np.cos(k), 0 * k + gp, zs + h * np.sin(k)]), gr, gl, m_pret, gora=(0, 1, 0))
            for q in (*pierscienie, pierscienie[0] * .42) if pierscienie else ():
                self.lamana(np.column_stack([cx - w * q * np.cos(t), 0 * t + gp, zs + h * q * np.sin(t)]), gl, gr, m_pret, gora=(0, 1, 0))

    def balustrada(self, a, b, m, m_gora, wys=1.25, co=2.0, gr=.16, pas=None):
        """Poręcz od a do b (punkty podłogi): słupki, górna poręcz i pełny cokolik; `pas` — materiał szyby zamiast tralek."""
        a, b = A(*a), A(*b); L = np.linalg.norm(b - a); n = max(1, round(L / co)); f = np.linspace(0, 1, n + 1)[:, None]; p = a + (b - a) * f; z = A(0, 0, 1)
        self.prety(p, p + z * wys, gr, gr, m); self.prety(a + z * wys, b + z * wys, gr * 2.2, gr * 1.6, m_gora)
        if pas is not None: q = [a + z * .15, b + z * .15, b + z * (wys - .1), a + z * (wys - .1)]; self.kw([q, q[::-1]], pas)

    # ── składanie ──
    def ile(self): return sum(len(x) for x in self.p)

    def trojkaty(self):
        if not self.p: return 0
        P = np.concatenate(self.p); return int(2 * len(P) - np.all(P[:, 2] == P[:, 3], axis=1).sum())

    def tablice(self): return (np.concatenate(self.p), np.concatenate(self.n), np.concatenate(self.m)) if self.p else (np.zeros((0, 4, 3)), np.zeros((0, 4, 3)), np.zeros(0, int))

    def wstaw(self, inny, miejsca):
        """Kopie innego bufora: miejsca [(x, g, z[, obrót wokół z [rad][, skala]])…]. Skala: liczba albo (sx, sg, sz) dodatnie."""
        P, N, M = inny.tablice() if isinstance(inny, Bufor) else inny; D = getattr(inny, 'drzewa', ())
        for q in miejsca:
            x, g, z, *r = q; k = r[0] if r else 0.0; s = r[1] if len(r) > 1 else 1.0; s = np.broadcast_to(np.asarray(s, float), 3); c, d = np.cos(k), np.sin(k)
            R = np.array([[c, d, 0], [-d, c, 0], [0, 0, 1]])
            self.p.append((P * s) @ R + A(x, g, z)); self.n.append(_norm(N / s) @ R); self.m.append(M)
            for u, v, w, h, r, gat in D: q = (A(u, v, w) * s) @ R + A(x, g, z); self.drzewa.append((*q, h * s[2], r * s[0], gat))

    def odbij_x(self, od=0):
        """Odbicie w x wszystkiego od wpisu `od` (np. druga połowa symetrycznej bryły: najpierw `wstaw`, potem `odbij_x`)."""
        for i in range(od, len(self.p)):
            P, N = self.p[i].copy(), self.n[i].copy(); P[..., 0] *= -1; N[..., 0] *= -1; tr = np.all(P[:, 2] == P[:, 3], axis=1)
            Q, K = P[:, ::-1].copy(), N[:, ::-1].copy()
            if tr.any(): Q[tr] = P[tr][:, [1, 0, 2, 2]]; K[tr] = N[tr][:, [1, 0, 2, 2]]
            self.p[i], self.n[i] = Q, K

    def lustro(self):
        """Nowy bufor odbity w x."""
        b = Bufor(); b.p, b.n, b.m = list(self.p), list(self.n), list(self.m); b.odbij_x(); b.drzewa = [(-q[0], *q[1:]) for q in self.drzewa]; return b

    def gotowe(self, strona=1):
        """→ wierzchołki (n, 3), normalne (n, 3), trójkąty (t, 3), materiał wierzchołka (n) w układzie ringu."""
        P, N, M = self.tablice(); P, N = P.copy(), N.copy(); tr = np.all(P[:, 2] == P[:, 3], axis=1)
        if strona < 0: P[..., 1] *= -1; N[..., 1] *= -1
        o = np.arange(len(P))[:, None] * 4; a, b = np.array([[0, 1, 2], [0, 2, 3]])
        if strona < 0: a, b = a[::-1], b[::-1]
        I = np.concatenate([o + a, (o + b)[~tr]]); return P.reshape(-1, 3), N.reshape(-1, 3), I, np.repeat(M, 4)


def zespawaj(P, N, C, I):
    """Wspólne wierzchołki (pozycja 1 mm, normalna, barwa) i indeksy bez trójkątów zerowych."""
    k = np.column_stack([np.round(P * 1000), np.round(N * 127), np.round(C * 4096)]).astype(np.int64)
    _, idx, odw = np.unique(k, axis=0, return_index=True, return_inverse=True); I = odw.ravel()[I]
    p = P[idx]; pole = np.linalg.norm(np.cross(p[I[:, 1]] - p[I[:, 0]], p[I[:, 2]] - p[I[:, 0]]), axis=1); I = I[pole > 1e-6]
    uz, nr = np.unique(I, return_inverse=True); return p[uz], N[idx][uz], C[idx][uz], nr.reshape(-1, 3)
