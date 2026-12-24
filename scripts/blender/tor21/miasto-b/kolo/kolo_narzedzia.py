# MIASTO B · część „Koło” · narzędzia: budowa siatek w czystym numpy, normalne, poziomy szczegółów, rzuty do kontroli.
# Układ lokalny: +X wzdłuż lotu, +Y w głąb (g), +Z w górę, metry. Trójkąt patrzy na zewnątrz, gdy (b − a) × (c − a) zgadza się z normalną.
# Barwa = (r, g, b liniowo, kod powierzchni z wspolne/CZYTAJ.md). Każda bryła jest zamknięta: kierunek ścian ustala znak jej objętości.
import math
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
PROJEKT = TU.parents[1] / 'koncepcje' / 'miasto-rozrywki'
if str(PROJEKT) not in sys.path: sys.path.insert(1, str(PROJEKT))
PI, TAU = math.pi, 2 * math.pi

# ── Paleta projektu (siatki.py, bryly_toru.py) ──
PORC, KREM, PIASK, MUSZLA = (.74, .70, .62, 0.), (.58, .53, .43, 0.), (.66, .56, .40, 0.), (.69, .645, .57, 0.)
PORC2, CIEN_P = (.66, .62, .545, 0.), (.40, .375, .33, 0.)
ZLOTO, MOSIADZ, GRAFIT, STAL = (.52, .335, .13, .17), (.40, .25, .08, .17), (.060, .070, .085, 0.), (.21, .24, .27, 0.)
BETON, RDZA, RDZA2, SMOLA, MORSKA = (.155, .150, .142, 0.), (.235, .098, .048, 0.), (.135, .070, .042, 0.), (.022, .024, .028, 0.), (.050, .125, .130, 0.)
OKNA = (.02, .03, .04, .35)
ZIELEN, ZIELEN2, BASEN = (.060, .125, .030, 0.), (.040, .090, .022, 0.), (.050, .400, .420, 0.)
POSADZKA, DREWNO_P = (.56, .51, .42, .06), (.40, .245, .12, 0.)
CIEPLE, CIEPLE2, KABINA = (1.0, .56, .20, .81), (.50, .27, .09, .81), (.98, .60, .29, .61)
CYJAN, CYJAN2, TURKUS = (.06, .62, .85, .85), (.03, .26, .36, .85), (.05, .68, .78, .85)
ROZ, POMAR, CZERWONY = (1.0, .045, .38, .81), (1.0, .26, .03, .81), (1.0, .045, .03, .81)
KORAL, KORAL_S, BIALE, MIOD = (.86, .135, .075, 0.), (1.0, .20, .11, .81), (1.0, .86, .66, .85), (.88, .54, .13, 0.)
DREWNO, DREWNO2, SOSNA = (.60, .37, .17, 0.), (.42, .245, .105, 0.), (.72, .50, .27, 0.)
FIO, BLEK, FIO_S, BLEK_S = (.36, .17, .70, 0.), (.05, .33, .60, 0.), (.75, .34, 1.35, .85), (.10, .62, 1.3, .85)
WODA_J, PIANA = (.10, .62, .66, .61), (.86, .92, .93, .61)
UBRANIA = ((.72, .70, .66, 0), (.62, .13, .065, 0), (.045, .30, .33, 0), (.66, .40, .10, 0), (.05, .08, .16, 0), (.60, .32, .34, 0))
SKORA = (.52, .33, .22, 0.)
GRUNT, PIASEK = (.80, .69, .50, 0.), (.80, .69, .50, 0.)


def barwa(c, k): return (c[0] * k, c[1] * k, c[2] * k, c[3])
def los(*a): return np.random.default_rng([abs(int(q)) for q in a])
def okrag(r, n, a=1.0, b=1.0, od=0.0): f = np.arange(n) * TAU / n + od; return np.stack([a * r * np.cos(f), b * r * np.sin(f)], 1)
def gladko(a, b, x): q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)


def bezier(a, b, c, n):
    t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * np.asarray(a, float) + 2 * t * (1 - t) * np.asarray(b, float) + t * t * np.asarray(c, float)


def _kolory(c, n):
    c = np.asarray(c, np.float64)
    return np.broadcast_to(c, (n, 4))


def trojkatuj(P):
    """Wielokąt płaski (m, 3), także wklęsły → numery narożników trójkątów w porządku obwodu (obcinanie uszu)."""
    n = np.zeros(3); Q = np.roll(P, -1, 0); n = np.cross(P - P[0], Q - P[0]).sum(0); a = int(np.argmax(np.abs(n))); u, v = P[:, (a + 1) % 3], P[:, (a + 2) % 3]; zn = 1.0 if n[a] > 0 else -1.0; L = list(range(len(P))); W = []; k = lambda i, j, l: zn * ((u[j] - u[i]) * (v[l] - v[i]) - (v[j] - v[i]) * (u[l] - u[i]))
    while len(L) > 3:
        for q in range(len(L)):
            i, j, l = L[q - 1], L[q], L[(q + 1) % len(L)]
            if k(i, j, l) <= 1e-9: continue
            if any(k(i, j, r) > -1e-9 and k(j, l, r) > -1e-9 and k(l, i, r) > -1e-9 for r in L if r not in (i, j, l) and np.linalg.norm(P[r] - P[i]) > 1e-6 and np.linalg.norm(P[r] - P[l]) > 1e-6): continue
            W.append((i, j, l)); L.pop(q); break
        else: q = min(range(len(L)), key=lambda q: abs(k(L[q - 1], L[q], L[(q + 1) % len(L)]))); L.pop(q)          # same punkty na jednej linii
    return np.array(W + [tuple(L)])


def _wypukly(P):
    s = P.mean(0); F = np.cross(P - s, np.roll(P, -1, 0) - s); n = F.sum(0); return bool((F @ n >= -1e-6 * np.abs(F @ n).max()).all())


class Siatka:
    """Zbieracz trójkątów jednego poziomu. `q` — poziom 0/1/2; `S.p(a, b, c)` wybiera wartość dla poziomu."""
    def __init__(self, q=0): self.q, self.T, self.C = q, [], []

    def p(self, a, b, c=None): return (a, b, b if c is None else c)[self.q]

    @property
    def ile(self): return sum(map(len, self.T))

    def trojkaty(self, T, c):
        T = np.asarray(T, float).reshape(-1, 3, 3)
        if len(T): self.T.append(T); self.C.append(_kolory(c, len(T)))

    def czworokaty(self, Q, c):
        Q = np.asarray(Q, float).reshape(-1, 4, 3); n = len(Q)
        if not n: return
        # przekątna krótsza: mniej ostrych trójkątów na skręconych ścianach
        k = np.linalg.norm(Q[:, 0] - Q[:, 2], axis=1) <= np.linalg.norm(Q[:, 1] - Q[:, 3], axis=1) * 1.0001
        a = np.where(k[:, None, None], Q[:, [0, 1, 2]], Q[:, [0, 1, 3]]); b = np.where(k[:, None, None], Q[:, [0, 2, 3]], Q[:, [1, 2, 3]])
        c = _kolory(c, n); self.trojkaty(np.concatenate([a, b]), np.concatenate([c, c]))

    # ── bryły zamknięte ──
    def bryla(self, R, c, denka=(None, None), petla=False, pokaz=(True, True), szew=None):
        """Pierścienie R (n, m, 3), każdy zamknięty po m. Barwa: jedna, na odcinek (n − 1) albo na ścianę (n − 1, m). denka — barwy końców
        (None = barwa sąsiedniej ściany), pokaz — czy koniec w ogóle rysować (False tylko tam, gdzie chowa się w innej bryle)."""
        R = np.asarray(R, float); n, m = R.shape[:2]; A = R; B = np.roll(R, -1, 0) if petla else None
        if petla: A, B, k = R, np.roll(R, -1, 0), n
        else: A, B, k = R[:-1], R[1:], n - 1
        Q = np.stack([A, np.roll(A, -1, 1), np.roll(B, -1, 1), B], 2).reshape(-1, 4, 3); c = np.asarray(c, float)
        if c.ndim == 1: C = np.broadcast_to(c, (k * m, 4))
        elif c.ndim == 2: C = np.repeat(c, m, 0)
        else: C = c.reshape(-1, 4)
        s = R.reshape(-1, 3).mean(0); K = []
        if not petla:
            for e, P in ((0, R[0]), (1, R[-1])):
                if np.ptp(P, axis=0).max() < 1e-6: continue
                if not pokaz[e] or _wypukly(P): o = P.mean(0); W = np.stack([P, np.roll(P, -1, 0), np.broadcast_to(o, P.shape)], 1)
                else: W = P[trojkatuj(P)]
                if e == 0: W = W[:, ::-1]
                K.append((e, W))
        def obj(t): t = t - s; return float(np.einsum('ij,ij->', t[:, 0], np.cross(t[:, 1], t[:, 2])))
        v = obj(Q[:, [0, 1, 2]]) + obj(Q[:, [0, 2, 3]]) + sum(obj(W) for _, W in K); z = v < 0
        self.czworokaty(Q[:, ::-1] if z else Q, C)
        for e, W in K:
            if pokaz[e]: d = denka[e]; self.trojkaty(W[:, ::-1] if z else W, d if d is not None else C[0 if e == 0 else -1])

    def rura(self, S, r, c, n=6, petla=False, konce=True, w=None):
        """Rura po łamanej S; r — promień albo tablica; w — (szerokość, wysokość) względem r dla przekroju spłaszczonego."""
        S = np.asarray(S, float); m = len(S)
        if petla: T = np.roll(S, -1, 0) - np.roll(S, 1, 0)
        else: T = np.gradient(S, axis=0)
        T = T / (np.linalg.norm(T, axis=1, keepdims=True) + 1e-12); h = np.array([0, 0, 1.]) if np.abs(T[:, 2]).max() < .985 else np.array([1., 0, 0]) if np.abs(T[:, 0]).max() < .985 else np.array([0, 1., 0])
        U = np.cross(T, h); U /= np.linalg.norm(U, axis=1, keepdims=True) + 1e-12; W = np.cross(U, T); f = np.arange(n) * TAU / n + (PI / 4 if n == 4 else 0); r = np.broadcast_to(np.asarray(r, float), (m,)); a, b = w or (1, 1)
        if n == 4: r = r * 1.18
        self.bryla(S[:, None] + r[:, None, None] * (a * np.cos(f)[None, :, None] * U[:, None] + b * np.sin(f)[None, :, None] * W[:, None]), c, petla=petla, pokaz=(konce, konce))

    def prety(self, A, B, r, c, n=4, r2=None, denka=False):
        """Wiele prostych prętów naraz; bez denek końce mają się chować w węzłach."""
        A, B = np.asarray(A, float).reshape(-1, 3), np.asarray(B, float).reshape(-1, 3); k = len(A)
        if not k: return
        d = B - A; l = np.linalg.norm(d, axis=1); ok = l > 1e-6; A, B, d, l = A[ok], B[ok], d[ok], l[ok]; k = len(A); d = d / l[:, None]; h = np.where((np.abs(d[:, 2]) < .95)[:, None], np.array([0, 0, 1.]), np.array([1., 0, 0])); e1 = np.cross(d, h); e1 /= np.linalg.norm(e1, axis=1, keepdims=True); e2 = np.cross(d, e1)
        f = np.arange(n) * TAU / n + (PI / 4 if n == 4 else 0); r = np.broadcast_to(np.asarray(r, float), (len(ok),))[ok] * (1.18 if n == 4 else 1); q = r if r2 is None else np.broadcast_to(np.asarray(r2, float), (len(ok),))[ok] * (1.18 if n == 4 else 1); o = np.cos(f)[None, :, None] * e1[:, None] + np.sin(f)[None, :, None] * e2[:, None]
        a, b = A[:, None] + o * r[:, None, None], B[:, None] + o * q[:, None, None]; Q = np.stack([a, np.roll(a, -1, 1), np.roll(b, -1, 1), b], 2).reshape(-1, 4, 3); c = np.asarray(c, float); c = c if c.ndim == 1 else c[ok]; self.czworokaty(Q, c if c.ndim == 1 else np.repeat(c, n, 0))
        if denka:
            for j in range(1, n - 1):
                for P, k_ in ((a, (0, j + 1, j)), (b, (0, j, j + 1))): self.trojkaty(P[:, k_], c)

    def pudla(self, S, W, c, wierzch=None, kat=None, spod=False, zwez=1.0):
        """Wiele pudeł: S (n, 3) środek spodu, W (n, 3) wymiary."""
        S, W = np.asarray(S, float).reshape(-1, 3), np.asarray(W, float); n = len(S)
        if not n: return
        W = np.broadcast_to(W, (n, 3)); k = np.broadcast_to(np.asarray(0.0 if kat is None else kat, float), (n,)); c = _kolory(c, n); e = np.array([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]); a = e[None] * W[:, None, :2]
        def r(a): return np.stack([a[..., 0] * np.cos(k)[:, None] - a[..., 1] * np.sin(k)[:, None], a[..., 0] * np.sin(k)[:, None] + a[..., 1] * np.cos(k)[:, None]], -1) + S[:, None, :2]
        A = np.concatenate([r(a), np.broadcast_to(S[:, None, 2:], (n, 4, 1))], 2); B = np.concatenate([r(a * zwez), np.broadcast_to(S[:, None, 2:] + W[:, None, 2:], (n, 4, 1))], 2)
        for i in range(4): self.czworokaty(np.stack([A[:, i], A[:, (i + 1) % 4], B[:, (i + 1) % 4], B[:, i]], 1), c)
        self.czworokaty(B, c if wierzch is None else wierzch)
        if spod: self.czworokaty(A[:, ::-1], c)

    def slup(self, obrys, z, c, wierzch=None, skale=None, os=(0, 0), spod=False):
        """Obrys (m, 2) podniesiony przez poziomy z (rosnąco), skale — wielkość obrysu na poziomie względem `os`; barwa jedna albo na odcinek."""
        o = np.asarray(obrys, float); os = np.asarray(os, float); sk = np.ones(len(z)) if skale is None else np.asarray(skale, float)
        self.bryla(np.stack([np.column_stack([os + (o - os) * s, np.full(len(o), h)]) for h, s in zip(z, sk)]), c, (None, wierzch), pokaz=(spod, True))

    def toczona(self, prof, s=(0, 0, 0), n=40, a=1.0, b=1.0, kat=0.0, spod=False, wiek=True):
        """Bryła obrotowa: prof = [(r, z, barwa pasma do następnego punktu), …]."""
        f = np.arange(n) * TAU / n; k, q = math.cos(kat), math.sin(kat); u, v = a * np.cos(f), b * np.sin(f); K = np.stack([u * k - v * q, u * q + v * k], 1)
        R = np.stack([np.column_stack([K * p[0] + np.asarray(s[:2]), np.full(n, p[1] + s[2])]) for p in prof]); self.bryla(R, np.array([p[2] for p in prof[:-1]], float), (None, prof[-1][2] if len(prof[-1]) > 2 else None), pokaz=(spod, wiek))

    def plat(self, P, gr, gora, dol=None, brzeg=None, N=None):
        """Płat o grubości: siatka punktów P (n, m, 3), druga strona odsunięta o −gr wzdłuż normalnej N (domyślnie z siatki). Barwy: stała albo (n − 1, m − 1, 4)."""
        P = np.asarray(P, float); n, m = P.shape[:2]
        if N is None: a, b = np.gradient(P, axis=0), np.gradient(P, axis=1); N = np.cross(a, b); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
        g = np.asarray(gr, float); g = g[..., None] if g.ndim == 2 else g; D = P - np.asarray(N, float) * g; q = lambda A: np.stack([A[:-1, :-1], A[1:, :-1], A[1:, 1:], A[:-1, 1:]], 2).reshape(-1, 4, 3)
        G_, H = q(P), q(D)[:, ::-1]; kr = []
        for A, B in ((P[0], D[0]), (D[-1], P[-1]), (D[:, 0], P[:, 0]), (P[:, -1], D[:, -1])): kr.append(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1))
        kr = np.concatenate(kr); W = np.concatenate([G_, H, kr]); s = P.reshape(-1, 3).mean(0); v = sum(float(np.einsum('ij,ij->', t[:, 0] - s, np.cross(t[:, 1] - s, t[:, 2] - s))) for t in (W[:, [0, 1, 2]], W[:, [0, 2, 3]])); z = -1 if v < 0 else 1
        f = lambda c, k: np.asarray(c, float).reshape(-1, 4) if np.asarray(c).ndim > 1 else c
        self.czworokaty(G_[:, ::z], f(gora, 0)); self.czworokaty(H[:, ::z], f(dol if dol is not None else gora, 0)); self.czworokaty(kr[:, ::z], brzeg if brzeg is not None else (dol if dol is not None and np.asarray(dol).ndim == 1 else gora if np.asarray(gora).ndim == 1 else PORC))
        return D

    def kepy(self, S, r, c, zgniot=.62, ziarno=0):
        """Krzewy i korony jako pękate wielościany (20 trójkątów, w dalszych poziomach 8); barwa lekko różna."""
        S = np.asarray(S, float).reshape(-1, 3); n = len(S)
        if not n: return
        r = np.broadcast_to(np.asarray(r, float), (n,)); L = los(ziarno, n)
        if self.q: V = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1.)]); F = np.array([(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
        else:
            f = np.arange(5) * TAU / 5; V = np.concatenate([np.stack([np.cos(f), np.sin(f), 0 * f - .15], 1), np.stack([.82 * np.cos(f + PI / 5), .82 * np.sin(f + PI / 5), 0 * f + .62], 1), [(0, 0, 1.)]]); F = np.array([(i, (i + 1) % 5, 5 + i) for i in range(5)] + [((i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)] + [(5 + i, 5 + (i + 1) % 5, 10) for i in range(5)])
        k = L.uniform(0, TAU, n); W = V[None] * (1 + L.uniform(-.16, .16, (n, len(V), 1))); W = np.stack([W[..., 0] * np.cos(k)[:, None] - W[..., 1] * np.sin(k)[:, None], W[..., 0] * np.sin(k)[:, None] + W[..., 1] * np.cos(k)[:, None], W[..., 2] * zgniot], -1) * r[:, None, None] + S[:, None]
        c = _kolory(c, n).copy(); c[:, :3] *= L.uniform(.72, 1.28, (n, 1)); self.trojkaty(W[:, F].reshape(-1, 3, 3), np.repeat(c, len(F), 0))

    def dodaj(self, b, M=None, t=(0, 0, 0)):
        M = np.eye(3) if M is None else np.asarray(M, float); z = np.linalg.det(M) < 0
        for T, c in zip(b.T, b.C): W = T @ M.T + t; self.T.append(W[:, ::-1] if z else W); self.C.append(c)

    def surowe(self):
        T = np.concatenate(self.T) if self.T else np.zeros((0, 3, 3)); C = np.concatenate(self.C) if self.C else np.zeros((0, 4)); m = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) > 2e-4; d = np.round(T * 1000); m &= ~((d[:, 0] == d[:, 1]).all(1) | (d[:, 1] == d[:, 2]).all(1) | (d[:, 0] == d[:, 2]).all(1)); return T[m], C[m]


def obrot_z(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])


def _klucze(P, z=.004):
    k = np.zeros(len(P), np.uint64)
    for a, m in zip(np.rint(P / z).astype(np.int64).T, (0x9E3779B97F4A7C15, 0xC2B2AE3D27D4EB4F, 0x165667B19E3779F9)): k = (k ^ a.astype(np.uint64)) * np.uint64(m); k ^= k >> np.uint64(29)
    return k


def normalne(T, kat=38.0):
    """Normalne na narożnik: średnia ścian (ważona polem) spotykających się w punkcie pod kątem mniejszym niż `kat`."""
    F = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); l = np.linalg.norm(F, axis=1, keepdims=True); E = F / np.maximum(l, 1e-20); _, inv, ile = np.unique(_klucze(T.reshape(-1, 3)), return_inverse=True, return_counts=True); inv = inv.reshape(-1); por = np.argsort(inv, kind='stable'); st = np.concatenate([[0], np.cumsum(ile)]); fa = np.repeat(np.arange(len(T)), 3); W = np.empty((len(inv), 3)); g = math.cos(math.radians(kat))
    for k in np.unique(ile):
        v = np.nonzero(ile == k)[0]
        for a in range(0, len(v), max(1, 400000 // (k * k))):
            u = v[a:a + max(1, 400000 // (k * k))]; i = por[st[u][:, None] + np.arange(k)]; e, f = E[fa[i]], F[fa[i]]; m = np.einsum('gac,gbc->gab', e, e) > g; W[i.ravel()] = np.einsum('gab,gbc->gac', m.astype(float), f).reshape(-1, 3)
    W /= np.maximum(np.linalg.norm(W, axis=1, keepdims=True), 1e-20); return W.reshape(-1, 3, 3)


def gotowa(S, kat=38.0, mnoz=None):
    """Siatka umowy: narożniki trójkątów po trzy. mnoz — (barwa ścian, barwa świateł) z dopasowania poziomów."""
    T, C = S.surowe() if isinstance(S, Siatka) else S; N = normalne(T, kat); C = np.array(C, float)
    if mnoz is not None: s = C[:, 3] > .55; C[~s, :3] = np.clip(C[~s, :3] * mnoz[0], 0, 1); C[s, :3] *= mnoz[1]
    return dict(poz=T.reshape(-1, 3).astype(np.float32), nor=N.reshape(-1, 3).astype(np.float32), kol=np.repeat(C, 3, 0).astype(np.float32), uv=None)


# ── Rzuty do kontroli i dopasowania poziomów ──
KIERUNKI = [(-1., -.55, .42), (.8, -.75, .35), (-.2, -1., .15), (.35, .85, .5), (-.75, .6, .25), (.1, -.35, 1.0)]


def rzut(T, C, kier, lo, hi, n=160, gestosc=7.0):
    """Rzut równoległy na raster n × n: (maska, barwa liniowa, tyłem). Punkty losowe na trójkątach, wygrywa najbliższy."""
    k = np.asarray(kier, float); k /= np.linalg.norm(k); a = np.cross([0, 0, 1.], k); a /= np.linalg.norm(a); b = np.cross(k, a); s = (np.asarray(lo) + hi) / 2; px = np.linalg.norm(np.asarray(hi) - lo) / n
    F = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) / 2; pp = np.abs(F @ k) / px ** 2; ile = np.maximum(1, np.ceil(pp * gestosc)).astype(int); L = los(5); nr = np.repeat(np.arange(len(T)), ile); u, v = L.random(len(nr)), L.random(len(nr)); z = u + v > 1; u[z], v[z] = 1 - u[z], 1 - v[z]
    P = T[nr, 0] + u[:, None] * (T[nr, 1] - T[nr, 0]) + v[:, None] * (T[nr, 2] - T[nr, 0]) - s; X, Y, Z = np.floor(P @ a / px + n / 2).astype(int), np.floor(P @ b / px + n / 2).astype(int), P @ k; ok = (X >= 0) & (X < n) & (Y >= 0) & (Y < n); i = X[ok] * n + Y[ok]; por = np.lexsort((-Z[ok], i)); i = i[por]; p = np.concatenate([[True], i[1:] != i[:-1]]); t = nr[ok][por][p]; m = np.zeros(n * n, bool); m[i[p]] = True; c = np.zeros((n * n, 4)); c[i[p]] = C[t]; ty = np.zeros(n * n, bool); ty[i[p]] = (F[t] @ k) < -1e-3 * np.linalg.norm(F[t], axis=1); return m, c, ty


def pomiar(T, C, lo, hi, n=160): return [rzut(T, C, k, lo, hi, n) for k in KIERUNKI]


WYGLAD_OKIEN = (.13, .11, .085)                      # średnia jasność ściany z oknami w dzień
def dopasuj(W0, W1):
    """Mnożniki barwy ścian i świateł poziomu W1, żeby średnia z sześciu stron zgadzała się z poziomem 0."""
    def sr(W, sw):
        m = np.concatenate([q[0] for q in W]); c = np.concatenate([q[1] for q in W])[m]; s = c[:, 3] > .55; return (c[s, :3].sum(0) / len(c)) if sw else (c[~s, :3].sum(0) + np.outer((np.abs(c[:, 3] - .35) < .01).sum(), WYGLAD_OKIEN)[0]) / len(c)
    w1 = np.concatenate([q[1][q[0]] for q in W1]); ok = np.abs(w1[:, 3] - .35) < .01; ok_ = np.outer(ok.sum(), WYGLAD_OKIEN)[0] / len(w1); a = np.clip((sr(W0, 0) - ok_) / np.maximum(sr(W1, 0) - ok_, 1e-4), .6, 1.5)                       # okna świecą i odbijają po swojemu: mnożnik bierze tylko resztę ścian; l0, l1 = sr(W0, 1), sr(W1, 1); w = float(np.clip(l0.sum() / max(l1.sum(), 1e-5), .45, 2.2)); return a, w


def poziomy(fun, kat=38.0, **k):
    """Trzy poziomy jednej funkcji fun(S, **k): te same bryły, coraz mniej podziałów; barwy 1 i 2 dopasowane do 0."""
    W = []
    for q in range(3): S = Siatka(q); fun(S, **k); W.append(S.surowe())
    lo, hi = W[0][0].reshape(-1, 3).min(0), W[0][0].reshape(-1, 3).max(0); M0 = pomiar(*W[0], lo, hi, 128); w = [gotowa(W[0], kat)]
    for q in (1, 2): w.append(gotowa(W[q], kat, dopasuj(M0, pomiar(*W[q], lo, hi, 128))))
    return w


def arkusz(P, U_, V_, na):
    """Ekran: jeden arkusz bez grubości. P (n, m, 3) — n w stronę czytania, m od dołu do góry; U_ [m] długość n, V_ 0 … 1 długość m. na — wektor albo pole ku widzowi."""
    P = np.asarray(P, float); n, m = P.shape[:2]; i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'); i, j = i.ravel(), j.ravel(); ix = np.stack([np.stack([i, i + 1, i + 1], 1), np.stack([j, j, j + 1], 1), np.stack([i, i + 1, i], 1), np.stack([j, j + 1, j + 1], 1)], 1)
    I = np.concatenate([ix[:, 0], ix[:, 2]]); J = np.concatenate([ix[:, 1], ix[:, 3]]); T = P[I, J]; F = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); na = np.asarray(na, float); w = na if na.ndim == 1 else na[I[:, 0], J[:, 0]]; z = np.einsum('ij,ij->', F, np.broadcast_to(w, F.shape)) < 0
    if z: I, J, T = I[:, ::-1], J[:, ::-1], T[:, ::-1]
    N = normalne(T, 60); uv = np.stack([np.asarray(U_, float)[I], np.asarray(V_, float)[J]], -1); return dict(poz=T.reshape(-1, 3).astype(np.float32), nor=N.reshape(-1, 3).astype(np.float32), kol=np.broadcast_to(np.array([.016, .085, .115, .81], np.float32), (T.shape[0] * 3, 4)).copy(), uv=uv.reshape(-1, 2).astype(np.float32))


def czesc(fun, opis, szklo=None, ekrany=(), kat=38.0, **k):
    sz = None
    if szklo is not None: S = Siatka(0); szklo(S); sz = gotowa(S, 50)
    return dict(poziomy=poziomy(fun, kat, **k), szklo=sz, ekrany=[dict(nazwa=n, siatka=s) for n, s in ekrany], opis=opis)
