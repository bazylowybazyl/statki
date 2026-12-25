"""Doliny reaktorów między lancą a kadłubami burtowymi: walec z cewkami, z przodu wlot jak turbina, nad nim żebra; dalej ku rufie doki eskorty."""
import math

import numpy as np

import warsztat as W
from au_burty import bark_g, biodro_g
from au_kadlub import X_DOL, poklad_n
from au_linie import BARK, OBLO, PAS_D, PD, PD2
from au_warsztat import BL, kwadraty, linia, okna
from galerie import galeria
from powierzchnie import Krzywa, jedn, liczba, listwa, loft, podklad, pas, poszycie, rama_na, ramy_krzywej

X0, X1 = X_DOL
_x = np.linspace(-1960, 780, 160)


def _brzeg():
    """Krawędź kadłuba burtowego od strony doliny jako funkcja x (bark i biodro razem)."""
    u = np.linspace(0, 1, 160)
    a = np.concatenate([linia(biodro_g, 0.0, (0, 1), 160)(u)[::-1], linia(bark_g, 0.0, (0, 1), 160)(u)[1:]])
    a = a[np.argsort(a[:, 0])]
    a = a[np.r_[True, np.diff(a[:, 0]) > 1]]
    return Krzywa(np.stack([_x, np.interp(_x, a[:, 0], a[:, 1]), np.interp(_x, a[:, 0], a[:, 2])], 1), _x)


KRAW = _brzeg()                                 # krawędź po stronie burty
OS_Y = liczba([(X0, 338), (0, 336), (X1, 330)])
OS_Z = 26.0
R = liczba([(X0, 90), (0, 95), (X1, 90)])


def pierscien(x, dl, r, mat, y):
    prof = [(0, r - 7), (0, r - 2), (2, r), (dl - 2, r), (dl, r - 2), (dl, r - 7)] if not W.POZIOM else [(0, r - 7), (0, r), (dl, r), (dl, r - 7)]
    W.obrot((x, y, OS_Z), (1, 0, 0), prof, mat, 56, zamknij=False)


def reaktor():
    W.nowa('Systemy', 'Reaktor')
    n = 17
    w = (X1 - 50 - X0) / n
    if W.POZIOM > 1:                            # z daleka: jeden walec, na nim świecące i miedziane obręcze
        y, r = float(OS_Y(np.array(0.0))), float(R(np.array(0.0)))
        W.obrot((X0, y, OS_Z), (1, 0, 0), [(0, r * .88), (X1 - 50 - X0, r * .88)], 'grafit_j', 48)
        for i in range(n):
            for q, d, m in ((.08, .24, 'rdzen'), (.62, .20, 'miedz'))[:4 - W.POZIOM]:
                W.obrot((X0 + (i + q) * w, y, OS_Z), (1, 0, 0), [(0, r * .92), (w * d, r * .92)], m, 48, zamknij=False)
    for i in range(n if W.POZIOM < 2 else 0):
        x = X0 + i * w
        y, r = float(OS_Y(np.array(x + w / 2))), float(R(np.array(x + w / 2)))
        W.obrot((x, y, OS_Z), (1, 0, 0), [(0, r * .72), (w, r * .72)], 'grafit', 48)
        W.obrot((x + w * .08, y, OS_Z), (1, 0, 0), [(0, r * .74), (0, r * .81), (w * .24, r * .81), (w * .24, r * .74)], 'rdzen_j' if i in (6, 7, 8, 9) else 'rdzen', 56, zamknij=False)
        pierscien(x + w * .36, w * .15, r * .97, 'stal', y)
        pierscien(x + w * .55, w * .34, r, 'grafit_j', y)
        for q in (.61, .70, .79):
            pierscien(x + w * q, w * .035, r * 1.03, 'miedz', y)
        for k in range(16):
            a = math.tau * (k + .5) / 16
            c, s = math.cos(a), math.sin(a)
            W.belka((x + w * .30, y + c * r * .93, OS_Z + s * r * .93), (x + w * .94, y + c * r * .93, OS_Z + s * r * .93), 9, 9, 'tytan', (0, c, s))
    # wlot od dziobu: pancerny pierścień, łopatki i świecące wnętrze
    W.nowa('Systemy', 'Wlot reaktora')
    y, r = float(OS_Y(np.array(X1))), float(R(np.array(X1)))
    o, os = (X1 - 60, y, OS_Z), (1, 0, 0)
    W.obrot(o, os, [(0, r * 1.02), (20, r * 1.12), (74, r * 1.16), (84, r * 1.12), (84, r * 1.0), (60, r * .93), (0, r * .90)], 'kosc_j', 64, zamknij=False)
    W.obrot((X1 + 14, y, OS_Z), os, [(0, r * 1.17), (3, r * 1.19), (8, r * 1.19), (11, r * 1.14)], 'zloto', 64, zamknij=False)
    W.obrot((X1 - 40, y, OS_Z), os, [(0, r * .92), (1, r * .92)], 'rdzen', 56)
    W.obrot((X1 - 38, y, OS_Z), os, [(0, r * .34), (26, r * .30), (52, r * .16), (60, 0)], 'grafit_j', 40, zamknij=False)
    for k in range(26 if W.POZIOM < 2 else 0):
        a = math.tau * k / 26
        c, s = math.cos(a), math.sin(a)
        W.belka((X1 - 14, y + c * r * .30, OS_Z + s * r * .30), (X1 - 14, y + c * r * .95, OS_Z + s * r * .95), 20, 2.6, 'stal', (.55, -s, c))
    for q in (.52, .74):
        W.obrot((X1 - 8, y, OS_Z), os, [(0, r * q), (0, r * q + 3), (12, r * q + 3), (12, r * q)], 'tytan', 48, zamknij=False)
    W.nowa('Kadłub', 'Gródź reaktora')
    y = float(OS_Y(np.array(X0)))
    W.obrot((X0 + 4, y, OS_Z), (-1, 0, 0), [(0, 104), (6, 110), (44, 110), (50, 100)], 'popiel', 56)


def sciany():
    """Burta doliny: dwa piętra maszynowni, półka z rurami i świetlna linia."""
    lam = 'lampa_c'
    w = lambda x0, x1: np.linspace(x0, x1, 80)

    def lin(dy, dz=None, z=None, x0=X0 - 40, x1=770):
        x = w(x0, x1)
        p = KRAW(x).copy()
        p[:, 1] += dy
        p[:, 2] = z if z is not None else p[:, 2] + dz
        return Krzywa(p, x)
    W.nowa('Systemy', 'Dolina górne piętro')
    galeria(lin(-6, -20), lin(-6, z=52), X0 - 40, 770, zewn=(0, -1, 0), dl=54, gl=20, lampa=lam, typy=['okna', 'rury', 'zebra', 'okna', 'sprzet', 'okna'])
    W.nowa('Systemy', 'Dolina dolne piętro')
    galeria(lin(-20, z=38), lin(-24, z=-88), X0 - 40, 770, zewn=(0, -1, 0), dl=62, gl=20, typy=['sprzet', 'zebra', 'rury', 'okna'])
    W.nowa('Kadłub', 'Półka doliny')
    x = w(X0 - 40, 770)
    listwa(lin(-22, z=40)(x), 26, 12, 'popiel', (0, 0, 1), 2)
    listwa(lin(-36, z=44)(x), 2.4, 4, 'swiatlo', (0, -1, 0))
    W.nowa('Systemy', 'Przewody doliny')
    for dy, z, r, m in ((-46, 26, 9, 'miedz'), (-62, 10, 6.5, 'miedz'), (-50, -24, 11, 'stal'), (-62, -58, 8, 'miedz')):
        k = lin(dy, z=z)
        W.rura([tuple(p) for p in k(np.linspace(X0 - 30, 596, 20))], r, m, 12, 0)          # koniec schowany za obręczą wlotu
        for q in np.linspace(X0 + 20, 570, 20):
            p, d = k(np.array(q)), jedn(k.d(np.array(q)))
            W.obrot(p - d * 4, d, [(0, r * 1.3), (8, r * 1.3)], 'tytan', 12)
    W.nowa('Systemy', 'Dno doliny')
    x = np.linspace(X0 - 40, 760, 14)
    k = KRAW(x)
    Q = np.stack([np.c_[x, 0 * x + 150, 0 * x - 128], np.c_[x, k[:, 1] - 4, 0 * x - 128], np.c_[x, k[:, 1] - 4, 0 * x - 104], np.c_[x, 0 * x + 150, 0 * x - 104]], 1)
    loft(Q, 'wnetrze', False)


def zebro(x, nr):
    """Żebro nad reaktorem: łuk z segmentów pancerza, mosiężny zwornik, obejmy na obu krawędziach i szpony, które chowają się pod poszyciem."""
    a, b = BARK(np.array(x)), KRAW(np.array(x))
    k = np.linspace(-1, 1, 41)
    sr = .5 * (a[1] + b[1])
    y = np.interp(k, [-1, 1], [a[1] + 2, b[1] - 3])
    zb = np.interp(k, [-1, 1], [a[2] + 14, b[2] + 9])
    szczyt = max(OS_Z + float(R(np.array(min(x, X1)))) + 26, max(a[2], b[2]) + 30)
    wys = szczyt - np.interp(0, [-1, 1], [a[2] + 14, b[2] + 9])
    luk = np.c_[x + 74 * (1 - np.abs(k) ** 1.35), y, zb + wys * (1 - k ** 2)]
    d = np.array([12.0, 34, 60, 88, 116, 140, 160]) * .80              # dalej na barku stoją już działa
    kon = np.array([9.5, 8.0, 5.4, 1.6, -4, -12, -22])
    # szpon na kadłubie burtowym
    u = np.linspace(0, 1, 160)
    for_S = bark_g if x > -455 else biodro_g
    xs = linia(for_S, 0.0, (0, 1), 160)(u)[:, 0]
    if for_S is biodro_g:
        ur = np.interp(-(x - .42 * d - .0016 * d * d), -xs, u)
    else:
        ur = np.interp(x - .42 * d - .0016 * d * d, xs, u)
    szer = np.linalg.norm(for_S.p(ur, np.ones(7)) - for_S.p(ur, np.zeros(7)), axis=-1)
    p1, n1, _, _ = for_S.ramka(ur, d / szer)
    p1 = p1 + n1 * kon[:, None]
    # szpon na pokładzie lancy
    p2, n2, _, _ = poklad_n.ramka(x - .42 * d * .36, 1 - np.array([.10, .20, .32, .45, .58, .70, .80]))
    p2 = p2 + n2 * np.array([9.5, 8.6, 7.0, 4.6, 1.4, -5, -12])[:, None]
    Q = np.concatenate([p2[::-1], luk, p1])
    wr = np.array([66.0, 66, 62, 52, 38, 24, 12])
    w = np.r_[(12, 26, 40, 52, 60, 65, 66), np.interp(np.abs(k), [0, .3, 1], [38, 36, 62]), wr]
    G = np.concatenate([n2[::-1], np.tile((0.0, 0, 1), (41, 1)), n1])
    dl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    s0 = dl[7 + 20]
    dl = dl - s0
    obj = (dl[7], dl[7 + 40])

    def wyc(p, q, krok=9.0):
        t = np.linspace(p, q, max(3, int((q - p) / krok) + 1))
        f = lambda K: np.stack([np.interp(t, dl, K[:, j]) for j in range(3)], 1)
        return f(Q), np.interp(t, dl, w), f(G)

    def pasmo(p, q, sz, h, mat, dh=0.0, bok=None, faza=.7):
        c, ww, g = wyc(p, q)
        if bok is not None:
            _, S, _ = ramy_krzywej(c, g)
            c = c + S * (bok[0] * ww / 2 + bok[1])[:, None]
        listwa(c, ww * sz[0] + sz[1], h, mat, g, faza, dh)
    W.nowa('Kadłub', f'Żebro {nr + 1}')
    if W.POZIOM > 1:                            # z daleka jeden łuk pancerza ze złotą linią
        pasmo(dl[0], dl[-1], (1, 0), 19, 'kosc')
        if W.POZIOM == 2:
            pasmo(dl[0] + 18, dl[-1] - 40, (.0, 6), 3, 'zloto', 19)
        return
    pasmo(dl[0], dl[-1], (1, -5), 4.6, 'popiel', faza=1.2)
    pasmo(dl[0], dl[-1], (1, -13), 10, 'grafit', 3.6)
    for z, o in ((1, obj[1]), (-1, -obj[0])):
        zak = lambda p, q, z=z: (p, q) if z > 0 else (-q, -p)
        gr = np.linspace(26, o - 16, 4)
        for p, q in zip(gr, gr[1:]):
            pasmo(*zak(p + 1.6, q - 1.6), (1, 0), 7.4, 'kosc', 12, faza=2)
        kn = dl[-1] if z > 0 else -dl[0]
        pasmo(*zak(o + 16, kn), (1, 0), 7.4, 'kosc', 12, faza=2)
        pasmo(*zak(o - 13, o + 13), (1, 9), 26, 'popiel', -2.6, faza=2.8)
        pasmo(*zak(o - 5, o + 5), (1, 12), 28.5, 'grafit_j', -3.4, faza=1.6)
        c, ww, g = wyc(*zak(o - 9, o + 9))
        T, S, N = ramy_krzywej(c, g)
        for j in (0, -1):
            for m in (-1, 1):
                W.obrot(c[j] + S[j] * m * ww[j] * .36 + N[j] * 23, N[j], [(0, 3.6), (2.2, 3.6), (3.0, 2.6)], 'zloto', 10)
        for m in range(5):
            c, ww, g = wyc(*zak(gr[1] - 18 + m * 13, gr[1] - 11 + m * 13))
            T, S, N = ramy_krzywej(c, g)
            for q in (-1, 1):
                W.belka(c[0] + S[0] * q * (ww[0] / 2 - 5.6) + N[0] * 8.4, c[-1] + S[-1] * q * (ww[-1] / 2 - 5.6) + N[-1] * 8.4, 3.4, 4.2, 'swiatlo', tuple(N[0]))
        for q in (-.22, .22) if z > 0 else ():
            pasmo(*zak(o + 26, o + 92), (.0, 3), .7, 'szew', 19.4, (q * 2, 0), .05)
        c, ww, g = wyc(*zak(12, o - 18), 26)
        T, S, N = ramy_krzywej(c, g)
        for q in (-.2, .2):
            W.rura([tuple(v) for v in c + S * (q * ww)[:, None] - N * 3.2], 3.2, 'miedz', 8, 0)
    pasmo(dl[0] + 18, dl[-1] - 40, (.0, 4.4), 6.4, 'zloto', 13, (1, .3), .8)
    c = Q[27]
    with W.uklad(rama_na(c, (1, 0, 0), (0, 0, 1))):
        W.gran([(-27, -22), (4, -22.6), (39, 0), (4, 22.6), (-27, 22), (-11, 0)], 11, 23, 'zloto', 2.2)
        W.pud(4, 0, 22.4, 24.4, 15, 6.4, 'swiatlo', 0)


ZEBRA = np.linspace(-640, 560, 11)
MOSTY = (-900.0, -1260.0, -1620.0)          # osie pancernych mostów nad dokami


def most(x, nr):
    """Szeroki pancerny most z lancy na kadłub burtowy: dach z płyt, na krawędziach okna."""
    y = np.linspace(-1, 1, 25)
    a, b = BARK(np.array(x)), KRAW(np.array(x))
    Y = np.interp(y, [-1, 1], [a[1] - 6, b[1] + 4])
    Z = np.interp(y, [-1, 1], [a[2] + 6, b[2] + 2]) + 16 * (1 - y * y)
    pol = 74 + 26 * np.abs(y) ** 2.4
    A, B = Krzywa(np.c_[x + pol, Y, Z], (y + 1) / 2), Krzywa(np.c_[x - pol, Y, Z], (y + 1) / 2)
    S = pas(A, B, 14, 1)
    if S.ramka(np.array(.5), np.array(.5))[1][2] < 0:
        S.znak = -1
    W.nowa('Kadłub', f'Most {nr + 1}')
    poszycie(S, [0, .30, .70, 1], detal=.6, gr=16, **{**BL, 'dl': (80, 150)})
    t = np.linspace(0, 1, 30)
    for K, z in ((A, 1), (B, -1)):
        listwa(K(t) + (0, 0, 1.5), 9, 7, 'zloto', (0, 0, 1), .9)
        D = Krzywa(K(t) - (z * 5, 0, 30) * np.ones((30, 3)), t)
        w = pas(Krzywa(K(t) - (z * 5, 0, 2) * np.ones((30, 3)), t), D, 0, 1)
        if w.ramka(np.array(.5), np.array(.5))[1][0] * z < 0:
            w.znak *= -1
        podklad(w, 'grafit', 0, 30, 1)
        okna(w, (.06, .94), (.32, .68), 8, 3, 2.4, .75, .5)
    W.nowa('Systemy', f'Most {nr + 1} spód')
    loft(np.stack([A(t) - (4, 0, 28) * np.ones((30, 3)), B(t) - (-4, 0, 28) * np.ones((30, 3)), B(t) - (-22, 0, 52) * np.ones((30, 3)), A(t) - (22, 0, 52) * np.ones((30, 3))], 1), 'grafit', False)


def doki():
    """Rów między lancą a biodrem: oświetlone stanowiska okrętów eskorty pod mostami."""
    x = np.linspace(-1950, X0 - 44, 60)
    k, b = KRAW(x), BARK(x)
    W.nowa('Systemy', 'Dno doków')
    z = 18.0
    loft(np.stack([np.c_[x, b[:, 1] - 8, 0 * x + z - 30], np.c_[x, k[:, 1] - 6, 0 * x + z - 30], np.c_[x, k[:, 1] - 6, 0 * x + z], np.c_[x, b[:, 1] - 8, 0 * x + z]], 1), 'popiel', False)
    W.nowa('Systemy', 'Burta doków')
    galeria(Krzywa(k - (0, 6, 20) * np.ones((60, 3)), x), Krzywa(np.c_[x, k[:, 1] - 8, 0 * x + z + 4], x), -1945, X0 - 50, zewn=(0, -1, 0), dl=56, gl=20,
            typy=['okna', 'rury', 'okna', 'sprzet', 'zebra'])
    W.nowa('Systemy', 'Światła doków')
    q = np.arange(-1920, X0 - 60, 22.0)
    kk, bb = KRAW(q), BARK(q)
    for y in (bb[:, 1] + 34, kk[:, 1] - 30):
        kwadraty(np.c_[q, y, 0 * q + z + .6], np.tile((1.0, 0, 0), (len(q), 1)), np.tile((0, 1.0, 0), (len(q), 1)), 9, 2.6, 'swiatlo')
    # lampy robocze na ścianie burty, skierowane w dół na stanowiska
    for d in (0, 1):
        r = q[::2] + 11 * d
        k2 = KRAW(r)
        kwadraty(np.c_[r, k2[:, 1] - 30 - 4 * d, k2[:, 2] - 44 - 40 * d], np.tile((1.0, 0, 0), (len(r), 1)), np.tile((0, -.5, -.866), (len(r), 1)), 24, 7, 'swiatlo')
        b2 = BARK(r)
        kwadraty(np.c_[r, b2[:, 1] + 46, b2[:, 2] - 34 - 40 * d], np.tile((1.0, 0, 0), (len(r), 1)), np.tile((0, -.5, .866), (len(r), 1)), 24, 7, 'swiatlo')
    kwadraty(np.c_[q, .5 * (bb[:, 1] + kk[:, 1]), 0 * q + z + .5], np.tile((1.0, 0, 0), (len(q), 1)), np.tile((0, 1.0, 0), (len(q), 1)), 12, 1.6, 'okno_c')


def spod():
    """Dno między kadłubami od spodu: ciemniejsze płyty i poprzeczne wiązary, żeby okręt był zamknięty także od dołu."""
    x = np.linspace(-1960, 760, 90)
    ku = np.where(x < -470, 1, 0)
    ua, ub = np.linspace(0, 1, 200), np.linspace(0, 1, 200)
    zew = np.stack([np.interp(x, PD(ua)[:, 0], PD(ua)[:, j]) for j in (1, 2)], 1), np.stack([np.interp(-x, -PD2(ub)[:, 0], PD2(ub)[:, j]) for j in (1, 2)], 1)
    B = np.where(ku[:, None] > 0, zew[1], zew[0])
    a = .30 * PAS_D(x) + .70 * OBLO(x)
    S = pas(Krzywa(np.c_[x, a[:, 1] - 4, a[:, 2] + 26], x), Krzywa(np.c_[x, B[:, 0] + 8, B[:, 1] + 30], x), -10, 1, (x[0], x[-1]))
    if S.ramka(np.array(0.0), np.array(.5))[1][2] > 0:
        S.znak = -1
    W.nowa('Kadłub', 'Dno między kadłubami')
    poszycie(S, [0, .5, 1], detal=.4, mat='popiel', gr=20, **{**BL, 'dl': (120, 240)})
    W.nowa('Kadłub', 'Wiązary dna')
    for q in np.linspace(-1840, 640, 15):
        t = np.linspace(.02, .98, 12)
        p, n, _, _ = S.ramka(np.full(12, q), t)
        listwa(p + n * 3, 34 + 26 * np.abs(2 * t - 1) ** 2, 13, 'kosc_c', n, 2.4)
        listwa(p + n * 15, 5, 3, 'zloto', n, .6)


def zbuduj():
    def strona():
        reaktor()
        sciany()
        for i, x in enumerate(ZEBRA):
            zebro(float(x), i)
        doki()
        for i, x in enumerate(MOSTY):
            most(x, i)
        spod()
    W.obie(strona)
