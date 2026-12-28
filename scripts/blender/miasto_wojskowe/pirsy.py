# PIRSY DOKÓW jako powtarzane odcinki po 620 m (oś y ku wylotowi, zero na pokładzie, w dół ściana do gruntu). Metry, siatka w kilometrach.
import numpy as np
from budowle import *
from budowle import _bel, _pud

ODC, DOL = 620.0, -470.0


def _korpus(B, a, tech=True):
    """Ściana pirsu: maszynownia pod pokładem, biała krawędź z listwą, wnęki z rurami."""
    for zn in (-1, 1):
        P = np.array([[(zn * a, y, z) for z in (DOL, -30)] for y in (-ODC / 2, ODC / 2)]) * .001; uv = np.array([[(y, z - DOL) for z in (DOL, -30)] for y in (0, ODC)]) * .001; B.siec(P if zn > 0 else P[::-1], TECHNIKA, uv if zn > 0 else uv[::-1])
        _pud(B, min(zn * a, zn * (a + 14)), max(zn * a, zn * (a + 14)), -ODC / 2, ODC / 2, -30, 0, BIEL); _pud(B, zn * (a + 14.6) - 1.2, zn * (a + 14.6) + 1.2, -ODC / 2, ODC / 2, -19, -15, CIEPLA)
        for y in (-ODC / 2 + 40, -ODC / 2 + 195, 5, 160): _pud(B, min(zn * a, zn * (a + 22)), max(zn * a, zn * (a + 22)), y, y + 26, -210, -30, BIEL_C); _bel(B, (zn * (a + 8), y + 60, DOL), (zn * (a + 8), y + 60, -40), 13, STAL, 8); _bel(B, (zn * (a + 8), y + 84, DOL), (zn * (a + 8), y + 84, -40), 8, GRAFIT, 8)
    B.siec(np.array([[(x, y, 0) for y in (-ODC / 2, ODC / 2)] for x in (-a, a)]) * .001, POSADZKA)


def przeladunek():
    """Przeładunek: z dużych frachtowców na małe statki i kolej. Suwnice sięgają nad oba boki, środkiem idą tory i taśma, przy nich place kontenerów."""
    B = Bufor(); a = 475.0; _korpus(B, a); los = np.random.default_rng(4); K = (CEGLA, KREDA, MIOD, PETROL)
    for x in (-26, 0, 26): _pud(B, x - 5, x + 5, -ODC / 2, ODC / 2, 0, 3, STAL)
    _pud(B, -58, -40, -ODC / 2, ODC / 2, 18, 30, BIEL_C); _pud(B, 40, 58, -ODC / 2, ODC / 2, 18, 30, BIEL_C)
    for y in np.arange(-ODC / 2 + 31, ODC / 2, 62): _bel(B, (-49, y, 0), (-49, y, 18), 6, STAL); _bel(B, (49, y, 0), (49, y, 18), 6, STAL)
    for zn in (-1, 1):
        for i in range(4):
            for j in range(9):
                if los.random() < .16: continue
                for k in range(los.integers(1, 4)): x, y, z = zn * (110 + i * 62), -ODC / 2 + 45 + j * 64, k * 28.6; m = K[los.integers(4)] if los.random() > .35 else KREDA; _pud(B, x - 26, x + 26, y - 15.5, y + 15.5, z + 1, z + 27.4, m); _pud(B, x - 27, x - 24, y - 16.4, y + 16.4, z, z + 28.4, STAL); _pud(B, x + 24, x + 27, y - 16.4, y + 16.4, z, z + 28.4, STAL)
    for y in (-150.0, 160.0):                                   # suwnica nadbrzeżna: biała rama, granatowy wysięgnik po obu stronach
        for zn in (-1, 1):
            for d in (-36, 36): _bel(B, (zn * 452, y + d, 0), (zn * 440, y + d * .7, 268), 15, BIEL, 8); _bel(B, (zn * 356, y + d, 0), (zn * 372, y + d * .7, 268), 12, BIEL, 8)
            _pud(B, zn * 404 - 58, zn * 404 + 58, y - 44, y - 34, 0, 14, STAL); _pud(B, zn * 404 - 58, zn * 404 + 58, y + 34, y + 44, 0, 14, STAL); _pud(B, min(zn * 330, zn * 760), max(zn * 330, zn * 760), y - 15, y + 15, 268, 292, BIEL); _pud(B, min(zn * 332, zn * 758), max(zn * 332, zn * 758), y - 16, y + 16, 273, 287, GRANAT)
            _bel(B, (zn * 404, y, 292), (zn * 404, y, 392), 13, BIEL, 8); _bel(B, (zn * 404, y, 390), (zn * 745, y, 294), 5, STAL); _bel(B, (zn * 404, y, 390), (zn * 340, y, 294), 5, STAL); w = zn * los.uniform(560, 680); _pud(B, w - 22, w + 22, y - 20, y + 20, 248, 268, ZOLTY); _bel(B, (w, y, 250), (w, y, 170), 3, STAL); _pud(B, w - 27, w + 27, y - 16, y + 16, 142, 170, K[los.integers(4)])
            for x in np.linspace(500, 740, 5): _pud(B, zn * x - 4, zn * x + 4, y - 3, y + 3, 265, 268, ROBOCZA)
            _pud(B, zn * 758 - 3, zn * 758 + 3, y - 3, y + 3, 292, 300, CZERWONA)
    return B


def okrety():
    """Doki okrętów: szczęki trzymają kadłub z obu stron, w środku warsztat z półkolistym dachem, kule paliwa, magazyn uzbrojenia za okrągłymi grodziami."""
    B = Bufor(); a = 550.0; _korpus(B, a); t = np.linspace(0, PI, 21); q = np.column_stack([-np.cos(t) * 190, np.sin(t) ** .8 * 150])
    for i in range(4):
        y0 = -ODC / 2 + 30 + i * 100; m = [GRANAT if i % 2 else BLACHA] * 20; m[9] = m[10] = CIEPLA; B.siec(np.stack([np.column_stack([q[:, 0], np.full(21, y), q[:, 1]]) for y in (y0, y0 + 88)]) * .001, m)
    for y in -ODC / 2 + 24 + np.arange(5) * 100.0: q1, q0 = q * 1.05, q * .97; B.siec(np.stack([np.column_stack([p[:, 0], np.full(21, y + d), p[:, 1]]) for p, d in ((q0, -8), (q1, -8), (q1, 8), (q0, 8))]) * .001, BIEL)
    for y, zn in ((-ODC / 2 + 24, 1), (-ODC / 2 + 424, -1)): c = np.column_stack([q[:, 0], np.full(21, y), q[:, 1]]) * .001 * .98; B.wielokat(c if zn > 0 else c[::-1], GRAFIT); _pud(B, -78, 78, y - 10, y + 10, 0, 92, BIEL); _pud(B, -68, 68, y - 12, y + 12, 0, 82, BRAMA)
    for zn in (-1, 1):                                          # kule paliwa i szczęki
        T = np.linspace(-PI / 2, PI / 2, 15); B.toczenie((zn * .330, .235, .078), (0, 0, 1), np.column_stack([np.cos(T) * 66, np.sin(T) * 66]) * .001, KREDA, 28); k = np.linspace(0, 2 * PI, 29); B.rura(np.column_stack([zn * 330 + np.cos(k) * 69, 235 + np.sin(k) * 69, np.full(29, 78)]) * .001, .003, CIEPLA, 6)
        for y in (-200.0, 0.0, 200.0):
            P = np.array([(zn * 500, y, 0), (zn * 520, y, 150), (zn * 585, y, 236), (zn * 690, y, 262)]); B.rura(krzywa(P, 14) * .001, np.linspace(24, 13, 14) * .001, BIEL, 10); _pud(B, zn * 690 - 16, zn * 690 + 16, y - 34, y + 34, 226, 262, GRANAT); _pud(B, zn * 700 - 3, zn * 700 + 3, y - 30, y + 30, 232, 238, TURKUS); P = np.array([(zn * 550, y, -60), (zn * 610, y, -96), (zn * 690, y, -84)]); B.rura(krzywa(P, 10) * .001, .015, STAL, 8)
            _pud(B, zn * 600 - 5, zn * 600 + 5, y - 4, y + 4, 224, 230, ROBOCZA)
        _pud(B, zn * 430 - 46, zn * 430 + 46, -ODC / 2 + 20, -ODC / 2 + 150, 0, 54, BIEL_C); _pud(B, zn * 430 - 47, zn * 430 + 47, -ODC / 2 + 30, -ODC / 2 + 140, 20, 27, BRAMA); _bel(B, (zn * 250, -280, 6), (zn * 250, 280, 6), 12, STAL, 8); _bel(B, (zn * 270, -280, 6), (zn * 270, 280, 6), 9, MINIA, 8)
    return B


def dworzec():
    """Pirs pasażerski: taras z ogrodami, dwie galerie pod białym dachem, rękawy do promów."""
    B = Bufor(); a = 750.0; _korpus(B, a); los = np.random.default_rng(9)
    for zn in (-1, 1):
        p = prostokat(120, ODC / 2 - 12, 60, 6) + (zn * 540, 0); warstwy(B, lp(p), 0, 56, 0, 0, 5, BIEL, SZKLO, 2, .45, los); x = np.linspace(-150, 150, 13); z = 74 + 26 * (x / 150) ** 2; B.siec(np.array([np.column_stack([zn * 540 + x, np.full(13, y), z]) for y in (ODC / 2, -ODC / 2)]) * .001, BIEL); B.siec(np.array([np.column_stack([zn * 540 + x, np.full(13, y), z - 5]) for y in (-ODC / 2, ODC / 2)]) * .001, BIEL_C)
        for x in (-150, 150): _pud(B, zn * 540 + x - 2, zn * 540 + x + 2, -ODC / 2, ODC / 2, 96, 100, TURKUS)
        for y in (-210.0, -70.0, 70.0, 210.0): _bel(B, (zn * 640, y, 34), (zn * 815, y, 40), 15, BIEL, 10); _pud(B, zn * 812 - 9, zn * 812 + 9, y - 12, y + 12, 28, 52, GRANAT); _pud(B, zn * 822 - 2, zn * 822 + 2, y - 9, y + 9, 33, 47, BRAMA)
    B.siec(np.array([[(x, y, .6) for y in (-ODC / 2 + 8, ODC / 2 - 8)] for x in (-330, 330)]) * .001, OGROD); _pud(B, -34, 34, -ODC / 2, ODC / 2, 0, 1.6, BETON); _pud(B, -120, -60, -200, 200, .6, 1.8, SZKLO); _pud(B, 60, 120, -200, 200, .6, 1.8, SZKLO)
    return B


def glowka():
    """Czoło pirsu: okrągła wieża kontroli ruchu z jedną sterownią i światłami wlotu."""
    B = Bufor(); T = [(0, DOL), (150, DOL), (150, -60), (190, -30), (190, 0), (0, 0)]; B.toczenie((0, 0, 0), (0, 0, 1), np.array(T) * .001, [TECHNIKA, TECHNIKA, BIEL, BIEL, POSADZKA], 40); B.toczenie((0, 0, 0), (0, 0, 1), np.array([(62, 0), (44, 60), (36, 200), (66, 232), (72, 240)]) * .001, BIEL, 28); B.toczenie((0, 0, 0), (0, 0, 1), np.array([(72, 240), (76, 262)]) * .001, SZKLO, 28); B.toczenie((0, 0, 0), (0, 0, 1), np.array([(76, 262), (84, 266), (80, 278), (40, 292), (0, 296)]) * .001, BIEL, 28); _bel(B, (0, 0, 292), (0, 0, 392), 7, STAL, 6); _pud(B, -4, 4, -4, 4, 390, 398, CZERWONA)
    k = np.linspace(0, 2 * PI, 41)
    for z, r, m in ((-16, 192, ZLOTO), (237, 74, CIEPLA)): B.rura(np.column_stack([np.cos(k) * r, np.sin(k) * r, np.full(41, z)]) * .001, .003, m, 5)
    return B


PIRSY = {'mw-pirs-przeladunek': przeladunek, 'mw-pirs-okrety': okrety, 'mw-pirs-dworzec': dworzec, 'mw-pirs-glowka': glowka}
