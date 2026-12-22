"""Wyposażenie wnętrz jachtu: ludzie, zieleń, meble. Każda rzecz powstaje raz (`Wzor`) i jest stawiana wiele razy.

Układ rzeczy: początek na podłodze, +X przód, +Z góra. Człowiek ma 7,2 jednostki."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from powierzchnie import jedn, listwa, loft
from powloki import rura_gladka
from warsztat import los, obrot, pud

TAU = math.tau


class Wzor:
    """Rzecz zbudowana raz; `zamien` podmienia materiały (ubrania, tkaniny, światło w pokoju)."""

    def __init__(self, f, *a):
        self.f, self.a, self.k = f, a, None

    def _zbuduj(self):
        self.k, stare, stan = [], W.dopisz, los.getstate()

        def zbierz(V, F, mat, gladko):
            M = np.array(W._uklad[-1])
            self.k.append((np.asarray(V, float).reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], [tuple(s) for s in F], mat, gladko))
        W.dopisz = zbierz
        W._uklad.append(Matrix.Identity(4))
        los.seed(hash(self.a) % 1000 if all(isinstance(q, (int, float)) for q in self.a) else len(str(self.a)))
        try:
            self.f(*self.a)
        finally:
            W.dopisz = stare
            W._uklad.pop()
            los.setstate(stan)

    def __call__(self, x, y, z, kat=0.0, sk=1.0, zamien=None):
        if self.k is None:
            self._zbuduj()
        c, s = math.cos(kat), math.sin(kat)
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]]).T * sk
        for V, F, mat, gladko in self.k:
            W.dopisz(V @ R + (x, y, z), F, zamien.get(mat, mat) if zamien else mat, gladko)


# ------------------------------------------------------------------ ludzie
def _pal(a, b, r0, r1, mat):
    W.walec(a, b, r0, mat, 6, r1)


def _tulow(z0, dx=0.0, spodnica=False):
    p = [(0, 1.75 if spodnica else 1.5, 1.05), (1.5, 1.65, 1.0), (2.35, 1.75, .95), (2.62, .7, .6)]
    Q = [[(dx * k + math.cos(a) * d / 2, math.sin(a) * w / 2, z0 + h) for a in np.linspace(0, TAU, 8, endpoint=False)] for k, (h, w, d) in enumerate(p)]
    loft(np.array(Q), 'ubior_a')


def _glowa(x, z, dlugie=False):
    obrot((x, 0, z), (0, 0, 1), [(-.58, 0), (-.40, .36), (0, .50), (.36, .40), (.55, 0)], 'skora_a', 8)
    obrot((x - .08, 0, z + .08), (0, 0, 1), [(0, .54), (.30, .47), (.56, .22), (.60, 0)], 'wlosy', 8)
    if dlugie:
        W.belka((x - .38, 0, z + .3), (x - .5, 0, z - 1.0), .85, .35, 'wlosy')


def _czlowiek(poza, nr):
    dl = nr % 2 == 1
    if poza in ('stoi', 'idzie'):
        k = .95 if poza == 'idzie' else .12
        if dl and poza == 'stoi':
            loft(np.array([[(math.cos(a) * r, math.sin(a) * r * 1.1, z) for a in np.linspace(0, TAU, 8, endpoint=False)] for z, r in ((1.2, 1.15), (3.6, .72))]), 'ubior_b')
            for s in (-1, 1):
                _pal((0, .38 * s, 0), (0, .38 * s, 1.4), .24, .26, 'skora_a')
        else:
            for s in (-1, 1):
                _pal((k * s, .42 * s, 0), (0, .42 * s, 3.7), .30, .42, 'ubior_b')
        _tulow(3.5)
        for s in (-1, 1):
            _pal((0, .95 * s, 5.75), (-k * s * .8 + .15, 1.2 * s, 3.55), .24, .19, 'ubior_a' if nr % 3 else 'skora_a')
        _glowa(.05, 6.68, dl)
    elif poza == 'siedzi':
        for s in (-1, 1):
            _pal((-.1, .42 * s, 2.15), (1.75, .5 * s, 2.15), .42, .36, 'ubior_b')
            _pal((1.75, .5 * s, 2.2), (1.85, .5 * s, 0), .34, .26, 'ubior_b')
            _pal((0, .95 * s, 4.15), (1.2, .8 * s, 2.9), .24, .19, 'ubior_a')
        _tulow(1.9, .02)
        _glowa(.1, 5.1, dl)
    else:                                   # leży na leżaku, głową ku −x
        for s in (-1, 1):
            _pal((-.4, .38 * s, 1.75), (3.3, .42 * s, 1.72), .38, .24, 'skora_a')
            _pal((-2.6, .9 * s, 2.7), (-.7, 1.05 * s, 1.9), .22, .18, 'skora_a')
        _pal((-.3, 0, 1.85), (-2.7, 0, 2.75), .74, .78, 'ubior_a')
        obrot((-3.45, 0, 3.2), (0, 0, 1), [(-.5, 0), (-.34, .36), (0, .48), (.34, .40), (.52, 0)], 'skora_a', 8)
        obrot((-3.6, 0, 3.3), (0, 0, 1), [(-.1, .5), (.25, .44), (.52, 0)], 'wlosy', 8)


LUDZIE = {p: [Wzor(_czlowiek, p, i) for i in range(4)] for p in ('stoi', 'idzie', 'siedzi', 'lezy')}
UBIORY = ['ubior_a'] * 4 + ['ubior_b'] * 3 + ['ubior_c', 'ubior_d', 'ubior_e', 'ubior_f', 'ubior_f', 'tkanina']


def czlowiek(x, y, z, kat=None, poza='stoi'):
    skora = los.choice(('skora_a', 'skora_a', 'skora_b'))
    z_ = {'ubior_a': los.choice(UBIORY), 'ubior_b': los.choice(UBIORY), 'skora_a': skora, 'wlosy': los.choice(('ubior_f', 'pien', 'pien', 'drewno_j'))}
    los.choice(LUDZIE[poza])(x, y, z, los.uniform(0, TAU) if kat is None else kat, los.uniform(.94, 1.07), z_)


def grupa(x, y, z, n=3, r=2.4):
    """Kilka osób rozmawia, twarzami do środka."""
    a0 = los.uniform(0, TAU)
    for i in range(n):
        a = a0 + TAU * i / n + los.uniform(-.3, .3)
        q = r * los.uniform(.8, 1.15)
        czlowiek(x + math.cos(a) * q, y + math.sin(a) * q, z, a + math.pi + los.uniform(-.3, .3))


# ------------------------------------------------------------------ zieleń
def _kleks(o, r, mat, splaszcz=.8, n=9, m=5):
    """Kępa liści: kula o nierównej powierzchni."""
    prof = np.linspace(-math.pi / 2, math.pi / 2, m + 2)
    V = [(o[0], o[1], o[2] - r * splaszcz)]
    for t in prof[1:-1]:
        for k in range(n):
            a = TAU * (k + (.5 if int(t * 10) % 2 else 0)) / n
            q = r * los.uniform(.82, 1.14)
            V.append((o[0] + math.cos(t) * math.cos(a) * q, o[1] + math.cos(t) * math.sin(a) * q, o[2] + math.sin(t) * q * splaszcz))
    V.append((o[0], o[1], o[2] + r * splaszcz))
    F = [(0, 1 + (k + 1) % n, 1 + k) for k in range(n)]
    for j in range(m - 1):
        a, b = 1 + j * n, 1 + (j + 1) * n
        F += [(a + k, a + (k + 1) % n, b + (k + 1) % n, b + k) for k in range(n)]
    a, e = 1 + (m - 1) * n, len(V) - 1
    F += [(a + k, a + (k + 1) % n, e) for k in range(n)]
    W.emituj(V, F, mat, True)


def _palma(nr):
    h = (17.5, 21.0, 14.0)[nr % 3]
    q = np.linspace(0, 1, 7)
    ug = 2.2 * los.uniform(.4, 1.3)
    P = np.c_[ug * q ** 2, 0 * q, h * q]
    rura_gladka(P, .58 - .26 * q, 'pien', 7)
    c = P[-1]
    n = 11
    for i in range(n):
        a = TAU * i / n + los.uniform(-.15, .15)
        dl, op = los.uniform(7.0, 8.8), los.uniform(.55, 1.05)
        t = np.linspace(0, 1, 7)
        r, z = dl * (t - .10 * t ** 2), dl * (.42 * t - op * t ** 2 * .95)
        w = 1.35 * np.sin(np.clip(t * 1.05 + .08, 0, 1) * math.pi) ** .7 + .06
        s, o = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        G = c + s * r[:, None] + np.c_[0 * t, 0 * t, z]
        zz = np.array([0, 0, 1.0])
        loft(np.stack([G + o * w[:, None] - zz * (w * .55)[:, None], G + zz * .10, G - o * w[:, None] - zz * (w * .55)[:, None], G - zz * .12], 1), 'zielen_j' if i % 3 == 0 else 'zielen', False)
    _kleks(c, .8, 'pien', .8, 6, 3)


def _drzewo(nr):
    h = (15.0, 18.5, 12.5, 16.5)[nr % 4]
    q = np.linspace(0, 1, 5)
    P = np.c_[np.sin(q * 2.2) * los.uniform(-.8, .8), np.sin(q * 1.8) * los.uniform(-.8, .8), h * .62 * q]
    rura_gladka(P, .75 - .35 * q, 'pien', 7)
    for i in range(3):
        a = TAU * i / 3 + los.uniform(-.4, .4)
        W.walec(tuple(P[3]), (P[3][0] + math.cos(a) * 3.4, P[3][1] + math.sin(a) * 3.4, h * .72), .34, 'pien', 5, .16)
    m = 'zielen_j' if nr % 4 == 2 else 'zielen'
    _kleks((P[-1][0], P[-1][1], h * .86), h * .24, m, .85, 11, 6)
    for i in range(6):
        a = TAU * i / 6 + los.uniform(-.3, .3)
        r = h * .20 * los.uniform(.8, 1.15)
        _kleks((math.cos(a) * h * .235, math.sin(a) * h * .235, h * los.uniform(.62, .80)), r, m if i % 3 else 'zielen_j', .8, 9, 5)


def _krzew(nr):
    for i in range(1 + nr % 3):
        a = TAU * i / 3 + nr
        r = los.uniform(1.3, 2.0)
        _kleks((math.cos(a) * 1.3 * (nr % 3 > 0), math.sin(a) * 1.3 * (nr % 3 > 0), r * .62), r, ('zielen', 'zielen_j')[(i + nr) % 2], .8, 8, 4)


PALMY, DRZEWA, KRZEWY = [Wzor(_palma, i) for i in range(6)], [Wzor(_drzewo, i) for i in range(6)], [Wzor(_krzew, i) for i in range(6)]
KWIATY = ('ubior_c', 'ubior_d', 'tkanina', 'zielen_j', 'zielen_j')


STROP = [None]                              # funkcja (x, y, r) → wysokość dachu; rośliny się pod nim mieszczą


def _zmiesc(x, y, z, sk, h, r):
    """Skala, przy której korona o wysokości h i promieniu r mieści się pod dachem (0, gdy nie ma miejsca)."""
    if STROP[0]:
        for _ in range(14):
            if STROP[0](x, y, r * sk) > z + h * sk + 1.2:
                break
            sk *= .92
        else:
            return 0
    return sk


def palma(x, y, z, sk=1.0):
    i = los.randrange(len(PALMY))
    sk = _zmiesc(x, y, z, sk * los.uniform(.92, 1.08), (19.5, 23.0, 16.0)[i % 3], 7.2)
    if sk > .3:
        PALMY[i](x, y, z, los.uniform(0, TAU), sk)


def drzewo(x, y, z, sk=1.0):
    i = los.randrange(len(DRZEWA))
    h = (15.0, 18.5, 12.5, 16.5)[i % 4]
    sk = _zmiesc(x, y, z, sk * los.uniform(.90, 1.1), h * 1.08, h * .42)
    if sk > .3:
        DRZEWA[i](x, y, z, los.uniform(0, TAU), sk)


def krzew(x, y, z, sk=1.0, kwiaty=False):
    los.choice(KRZEWY)(x, y, z, los.uniform(0, TAU), sk * los.uniform(.85, 1.15), {'zielen_j': los.choice(KWIATY)} if kwiaty else None)


def donica(x, y, z, r=2.6, co='krzew'):
    if co != 'krzew' and STROP[0] and STROP[0](x, y, 3) < z + 13:
        co = 'krzew'                        # za nisko na drzewo
    obrot((x, y, z), (0, 0, 1), [(0, r * .74), (2.3, r), (2.7, r), (2.7, r * .86), (2.2, r * .84)], 'kosc_j', 16)
    obrot((x, y, z), (0, 0, 1), [(2.0, r * .85), (2.35, r * .8)], 'ziemia', 12)
    {'krzew': krzew, 'palma': palma, 'drzewo': drzewo}[co](x, y, z + 2.2, r / 2.1 if co == 'krzew' else .72)


def zywoplot(P, z, w=2.4, h=3.2, donica=1.5, kwiaty=False):
    """Podłużna donica z żywopłotem wzdłuż łamanej P (n x 2)."""
    P = np.asarray(P, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]
    n = max(4, int(d[-1] / 2.0))
    s = np.linspace(0, d[-1], n)
    Q = np.c_[np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1]), 0 * s + z]
    listwa(Q, w + .9, donica, 'kosc_j', (0, 0, 1), .25)
    T = jedn(np.gradient(Q, axis=0))
    N = np.c_[-T[:, 1], T[:, 0], 0 * s]
    k = np.array([[los.uniform(.86, 1.12) for _ in range(7)] for _ in range(n)])
    e = np.clip(np.minimum(s, d[-1] - s) / 1.2, .25, 1) ** .5
    a = np.linspace(-.25, math.pi + .25, 7)
    R = Q[:, None] + N[:, None] * (np.cos(a)[None] * w * .52 * k * e[:, None])[..., None]
    R[..., 2] = z + donica - .3 + np.maximum(np.sin(a), -.1)[None] * h * k * e[:, None]
    loft(R, 'zielen')
    if kwiaty:
        for i in range(1, n - 1):
            for _ in range(2):
                q = Q[i] + N[i] * los.uniform(-.4, .4) * w
                W.pud(q[0], q[1], z + donica + h * .78, z + donica + h * 1.05, .55, .55, los.choice(KWIATY[:3]), .15, 0, los.uniform(0, 1.5))


# ------------------------------------------------------------------ meble
def _lezak():
    W.belka((3.7, 0, 1.25), (-.7, 0, 1.25), 2.3, .5, 'tkanina')
    W.belka((-.6, 0, 1.2), (-3.5, 0, 2.55), 2.3, .5, 'tkanina')
    W.belka((3.8, 0, .85), (-3.2, 0, .85), 2.5, .3, 'drewno_j')
    for x in (3.0, -2.4):
        W.pud(x, 0, 0, .8, .3, 2.2, 'drewno_j', 0)
    W.pud(-3.0, 0, 2.55, 2.95, 1.0, 1.8, 'tkanina', .15)


def _krzeslo():
    pud(0, 0, 1.55, 1.95, 1.8, 1.8, 'tkanina', .12, .3)
    W.belka((-.85, 0, 1.8), (-1.15, 0, 3.9), 1.7, .3, 'tkanina', (1, 0, 0))
    for x, y in ((.7, .7), (.7, -.7), (-.7, .7), (-.7, -.7)):
        W.pud(x, y, 0, 1.6, .18, .18, 'chrom', 0)


def _stolik(r):
    obrot((0, 0, 0), (0, 0, 1), [(0, r * .5), (.2, r * .5), (.3, .2), (2.6, .2), (2.7, r), (3.0, r)], 'kosc_j', 16)
    obrot((0, 0, 3.0), (0, 0, 1), [(0, .30), (.75, .26), (.95, .1)], 'cieplo', 8)


def _lampa(h):
    W.walec((0, 0, 0), (0, 0, h), .15, 'chrom', 6)
    obrot((0, 0, 0), (0, 0, 1), [(0, .7), (.25, .6)], 'chrom', 10)
    obrot((0, 0, h), (0, 0, 1), [(-.75, 0), (-.5, .62), (0, .85), (.5, .62), (.75, 0)], 'cieplo', 10)


def _kanapa(dl):
    pud(.35, 0, .3, 1.8, 2.7, dl, 'tkanina', .3, .3)
    pud(-1.35, 0, .3, 3.5, .9, dl, 'tkanina', .3, .3)
    for s in (-1, 1):
        pud(.1, s * dl / 2, .3, 2.6, 3.4, .8, 'tkanina', .3, .3)
    for i in range(int(dl / 3)):
        W.belka((-.7, (i + .5) * 3 - int(dl / 3) * 1.5, 1.9), (-1.05, (i + .5) * 3 - int(dl / 3) * 1.5, 3.3), 1.9, .5, 'tkanina_k' if i % 2 else 'tkanina_g', (1, 0, 0))


def _luneta():
    for a in range(3):
        W.walec((math.cos(a * 2.1) * 1.3, math.sin(a * 2.1) * 1.3, 0), (0, 0, 4.6), .12, 'chrom', 6)
    W.walec((-1.7, 0, 4.7), (2.2, 0, 6.6), .32, 'kosc_j', 10, .46)
    W.walec((2.0, 0, 6.5), (2.5, 0, 6.75), .56, 'miedz_p', 10)


def _fortepian():
    p = [(3.6, -2.4), (3.6, 2.2), (1.2, 2.4), (-1.2, 1.4), (-3.6, .6), (-4.6, -.8), (-4.2, -2.2), (-3.0, -2.5)]
    W.gran(p, 2.4, 4.0, 'lakier', .15)
    W.belka((3.0, -2.5, 4.0), (0, -2.6, 4.05), .2, .2, 'lakier')
    V = np.array([(x, y, 4.1 + (y + 2.5) * 0 + (y + 2.5) * 1.05) for x, y in p])
    loft(np.stack([V, V + (0, -.15, .2)]), 'lakier', False)
    for x, y in ((2.8, -1.6), (2.8, 1.6), (-3.4, -1.2)):
        W.walec((x, y, 0), (x, y, 2.5), .28, 'lakier', 8)
    W.pud(4.3, 0, 2.3, 2.75, 1.4, 3.9, 'tkanina', .05)
    W.pud(7.0, 0, 1.5, 1.9, 1.4, 2.6, 'lakier', .1)
    W.pud(7.0, 0, 0, 1.5, .4, 1.6, 'lakier', 0)


def _lozko(sz):
    pud(0, 0, .2, 1.3, 7.8, sz, 'drewno_j', .15, .4)
    pud(.3, 0, 1.2, 2.2, 7.0, sz - .5, 'tkanina', .35, .6)
    pud(1.3, 0, 2.1, 2.4, 4.6, sz - .1, 'tkanina_g', .15, .5)
    for s in (-1, 1):
        pud(-2.6, s * sz * .23, 2.1, 2.7, 1.5, sz * .38, 'tkanina', .25, .4)
    pud(-4.0, 0, 0, 4.4, .5, sz + 2.2, 'drewno', .15)
    for s in (-1, 1):
        obrot((-3.2, s * (sz / 2 + 1.0), 2.3), (0, 0, 1), [(0, .4), (.9, .62), (1.0, .5)], 'cieplo', 8)
        pud(-3.2, s * (sz / 2 + 1.0), 0, 2.2, 1.4, 1.5, 'drewno_j', .1)


LEZAK, KRZESLO, STOLIK, STOL, LAMPA, LAMPKA, KANAPA, SOFA, LUNETA, FORTEPIAN, LOZKO = (
    Wzor(_lezak), Wzor(_krzeslo), Wzor(_stolik, 1.7), Wzor(_stolik, 2.6), Wzor(_lampa, 9.0), Wzor(_lampa, 4.6), Wzor(_kanapa, 6.4), Wzor(_kanapa, 9.6),
    Wzor(_luneta), Wzor(_fortepian), Wzor(_lozko, 5.6))
TKANINY = ('tkanina', 'tkanina', 'tkanina_g', 'tkanina_k')


def lezak(x, y, z, kat=0.0, zajety=.4, mat=None):
    LEZAK(x, y, z, kat, 1, {'tkanina': mat or los.choice(TKANINY)})
    if los.random() < zajety:
        czlowiek(x, y, z, kat, 'lezy')


def stolik(x, y, z, n=3, zajete=.65, duzy=False, mat='tkanina'):
    (STOL if duzy else STOLIK)(x, y, z)
    a0, r = los.uniform(0, TAU), 4.3 if duzy else 3.3
    for i in range(n):
        a = a0 + TAU * i / n
        KRZESLO(x + math.cos(a) * r, y + math.sin(a) * r, z, a + math.pi, 1, {'tkanina': mat})
        if los.random() < zajete:
            czlowiek(x + math.cos(a) * r, y + math.sin(a) * r, z, a + math.pi, 'siedzi')


def sofa_luk(x, y, z, r, a0, a1, mat='tkanina', zajete=.35, oparcie=1):
    """Kanapa po łuku; oparcie na zewnątrz łuku (1) albo do środka (−1)."""
    a = np.linspace(a0, a1, max(6, int(abs(a1 - a0) * r / 2.2)))
    pr = [(-1.6, .3), (-1.6, 1.8), (.7, 1.8), (.85, 3.5), (1.6, 3.5), (1.75, .3)]
    Q = np.stack([np.c_[x + np.cos(a) * (r + d * oparcie), y + np.sin(a) * (r + d * oparcie), 0 * a + z + h] for d, h in pr], 1)
    loft(Q, mat, False)
    for q in np.arange(min(a0, a1) + 1.6 / r, max(a0, a1) - 1.6 / r, 3.0 / r):
        if los.random() < zajete:
            czlowiek(x + math.cos(q) * (r + .1 * oparcie), y + math.sin(q) * (r + .1 * oparcie), z - .1, q + (math.pi if oparcie > 0 else 0) + los.uniform(-.3, .3), 'siedzi')


def lada(P, z, w=2.6, h=4.3, stolki=1, zamkniety=False):
    """Bar wzdłuż łamanej P (n x 2): drewniany front, kamienny blat, pod blatem ciepłe światło; stołki po stronie `stolki`."""
    P = np.asarray(P, float)
    Q = np.c_[P, 0 * P[:, 0] + z]
    listwa(Q, w, h - .5, 'drewno', (0, 0, 1), .1)
    listwa(Q, w + .4, .35, 'cieplo', (0, 0, 1), .05, h - .75)
    listwa(Q, w + 1.3, .5, 'kamien', (0, 0, 1), .15, h - .4)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    T = jedn(np.gradient(P, axis=0))
    for s in np.arange(2.0, d[-1] - 1, 3.3):
        p = np.array([np.interp(s, d, P[:, i]) for i in (0, 1)])
        t = np.array([np.interp(s, d, T[:, i]) for i in (0, 1)])
        n = np.array([-t[1], t[0]]) * stolki
        q = p + n * (w / 2 + 2.0)
        obrot((q[0], q[1], z), (0, 0, 1), [(0, .7), (.15, .7), (.25, .16), (2.7, .16), (2.8, .85), (3.2, .8)], 'chrom', 8)
        if los.random() < .5:
            czlowiek(q[0], q[1], z + 1.0, math.atan2(-n[1], -n[0]), 'siedzi')


def balustrada(P, z, h=4.4, mat='szyba'):
    """Szklana balustrada z chromowaną poręczą wzdłuż łamanej P (n x 2)."""
    P = np.asarray(P, float)
    Q = np.c_[P, 0 * P[:, 0] + z]
    listwa(Q, .28, h, mat, (0, 0, 1), 0)
    listwa(Q, .55, .40, 'chrom', (0, 0, 1), .1, h)
    listwa(Q, .8, .35, 'chrom', (0, 0, 1), .1, -.05)


def schody(x0, x1, y0, y1, z0, z1, mat='kamien', porecz=True):
    """Bieg schodów od (x0, z1) w dół do (x1, z0); między y0 i y1."""
    n = max(3, round(abs(z1 - z0) / .72))
    p = []
    for i in range(n):
        x = x0 + (x1 - x0) * i / n
        z = z1 - (z1 - z0) * i / n
        p += [(x, z), (x + (x1 - x0) / n, z)]
    p += [(x1, z0 - .2), (x0, z0 - .2)]
    loft(np.array([[(a, y, b) for a, b in p] for y in (y0, y1)]), mat, False)
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 1) / n
        z = z1 - (z1 - z0) * i / n
        s = 1 if x1 > x0 else -1
        W.pud(x + .06 * s, (y0 + y1) / 2, z - .30, z - .08, .12, abs(y1 - y0) * .92, 'cieplo', 0)
    if porecz:
        for y in (y0, y1):
            a, b = np.array([x0, y, z1]), np.array([x1, y, z0])
            Q = a + (b - a) * np.linspace(0, 1, 4)[:, None]
            listwa(Q, .25, 4.2, 'szyba', (0, 0, 1), 0)
            listwa(Q, .5, .4, 'chrom', (0, 0, 1), .1, 4.2)


def basen(P, z, h=1.1, mat='kamien', brzeg=2.0):
    """Basen o obrysie P (n x 2, zamknięty, przeciwnie do zegara): kamienny brzeg i tafla wody."""
    P = np.asarray(P, float)
    n = len(P)
    T = jedn(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    N = np.c_[T[:, 1], -T[:, 0]]
    A, B = P, P + N * brzeg
    Q = np.stack([np.c_[A, 0 * A[:, 0] + z - .1], np.c_[B, 0 * A[:, 0] + z - .1], np.c_[B, 0 * A[:, 0] + z + h - .25], np.c_[B - N * .25, 0 * A[:, 0] + z + h], np.c_[A, 0 * A[:, 0] + z + h]], 1)
    loft(np.concatenate([Q, Q[:1]]), mat, False, (False, False))
    listwa(np.c_[np.concatenate([B, B[:1]]) + np.concatenate([N, N[:1]]) * .15, np.full(n + 1, z)], .4, .35, 'cieplo', (0, 0, 1), .05)
    I = P + N * .05
    loft(np.stack([np.c_[I, 0 * I[:, 0] + z + .05], np.c_[I, 0 * I[:, 0] + z + h - .35]]), 'woda', False)


def owal(x, y, a, b, n=40, k=2.0, kat=0.0):
    """Superelipsa: k = 2 elipsa, większe k — zaokrąglony prostokąt."""
    t = np.linspace(0, TAU, n, endpoint=False)
    c, s = np.cos(t), np.sin(t)
    p = np.c_[np.sign(c) * np.abs(c) ** (2 / k) * a, np.sign(s) * np.abs(s) ** (2 / k) * b]
    return np.c_[x + p[:, 0] * math.cos(kat) - p[:, 1] * math.sin(kat), y + p[:, 0] * math.sin(kat) + p[:, 1] * math.cos(kat)]


def plaster(P, z0, z1, mat):
    """Płaska płytka o dowolnym obrysie P (n x 2)."""
    P = np.asarray(P, float)
    loft(np.stack([np.c_[P, 0 * P[:, 0] + z0], np.c_[P, 0 * P[:, 0] + z1]]), mat, False)


def sciezka(P, z, w, mat='kamien', gr=.25):
    P = np.asarray(P, float)
    listwa(np.c_[P, 0 * P[:, 0] + z], w, gr, mat, (0, 0, 1), .05)
