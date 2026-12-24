# WIELKA KOLEJKA · belka toru: odcinek 120 m w ramie toru (x wzdłuż jazdy −60 … 60, y w bok, z w górę, zero na wysokości głów pasażerów).
# Shader gnie ją wzdłuż osi. `par` SIERP: o ile stępka schodzi razem z sierpem (1 — cała głębokość) i jak pogrubia się w bok.
# Przekrój jak w projekcie (`bryly_toru.belka`): skrzynia ze światłem na kantach i na stępce, dwie złote szyny na żebrach.
import numpy as np
from ksztalty import *

POL = 60.0
LINIA_Z = (-22.25, -26.2)                            # listwa światła na kancie
SZYNA = (13.0, -12.5, 2.0)                           # bok, wysokość, promień
S1 = (SIERP, 4095)


def _wzdluz(b, xs, a, c, kol, pa=(0, 0), pc=(0, 0), na=None, nc=None):
    """Ściana wzdłuż belki między punktami przekroju a i c = (bok, wysokość); osobne `par` na obu krawędziach, normalna gładka z na / nc."""
    xs = np.asarray(xs, float); e = np.array([c[0] - a[0], c[1] - a[1]]); n = np.array([-e[1], e[0]]); n = n / np.linalg.norm(n); sr = np.array([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 26.0]); n = n if n @ sr >= 0 or abs(n @ sr) < 1e-6 else -n
    p = lambda x, q: np.column_stack([x, np.full(len(x), q[0]), np.full(len(x), q[1])]); Q = np.stack([p(xs[:-1], a), p(xs[1:], a), p(xs[1:], c), p(xs[:-1], c)], 1); w = lambda q: np.array([0.0, *(n if q is None else jedn(q))]); N = np.stack([w(na), w(na), w(nc), w(nc)]); P = np.array([pa, pa, pc, pc], float)
    b.czworokaty(Q, kol, np.broadcast_to(P, (len(Q), 4, 2)), np.broadcast_to(N, (len(Q), 4, 3)))


def _skrzynia(b, xs, barwa_linii, stepka, uproszczona=False):
    g, d = LINIA_Z
    _wzdluz(b, xs, (-4, -18.5), (4, -18.5), PORC)
    for z in (-1, 1):
        q = lambda y, h: (z * y, h)
        if not uproszczona:
            _wzdluz(b, xs, q(4, -18.5), q(7.6, -21.45), PORC, na=(z * .45, 1), nc=(z * .9, .6)); _wzdluz(b, xs, q(7.6, -21.45), q(7.95, g), MOSIADZ)
            _wzdluz(b, xs, q(7.95, g), q(7.95, d), barwa_linii, linia(0, 1, g - d), linia(0, -1, g - d), (z, 0), (z, 0)); _wzdluz(b, xs, q(7.95, d), q(7.6, -27.0), MOSIADZ)
            _wzdluz(b, xs, q(7.6, -27.0), q(5.2, -32.0), MUSZLA, na=(z, -.12), nc=(z, -.42))
        else:
            _wzdluz(b, xs, q(4, -18.5), q(7.95, g), PORC); _wzdluz(b, xs, q(7.95, g), q(7.95, d), barwa_linii, linia(0, 1, g - d), linia(0, -1, g - d), (z, 0), (z, 0)); _wzdluz(b, xs, q(7.95, d), q(5.2, -32.0), MUSZLA)
        _wzdluz(b, xs, q(5.2, -32.0), q(2.4, -35.0), MUSZLA, (SIERP, 1), S1)                   # bok sierpa: normalną liczy shader z głębokości
    _wzdluz(b, xs, (-2.4, -35.0), (2.4, -35.0), stepka, linia(1, -1, 4.8), linia(1, 1, 4.8), (0, -1), (0, -1))


def _szyny(b, xs, n, kol=ZLOTO):
    y0, h0, r = SZYNA; f = np.linspace(0, 2 * PI, n, endpoint=False) + PI / n
    for z in (-1, 1):
        o = np.column_stack([np.cos(f), np.sin(f)]); p = np.column_stack([z * y0 + r * o[:, 0], h0 + r * o[:, 1]])
        for i in range(n): j = (i + 1) % n; Q = np.stack([np.column_stack([x, np.full(len(x), k[0]), np.full(len(x), k[1])]) for x, k in ((xs[:-1], p[i]), (xs[1:], p[i]), (xs[1:], p[j]), (xs[:-1], p[j]))], 1); N = np.array([(0, *o[i]), (0, *o[i]), (0, *o[j]), (0, *o[j])]); b.czworokaty(Q, kol, (SZYNA_, 1000), np.broadcast_to(N, (len(Q), 4, 3)))


ZEBRA = np.array([-48., -24, 0, 24, 48])
def _zebra(b):
    """Żebro: szeroki korzeń na grzbiecie, zwęża się ku szynie, pod nią siodło, które obejmuje ją od dołu. Pod żebrem zastrzał do kantu skrzyni."""
    for x in ZEBRA:
        for z in (-1, 1):
            q = lambda e, y, h: (x + e, z * y, h)
            G = [q(-4.8, 3.6, -18.45), q(4.8, 3.6, -18.45), q(2.5, 11.4, -14.55), q(-2.5, 11.4, -14.55)]; D = [q(-3.4, 6.9, -21.3), q(3.4, 6.9, -21.3), q(2.0, 12.2, -15.9), q(-2.0, 12.2, -15.9)]
            b.czworokaty([G, D, [G[1], D[1], D[2], G[2]], [G[0], D[0], D[3], G[3]]], PORC, od=np.mean(G + D, 0))
            S = [q(-2.6, 10.7, -13.6), q(2.6, 10.7, -13.6), q(2.6, 11.7, -15.5), q(-2.6, 11.7, -15.5)]; W = [q(-2.6, 15.1, -13.9), q(2.6, 15.1, -13.9), q(2.6, 13.9, -15.6), q(-2.6, 13.9, -15.6)]                      # siodło pod szyną
            b.czworokaty([S, W, [S[3], S[2], W[2], W[3]], [S[0], S[3], W[3], W[0]], [S[1], S[2], W[2], W[1]]], MOSIADZ, od=q(0, 13, -13.0))


def _lacznik(b, x=0.0, kol=MOSIADZ):
    """Obejma, którą kończy się prefabrykat: obiega skrzynię i schodzi z sierpem aż pod stępkę."""
    ob = [(4.3, -18.1, (0, 0)), (8.1, -21.2, (0, 0)), (8.35, -27.2, (0, 0)), (5.7, -32.2, (SIERP, 1)), (2.8, -35.6, S1)]; e = 1.7
    pas = [(z * y, h, p) for z, l in ((-1, ob[::-1]), (1, ob)) for y, h, p in l]
    for (y0, h0, p0), (y1, h1, p1) in zip(pas, pas[1:] + pas[:1]):
        if max(h0, h1) < -35 and min(abs(y0), abs(y1)) < 3 and y0 * y1 < 0: b.czworokaty([[(x - e, y0, h0), (x + e, y0, h0), (x + e, y1, h1), (x - e, y1, h1)]], kol, np.array([[S1] * 4], float), od=(x, 0, -26)); continue
        b.czworokaty([[(x - e, y0, h0), (x + e, y0, h0), (x + e, y1, h1), (x - e, y1, h1)]], kol, np.array([[p0, p0, p1, p1]], float), od=(x, 0, -26))


def _cewki(b):
    """Stojan silnika liniowego na grzbiecie: rząd miedzianych pakietów w porcelanowym korycie, co drugi z turkusową szczeliną."""
    for z in (-1, 1): b.czworokaty([[(-POL, z * 2.7, -18.45), (POL, z * 2.7, -18.45), (POL, z * 2.0, -17.0), (-POL, z * 2.0, -17.0)]], PORC, od=(0, 0, -18))
    for i, x in enumerate(np.arange(-55, 60, 10.0)):
        a, c = 3.6, 1.7; G = [(x - a, -c, -16.1), (x + a, -c, -16.1), (x + a, c, -16.1), (x - a, c, -16.1)]; b.czworokaty([G, *[[(x - a, z * c, -16.1), (x + a, z * c, -16.1), (x + a, z * c, -17.4), (x - a, z * c, -17.4)] for z in (-1, 1)], *[[(x + z * a, -c, -16.1), (x + z * a, c, -16.1), (x + z * a, c, -18.4), (x + z * a, -c, -18.4)] for z in (-1, 1)]], [ZLOTO, MOSIADZ, MOSIADZ, STAL, STAL], od=(x, 0, -17.2))
        b.czworokaty([[(x + a + .7, -1.5, -17.3), (x + 10 - a - .7, -1.5, -17.3), (x + 10 - a - .7, 1.5, -17.3), (x + a + .7, 1.5, -17.3)]], TURKUS, od=(x, 0, -30))


def belka(naped=False, poziom=0):
    b = Zbior(); lin, st = (TURKUS if naped else ciemniej(CIEPLE, .62)), STEPKA
    if poziom == 0:
        xs = np.linspace(-POL, POL, 9); _skrzynia(b, xs, lin, st); _szyny(b, xs, 6); _zebra(b); _lacznik(b)
        if naped: _cewki(b)
    elif poziom == 1:
        xs = np.linspace(-POL, POL, 5); _skrzynia(b, xs, lin, st, True); y0, h0, r = SZYNA
        for z in (-1, 1): _wzdluz(b, xs, (z * (y0 - r), h0 - .3), (z * (y0 - .2), h0 + r * .9), ZLOTO, (SZYNA_, 1000), (SZYNA_, 1000)); _wzdluz(b, xs, (z * (y0 - .2), h0 + r * .9), (z * (y0 + r), h0 - .3), ZLOTO, (SZYNA_, 1000), (SZYNA_, 1000)); _wzdluz(b, xs, (z * (y0 + r), h0 - .3), (z * (y0 - r), h0 - .3), ciemniej(ZLOTO, .6), na=(0, -1), nc=(0, -1))
        od = len(b.p); b.czworokaty([[(x - 4.0, z * 3.8, -18.4), (x + 4.0, z * 3.8, -18.4), (x + 2.6, z * 12.2, -14.4), (x - 2.6, z * 12.2, -14.4)] for x in ZEBRA for z in (-1, 1)], PORC, od=(0, 0, -60)); b.dwustronnie(od)
        if naped: _wzdluz(b, xs[[0, -1]], (-1.7, -16.2), (1.7, -16.2), tuple(np.array(ZLOTO) * .6 + np.array((.02, .14, .16, 0))))
    else:                                                                    # z ponad 9 km belka ma 2–4 piksele: płaski wierzch o wspólnej barwie szyn, żeber i grzbietu, dwie listwy, boki
        xs = np.linspace(-POL, POL, 3); w = np.array(PORC) * .56 + np.array(ZLOTO) * .44 + (np.array((-.09, .08, .13, 0)) if naped else 0); lin, st = (ciemniej(lin, .72), ciemniej(st, .80)) if naped else (lin, st); g, d = LINIA_Z; _wzdluz(b, xs, (-10.4, -14.6), (10.4, -14.6), tuple(w), (SZYNA_, 330), (SZYNA_, 330))
        for z in (-1, 1): _wzdluz(b, xs, (z * 10.4, -14.6), (z * 8.6, g + 1.2), tuple(w * .8)); _wzdluz(b, xs, (z * 8.6, g + 1.2), (z * 7.95, d), lin, linia(0, 1, g - d), linia(0, -1, g - d), (z, .3), (z, 0)); _wzdluz(b, xs, (z * 7.95, d), (z * 2.4, -35.0), MUSZLA, (SIERP, 1), S1)
        _wzdluz(b, xs, (-2.4, -35.0), (2.4, -35.0), st, linia(1, -1, 4.8), linia(1, 1, 4.8), (0, -1), (0, -1))      # stępka: bez niej łuk widziany od spodu jest pusty w środku
    return b


if __name__ == '__main__':
    for n in (False, True): print('napęd' if n else 'zwykła', [belka(n, p).ile for p in range(3)])
