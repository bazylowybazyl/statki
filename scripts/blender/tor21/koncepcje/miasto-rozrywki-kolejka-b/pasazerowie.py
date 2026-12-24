# PASAŻEROWIE Z BLISKA: fotel-muszla i ludzie widziani z sąsiedniego rzędu. Układ lokalny wagonu: x do przodu, y w prawo, z w górę, zero na wysokości oczu.
import math
from functools import lru_cache
import numpy as np
from siatki import Bryla, PORC, ZLOTO, GRAFIT

PI = math.pi
SKORY = ((.55, .33, .21), (.42, .23, .13), (.24, .115, .06), (.62, .40, .27), (.13, .065, .038)); WLOSY = ((.020, .014, .010), (.11, .05, .02), (.34, .20, .07), (.05, .028, .016), (.36, .33, .30), (.30, .065, .02)); UBR = ((.62, .60, .55), (.55, .09, .045), (.03, .24, .28), (.62, .36, .07), (.045, .065, .15), (.50, .26, .27), (.10, .20, .11), (.05, .05, .055))
SKORZANY, MUSZLA_F = (.60, .075, .040, 0.), (.56, .53, .47, 0.)


def _loft(b, R, c, dno=False, wiek=False):
    """Kolejne pierścienie (n × m × 3) połączone ścianami."""
    R = np.asarray(R, float); A, B = R[:-1], R[1:]; b.czworokaty(np.stack([A, np.roll(A, -1, 1), np.roll(B, -1, 1), B], 2).reshape(-1, 4, 3), c)
    if dno: b.denko(R[0][::-1], c)
    if wiek: b.denko(R[-1], c)


def _elipsoida(b, s, r, c, os_=(0, 0, 1), od=.0, do=1.0, n=14, m=9):
    e = np.linspace(PI * max(od, .02), PI * min(do, .98), m); f = np.linspace(0, 2 * PI, n, endpoint=False); W = np.array(os_, float); W /= np.linalg.norm(W); U = np.cross(W, (0, 1, 0)); U /= np.linalg.norm(U); V = np.cross(W, U); _loft(b, [np.asarray(s) + r[2] * -math.cos(q) * W + math.sin(q) * (np.outer(np.cos(f), U) * r[0] + np.outer(np.sin(f), V) * r[1]) for q in e], c, True, True)


def _konczyna(b, P, r, c, n=10):
    """Gładka rurka przez punkty (łuk z krzywej), z zaokrąglonym końcem."""
    P = np.asarray(P, float); t = np.linspace(0, len(P) - 1, 4 * len(P) - 3); i = np.arange(len(P)); S = np.stack([np.interp(t, i, P[:, k]) for k in range(3)], 1)
    for _ in range(2): S[1:-1] = (S[:-2] + 2 * S[1:-1] + S[2:]) / 4
    b.rura(S, np.interp(t, i, r), c, n)


def _dlon(b, p, kier, c, z, L, palce=True):
    """Dłoń z rozłożonymi palcami; kier — kierunek od nadgarstka."""
    d = np.asarray(kier, float); d /= np.linalg.norm(d); s = np.cross(d, (1, 0, 0)); s /= np.linalg.norm(s); p = np.asarray(p, float); _elipsoida(b, p + d * .045, (.018, .040, .052), c, d, n=10, m=7)
    if palce:
        for i, (o, dl, k) in enumerate(((-.030, .070, -.16), (-.010, .080, -.05), (.012, .076, .06), (.031, .060, .18))): a = p + d * .082 + s * o; e = d + s * (k + L.uniform(-.05, .05)); _konczyna(b, [a, a + e * dl * .55, a + e * dl + np.array([.012, 0, 0])], [.0095, .0088, .0060], c, 6)
        a = p + d * .035 + s * .036 * z; _konczyna(b, [a, a + s * z * .030 + d * .025, a + s * z * .044 + d * .058], [.011, .010, .007], c, 6)


@lru_cache(None)
def fotel():
    """Fotel-muszla: jeden wygięty płat z porcelany, w środku skórzana poduszka."""
    b = Bryla(); x = np.array([.50, .42, .15, -.18, -.38, -.47, -.52, -.56, -.585, -.59, -.58]); z = np.array([-1.27, -1.235, -1.275, -1.30, -1.24, -1.08, -.88, -.64, -.42, -.24, -.13]); w = np.array([.24, .29, .31, .32, .325, .325, .32, .30, .25, .165, .11]); v = np.linspace(-1, 1, 11); T = np.stack([np.gradient(x), np.gradient(z)], 1); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([-T[:, 1], T[:, 0]], 1); N *= -np.sign(N[:, 0:1] * 1.0 + N[:, 1:] * .2 + 1e-9) * -1
    def plat(gr, k): bol = .085 * np.abs(v) ** 3; return np.stack([np.stack([x[i] + N[i, 0] * (bol - gr), w[i] * k * v, z[i] + N[i, 1] * (bol - gr)], 1) for i in range(len(x))])
    I, O = plat(0, .97), plat(.055, 1.0); q = lambda S: np.stack([S[:-1, :-1], S[:-1, 1:], S[1:, 1:], S[1:, :-1]], 2).reshape(-1, 4, 3); b.czworokaty(q(I), SKORZANY); b.czworokaty(q(O), MUSZLA_F)
    for j in (0, -1): b.czworokaty(np.stack([I[:-1, j], I[1:, j], O[1:, j], O[:-1, j]], 1), ZLOTO)
    for i in (0, -1): b.czworokaty(np.stack([I[i, :-1], I[i, 1:], O[i, 1:], O[i, :-1]], 1), ZLOTO)
    _loft(b, [np.column_stack([-.05 + r * np.cos(e), r * .8 * np.sin(e), 0 * e + h]) for e in [np.linspace(0, 2 * PI, 12, endpoint=False)] for r, h in ((.16, -1.72), (.09, -1.62), (.07, -1.36))], GRAFIT); return b


@lru_cache(None)
def pasazer(nr, palce=True):
    """Dwanaście odmian: wzrost, włosy, ubranie, ręce w górze albo na poręczy."""
    b = Bryla(); L = np.random.default_rng([77, nr]); sk = SKORY[int(L.integers(0, 5))] + (0.,); wl = WLOSY[int(L.integers(0, 6))] + (0.,); ub = UBR[nr % 8] + (0.,); sp = UBR[int(L.integers(0, 8))] + (0.,); k = float(L.uniform(.93, 1.05)); f = np.linspace(0, 2 * PI, 16, endpoint=False); dx = float(L.uniform(-.03, .05))
    R = [np.column_stack([-.17 + dx * i / 6 + a * np.cos(f), q * np.sin(f), 0 * f + z]) for i, (z, a, q) in enumerate(((-1.18, .135, .185), (-1.02, .125, .165), (-.86, .130, .180), (-.72, .128, .205), (-.62, .108, .205), (-.565, .080, .150), (-.53, .058, .075)))]; _loft(b, R, ub, True, True); g = np.array([-.15 + dx, 0, -.355 * k]); _konczyna(b, [(-.165 + dx, 0, -.57), (-.158 + dx, 0, -.50), tuple(g + (0, 0, -.07))], [.055, .049, .052], sk, 12); _elipsoida(b, g, (.098, .078, .122), sk, (.10, 0, 1), n=18, m=12)
    styl = nr % 4; _elipsoida(b, g + (-.014, 0, .016), (.106, .087, .122), wl, (-.42 if styl != 1 else -.15, 0, 1), .30 if styl != 1 else .42, 1.0, 18, 10)
    if styl == 2: _konczyna(b, [tuple(g + (-.085, 0, .03)), tuple(g + (-.17, .01, .02)), tuple(g + (-.27, .03, -.03)), tuple(g + (-.34, .05, -.11))], [.055, .060, .045, .012], wl, 12)      # włosy na wietrze
    if styl == 3: _elipsoida(b, g + (-.09, 0, -.03), (.055, .078, .110), wl, (0, 0, 1), n=14, m=8)
    if styl == 1 and nr % 8 == 1: c = UBR[(nr + 3) % 8] + (0.,); _elipsoida(b, g + (-.006, 0, .028), (.108, .090, .106), c, (-.1, 0, 1), .50, 1.0, 18, 7); _elipsoida(b, g + (.10, 0, .035), (.070, .070, .012), c, n=14, m=5)
    gora = L.random() < .68; rek = sk if L.random() < .6 else ub
    for z in (-1, 1):
        b1 = np.array([-.165 + dx, z * .205, -.615]); o = L.uniform(-.05, .06)
        if gora: l, d = np.array([-.03 + o, z * .315, -.40 + o]), np.array([.03 + o * .5, z * (.285 + o * .4), -.115 + o * .6]); kd = np.array([.12, z * L.uniform(-.1, .3), 1.0])
        else: l, d = np.array([-.02, z * .27, -.86]), np.array([.24, z * .17, -.90]); kd = np.array([1.0, 0, -.15])
        _konczyna(b, [b1, (b1 + l) / 2 + (-.01, 0, 0), l], [.062, .052, .042], ub, 10); _konczyna(b, [l, (l + d) / 2, d], [.042, .036, .026], rek, 10); _dlon(b, d, kd, sk, -z, L, palce)
    for z in (-1, 1): _konczyna(b, [(-.10, z * .10, -1.16), (.22, z * .12, -1.12), (.40, z * .12, -1.16), (.44, z * .12, -1.45), (.42, z * .12, -1.68)], [.085, .078, .066, .054, .045], sp, 10)
    return b


def rzedy(dl=27.0, odstep=2.4): return np.arange(-dl / 2 + 2.2, dl / 2 - 1.2, odstep)
MIEJSCA = np.concatenate([np.arange(-7, 1) * 1.28 - 1.05 + .0, np.arange(0, 8) * 1.28 + 1.05])


def wnetrze(b, C, t, r, u, dl, k, ziarno=0, pusty=None):
    """Fotele, ludzie, poręcze i listwy podłogowe jednego wagonu. pusty — (rząd, miejsce) bez człowieka: tam siedzi kamera."""
    M = np.column_stack([t, r, u]) * k; L = np.random.default_rng([5, ziarno]); X = rzedy(dl)
    for i, x in enumerate(X):
        for j, y in enumerate(MIEJSCA):
            p = C + (t * x + r * y) * k; b.dodaj(fotel(), M, p)
            if (i, j) != pusty: b.dodaj(pasazer(int(L.integers(0, 24))), M, p + u * k * L.uniform(-.02, .02))
        q = lambda a, c, e: C + (t * a + r * c + u * e) * k
        for z in (-1, 1): y0, y1 = z * .52, z * 10.6; b.rura(np.stack([q(x + .42, y0, -1.66), q(x + .44, y0, -1.05), q(x + .40, y0 + z * .10, -.955), q(x + .40, y1, -.955)]), .022 * k, ZLOTO, 8); b.rura(np.stack([q(x + .40, y0 + z * .22, -.955), q(x + .40, y1, -.955)]), .034 * k, GRAFIT, 8)
    q = lambda a, c, e: C + (t * a + r * c + u * e) * k
    for z in (-1, 1): b.czworokaty([[q(-dl / 2 + .5, z * .46, -1.688), q(dl / 2 - .5, z * .46, -1.688), q(dl / 2 - .5, z * .50, -1.688), q(-dl / 2 + .5, z * .50, -1.688)]], (1.0, .42, .16, .81))
