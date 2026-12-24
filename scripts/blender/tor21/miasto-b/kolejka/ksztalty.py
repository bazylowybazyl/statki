# WIELKA KOLEJKA „GOLFSZTROM” · zbieracz trójkątów i wspólne kształty. Czysty numpy, bez Blendera.
# Siatka z umowy (docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md): poz, nor (n, 3), kol (n, 4) RGB liniowe + kod powierzchni, uv.
# Dochodzi `par` (n, 2): rodzaj i wartość, z których korzysta tylko obraz kolejki (belka gięta w shaderze, linie światła, przegub, tłum).
import math
import numpy as np

PI = math.pi
# ── Paleta projektu (`koncepcje/miasto-rozrywki/siatki.py`, `bryly_toru.py`) ──
PORC, KREM, PIASK = (.74, .70, .62, 0.), (.58, .53, .43, 0.), (.66, .56, .40, 0.)
MUSZLA, BIEL = (.69, .645, .57, 0.), (.80, .77, .70, 0.)
ZLOTO, MOSIADZ, GRAFIT, STAL = (.52, .335, .13, 0.), (.40, .25, .08, .17), (.060, .070, .085, 0.), (.21, .24, .27, 0.)
BETON, RDZA, RDZA2, SMOLA = (.155, .150, .142, 0.), (.235, .098, .048, 0.), (.135, .070, .042, 0.), (.022, .024, .028, 0.)
POSADZKA, DREWNO = (.40, .37, .315, .06), (.33, .19, .095, .06)
KORAL, KORAL_C, WNETRZE = (.86, .135, .075, 0.), (.80, .092, .050, 0.), (.30, .040, .028, 0.)
SZYBA, KABINA = (.020, .030, .040, .35), (1.0, .66, .34, .61)
CIEPLE, CIEPLE2, BIALE = (1.0, .56, .20, .81), (.50, .27, .09, .81), (1.0, .86, .66, .85)
TURKUS, STEPKA = (.05, .68, .78, .85), (.035, .42, .50, .85)
ZAR, CZERWONE, POMAR = (1.0, .20, .09, .81), (1.0, .05, .03, .81), (1.0, .26, .03, .81)
ZIELEN = (.060, .125, .030, 0.)

# rodzaje `par`: patrz `materialKolejki.js`
SIERP, LINIA, PRZEGUB, TLUM, LUNA, SZYNA_ = 1, 2, 3, 4, 5, 6
def linia(os_, zn, wys): return (LINIA, os_ * 4096 + (2048 if zn > 0 else 0) + min(2047, int(round(wys * 100))))      # os_: 0 — w górę, 1 — w bok; `wys` [m] — wysokość listwy


def ciemniej(c, k): return (c[0] * k, c[1] * k, c[2] * k, c[3])
def kolor(c, n): return np.broadcast_to(np.asarray(c, np.float32), (n, 4))
def jedn(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def bezier(a, b, c, n=16): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * np.asarray(a, float) + 2 * t * (1 - t) * np.asarray(b, float) + t * t * np.asarray(c, float)
def bezier3(a, b, c, d, n=16): t = np.linspace(0, 1, n)[:, None]; u = 1 - t; return u ** 3 * np.asarray(a, float) + 3 * u * u * t * np.asarray(b, float) + 3 * u * t * t * np.asarray(c, float) + t ** 3 * np.asarray(d, float)
def szerzej(n): return PI / (n * math.sin(PI / n))      # o ile powiększyć n-kąt, żeby miał średnią szerokość koła: dalsze poziomy nie chudną
def gladko(a, b, x): q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)


class Zbior:
    """Trójkąty z normalnymi. Kolejność narożników poprawia się sama według normalnej: (b − a) × (c − a) na liczbach ma wskazywać na zewnątrz."""
    def __init__(self): self.p, self.n, self.k, self.q = [], [], [], []

    def dodaj(self, T, N, kol, par=(0, 0)):
        T = np.asarray(T, float).reshape(-1, 3, 3); m = len(T)
        if not m: return self
        g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); pole = np.linalg.norm(g, axis=1); ok = pole > 1e-9
        if N is None: N = np.repeat((g / np.maximum(pole, 1e-12)[:, None])[:, None], 3, 1)
        N = np.broadcast_to(np.asarray(N, float), (m, 3, 3)).copy(); kol = np.asarray(kol, float); kol = np.broadcast_to(kol if kol.ndim == 3 else kol[:, None] if kol.ndim == 2 else kol, (m, 3, 4)).copy()
        par = np.asarray(par, float); par = np.broadcast_to(par if par.ndim == 3 else par[:, None] if par.ndim == 2 else par, (m, 3, 2)).copy(); T = T.copy(); zle = (g * N.sum(1)).sum(1) < 0
        for t in (T, N, kol, par): t[zle] = t[zle][:, ::-1]
        self.p.append(T[ok]); self.n.append(jedn(N[ok])); self.k.append(kol[ok]); self.q.append(par[ok]); return self

    def czworokaty(self, Q, kol, par=(0, 0), N=None, od=None):
        """Q (n, 4, 3) albo z normalnymi N tego samego kształtu; `kol` (4,), (n, 4) albo (n, 4, 4); `od` — punkt we wnętrzu bryły (albo po jednym na ścianę), od którego odwracają się ściany płaskie."""
        Q = np.asarray(Q, float).reshape(-1, 4, 3); i = [0, 1, 2, 0, 2, 3]; m = len(Q); r = lambda t, d: (np.broadcast_to(t, (m, 4, d))[:, i].reshape(-1, 3, d) if t.ndim == 3 else np.repeat(np.broadcast_to(t, (m, d)), 2, 0)); kol, par = np.asarray(kol, float), np.asarray(par, float)
        if N is None:
            g = jedn(np.cross(Q[:, 2] - Q[:, 0], Q[:, 3] - Q[:, 1]))
            if od is not None: g = np.where((((Q.mean(1) - np.asarray(od, float)) * g).sum(1) < 0)[:, None], -g, g)
            N = np.repeat(g[:, None], 4, 1)
        return self.dodaj(Q[:, i].reshape(-1, 3, 3), np.broadcast_to(np.asarray(N, float), (m, 4, 3))[:, i].reshape(-1, 3, 3), r(kol, 4), r(par, 2))

    def dwustronnie(self, od=0):
        """Ścianom dodanym od numeru `od` (`len(b.p)` sprzed dodania) dokłada tył: cienkie blachy dalszych poziomów widać też od spodu."""
        for i in range(od, len(self.p)): self.p.append(self.p[i][:, ::-1].copy()); self.n.append(-self.n[i][:, ::-1]); self.k.append(self.k[i][:, ::-1].copy()); self.q.append(self.q[i][:, ::-1].copy())
        return self

    def plat(self, P, kol, u=False, v=False, zn=None, par=(0, 0), gladko=True, ostre_u=(), ostre_v=()):
        """Płat (m, n, 3) z gładkimi normalnymi; u, v — czy zamknięty w danym kierunku; `zn` — punkt albo tablica punktów, OD których patrzy normalna.
        `kol`: (4,), (m − 1, n − 1, 4). ostre_u / ostre_v: numery wierszy / kolumn z ostrą krawędzią."""
        P = np.asarray(P, float); m, n = P.shape[:2]
        def poch(A, os_, zamk, ostre):
            L = np.roll(A, 1, os_); Pp = np.roll(A, -1, os_); d = Pp - L; w = [slice(None)] * 3; a, b = (d.copy() for _ in range(2)); d0, d1 = A - L, Pp - A
            if not zamk: w[os_] = 0; d[tuple(w)] = d1[tuple(w)]; w[os_] = -1; d[tuple(w)] = d0[tuple(w)]
            a, b = d.copy(), d.copy()                                           # pochodna widziana z odcinka po i przed punktem
            for o in ostre: w[os_] = o; a[tuple(w)] = d1[tuple(w)]; b[tuple(w)] = d0[tuple(w)]
            return a, b
        ua, ub = poch(P, 0, u, ostre_u); va, vb = poch(P, 1, v, ostre_v); i, j = np.arange(m if u else m - 1), np.arange(n if v else n - 1); I, J = np.meshgrid(i, j, indexing='ij'); I1, J1 = (I + 1) % m, (J + 1) % n
        r = [(I, J, ua, va), (I1, J, ub, va), (I1, J1, ub, vb), (I, J1, ua, vb)]; Q = np.stack([P[a, b] for a, b, _, _ in r], 2)
        if gladko:
            N = np.stack([np.cross(du[a, b], dv[a, b]) for a, b, du, dv in r], 2); pl = np.cross(Q[..., 2, :] - Q[..., 0, :], Q[..., 3, :] - Q[..., 1, :])[..., None, :]; slabe = np.linalg.norm(N, axis=-1, keepdims=True) < 1e-7; N = np.where(slabe, pl, N); N = jedn(N); N *= np.where((N * pl).sum(-1, keepdims=True) < 0, -1, 1)
        else: N = np.broadcast_to(jedn(np.cross(Q[..., 2, :] - Q[..., 0, :], Q[..., 3, :] - Q[..., 1, :]))[..., None, :], Q.shape).copy()
        s = Q.mean(2)
        if zn is not None:
            z = np.asarray(zn, float); z = z if z.ndim == 1 else (z[I] + z[I1]) / 2                      # tablica: po jednym punkcie na wiersz
            zle = ((s - z) * N.mean(2)).sum(-1) < 0; N = np.where(zle[..., None, None], -N, N)
        k = np.asarray(kol, float); k = np.broadcast_to(k, (*I.shape, 4)).reshape(-1, 4); par = np.asarray(par, float); p = par.reshape(-1, par.shape[-1]) if par.ndim > 2 else np.broadcast_to(par, (I.size, 2)); return self.czworokaty(Q.reshape(-1, 4, 3), k, p, N.reshape(-1, 4, 3))

    def rura(self, S, r, kol, n=8, konce=(True, True), b=1.0, gora=None, faza=0.0, par=(0, 0), wykl=1.0):
        """Rura po łamanej S: r — promień (liczba albo na punkt), b — spłaszczenie w osi drugiej, `gora` — kierunek osi pierwszej; `wykl` < 1 robi z koła zaokrąglony prostokąt."""
        S = np.asarray(S, float); m = len(S); T = np.gradient(S, axis=0) if m > 2 else np.repeat(S[-1:] - S[:1], 2, 0); T = jedn(T); r = np.broadcast_to(np.asarray(r, float), (m,)); b = np.broadcast_to(np.asarray(b, float), (m,)); U = np.empty((m, 3)); g = np.asarray(gora if gora is not None else (0, 0, 1.) if abs(T[0, 2]) < .9 else (1., 0, 0), float)
        for i in range(m): q = (np.asarray(gora[i], float) if gora is not None and np.ndim(gora) == 2 else g if i == 0 or (gora is not None) else U[i - 1]); q = q - (q @ T[i]) * T[i]; U[i] = q / max(np.linalg.norm(q), 1e-9)
        V = np.cross(T, U); f = np.linspace(0, 2 * PI, n, endpoint=False) + faza; c, s = np.cos(f), np.sin(f); c, s = np.sign(c) * np.abs(c) ** wykl, np.sign(s) * np.abs(s) ** wykl
        P = S[:, None] + (r[:, None, None] * c[None, :, None]) * U[:, None] + ((r * b)[:, None, None] * s[None, :, None]) * V[:, None]; self.plat(P, kol, v=True, zn=S, par=par)
        for i, ok in ((0, konce[0]), (-1, konce[1])):
            if ok: self.denko(P[i], kol if np.ndim(kol) == 1 else np.asarray(kol)[i].reshape(-1, 4)[0], -T[0] if i == 0 else T[-1])
        return P

    def denko(self, A, kol, kier=None, par=(0, 0)):
        """Płaskie wieko z wieńca A (n, 3): wachlarz bez punktu środkowego."""
        A = np.asarray(A, float); n = len(A); T = np.stack([np.broadcast_to(A[0], (n - 2, 3)), A[1:-1], A[2:]], 1); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]).sum(0); g = jedn(g); g = -g if kier is not None and g @ np.asarray(kier, float) < 0 else g
        zw = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) @ g); T = np.where((zw < 0)[:, None, None], T[:, ::-1], T); return self.dodaj(T, g, kol, par)

    def toczona(self, prof, s=(0, 0, 0), n=24, a=1.0, b=1.0, wiek=True, dno=False, od=0.0, do=2 * PI, faza=0.0):
        """Bryła obrotowa: prof = [(r, z, barwa pasma do następnego punktu[, ostra krawędź]), …]."""
        pelna = do - od > 6.28; f = np.linspace(od, do, n, endpoint=not pelna) + faza; K = np.stack([a * np.cos(f), b * np.sin(f)], 1); P = np.stack([np.column_stack([K * q[0], np.full(n, q[1])]) for q in prof]) + np.asarray(s, float); kol = np.stack([np.broadcast_to(np.asarray(q[2], float), (n if pelna else n - 1, 4)) for q in prof[:-1]])
        d = np.diff([[q[0], q[1]] for q in prof], axis=0); d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); ostre = [i + 1 for i in range(len(d) - 1) if d[i] @ d[i + 1] < .80 or prof[i][2] != prof[i + 1][2]]
        zn = np.stack([np.asarray(s, float) + (0, 0, q[1]) for q in prof]); srod = np.array([[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] for p, q in zip(prof, prof[1:])]); self._toczona(P, kol, pelna, ostre, d, K, np.asarray(s, float))
        if wiek and prof[-1][0] > 1e-3: self.denko(P[-1], prof[-1][2] if len(prof[-1]) > 2 and prof[-1][2] else prof[-2][2], (0, 0, 1))
        if dno and prof[0][0] > 1e-3: self.denko(P[0], prof[0][2], (0, 0, -1))
        return P

    def _toczona(self, P, kol, pelna, ostre, d, K, s):
        """Normalne z profilu: na zewnątrz jest po prawej stronie kierunku profilu (promień rośnie albo profil idzie w górę)."""
        m, n = P.shape[:2]; nr = np.stack([d[:, 1], -d[:, 0]], 1); a, b = np.concatenate([nr, nr[-1:]]), np.concatenate([nr[:1], nr]); sr = jedn(a + b); A, B = sr.copy(), sr.copy()
        for o in ostre: A[o], B[o] = nr[o], nr[o - 1]
        j = np.arange(n if pelna else n - 1); j1 = (j + 1) % n; q = jedn(K); w = lambda M, i, k: np.concatenate([q[k] * M[i, 0], np.full((len(k), 1), M[i, 1])], 1)
        for i in range(m - 1): Q = np.stack([P[i, j], P[i, j1], P[i + 1, j1], P[i + 1, j]], 1); N = np.stack([w(A, i, j), w(A, i, j1), w(B, i + 1, j1), w(B, i + 1, j)], 1); self.czworokaty(Q, kol[i], (0, 0), N)

    def slup(self, obrys, z0, z1, kol, wierzch=None, dno=None, zwez=1.0, os_=(0, 0), gladko=False):
        """Graniastosłup nad obrysem wypukłym albo prawie (n × 2)."""
        o = np.asarray(obrys, float); g = np.asarray(os_) + (o - np.asarray(os_)) * zwez; A, B = np.column_stack([o, np.full(len(o), z0)]), np.column_stack([g, np.full(len(g), z1)]); sr = np.array([*o.mean(0), (z0 + z1) / 2]); self.plat(np.stack([A, B]), kol, v=True, gladko=gladko, zn=sr); self.denko(B, wierzch or kol, (0, 0, 1))
        if dno is not None: self.denko(A, dno, (0, 0, -1))
        return self

    def pudlo(self, s, w, kol, osie=None, wierzch=None, sciecie=0.0):
        """Pudło o środku s i wymiarach w w osiach `osie` (3 × 3 wierszami); `sciecie` — fazowane krawędzie pionowe."""
        w = np.asarray(w, float) / 2; O = np.eye(3) if osie is None else np.asarray(osie, float); c = min(sciecie, .95 * min(w[0], w[1])); ob = np.array([(-w[0], -w[1]), (w[0], -w[1]), (w[0], w[1]), (-w[0], w[1])]) if c <= 0 else np.array([(-w[0] + c, -w[1]), (w[0] - c, -w[1]), (w[0], -w[1] + c), (w[0], w[1] - c), (w[0] - c, w[1]), (-w[0] + c, w[1]), (-w[0], w[1] - c), (-w[0], -w[1] + c)])
        f = lambda z: np.asarray(s, float) + np.column_stack([ob, np.full(len(ob), z)]) @ O; A, B = f(-w[2]), f(w[2]); self.plat(np.stack([A, B]), kol, v=True, gladko=False, zn=np.asarray(s, float)); self.denko(B, wierzch or kol, O[2]); self.denko(A, kol, -O[2]); return self

    def zebro(self, krzywa, gr, kol):
        """Płaska płyta o obrysie `krzywa` (n, 3) i grubości `gr`: żebro, węzłówka. Obrys może być wklęsły."""
        A = np.asarray(krzywa, float); n = np.zeros(3)
        for i in range(len(A)): n += np.cross(A[i], A[(i + 1) % len(A)])
        n = jedn(n); L, P = A + n * gr / 2, A - n * gr / 2; t = uszy(A, n); s = A.mean(0)
        for V, zn in ((L, 1), (P, -1)): self.dodaj(V[t], n * zn, kol)
        d = jedn(np.roll(A, -1, 0) - A); bok = np.cross(d, n); self.czworokaty(np.stack([P, np.roll(P, -1, 0), np.roll(L, -1, 0), L], 1), kol, (0, 0), np.repeat(bok[:, None], 4, 1)); return self

    def wstaw(self, b, M=None, t=(0, 0, 0)):
        """Dokłada inny zbiór obrócony macierzą M (kolumny: osie lokalne) i przesunięty."""
        M = np.eye(3) if M is None else np.asarray(M, float); I = np.linalg.inv(M).T
        for p, n, k, q in zip(b.p, b.n, b.k, b.q): self.dodaj(p @ M.T + np.asarray(t, float), jedn(n @ I.T), k, q)
        return self

    @property
    def ile(self): return sum(map(len, self.p))

    def siatka(self, uv=None):
        p, n, k, q = (np.concatenate(t) if t else np.zeros((0, 3, d)) for t, d in ((self.p, 3), (self.n, 3), (self.k, 4), (self.q, 2))); return dict(poz=p.reshape(-1, 3).astype(np.float32), nor=n.reshape(-1, 3).astype(np.float32), kol=k.reshape(-1, 4).astype(np.float32), uv=uv, par=q.reshape(-1, 2).astype(np.float32))


def uszy(A, n):
    """Triangulacja prostego wielokąta 3D metodą uszu → (m, 3) numery."""
    e = jedn(np.cross(n, (1., 0, 0) if abs(n[0]) < .8 else (0, 1., 0))); f = np.cross(n, e); P = np.stack([A @ e, A @ f], 1); V = list(range(len(P))); W = []; kr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(V) > 3:
        for i in range(len(V)):
            a, b, c = V[i - 1], V[i], V[(i + 1) % len(V)]
            if kr(P[a], P[b], P[c]) <= 1e-12: continue
            if any(kr(P[a], P[b], P[q]) >= 0 and kr(P[b], P[c], P[q]) >= 0 and kr(P[c], P[a], P[q]) >= 0 for q in V if q not in (a, b, c)): continue
            W.append((a, b, c)); V.pop(i); break
        else: V.pop(0)
    W.append(tuple(V)); return np.array(W)


def polacz(*siatki): return {k: (np.concatenate([s[k] for s in siatki]) if siatki[0].get(k) is not None else None) for k in ('poz', 'nor', 'kol', 'uv', 'par') if k in siatki[0]}
def obroc_z(kat): c, s = math.cos(kat), math.sin(kat); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
