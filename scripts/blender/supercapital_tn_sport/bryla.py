"""Gołe powierzchnie kadłuba do oceny linii, zanim powstaną płyty i detal."""
import math

import numpy as np

import linie as L
import warsztat as W
from powierzchnie import liczba, loft, pas, podklad
from warsztat import obie, nowa, obrot, srodek


def lico(S, mat='kosc', u=None, nu=150, nv=14, gr=5.0):
    podklad(S, mat, 0.0, nu, nv, u, gr=gr)


def rosnie(m, dl=400):
    return lambda x: m * np.clip((880 - x) / dl, 0, 1)


def kropla():
    nowa('kadłub', 'Kropla')
    lico(pas(L.MASKA, L.BARK, rosnie(5), 1, (-770, 880)), nu=260)
    lico(pas(L.BARK, L.WEW, 0, 1, (680, 880)))
    lico(pas(L.BARK, L.STOPA, 0, 1, (-770, 680)), 'popiel_c', nu=200)


def blotnik():
    nowa('kadłub', 'Błotnik')
    U = (-80, 880)
    lico(pas(L.STOPA, L.KANAL, 0, 1, (-80, 680)), 'grafit')
    lico(pas(L.KANAL, L.WEW, 0, 1, (-80, 680)), 'popiel_c')
    S = pas(L.WEW, L.GRZB, rosnie(1.5), 1, U)
    podklad(S, 'kosc', 0, 150, 3, U, (0, .20), 5)
    podklad(S, 'popiel_c', -2.2, 150, 6, U, (.20, .84), 4)
    podklad(S, 'kosc', 0, 150, 3, U, (.84, 1), 5)
    lico(pas(L.GRZB, L.BOK, rosnie(2.5), 1, U))
    lico(pas(L.BOK, L.KRAW_F, rosnie(1), 1, U))


def wanna():
    nowa('kadłub', 'Wanna')
    U = (-770, 880)
    lico(pas(L.KRAW, L.OBRYS, 0, 1, U), 'grafit')
    lico(pas(L.OBRYS, L.OBLO1, rosnie(4), 1, U))
    lico(pas(L.OBLO1, L.OBLO2, 2, 1, U), 'popiel')
    lico(pas(L.OBLO2, L.STEPKA, 0, 1, U), 'popiel')


def biodro():
    nowa('kadłub', 'Biodro')
    U = (0, 1)
    lico(pas(L.B_KRAW, L.B_BOK, 1.5, 1, U))
    lico(pas(L.B_BOK, L.B_GRZB, 5, 1, U))
    S = pas(L.B_GRZB, L.B_WEW, 7, 1, U)
    podklad(S, 'kosc', 0, 150, 3, U, (0, .07), 5)
    podklad(S, 'popiel_c', -2.2, 150, 6, U, (.07, .40), 4)
    podklad(S, 'kosc', 0, 150, 8, U, (.40, 1), 5)
    lico(pas(L.B_WEW, L.B_STOPA, 0, 1, U), 'popiel_c')


def tunel():
    nowa('kadłub', 'Tunel')
    a, b = L.STOPA, liczba([(p[0], p[1]) for p in L.B_STOPA.Y[::-1]])
    lico(pas(a, lambda x: np.stack([x, b(x), 0 * x - 36], -1), 0, 1, (-770, -146)), 'grafit')
    lico(pas(a, lambda x: np.stack([x, 0 * x + 200, 0 * x - 36.5], -1), 0, 1, (-146, -80)), 'grafit')


def przypora():
    nowa('kadłub', 'Przypora')
    n, m = 44, 9
    t = np.linspace(0, 1, n)
    A, B = L.P_PRZOD(t), L.P_TYL(t)
    T = L.P_PRZOD.d(t) + L.P_TYL.d(t)
    N = np.cross(B - A, T)
    N = N / np.linalg.norm(N, axis=1)[:, None]
    N *= np.sign(N[:, 2])[:, None]
    k = np.linspace(0, 1, m)
    g = np.interp(t, [0, .5, 1], [16, 12, 9])
    Q = []
    for i in range(n):
        gora = [A[i] + (B[i] - A[i]) * q + N[i] * g[i] * .55 * (4 * q * (1 - q)) ** .6 for q in k]
        dol = [A[i] + (B[i] - A[i]) * q - N[i] * g[i] * .45 * (4 * q * (1 - q)) ** .6 for q in k[-2:0:-1]]
        Q.append(gora + dol)
    loft(np.array(Q), 'kosc')


def rufa():
    nowa('napęd', 'Silniki')
    for x, y, z, r, xw in L.SILNIKI:
        obrot((x, y, z), (-1, 0, 0), [(0, r * .9), (20, r), (x - xw - 30, r), (x - xw, r * .92)], 'silnik', 56)
        obrot((xw, y, z), (-1, 0, 0), [(0, r * .84), (1, r * .84)], 'zar', 48)
        obrot((-752, y, z), (-1, 0, 0), [(0, r + 4), (12, r + 11), (44, r + 11), (50, r + 6), (50, r - 2)], 'kosc', 56)
    for y in (86, 122):
        obrot((-700, y, -13), (-1, 0, 0), [(0, 20), (100, 20), (110, 18)], 'silnik', 32)
        obrot((-810, y, -13), (-1, 0, 0), [(0, 15), (1, 15)], 'zar', 32)


# --------------------------------------------------------- kabina: łza mostka z pasami szyb i żaluzją nad reaktorem
def v_na(z_funkcja, S=L.KABINA):
    """v(x), w którym powierzchnia kabiny ma wysokość z(x)."""
    k = np.linspace(0, 1, 81)

    def f(x):
        x = np.asarray(x, float)
        p = S.p(x[..., None], np.broadcast_to(k, x.shape + (81,)))[..., 2]
        c = np.broadcast_to(np.asarray(z_funkcja(x), float), x.shape)
        q = np.array([np.interp(zz, r, k) for zz, r in zip(c.ravel(), p.reshape(-1, 81))])
        return q.reshape(x.shape)
    return f


def lata(S, x0, x1, vA, vB, mat, h=0.0, nu=120, nv=10, gr=3.0):
    u = np.linspace(x0, x1, nu + 1)
    a, b = np.broadcast_to(vA(u), u.shape), np.broadcast_to(vB(u), u.shape)
    t = np.linspace(0, 1, nv + 1)
    U = np.repeat(u[:, None], nv + 1, 1)
    V = a[:, None] + (b - a)[:, None] * t
    P, N, _, _ = S.ramka(U, V)
    from powierzchnie import _obwod, _siatka, emituj_np
    F = _siatka(nu + 1, nv + 1, S.znak)
    n = (nu + 1) * (nv + 1)
    o = _obwod(nu + 1, nv + 1)
    B = [((i, j, n + j, n + i) if S.znak < 0 else (j, i, n + i, n + j)) for i, j in zip(o, o[1:] + o[:1])]
    emituj_np(np.concatenate([(P + N * h).reshape(-1, 3), (P + N * (h - gr)).reshape(-1, 3)]), F + [tuple(n + i for i in reversed(s)) for s in F] + B, mat)


def kabina():
    nowa('nadbudówka', 'Kabina')
    S = L.KABINA
    st = lambda c: (lambda u: np.full(np.shape(u), float(c)))
    X0, X1 = -520.0, 261.0
    R0 = -196.0         # gródź między mostkiem a reaktorem
    pasy = [(lambda x: 84 + 0 * x, lambda x: 90 + 0 * x), (lambda x: 103 + 0 * x, lambda x: 109 + 0 * x), (lambda x: 124 + 0 * x, lambda x: 141 + 0 * x)]
    vv = [(v_na(a), v_na(b)) for a, b in pasy]
    lata(S, R0, X1, st(0), vv[0][0], 'kosc')
    for i in range(3):
        g = vv[i + 1][0] if i < 2 else st(1)
        lata(S, R0, X1, vv[i][1], g, 'kosc')
        lata(S, R0, X1, vv[i][0], vv[i][1], 'szklo', -2.5)
    # skrzela i żaluzja nad reaktorem
    zg = v_na(lambda x: L.K_SZCZYT(x) - 17)
    lata(S, X0, R0, st(0), lambda u: np.maximum(zg(u) - .06, .45), 'kosc', gr=9)
    for x in np.linspace(R0 - 30, X0 + 32, 9):
        lata(S, x - 7, x + 7, lambda u: np.maximum(zg(u) - .1, .4), st(1), 'popiel_c', -2, 3, 14, 3)


def pletwa(wariant='rekin'):
    nowa('nadbudówka', 'Płetwa')
    t = np.linspace(0, 1, 16)
    if wariant == 'rekin':
        zb = 148 + 104 * t
        nx = -14 - 196 * (.42 * t + .58 * t ** 1.9)
        tx = -214 - 34 * np.cos(t * 1.55) ** 1.6 * (1 - .15 * t)
    else:                                   # długa płetwa Le Mans
        zb = 92 + 98 * t
        nx = -120 - 40 * t
        tx = -470 - 30 * t
    g = 11 * (1 - t) ** .8 + 3
    Q = [[(a, 0, z), (a * .78 + b * .22, -h * .42, z), (a * .4 + b * .6, -h * .5, z), (b, 0, z), (a * .4 + b * .6, h * .5, z), (a * .78 + b * .22, h * .42, z)]
         for a, b, z, h in zip(nx, tx, zb, g)]
    loft(np.array(Q), 'kosc')


def poklad():
    """Pokład artyleryjski: ciemniejszy klin od nosa po mostek."""
    nowa('kadłub', 'Pokład')
    x = np.linspace(214, 806, 60)
    w = np.interp(x, [214, 300, 420, 540, 650, 740, 806], [57, 55, 50, 42.5, 31, 17, 1])
    z = L.MASKA(x)[:, 2]
    Q = np.stack([np.c_[x, -w, z - 12], np.c_[x, w, z - 12], np.c_[x, w, z - w * w * .0018 + 2.2], np.c_[x, w - np.minimum(2.4, w * .5), z - w * w * .0014 + 4.6],
                  np.c_[x, 0 * w, z + 5.2], np.c_[x, -w + np.minimum(2.4, w * .5), z - w * w * .0014 + 4.6], np.c_[x, -w, z - w * w * .0018 + 2.2]], 1)
    loft(Q, 'popiel')
    for x in (520, 310, -592):
        z = float(L.MASKA(np.array(float(x)))[2])
        obrot((x, 0, z - 8), (0, 0, 1), [(0, 46), (12, 46), (15, 43)], 'popiel_c', 48)
        obrot((x, 0, z + 7), (0, 0, 1), [(0, 38), (20, 34), (24, 30)], 'kosc_c', 8)
        for y in (-13, 0, 13):
            W.walec((x + 26, y, z + 19), (x + 138, y, z + 21), 4.2, 'tytan', 12)


def stepka():
    nowa('kadłub', 'Stępka')
    n = 60
    x = np.linspace(-500, 330, n)
    s = np.sin(np.clip((x + 500) / 830, 0, 1) * math.pi) ** .42
    w = 50 * s + .5
    zg = L.STEPKA(x)[:, 2] + 16
    zd = zg - 16 - 34 * s
    Q = np.stack([np.c_[x, -w, zg], np.c_[x, -w * .92, zd + 9 * s], np.c_[x, -w * .62, zd], np.c_[x, w * .62, zd], np.c_[x, w * .92, zd + 9 * s], np.c_[x, w, zg]], 1)
    loft(Q, 'kosc')
    for y in (-165, -110, -55, 0, 55, 110, 165):
        q = np.linspace(-560, -806, 14)
        k = (q + 560) / -246
        zz = -46 - np.interp(-q, [560, 770, 806], [78 - abs(y) * .1, 50 - abs(y) * .06, 46 - abs(y) * .06])
        h = 26 * k ** .8
        Q = np.stack([np.c_[q, 0 * q + y - 2, zz + 14], np.c_[q, 0 * q + y + 2, zz + 14], np.c_[q, 0 * q + y + 1.5, zz - h], np.c_[q, 0 * q + y - 1.5, zz - h]], 1)
        loft(Q, 'grafit_j', False)


def grot():
    """Czub: górny dziób i dolna broda, a między nimi rowek pasa burtowego."""
    nowa('kadłub', 'Czub')
    for szyny, dol, x1, xs in (((L.MASKA, L.BARK, L.WEW, L.GRZB, L.BOK, L.KRAW), 1, 888, -26.0), ((L.OBRYS, L.OBLO1, L.OBLO2, L.STEPKA), -1, 872, -32.5)):
        x = np.r_[np.linspace(824, x1 - 14, 10), x1]
        Q = []
        for i, q in enumerate(x):
            w = min(q, 878.0)
            p = [np.asarray(k(np.array(w)))[1:] for k in szyny]
            if dol > 0:
                p = p + [np.array([0.0, p[-1][1]])]
            else:
                p = [np.array([0.0, p[0][1]])] + p
            k = 1.0 if i < len(x) - 1 else .30
            c = np.array([0, xs])
            p = [c + (a - c) * k for a in p]
            p = [np.array([q, a[0] + (1.2 if a[0] > .1 else 0), a[1] + (1.0 * dol if j not in ((len(p) - 1,) if dol > 0 else (0,)) else 0)]) for j, a in enumerate(p)]
            Q.append(p + [a * (1, -1, 1) for a in p[-2:0:-1]])
        loft(np.array(Q), 'popiel_c')


def zbuduj(tylko=None, pl='rekin'):
    cz = {'kabina': kabina, 'kropla': kropla, 'blotnik': blotnik, 'wanna': wanna, 'biodro': biodro, 'tunel': tunel, 'przypora': przypora, 'rufa': rufa}
    for n, f in cz.items():
        if not tylko or n in tylko.split(','):
            obie(f)
    with srodek():
        for n, f in {'pletwa': lambda: pletwa(pl), 'poklad': poklad, 'stepka': stepka, 'grot': grot}.items():
            if not tylko or n in tylko.split(','):
                f()
