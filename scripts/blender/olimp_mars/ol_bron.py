"""Uzbrojenie. Dwanaście czterolufowych wież Valkyrie w studniach pokładu, podwójne Valkyrie rzędem na barkach i gondolach, lasery Phobos, Flaki,
lasery obrony punktowej i kasety Hydry. Podwójne wieże mają kształt z obecnych okrętów Marsa (`mars/artyleria.py`), czterolufowa jest nowa.

Użytkownik 2026-12-27: „wiezyczki i ich podstawy za bradzo wystaja, za bardzo sie wyrozniaja”. Dlatego czterolufowa jest niskim klinem w farbie
kadłuba, a drobna broń stoi w równych rzędach na krawędziach bloków, z niskim kołnierzem. Środek pokładów zostaje gładki.

Każde stanowisko to podstawa (zostaje w kadłubie) i osobna wieża z początkiem i osią Z w osi obrotu, tak jak czyta je eksport do gry.
Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło pod bronią drobiazgów."""
import math

import numpy as np
from mathutils import Matrix

import uzbrojenie as U
import warsztat as W
from ol_blotnik import KASETONY, KAS_V, TAFLA, TAFLA_D, WR, WREGI, WREGI_RUFY, bark, gora, studnia, wew, z_pokladu
from ol_dno import dol, spod
from ol_gondole import S as GON
from ol_linie import BARK, KIL, NOS, OBL, RAMPA, SCIECIE_, SK4, WIEZE4, WIEZE4_D, przy
from ol_warsztat import DOL, lampki, rama_na, wstaw, z_floty, zaluzja

W.ZAJETE.clear()
SK = 1550 / (2660 - 210.4)                                   # skala generatora floty: ta sama wielkość wież co na okręcie klasy Capital
R4, R2, RF, RP = 92.0, 44 * SK, 37 * SK, 18 * SK             # promienie wieńców: czterolufowa, podwójna, Phobos, Flak
LUFA4, LUFA4_Z = 270.0, 21.0                                 # długość luf czterolufowej wieży i wysokość ich osi
WYS4 = 12.0                                                  # początek czterolufowej wieży nad pokładem; kołnierz studni ma 23

# (powierzchnia, u, v) lewej burty; prawa jest odbiciem. Na kadłubie u to x, na gondoli odcinek od wlotu (0) do rufy (1).
VALKYRIE = [(bark, x, .46) for x in (60, 282, 504, 726, 948, 1160, 1450, 1770, 1950, 2130, 2310)] + [(GON[1], u, .50) for u in (.17, .53, .84)]
VALKYRIE_R = [(gora, -1890, .42)]                            # na rufie, lufami do tyłu
VALKYRIE_D = [(dol, x, .46) for x in (1950, 1450, 1040, 560, 80)] + [(GON[4], .52, .5)]
PHOBOS = [(gora, x, v) for x in (1424, 1510, 1596) for v in (.20, .56)] + [(gora, -275, .30), (gora, -275, .66), (gora, -1650, .42),
          (GON[2], .12, .5), (GON[2], .48, .5), (GON[2], .80, .5), (GON[0], .66, .45)]
PHOBOS_D = [(dol, x, .46) for x in (2200, 1320, 800, 320, -275)] + [(GON[4], .22, .5), (GON[4], .80, .5)]
FLAK = [(gora, x, .955) for x in (590, 770, 950, 1130)] + [(gora, 1716, .90), (gora, 2366, .90), (gora, 2496, .5), (gora, -1750, .22), (gora, -1770, .72),
        (GON[1], .33, .22), (GON[1], .70, .22)]
FLAK_D = [(spod, x, .10) for x in (1100, 800, 320)] + [(dol, 1760, .46), (GON[4], .38, .5), (GON[5], .70, .5)]
PD = [(wew, x, .5) for x in (100, 295, 625, 955, 1190, 1760, 2040, 2320)] + [(gora, x, .955) for x in (680, 860, 1040)] \
    + [(gora, -1610, .15), (bark, -650, .4), (GON[0], .28, .5), (GON[0], .88, .5), (GON[2], .37, .3), (GON[2], .64, .74)]
PD_D = [(dol, 2060, .46), (spod, 1850, .5), (spod, 1450, .5), (spod, 960, .80), (spod, 160, .80), (spod, -1400, .5), (GON[5], .35, .5), (GON[4], .92, .5)]
_kas = [np.linspace(a - 45, b + 45, 6) for a, b in KASETONY]
HYDRA = [(gora, float(x), .5 * sum(KAS_V)) for t in _kas for x in t] + [(GON[0], u, .45) for u in (.42, .468, .516)]


# Nazwy do eksportu: (początek nazwy obiektu, rodzaj broni w grze, promień wieńca). Obiekt „Podstawa • …” zostaje w kadłubie jako
# `czesc__bron-<rodzaj>-NNN`, wieżę o tej samej nazwie rysuje i obraca gra. Wyrzutnie i lufy w osi nie mają wieńca.
RODZAJE = [('Wielka Valkyrie', 'marsvalkyrie4', R4 * SK4), ('Valkyrie', 'marsvalkyrie', R2), ('Phobos', 'marsphobos', RF), ('Flak', 'marsflak', RP), ('Laser PD', 'marspd', 9.6),
           ('Wyrzutnia Hydry', 'marsvls', 0), ('Wyrzutnia torped', 'marstorpedy', 0), ('Deimos lufa', 'deimos', 0), ('Superlaser wylot', 'marssuperlaser', 0)]


def _p(S, u, v):
    return S.p(np.array(float(u)), np.array(float(v)))


def z_spodu(x, y):
    """Wysokość dna między obłem a kilem w punkcie (x, |y|)."""
    k, o = przy(KIL, x), przy(OBL, x)
    return float(np.interp(abs(y), [k[1], o[1]], [k[2], o[2]]))


# Wysokość broni nad pancerzem razem z kołnierzem; na taflach pokładu dział kołnierz stoi wyżej (`wys` w `zbuduj`).
WYSOK = {'Valkyrie': 56, 'Phobos': 48, 'Flak': 40, 'PD': 29, 'Hydra': 14}
na_tafli = lambda S, u: S is gora and (SCIECIE_ < u < BARK or RAMPA < u < NOS)


def sprawdz():
    """Żadne dwa stanowiska nie mogą na siebie nachodzić ani stać na okuciu, a w kole obrotu wielkich luf nic nie sięga tak wysoko jak one."""
    def spis(listy, wielkie, z, kier):
        w = [(np.array([x, y, z(x, y)]), 128 * SK4, f'czterolufowa {x:.0f}', kier * z(x, y) + WYS4 + SK4 * 42) for x, y in wielkie]
        for n, L, r in listy:
            for S, u, v in L:
                q = _p(S, u, v)
                w.append((q, r, f'{n} {u:.2f}', kier * float(q[2]) + WYSOK[n] + (TAFLA_D - 6 if na_tafli(S, u) else 0)))
                if S in (gora, bark, wew) and n != 'Hydra':
                    for x in WREGI + WREGI_RUFY:
                        if abs(u - x) < WR + r and not (S is bark and x in WREGI_RUFY):
                            raise ValueError(f'{n} {u} stoi na okuciu {x}')
        return w
    G = spis((('Valkyrie', VALKYRIE + VALKYRIE_R, R2 * 1.3), ('Phobos', PHOBOS, RF * 1.3), ('Flak', FLAK, RP * 1.3), ('PD', PD, 12.5), ('Hydra', HYDRA, 30)), WIEZE4, z_pokladu, 1)
    D = spis((('Valkyrie', VALKYRIE_D, R2 * 1.3), ('Phobos', PHOBOS_D, RF * 1.3), ('Flak', FLAK_D, RP * 1.3), ('PD', PD_D, 12.5)), WIEZE4_D, z_spodu, -1)
    zle = [f'{p[2]} i {q[2]}' for L in (G, D) for i, p in enumerate(L) for q in L[:i] if np.linalg.norm(p[0] - q[0]) < p[1] + q[1] and not (p[2][:5] == q[2][:5] == 'Hydra')]
    if zle:
        raise ValueError('stanowiska nachodzą na siebie: ' + ', '.join(zle))
    zasieg = SK4 * (58 + LUFA4)
    for L, kier in ((G, 1), (D, -1)):
        for p in L:
            if not p[2].startswith('czterolufowa'):
                continue
            lufy = kier * float(p[0][2]) + WYS4 + SK4 * (LUFA4_Z - 13)          # spód luf leżących poziomo
            for q in L:
                r = np.linalg.norm((p[0] - q[0])[:2]) - (119 * SK4 if q[2].startswith('czterolufowa') else q[1])
                if q is not p and r < zasieg and q[3] > lufy:
                    raise ValueError(f'{q[2]} stoi w kole obrotu luf: {p[2]} ({r:.0f} j.)')


sprawdz()
DOL.clear()
W.ZAJETE += [(x_, y_, 150 * SK4) for x_, y_ in WIEZE4]
DOL += [(x_, y_, 150 * SK4) for x_, y_ in WIEZE4_D]
for gdzie, listy in ((W.ZAJETE, ((VALKYRIE + VALKYRIE_R, 50), (PHOBOS, 42), (FLAK, 26), (PD, 22), (HYDRA, 52))), (DOL, ((VALKYRIE_D, 50), (PHOBOS_D, 42), (FLAK_D, 26), (PD_D, 22)))):
    for L_, r_ in listy:
        gdzie += [(float(_p(*q_)[0]), abs(float(_p(*q_)[1])), r_) for q_ in L_]
# Dach omija też stanowiska spodnie: osprzęt obu stron układa ten sam spis miejsc.
for L_, r_ in ((VALKYRIE_D, 50), (PHOBOS_D, 42), (FLAK_D, 26), (PD_D, 22)):
    for q_ in L_:
        W.ZAJETE.append((float(_p(*q_)[0]), abs(float(_p(*q_)[1])), r_))


# ---------------------------------------------------------------- wieże
def lufa4(y, z, L=LUFA4):
    """Lufa działa szynowego: smukły płaszcz, trzy cewki i ciemny przewód."""
    r = 8.4
    prof = [(0, r * 1.5), (46, r * 1.5), (52, r * 1.16), (104, r * 1.12), (106, r * 1.4), (122, r * 1.4), (124, r * 1.04), (176, r), (178, r * 1.26), (192, r * 1.26), (194, r * .94), (L - 26, r * .9), (L - 24, r * 1.14), (L, r * 1.14), (L, r * .66)]
    W.obrot((58, y, z), (1, 0, 0), prof, 'stal', 20, False, zamknij=False)
    W.obrot((58 + L - 34, y, z), (1, 0, 0), [(0, 0), (.6, r * .7)], 'szew', 16, zamknij=False)
    W.obrot((58 + 48, y, z), (1, 0, 0), [(0, r * 1.2), (0, r * 1.32), (5, r * 1.32), (5, r * 1.2)], 'tytan', 20, False, zamknij=False)


def podstawa4():
    W.obrot((0, 0, -16), (0, 0, 1), [(0, R4 + 6), (14, R4 + 6), (17, R4 + 2), (17, R4 - 14)], 'ciemny', 60, False)
    for k in range(16 if W.POZIOM < 2 else 0):
        with W.uklad(Matrix.Rotation(math.tau * k / 16, 4, 'Z') @ Matrix.Translation((R4 + 3, 0, -4))):
            W.pud(0, 0, -4, 3.4, 8, 10, 'stal', .8, 2)


def wieza4():
    """Czterolufowa Valkyrie: niski klin w farbie kadłuba. Czoło opada pod lufy, dach jest wąski, nic nie sterczy ponad niego."""
    W.obrot((0, 0, 1), (0, 0, 1), [(0, R4 - 6), (5, R4 - 6)], 'ciemny', 56, False)
    d = [(-106, -54), (-84, -84), (60, -80), (100, -56), (100, 56), (60, 80), (-84, 84), (-106, 54)]
    s_ = [(-104, -53), (-82, -82), (58, -78), (92, -55), (92, 55), (58, 78), (-82, 82), (-104, 53)]
    g = [(-90, -40), (-70, -60), (-6, -56), (18, -42), (18, 42), (-6, 56), (-70, 60), (-90, 40)]
    W.gran(d, 6, 13, 'pancerz', 1.2, s_)
    W.gran(s_, 13, 39, 'szary', 1.8, g)
    # czoło: ciemna szczelina na lufy z pancernym nadprożem
    W.gran(W.prostokat(76, 0, 44, 122, 7), 11, 31, 'grafit', 1.2, W.prostokat(66, 0, 30, 114, 7))
    W.gran([(34, -62), (74, -60), (74, 60), (34, 62)], 27, 34.5, 'szary', 1.4, [(30, -56), (54, -54), (54, 54), (30, 56)])
    if W.POZIOM < 2:
        W.gran(W.prostokat(-44, 0, 66, 58, 12), 38.6, 42.4, 'pancerz', 1.2)
        W.pud(-46, 0, 42, 43.4, 34, 26, 'szary_j', .6, 5)
        for s in (-1, 1):
            zaluzja(Matrix.Translation((-58, s * 45, 38.8)), 30, 14, 4)
            W.pud(-108, s * 30, 12, 27, 9, 30, 'pancerz', 1.2, 3)
            W.pud(8, s * 70, 13, 21, 44, 6, 'ciemny', .8, 2)
            lampki(rama_na(np.array([-30, s * 76.5, 20]), (1, 0, 0), (0, s, .55)), 3, 'led')
    for y in (-45, -15, 15, 45):
        lufa4(y, LUFA4_Z)


def w_skali(f):
    """Część wieży w wielkości, w której stoi na okręcie (`SK4`); model do gry powstaje w pełnej."""
    def g():
        with W.uklad(Matrix.Scale(SK4, 4)):
            f()
    return g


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
def zbuduj():
    v2, ph, fl = podwojna('valkyrie', R2, 20), podwojna('phobos', RF, 18), podwojna('flak', RP, 12)
    tyl = Matrix.Rotation(math.pi, 4, 'Z')

    def wys(S, u, v):
        """Wysokość kołnierza nad powierzchnią: na grubych taflach stoi na ich wierzchu."""
        if S is not gora:
            return 9
        if SCIECIE_ < u < BARK or RAMPA < u < NOS:
            return TAFLA_D + 3
        return TAFLA + 5 if u < -600 and v < .74 else 10

    def rzad(nazwa, L, czesci, h, pion, obrot=None):
        for i, (S, u, v) in enumerate(L):
            M = U.gniazdo(S, u, v, pion, h, .5)
            U.postaw(f'{nazwa} {i + 1}', M @ obrot if obrot else M, *czesci)

    def strona():
        for i, (x, y) in enumerate(WIEZE4):
            U.postaw(f'Wielka Valkyrie {i + 1}', Matrix.Translation((x, y, z_pokladu(x, y) + WYS4)), w_skali(podstawa4), w_skali(wieza4))
        for i, (x, y) in enumerate(WIEZE4_D):
            M = Matrix.Translation((x, y, z_spodu(x, y))) @ Matrix.Rotation(math.pi, 4, 'X')
            with W.uklad(M):
                studnia(f'Studnia wieży dolnej {i + 1}', x, y)
            U.postaw(f'Wielka Valkyrie spodnia {i + 1}', M @ Matrix.Translation((0, 0, WYS4)), w_skali(podstawa4), w_skali(wieza4))
        rzad('Valkyrie', VALKYRIE, v2, 13, .0)
        rzad('Valkyrie rufowa', VALKYRIE_R, v2, 22, .5, tyl)
        for L, n, czesci, pion in ((PHOBOS, 'Phobos', ph, .35), (FLAK, 'Flak', fl, .35), (PD, 'Laser PD', (kolnierz(9.6, 10), laser_pd), .35)):
            for i, (S, u, v) in enumerate(L):                # na grubej tafli grzbietu stoją wyżej niż na barku
                h = wys(S, u, v)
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
