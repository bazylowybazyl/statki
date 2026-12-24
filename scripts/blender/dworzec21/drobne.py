# DROBNE ELEMENTY DWORCA wspólne dla wszystkich odmian: lampy, ławki, donice, kioski, schody ruchome, zegary peronowe. Każda funkcja
# oddaje bufor z początkiem na podłodze; wstawia się go przez `Bufor.wstaw`. Wymiary ludzkie: 1,75 m to dorosły.
import functools
import numpy as np
from siatka import A, PI, Bufor
from barwy import *


def bufor(f):
    @functools.lru_cache(None)
    def g(*a, **k):
        b = Bufor(); f(b, *a, **k); return b
    return g


@bufor
def latarnia(b, h=13.0, ramion=4):
    """Kandelabr peronowy: mosiężny trzon na kamiennej stopie, korona kul."""
    b.toczenie((0, 0, 0), [(1.5, 0), (1.5, .9), (.9, 1.5)], KAMIEN_J, 6, gladko=False)
    b.toczenie((0, 0, 0), [(.62, 1.4), (.30, 2.6), (.24, h * .55), (.42, h * .57), (.20, h * .60), (.20, h)], MOSIADZ, 5)
    for i in range(ramion):
        a = i * 2 * PI / ramion; c, s = np.cos(a), np.sin(a)
        b.lamana([(0, 0, h - 2.4), (c * 1.5, s * 1.5, h - 2.9), (c * 2.5, s * 2.5, h - 2.0)], .22, .22, MOSIADZ); kula(b, c * 2.5, s * 2.5, h - 1.0, 1.0, KLOSZ, 8, 4)
    kula(b, 0, 0, h + 1.2, 1.35, KLOSZ, 8, 5)


def kula(b, x, g, z, r, m, n=6, k=4):
    t = np.linspace(-PI / 2, PI / 2, k + 1); b.toczenie((x, g, z), np.column_stack([np.maximum(r * np.cos(t), 1e-4), r * np.sin(t)]), m, n)


@bufor
def lawka(b, l=9.0):
    b.pudlo(-l / 2, l / 2, -.32, .32, .40, .54, DREWNO); b.pudlo(-l / 2, l / 2, -.06, .06, .54, 1.12, DREWNO, 'z-')
    b.skrzynie([(x, 0, 0) for x in np.linspace(-l / 2 + .5, l / 2 - .5, 4)], (.22, .56, .42), MOSIADZ, 'z- z+')


GATUNKI = dict(platan=.40, lipa=.30, brzoza=.205, topola=.108, cyprys=.079, pinia=.42, wisnia=.457, kwitnace=.378, palma=.27, daktylowiec=.41, krzew=.68, dab=.445, bananowiec=.63, paproc=.8)      # promień korony drzewa o wysokości 1 (atlas: tor21/koncepcje/trasa/zielen.py)
_OSMIO = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)


def drzewo(b, x, g, z, h, gatunek='lipa', r=None):
    """Miejsce prawdziwego drzewa (atlas toru) i jego bryła zastępcza: ośmiościan korony i pień."""
    r = GATUNKI[gatunek] * h if r is None else r; b.drzewa.append((x, g, z, h, r, gatunek)); pien = h * (.30 if gatunek not in ('krzew', 'cyprys') else .04); V = _OSMIO * A(r, r, (h - pien) / 2) + A(x, g, z + pien + (h - pien) / 2); m = KORONA_K if gatunek in ('wisnia', 'kwitnace') else (KORONA, KORONA_J)[int(abs(x * 7 + g * 3)) % 2]
    b.tr([V[[i, (i + 1) % 4, 4]] for i in range(4)] + [V[[(i + 1) % 4, i, 5]] for i in range(4)], m); w = h * .022 + .1
    if pien > 1: b.skrzynie((x, g, z), (w, w, pien * 1.3), KORONA, 'z- z+')


@bufor
def donica(b, r=2.6, h=7.5, ziarno=0):
    """Drzewo w kamiennej donicy."""
    b.toczenie((0, 0, 0), [(r, 0), (r * 1.12, 1.1), (r * 1.12, 1.4), (r * .92, 1.4), (r * .92, 1.15), (0, 1.15)], [KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, ZIELEN], 10, gladko=False); drzewo(b, 0, 0, 1.1, h - 1.1, ('lipa', 'kwitnace', 'platan')[ziarno % 3])


@bufor
def kiosk(b, l=16.0, d=6.0):
    """Pawilon kawiarni albo kasy: szkło w mosiądzu, daszek i świecący szyld."""
    b.pudlo(-l / 2, l / 2, -d / 2, d / 2, 0, .7, GRANAT, 'z-'); b.pudlo(-l / 2 + .3, l / 2 - .3, -d / 2 + .3, d / 2 - .3, .7, 3.6, CIEPLE, 'z- z+')
    n = 9; x = np.linspace(-l / 2 + .2, l / 2 - .2, n)
    for g in (-d / 2 + .2, d / 2 - .2): b.skrzynie(np.column_stack([x, 0 * x + g, 0 * x + .7]), (.24, .24, 2.9), MOSIADZ, 'z- z+')
    b.pudlo(-l / 2 - 1.3, l / 2 + 1.3, -d / 2 - 1.5, d / 2 + 1.5, 3.6, 4.2, KAMIEN_J, faza=.3); b.pudlo(-l * .3, l * .3, -d / 2 - .4, d / 2 + .4, 4.2, 5.4, GRANAT, 'z-')
    for s in (-1, 1): b.kw([[(-s * l * .27, s * (d / 2 + .43), 4.45), (s * l * .27, s * (d / 2 + .43), 4.45), (s * l * .27, s * (d / 2 + .43), 5.15), (-s * l * .27, s * (d / 2 + .43), 5.15)][:: 1 if s < 0 else 1]], LITERY)


def schody_ruchome(b, x0, x1, g, z0, z1, szer=5.2, biegi=2, wsporniki=True):
    """Bieg schodów ruchomych wzdłuż x od (x0, z0) do (x1, z1): kilka taśm obok siebie, pełne balustrady ze światłem w poręczy."""
    s = np.sign(x1 - x0); k = (z1 - z0) / abs(x1 - x0); a, c = A(x0, g, z0), A(x1, g, z1); t = (c - a) / np.linalg.norm(c - a)
    ile = biegi + 1; bok = (np.arange(ile) - biegi / 2) * szer
    dol = lambda dg, dz: [A(x0 - s * 4, g + dg, z0 + dz), A(x0, g + dg, z0 + dz), A(x1, g + dg, z1 + dz), A(x1 + s * 4, g + dg, z1 + dz)]
    for i in range(biegi):                                                     # taśma: stopnie jako ząbkowany pas co 0,9 m wysokości
        n = max(4, int((z1 - z0) / 2.6)); xx = np.linspace(x0, x1, n + 1); zz = np.linspace(z0, z1, n + 1); P = []
        for j in range(n): P += [(xx[j], zz[j]), (xx[j + 1], zz[j] + .02)]
        P.append((xx[-1], zz[-1])); P = np.array(P); q0, q1 = g + bok[i] + .55, g + bok[i + 1] - .55
        S = np.stack([np.column_stack([P[:, 0], 0 * P[:, 0] + q, P[:, 1] + .12]) for q in ((q0, q1) if s > 0 else (q1, q0))], 1); b.siec(S, np.where(np.arange(2 * n) % 2, STAL, GRAFIT)[:, None])
    for q in bok:
        b.lamana(dol(q, .35), .5, 1.7, STAL); b.lamana(dol(q, 1.32), .42, .24, LAMPA)
    b.lamana(dol(0, -1.1), szer * biegi + .8, 1.5, KAMIEN_J)
    if wsporniki:
        for f in (.33, .66): p = a + (c - a) * f; b.pudlo(p[0] - .8, p[0] + .8, g - 1.4, g + 1.4, z0, p[2] - 1.6, KAMIEN, 'z- z+')


@bufor
def zegar_peronowy(b, r=2.6, h=11.0):
    """Dwustronny zegar na słupie."""
    b.toczenie((0, 0, 0), [(.7, 0), (.5, .8), (.24, 1.4), (.22, h - r)], MOSIADZ, 8); tarcza_zegara(b, 0, -.55, h, r); b.wstaw(_tylna(r, h), [(0, 0, 0, PI)])


@bufor
def _tylna(b, r, h): tarcza_zegara(b, 0, -.55, h, r)


def tarcza_zegara(b, x, g, z, r, godzina=(10, 8), wskazowki=True, obwod=32):
    """Zegar licem ku −g: mosiężna obręcz, kremowa tarcza, kreski i wskazówki (w grze wskazówki rysuje shader na osobnym kwadracie)."""
    b.toczenie((x, g, z), [(r * 1.0, -.10 * r), (r * 1.19, -.06 * r), (r * 1.19, .05 * r), (r * 1.10, .105 * r), (r * 1.0, .075 * r), (r * .985, .02 * r)], [MOSIADZ_C, MOSIADZ, MOSIADZ, MOSIADZ, MOSIADZ_C], obwod, 'g')
    k = np.arange(obwod) * 2 * PI / obwod; b.wielokat(np.column_stack([x + r * np.cos(k), 0 * k + g - .02 * r, z + r * np.sin(k)]), TARCZA)
    if not wskazowki: return
    y = g - .034 * r
    def kreska(kat, a, c, s0, s1, m=GRANAT, dy=0.0):
        d, n = A(np.sin(kat), 0, np.cos(kat)), A(np.cos(kat), 0, -np.sin(kat)); o = A(x, y - dy, z); b.kw([[o + d * a - n * s0, o + d * a + n * s0, o + d * c + n * s1, o + d * c - n * s1]], m)
    for i in range(12): kreska(i * PI / 6, r * (.74 if i % 3 else .68), r * .90, r * (.020 if i % 3 else .034), r * (.020 if i % 3 else .034))
    for i in range(60):
        if i % 5: kreska(i * PI / 30, r * .86, r * .90, r * .006, r * .006)
    h, mi = godzina; kreska((h % 12 + mi / 60) * PI / 6, -r * .12, r * .52, r * .045, r * .030, dy=.004 * r); kreska(mi * PI / 30, -r * .16, r * .80, r * .034, r * .016, dy=.008 * r)
    b.toczenie((x, y - .01 * r, z), [(r * .07, 0), (r * .05, r * .02), (0, r * .02)], MOSIADZ, 10, 'g')
