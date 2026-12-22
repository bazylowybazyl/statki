"""Napęd: trzy wielkie dysze beczkowe w kołnierzach gondoli, cztery pomocnicze w tunelach i zamknięcie rufy."""
import math

import numpy as np

import linie as L
import warsztat as W
from powierzchnie import listwa, loft, rama_na
from warsztat import nowa, obie, obrot, srodek


def beczka(x0, y, z, r, xw, duza=True):
    """Dysza: beczka z klepek z obręczami, wieniec wylotu z klapami i świecące wnętrze."""
    Ld = x0 - xw
    o = (x0, y, z)
    os = (-1, 0, 0)
    n = 56 if duza else 28
    ks = np.linspace(0, 1, 12)
    pr = lambda t: r * (.94 + .06 * math.sin(min(1, t * 1.25) * math.pi)) if t < .8 else r * (.94 + .06 * math.sin(math.pi)) - r * .10 * ((t - .8) / .2) ** 1.4
    # płaszcz, wylot, wnętrze jednym zamkniętym profilem
    prof = [(Ld * t, pr(t)) for t in ks] + [(Ld + 1.5, pr(1) - r * .02), (Ld + 1.5, r * .755), (Ld * .86, r * .715), (Ld * .66, r * .62), (Ld * .48, r * .50)]
    obrot(o, os, prof, 'silnik', n)
    # klepki
    m = 20 if duza else 10
    for i in range(m):
        a = math.tau * (i + .5) / m
        c, s = math.cos(a), math.sin(a)
        P = [(x0 - Ld * t, y + c * (pr(t) + .2), z + s * (pr(t) + .2)) for t in np.linspace(.03, .93, 9)]
        listwa(P, r * .165, r * .030, 'silnik', np.array([(0, c, s)] * 9, float), .5, -.8)
    # obręcze
    for t, w, d in ((.10, .10, .055), (.30, .075, .050), (.50, .075, .050), (.70, .075, .050), (.915, .13, .060)):
        q, w, d = pr(t), r * w, r * d
        obrot((x0 - Ld * t + w / 2, y, z), os, [(0, q - 1), (0, q + d * .75), (w * .2, q + d), (w * .8, q + d), (w, q + d * .75), (w, q - 1), (0, q - 1)],
              {.50: 'zar_slomka', .70: 'zar_fiolet', .915: 'zar_blekit'}.get(t, 'stal'), n)
    # wieniec klap
    m = 24 if duza else 12
    for i in range(m):
        a = math.tau * i / m
        c, s = math.cos(a), math.sin(a)
        W.belka((xw + r * .16, y + c * r * .80, z + s * r * .80), (xw - r * .045, y + c * r * .825, z + s * r * .825), r * .135, r * .05, 'zar_blekit', (0, c, s))
    # ogień: tarcza, jasny pierścień i stożek
    obrot((x0 - Ld * .50, y, z), os, [(0, r * .50), (1.5, r * .50)], 'zar', n)
    obrot((x0 - Ld * .56, y, z), os, [(0, r * .36), (0, r * .42), (1.5, r * .42), (1.5, r * .36), (0, r * .36)], 'zar_j', n)
    obrot((x0 - Ld * .51, y, z), os, [(0, r * .26), (r * .22, r * .22), (r * .52, r * .04)], 'grafit', 24)
    for i in range(12 if duza else 6):
        a = math.tau * (i + .25) / (12 if duza else 6)
        c, s = math.cos(a), math.sin(a)
        W.belka((x0 - Ld * .50, y + c * r * .47, z + s * r * .47), (x0 - Ld * .97, y + c * r * .72, z + s * r * .72), r * .035, r * .05, 'stal', (0, c, s))


def kolnierz(x0, x1, y, z, r, sekt=12):
    """Kołnierz gondoli: segmenty pancerza na ciemnym pierścieniu; tylna krawędź lekko zbieżna."""
    o = (x0, y, z)
    d = x0 - x1
    obrot(o, (-1, 0, 0), [(0, r - 9), (0, r + 7), (d - 4, r + 6), (d, r + 1), (d, r - 9), (0, r - 9)], 'grafit', 72)
    for i in range(sekt):
        a0, a1 = math.tau * (i + .02) / sekt, math.tau * (i + .98) / sekt
        a = np.linspace(a0, a1, 9)
        C = np.stack([0 * a, np.cos(a), np.sin(a)], -1)
        kr = [(x0 + 1, r + 6), (x0 - 1, r + 10.5), (x0 - d * .62, r + 11.0), (x0 - d + 5, r + 8.6), (x0 - d - .8, r + 3.5), (x0 - d - .8, r + 1.0), (x0 - d + 5, r + 5.5)]
        Q = np.stack([np.c_[np.full(9, x), y + C[:, 1] * q, z + C[:, 2] * q] for x, q in kr], 1)
        loft(Q, 'kosc')
    for i in range(sekt):
        a = math.tau * (i + .5) / sekt
        c, s = math.cos(a), math.sin(a)
        with W.uklad(rama_na((x0 - d * .35, y + c * (r + 11), z + s * (r + 11)), (-1, 0, 0), (0, c, s))):
            W.pud(0, 0, -1, .8, 9, 4.5, 'popiel', .3, 1)


def zbuduj():
    def burta():
        x, y, z, r, xw = L.SILNIKI[0]
        nowa('napęd', 'Dysza główna', (xw, y, z))
        beczka(x, y, z, r, xw)
        nowa('kadłub', 'Kołnierz gondoli')
        kolnierz(-760, -806, y, z, r)
        for i, (x, y, z, r, xw) in enumerate(L.POMOCNICZE):
            nowa('napęd', f'Dysza pomocnicza {i + 1}', (xw, y, z))
            beczka(x, y, z, r, xw, False)
    obie(burta)
    with srodek():
        x, y, z, r, xw = L.SILNIKI[1]
        nowa('napęd', 'Dysza środkowa', (xw, y, z))
        beczka(x, y, z, r, xw)
        nowa('kadłub', 'Kołnierz ogona')
        kolnierz(-756, -798, y, z, r, 10)
