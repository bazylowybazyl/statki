# PANELE ŚCIAN TARASÓW: 32 × 70 m, front −Y na linii muru, wnęki idą w głąb. Spokojny mur przeważa; szkło, loggie, arkady i ogrody stoją grupami.
# Które okna się palą, mówi `jas` egzemplarza: cała grupa paneli na raz, więc świecą kawałki pięter, a nie pojedyncze okienka.
import numpy as np
from budowle import *
from budowle import _bel, _pud

S_, H_ = 32.0, 70.0


def _ramka(B, x0, x1, z0, z1, X0, X1, Z0, Z1, y0, y1, mat):
    """Mur z otworem: cztery pasy wokół prostokąta i ościeża w głąb."""
    for a, b, c, d in ((X0, x0, Z0, Z1), (x1, X1, Z0, Z1), (x0, x1, Z0, z0), (x0, x1, z1, Z1)):
        if b - a > .01 and d - c > .01: _pud(B, a, b, y0, y1, c, d, mat)


def _zywoplot(B, x0, x1, y, z, h, los): x = np.linspace(x0, x1, max(4, int((x1 - x0) / 2.2))); w = h * los.uniform(.55, 1.15, len(x)); B.siec(np.stack([np.column_stack([x, np.full(len(x), y - .9), np.full(len(x), z - .7)]), np.column_stack([x, y - 1.1 - .4 * los.random(len(x)), z + w * .5]), np.column_stack([x, np.full(len(x), y), z + w]), np.column_stack([x, np.full(len(x), y + 1.4), np.full(len(x), z)])], 1) * .001, OGROD)


def mur(wariant=0):
    """Spokojna ściana: trzy wielkie płyty, jeden pionowy szyb z miękkim światłem albo krata wentylacji."""
    def f():
        B = Bufor(); x = (-9.0, 7.0, 0.0)[wariant]; _ramka(B, x - 1.6, x + 1.6, 6, 62, -16, 16, 0, 66, 0, 8, SCIANA_P); _pud(B, x - 1.6, x + 1.6, 3.4, 3.8, 6, 62, SZKLO_T if wariant != 1 else GRAFIT)
        for z in (22.0, 44.0): _pud(B, -16, 16, -.25, 0, z - .18, z + .18, SCIANA_C)
        if wariant == 1:
            for i in range(9): _pud(B, x - 5.5, x + 5.5, -.6, 0, 30 + i * 1.6, 30.9 + i * 1.6, STAL)
        return B
    return f


def loggie():
    """Mieszkania: sześć głębokich loggii z donicami, za nimi przeszklone pokoje."""
    B = Bufor(); los = np.random.default_rng(41); _pud(B, -16, 16, 8.2, 9, 0, 66, SCIANA_C)
    for k in range(4):
        z = 3 + k * 16.0; _pud(B, -16, 16, 0, 8.4, z + 11.4, z + 16.0, SCIANA_P)
        for x0, x1 in ((-14.6, -1.2), (1.2, 14.6)): _pud(B, x0, x1, 7.4, 7.6, z + .6, z + 10.6, SZKLO_T); _pud(B, x0, x1, 0, .5, z, z + 2.6, SCIANA_P); _zywoplot(B, x0 + .4, x1 - .4, .3, z + 2.7, 1.9, los)
        for x in (-16, 0, 16): _pud(B, max(-16, x - 1.3), min(16, x + 1.3), 0, 8.4, z - .1, z + 11.5, SCIANA_P)
    _pud(B, -16, 16, 0, 8.4, 0, 3, SCIANA_P); return B


def szklo():
    """Biura: pięć cofniętych pięter za cienkimi białymi stropami, dwa słupy przez całą wysokość."""
    B = Bufor()
    for k in range(6): z = min(65.0, 1 + k * 13.0); _pud(B, -16, 16, -1.6 if k % 5 else 0, 9, z - 1.0, z + .6, SCIANA_P)
    _pud(B, -16, 16, 5.6, 6, 0, 66, SZKLO_T)
    for x in (-10.6, 10.6): _pud(B, x - .9, x + .9, -.4, 6, 0, 66, SCIANA_P)
    for x in np.arange(-15, 16, 5.0): _pud(B, x - .12, x + .12, 4.7, 5.7, 0, 66, GRAFIT)
    return B


def arkada():
    """Sklepy przy alei: łuk na dwa piętra, w głębi witryna i ludzie w świetle, nad nim mur z jedną długą loggią."""
    B = Bufor(); t = np.linspace(0, PI, 15); a, h = 13.0, 20.0; luk = np.column_stack([np.cos(t) * a, h + np.sin(t) * 9]); P = np.vstack([[(a, 0)], luk, [(-a, 0)]]); gora = np.column_stack([np.interp(np.linspace(0, 1, 17), (0, .15, .85, 1), (16, 16, -16, -16)), np.interp(np.linspace(0, 1, 17), (0, .15, .85, 1), (0, 36, 36, 0))])
    B.siec(np.stack([np.column_stack([gora[:, 0], 0 * gora[:, 0], gora[:, 1]]), np.column_stack([P[:, 0], 0 * P[:, 0], P[:, 1]])], 1)[::-1] * .001, SCIANA_P); B.siec(np.stack([np.column_stack([P[:, 0], 0 * P[:, 0], P[:, 1]]), np.column_stack([P[:, 0], 0 * P[:, 0] + 13, P[:, 1]])], 1)[::-1] * .001, SCIANA_C); _pud(B, -a, a, 12.6, 13, 0, 29, WITRYNA); _pud(B, -a, a, 7, 13, 11.6, 12.6, SCIANA_P)
    for x in (-8.6, 0, 8.6): _pud(B, x - .35, x + .35, 11.8, 12.6, 0, 29, GRAFIT)
    for x, w in ((-7, 4), (1.5, 3), (8, 4)): _pud(B, x - w, x + w, -3.4, .4, 5.4, 6.0, ZLOTO_C)
    _pud(B, -16, 16, 8.2, 9, 36, 66, SCIANA_C); _pud(B, -16, 16, 0, 8.4, 36, 40, SCIANA_P); _pud(B, -16, 16, 0, 8.4, 51, 66, SCIANA_P); _pud(B, -16, 16, 7.4, 7.7, 40, 51, SZKLO_T); _zywoplot(B, -15.5, 15.5, .3, 40.4, 2.4, np.random.default_rng(5)); return B


def ogrod():
    """Ogród w ścianie: trzy głębokie tarasy z drzewami i zwisami, za nimi ciemne szkło."""
    B = Bufor(); los = np.random.default_rng(44); _pud(B, -16, 16, 15.6, 16, 0, 66, SZKLO_T)
    for k in range(3):
        z = 1 + k * 22.0; _pud(B, -16, 16, -2.4, 16, z - 1.6, z + .8, SCIANA_P); _zywoplot(B, -15.6, 15.6, -2.0, z + .8, 2.6, los); x = np.linspace(-15.6, 15.6, 15); d = los.uniform(1.5, 8.5, 15); B.siec(np.stack([np.column_stack([x, np.full(15, -2.5), np.full(15, z + 1.0)]), np.column_stack([x, np.full(15, -2.9), z + .4 - d])], 1)[::-1] * .001, OGROD)
        for i in range(3):
            c = np.array([-10 + i * 10 + los.uniform(-2, 2), 4 + los.uniform(-2, 3), z + 8.5]); R = los.uniform(3.2, 4.6); t, f = np.linspace(-PI / 2, PI / 2, 6), np.linspace(0, 2 * PI, 9); N = np.stack([np.cos(t)[None] * np.cos(f)[:, None], np.cos(t)[None] * np.sin(f)[:, None], np.sin(t)[None] * np.ones((9, 1))], -1); P = c + N * R * (1 + .2 * np.sin(N[..., :1] * 7 + i) * np.cos(N[..., 1:2] * 8)); P[-1] = P[0]; B.siec(P * .001, OGROD); _bel(B, (c[0], c[1], z), tuple(c), .7, MINIA, 5)
    for x in (-16, 16): _pud(B, max(-16, x - 1.2), min(16, x + 1.2), 0, 16, 0, 66, SCIANA_P)
    return B


def przypora():
    """Konstrukcja: biały filar 11 m przed murem, w rowku pion instalacji, złota linia tylko na krawędzi."""
    B = Bufor(); C = np.array([(0, 2, 0), (0, 2, 70)]) * .001; B.ksztalt(C, np.tile([1.0, 0, 0], (2, 1)), np.tile([0, 1.0, 0], (2, 1)), np.array([(-5.6, 7), (-5.6, -7), (-4.2, -10), (-1.4, -10), (-1.4, -7.6), (1.4, -7.6), (1.4, -10), (4.2, -10), (5.6, -7), (5.6, 7)]) * .001, [SCIANA_P, SCIANA_P, SCIANA_P, SCIANA_P, STAL, SCIANA_P, SCIANA_P, SCIANA_P, SCIANA_P, SCIANA_P]); _bel(B, (0, -6.6, 0), (0, -6.6, 70), 1.1, STAL, 6); _pud(B, 5.4, 5.9, -5.2, -4.6, 0, 70, ZLOTO_C); return B


def tech_rury():
    """Zakłady: rama z betonu, w niej poziome rurociągi, kanał powietrza i jedna lampa. Bez okien."""
    B = Bufor(); _ramka(B, -13.5, 13.5, 6, 60, -16, 16, 0, 70, 0, 10, SCIANA_C); _pud(B, -13.5, 13.5, 9, 10, 6, 60, GRAFIT)
    for z, r, m in ((14, 5.0, STAL), (22, 3.4, MIOD), (28.5, 3.4, STAL), (52, 6.0, STAL)): _bel(B, (-16, 5.2, z), (16, 5.2, z), r, m, 8)
    _pud(B, 3, 11, 2.4, 9, 32, 47, BLACHA); _bel(B, (-8, 4, 6), (-8, 4, 60), 3.6, GRAFIT, 8); _pud(B, -1.6, 1.6, -.8, .4, 62.4, 63.6, ROBOCZA); _pud(B, -16, 16, -2.2, 0, 66, 69, SCIANA_P); return B


def tech_mur():
    B = Bufor(); _pud(B, -16, 16, 0, 8, 0, 70, SCIANA_C)
    for z in (17.5, 35.0, 52.5): _pud(B, -16, 16, -.3, 0, z - .2, z + .2, GRAFIT)
    for i in range(6): _pud(B, -12, -2, -1.2, 0, 40 + i * 1.7, 41 + i * 1.7, STAL)
    _pud(B, 6, 9, -1.6, 0, 0, 70, SCIANA_P); _pud(B, -16, 16, -2.2, 0, 66, 69, SCIANA_P); return B


def tech_brama():
    """Brama hali: wrota 22 × 30 m z pasami ostrzegawczymi, rampa, chłodna lampa nad wjazdem."""
    B = Bufor(); _ramka(B, -11, 11, 0, 30, -16, 16, 0, 70, 0, 9, SCIANA_C); _pud(B, -11, 11, 6, 7, 0, 30, GRANAT)
    for z in range(3, 30, 4): _pud(B, -11, 11, 5.6, 6, z - .3, z + .3, STAL)
    for x in (-12.4, 12.4): _pud(B, x - .9, x + .9, -.8, 0, 0, 30, ZOLTY)
    _pud(B, -9, 9, -5, 0, 31, 32.4, SCIANA_P); _pud(B, -5, 5, -4.2, -3.2, 30.4, 31, ROBOCZA); _bel(B, (-16, -1.5, 46), (16, -1.5, 46), 4.4, STAL, 8); _bel(B, (-16, -1.5, 52), (16, -1.5, 52), 3.0, MIOD, 8); _pud(B, -16, 16, -2.2, 0, 66, 69, SCIANA_P); return B


PANELE = {'mw-p-mur': mur(0), 'mw-p-mur2': mur(1), 'mw-p-mur3': mur(2), 'mw-p-loggie': loggie, 'mw-p-szklo': szklo, 'mw-p-arkada': arkada, 'mw-p-ogrod': ogrod, 'mw-p-przypora': przypora, 'mw-p-rury': tech_rury, 'mw-p-tmur': tech_mur, 'mw-p-brama': tech_brama}
# Udział rodzajów ściany według dzielnicy: (panel, waga, najmniejsza i największa grupa). Pierwszy rząd od ulicy ma własny zestaw.
SKLAD = {
    'biura': ([('mur', 5, 2, 5), ('szklo', 5, 3, 6), ('ogrod', 1.4, 1, 2)], [('arkada', 3, 2, 4), ('mur', 4, 2, 4), ('szklo', 3, 2, 4)]),
    'centrum': ([('mur', 6, 2, 5), ('szklo', 4, 3, 6), ('ogrod', 2, 1, 3)], [('arkada', 5, 3, 6), ('mur', 4, 2, 4), ('szklo', 1, 2, 3)]),
    'sklepy': ([('mur', 5, 2, 4), ('loggie', 3, 2, 4), ('ogrod', 2, 1, 3), ('szklo', 1.4, 2, 3)], [('arkada', 8, 4, 9), ('mur', 2, 1, 2)]),
    'mieszkania': ([('loggie', 6, 3, 7), ('mur', 4, 2, 3), ('ogrod', 2, 1, 3)], [('loggie', 3, 2, 5), ('mur', 4, 2, 4), ('arkada', 1.5, 1, 3)]),
    'towar': ([('tmur', 5, 2, 6), ('rury', 3, 2, 4)], [('tmur', 4, 2, 4), ('rury', 2.4, 2, 4), ('brama', 3, 1, 3)]),
}
