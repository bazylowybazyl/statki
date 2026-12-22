"""Uzbrojenie: niskie, klinowe wieże w opływowych owiewkach. Każda wieża to osobny obiekt z początkiem i osią Z w osi obrotu."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from linie import BARK, GRZBIET, OBLO, PAS_D, STEPKA, XK, bark, bark_d, biodro, biodro_d
from powierzchnie import jedn, liczba, loft, pas, plyta

LUFY_GLOWNE, LUFY_BATERII = (-9.6, 0.0, 9.6), (-3.9, 3.9)            # środki luf w y [j. wieży]

KROPLA = liczba([(0, .03), (.08, .52), (.22, .86), (.38, 1), (.58, .86), (.8, .46), (1, .03)])     # tępy przód, ostry tył


def gniazdo(S, u, v, pion=.5, h=0.0):
    """Układ wieży na powierzchni: z między normalną a pionem, x do przodu."""
    P, N, _, _ = S.ramka(np.array(u), np.array(v))
    z = jedn(N * (1 - pion) + np.array([0, 0, math.copysign(1, N[2])]) * pion)
    x = np.array([1.0, 0, 0])
    x = jedn(x - z * np.dot(x, z))
    y = np.cross(z, x)
    P = P + N * h
    return Matrix(((x[0], y[0], z[0], P[0]), (x[1], y[1], z[1], P[1]), (x[2], y[2], z[2], P[2]), (0, 0, 0, 1)))


def owiewka(S, u, v, a, b, h=5.0, cof=.18, mat='kosc_j'):
    """Kroplowa nakładka pod wieżą, wtopiona w poszycie, z mosiężnym obrzeżem."""
    if W.POZIOM == 3:
        return
    _, _, du, dv = S.ramka(np.array(u), np.array(v))
    lu, lv = np.linalg.norm(du), np.linalg.norm(dv)
    kier = 1 if du[0] > 0 else -1                       # +1: u rośnie ku dziobowi
    for dod, hh, m in ((2.6, h * .62, 'zloto'), (0, h, mat)):
        A, B = (a + dod * 1.6) / lu, (b + dod) / lv
        c = u - kier * A * cof
        s = lambda q, c=c, A=A: (.5 - .5 * kier * (np.asarray(q) - c) / A)
        plyta(S, c - A, c + A, lambda q, B=B, s=s: v - B * KROPLA(np.clip(s(q), 0, 1)), lambda q, B=B, s=s: v + B * KROPLA(np.clip(s(q), 0, 1)),
              hh, 1.1, 3, m, 0, 7, (1, 1, 1, 1))


def obrys(xf, xb, b, nf, nb):
    L = xf - xb
    p = [(xf, nf), (xf - .34 * L, b), (xb + .30 * L, b), (xb, nb)]
    return p + [(x, -y) for x, y in p[::-1]]


def pietrowa(poziomy, mat):
    """Bryła z obrysów na kolejnych wysokościach: [(obrys, z)…]."""
    loft(np.array([[(x, y, z) for x, y in p] for p, z in poziomy]), mat, False)


def tnij_y(p, y, znak):
    """Część wielokąta 3D po stronie `znak` od płaszczyzny y = const."""
    w = []
    for a, b in zip(p, p[1:] + p[:1]):
        da, db = znak * (a[1] - y), znak * (b[1] - y)
        if da >= 0:
            w.append(a)
        if da * db < 0:
            w.append(tuple(a[i] + (b[i] - a[i]) * da / (da - db) for i in range(3)))
    return w


def pancerz(poziomy, cel, h, szew, mat='kosc', os=(1, 0, 0), lufy=(), pol=0.0):
    """Bryła wieży z osobnych płyt: ciemny rdzeń, a na każdej ścianie blachy ze szczelinami na krawędziach.

    `lufy`, `pol`: w pochyłym czole zostają ciemne szczeliny (środki w y, pół szerokości), w których lufy idą w górę.
    """
    pietrowa([(W.odsun(p, .25), z) for p, z in poziomy], 'szew')
    for n, ((p, z0), (g, z1)) in enumerate(zip(poziomy, poziomy[1:])):
        for i in range(len(p)):
            j = (i + 1) % len(p)
            sciana = [(*p[i], z0), (*p[j], z0), (*g[j], z1), (*g[i], z1)]
            pasy = [sciana]
            if lufy and n == 0 and i == len(p) - 1:
                gr = [-1e3] + [y + q * pol for y in sorted(lufy) for q in (-1, 1)] + [1e3]
                pasy = [tnij_y(tnij_y(sciana, a, 1), b, -1) for a, b in zip(gr[::2], gr[1::2])]
            for q in pasy:
                if len(q) > 2:
                    W.polac(q, cel, mat, h, szew, szew * .5, 1.0, 0, os=os, faza=h[0] * .4)
    p, z = poziomy[-1]
    W.polac([(x, y, z) for x, y in p], cel, mat, h, szew, szew * .5, 1.0, 0, os=os, faza=h[0] * .4)


def ucho(p, s, z0, z1, f):
    """Opływowa owiewka dalmierza na boku wieży (p: obrys lewej strony, przeciwnie do zegara od przodu przy osi)."""
    c = np.mean(p, axis=0)
    g = [tuple(c + (np.array(q) - c) * (1 - f / 6)) for q in p]
    o = lambda r: [(x, s * y) for x, y in (r if s > 0 else r[::-1])]
    pietrowa([(o(p), z0), (o(p), z1 - f), (o(g), z1)], 'kosc_j')


def lufa(y, z, x0, L, r, cewki=3):
    """Lufa z osłoną, miedzianymi cewkami i hamulcem wylotowym."""
    o, os = (x0, y, z), (1, 0, 0)
    W.obrot(o, os, [(0, r * 1.75), (L * .16, r * 1.7), (L * .18, r * 1.25), (L * .46, r * 1.18), (L * .47, r), (L * .88, r * .86),
                    (L * .885, r * 1.25), (L * .985, r * 1.2), (L, r * 1.0), (L, r * .62), (L * .95, r * .60)], 'dzialo', 16, zamknij=False)
    W.obrot(o, os, [(L * .95, 0), (L * .95, r * .62)], 'rdzen', 12, zamknij=False)
    for k in range(cewki):
        t = L * (.22 + .075 * k)
        W.obrot(o, os, [(t, r * 1.2), (t, r * 1.52), (t + L * .035, r * 1.52), (t + L * .035, r * 1.2)], 'miedz', 16, zamknij=False)
    for t in (.915, .95):
        W.obrot(o, os, [(L * t - .3, r * 1.2), (L * t - .3, r * 1.36), (L * t + .5, r * 1.36), (L * t + .5, r * 1.2)], 'dzialo_j', 16, zamknij=False)


# Każda wieża jest w częściach, które w grze ruszają się osobno: stopa (stoi), obudowa (kurs), lufa (kurs i podniesienie).
def stopa_glowna():
    W.obrot((0, 0, -3), (0, 0, 1), [(0, 21), (5.4, 21)], 'grafit', 40)


def obudowa_glowna():
    pietrowa([(obrys(27, -36, 23, 14, 9), 1.8), (obrys(33, -46, 28, 16, 8), 8.4)], 'dzialo')
    pietrowa([(obrys(33.6, -46.8, 28.6, 16.4, 8.3), 8.0), (obrys(33.6, -46.8, 28.6, 16.4, 8.3), 9.3)], 'zloto')
    pancerz([(obrys(32.4, -45.4, 27.4, 15.7, 7.8), 9.2), (obrys(12.6, -40.6, 20.1, 13.2, 6.2), 17.8), (obrys(7.8, -35.6, 16.2, 10.8, 4.5), 19.6)], 21, (.7, 1.15), .7,
            lufy=LUFY_GLOWNE, pol=3.9)
    # rozcięcia dachu, wizjery, właz i żaluzja
    W.pud(-12, 0, 20.2, 21.6, 26, 13, 'kosc_j', .4, 2.5)
    with W.uklad(W.przesun(-14, 0, 21.4)):
        W.kratka(15, 7.5)
    for s in (-1, 1):
        W.pud(-2, s * 10.6, 19.9, 21.2, 12, 4.6, 'popiel', .35, 1)
        W.pud(-30, s * 5.4, 19.4, 20.9, 6, 4.4, 'tytan', .3, 1)
        ucho([(5, 12), (5, 21.4), (-7, 23.2), (-24, 17.5), (-24, 12)], s, 11.0, 15.4, 1.6)
        W.pud(5.2, s * 17.6, 11.8, 14.4, 1.0, 6.0, 'szklo', .1)
    W.pud(22, 0, 6.2, 14.4, 16, 29, 'grafit', .8, 2, 0, 1.2)


def lufa_glowna(y=0.0):
    W.pud(30, y, 7.0, 14.2, 13, 7.2, 'dzialo_j', .6, 1.4)
    lufa(y, 10.6, 34, 74, 2.75)


def wieza_glowna():
    """Trzylufowa wieża główna: niski klin z mosiężną linią załamania."""
    stopa_glowna()
    obudowa_glowna()
    for y in LUFY_GLOWNE:
        lufa_glowna(y)


def stopa_baterii():
    W.obrot((0, 0, -2), (0, 0, 1), [(0, 11.4), (3.4, 11.4)], 'grafit', 32)


def obudowa_baterii():
    pietrowa([(obrys(14, -19, 12, 7.5, 4.6), 1.0), (obrys(17.5, -24, 14.6, 8.4, 4.2), 4.8)], 'dzialo')
    pietrowa([(obrys(17.9, -24.5, 15.0, 8.6, 4.4), 4.6), (obrys(17.9, -24.5, 15.0, 8.6, 4.4), 5.5)], 'zloto')
    pancerz([(obrys(17.1, -23.6, 14.2, 8.2, 4.1), 5.4), (obrys(6.8, -21.2, 10.3, 6.8, 3.3), 9.8), (obrys(3.8, -18.2, 8.1, 5.4, 2.3), 10.9)], 14, (.45, .7), .5,
            lufy=LUFY_BATERII, pol=2.45)
    W.pud(-6, 0, 11.2, 12.2, 13, 7, 'kosc_j', .3, 1.4)
    W.pud(-7, 0, 12.0, 12.9, 6, 3.6, 'tytan', .2, .8)
    for s in (-1, 1):
        ucho([(2.5, 6), (2.5, 11.2), (-4, 12.0), (-12.5, 9.0), (-12.5, 6)], s, 5.9, 8.4, .9)
        W.pud(2.7, s * 9.2, 6.4, 7.8, .6, 3.0, 'szklo', .1)
    W.pud(12, 0, 3.8, 8.0, 8, 13.6, 'grafit', .5, 1.2, 0, .7)


def lufa_baterii(y=0.0):
    W.pud(16.5, y, 4.2, 7.8, 7, 4.4, 'dzialo_j', .4, .8)
    lufa(y, 6.0, 18.5, 39, 1.45, 2)


def wieza_srednia():
    """Dwulufowa bateria: ten sam klin w mniejszej skali."""
    stopa_baterii()
    obudowa_baterii()
    for y in LUFY_BATERII:
        lufa_baterii(y)


def stopa_dzialka():
    W.obrot((0, 0, -2), (0, 0, 1), [(0, 6.0), (2.8, 6.0), (3.4, 5.4)], 'grafit_j', 24)


def obudowa_dzialka():
    W.obrot((0, 0, 1.4), (0, 0, 1), [(0, 5.4), (1.2, 5.2)], 'grafit_j', 24)
    for s in (-1, 1):
        W.pud(-.6, s * 3.9, 2.4, 9.4, 5.4, 1.5, 'dzialo_j', .3, 0, 0, .5)


def lufa_dzialka():
    W.obrot((-5.2, 0, 7), (1, 0, 0), [(0, 1.4), (.8, 2.7), (7.4, 2.9), (8.2, 2.3)], 'kosc', 18)
    W.czasza((-2.4, 0, 9.4), 2.3, 1.9, 'kosc_j', 16, 5)


def wirnik_dzialka():
    for k in range(6):
        a = math.tau * k / 6
        W.walec((2.6, 1.15 * math.cos(a), 7 + 1.15 * math.sin(a)), (13.5, 1.15 * math.cos(a), 7 + 1.15 * math.sin(a)), .45, 'dzialo', 6)
    W.obrot((8.2, 0, 7), (1, 0, 0), [(0, 1.75), (1.1, 1.75)], 'dzialo_j', 14)


def dzialko():
    """Obrona punktowa: obrotowy zestaw sześciu luf z kopułką radaru."""
    stopa_dzialka()
    obudowa_dzialka()
    lufa_dzialka()
    wirnik_dzialka()


def wyrzutnia():
    """Blok czterech pionowych wyrzutni, zlicowany z pokładem."""
    W.pud(0, 0, -1.4, 1.5, 27, 21, 'popiel', .4, 2)
    W.pud(0, 0, 1.4, 1.7, 24.6, 18.6, 'szew', 0, 1.4)
    for i in (-1, 1):
        for j in (-1, 1):
            W.pud(i * 6.1, j * 4.6, 1.5, 3.0, 11, 8, 'kosc_j', .4, 1.6)
            W.pud(i * 6.1, j * 4.6, 2.9, 3.3, 6.4, 1.3, 'zloto', .1)
            W.pud(i * 11.0, j * 4.6, 1.6, 3.4, 1.4, 4.6, 'stal', .2)


POKLAD = pas(GRZBIET, BARK, 5, 1, XK)
DNO = pas(PAS_D, OBLO, 6, 1, XK)

GLOWNE = [(bark, .56, .47, .62)]                                                    # powierzchnia, u, v, ile pionu
SREDNIE = [(bark, .235, .44, .62), (biodro, .36, .40, .62), (biodro, .565, .43, .62), (biodro, .775, .45, .62)]
DZIALKA = [(bark, .80, .90, .6), (biodro, .20, .42, .6), (POKLAD, -652, .56, .6), (bark_d, .45, .50, 1), (biodro_d, .55, .50, 1)]
WYRZUTNIE = [(POKLAD, x, .80) for x in (-590, -552, -514, -476)]


for S_, u_, v_, r_ in [(*g[:3], 92) for g in GLOWNE] + [(*g[:3], 52) for g in SREDNIE] + [(*g[:3], 16) for g in DZIALKA if g[0] in (bark, biodro, POKLAD)] \
        + [(POKLAD, x, .80, 26) for _, x, _ in WYRZUTNIE]:
    q_ = S_.p(np.array(float(u_)), np.array(v_))
    W.ZAJETE.append((float(q_[0]), float(q_[1]), r_))


def skala(k, budowa):
    with W.uklad(Matrix.Scale(k, 4)):
        budowa()


def postaw(nazwa, M, podstawa, budowa):
    if W.POZIOM > 1:                                # gra sama dokłada podstawy i wieże do dalekich poziomów
        return
    W.nowa('Broń', 'Podstawa • ' + nazwa)
    with W.uklad(M):
        podstawa()
    W.nowa('Broń', nazwa, M)
    with W.uklad(M):
        budowa()


def pierscien(r, gl, h):
    def f():
        W.obrot((0, 0, -gl), (0, 0, 1), [(0, r + 2.4), (gl + h - 2.2, r + 2.2), (gl + h - .6, r + .6), (gl + h - .6, r - 1.6)], 'popiel', 44)
        W.obrot((0, 0, h - 2.4), (0, 0, 1), [(0, r + 2.7), (1.0, r + 2.7)], 'zloto', 44)
        for k in range(18 if not W.POZIOM else 0):
            a = math.tau * k / 18
            W.walec((math.cos(a) * (r + .1), math.sin(a) * (r + .1), h - .9), (math.cos(a) * (r + .1), math.sin(a) * (r + .1), h - .1), .55, 'tytan', 6)
    return f


def zbuduj():
    def strona():
        for i, (S, u, v, p) in enumerate(GLOWNE):
            W.nowa('Kadłub', f'Owiewka wieży głównej {i + 1}')
            owiewka(S, u, v, 90, 44, 7)
            postaw(f'Wieża główna {i + 1}', gniazdo(S, u, v, p, 13), pierscien(28, 30, 0), lambda: skala(1.26, wieza_glowna))
        for i, (S, u, v, p) in enumerate(SREDNIE):
            W.nowa('Kadłub', f'Owiewka baterii {i + 1}')
            owiewka(S, u, v, 40, 19, 4.2)
            postaw(f'Bateria {i + 1}', gniazdo(S, u, v, p, 7.4), pierscien(12.6, 16, 0), wieza_srednia)
        for i, (S, u, v, p) in enumerate(DZIALKA):
            postaw(f'Działko {i + 1}', gniazdo(S, u, v, p, 4.5), pierscien(6.4, 9, 0), dzialko)
        for i, (S, u, v) in enumerate(WYRZUTNIE):
            if W.POZIOM > 1:
                break
            M = S.macierz(np.array(float(u)), np.array(v), 2.2)
            W.nowa('Broń', f'Wyrzutnia rakiet {i + 1}', M)
            with W.uklad(M):
                wyrzutnia()
    W.obie(strona)
    with W.srodek():
        for i, x in enumerate((70.0, -520.0)):
            z = float(STEPKA(np.array(x))[2])
            M = np.diag([1.0, -1.0, -1.0, 1.0])
            M[:3, 3] = (x, 0, z - 7)
            postaw(f'Bateria dolna {i + 1}', Matrix(M), pierscien(12.6, 16, 0), wieza_srednia)
