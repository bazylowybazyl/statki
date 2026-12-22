"""Tęczówka i źrenica: reaktor pierścieniowy z cewkami jak włókna oka, a w jego środku granatowa kopuła z mostkiem."""
import math

import numpy as np

import warsztat as W
from galerie import galeria
from oko_linie import R_TECZ, Z_POKLAD
from powierzchnie import Krzywa, Pow, _siatka, emituj_np, jedn, listwa, loft, pas, plyta, podklad, poszycie, rowno

R, r, ZT, N = 138.0, 40.0, 6.0, 20                          # promień wielki i mały pierścienia, wysokość osi, liczba cewek
R_ZR = 82.0                                                 # promień źrenicy


def na_torusie(fi, te, q):
    """Punkt i normalna: fi — kąt dookoła okrętu, te — kąt dookoła pierścienia (0 na zewnątrz, 90° na górze), q — promień."""
    fi, te = np.broadcast_arrays(np.asarray(fi, float), np.asarray(te, float))
    n = np.stack([np.cos(te) * np.cos(fi), np.cos(te) * np.sin(fi), np.sin(te)], -1)
    s = np.stack([R * np.cos(fi), R * np.sin(fi), 0 * fi + ZT], -1)
    return s + n * np.asarray(q)[..., None] if np.ndim(q) else s + n * q, n


def reaktor():
    W.nowa('Systemy', 'Plazma')
    k = W.POZIOM
    a, b = np.meshgrid(np.linspace(0, math.tau, (161, 97, 41, 21)[k]), np.linspace(0, math.tau, (25, 17, 9, 7)[k]), indexing='ij')
    emituj_np(na_torusie(a, b, 25.0)[0], _siatka(*a.shape, 1), 'plazma')
    if k < 2:                                               # jasne włókna plazmy owijają pierścień
        fi = np.linspace(0, math.tau, 181)
        for i in range(9):
            P, _ = na_torusie(fi, 2 * fi + math.tau * i / 9, 25.6)
            W.rura([tuple(p) for p in P], 1.25, 'plazma_j', 5)
    W.nowa('Systemy', 'Cewki')
    te = np.linspace(0, math.tau, (41, 25, 13, 9)[k])
    for i in range(N):
        fi = math.tau * (i + .5) / N
        P, n = na_torusie(fi, te, r)
        w = 11.5 + 4.5 * np.cos(te)                         # szersze na zewnątrz, węższe przy źrenicy
        listwa(P, w, 8, 'grafit_j', n, .8)
        if k > 1:
            continue
        for a0, a1, dw, h, m, dh in ((-20, 74, -2.2, 3.0, 'kosc', 8.0), (78, 168, -3.4, 1.6, 'popiel_c', 8.0), (-20, 74, -12.6, 1.2, 'zloto', 10.6)):
            t = np.radians(np.linspace(a0, a1, 15))
            P, n = na_torusie(fi, t, r)
            listwa(P, np.maximum(11.5 + 4.5 * np.cos(t) + dw, 1.2), h, m, n, .5, dh)
        for t0 in (30, 74, 120):                            # miedziane przyłącza
            P, n = na_torusie(np.array(fi), np.radians(t0), r + 8.5)
            W.obrot(P, n, [(0, 1.9), (3.0, 1.9), (3.4, 1.4)], 'miedz', 10)
    if k < 2:
        for i in range(N):                                  # krótkie żebra między cewkami: drobne włókna przy obręczy
            for d in (-.17, .17):
                t = np.radians(np.linspace(-26, 52, 12))
                P, n = na_torusie(math.tau * (i + 1 + d) / N, t, r + 1.5)
                listwa(P, np.interp(t, [t[0], t[-1]], [3.6, 1.4]), 4.2, 'stal', n, .3)
    W.nowa('Systemy', 'Obręcze reaktora')
    fi = np.linspace(0, math.tau, (145, 73, 25, 17)[k])
    for t0, q, m in ((42, 2.7, 'miedz'), (52, 1.6, 'miedz'), (92, 2.4, 'zloto_c'), (134, 2.4, 'miedz'), (4, 3.4, 'miedz'), (-14, 3.0, 'stal')):
        if k > 1 and q < 2.4:
            continue
        P, _ = na_torusie(fi, math.radians(t0), r + 3.4)
        W.rura([tuple(p) for p in P], q, m, 8)
    W.nowa('Systemy', 'Dno reaktora')
    W.obrot((0, 0, Z_POKLAD + 4), (0, 0, 1), [(0, 191), (.5, 0)], 'wnetrze', 96, zamknij=False)
    for q in (112, 128, 146, 164, 180):
        W.obrot((0, 0, Z_POKLAD + 4), (0, 0, 1), [(0, q), (2.2, q), (2.2, q + 3), (0, q + 3)], 'grafit_j' if q % 4 else 'miedz', 96, zamknij=False)


def obrecz():
    """Obręcz tęczówki: bęben od pokładu, galeria w ścianie, u góry pomost z mosiężnym brzegiem i światłami."""
    W.nowa('Kadłub', 'Obręcz')
    z0, z1, Rz = Z_POKLAD - 1, 30.0, R_TECZ + 1
    W.obrot((0, 0, z0), (0, 0, 1), [(z1 - z0 - 5, Rz), (z1 - z0 - 1, Rz), (z1 - z0, Rz - 1), (z1 - z0, 193.5), (z1 - z0 - 9, 192), (z1 - z0 - 26, 192)],
            'popiel', 120, zamknij=False)
    W.obrot((0, 0, z0), (0, 0, 1), [(0, Rz), (6, Rz), (7, Rz - 1)], 'popiel', 120, zamknij=False)
    W.obrot((0, 0, z1 - .4), (0, 0, 1), [(0, 191.4), (3.4, 191.4), (3.8, 192), (3.8, 195), (0, 195.4)], 'zloto', 120, zamknij=False)
    fi = lambda q: Krzywa(np.c_[q[0] * np.cos(q[1]), q[0] * np.sin(q[1]), 0 * q[1] + q[2]], np.linspace(0, 1, len(q[1])))
    for a0, a1, typy in ((-52, 52, ['okna', 'okna', 'rury', 'sprzet', 'okna', 'zebra']), (128, 232, ['rury', 'zebra', 'sprzet', 'okna'])):
        t = np.radians(np.linspace(a0, a1, 60))
        G, D = fi((Rz, t, z1 - 6)), fi((Rz, t, z0 + 7))
        c = np.array([math.cos(math.radians(.5 * (a0 + a1))), 0, 0])
        W.nowa('Systemy', 'Galeria obręczy ' + ('przód' if a0 < 0 else 'tył'))
        galeria_luku(Rz, a0, a1, z1 - 6, z0 + 7, typy)
    if W.POZIOM > 1:
        return
    W.nowa('Kadłub', 'Pomost obręczy')
    for i in range(48):
        a = math.tau * i / 48
        with W.uklad(W.przesun(201 * math.cos(a), 201 * math.sin(a), z1, a)):
            W.pud(0, 0, -.6, 1.4 if i % 2 else 1.9, 11.4, 25.4, W.odcien('kosc' if i % 2 else 'popiel'), .4, 1)
            if i % 4 == 0:
                W.kratka(8, 14)
            elif i % 4 == 2:
                W.pud(-3.6, 0, 1.6, 2.7, 1.4, 7, 'okno_c', .1)
            else:
                W.pud(1.5, 0, 1.2, 2.6, 5, 9, 'tytan', .3, 1)


def galeria_luku(Rz, a0, a1, zg, zd, typy, dl=27.0, gl=8.0):
    """Galeria w walcowej ścianie obręczy (promień Rz), od kąta a0 do a1."""
    from galerie import modul
    n = max(1, round(math.radians(a1 - a0) * Rz / dl))
    for i in range(n):
        a = math.radians(a0 + (a1 - a0) * (i + .5) / n)
        M = np.array([[-math.sin(a), 0, math.cos(a), Rz * math.cos(a)], [math.cos(a), 0, math.sin(a), Rz * math.sin(a)], [0, 1, 0, .5 * (zg + zd)], [0, 0, 0, 1]])
        from mathutils import Matrix
        with W.uklad(Matrix(M.tolist())):
            W.pud(0, 0, -gl - 3, -gl, dl + 1.5, zg - zd + 2, 'wnetrze', 0)
            modul(math.radians(a1 - a0) * Rz / n, zg - zd, gl, typy[i % len(typy)])


PROFIL = Krzywa([(82, 49), (81, 56), (75, 63), (62, 68), (46, 70.5), (24, 72), (2, 72.4)])     # (promień, wysokość) kopuły źrenicy


def zrenica():
    W.nowa('Nadbudówka', 'Źrenica')

    def f(u, v):
        p = PROFIL(v)
        return np.stack([p[..., 0] * np.cos(u), p[..., 0] * np.sin(u), p[..., 1]], -1)
    S = Pow(f, 1, (0, math.tau))
    poszycie(S, [.05, .34, .66, .94], u=(0, math.tau), dl=(26, 58), skos=.55, h=(1.4, 2.0), mat='pas', odcienie=False, detal=0, krok=10,
             brzeg_v=(1, 1), brzeg_u=(0, 0), podklad_n=(72, 10))
    # ściana źrenicy: pas okien patrzących na plazmę
    z0 = Z_POKLAD + 3
    W.obrot((0, 0, z0), (0, 0, 1), [(0, R_ZR - 4), (36, R_ZR - 4), (37, R_ZR), (45, R_ZR), (46, R_ZR - 2.4), (62, R_ZR - 2.4), (63, R_ZR), (78, R_ZR), (80, R_ZR - 1)],
            'grafit_j', 96, zamknij=False)
    W.obrot((0, 0, 48.6), (0, 0, 1), [(0, R_ZR + .2), (.6, R_ZR + 2.6), (2.6, R_ZR + 2.6), (3.4, R_ZR)], 'zloto', 96, zamknij=False)
    n = 72
    for i in range(n if W.POZIOM < 2 else 0):
        a = math.tau * i / n
        with W.uklad(W.przesun((R_ZR - 2.2) * math.cos(a), (R_ZR - 2.2) * math.sin(a), 0, a)):
            if W.los.random() < .8:
                W.pud(0, 0, z0 + 49, z0 + 52.6, .8, 3.6, 'okno' if W.los.random() < .8 else 'okno_c', 0)
            if W.los.random() < .7:
                W.pud(0, 0, z0 + 55.4, z0 + 59, .8, 3.6, 'okno', 0)
    if W.POZIOM < 2:                                        # promieniste złote linie na kopule
        for i in range(12):
            a = math.tau * (i + .5) / 12
            v = np.linspace(.06, .62, 16)
            p, nn, _, _ = S.ramka(np.full(16, a), v)
            listwa(p + nn * 1.5, 1.3, 1.5, 'zloto', nn, .3)


def _obrys(u, przod=.34):
    """Obrys wieży w planie: u = 0 tępy, okrągły przód, u = 1 ostry tył. Zwraca (droga wzdłuż 0..1, półszerokość 0..1)."""
    u = np.asarray(u, float)
    k = .42
    a = np.clip(u / k, 0, 1) * math.pi / 2
    t = np.clip((u - k) / (1 - k), 0, 1)
    return np.where(u < k, przod * (1 - np.cos(a)), przod + (1 - przod) * t), np.where(u < k, np.sin(a), 1 - t ** 2.0)


# przekroje wieży od kopuły w górę: (v, x przodu, x tyłu, półszerokość, wysokość); wieża odchyla się do tyłu
PRZEKROJE = [(0, 70, -76, 46, 68), (.07, 60, -76, 38, 74), (.18, 47, -75, 29.5, 88), (.34, 34, -72, 23, 108), (.52, 24, -69, 20.5, 130), (.66, 23, -70, 25, 148),
             (.76, 25, -73, 29.5, 159), (.88, 11, -72, 28, 176), (.95, 2, -69, 23.5, 184), (1, -9, -65, 16, 189)]
_prz = Krzywa([p[1:] for p in PRZEKROJE], [p[0] for p in PRZEKROJE])
_kop = np.linspace(0, 1, 200)
_kop = PROFIL(_kop)[::-1]
U1 = .97                                                    # tylna krawędź poszycia wieży


def _wieza(u, v):
    q, w = _obrys(u)
    v = np.asarray(v, float)
    p = _prz(v)
    x, y = p[..., 0] + (p[..., 1] - p[..., 0]) * q, p[..., 2] * w
    k = np.clip((v - .05) / .30, 0, 1)
    z = p[..., 3] - .17 * k * (x - p[..., 1]) + 9 * k       # linie okien opadają ku dziobowi
    na_kopule = np.interp(np.hypot(x, y), _kop[:, 0], _kop[:, 1]) + 1.0
    m = np.clip(v / .16, 0, 1)
    m = m * m * (3 - 2 * m)                                 # stopa wieży leży dokładnie na kopule
    return np.stack([x, y, na_kopule + (np.maximum(z, na_kopule + 34 * v) - na_kopule) * m], -1)


wieza = Pow(_wieza, 1)


def szyby(v0, v1, u0, u1, gesto, kr=4.0):
    """Wstęga ciemnego szkła w ścianie wieży z pojedynczymi światłami i cienkimi słupkami."""
    plyta(wieza, u0, u1, v0, v1, .3, .05, 1.0, 'szklo', 0, 5, (1, 1, 1, 1))
    if W.POZIOM > 1:
        return
    m = .5 * (v0 + v1)
    k = Krzywa(wieza.p(np.linspace(u0, u1, 90), np.full(90, m)), np.linspace(u0, u1, 90))
    uu, _, _, d = rowno(k, kr, u0, u1)
    for i, u in enumerate(uu):
        H = float(np.linalg.norm(wieza.p(np.array(u), np.array(v1)) - wieza.p(np.array(u), np.array(v0))))
        with W.uklad(wieza.macierz(u, m, .3)):
            if i % 5 == 0:
                W.pud(0, 0, -.3, .8, .7, H + .5, 'grafit_j', .15)
            if W.los.random() < gesto:
                W.pud(d * .5, 0, 0, .2, 2.3, min(1.7, H * .5), 'okno' if W.los.random() < .85 else 'okno_c', 0)


def wieza_dowodzenia():
    """Jedna smukła bryła wyrastająca z kopuły: dwie szczeliny okien, u góry wizjer mostka."""
    W.nowa('Nadbudówka', 'Wieża')
    podklad(wieza, 'szew', -1.0, 44, 20, (0, U1))
    w = dict(skos=.35, h=(1.4, 2.0), f=.4, podklad_mat=None, krok=6)
    R = [(0, .115, 'kosc'), (.115, .235, 'kosc'), (.285, .40, 'kosc'), (.40, .475, 'kosc'), (.525, .66, 'kosc'), (.66, .75, 'kosc_j'), (.885, .945, 'kosc_j'), (.945, 1, 'kosc_j')]
    for a, b, m in R:
        poszycie(wieza, [a, b], u=(0, U1), dl=(26, 54), mat=m, detal=.18 if b - a > .1 else 0, brzeg_u=(1, 1), brzeg_v=(0, 0), **w)
    poszycie(wieza, [.75, .885], u=(.62, U1), dl=(60, 90), mat='kosc', detal=0, brzeg_u=(1, 1), brzeg_v=(0, 0), **w)
    for a, b in ((.235, .285), (.475, .525)):
        poszycie(wieza, [a, b], u=(.86, U1), dl=(60, 90), mat='kosc', detal=0, brzeg_u=(1, 1), brzeg_v=(0, 0), **w)
        szyby(a, b, 0, .86, .62)
    szyby(.75, .885, 0, .62, .14, 5.0)
    t = np.linspace(0, U1, 90)
    for v, h, m in ((.75, 2.2, 'zloto'), (.885, 2.6, 'zloto'), (.115, 1.2, 'zloto')):
        P, n, _, _ = wieza.ramka(t, np.full(90, v))
        listwa(P + n * 1.0, 1.5, h, m, n, .3)
    # dach
    W.nowa('Nadbudówka', 'Dach wieży')
    G = Krzywa(wieza.p(t, np.full(90, 1.0)), t)
    C = Krzywa(G(t) * (1, 0, 1) + np.c_[0 * t, 0 * t, 3.4 * _obrys(t)[1]], t)
    S = pas(C, G, 0, -1, (0, U1))
    poszycie(S, [0, 1], u=(.02, U1), dl=(22, 40), skos=.4, mat='kosc_j', detal=.3, h=(1.0, 1.6), brzeg_v=(0, 1), brzeg_u=(1, 1), krok=6, podklad_n=(40, 5))
    # tylna krawędź: ciemny słup z pionową linią światła
    v = np.linspace(.03, 1, 40)
    K = wieza.p(np.full(40, U1), v) * (1, 0, 1)
    listwa(K + (1.4, 0, 0), 7.0, 3.6, 'grafit', (-1, 0, 0), .8)
    listwa(K[4:-3] - (2.0, 0, 0), 1.3, .9, 'okno_c', (-1, 0, 0), .1)


def stateczniki():
    """Dwa rozchylone stateczniki czujników za wizjerem."""
    W.nowa('Nadbudówka', 'Statecznik')
    s = np.linspace(0, 1, 14)
    kn = np.stack([np.interp(s, [0, 1], [-26, -98]), 18 + 27 * s ** 1.15, 184 + 34 * s], 1)       # krawędź natarcia
    ks = np.stack([np.interp(s, [0, 1], [-70, -115]), 9 + 36 * s ** 1.15, 172 + 44 * s], 1)     # krawędź spływu
    n = jedn(np.cross(ks - kn, np.gradient(kn, axis=0)))
    g = np.interp(s, [0, 1], [3.4, 1.1])[:, None]
    m = kn + (ks - kn) * .38
    loft(np.stack([kn, m + n * g, ks, m - n * g], 1), 'pas', False)
    listwa(kn, 1.6, 1.6, 'zloto', n)
    e = .5 * (kn[-1] + ks[-1])
    W.belka(kn[-1] + (3, 0, 0), ks[-1] - (3, 0, 0), 2.6, 2.6, 'zloto')
    W.pud(e[0] - 6, e[1], e[2] + 1.0, e[2] + 3.0, 6, 2.0, 'lampa_c', .3)


def zbuduj():
    with W.srodek():
        reaktor()
        obrecz()
        zrenica()

    def burta():
        wieza_dowodzenia()
        stateczniki()
    W.obie(burta)
    with W.srodek():
        W.nowa('Nadbudówka', 'Czujniki')
        g = lambda x: float(_wieza(np.array(.42 if x > -28 else .6), np.array(1.0))[2]) + 3.6
        W.obrot((-22, 0, g(-22) - 1), (0, 0, 1), [(0, 5.4), (1.8, 5.4), (1.8, 4.0), (2.8, 3.6)], 'grafit_j', 24)
        W.czasza((-22, 0, g(-22) + 1.8), 3.5, 2.8, 'kosc_j', 24)
        for x, y, h, q in ((-40, 0, 44, 1.0), (-36, 5, 20, .6), (-36, -5, 25, .6)):
            W.walec((x, y, g(-40) - 2), (x - h * .34, y * 1.4, g(-40) + h), q, 'stal', 8, .3)
        W.pud(-55.4, 0, g(-40) + 43, g(-40) + 46, 3.4, 1.8, 'lampa_c', .4)
