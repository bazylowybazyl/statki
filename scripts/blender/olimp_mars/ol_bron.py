"""Uzbrojenie. Osiem czterolufowych wież Valkyrie w dwóch kaskadach, podwójne Valkyrie na barkach i gondolach, lasery Phobos, Flaki, lasery
obrony punktowej i kasety Hydry. Podwójne wieże mają kształt z obecnych okrętów Marsa (`mars/artyleria.py`), czterolufowa jest nowa.

Każde stanowisko to podstawa (zostaje w kadłubie) i osobna wieża z początkiem i osią Z w osi obrotu, tak jak czyta je eksport do gry.
Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło pod bronią drobiazgów."""
import math

import numpy as np
from mathutils import Matrix

import uzbrojenie as U
import warsztat as W
from ol_blotnik import KASETONY, KAS_V, TAFLA, TARASY, WR, WREGI, WREGI_RUFY, bark, gora, taras, wew
from ol_dno import dol, spod
from ol_gondole import S as GON
from ol_linie import KAN, KANAL, KIL, przy
from ol_warsztat import DOL, lampki, rama_na, wstaw, z_floty, zaluzja

W.ZAJETE.clear()
SK = 1550 / (2660 - 210.4)                                   # skala generatora floty: ta sama wielkość wież co na okręcie klasy Capital
R4, R2, RF, RP = 92.0, 44 * SK, 37 * SK, 18 * SK             # promienie wieńców: czterolufowa, podwójna, Phobos, Flak
LUFA4 = 270.0                                                # długość luf czterolufowej wieży

# (powierzchnia, u, v) lewej burty; prawa jest odbiciem. Na kadłubie u to x, na gondoli odcinek od wlotu (0) do rufy (1).
VALKYRIE = [(bark, x, .50) for x in (2080, 1748, 1545, 1282, 1078, 822, 618, 362, 158, -105, -408)] + [(GON[1], u, .50) for u in (.17, .53, .84)]
VALKYRIE_R = [(gora, -1890, .42)]                            # na rufie, lufami do tyłu
VALKYRIE_D = [(dol, x, .42) for x in (1650, 1180, 720, 260, -330)] + [(GON[4], .52, .5)]
PHOBOS = [(gora, 2300, .52), (gora, 2030, .52), (gora, 1500, .88), (gora, 1040, .88), (gora, 580, .88), (gora, 120, .88), (gora, -330, .52), (gora, -1650, .42),
          (wew, 1990, .5), (GON[2], .12, .5), (GON[2], .48, .5), (GON[2], .80, .5), (GON[0], .66, .45)]
PHOBOS_D = [(dol, 2060, .45), (dol, 860, .75), (dol, 400, .75), (dol, -100, .75), (spod, -900, .5), (GON[4], .22, .5), (GON[4], .80, .5)]
FLAK = [(gora, 2430, .5), (bark, 1975, .45), (gora, 1330, .88), (gora, 870, .88), (gora, 405, .88), (gora, -60, .88), (bark, -650, .4), (gora, -1750, .22), (gora, -1770, .72),
        (GON[1], .33, .22), (GON[1], .70, .22)]
FLAK_D = [(dol, 1800, .45), (dol, 1300, .75), (spod, 700, .5), (dol, -560 + 90, .7), (GON[4], .38, .5), (GON[5], .70, .5)]
PD = [(gora, 2170, .28), (bark, 2260, .45)] + [(bark, x, .20) for x in (1645, 1180, 720, 260, -255)] + [(wew, x, .24) for x in (1500, 1040, 580, 120)] \
    + [(gora, -140, .30), (gora, -1610, .15), (GON[0], .28, .5), (GON[0], .88, .5), (GON[2], .37, .3), (GON[2], .64, .74)]
PD_D = [(dol, 2260, .45), (spod, 1530, .5), (dol, 760, .20), (spod, 270, .5), (spod, -400, .5), (spod, -1400, .5), (GON[5], .35, .5), (GON[4], .92, .5)]
_kas = [np.linspace(a - 45, b + 45, 6) for a, b in KASETONY]
HYDRA = [(gora, float(x), .5 * sum(KAS_V)) for t in _kas for x in t] + [(GON[0], u, .45) for u in (.42, .468, .516)]
KOMORA = (-196.0, 58.0)                                      # wieża na osi, na dachu komory strzałowej: x i wysokość nad brzegiem kanału
SPODNIE = ((1720.0, 8.0), (1290.0, 21.0), (860.0, 35.0))     # wieże pod stępką: x i wysokość cokołu, tylna strzela pod przednią


# Nazwy do eksportu: (początek nazwy obiektu, rodzaj broni w grze, promień wieńca). Obiekt „Podstawa • …” zostaje w kadłubie jako
# `czesc__bron-<rodzaj>-NNN`, wieżę o tej samej nazwie rysuje i obraca gra. Wyrzutnie i lufy w osi nie mają wieńca.
RODZAJE = [('Wielka Valkyrie', 'marsvalkyrie4', R4), ('Valkyrie', 'marsvalkyrie', R2), ('Phobos', 'marsphobos', RF), ('Flak', 'marsflak', RP), ('Laser PD', 'marspd', 9.6),
           ('Wyrzutnia Hydry', 'marsvls', 0), ('Wyrzutnia torped', 'marstorpedy', 0), ('Deimos lufa', 'deimos', 0), ('Superlaser wylot', 'marssuperlaser', 0)]


def _p(S, u, v):
    return S.p(np.array(float(u)), np.array(float(v)))


def sprawdz():
    """Żadne dwa stanowiska nie mogą na siebie nachodzić ani stać na wrędze."""
    G = [(np.array([x, *taras(x)]), 106, f'czterolufowa {x:.0f}') for x in TARASY]
    for n, L, r in (('Valkyrie', VALKYRIE + VALKYRIE_R, R2 * 1.3), ('Phobos', PHOBOS, RF * 1.3), ('Flak', FLAK, RP * 1.3), ('PD', PD, 12.5), ('Hydra', HYDRA, 30)):
        for S, u, v in L:
            G.append((_p(S, u, v), r, f'{n} {u:.2f}'))
            if S in (gora, bark, wew) and n != 'Hydra':
                for w in WREGI + WREGI_RUFY:
                    if abs(u - w) < WR + r and not (S is bark and w in WREGI_RUFY):
                        raise ValueError(f'{n} {u} stoi na wrędze {w}')
    D = []
    for n, L, r in (('Valkyrie', VALKYRIE_D, R2 * 1.3), ('Phobos', PHOBOS_D, RF * 1.3), ('Flak', FLAK_D, RP * 1.3), ('PD', PD_D, 12.5)):
        D += [(_p(S, u, v), r, f'{n} dolny {u:.2f}') for S, u, v in L]
    zle = [f'{p[2]} i {q[2]}' for L in (G, D) for i, p in enumerate(L) for q in L[:i] if np.linalg.norm(p[0] - q[0]) < p[1] + q[1] and not (p[2][:5] == q[2][:5] == 'Hydra')]
    if zle:
        raise ValueError('stanowiska nachodzą na siebie: ' + ', '.join(zle))


sprawdz()
DOL.clear()
W.ZAJETE += [(x_, taras(x_)[0], 190) for x_ in TARASY]
DOL += [(x_, 0.0, 130) for x_, _ in SPODNIE]
for gdzie, listy in ((W.ZAJETE, ((VALKYRIE + VALKYRIE_R, 50), (PHOBOS, 42), (FLAK, 26), (PD, 22), (HYDRA, 52))), (DOL, ((VALKYRIE_D, 50), (PHOBOS_D, 42), (FLAK_D, 26), (PD_D, 22)))):
    for L_, r_ in listy:
        gdzie += [(float(_p(*q_)[0]), abs(float(_p(*q_)[1])), r_) for q_ in L_]


# Nazwy do eksportu: (początek nazwy obiektu, rodzaj broni w grze, promień wieńca). Obiekt „Podstawa • …” zostaje w kadłubie jako
# `czesc__bron-<rodzaj>-NNN`, wieżę o tej samej nazwie rysuje i obraca gra. Wyrzutnie i lufy w osi nie mają wieńca.
RODZAJE = [('Wielka Valkyrie', 'marsvalkyrie4', R4), ('Valkyrie', 'marsvalkyrie', R2), ('Phobos', 'marsphobos', RF), ('Flak', 'marsflak', RP), ('Laser PD', 'marspd', 9.6),
           ('Wyrzutnia Hydry', 'marsvls', 0), ('Wyrzutnia torped', 'marstorpedy', 0), ('Deimos lufa', 'deimos', 0), ('Superlaser wylot', 'marssuperlaser', 0)]


def _p(S, u, v):
    return S.p(np.array(float(u)), np.array(float(v)))


def sprawdz():
    """Żadne dwa stanowiska nie mogą na siebie nachodzić ani stać na wrędze."""
    G = [(np.array([x, *taras(x)]), 106, f'czterolufowa {x:.0f}') for x in TARASY]
    for n, L, r in (('Valkyrie', VALKYRIE + VALKYRIE_R, R2 * 1.3), ('Phobos', PHOBOS, RF * 1.3), ('Flak', FLAK, RP * 1.3), ('PD', PD, 12.5), ('Hydra', HYDRA, 30)):
        for S, u, v in L:
            G.append((_p(S, u, v), r, f'{n} {u:.2f}'))
            if S in (gora, bark, wew) and n != 'Hydra':
                for w in WREGI + WREGI_RUFY:
                    if abs(u - w) < WR + r and not (S is bark and w in WREGI_RUFY):
                        raise ValueError(f'{n} {u} stoi na wrędze {w}')
    D = []
    for n, L, r in (('Valkyrie', VALKYRIE_D, R2 * 1.3), ('Phobos', PHOBOS_D, RF * 1.3), ('Flak', FLAK_D, RP * 1.3), ('PD', PD_D, 12.5)):
        D += [(_p(S, u, v), r, f'{n} dolny {u:.2f}') for S, u, v in L]
    zle = [f'{p[2]} i {q[2]}' for L in (G, D) for i, p in enumerate(L) for q in L[:i] if np.linalg.norm(p[0] - q[0]) < p[1] + q[1] and not (p[2][:5] == q[2][:5] == 'Hydra')]
    if zle:
        raise ValueError('stanowiska nachodzą na siebie: ' + ', '.join(zle))


sprawdz()
for x_ in TARASY:
    W.ZAJETE.append((x_, taras(x_)[0], 190))
for L_, r_ in ((VALKYRIE + VALKYRIE_R + VALKYRIE_D, 50), (PHOBOS + PHOBOS_D, 42), (FLAK + FLAK_D, 26), (PD + PD_D, 22), (HYDRA, 52)):
    for q_ in L_:
        W.ZAJETE.append((float(_p(*q_)[0]), abs(float(_p(*q_)[1])), r_))
W.ZAJETE += [(x_, 0.0, 130) for x_, _ in SPODNIE]


# ---------------------------------------------------------------- wieże
def lufa4(y, z, L=LUFA4):
    """Lufa działa szynowego: gruby płaszcz, cewki co odcinek i korona z ciemnym przewodem."""
    r = 9.0
    prof = [(0, r * 1.75), (52, r * 1.75), (56, r * 1.42), (118, r * 1.34), (120, r * 1.6), (134, r * 1.6), (136, r * 1.16), (180, r * 1.1), (182, r * 1.36), (194, r * 1.36), (196, r), (L - 30, r * .96), (L - 28, r * 1.3), (L, r * 1.3), (L, r * .72), (L - 40, r * .66)]
    W.obrot((58, y, z), (1, 0, 0), prof, 'stal', 24, False, zamknij=False)
    W.obrot((58 + L - 40, y, z), (1, 0, 0), [(0, 0), (.6, r * .68)], 'szew', 20, zamknij=False)
    for t in (62, 150):
        W.obrot((58 + t, y, z), (1, 0, 0), [(0, r * 1.36), (0, r * 1.5), (7, r * 1.5), (7, r * 1.36)], 'nikiel', 24, False, zamknij=False)
    W.pud(58 + 92, y, z + r * 1.2, z + r * 1.9, 46, 7, 'tytan', .7, 1.4)


def podstawa4():
    W.obrot((0, 0, -70), (0, 0, 1), [(0, R4 + 4), (62, R4 + 4), (70, R4), (74, R4), (74, R4 - 12)], 'pancerz', 72, False)
    W.obrot((0, 0, -3), (0, 0, 1), [(0, R4 + 4.6), (4, R4 + 4.6)], 'nikiel', 72, False, zamknij=False)
    for k in range(24 if W.POZIOM < 2 else 0):
        a = math.tau * k / 24
        with W.uklad(Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((R4 + 3, 0, -34))):
            W.pud(0, 0, -22, 26, 9, 11, 'ciemny', 1, 2)


def wieza4():
    """Czterolufowa Valkyrie: niski klin z pochylonym czołem, policzki po bokach, zamki z tyłu."""
    W.obrot((0, 0, 4), (0, 0, 1), [(0, R4 - 8), (6, R4 - 8)], 'tytan', 64, False)
    d = [(-112, -58), (-88, -84), (64, -84), (98, -52), (98, 52), (64, 84), (-88, 84), (-112, 58)]
    g = [(-106, -52), (-84, -76), (40, -74), (66, -46), (66, 46), (40, 74), (-84, 76), (-106, 52)]
    W.gran(d, 9, 26, 'ciemny', 1.4)
    W.gran(d, 26, 58, 'szary', 1.8, g)
    k = [(-98, -38), (-84, -52), (14, -50), (34, -34), (34, 34), (14, 50), (-84, 52), (-98, 38)]
    W.gran(k, 58, 68, 'pancerz', 1.6, [(x * .94 - 4, y * .90) for x, y in k])
    W.gran(W.prostokat(-44, 0, 78, 62, 12), 67, 72, 'jasny', 1.2)
    for s in (-1, 1):
        q = [(-96, 70), (54, 70), (74, 80), (60, 102), (-78, 102), (-96, 90)]
        q = [(x, y * s) for x, y in (q if s > 0 else q[::-1])]
        W.gran(q, 12, 48, 'pancerz', 1.6, [(x * .95 - 3, y * .955) for x, y in q])
        W.gran(W.prostokat(-20, s * 86, 84, 20, 6), 47, 52, 'jasny', 1)
        W.obrot((22, s * 101, 32), (0, s, 0), [(0, 17), (6, 17), (6, 12), (9, 11)], 'tytan', 28, False)
        lampki(rama_na(np.array([-44, s * 102, 28]), (1, 0, 0), (0, s, 0)), 4, 'led')
        zaluzja(Matrix.Translation((-50, s * 40 * .62, 71.4)), 40, 18, 4)
    W.gran(W.prostokat(74, 0, 34, 132, 8), 14, 46, 'grafit', 1.4, W.prostokat(68, 0, 24, 118, 8))
    for y in (-48, -17, 17, 48):
        lufa4(y, 31)
        W.pud(-113, y, 16, 46, 14, 20, 'stal', 1.2, 3)
        for h in (22, 30, 38):
            W.pud(-121, y, h, h + 3.4, 3, 14, 'tytan', .5)
    W.gran([(-20, -60), (10, -60), (10, -68), (-20, -68)], 58, 66, 'tytan', .8)
    W.gran([(-20, 68), (10, 68), (10, 60), (-20, 60)], 58, 66, 'tytan', .8)


def _z_floty():
    """Podwójne wieże z generatora floty: część stała (barbeta) i obracana osobno."""
    import artyleria as A
    w = {}
    for n, f, z in (('valkyrie', lambda: A._glowna((0, 0, 0), 'L'), 0), ('phobos', lambda: A._srodkowa((0, 0, 0)), 0), ('flak', lambda: A._obrona((0, 0, 0), 'L', 1), 0)):
        L = z_floty(f, SK, (0, 0, z), 5.2 if W.POZIOM else 2.0)
        w[n] = [q for q in L if q[0].startswith(('Barbeta', 'Podstawa'))], [q for q in L if not q[0].startswith(('Barbeta', 'Podstawa'))]
    return w


FLOTA = _z_floty() if __name__ != '__main__' else {}


def kolnierz(r, gl):
    def f():
        W.obrot((0, 0, -gl), (0, 0, 1), [(0, r * 1.30), (gl - 2, r * 1.26), (gl + 1.6, r * 1.14), (gl + 1.6, r * .9)], 'pancerz', 36, False)
        for k in range(8 if W.POZIOM < 2 else 0):
            a = math.tau * k / 8
            W.pud(math.cos(a) * r * 1.2, math.sin(a) * r * 1.2, -1, 2.6, 5, 5, 'nikiel', 0)
    return f


def podwojna(typ, r, gl=16):
    stala, ruchoma = FLOTA[typ]

    def baza():
        kolnierz(r, gl)()
        wstaw(stala)
    return baza, lambda: wstaw(ruchoma)


def laser_pd():
    """Mały laser obrony punktowej: kopuła na obrotowym jarzmie."""
    W.obrot((0, 0, 0), (0, 0, 1), [(0, 9.6), (3, 9.6), (4, 8.4)], 'ciemny', 28, False)
    for s in (-1, 1):
        W.pud(-.6, s * 7.4, 4, 17, 9.5, 3, 'pancerz', .7, 0, 0, .8)
    W.obrot((-8.5, 0, 12.5), (1, 0, 0), [(0, 2.6), (1.4, 5.0), (12.5, 5.4), (15, 4.0), (16.5, 4.0), (16.5, 2.6), (24, 2.2), (24, 1.2), (20, 1.0)], 'szary', 24, zamknij=False)
    W.obrot((12, 0, 12.5), (1, 0, 0), [(0, 0), (.4, 1.4)], 'led', 14, zamknij=False)
    W.pud(-3, 0, 17, 19.6, 9, 5, 'jasny', .5, 1)


def hydra():
    """Kaseta Hydry: osiem pokryw w pancernej ramie, zlicowanych z pokładem."""
    W.pud(0, 0, -5, 6, 54, 92, 'ciemny', 1.2, 6)
    if W.POZIOM > 1:
        for i in (-1, 1):
            W.kwadrat(i * 11.6, 0, 7.6, 19, 78, 'pancerz')
            W.kwadrat(i * 11.6, 0, 8.4, 8, 60, 'czerwien')
        return
    W.pud(0, 0, 5.6, 6.3, 47, 85, 'szew', 0, 4)
    for i in (-1, 1):
        for j in range(4):
            y = (j - 1.5) * 20.6
            W.pud(i * 11.6, y, 5.8, 10.6, 20.6, 18, 'szary', 1, 3)
            W.pud(i * 11.6, y, 10.2, 11.6, 9, 3, 'czerwien', .3)
            W.pud(i * 21.4, y, 5.8, 9.4, 2.4, 9, 'stal', .4)
    for s in (-1, 1):
        W.pud(0, s * 43.6, 5.6, 9.2, 40, 4.4, 'tytan', .7, 1.4)


# ---------------------------------------------------------------- rozstawienie
def cokol(h):
    """Ośmiokątny cokół czterolufowej wieży pod stępką i na dachu komory strzałowej."""
    W.gran(W.prostokat(-6, 0, 250, 214, 58), -30, h, 'pancerz', 2.4, W.prostokat(-6, 0, 236, 204, 54))
    W.gran(W.prostokat(-6, 0, 218, 188, 50), h - 1, h + 4, 'jasny', 1.4)
    if W.POZIOM < 2:
        for u in (-104, 92):
            for v in (-1, 1):
                W.pud(u, v * 62, h + 3.6, h + 7, 22, 30, 'szary', .9, 5)


def zbuduj():
    v2, ph, fl = podwojna('valkyrie', R2, 20), podwojna('phobos', RF, 18), podwojna('flak', RP, 12)
    tyl = Matrix.Rotation(math.pi, 4, 'Z')

    def rzad(nazwa, L, czesci, h, pion, obrot=None):
        for i, (S, u, v) in enumerate(L):
            M = U.gniazdo(S, u, v, pion, h, .5)
            U.postaw(f'{nazwa} {i + 1}', M @ obrot if obrot else M, *czesci)

    def strona():
        for i, x in enumerate(TARASY):
            y, z = taras(x)
            U.postaw(f'Wielka Valkyrie {i + 1}', Matrix.Translation((x, y, z + 22)), podstawa4, wieza4)
        rzad('Valkyrie', VALKYRIE, v2, 13, .0)
        rzad('Valkyrie rufowa', VALKYRIE_R, v2, 22, .5, tyl)
        for L, n, czesci, pion in ((PHOBOS, 'Phobos', ph, .35), (FLAK, 'Flak', fl, .35), (PD, 'Laser PD', (kolnierz(9.6, 10), laser_pd), .35)):
            for i, (S, u, v) in enumerate(L):                # na grubej tafli grzbietu stoją wyżej niż na barku
                h = TAFLA + 5 if S is gora and v < .74 else 9
                U.postaw(f'{n} {i + 1}', U.gniazdo(S, u, v, pion, h, .5), *czesci)
        rzad('Valkyrie dolna', VALKYRIE_D, v2, 9, .45)
        rzad('Phobos dolny', PHOBOS_D, ph, 7, .6)
        rzad('Flak dolny', FLAK_D, fl, 7, .6)
        rzad('Laser PD dolny', PD_D, (kolnierz(9.6, 10), laser_pd), 7, .6)
        for i, (S, u, v) in enumerate(HYDRA if W.POZIOM < 3 else ()):
            M = S.macierz(np.array(float(u)), np.array(float(v)), TAFLA + 5 if S is gora else 10)
            W.nowa('Broń', f'Wyrzutnia Hydry {i + 1}', M)
            with W.uklad(M):
                hydra()
    W.obie(strona)
    with W.srodek():
        x, h = KOMORA
        M = Matrix.Translation((x, 0, float(przy(KAN, KANAL[0] - 200)[2]) + h))
        W.nowa('Kadłub', 'Cokół wieży na osi')
        with W.uklad(M):
            cokol(10)
        U.postaw('Wielka Valkyrie na osi', M @ Matrix.Translation((0, 0, 34)), podstawa4, wieza4)
        for i, (x, h) in enumerate(SPODNIE):
            M = Matrix.Translation((x, 0, float(przy(KIL, x)[2]))) @ Matrix.Rotation(math.pi, 4, 'X')
            W.nowa('Kadłub', f'Cokół wieży spodniej {i + 1}')
            with W.uklad(M):
                cokol(h)
            U.postaw(f'Wielka Valkyrie spodnia {i + 1}', M @ Matrix.Translation((0, 0, h + 22)), podstawa4, wieza4)
