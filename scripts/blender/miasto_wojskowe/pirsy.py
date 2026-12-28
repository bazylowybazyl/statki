# PIRSY DOKÓW jako powtarzane odcinki po 620 m (oś y ku wylotowi, zero na pokładzie, w dół ściana do gruntu). Metry, siatka w kilometrach.
import numpy as np
from budowle import *
from budowle import _bel, _pud

ODC, DOL, MIEDZ_, TECHNIKA_ = 620.0, -196.0, MIOD, GRAFIT


def _korpus(B, a, tech=True):
    """Ściana pirsu: maszynownia pod pokładem, biała krawędź z listwą, wnęki z rurami."""
    for zn in (-1, 1):
        P = np.array([[(zn * a, y, z) for z in (DOL, -30)] for y in (-ODC / 2, ODC / 2)]) * .001; uv = np.array([[(y, z - DOL) for z in (DOL, -30)] for y in (0, ODC)]) * .001; B.siec(P if zn > 0 else P[::-1], TECHNIKA, uv if zn > 0 else uv[::-1])
        _pud(B, min(zn * a, zn * (a + 14)), max(zn * a, zn * (a + 14)), -ODC / 2, ODC / 2, -30, 0, BIEL); _pud(B, zn * (a + 14.6) - 1.2, zn * (a + 14.6) + 1.2, -ODC / 2, ODC / 2, -19, -15, CIEPLA)
        for y in (-ODC / 2 + 40, -ODC / 2 + 195, 5, 160): _pud(B, min(zn * a, zn * (a + 22)), max(zn * a, zn * (a + 22)), y, y + 26, DOL, -30, BIEL_C); _bel(B, (zn * (a + 8), y + 60, DOL), (zn * (a + 8), y + 60, -40), 13, STAL, 8); _bel(B, (zn * (a + 8), y + 84, DOL), (zn * (a + 8), y + 84, -40), 8, GRAFIT, 8)
    B.siec(np.array([[(x, y, 0) for y in (-ODC / 2, ODC / 2)] for x in (-a, a)]) * .001, POSADZKA); B.siec(np.array([[(x, y, DOL) for y in (ODC / 2, -ODC / 2)] for x in (-a, a)]) * .001, GRAFIT)
    for x in np.linspace(-a * .72, a * .72, 4): B.rura(np.array([(x, -ODC / 2, DOL - 34), (x, ODC / 2, DOL - 34)]) * .001, .030, STAL, 10); _pud(B, x - 60, x + 60, -34, 34, DOL - 50, DOL, GRAFIT)
    for zn in (-1, 1): _pud(B, -a, a, zn * ODC / 2 - 3, zn * ODC / 2 + 3, DOL, -1, GRAFIT); _pud(B, -a * .5, a * .5, zn * ODC / 2 - 5, zn * ODC / 2 + 5, -160, -60, GRAFIT)


def _poklad(a):
    """Odcinek pokładu bez dźwigów: środkiem droga i dwa tory, przy burtach szyny suwnic i linia bezpieczeństwa."""
    def f():
        B = Bufor(); _korpus(B, a); _pud(B, -30, 30, -ODC / 2, ODC / 2, 0, .5, GRAFIT)
        for y in np.arange(-ODC / 2 + 10, ODC / 2, 31): _pud(B, -.5, .5, y, y + 14, .5, .7, KREDA)
        for x in (-29, 29): _pud(B, x - .6, x + .6, -ODC / 2, ODC / 2, .5, 1.4, BIEL)
        for x in (44, 56): _pud(B, x - 1, x + 1, -ODC / 2, ODC / 2, 0, 1.2, STAL)
        for zn in (-1, 1):
            for x in (a - 22, a - 128): _pud(B, zn * x - 2, zn * x + 2, -ODC / 2, ODC / 2, 0, 1.6, STAL)
            _pud(B, zn * (a - 8) - 1.4, zn * (a - 8) + 1.4, -ODC / 2, ODC / 2, 0, .8, ZOLTY)
            for y in (-ODC / 2 + 78, -ODC / 2 + 233, 78, 233): _bel(B, (zn * 34, y, 0), (zn * 34, y, 26), 1.3, BIEL, 6); _pud(B, zn * 34 - 7, zn * 34 + 7, y - 1.4, y + 1.4, 25.4, 26.6, ROBOCZA)
        return B
    return f


# Sprzęt przy burcie: zero na krawędzi pokładu, +x nad statkiem. Stoi tylko tam, gdzie stoi statek.
def suwnica():
    """Suwnica do frachtowca: biała brama na szynach, granatowy wysięgnik nad ładownią, kontener na linach."""
    B = Bufor()
    for x, w in ((-22, 13), (-128, 11)):
        for d in (-34, 34): _bel(B, (x, d, 0), (x * .96, d * .7, 214), w, BIEL, 8)
        _bel(B, (x, -34, 60), (x, 34, 60), 6, BIEL); _pud(B, x - 9, x + 9, -46, 46, 0, 12, STAL)
    _pud(B, -170, 250, -13, 13, 214, 234, BIEL); _pud(B, -168, 248, -14, 14, 218, 230, GRANAT); _bel(B, (-22, 0, 234), (-30, 0, 318), 11, BIEL, 8); _bel(B, (-30, 0, 316), (236, 0, 236), 4, STAL); _bel(B, (-30, 0, 316), (-160, 0, 236), 4, STAL); _pud(B, -160, -120, -18, 18, 234, 262, BIEL_C); _pud(B, 84, 124, -17, 17, 200, 214, ZOLTY)
    for d in (-8, 8): _bel(B, (104, d, 200), (104, d, 128), 1.6, STAL)
    _pud(B, 78, 130, -15, 15, 102, 128, CEGLA)
    for x in (20, 70, 150, 220): _pud(B, x - 4, x + 4, -2.5, 2.5, 211, 214, ROBOCZA)
    _pud(B, 246, 252, -3, 3, 234, 240, CZERWONA); return B


def zuraw():
    """Żuraw obrotowy: jedna gruba kolumna, ukośny wysięgnik z zastrzałem, na haku płyta pancerza."""
    B = Bufor(); B.toczenie((-.075, 0, 0), (0, 0, 1), np.array([(34, 0), (30, 10), (17, 16), (15, 120), (24, 126), (24, 142), (0, 146)]) * .001, [STAL, STAL, BIEL, BIEL, GRANAT, GRANAT], 20); C = np.array([(-90, 0, 142), (20, 26, 236), (140, 54, 318)], float)
    for d in (-7, 7): _bel(B, C[0] + (0, d, 0), C[2] + (0, d * .4, 0), 5, ZOLTY)
    for t in np.linspace(.08, .95, 11): q = C[0] + (C[2] - C[0]) * t; r = C[0] + (C[2] - C[0]) * min(1, t + .08); _bel(B, q + (0, -7, 0), r + (0, 7, 0), 2, ZOLTY)
    _bel(B, (-90, 0, 146), (-140, -12, 214), 6, ZOLTY); _bel(B, (-140, -12, 214), C[2], 2.4, STAL); _pud(B, -150, -112, -16, 10, 142, 170, GRAFIT); _bel(B, C[2], C[2] - (0, 0, 170), 1.6, STAL); q = C[2] - (0, 0, 176); _pud(B, q[0] - 26, q[0] + 26, q[1] - 16, q[1] + 16, q[2] - 5, q[2], KREDA); _pud(B, *(C[2][0] + np.array([-3, 3])), *(C[2][1] + np.array([-3, 3])), 318, 324, CZERWONA); _pud(B, -58, -46, -12, 12, 128, 139, BRAMA); return B


def ramie():
    """Szczęka doku: biały łuk nad burtą okrętu i stalowa podpora pod kilem."""
    B = Bufor(); C = krzywa(np.array([(-60, 0, 0), (-44, 0, 96), (12, 0, 158), (96, 0, 172)]), 14); t = np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); V = np.tile([0, 1.0, 0], (14, 1)); B.ksztalt(C * .001, np.cross(V, t), V, np.array([(-24, -17), (24, -11), (24, 11), (-24, 17)])[None] * np.linspace(1, .55, 14)[:, None, None] * .001, BIEL, (BIEL, BIEL)); _pud(B, 78, 116, -44, 44, 138, 172, GRANAT); _pud(B, 82, 112, -40, 40, 135, 138, TURKUS); _pud(B, -100, -34, -42, 42, 0, 30, BIEL_C); P = np.array([(0, 0, -60), (60, 0, -150), (190, 0, -168)]); B.rura(krzywa(P, 10) * .001, .015, STAL, 8); _pud(B, 170, 214, -36, 36, -168, -150, GRAFIT); return B


def most():
    """Trap z paliwem i zasilaniem: kryty pomost na wieżyczce i trzy węże do burty."""
    B = Bufor(); _pud(B, -70, -34, -18, 18, 0, 74, BIEL); _pud(B, -71, -33, -14, 14, 52, 62, SZKLO_T); _bel(B, (-40, 0, 58), (112, 0, 62), 15, BIEL, 10); _pud(B, 104, 122, -11, 11, 50, 74, GRANAT); _pud(B, -34, 104, -1, 1, 66.4, 67.4, TURKUS)
    for y, m in ((-34, MIEDZ_), (-44, STAL), (34, MIEDZ_)): B.rura(krzywa(np.array([(-90, y, 6), (-20, y, 16), (20, y, 70), (80, y * .8, 40), (124, y * .5, 48)]), 16) * .001, .0055, m, 8)
    return B


def plyty():
    """Plac montażowy: stosy płyt pancerza, gotowe wręgi na stojakach, żółta suwnica nad nimi."""
    B = Bufor(); los = np.random.default_rng(17)
    for i in range(5):
        for j in range(2):
            for k in range(los.integers(1, 5)): x, y = -96 + i * 46, -36 + j * 50; _pud(B, x - 18, x + 18, y - 15, y + 15, 2 + k * 5, 5.4 + k * 5, (KREDA, MINIA, STAL)[los.integers(3)])
    k = np.linspace(0, PI, 15)
    for i in range(4): x = -80 + i * 24; B.rura(np.column_stack([np.full(15, x), 78 + np.cos(k) * 30, 4 + np.sin(k) * 44]) * .001, .0026, MINIA, 5)
    for x in (-126, 126):
        for y in (-68, 116): _bel(B, (x, y, 0), (x, y, 66), 5, ZOLTY, 6)
        _pud(B, x - 5, x + 5, -72, 120, 64, 72, ZOLTY)
    _pud(B, -130, 130, 6, 16, 72, 80, ZOLTY); _pud(B, 30, 52, 0, 22, 58, 72, GRAFIT)
    for x in (-60, 0, 60): _pud(B, x - 3, x + 3, 9, 13, 70, 72, ROBOCZA)
    return B


def kule():
    """Dwie kule paliwa na pierścieniach z rurociągiem do burty."""
    B = Bufor(); T_ = np.linspace(-PI / 2, PI / 2, 15); k = np.linspace(0, 2 * PI, 29)
    for y in (-74, 74):
        m = [KREDA] * 14; m[6] = m[7] = GRANAT; B.toczenie((0, y * .001, .066), (0, 0, 1), np.column_stack([np.cos(T_) * 58, np.sin(T_) * 58]) * .001, m, 28); B.rura(np.column_stack([np.cos(k) * 60, y + np.sin(k) * 60, np.full(29, 66)]) * .001, .002, BIEL, 5)
        for i in range(8): f = i * PI / 4; _bel(B, (np.cos(f) * 64, y + np.sin(f) * 64, 0), (np.cos(f) * 52, y + np.sin(f) * 52, 42), 6, STAL, 6)
    for x, m in ((82, MIEDZ_), (94, STAL)): _bel(B, (x, -140, 8), (x, 140, 8), 8, m, 8)
    return B


def stanowisko():
    """Puste stanowisko: znak pola na pokładzie, zielone lampy zaproszenia na krawędzi, złożony żuraw."""
    B = Bufor()
    for x0, x1, y0, y1 in ((-118, -114, -240, 240), (-40, -36, -240, 240), (-118, -36, -240, -236), (-118, -36, 236, 240)): _pud(B, x0, x1, y0, y1, 0, .9, KREDA)
    for y in np.arange(-225, 226, 50): _pud(B, -4, 0, y - 3, y + 3, 1, 5, ZIELONA)
    return B


def ciezarowki():
    """Kolumna ciągników z kontenerami na drodze pirsu, przednie światła białe, tylne czerwone."""
    B = Bufor(); los = np.random.default_rng(19)
    for i in range(7):
        y = -250 + i * 78 + los.uniform(-14, 14); x = 14 if i % 2 else -14; z = 1 if i % 2 else -1; m = (CEGLA, KREDA, MIOD, PETROL)[los.integers(4)]; _pud(B, x - 6, x + 6, y - 24, y + 24, 3, 17, m); _pud(B, x - 5, x + 5, min(y + z * 26, y + z * 37), max(y + z * 26, y + z * 37), 2, 15, BIEL); _pud(B, x - 4, x + 4, min(y + z * 37, y + z * 38), max(y + z * 37, y + z * 38), 4, 6, ROBOCZA); _pud(B, x - 5, x + 5, min(y - z * 24, y - z * 25), max(y - z * 24, y - z * 25), 4, 6, CZERWONA)
    return B


def sklad_kolejowy():
    """Pociąg towarowy na torze pirsu: lokomotywa i osiem platform z kontenerami."""
    B = Bufor(); los = np.random.default_rng(23); _pud(B, 44, 56, 226, 282, 2, 20, GRANAT); _pud(B, 45, 55, 281, 283, 6, 9, ROBOCZA)
    for i in range(8): y = -270 + i * 61; _pud(B, 45, 55, y - 28, y + 28, 2, 5, STAL); _pud(B, 44.5, 55.5, y - 26, y + 26, 5, 19, (CEGLA, KREDA, MIOD, PETROL, KREDA)[los.integers(5)])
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


def grodz():
    """Odcinek 1200 m grodzi pod dokami: między białymi wręgami jeden głęboki hangar małych jednostek, niżej maszynownia: rura wirnika w obręczach magnesów, chłodnice i rurociągi.
    Zero na krawędzi lądu, ściana schodzi 4,5 km, przód ku −Y."""
    B = Bufor(); los = np.random.default_rng(14); L = 600.0; P = lambda x0, x1, y0, y1, z0, z1, m: _pud(B, x0, x1, y0, y1, z0, z1, m)
    P(-L, L, -46, 60, -44, 10, BIEL); P(-L, L, -47.5, -46, -26, -23, CIEPLA); P(-L, L, -30, 200, 10, 16, BETON); P(-L, L, 0, 60, -4500, -700, GRAFIT)
    w = krzywa(np.array([(-L, -210, -60), (-L, -300, -420), (-L, -300, -1500), (-L, -190, -3000), (-L, 0, -4300)]), 26); t = np.gradient(w, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); U = np.tile([1.0, 0, 0], (26, 1)); B.ksztalt(w * .001, U, np.cross(t, U), np.array([(-58, -60), (58, -60), (58, 60), (38, 90), (-38, 90), (-58, 60)]) * .001, BIEL, (BIEL, BIEL)); B.rura((w + (0, -96, 0)) * .001, .005, ZLOTO, 5); P(-L - 60, -L + 60, -260, 20, -70, -10, BIEL)
    # hangar: głęboka wnęka z suwnicą pod stropem, lampy tylko przy stropie, na półce statki i cysterny
    x0, x1, z0, z1 = -500, 500, -520.0, -150.0; P(x0, x1, 230, 250, z0, z1, STAL); P(x0, x1, -60, 250, z1, z1 + 60, BIEL_C); P(x0, x1, -170, 250, z0 - 40, z0, BETON); P(x0, x1, -174, -170, z0 - 22, z0 - 18, CIEPLA); P(x0 - 30, x0, -60, 250, z0, z1 + 60, BIEL_C); P(x1, x1 + 30, -60, 250, z0, z1 + 60, BIEL_C); P(-L, L, 0, 60, z1 + 60, -44, GRAFIT); P(-L, L, 0, 60, -700, z0 - 40, GRAFIT)
    for x in range(-430, 431, 86): P(x - 5, x + 5, -30, 220, z1 - 12, z1, STAL); P(x - 14, x + 14, 40, 46, z1 - 14, z1 - 11, ROBOCZA); P(x - 9, x + 9, 214, 230, z0, z1, GRAFIT); P(x + 30, x + 56, 222, 230, z0 + 20, z0 + 20 + 90 * los.random() + 40, GRANAT)
    for y in (-20, 150): P(x0, x1, y - 6, y + 6, z1 - 24, z1 - 12, ZOLTY)
    wx = -140.0; P(wx - 20, wx + 20, -26, 156, z1 - 44, z1 - 24, ZOLTY); _bel(B, (wx, 60, z1 - 44), (wx, 60, z0 + 150), 3, STAL); P(wx - 26, wx + 26, 40, 80, z0 + 122, z0 + 150, CEGLA)
    for i in range(4): x = 250 + i * 58; P(x - 24, x + 24, 120, 200, z0, z0 + 28 * (1 + i % 2), (KREDA, MIOD, PETROL, CEGLA)[i])
    # maszynownia: rura wirnika biegnie przez całą grodź, co 300 m obręcz magnesów
    _bel(B, (-L, -130, -1120), (L, -130, -1120), 210, STAL, 20); _bel(B, (-L, -130, -1120), (L, -130, -1120), 222, STAL, 3)
    for x in (-420, -120, 180, 480):
        k = np.linspace(0, 2 * PI, 33); B.toczenie((x * .001, -.130, -1.120), (1, 0, 0), np.array([(118, -46), (172, -40), (178, 0), (172, 40), (118, 46)]) * .001, [BIEL, BIEL, BIEL, BIEL], 32); B.rura(np.column_stack([np.full(33, float(x)), -130 + np.cos(k) * 181, -1120 + np.sin(k) * 181]) * .001, .0045, TURKUS, 4); P(x - 30, x + 30, -110, 0, -1330, -1250, GRAFIT); P(x - 22, x + 22, -90, 0, -980, -900, MIOD)
    for i in range(12): x = -520 + i * 92; P(x - 34, x + 34, -70, 0, -2080, -1560, GRANAT); [P(x - 34 + d * 13.6, x - 31 + d * 13.6, -84, -70, -2060, -1580, STAL) for d in range(6)]
    P(-L, L, -96, 0, -1560, -1530, BIEL_C); P(-L, L, -96, 0, -2110, -2080, BIEL_C); P(-L, L, -98, -96, -1546, -1543, CIEPLA)
    for z, r, m in ((-760, 34, MIEDZ_), (-815, 26, STAL), (-2240, 46, STAL), (-2330, 34, MIEDZ_), (-2410, 28, GRAFIT)): _bel(B, (-L, -70, z), (L, -70, z), r, m, 10)
    for d in (-300, 60, 390): _bel(B, (d, -50, -4400), (d, -50, -2400), 26, STAL, 8)
    P(330, 470, -120, 0, -2700, -2600, BIEL); P(336, 464, -122, -118, -2680, -2650, BRAMA); return B      # jedna sterownia


PIRSY = {'mw-grodz': grodz, 'mw-pirs-przeladunek': _poklad(475.0), 'mw-pirs-okrety': _poklad(550.0), 'mw-pirs-dworzec': dworzec, 'mw-pirs-glowka': glowka, 'mw-d-suwnica': suwnica, 'mw-d-zuraw': zuraw, 'mw-d-ramie': ramie, 'mw-d-most': most, 'mw-d-plyty': plyty, 'mw-d-kule': kule,
         'mw-d-stanowisko': stanowisko, 'mw-d-ciezarowki': ciezarowki, 'mw-d-pociag': sklad_kolejowy}
