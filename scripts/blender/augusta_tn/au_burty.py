"""Kadłuby burtowe: bark, talia i biodro jako dwie nakładające się skorupy. Krawędź wyższej skorupy biegnie jedną linią od ostrzy po silniki."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from au_linie import P, P2, PD, PD2, Q, Q2, QD, QD2, bark, bark_d, biodro, biodro_d
from au_warsztat import BL, linia, uskok, wycinek
from galerie import galeria, mysliwiec, ramy
from powierzchnie import Krzywa, listwa, loft, luski, pas, podklad, poszycie, rama_na, rowno

WZN = 19.0                                              # o tyle wyższa skorupa leży nad niższą


def szew_b(u):
    """Linia podziału skorup na barku (v), od talii do krawędzi nad ostrzami."""
    return .50 - .05 * np.asarray(u, float) ** 2


def szew_h(u):
    return .50 - .03 * np.sin(np.pi * np.asarray(u, float))


bark_g, bark_n = wycinek(bark, 0, szew_b, WZN), wycinek(bark, lambda u: szew_b(u) - .03, 1)
biodro_g, biodro_n = wycinek(biodro, 0, szew_h, WZN), wycinek(biodro, lambda u: szew_h(u) - .03, 1)


def skorupy(Sg, Sn, nazwa, wysieg, pasy=()):
    for S, dop, rz, w in ((Sg, 'wyższa', [0, .29, .58, .87], wysieg[0]), (Sn, 'niższa', [0, .25, .5, .75, 1], wysieg[1])):
        W.nowa('Kadłub', f'{nazwa} skorupa {dop}')
        poszycie(S, rz, detal=.55, gr=12, brzeg_u=(1, 0), brzeg_v=(1, 1 if S is Sn else 0), pasy=pasy, **BL)
        if S is Sg:                                     # granatowa wstęga pod krawędzią wyższej skorupy: rysuje linię całego okrętu
            poszycie(S, [.87, 1], detal=0, brzeg_u=(1, 0), brzeg_v=(0, 1), mat='pas', podklad_mat=None, odcienie=False, **{**BL, 'dl': (240, 420)})
        luski(S, rz if S is Sn else [0, .29, .58, 1], w, 6, 14, e=.0055)
    W.nowa('Systemy', nazwa + ' uskok')
    uskok(Sg, Sn, (0, .995), Sg.znak)


def spod(S, nazwa, rz, wysieg):
    W.nowa('Kadłub', nazwa + ' spód')
    poszycie(S, rz, detal=.5, gr=12, brzeg_u=(1, 0), **{**BL, 'dl': (130, 270)})
    luski(S, rz, wysieg, 6, 14, e=.0055)


def hangar(Qg, Qd, u0, u1, gl=92, dl=96, zewn=(0, 1, 0)):
    """Hala startowa w burcie: dwa pokłady, jasne stropy, rzędy myśliwców, błękitna rama pola siłowego."""
    v = np.linspace(u0, u1, 50)
    mid = Krzywa(.5 * (Qg(v) + Qd(v)), v)
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    for i in range(len(uu)):
        h, p = H[i], H[i] / 2
        with W.uklad(rama_na(c[i], x[i], z[i])):
            W.pud(0, 0, -gl - 3, -gl, k + 3, h, 'kosc_c', 0)
            W.pud(-k / 2, 0, -gl, -5, 3.4, h, 'popiel', .7)
            for d in (0, 1):                                # 0 dolny pokład, 1 górny
                pod, strop = -h / 2 + d * p, -h / 2 + (d + 1) * p
                W.pud(0, pod + 1.6, -gl, -3 if d == 0 else -9, k + 1, 3.2, 'kosc_c', .5)
                W.pud(0, strop - 1.4, -gl, -6 - 4 * d, k + 1, 2.8, 'grafit_j', .4)
                for q in (.18, .42, .66, .90):
                    W.pud(0, strop - 3.6, -gl * q - 5, -gl * q + 5, k * .90, 1.6, 'swiatlo', 0)
                W.pud(0, .5 * (pod + strop) - 1, -gl, -gl + 1.4, k * .40, p * .62, 'tytan', .4, 2)
                for q in (-.30, .30):
                    W.pud(k * q, .5 * (pod + strop), -gl, -gl + 1.0, 12, 2.6, 'okno', 0)
                for q in (-.42, 0, .42):
                    W.pud(k * q, pod + 3.4, -gl * .94, -8, .8, .5, 'okno_c', 0)
                for q in (-.21, .21):
                    with W.uklad(Matrix.Translation((k * q, pod + 3.4, -gl * .46)) @ Matrix.Rotation(math.radians(-90), 4, 'X') @ Matrix.Scale(2.6, 4)):
                        mysliwiec()
    c, x, y, z, H = ramy(Qg, Qd, v, zewn)
    h = (H / 2 - 5)[:, None]
    for s in (1, -1):
        listwa(c + y * s * h - z * 4, 11, 9, 'kosc_c', z, 1)
        listwa(c + y * s * (h - 6.4) - z * 2.4, 2.4, 3.2, 'rdzen', z)
    for i in (0, -1):
        with W.uklad(rama_na(c[i], x[i], z[i])):
            W.pud(0, 0, -gl - 3, 5, 17, H[i], 'kosc_c', 1.4)
            W.pud(-9 if i else 9, 0, -3, 1, 2, H[i] - 16, 'rdzen', 0)
            W.pud(0, 0, 4.6, 6, 3.4, H[i] * .55, 'swiatlo', 0)


def krawedz(S, nazwa):
    W.nowa('Kadłub', 'Listwa ' + nazwa)
    t = np.linspace(.0, .99, 90)
    _, n, _, _ = S.ramka(t, np.full(90, .985))
    listwa(S.p(t, np.full(90, .985)) + n * 3.4, 11, 6, 'zloto', n, .9)


def burta():
    lam = 'lampa_c'
    skorupy(bark_g, bark_n, 'Bark', ([.150, .165, .150], [.130, .135, .120, .095]))
    skorupy(biodro_g, biodro_n, 'Biodro', (.055, .055), ((.845, .885, 'pas'), (.905, .920, 'pas')))
    spod(bark_d, 'Bark', [0, .22, .44, .65, .84, 1], [.13, .13, .12, .10, .08])
    spod(biodro_d, 'Biodro', [0, .22, .44, .65, .84, 1], .055)
    krawedz(bark, 'barku'); krawedz(biodro, 'biodra')
    # burta zewnętrzna: maszynownia, pokłady z oknami i hangary
    W.nowa('Systemy', 'Burta barku')
    galeria(Q, QD, .03, .30, dl=58, gl=24, lampa=lam)
    galeria(Q, QD, .76, .99, dl=52, gl=20, lampa=lam)
    W.nowa('Systemy', 'Hangar barku')
    hangar(Q, QD, .315, .745)
    W.nowa('Systemy', 'Burta biodra')
    galeria(Q2, QD2, .0, .09, dl=52, gl=24, typy=['rury', 'zebra', 'okna'])
    galeria(Q2, QD2, .46, .60, dl=58, gl=24, lampa=lam)
    galeria(Q2, QD2, .80, .985, dl=58, gl=24, lampa=lam)
    W.nowa('Systemy', 'Hangar biodra')
    hangar(Q2, QD2, .615, .79)
    W.nowa('Systemy', 'Wlot burtowy')
    u = np.linspace(.10, .45, 60)
    c, x, y, z, H = ramy(Q2, QD2, u, (0, 1, 0))
    podklad(pas(Krzywa(c + y * (H / 2)[:, None] - z * 46, u), Krzywa(c - y * (H / 2)[:, None] - z * 46, u), 0, -1, (.10, .45)), 'wnetrze', 0, 60, 2)
    for k in range(5):
        q = (k + .5) / 5 - .5
        listwa(c + y * (H * q * .88)[:, None] - z * 38, 8.4, 38, 'kosc', z, 1.0)
        listwa(c + y * (H * q * .88)[:, None] - z * 42 + y * -10, 2.6, 2.6, 'blask', z)
    # krawędź nad doliną
    W.nowa('Kadłub', 'Obręb doliny')
    for S, w in ((bark_g, (.0, .99)), (biodro_g, (.0, .985))):
        t = np.linspace(*w, 100)
        G = linia(S, .0, w, 100)(t)
        listwa(G - (0, 4, 12), 17, 17, 'kosc', (0, 0, 1), 2.4)
        listwa(G - (0, 13.6, 6), 2.6, 5, 'okno_c', (0, -1, 0))
    W.nowa('Systemy', 'Gródź rufowa')
    v = np.linspace(.03, .97, 11)
    R = []
    for u_ in (.86, .95):
        a, n, _, _ = biodro.ramka(np.full(len(v), u_), v)
        b, m, _, _ = biodro_d.ramka(np.full(len(v), u_), v)
        R.append(np.concatenate([a - n * 22, (b - m * 20)[::-1]]))
    loft(np.array(R), 'grafit', False)
    W.nowa('Systemy', 'Rdzeń burty')
    # ciemny rdzeń, żeby przez szczeliny nie było widać na wylot
    for A, B, C, D, zn in ((P, Q, QD, PD, 1), (P2, Q2, QD2, PD2, -1)):
        t = np.linspace(.0, .97, 40)
        s = np.array([[k(q) for k in (A, B, C, D)] for q in t])
        sr = s.mean(1, keepdims=True)
        loft(sr + (s - sr) * .80, 'wnetrze', False)


def zbuduj():
    W.obie(burta)
