"""Biodra: osobne skorupy nad silnikami. Z przodu wlot z listwami, w burcie krótkie odcinki okien, przy rufie dwa granatowe pasy."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from naped import beczka
from ns_blacha import drobnica, poszycie
from ns_galerie import galeria
from ns_linie import K2, K3, K4, K5, SILNIK, biodro, biodro_b, biodro_d, linia
from powierzchnie import Krzywa, listwa, loft, pas

PASY = ((.800, .850, 'pas'), (.872, .895, 'pas'))
KG, KD = linia(biodro_b, 1), linia(biodro_d, 0)             # krawędzie pasa burty
OKNA = ((.09, .40), (.50, .74))


def skorupy():
    W.nowa('Kadłub', 'Biodro')
    gr = dict(h=(1.0, 1.35), d=1.6, skos=-.28, nity=True, pasy=PASY)
    poszycie(biodro, (.30, .66, 1), dl=(22, 40), detal=.32, ramki=.36, **gr)
    W.nowa('Kadłub', 'Stalowy pokład biodra')               # dalszy ciąg ciemnego pokładu z osi okrętu
    poszycie(biodro, (0, .30), mat='popiel_c', dl=(14, 26), detal=.35, ramki=.35, h=(.5, .8), d=1.2, skos=-.28, brzeg_v=(1, 0))
    W.nowa('Systemy', 'Osprzęt biodra')
    drobnica(biodro, (.10, .78), (.06, .26), 16)
    W.nowa('Kadłub', 'Pas biodra')
    u = np.linspace(.03, .98, 50)
    p, n, _, _ = biodro.ramka(u, 0 * u + .30)
    listwa(p + n * .95, .8, .65, 'zloto', n, .12)
    poszycie(biodro_b, (0, 1), dl=(24, 44), detal=0, **gr)
    W.nowa('Kadłub', 'Biodro spód')
    poszycie(biodro_d, (0, .25, .5, .75, 1), dl=(22, 40), skos=-.28, detal=.30, ramki=.34, h=(.8, 1.2), d=1.4)
    W.nowa('Kadłub', 'Ramię biodra')
    u = np.linspace(0, 1, 50)
    listwa(biodro.p(u, 0 * u + 1) + (0, .2, .55), .8, .95, 'kosc_j', (0, .5, .86), .15)
    listwa(KG(u) + (0, .2, .1), 1.2, 1.0, 'zloto', (0, .5, .86), .15)
    listwa(KD(u) + (0, .2, -.1), 1.3, .9, 'kosc_c', (0, .5, -.86), .15)


def obrzeze(u0, w_glab, nazwa, zloto=True):
    """Gruby brzeg skorupy u0 = 0 (wlot) albo 1 (rufa): widać, że pancerz ma parę jednostek grubości."""
    zw = 1 if u0 == 0 else -1
    v = np.linspace(0, 1, 22)

    def tor(S, v):
        p, n, a, _ = S.ramka(np.full(len(v), float(u0)), v)
        return p, n, a / np.linalg.norm(a, axis=-1, keepdims=True) * zw
    g, b, d = tor(biodro, v), tor(biodro_b, v[::3]), tor(biodro_d, v)
    n = g[1].copy()
    n[-1] = (g[1][-1] + b[1][0]) / np.linalg.norm(g[1][-1] + b[1][0])
    gora = (np.concatenate([g[0], b[0][1:]]), np.concatenate([n, b[1][1:]]), np.concatenate([g[2], b[2][1:]]))
    W.nowa('Kadłub', nazwa)
    for (p, m, t), hh in ((gora, 1.55), (d, 1.4)):
        loft(np.stack([p - t * .5 + m * hh, p + t * 2.6 + m * hh, p + t * w_glab - m * 2.4, p - t * .5 - m * 2.4], 1), 'kosc_j', False)
        if zloto:
            listwa(p - t * .15 + m * (hh - .1), 1.0, .7, 'zloto', m, .15)
    a, b = gora[0][-1], d[0][0]
    listwa(np.array([a, .5 * (a + b), b]) + (-1.0 * zw, -1.2, 0), 3.2, 2.0, 'kosc_j', (0, 1, 0), .3)


def _na_z(punkty, z):
    p = np.array(punkty)
    k = np.argsort(p[:, 2])
    return np.array([np.interp(z, p[k, 2], p[k, 0]), np.interp(z, p[k, 2], p[k, 1])])


def wlot():
    """Wlot między kadłubem a biodrem: gęsta kratownica cienkich żaluzji w głębi, za nią błękit reaktora."""
    W.nowa('Systemy', 'Wlot biodra')
    q = lambda S, u, v: S.p(np.array(float(u)), np.array(float(v)))
    zewn = [q(biodro, .05, .92), q(biodro, .05, 1), q(biodro_b, .05, .5), q(biodro_b, .05, 1), q(biodro_d, .05, 0), q(biodro_d, .05, .22), q(biodro_d, .05, .42),
            q(biodro_d, .05, .6)]
    x = np.array(-57.0)
    wewn = [K2(x), .5 * (K2(x) + K3(x)), K3(x), K4(x), .5 * (K4(x) + K5(x)), K5(x)]
    poch = np.array([-.42, 0, 1.0])                         # żaluzje pochylone: przednia krawędź niżej
    for i, z in enumerate(np.linspace(18.4, -18.6, 10)):
        (x1, y1), (_, y0) = _na_z(zewn, z), _na_z(wewn, z)
        a, b = np.array([-59.0, y0 + .2, z]), np.array([x1 - 6.4, y1 - 2.2, z])
        P = a + (b - a) * np.linspace(0, 1, 5)[:, None]
        listwa(P, 3.4, .8, 'popiel', poch, .2)
        if i % 2:
            listwa(P + (-4.2, 0, 1.6), .6, .6, 'pole', (0, 0, 1), .05)
    for f in (.01, .52):                                    # rama przy kadłubie i żebro w połowie wlotu
        s = [(_na_z(zewn, z), _na_z(wewn, z), z) for z in np.linspace(19, -19, 9)]
        P = np.array([[-58.2 + (o[0] - 5.6 + 58.2) * f, w[1] + (o[1] - 2.2 - w[1]) * f, z] for o, w, z in s])
        listwa(P + ((-2.6, .9, 0) if f < .1 else (-.8, 0, 0)), 2.8 if f < .1 else 1.3, 5.4 if f < .1 else 2.4, 'kosc_j', (1, 0, 0), .3)


def burta():
    lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
    W.nowa('Systemy', 'Okna biodra')
    galeria(KG, KD, *OKNA[0], dl=10.0, gl=4.4, cof=1.0, lampa=lam, typy=['okna', 'okna', 'sprzet', 'okna'])
    galeria(KG, KD, *OKNA[1], dl=9.0, gl=4.4, cof=1.0, lampa=lam, typy=['zebra', 'rury', 'zebra'])
    W.nowa('Kadłub', 'Pancerz biodra')
    u = np.linspace(0, 1, 60)
    S = pas(Krzywa(KG(u) - (0, .9, 0), u), Krzywa(KD(u) - (0, .9, 0), u), 0, -1, (0, 1))
    kon = [.02] + [q for p in OKNA for q in p] + [.985]
    for a, b in zip(kon[::2], kon[1::2]):
        poszycie(S, (0, .5, 1), u=(a, b), dl=(12, 22), skos=.5, mat='kosc_c', detal=0, h=(.5, .75), pod_nv=2)
        for q in (a, b):
            if q not in (kon[0], kon[-1]):
                p, g = S.p(np.array(q), np.array(0.0)), S.p(np.array(q), np.array(1.0))
                listwa(np.array([g + (0, .3, 0), .5 * (g + p) + (0, .3, 0), p + (0, .3, 0)]), 1.5, 1.2, 'popiel', (0, 1, 0), .15)


def wnetrze():
    """Ciemne wnętrze skorupy: przód jest tylną ścianą wlotu, z tyłu wychodzi beczka silnika."""
    W.nowa('Systemy', 'Wnętrze biodra')
    m = np.linspace(.02, .98, 5 if W.POZIOM > 1 else 12)
    R = []
    for u in (.20, .42, .70, .93):
        k = lambda S, v, d: (lambda p, n: p - n * d)(*S.ramka(np.full(len(v), u), v)[:2])
        pasek = np.array([KG(np.array(u)) - (0, 7.5, -1.5), KD(np.array(u)) - (0, 7.5, 1.5)])      # za szczeliną z oknami
        R.append(np.concatenate([k(biodro, m, 2.6), k(biodro_b, m[::4], 2.6), pasek, k(biodro_d, m, 2.6)]))
    loft(np.array(R), 'wnetrze', False)
    (x, y, z), r, _ = SILNIK
    W.obrot((x + 1, y, z), (-1, 0, 0), [(0, r * 1.06), (18, r * 1.08), (22.5, r * 1.12), (24.5, r * 1.10), (24.5, r * .95)], 'grafit', 48, zamknij=False)
    W.obrot((x - 22.3, y, z), (-1, 0, 0), [(0, r * 1.12), (.8, r * 1.145), (1.8, r * 1.12)], 'zloto', 48, zamknij=False)
    if W.POZIOM > 1:
        return
    for k in range(14):                             # przewody chłodzenia od grodzi do beczki
        a = math.tau * (k + .5) / 14
        c, s = math.cos(a), math.sin(a)
        W.rura([(x - 20, y + c * r * 1.17, z + s * r * 1.17), (x - 26, y + c * r * 1.15, z + s * r * 1.15), (x - 31, y + c * r * 1.03, z + s * r * 1.03)],
               .6, 'miedz' if k % 2 else 'stal', 8)


def silnik():
    (x, y, z), r, L = SILNIK
    W.nowa('Napęd', 'Dysza główna', (x - L, y, z))
    with W.uklad(Matrix.Translation((x, y, z)) @ Matrix.Scale(r / 60, 4)):
        beczka((0, 0, 0), 60, L * 60 / r)


def zbuduj():
    def strona():
        skorupy()
        obrzeze(0, 4.5, 'Krawędź wlotu')
        obrzeze(1, 3.4, 'Krawędź rufowa')
        wlot()
        burta()
        wnetrze()
        silnik()
    W.obie(strona)
