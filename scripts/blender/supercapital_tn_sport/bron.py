"""Uzbrojenie: trzy wielkie wieże trzylufowe, 16 średnich, 8 wyrzutni rakiet, 12 stanowisk obrony punktowej.

Każda wieża to dwa obiekty: podstawa (zostaje z kadłubem) i wieża z początkiem w osi obrotu, lufami w +X swojego układu."""
import math

import numpy as np
from mathutils import Matrix

import linie as L
import warsztat as W
from plyty import Miejsce, nakladka, sciety
from powierzchnie import rama_na
from powloki import S_POKLAD, odsuniety
from warsztat import nowa, obie, obrot, polac, srodek


def os_pion(x, y, z, kurs=0.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(kurs, 4, 'Z')


# ------------------------------------------------------------------ bryła wieży z płaskich ścian
def plaski(a, b, c, xy):
    """z punktu (x, y) na płaszczyźnie przez a, b, c."""
    a, b, c = (np.array(p, float) for p in (a, b, c))
    n = np.cross(b - a, c - a)
    return float(a[2] - ((xy[0] - a[0]) * n[0] + (xy[1] - a[1]) * n[1]) / n[2])


def bryla(D, zd, G, zg, mat, dach, cel, h, szew, detal, gr=3.0, rdzen='wnetrze'):
    """Ośmioboczna bryła symetryczna: D i G to cztery punkty (x, y) od przodu (y > 0), dół na zd, przód dachu na zg.

    Wysokości dalszych naroży dachu wynikają z płaskości ścian. Zwraca (naroża dachu, ramy ścian)."""
    d = [(x, y, zd) for x, y in D]
    g = [(G[0][0], G[0][1], zg)]
    for i in range(1, 4):
        g.append((*G[i], plaski(d[i - 1], d[i], g[i - 1], G[i])))
    m = lambda p: (p[0], -p[1], p[2])
    ramy = {}
    pol = {'przód': [m(d[0]), d[0], g[0], m(g[0])], 'tył': [d[3], m(d[3]), m(g[3]), g[3]]}
    for i, n in enumerate(('lico', 'bok', 'zad')):
        pol[n + ' L'] = [d[i], d[i + 1], g[i + 1], g[i]]
        pol[n + ' P'] = [m(d[i + 1]), m(d[i]), m(g[i]), m(g[i + 1])]
    da = [('dach 1', [m(g[0]), g[0], g[1], m(g[1])]), ('dach 2', [m(g[1]), g[1], g[2], m(g[2])]), ('dach 3', [m(g[2]), g[2], g[3], m(g[3])])]
    # rdzeń: zamknięta bryła nieco cofnięta
    c = np.array([(d[1][0] + d[2][0]) / 2, 0, (zd + zg) / 2])
    k = lambda p, s=.93: tuple(c + (np.array(p) - c) * s)
    ob = d + [m(p) for p in d[::-1]]
    og = g + [m(p) for p in g[::-1]]
    v = [k(p) for p in ob] + [k(p) for p in og]
    f = [tuple(reversed(range(8)))] + [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    f += [(8 + 7, 8, 9, 8 + 6), (8 + 6, 9, 10, 8 + 5), (8 + 5, 10, 11, 8 + 4)]
    W.emituj(v, f, rdzen)
    for n, p in pol.items():
        ramy[n] = polac(p, cel, mat, h, szew, 0, gr, detal, os=(1, 0, 0) if 'L' in n or 'P' in n else (0, 1, 0))
    for n, p in da:
        ramy[n] = polac(p, cel, dach, h, szew, 0, gr, detal * 1.2)
    return g, ramy


def lufa(x0, x1, y, z, r, mat='stal', n=14, duza=True):
    """Lufa: gruby rękaw, stopniowany płaszcz, długi gładki odcinek i hamulec wylotowy z oknami."""
    d = x1 - x0
    obrot((x0, y, z), (1, 0, 0), [(0, r * 1.62), (d * .13, r * 1.62), (d * .145, r * 1.42), (d * .33, r * 1.36), (d * .345, r * 1.16), (d * .50, r * 1.10), (d * .51, r * .94),
                                  (d * .875, r * .80), (d * .88, r * 1.10), (d * .895, r * 1.22), (d * .985, r * 1.22), (d, r * 1.10), (d, r * .58), (d * .93, r * .52)], mat, n)
    if duza:
        for q, w, k in ((.150, .018, 1.56), (.318, .018, 1.50), (.485, .016, 1.26)):
            obrot((x0 + d * q, y, z), (1, 0, 0), [(0, r * .9), (0, r * (k - .06)), (d * w * .2, r * k), (d * w * .8, r * k), (d * w, r * (k - .06)), (d * w, r * .9), (0, r * .9)], 'tytan', n)
        # chłodzenie wzdłuż płaszcza
        for s in (-1, 1):
            W.belka((x0 + d * .17, y + s * r * 1.30, z), (x0 + d * .31, y + s * r * 1.28, z), r * .55, r * .30, 'grafit_j', (0, s, 0))
        W.belka((x0 + d * .06, y, z + r * 1.62), (x0 + d * .46, y, z + r * 1.22), r * .8, r * .5, 'grafit_j')
    obrot((x1 - d * .072, y, z), (1, 0, 0), [(0, r * .51), (.4, r * .51)], 'szew', n)
    for k in range(4):
        a = math.tau * (k + .5) / 4
        W.belka((x1 - d * .085, y + math.cos(a) * r * 1.17, z + math.sin(a) * r * 1.17), (x1 - d * .025, y + math.cos(a) * r * 1.17, z + math.sin(a) * r * 1.17), r * .5, r * .22, 'szew', (0, math.cos(a), math.sin(a)))


# ------------------------------------------------------------------ wielka wieża
R_GL = 41.0


def podstawa_glowna(nazwa, x, y, z, dno):
    """Barbeta: stożkowy kołnierz z kości, bieżnia z rolkami, dwanaście pokryw."""
    nowa('kadłub', nazwa)
    o, d = (x, y, z), (0, 0, 1)
    obrot(o, d, [(dno, R_GL + 11), (-6.5, R_GL + 8.5), (-1.2, R_GL + 4.4), (0, R_GL + 2.6), (0, R_GL - 3), (dno, R_GL - 3), (dno, R_GL + 11)], 'kosc', 72)
    obrot(o, d, [(dno, R_GL - 3), (-1.0, R_GL - 3)], 'wnetrze', 48)
    for i in range(24):
        a = math.tau * (i + .5) / 24
        c, s = math.cos(a), math.sin(a)
        with W.uklad(rama_na((x + c * (R_GL + 6.45), y + s * (R_GL + 6.45), z - 3.9), (-s, c, 0), (c * .79, s * .79, .61))):
            W.pud(0, 0, -.4, .55, 7.4, 4.2, 'popiel' if i % 3 else 'popiel_c', .25, .9)
            if i % 6 == 0:
                W.pud(0, 0, .4, .9, 3.0, 1.2, 'swiatlo', 0)


def glowna(nazwa, x, y, z, kurs):
    nowa('broń', nazwa, (x, y, z))
    with W.uklad(os_pion(x, y, z, kurs)):
        # wieniec i dolna misa
        obrot((0, 0, 0), (0, 0, 1), [(-.6, R_GL - 3.6), (1.4, R_GL - 3.6), (2.0, R_GL - .2), (4.2, R_GL + .6), (5.4, R_GL - .8), (5.4, 12)], 'grafit_j', 64)
        for i in range(36):
            a = math.tau * i / 36
            c, s = math.cos(a), math.sin(a)
            W.belka((c * (R_GL + .2), s * (R_GL + .2), 2.4), (c * (R_GL + .2), s * (R_GL + .2), 4.4), 1.8, 1.4, 'stal', (c, s, 0))
        D = [(44, 21), (20, 38.5), (-24, 39.5), (-51, 21)]
        G = [(15, 17.5), (5, 24.5), (-20, 25.5), (-39, 13.5)]
        g, r = bryla(D, 5.4, G, 26.0, 'kosc', 'kosc_j', 25, (.9, 1.5), .7, .30)
        # maska dział: ciemny blok w skośnym czole, nad nim daszek
        W.pud(33, 0, 6.6, 20.5, 27, 39, 'grafit', 1.6, 2.6)
        with W.uklad(rama_na((22.5, 0, 22.2), (0, 1, 0), (.62, 0, .78))):
            W.pud(0, 0, -1.5, 2.4, 41, 7.0, 'kosc_c', .8, 2.4)
        for q in (-12.6, 0, 12.6):
            obrot((44, q, 13.6), (1, 0, 0), [(0, 6.4), (3.4, 6.4), (5.2, 5.4), (9, 5.0)], 'tytan', 18)
            lufa(48, 158, q, 13.6, 3.5, 'stal', 18)
        # szczeliny świateł na bokach, chłodnice z tyłu
        for b in 'LP':
            with W.uklad(r['bok ' + b]):
                W.pud(0, -5.2, 1.0, 2.0, 25, 4.8, 'grafit', .3, 1.2)
                for k in range(6):
                    W.pud(-9.5 + 3.8 * k, -5.2, 1.8, 2.3, 2.7, 2.4, 'okno', 0)
            with W.uklad(r['zad ' + b]):
                W.pud(0, 0, .8, 2.0, 21, 11.5, 'popiel_c', .4, 1.8)
                W.pud(0, 0, 1.8, 2.2, 18, 8.8, 'szew', 0)
                for k in range(6):
                    W.pud(-7.5 + 3.0 * k, 0, 2.0, 3.1, 1.4, 8.8, 'stal', .2)
        # dalmierz: skośna belka z głowicami, właz, peryskopy
        zd = g[2][2]
        for s in (1, -1):
            W.belka((-17, 0, zd + 2.2), (-25, s * 30, zd - 1.0), 7.5, 4.6, 'popiel')
            W.pud(-24, s * 31.5, zd - 5.0, zd + 2.6, 12, 6.8, 'kosc_c', .9, 1.8)
            W.pud(-17.6, s * 31.5, zd - 3.4, zd + 1.0, 1.4, 4.6, 'szklo', .1, .8)
        with W.uklad(Matrix.Translation((-9, 0, 0))):
            W.pud(0, 0, g[1][2] - 1, zd + 3.4, 14, 13, 'popiel_c', .8, 3)
            W.pud(0, 0, zd + 3.2, zd + 4.4, 10, 9, 'kosc', .5, 2.4)
            W.pud(5.6, 0, zd + 1.2, zd + 3.0, 3.2, 7, 'okno_c', .1, .6)
        for q in (-9, 9):
            W.walec((-30, q, zd - 5), (-30, q, zd + 9), .45, 'stal', 6, .2)


# ------------------------------------------------------------------ średnia wieża
R_SR = 11.0


def podstawa_srednia(nazwa, x, y, z, dno):
    """Stożkowa barbeta z pierścieniem ośmiu płyt; wysoka ma drugi rząd, przestawiony o pół płyty."""
    nowa('kadłub', nazwa)
    r0, r1 = R_SR + 4.4, R_SR + 8.0
    obrot((x, y, z), (0, 0, 1), [(dno, r1), (-2.2, r0), (-.5, R_SR + 2.6), (0, R_SR + 1.4), (0, R_SR - 2), (dno, R_SR - 2), (dno, r1)], 'kosc', 40)
    obrot((x, y, z), (0, 0, 1), [(dno, R_SR - 2), (-.6, R_SR - 2)], 'wnetrze', 24)
    nr, nz = (np.array([-2.2 - dno, r1 - r0]) / math.hypot(-2.2 - dno, r1 - r0)).tolist()
    for k, zp in enumerate((-4.6, -9.6) if dno < -16 else (-4.6,)):
        r = r0 + (r1 - r0) * (-2.2 - zp) / (-2.2 - dno)
        for i in range(8):
            a = math.tau * (i + .5 * (k + 1)) / 8
            c, s = math.cos(a), math.sin(a)
            with W.uklad(rama_na((x + c * r, y + s * r, z + zp), (-s, c, 0), (c * nr, s * nr, nz))):
                W.pud(0, 0, -1.2, .5, 6.6, 3.4, 'popiel', .2, .8)


def srednia(nazwa, x, y, z, kurs):
    nowa('broń', nazwa, (x, y, z))
    with W.uklad(os_pion(x, y, z, kurs)):
        obrot((0, 0, 0), (0, 0, 1), [(-.5, R_SR - 2.2), (.8, R_SR - 2.2), (1.1, R_SR + .3), (2.4, R_SR + .3), (2.4, 3)], 'grafit_j', 32)
        D = [(12.5, 6.2), (5, 10.6), (-8, 11), (-15.5, 5.6)]
        G = [(4.6, 5.2), (1.2, 7.0), (-7, 7.2), (-12.6, 3.8)]
        g, r = bryla(D, 2.4, G, 9.6, 'niebieszcz', 'niebieszcz', 30, (.5, .8), .4, 0, 1.4)
        W.pud(9.2, 0, 3.0, 8.0, 9, 11.4, 'grafit', .6, 1)
        for q in (-3.1, 3.1):
            lufa(12.4, 46, q, 5.6, 1.25, 'stal', 10, False)
        W.pud(-3.5, 0, g[1][2] - .6, g[2][2] + 1.5, 7.5, 6, 'popiel_c', .4, 1.4)
        W.pud(.6, 0, g[1][2] + .2, g[1][2] + 1.3, 1.0, 3.8, 'okno_c', 0)
        for s in (1, -1):
            with W.uklad(r['bok L' if s > 0 else 'bok P']):
                W.pud(0, 0, .4, 1.1, 8, 3.4, 'grafit', .2, .7)
                for k in range(3):
                    W.pud(-2.4 + 2.4 * k, 0, 1.0, 1.7, 1.0, 2.6, 'stal', .1)


# ------------------------------------------------------------------ obrona punktowa
R_OP = 6.0


def podstawa_op(nazwa, M, dol=-7.4):
    nowa('kadłub', nazwa)
    with W.uklad(M):
        obrot((0, 0, 0), (0, 0, 1), [(dol, 0), (dol, R_OP + 5.0), (-7, R_OP + 5.0), (-1.4, R_OP + 2.4), (-.3, R_OP + 1.2), (0, R_OP + .4), (0, 0)], 'popiel', 28)


def obrona(nazwa, M, poch=.42):
    """Kula z sześciolufowym działkiem w widelcu i płaskim radarem."""
    nowa('broń', nazwa, tuple(M.translation))
    with W.uklad(M):
        obrot((0, 0, 0), (0, 0, 1), [(-.3, R_OP - 1.4), (.6, R_OP - .2), (2.2, R_OP - .6), (3.0, R_OP - 1.6)], 'grafit_j', 24)
        for s in (1, -1):
            W.gran([(-3.6, s * 3.9), (3.0, s * 3.9), (3.0, s * 5.5), (-3.6, s * 5.5)][::s], 2.4, 8.6, 'popiel_c', .5, [(-2.6, s * 3.9), (1.8, s * 3.9), (1.8, s * 5.2), (-2.6, s * 5.2)][::s])
        with W.uklad(Matrix.Translation((0, 0, 6.6)) @ Matrix.Rotation(-poch, 4, 'Y')):
            obrot((0, 0, 0), (0, 1, 0), [(-3.9, 1.2), (-3.4, 3.0), (-1.8, 4.1), (0, 4.5), (1.8, 4.1), (3.4, 3.0), (3.9, 1.2)], 'kosc', 20)
            obrot((2.5, 0, 0), (1, 0, 0), [(0, 2.9), (3.0, 2.7), (3.6, 2.2)], 'grafit', 16)
            for k in range(6):
                a = math.tau * k / 6
                W.walec((4.5, math.cos(a) * 1.35, math.sin(a) * 1.35), (16.5, math.cos(a) * 1.35, math.sin(a) * 1.35), .48, 'stal', 7)
            for q in (8.6, 14.6):
                obrot((q, 0, 0), (1, 0, 0), [(0, 2.05), (1.1, 2.05)], 'tytan', 14)
            W.pud(-1.2, 0, 3.8, 6.4, 5.4, 4.2, 'popiel_c', .5, 1.0)
            W.pud(1.7, 0, 4.4, 6.0, .8, 2.9, 'okno_c', .05)


# ------------------------------------------------------------------ wyrzutnia rakiet
def wyrzutnia(nazwa, m, kat=0.0):
    """Dwa rzędy po cztery pokrywy w opancerzonej ramie, ułożone na krzywiźnie biodra."""
    nowa('broń', nazwa, tuple(m.pkt(0, 0, 2)))
    a, b = 50.0, 33.0
    nakladka(m, sciety(a, b, 5), -1.2, 3.6, 'popiel_c', 1.0)
    nakladka(m, sciety(a - 5.0, b - 5.0, 3.6), 3.0, 4.0, 'szew', 0)
    for i in range(4):
        for j in range(2):
            x, y = (i - 1.5) * 11.1, (j - .5) * 13.8
            p = [(x + u, y + v) for u, v in sciety(9.8, 12.4, 1.7)]
            nakladka(m, p, 3.0, 5.9, 'kosc', .7)
            with W.uklad(m.macierz(x, y, 5.6)):
                s = 1 if j else -1
                W.pud(0, 0, 0, .8, 6.0, 7.6, 'kosc_c', .3, 1.2)
                W.pud(0, s * 2.0, .7, 1.05, 3.4, .9, 'szew', 0)
                W.pud(0, s * 6.0, -.6, 1.3, 5.0, 1.7, 'stal', .3)
                W.pud(0, -s * 4.9, -.1, .75, 1.9, .9, 'lampa_z' if W._strona[-1] < 0 else 'lampa_c', 0)
    for u in (-1, 1):
        with W.uklad(m.macierz(u * (a / 2 - 1.3), 0, 3.4)):
            W.pud(0, 0, 0, .8, 1.3, 11, 'swiatlo', 0)


# ------------------------------------------------------------------ rozmieszczenie
def zbuduj():
    with srodek():
        for i, (x, s, k) in enumerate(((506.0, S_POKLAD, 0.0), (306.0, S_POKLAD, 0.0), (-596.0, L.S_MASKA, math.pi))):
            z = float(s.p(np.array(x), np.array(0.0))[2]) + (8.5, 13.0, 9.5)[i]
            podstawa_glowna(f'Barbeta główna {i + 1}', x, 0, z, -(16, 20, 22)[i])
            glowna(f'Wieża główna {i + 1}', x, 0, z, k)
    BL = odsuniety(L.S_BL_GORA, -2)
    BI = odsuniety(L.S_B_GORA, -2)

    def srednie():
        for i, (S, u, v) in enumerate(((BL, 478, .51), (BL, 366, .51), (BL, 254, .51), (BL, 142, .51), (BI, .20, .24), (BI, .39, .24), (BI, .58, .24), (BI, .77, .24))):
            p = S.p(np.array(float(u)), np.array(v))
            w = 8.5 if i == 4 else 0.0              # wieża przy przyporze stoi wyżej: lufy przechodzą nad łukiem
            z = float(p[2]) + 7.0 + w
            podstawa_srednia(f'Podstawa średnia {i + 1}', p[0], p[1], z, -13.5 - w)
            srednia(f'Wieża średnia {i + 1}', p[0], p[1], z, math.radians((6, 8, 10, 14, 14, 16, 18, 22)[i]))
    obie(srednie)

    def rakiety():
        for i, u in enumerate((.505, .615, .725, .835)):
            wyrzutnia(f'Wyrzutnia rakiet {i + 1}', Miejsce(L.S_B_GORA, u, .70, 0, -1))
    obie(rakiety)

    def op():
        miejsca = [('dziobowa', L.S_BL_GORA, 640, .52, 12, 3.6), ('pokładowa', L.S_MASKA, 214, .83, 20, 7.0), ('biodrowa', L.S_B_GORA, .945, .24, 60, 3.6)]
        for n, S, u, v, k, dz in miejsca:
            p, N, _, _ = S.ramka(np.array(float(u)), np.array(v))
            M = os_pion(p[0], p[1], p[2] + dz, math.radians(k))
            podstawa_op(f'Podstawa obrony {n}', M, -3.8 - dz)
            obrona(f'Obrona {n}', M)
        for n, S, u, v in (('dolna 1', L.S_WAN2, 330, .55), ('dolna 2', L.S_WAN2, -150, .55), ('dolna 3', L.S_WAN2, -470, .34)):
            p, N, _, _ = S.ramka(np.array(float(u)), np.array(v))
            M = rama_na(p + N * 4.0, (1, 0, 0), N)
            podstawa_op(f'Podstawa obrony {n}', M)
            obrona(f'Obrona {n}', M, .25)
    obie(op)
