# ZAPADLISKO · paleta i klocki wspólne: warstwa z okapem, arkady, daszki, schody, rury, kontenery, lampy, plamy światła.
import math
import numpy as np
from siatka import S, PI, barwa, jedn, los, mieszaj, okrag, odsun, owal, prostokat, gladko

# ── Paleta (barwy porcelany i kamienia jak w elementy.py) ──
BIEL, MUSZLA, KAMIEN, PIASK, SPOD = (.74, .70, .62, 0.), (.69, .645, .57, 0.), (.43, .40, .345, 0.), (.50, .385, .255, 0.), (.30, .285, .26, 0.)
POSADZKA, DREWNO, ZLOTO, CIEMNE = (.40, .37, .315, .06), (.235, .135, .068, 0.), (.52, .335, .13, .17), (.030, .034, .040, 0.)
OKNA = (.02, .03, .04, .35)
SALA, CIEPLA, CICHA, LAMPA = (.62, .33, .125, .61), (1.0, .58, .23, .81), (.40, .215, .080, .81), (1.0, .74, .46, .85)
BASEN, PRZELEW = (.045, .52, .58, .61), (.16, .66, .72, .61)
TRAWA, KRZEW, KRZEW2 = (.055, .115, .026, 0.), (.036, .085, .020, 0.), (.075, .125, .030, 0.)
BETON, BETON_J, RDZA, RDZA2, BLACHA, SMOLA, ZACIEK = (.090, .092, .092, .06), (.185, .175, .155, 0.), (.235, .098, .048, 0.), (.135, .070, .042, 0.), (.12, .135, .14, .23), (.022, .024, .028, 0.), (.050, .047, .040, 0.)
TKANINY = ((.72, .68, .60, 0.), (.62, .13, .065, 0.), (.045, .30, .33, 0.), (.66, .40, .10, 0.), (.33, .055, .12, 0.))
MAGENTA, FIOLET, ABSYNT, TURKUS, KORAL, CZERWONE, POMARANCZ, ZAPLECZE = (1.0, .055, .36, .81), (.34, .10, 1.0, .81), (.20, 1.0, .30, .81), (.05, .68, .78, .85), (1.0, .20, .11, .81), (1.0, .045, .015, .81), (1.0, .28, .04, .81), (.95, .60, .16, .81)
OCHRA, MORSKI, CEGLA, PIASKI, SZARY = (.27, .175, .095, 0.), (.10, .16, .155, 0.), (.25, .105, .060, 0.), (.33, .27, .19, 0.), (.17, .165, .155, 0.)
KONTENERY = ((.21, .19, .16, .23), (.055, .15, .155, .23), (.27, .155, .055, .23), (.25, .095, .055, .23), (.12, .115, .11, .23), (.30, .27, .20, .23), (.075, .095, .15, .23))
WODA = (.006, .055, .075, .52)

ZLOTY, AMBER = np.array((1.0, .62, .27)), np.array((1.0, .42, .12))


# ── Światło lamp ──
def swiec(s, lampy, zasieg=None, tlo=None):
    """Dokłada łunę: lampy (n × 7): x, y, z, r, g, b, promień plamy [m]. Natężenie na wprost pod lampą = barwa. `tlo(P, N)` — światło bez źródeł."""
    L = np.atleast_2d(np.asarray(lampy, float)) if len(lampy) else np.zeros((0, 7))
    def f(P, N, C, Lu):
        W = Lu.copy(); w = np.nonzero(C[:, 3] < .55)[0]
        if len(L):
            for a in range(0, len(w), 6000):
                i = w[a:a + 6000]; p = P[i]; lo, hi = p.min(0) - 1, p.max(0) + 1; r = L[:, 6] * (zasieg or 5.0); m = ((L[:, :3] > lo - r[:, None]) & (L[:, :3] < hi + r[:, None])).all(1)
                if not m.any(): continue
                l = L[m]; d = l[None, :, :3] - p[:, None]; q = np.sqrt((d * d).sum(2)) + 1e-6; c = np.clip((d * N[i][:, None]).sum(2) / q * .85 + .15, 0, 1); e = c / (1 + (q / l[None, :, 6]) ** 2) ** 1.6 * 2.2; W[i] += e @ l[:, 3:6]
        if tlo is not None: W[w] += tlo(P[w], N[w])
        return C, W
    return s.przemaluj(f)


# ── Warstwa budynku: cofnięte szkło, listwa, wypukły okap ──
def warstwa(s, ob, z, h=14.0, wysun=4.5, okap=BIEL, szklo=OKNA, swiatlo=CICHA, wierzch=POSADZKA, lod=0, spod=SPOD, kat=50.0, donice=0.0, ziarno=0):
    """`ob` — obrys krawędzi okapu (przeciwny do zegara), z — podłoga, h — wysokość warstwy."""
    w = odsun(ob, -wysun); P = lambda o, t: np.column_stack([o, np.full(len(o), t)])
    if lod == 2: s.pasmo(P(ob, z), P(ob, z + h), okap, True, kat); return s
    s.pasmo(P(w, z), P(w, z + h - 3.2), szklo, True, kat)
    if lod == 1: s.pasmo(P(w, z + h - 3.2), P(ob, z + h - 1.4), spod if swiatlo[0] < .5 else swiatlo, True); s.pasmo(P(ob, z + h - 1.4), P(ob, z + h + .9), okap, True, kat); return s
    w2 = odsun(ob, -wysun + .9); s.pasmo(P(w, z + h - 3.2), P(w2, z + h - 2.9), swiatlo); s.pasmo(P(w2, z + h - 2.9), P(odsun(ob, -.7), z + h - 2.6), spod); s.pasmo(P(odsun(ob, -.7), z + h - 2.6), P(ob, z + h - 1.5), okap, True, kat); s.pasmo(P(ob, z + h - 1.5), P(odsun(ob, -.25), z + h + .9), okap, True, kat); s.pasmo(P(odsun(ob, -.25), z + h + .9), P(odsun(ob, -.9), z + h + .9), okap); s.pasmo(P(odsun(ob, -.9), z + h + .2)[::-1], P(odsun(ob, -.9), z + h + .9)[::-1], okap)
    return s


def krawedz(ob, od, do):
    """Punkty zamkniętego obrysu między ułamkami długości od … do."""
    q = np.vstack([ob, ob[:1]]); d = np.concatenate([[0], np.linalg.norm(np.diff(q, axis=0), axis=1).cumsum()]); t = np.linspace(od, do, max(2, int((do - od) * d[-1] / 7) + 1)) % 1 * d[-1]; return np.stack([np.interp(t, d, q[:, k]) for k in (0, 1)], 1)


def zywoplot(s, P, z, szer=2.2, wys=2.0, kol=KRZEW, ziarno=0):
    """Zieleń w donicy wzdłuż łamanej P (n × 2): nierówny grzbiet."""
    P = np.asarray(P, float); n = len(P); t = np.gradient(P, axis=0); m = jedn(np.stack([t[:, 1], -t[:, 0]], 1)) * szer / 2; L = los(ziarno, n); g = wys * L.uniform(.6, 1.35, n); X = lambda o, h: np.column_stack([P + m * o, z + h]); a, b, c, d = X(1, 0 * g), X(.8, g * .8), X(-.8, g), X(-1, 0 * g)
    for u, v, k in ((a, b, .9), (b, c, 1.25), (c, d, .8)): s.pasmo(u, v, barwa(kol, k), False)
    return s


def arkady(s, P, z, h=9.0, gleb=7.0, krok=12.0, slup=BIEL, wnetrze=SALA, ziarno=0, lod=0):
    """Parter wzdłuż łamanej otwartej P (lico na zewnątrz po prawej biegu): świecące wnętrze za słupami."""
    P = np.asarray(P, float); t = np.gradient(P, axis=0); m = jedn(np.stack([t[:, 1], -t[:, 0]], 1)); X = lambda o, w: np.column_stack([P + m * o, np.full(len(P), w)]); d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()])
    if lod: s.pasmo(X(0, z), X(0, z + h), barwa(wnetrze, .62), False); return s
    L = los(ziarno, 3); k = np.where(L.random(len(P) - 1) < .16, .25, L.uniform(.65, 1.15, len(P) - 1)); s.cz(np.stack([X(-gleb, z)[:-1], X(-gleb, z)[1:], X(-gleb, z + h)[1:], X(-gleb, z + h)[:-1]], 1), np.column_stack([np.outer(k, wnetrze[:3]), np.full(len(k), wnetrze[3])])); s.cz(np.stack([X(0, z + h)[:-1], X(0, z + h)[1:], X(-gleb, z + h)[1:], X(-gleb, z + h)[:-1]], 1)[:, ::-1], SPOD)
    q = np.arange(krok / 2, d[-1], krok); x = np.stack([np.interp(q, d, P[:, i]) for i in (0, 1)], 1); mm = np.stack([np.interp(q, d, m[:, i]) for i in (0, 1)], 1); s.pudla(np.column_stack([x - mm * 1.0, np.full(len(q), z)]), [(1.8, 1.8, h)], slup, False, np.arctan2(mm[:, 1], mm[:, 0])); return s


def markizy(s, P, z, krok=12.0, gl=5.0, udzial=.5, ziarno=0):
    """Daszki z tkaniny nad wejściami, w ciepłych barwach."""
    P = np.asarray(P, float); t = np.gradient(P, axis=0); m = jedn(np.stack([t[:, 1], -t[:, 0]], 1)); d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); L = los(ziarno, 9); q = np.arange(krok / 2, d[-1] - 2, krok); q = q[L.random(len(q)) < udzial]
    for u in q:
        x, n = (np.array([np.interp(u, d, w[:, i]) for i in (0, 1)]) for w in (P, m)); n = n / np.linalg.norm(n); b = np.array([-n[1], n[0]]) * 4.4; k = TKANINY[int(L.integers(0, 5))]; a0, a1 = np.array([*(x - b), z]), np.array([*(x + b), z]); c0, c1 = a0 + np.array([*(n * gl), -1.8]), a1 + np.array([*(n * gl), -1.8]); s.cz([[c0, c1, a1, a0]], k); s.cz([[a0, a1, c1, c0]], barwa(k, .6)); s.cz([[c0 - (0, 0, .9), c1 - (0, 0, .9), c1, c0]], k)
    return s


def pasek(s, A, B, szer, kol, gora=(0, 0, 1)):
    """Belka o przekroju kwadratu między punktami A i B (n × 3)."""
    A, B = np.atleast_2d(np.asarray(A, float)), np.atleast_2d(np.asarray(B, float)); d = jedn(B - A); g = np.asarray(gora, float); u = np.cross(d, g); m = np.linalg.norm(u, axis=1, keepdims=True); u = jedn(np.where(m > .05, u, np.cross(d, [1., 0, 0]))) * szer / 2; v = np.cross(u, d); v = jedn(v) * szer / 2; R = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    for (a, b), (c, e) in zip(R, R[1:] + R[:1]): p, q = u * a + v * b, u * c + v * e; s.cz(np.stack([A + p, B + p, B + q, A + q], 1), kol)
    return s


def kabel(s, a, b, zwis=.10, r=.35, kol=CIEMNE, n=8, zarowki=None, krok=7.0):
    a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n + 1)[:, None]; l = np.linalg.norm(b - a); f = lambda t: a + (b - a) * t - np.array([0, 0, 1.]) * zwis * l * 4 * t * (1 - t); P = f(t); s.rura(P, r, kol, 3)
    if zarowki is not None: q = (np.arange(int(l / krok)) + .5)[:, None] / int(l / krok); s.pudla(f(q) - (0, 0, 1.3), [(1.1, 1.1, 1.1)], zarowki, dol=zarowki)
    return s


def kontener(s, x, y, z, dl, sz, wy, kol, kat=0.0, ziarno=0, okna=.5, swiatlo=(CICHA, SALA), lod=0):
    """Dom z kontenera: blacha falista, wnęka z oknem albo drzwiami, zaciek pod dachem."""
    L = los(ziarno, 17); s.pudlo(x, y, z, dl, sz, wy, kol, barwa(kol, .55)[:3] + (0.,), None, kat)
    if lod: return s
    c, w = math.cos(kat), math.sin(kat); G = lambda u, v: (x + u * c - v * w, y + u * w + v * c)
    for str_ in (-1, 1):
        for u in np.arange(-dl / 2 + 3.2, dl / 2 - 2, 5.2):
            if L.random() > okna: continue
            zw = L.random() < .22; a, b = (2.0, min(wy - .8, 4.0)) if zw else (3.2, 2.0); h0 = z + (.2 if zw else wy * .42); m = barwa(swiatlo[int(L.integers(0, len(swiatlo)))], L.uniform(.45, 1.15)); p = [G(u + e * a / 2, str_ * (sz / 2 + .12)) for e in (-1, 1)]; p = p if str_ < 0 else p[::-1]; s.cz([[(*p[0], h0), (*p[1], h0), (*p[1], h0 + b), (*p[0], h0 + b)]], m)
    q = [G(u, v) for u, v in ((-dl / 2, -sz / 2), (dl / 2, -sz / 2), (dl / 2, sz / 2), (-dl / 2, sz / 2))]; q = np.array(q); t = odsun(q, .18); s.pasmo(np.column_stack([t, np.full(4, z + wy - .7)]), np.column_stack([t, np.full(4, z + wy - .02)]), barwa(kol, .5)[:3] + (0.,)); return s


def schody_boczne(s, x, y, z0, z1, dl, sz=2.4, kat=0.0, kol=RDZA, biegow=None, swiatlo=None):
    """Schody zygzakiem na elewacji w płaszczyźnie X lokalnej."""
    n = biegow or max(1, round((z1 - z0) / 7)); c, w = math.cos(kat), math.sin(kat); G = lambda u, v, h: np.array([x + u * c - v * w, y + u * w + v * c, h]); d = np.array([-w, c, 0]) * sz
    for i in range(n):
        a, b = (z0 + (z1 - z0) * k / n for k in (i, i + 1)); u0, u1 = (-dl / 2, dl / 2) if i % 2 == 0 else (dl / 2, -dl / 2); A, B = G(u0, 0, a), G(u1, 0, b); q = [A, B, B + d, A + d]; q = q if (np.cross(q[1] - q[0], q[2] - q[0])[2] > 0) else q[::-1]; s.cz([q], kol); s.cz([[p - (0, 0, .5) for p in q][::-1]], barwa(kol, .6)); pasek(s, [A + (0, 0, 1.2)], [B + (0, 0, 1.2)], .25, kol)
        if swiatlo is not None: p = B + d * .5 + (0, 0, 2.6); s.pudla([p], [(.9, .9, .6)], swiatlo, dol=swiatlo)
    return s


def plac(s, ob, z, kol): return s.denko(ob, z, kol)


def drzewa_na(P, z, ziarno=0, wys=(8, 13), gatunki=((9, 5), (10, 3), (12, 2)), ton=1.0):
    """Wiersze `opis['drzewa']`: x, y, z, wysokość, promień, obrót, gatunek, odcień × 3. Numery gatunków z drzewa.json: 9 palma, 10 daktylowiec, 12 krzew."""
    P = np.asarray(P, float); n = len(P); L = los(ziarno, n, 5); w = np.array([g[1] for g in gatunki], float); g = np.array([q[0] for q in gatunki])[L.choice(len(gatunki), n, p=w / w.sum())]; h = L.uniform(*wys, n) * np.where(g == 12, .35, 1); return np.column_stack([P[:, 0], P[:, 1], np.broadcast_to(z, (n,)), h, h * np.where(g == 12, .8, .33), L.uniform(0, 2 * PI, n), g, np.repeat(L.uniform(.8, 1.2, n)[:, None], 3, 1) * ton])
