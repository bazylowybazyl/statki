# -*- coding: utf-8 -*-
"""UCZELNIA miasta Terra Nova (budowla osobna, działka 156 × 104 m, `tn-bo-uczelnia`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/uczelnia.py -- <katalog oddania>

Trzy znaki nauki, czytelne z góry. Gmach główny to biret na okrągłym, szklanym budynku: złoty otok, granatowa czapka, kwadratowa płyta
z paneli słonecznych, guzik i sznur z chwostem, który kołysze się na wietrze. Biblioteka to rząd książek na białej półce, ostatnia się opiera.
Nad laboratoriami obraca się atom, elektrony biegną po trzech orbitach. Przed gmachem trawniki kampusu, wirująca nić DNA w sadzawce
i amfiteatr pod gołym niebem. Trzy miejsca na wydziały: `M_modul_medycyna`, `M_modul_inzynieria`, `M_modul_akademik`.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix  # noqa: E402
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import POZIOM, RAD, Ksztalt, V, obrot_osi  # noqa: E402
import tn_elementy as E  # noqa: E402
import tn_zielen  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402
from tn_roboty import czlowiek  # noqa: E402
if POZIOM < 0:
    import tn_detal as D
    from tn_blisko import wygladz

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('25', 'uczelnia', 'Uczelnia', (156.0, 104.0), 45.0, (20000, 4000))
KY, RD, ZK, ZH = 18.0, 21.0, 1.8, 7.8                       # gmach główny: środek, promień, poziom i wierzch holu
PB = 23.0                                                   # połowa boku płyty biretu
WJAZD = (-8.0, 8.0)
SX, SY, SR = 0.0, -30.0, 5.4                                # sadzawka z nicią DNA
AX, AY = -47.0, -31.0                                       # amfiteatr
LX0, LX1, LY0, LY1, LH = 32.0, 73.0, 6.0, 30.0, 10.0        # laboratoria
ATOM = (52.5, 18.0, 25.0)
C = T(0, KY)
los = lambda k: math.fmod(abs(math.sin((k + 0.19) * 73.31) * 43758.5453), 1.0)
bieg = lambda r, a, z, x=0.0, y=KY: V(x + r * math.cos(a * RAD), y + r * math.sin(a * RAD), z)


def kula(S, r, m, k, w):
    """Kula z k południków i w równoleżników w układzie S.M."""
    S.toczona([(0, -r)] + [(r * math.cos(t * RAD), r * math.sin(t * RAD)) for t in (-90 + 180 * i / w for i in range(1, w))] + [(0, r)], k, m)


# ------------------------------------------------------------------------------------------------ gmach główny
PIETRA = [(ZH + 1.6 + 3.3 * k, ZH + 4.0 + 3.3 * k) for k in range(5)]      # pasy okien
ZW = PIETRA[-1][1] + 0.9                                    # wierzch ścian, tu siada czapka
ZD = ZW + 5.0                                               # spód płyty
ZT = ZD + 1.3                                               # wierzch płyty
PRZES = 4.5                                                 # żebra przesunięte o pół pola: środek frontu to okno, nie słup
ATRIUM = (256.5, 283.5, ZH + 1.3, ZW - 0.35)                # szklany pas nad wejściem: kąty i wysokości
CZAPKA = [(RD + 0.75, ZW + 1.15), (RD + 0.55, ZW + 1.5), (RD - 0.15, ZW + 2.6), (RD - 1.5, ZW + 3.7), (RD - 3.1, ZW + 4.55), (RD - 3.8, ZD)]


def biret(S, lod):
    """Budynek jest głową, biret siedzi na nim jak dach: złoty otok, granatowa czapka zwężająca się ku płycie i płyta o fazowanej krawędzi."""
    n = 20 if lod else 40
    S.M = C
    # podium, bęben z obejściem nad holem, piętra
    S.toczona([(26.0, ZP), (26.0, ZK - 0.3), (25.7, ZK), (RD - 1.0, ZK)], n, 'lakier', maty=['okladzina-2', 'lakier', 'nawierzchnia'])
    a0, a1, za, zb = ATRIUM
    m = 17 if lod else 37                                   # pola okien poza atrium; ściana ma ten sam podział, inaczej przebija ramy
    for p, q, ile in ((a1, a0 + 360, m), (a0, a1, 1 if lod else 3)):
        if lod:
            S.toczona([(RD, ZH), (RD, ZW)], ile, 'lakier', a0=p, a1=q)
        else:
            S.toczona([(RD, ZH), (RD + 0.9, ZH + 0.15), (RD + 0.9, ZH + 0.6), (RD + 0.6, ZH + 0.85), (RD, ZH + 0.9), (RD, ZW)], ile, 'lakier', maty=['okladzina-2', 'zloto', 'lakier', 'lakier', 'lakier'], a0=p, a1=q)
    S.M = None
    for z0, z1 in PIETRA:
        if not lod:
            S.M = C
            S.toczona([(RD + 0.05, z0 - 0.18), (RD + 0.05, z1 + 0.18)], m, 'rama', gl=False, a0=a1, a1=a0 + 360)
            S.M = None
        E.tafle_kolo(S, RD + 0.13, z0, z1, m, 'okno', C, luz=0.0 if lod else 0.05, a0=a1, a1=a0 + 360)
    atrium(S, lod)
    for k in range(n):                                      # białe żebra od obejścia po otok
        a = 360 * k / n + PRZES if not lod else a1 + (a0 + 360 - a1) * k / m
        if a0 + 1 < a < a1 - 1 or lod and k > m:
            continue
        if lod:
            S.f([bieg(RD + 0.8, a - 0.9, ZH), bieg(RD + 0.8, a + 0.9, ZH), bieg(RD + 0.8, a + 0.9, ZW), bieg(RD + 0.8, a - 0.9, ZW)], 'lakier')
        else:
            S.M = C @ Rz(a)
            S.skrzynka(RD - 0.1, RD + 0.7, -0.24, 0.24, ZH + 0.7, ZW + 0.1, 'lakier', gora='brak', boki=dict(W=None))
    # otok i czapka
    S.M = C
    S.toczona([(RD - 0.1, ZW - 0.05), (RD + 0.95, ZW + 0.2), (RD + 0.95, ZW + 0.42), (RD + 0.95, ZW + 1.0), CZAPKA[0]], n, 'zloto-ciche', maty=['lakier', 'zloto', 'zloto-ciche', 'zloto-ciche'])
    S.toczona(CZAPKA[::2] if lod else CZAPKA, n, 'dywan-granat')
    if not lod:
        S.toczona([(RD - 3.75, ZD - 0.05), (RD - 3.2, ZD - 0.05)], n, 'lampa-cicha', gl=False)      # światło w podniebieniu, na czapkę
    if S.poziom < 0:                                        # szwy klinów czapki i guziki na otoku
        L = wygladz(CZAPKA)[0]
        for k in range(16):
            c, s = math.cos((22.5 * k + PRZES) * RAD), math.sin((22.5 * k + PRZES) * RAD)
            S.rura([(r * c, r * s, z) for r, z in L], 0.07, mat='dywan-granat', mn=8)
        for k in range(40):
            with D.uklad(S, (*(RD + 0.95) * V(math.cos((9 * k) * RAD), math.sin((9 * k) * RAD), 0).xy, ZW + 0.71), os=(math.cos(9 * k * RAD), math.sin(9 * k * RAD), 0)):
                S.obrot(0, 0, [(0.17, -0.01), (0.15, 0.05), (0.09, 0.1), (0, 0.12)], 12, 'zloto-ciche', b=0, kat=60, dokladnie=True)
    plyta(S, lod)
    sznur(S, lod)
    # schody i wejście
    y0, y1 = KY - 29.6, KY - 23.6
    if lod:
        S.loft([[V(-9, y0, ZP), V(9, y0, ZP)], [V(-9, y1 - 0.6, ZK + 0.02), V(9, y1 - 0.6, ZK + 0.02)]], 'okladzina-2', zamk=False)
        E.tafle_kolo(S, RD - 0.2, ZK, ZH, 16, 'szklo-hali', C, luz=0.0)
        E.portal(S, B, 1, T(0, KY - RD - 1.6), glebia=2.2, w=3.3, zg=5.4, z=ZK)
        return
    for i in range(5):
        S.skrzynka(-9.0, 9.0, y0 + i * 1.05, y1, ZP + i * 0.3, ZP + (i + 1) * 0.3 - 0.02, 'okladzina-2', gora='nawierzchnia', boki=dict(N=None, E=None, W=None))
    for x in (-9.5, 9.5):
        S.loft([[V(x - 0.5, y, ZP), V(x + 0.5, y, ZP), V(x + 0.5, y, z), V(x - 0.5, y, z)] for y, z in ((y0 - 0.4, 1.0), (y1 + 0.2, ZK + 0.8))][::-1], 'lakier', gl=False, kap1='zloto', kap0='lakier')
    E.portal(S, B, 0, T(0, KY - RD - 1.6), glebia=2.2, w=3.3, zg=5.4, z=ZK)
    if S.poziom < 0:
        for x in (-4.0, 4.0):
            D.balustrada(S, [(x, y0 - 0.1, ZP), (x, y0 + 0.2, ZP), (x, y0 + 5.0, ZK), (x, y0 + 5.6, ZK)], 0.95, 'metal', co=1.4, cokol=False)
    hol(S)


def atrium(S, lod):
    """Szklany pas nad wejściem na wszystkie piętra: trzy kolumny tafli w grafitowej kracie i złota rama."""
    a0, a1, za, zb = ATRIUM
    if lod:
        E.tafle_kolo(S, RD + 0.2, za, zb, 1, 'szklo-hali', C, luz=0.0, a0=a0, a1=a1)
        return
    S.M = C
    S.toczona([(RD + 0.06, za - 0.3), (RD + 0.06, zb + 0.2)], 6, 'rama', a0=a0, a1=a1)
    S.M = None
    h = (zb - za) / 5
    for i in range(5):
        E.tafle_kolo(S, RD + 0.16, za + h * i + 0.07, za + h * (i + 1) - 0.07, 3, 'szklo-hali', C, luz=0.02, a0=a0 + 1.0, a1=a1 - 1.0)
    for a in (a0, a1):
        S.M = C @ Rz(a)
        S.skrzynka(RD, RD + 0.82, -0.3, 0.3, za - 0.4, zb + 0.35, 'lakier', gora='brak', boki=dict(W=None))
        S.skrzynka(RD + 0.82, RD + 0.9, -0.14, 0.14, za - 0.4, zb + 0.35, 'zloto', gora='brak', boki=dict(W=None))
    S.M = None


def plyta(S, lod):
    """Kwadrat z paneli słonecznych: cienka złota krawędź między dwiema fazami, linia światła, guzik."""
    S.M = C @ Rz(45)
    ob = E.obly(-PB, PB, -PB, PB, 0.9, 1 if lod else 3)
    prof = [(-2.0, ZD), (0, ZD + 0.55), (0, ZT)] if lod else [(-2.0, ZD), (-0.45, ZD + 0.26), (0, ZD + 0.58), (0, ZD + 0.96), (-0.3, ZT - 0.06), (-0.7, ZT)]
    k = len(prof) - 1
    E.wzdluz(S, ob, prof, 'zloto-ciche', maty={0: 'dywan-granat', k: None} if lod else {0: 'dywan-granat', 1: 'dywan-granat', k: None}, zamk=True)
    S.grupa()
    S.f([V(x, y, ZT) for x, y in (ob if lod else E.odsun(ob, -0.7, True))], 'rama')
    S.f([V(x, y, ZD) for x, y in reversed(E.odsun(ob, -2.0, True))], 'dywan-granat')
    w = PB - 0.95
    for x0, x1, y0, y1 in ((-w, w, -w, -w + 0.26), (-w, w, w - 0.26, w), (-w, -w + 0.26, -w + 0.26, w - 0.26), (w - 0.26, w, -w + 0.26, w - 0.26)):
        S.f([V(x0, y0, ZT + 0.04), V(x1, y0, ZT + 0.04), V(x1, y1, ZT + 0.04), V(x0, y1, ZT + 0.04)], 'lampa-cicha')
    m = 3 if lod else 8
    d = (2 * PB - 3.4) / m
    for i in range(m):
        for j in range(m):
            x, y = -PB + 1.7 + i * d, -PB + 1.7 + j * d
            S.tafla([V(x + 0.2, y + 0.2, ZT + 0.08), V(x + d - 0.2, y + 0.2, ZT + 0.08), V(x + d - 0.2, y + d - 0.2, ZT + 0.08), V(x + 0.2, y + d - 0.2, ZT + 0.08)], 'solar')
    S.toczona([(1.75, ZT), (1.75, ZT + 0.35), (1.45, ZT + 0.95), (0.8, ZT + 1.3), (0, ZT + 1.4)] if not lod else [(1.75, ZT), (1.6, ZT + 0.8), (0, ZT + 1.4)], 8 if lod else 18, 'zloto-ciche')
    S.M = None


NAR = (PB - 0.9) * math.sqrt(2) + 0.9                       # zasięg naroża płyty od osi gmachu


def droga_sznura(m):
    """Sznur leży na płycie luźnym łukiem, przegina się przez naroże i dalej wisi (dalszy ciąg to `ruch_chwost`)."""
    r, P = 0.26, []
    for i in range(m + 1):
        t = i / m
        P.append(V(0.9 + (NAR - 1.7) * t, 1.9 * math.sin(t * 2.2 * math.pi) * (1 - t) ** 0.6 * min(1, t * 5), ZT + 0.08 + r + (0.75 * (1 - t / 0.07) if t < 0.07 else 0)))
    return P + [V(NAR + 0.05, 0, ZT + 0.2), V(NAR + 0.36, 0, ZT - 0.18), V(NAR + 0.42, 0, ZT - 0.8)]


def sznur(S, lod):
    S.M = C
    P = droga_sznura(5 if lod else 16)
    if S.poziom < 0:
        D.lina(S, S.gladka(P), 0.27, 'zloto')
    else:
        S.rura(P, 0.30 if lod else 0.26, n=3 if lod else 6, mat='zloto')
    S.M = None
    q = C @ P[-1]
    K = Ksztalt()
    K.M = T(*q)
    dl = 4.6                                                # swobodny koniec sznura
    if lod:
        K.belka(V(0, 0, 0.1), V(0, 0, -dl), 0.5, 0.5, 'zloto')
        K.toczona([(0.95, -dl - 5.2), (0.62, -dl - 0.9), (0.55, -dl), (0, -dl + 0.2)], 6, 'zloto-ciche')
    else:
        if K.poziom < 0:
            D.lina(K, [V(0, 0, 0.1), V(0, 0, -dl)], 0.27, 'zloto')
        else:
            K.os(V(0, 0, 0.1), V(0, 0, -dl), 0.26, 0.26, 6, 'zloto')
        K.toczona([(0.26, -dl - 1.25), (0.62, -dl - 1.05), (0.74, -dl - 0.6), (0.62, -dl - 0.2), (0.26, -dl + 0.05)], 12, 'zloto-ciche')      # główka
        K.toczona([(0.52, -dl - 1.42), (0.66, -dl - 1.36), (0.66, -dl - 1.14), (0.5, -dl - 1.08)], 12, 'zloto')                             # opaska
        if K.poziom < 0:
            D.fredzle(K, -dl - 1.3, -dl - 5.35, 0.5, 0.92, 'zloto-ciche')
        else:
            K.toczona([(0, -dl - 5.3), (0.98, -dl - 5.3), (0.86, -dl - 3.6), (0.62, -dl - 1.9), (0.5, -dl - 1.36)], 16, 'zloto-ciche', maty=['rama'] + ['zloto-ciche'] * 3)      # frędzle
    B.dodaj(lod, 'ruch_chwost', K)
    if not lod:
        B.ruch('ruch_chwost', 'wahadlo', q, (0, 1, 0), okres=7.5, zakres=-9, cien=False, opis='Złoty chwost biretu kołysze się na wietrze.')


def hol(S):
    """Hol za prawdziwym szkłem: globus ze światła, ławki, studenci."""
    m = 32
    E.tafle_kolo(S, RD - 0.15, ZK + 0.15, ZH + 0.05, m, 'szyba', C, luz=0.03, pomin=(23, 24))
    for k in range(m):
        S.belka(bieg(RD - 0.1, k * 360 / m, ZK), bieg(RD - 0.1, k * 360 / m, ZH + 0.1), 0.34 if k % 4 == 0 else 0.16, 0.34 if k % 4 == 0 else 0.16, 'lakier' if k % 4 == 0 else 'rama')
    for k in range(10):
        p = bieg(15.5, k * 36 + 18, ZH - 0.6)
        B.lampa(p.x, p.y, p.z)
    S.wn = True
    S.M = C
    S.toczona([(RD - 0.2, ZK + 0.05), (0, ZK + 0.05)], 32, 'okladzina-3', gl=False)
    S.toczona([(0, ZH - 0.02), (RD - 0.2, ZH - 0.02)], 32, 'okladzina-2', gl=False)
    S.toczona([(8.2, ZK), (8.2, ZH)], 20, 'lakier', a0=15, a1=165)      # ściana auli za globusem
    S.toczona([(8.1, ZH), (8.1, ZK)], 20, 'dywan-granat', a0=15, a1=165)
    S.toczona([(3.6, ZK), (3.6, ZK + 0.5), (3.1, ZK + 0.5), (0, ZK + 0.5)], 16, 'lakier', maty=['okladzina-3', 'zloto', 'rama'])
    for a in (-160, -118, -62, -20, 200, 340):
        S.M = C @ Rz(a)
        S.skrzynka(14.2, 15.0, -1.8, 1.8, ZK + 0.42, ZK + 0.6, 'zloto')
        S.skrzynka(14.35, 14.85, -1.4, 1.4, ZK, ZK + 0.42, 'rama', gora='brak')
    S.M = None
    for k in range(13):
        a, r = -178 + 176 * (k + 0.6 * los(k)) / 13, 9.0 + 9.6 * los(k + 30)
        p = bieg(r, a, ZK + 0.05)
        czlowiek(S, T(p.x, p.y, p.z) @ Rz(360 * los(k + 60)), k)
    S.wn = False
    K = Ksztalt()
    K.M = C @ T(0, 0, ZK + 3.1) @ Matrix.Rotation(20 * RAD, 4, 'X')
    kula(K, 2.2, 'ladunek', 14, 7)
    K.toczona([(2.95, -0.06), (2.95, 0.06)], 24, 'lampa-energii', gl=False)
    K.toczona([(2.9, 0.06), (2.9, -0.06)], 24, 'lampa-energii', gl=False)
    B.dodaj(0, 'ruch_globus', K)
    B.ruch('ruch_globus', 'obrot', (0, KY, ZK + 3.1), (0, 0, 1), okres=26, cien=False, opis='Świetlny globus w holu.')


# ------------------------------------------------------------------------------------------------ biblioteka
KSIAZKI = ((4.6, 21.0, 'dywan-granat'), (3.6, 17.5, 'lakier'), (5.4, 23.5, 'ubranie-2'), (4.0, 19.0, 'rama'), (5.0, 22.0, 'guma-1'), (3.8, 18.2, 'ubranie-4'), (4.8, 20.4, 'ubranie-3'))
ZL = 5.6                                                    # wierzch półki


def ksiazka(S, lod, M, gr, h, mat, y0, y1, nr):
    """Książka stojąca na półce grzbietem do przodu: okładki, wypukły grzbiet z oknami między złotymi pasami, blok kartek."""
    S.M = M
    d = 0.55
    luk = [V(0, y0, 0), V(gr * 0.18, y0 - 0.75, 0), V(gr * 0.5, y0 - 1.05, 0), V(gr * 0.82, y0 - 0.75, 0), V(gr, y0, 0)]
    if lod:
        luk = [luk[0], luk[2], luk[4]]
    up = V(0, 0, 1)
    tyl = [V(gr, y1, 0), V(gr - d, y1, 0), V(gr - d, y0 + 0.5, 0), V(d, y0 + 0.5, 0), V(d, y1, 0), V(0, y1, 0)]
    if S.poziom < 0:                                        # gładki grzbiet z wypukłymi zwięzami i rowkami przegubów
        kr = wygladz([(p.x, p.y) for p in luk])[0]
        S.pryzmat(kr + [(p.x, p.y) for p in tyl], 0, h, mat, gora=mat)
        for z in (0.55, 2.15, h - 3.55, h - 2.15, h - 0.75):
            S.pas(kr[1:-1], z - 0.11, z + 0.11, 0, 0.09, mat, dol=True, b=0.03)
        for z in (1.6, h - 3.0):
            S.pas(kr, z, z + 0.4, 0, 0.07, 'zloto', dol=True)
    else:
        S.loft([luk + tyl, [p + up * h for p in luk + tyl]], mat, gl=False, kap1=mat)
    S.skrzynka(d, gr - d, y0 + 0.5, y1 - 0.9, 0, h - 0.9, 'okladzina', gora='lakier', boki=dict(S=None, E=None, W=None))      # kartki
    if not lod:
        for k in range(1, 4):
            x = d + (gr - 2 * d) * k / 4
            S.f([V(x - 0.05, y0 + 0.6, h - 0.87), V(x + 0.05, y0 + 0.6, h - 0.87), V(x + 0.05, y1 - 1.0, h - 0.87), V(x - 0.05, y1 - 1.0, h - 0.87)], 'okladzina-3')
        zw = [p + V(0, -0.06, 0) for p in luk]
        for z in (1.6, h - 3.0) if S.poziom == 0 else ():   # złote pasy na grzbiecie
            S.loft([[p + up * z for p in zw], [p + up * (z + 0.4) for p in zw]], 'zloto', zamk=False, gl=False)
    # okna czytelni w grzbiecie
    z0, z1, k = 2.9, h - 3.9, 1 if lod else 3 + nr % 2
    for i in range(k):
        a, b = z0 + (z1 - z0) * i / k, z0 + (z1 - z0) * (i + (1 if lod else 0.84)) / k
        for u, v in ((luk[1], luk[2]), (luk[2], luk[3])) if not lod else ((luk[0], luk[1]), (luk[1], luk[2])):
            t = (v - u) * 0.06
            if lod:                                         # z daleka grzbiet ma dwa pola, okna leżą na nich
                u, v = (u + (v - u) * 0.36, v) if u is luk[0] else (u, u + (v - u) * 0.64)
            e = V(0, -0.12, 0)
            S.tafla([u + t + e + up * a, v - t + e + up * a, v - t + e + up * b, u + t + e + up * b], 'okno')
    S.M = None


def biblioteka(S, lod):
    x, y0, y1 = -73.0, 6.6, 29.0
    # półka: biała płyta na słupach, pod nią czytelnia za prawdziwą szybą
    S.skrzynka(-75.0, -32.6, y0 - 2.6, y1 + 1.2, ZL - 0.9, ZL, 'lakier', gora='okladzina-2', f=0.0 if lod else 0.25, spod='okladzina-2')
    if not lod:
        E.pas_sciany(S, [(-75.0, y0 - 2.6), (-32.6, y0 - 2.6)], ZL - 0.62, ZL - 0.36, 0.07, 'zloto')
    for i, (gr, h, mat) in enumerate(KSIAZKI):
        ksiazka(S, lod, T(x, 0, ZL), gr, h, mat, y0, y1, i)
        x += gr + 0.35
    kat = 14.0                                              # ostatnia opiera się o sąsiadkę
    gr, h = 4.0, 21.0
    ksiazka(S, lod, T(x + h * math.sin(kat * RAD) + 0.25, 0, ZL) @ Matrix.Rotation(-kat * RAD, 4, 'Y'), gr, h, 'zloto-ciche', y0, y1, 8)
    xa, xb, ya, yb, zc = -73.6, -34.0, y0 - 1.6, y1, ZL - 0.95
    if lod:
        S.skrzynka(xa, xb, ya, yb, ZP, zc, 'okladzina-2', gora='brak')
        S.tafla([V(xa + 0.4, ya - 0.1, ZP + 0.4), V(xb - 0.4, ya - 0.1, ZP + 0.4), V(xb - 0.4, ya - 0.1, zc - 0.1), V(xa + 0.4, ya - 0.1, zc - 0.1)], 'szklo-hali')
        E.portal(S, B, 1, T(-53.8, ya - 1.0), glebia=1.4, w=1.9, zg=3.3)
        return
    for a, b, c, d, bok in ((xa, xa + 0.4, ya, yb, 'E'), (xb - 0.4, xb, ya, yb, 'W'), (xa + 0.4, xb - 0.4, yb - 0.4, yb, 'S')):
        S.skrzynka(a, b, c, d, ZP, zc, 'okladzina', gora='brak', boki={bok: None})
        S.wn = True
        S.skrzynka(a, b, c, d, ZP, zc, 'okladzina', gora='brak', boki={q: None for q in 'NESW' if q != bok})
        S.wn = False
    n = 16
    for i in range(n):
        u, w = xa + 0.4 + (xb - xa - 0.8) * i / n, xa + 0.4 + (xb - xa - 0.8) * (i + 1) / n
        S.belka(V(u, ya + 0.1, ZP), V(u, ya + 0.1, zc), 0.18, 0.22, 'rama')
        if i != 8:
            S.tafla([V(u + 0.08, ya, ZP + 0.3), V(w - 0.08, ya, ZP + 0.3), V(w - 0.08, ya, zc - 0.05), V(u + 0.08, ya, zc - 0.05)], 'szyba')
    E.portal(S, B, 0, T(-52.7, ya - 1.0), glebia=1.4, w=1.9, zg=3.3, wejscie=None)
    # czytelnia: regały pod ścianą, stoły z lampkami, czytelnicy
    for i in range(7):
        B.lampa(xa + 3.4 + i * 5.4, ya + 5.0, zc - 0.5)
        B.lampa(xa + 3.4 + i * 5.4, ya + 13.0, zc - 0.5)
    S.wn = True
    S.f([V(xa, ya, ZP + 0.05), V(xb, ya, ZP + 0.05), V(xb, yb, ZP + 0.05), V(xa, yb, ZP + 0.05)], 'okladzina-3')
    S.f([V(xa, yb, zc - 0.03), V(xb, yb, zc - 0.03), V(xb, ya, zc - 0.03), V(xa, ya, zc - 0.03)], 'okladzina-2')
    for i in range(9):
        a = xa + 1.6 + i * 4.15
        for j, m in enumerate(('ubranie-2', 'dywan-granat', 'ubranie-4')):
            S.skrzynka(a, a + 3.6, ya + 9.6, ya + 10.4, ZP + 0.3 + j * 1.15, ZP + 1.15 + j * 1.15, m, gora='okladzina-2', boki=dict(N=None))
    for i in range(6):
        a = xa + 3.6 + i * 6.2 + (1.2 if i > 2 else 0)
        S.skrzynka(a, a + 3.6, ya + 3.0, ya + 4.4, ZP + 0.72, ZP + 0.84, 'lakier', spod='okladzina-3')
        S.skrzynka(a + 0.5, a + 3.1, ya + 3.5, ya + 3.9, ZP, ZP + 0.72, 'rama', gora='brak')
        czlowiek(S, T(a + 0.9 + 1.6 * los(i), ya + 5.0, ZP + 0.05), i * 2 + 1)
        if i % 2:
            czlowiek(S, T(a + 2.6, ya + 2.3, ZP + 0.05) @ Rz(180), i)
    S.wn = False
    for i in range(6):
        a = xa + 3.6 + i * 6.2 + (1.2 if i > 2 else 0)
        S.skrzynka(a + 1.6, a + 2.0, ya + 3.5, ya + 3.9, ZP + 1.1, ZP + 1.3, 'lampa-zielona')


# ------------------------------------------------------------------------------------------------ laboratoria i atom
def laboratoria(S, lod):
    ob = E.obly(LX0, LX1, LY0, LY1, 3.0, 1 if lod else 4)
    E.bryla_obrysu(S, lod, ob, LH, swiatlo='lampa-energii')
    # pracownie w szklanej galerii przed gmachem, na niej zielony dach
    za, zb, x0, x1, yf = 0.7, 4.5, LX0 + 2.5, LX1 - 2.5, LY0 - 7.4
    S.skrzynka(x0 - 0.9, x1 + 0.9, yf - 0.9, LY0 + 0.1, zb + 0.05, zb + 0.75, 'lakier', gora='okladzina-2', f=0.0 if lod else 0.22, spod='okladzina-2', boki=dict(N=None))
    S.f([V(x0, yf, zb + 0.78), V(x1, yf, zb + 0.78), V(x1, LY0 - 0.3, zb + 0.78), V(x0, LY0 - 0.3, zb + 0.78)], 'murawa-1')
    for k in range(6):
        E.krzew(S, lod, x0 + 3.0 + k * 6.0, LY0 - 3.4 + (1.3 if k % 2 else -1.0), 0.95, k + 1, z=zb + 0.78)
    boki = (((LX1, LY0 + 3), (LX1, LY1 - 3), 6), ((LX1 - 3, LY1), (LX0 + 3, LY1), 12), ((LX0, LY1 - 3), (LX0, LY0 + 3), 6), ((LX0 + 3, LY0), (LX1 - 3, LY0), 12))
    for (u, w, k) in boki:
        E.okna(S, lod, u, w, 6.2, 8.4, 1 if lod else k)
    if lod:
        for q in ((x0, yf, x1, yf), (x1, yf, x1, LY0), (x0, LY0, x0, yf)):
            S.tafla([V(q[0], q[1], ZP), V(q[2], q[3], ZP), V(q[2], q[3], zb + 0.05), V(q[0], q[1], zb + 0.05)], 'szklo-hali')
    else:
        E.pas_sciany(S, [(x0 - 0.9, LY0), (x0 - 0.9, yf - 0.9), (x1 + 0.9, yf - 0.9), (x1 + 0.9, LY0)], zb + 0.22, zb + 0.46, 0.06, 'zloto')
        S.skrzynka(x0 - 0.12, x1 + 0.12, yf - 0.12, LY0, ZP, za - 0.02, 'rama', gora='brak', boki=dict(N=None))
        for (ax_, ay_, bx_, by_, n) in ((x0, yf, x1, yf, 14), (x1, yf, x1, LY0, 3), (x0, LY0, x0, yf, 3)):
            for i in range(n):
                u, w = V(ax_ + (bx_ - ax_) * i / n, ay_ + (by_ - ay_) * i / n, 0), V(ax_ + (bx_ - ax_) * (i + 1) / n, ay_ + (by_ - ay_) * (i + 1) / n, 0)
                t = (w - u).normalized() * 0.08
                S.tafla([u + t + V(0, 0, za), w - t + V(0, 0, za), w - t + V(0, 0, zb), u + t + V(0, 0, zb)], 'szyba')
                S.belka(u + V(0, 0, za - 0.1), u + V(0, 0, zb + 0.05), 0.16, 0.16, 'rama')
        pracownie(S, x0, x1, yf + 0.06, LY0 - 0.06, za, zb)
    zd = LH if lod else LH - 0.4
    # dach: świetliki i wentylatory z tyłu, na środku okrągła płyta atomu
    for k in range(2):
        x = LX0 + 4.5 + k * 27.0
        E.swietlik(S, lod, x, x + 5.5, LY0 + 3.5, LY0 + 7.5, zd, h=1.0, n=3)
        E.wentylator(S, B, lod, k + 1, x + 2.6, LY1 - 5.0, zd, 1.5, 0.9, okres=(2.6, 2.9)[k])
    ax, ay, az = ATOM
    S.M = T(ax, ay)
    S.toczona([(9.4, zd), (9.4, zd + 0.7), (8.8, zd + 0.7), (8.5, zd + 0.72), (0, zd + 0.72)], 14 if lod else 28, 'lakier', maty=['lakier', 'lakier', 'lampa-energii', 'rama'])
    S.toczona([(1.6, zd + 0.7), (0.5, zd + 3.0), (0.34, az - 1.4)], 5 if lod else 10, 'lakier')
    S.M = None
    atom(lod)


def pracownie(S, x0, x1, y0, y1, za, zb):
    """Trzy sale z aparaturą, ludzie w bieli i roboty."""
    for i in range(6):
        B.lampa(x0 + 3 + i * 5.8, y0 + 3.4, zb - 0.4)
    S.wn = True
    S.f([V(x0, y0, za - 0.02), V(x1, y0, za - 0.02), V(x1, y1, za - 0.02), V(x0, y1, za - 0.02)], 'okladzina')
    S.f([V(x0, y1, zb + 0.05), V(x1, y1, zb + 0.05), V(x1, y0, zb + 0.05), V(x0, y0, zb + 0.05)], 'okladzina-2')
    S.f([V(x0, y1, za), V(x1, y1, za), V(x1, y1, zb + 0.05), V(x0, y1, zb + 0.05)], 'lakier')
    d = (x1 - x0) / 3
    for i in (1, 2):
        S.skrzynka(x0 + i * d - 0.12, x0 + i * d + 0.12, y0 + 0.4, y1, za, zb + 0.05, 'okladzina-2', boki=dict(N=None))
    for i in range(3):
        x = x0 + i * d
        S.skrzynka(x + 1.2, x + d - 1.2, y0 + 2.6, y0 + 3.7, za, za + 0.95, 'lakier', gora='rama')
        for j in range(3):
            czlowiek(S, T(x + 2.4 + j * 3.2, y0 + 4.7 - 3.0 * (j == 1), za) @ Rz(180 * (j == 1)), 4 if j != 1 else 9)
        B.robot(T(x + d - 2.2, y0 + 5.6, za) @ Rz(-30), 18, 3)
    S.wn = False
    for i in range(3):                                      # świecąca aparatura
        S.M = None
        x = x0 + i * d
        S.f([V(x + 1.6, y1 - 0.05, za + 1.2), V(x + d - 1.6, y1 - 0.05, za + 1.2), V(x + d - 1.6, y1 - 0.05, za + 2.8), V(x + 1.6, y1 - 0.05, za + 2.8)], 'ladunek')
        for j in range(3):
            S.M = T(x + 2.6 + j * 2.6, y0 + 3.15, za + 0.95)
            S.toczona([(0.26, 0), (0.26, 0.75), (0, 0.9)], 7, ('lampa-energii', 'lampa-zielona', 'lampa-cicha')[(i + j) % 3])
    S.M = None


def atom(lod):
    """Jądro z kul i trzy orbity; całość powoli się obraca, elektrony biegną po swoich pierścieniach."""
    M = T(*ATOM)
    R = 8.6
    A = Ksztalt()
    for k, (x, y, z, m) in enumerate(((0, 0, 1.15, 'zloto-ciche'), (1.05, 0.3, -0.35, 'ladunek'), (-0.75, 0.85, -0.3, 'zloto-ciche'), (-0.4, -1.0, -0.25, 'ladunek'), (0.35, 0.35, -1.5, 'zloto-ciche'))[:3 if lod else 5]):
        A.M = M @ T(x, y, z)
        kula(A, 1.35, m, 6 if lod else 10, 4 if lod else 6)
    osie = [V(math.sin(62 * RAD) * math.cos(a * RAD), math.sin(62 * RAD) * math.sin(a * RAD), math.cos(62 * RAD)) for a in (10, 130, 250)]
    B.dodaj(lod, 'ruch_atom', A)
    if not lod:
        B.ruch('ruch_atom', 'obrot', ATOM, (0, 0, 1), okres=54, cien=False, opis='Atom nad laboratoriami.')
    for k, n in enumerate(osie):
        u = n.cross(V(0, 0, 1)).normalized()
        v = n.cross(u)
        m = 16 if lod else 36
        pt = lambda a: M @ (u * R * math.cos(a) + v * R * math.sin(a))
        A.M = None
        A.rura([pt(2 * math.pi * i / m) for i in range(m + 1)], 0.24 if lod else 0.17, n=3 if lod else 5, mat='lampa-biala')
        K = Ksztalt()
        K.M = T(*pt(k * 2.1 + 0.6))
        kula(K, 0.85, 'lampa-energii', 6 if lod else 10, 4 if lod else 6)
        nn = 'ruch_elektron_%d' % (k + 1)
        B.dodaj(lod, nn, K)
        if not lod:
            B.ruch(nn, 'obrot', ATOM, n, okres=(5.5, 7.0, 8.5)[k], rodzic='ruch_atom', cien=False, opis='Elektron biegnie po orbicie.')


# ------------------------------------------------------------------------------------------------ kampus
def dna(S, lod):
    """Sadzawka na środku placu i wirująca nad nią nić DNA."""
    S.M = T(SX, SY)
    n = 12 if lod else 28
    S.toczona([(SR + 0.6, ZP), (SR + 0.6, ZP + 0.55), (SR, ZP + 0.55), (SR, ZP + 0.35)], n, 'lakier', maty=['lakier', 'lakier', 'okladzina-2'])
    S.M = None
    E.lustro(S, [(SX + SR * math.cos(2 * math.pi * i / n), SY + SR * math.sin(2 * math.pi * i / n)) for i in range(n)], ZP + 0.4, pasy=((0.0, 0.0), (2.6, 1.0)))
    S.M = T(SX, SY)
    S.toczona([(1.5, ZP + 0.3), (1.5, ZP + 0.75), (0.9, ZP + 1.0), (0, ZP + 1.0)], 8 if lod else 16, 'lakier', maty=['lakier', 'zloto', 'lakier'])
    S.M = None
    K = Ksztalt()
    h, r, zw, m = 12.0, 1.55, 1.6, 8 if lod else 26
    z0 = ZP + 1.3
    nic = lambda t, f: V(SX + r * math.cos(t * zw * 2 * math.pi + f), SY + r * math.sin(t * zw * 2 * math.pi + f), z0 + h * t)
    for f, mat in ((0.0, 'lakier'), (math.pi, 'zloto')):
        K.rura([nic(i / m, f) for i in range(m + 1)], 0.24, n=3 if lod else 5, mat=mat, kap0=True, kap1=True)
    for i in range(6 if lod else 13):
        t = (i + 0.5) / (6 if lod else 13)
        K.belka(nic(t, 0), nic(t, math.pi), 0.16, 0.16, 'lampa-energii' if i % 2 else 'lampa-cicha')
    B.dodaj(lod, 'ruch_dna', K)
    if not lod:
        B.ruch('ruch_dna', 'obrot', (SX, SY, z0), (0, 0, 1), okres=18, cien=False, opis='Nić DNA nad sadzawką.')


def amfiteatr(S, lod):
    """Zajęcia pod gołym niebem: cztery rzędy ław w półkolu i mała scena."""
    M = T(AX, AY + 6.0)
    S.M = M
    n = 7 if lod else 18
    for i in range(2 if lod else 4):
        k = 2 if lod else 1
        r = 6.4 + i * 2.6 * k
        h = 0.45 * (i + 1) * k
        S.toczona([(r + 2.6 * k, ZP + h), (r, ZP + h), (r, ZP + h - 0.45 * k)], n, 'okladzina-2', maty=['okladzina-3', 'lakier'], a0=186, a1=354, gl=False)
        if not lod:
            S.toczona([(r + 0.75, ZP + h + 0.02), (r + 0.1, ZP + h + 0.02)], n, 'drewno', a0=189, a1=351, gl=False)
        if lod:
            S.toczona([(r + 1.5, ZP + h + 0.1), (r + 0.3, ZP + h + 0.1)], n, 'drewno', a0=189, a1=351, gl=False)
    r, h = 6.4 + 4 * 2.6, 1.8
    S.toczona([(r, ZP), (r, ZP + h), (r - 0.4, ZP + h)] if lod else [(r + 0.3, ZP), (r + 0.3, ZP + h + 0.7), (r - 0.1, ZP + h + 0.7), (r - 0.1, ZP + h)], n, 'lakier', maty=['lakier', 'zloto', 'lakier'][:2 if lod else 3], a0=186, a1=354, gl=False)
    for a, s in ((186, 1), (354, -1)):                      # boki schodzą do sceny
        P = [V((6.4 + i * 2.6) * math.cos(a * RAD), (6.4 + i * 2.6) * math.sin(a * RAD), z) for i, z in ((0, ZP), (4, ZP), (4, ZP + 1.8), (0, ZP + 0.45))]
        S.f(P if s < 0 else P[::-1], 'lakier')
    S.toczona([(4.6, ZP), (4.6, ZP + 0.4), (0, ZP + 0.4)], 8 if lod else 20, 'lakier', maty=['zloto', 'drewno'], gl=False)
    if lod:
        S.M = None
        return
    S.skrzynka(-2.6, 2.6, 2.9, 3.2, ZP + 0.4, ZP + 3.4, 'rama', gora='zloto')
    S.f([V(-2.35, 2.86, ZP + 0.75), V(2.35, 2.86, ZP + 0.75), V(2.35, 2.86, ZP + 3.15), V(-2.35, 2.86, ZP + 3.15)], 'ladunek')
    S.M = None
    czlowiek(S, M @ T(-1.4, 0.6, ZP + 0.4), 4)
    for i in range(4):
        for k in range(3 + i):
            if los(i * 9 + k + 200) < 0.25:
                continue
            a = 200 + 140 * (k + 0.5) / (3 + i)
            r = 6.4 + i * 2.6 + 0.6
            p = M @ V(r * math.cos(a * RAD), r * math.sin(a * RAD), ZP + 0.45 * (i + 1) - 0.4)
            czlowiek(S, T(*p) @ Rz(a - 90 + 180), i * 5 + k + 1)


def boisko(S, lod, x, y):
    """Boisko do koszykówki: granatowa płyta, ceglaste pola podkoszowe, białe linie, gracze."""
    a, b, z = 13.0, 7.2, ZP + (0.4 if lod else 0.24)
    p = lambda x0, x1, y0, y1, dz, m: S.f([V(x + x0, y + y0, z + dz), V(x + x1, y + y0, z + dz), V(x + x1, y + y1, z + dz), V(x + x0, y + y1, z + dz)], m)
    S.skrzynka(x - a - 1.6, x + a + 1.6, y - b - 1.6, y + b + 1.6, ZP, z, 'lakier', gora='tartan')
    p(-a, a, -b, b, 0.02 if not lod else 0.1, 'dywan-granat')
    e = 0.04 if not lod else 0.2
    for s in (-1, 1):
        p(*sorted((s * a, s * (a - 5.4))), -2.3, 2.3, e, 'tartan')
    if lod:
        return
    w = 0.09
    for y0, y1, x0, x1 in ((-b, -b + w, -a, a), (b - w, b, -a, a), (-b, b, -a, -a + w), (-b, b, a - w, a), (-b, b, -w / 2, w / 2)):
        p(x0, x1, y0, y1, 0.06, 'linia')
    S.M = T(x, y)
    S.toczona([(1.85, z + 0.06), (1.75, z + 0.06)], 16, 'linia', gl=False)
    for s in (-1, 1):
        S.M = T(x + s * (a - 1.2), y)
        S.toczona([(6.2, z + 0.06), (6.1, z + 0.06)], 12, 'linia', gl=False, a0=90 if s > 0 else -90, a1=270 if s > 0 else 90)
        S.M = None
        S.belka(V(x + s * (a + 0.9), y, z), V(x + s * (a + 0.9), y, z + 3.4), 0.22, 0.22, 'lakier')
        S.belka(V(x + s * (a + 0.9), y, z + 3.3), V(x + s * (a - 0.9), y, z + 3.3), 0.16, 0.16, 'lakier')
        S.skrzynka(*sorted((x + s * (a - 0.95), x + s * (a - 0.87))), y - 0.9, y + 0.9, z + 2.9, z + 4.0, 'lakier', gora='zloto')
        S.M = T(x + s * (a - 1.4), y, z + 3.05)
        S.toczona([(0.24, 0.0), (0.24, 0.06)], 7, 'ubranie-2')
    S.M = None
    for k in range(7):
        czlowiek(S, T(x - 9 + 18 * los(k + 300), y - 5 + 10 * los(k + 320), z) @ Rz(360 * los(k + 340)), 1 if k % 2 else 2)


def kampus(S, lod):
    lat = [(-10.4, -44.0, 90, 6.2), (10.4, -44.0, -90, 6.2), (-15.4, -26.0, 90, 5.8), (15.4, -26.0, -90, 5.8), (-27.6, -9.6, 90, 5.8), (27.6, -9.6, -90, 5.8), (-74.4, -6.0, 90, 5.4), (75.0, -6.0, -90, 5.4), (-27.0, 40.0, 0, 5.6), (27.0, 40.0, 0, 5.6)]
    E.plac(S, B, lod, 156, 104, wjazdy=[WJAZD], oczko=13.0 if lod else 8.7, plamy=[(-52.7, 0.4, 4.2)], latarnie=lat)
    n = 1 if lod else 3
    # dwa wielkie trawniki od frontu, wycięte łukiem wokół placu z sadzawką
    m = 4 if lod else (9 if S.poziom == 0 else 30)
    r = 12.0
    f = math.degrees(math.acos(6.8 / r))
    for s in (-1, 1):
        luk = [(s * r * math.cos(a * RAD), SY + r * math.sin(a * RAD)) for a in (-f + 2 * f * i / m for i in range(m + 1))]
        ob = [(s * 6.8, -50.2)] + luk + [(s * 6.8, -13.8), (s * 73.6, -13.8), (s * 75.4, -15.6), (s * 75.4, -48.4), (s * 73.6, -50.2)]
        E.trawnik(S, lod, ob if s < 0 else ob[::-1])
        # z tyłu za skrzydłami miejsca na dwa wydziały
        E.trawnik(S, lod, E.obly(*sorted((s * 34.0, s * 75.2)), 35.0, 50.2, 2.4, n))
        for k in range(5):
            E.krzew(S, lod, s * (38.5 + k * 8.2), 48.0 if k % 2 else 37.4, 1.1 + 0.3 * (k % 3 == 0), k + 2)
    # pas jasnych płyt na osi i pierścień placu
    for a, b in ((-51.0, SY - 11.2), (SY + 11.2, KY - 29.8)):
        S.f([V(-4.2, a, ZP + 0.025), V(4.2, a, ZP + 0.025), V(4.2, b, ZP + 0.025), V(-4.2, b, ZP + 0.025)], 'okladzina-3')
    S.M = T(SX, SY)
    S.toczona([(9.6, ZP + 0.025), (9.0, ZP + 0.025)], 12 if lod else 30, 'zloto' if not lod else 'okladzina-3', gl=False)
    S.M = None
    # ścieżki przez trawniki
    for s in (-1, 1):
        P = [(s * 11.6, -26.0), (s * 24.0, -23.4), (s * 36.0, -17.4), (s * 41.0, -13.6)]
        for (x0, y0), (x1, y1) in zip(P, P[1:]):
            q = [V(x0, y0 - 1.5, ZP + 0.2), V(x1, y1 - 1.5, ZP + 0.2), V(x1, y1 + 1.5, ZP + 0.2), V(x0, y0 + 1.5, ZP + 0.2)]
            S.f(q if s > 0 else [q[1], q[0], q[3], q[2]], 'nawierzchnia' if not lod else 'okladzina-3')
    # prawa strona: boisko i rabaty, tu stanie wydział medycyny
    boisko(S, lod, 56.0, -34.0)
    for k, (x, y) in enumerate(((37.0, -30.0), (37.0, -40.0), (74.0 - 1.6, -20.4))):
        S.M = T(x, y)
        kol = ('kwiat-czerwony', 'kwiat-zolty', 'kwiat-fiolet')[k]
        S.toczona([(3.0, ZP + 0.14), (2.5, ZP + 0.55), (1.3, ZP + 0.7), (0, ZP + 0.72)] if not lod else [(3.0, ZP + 0.14), (0, ZP + 0.72)], 6 if lod else 14, kol, maty=['kwiat-bialy', kol, 'lisc-4'] if not lod else [kol])
        S.M = None
    for k, (x, y, q) in enumerate(((32.0, -46.0, 1.2), (47.0, -47.4, 1.1), (62.0, -47.6, 1.4), (73.4, -36.0, 1.2), (48.0, -20.6, 1.1), (61.0, -19.0, 1.3), (-70.0, -46.0, 1.4), (-28.6, -46.4, 1.2), (-72.0, -20.0, 1.2), (-31.0, -20.6, 1.1), (30.0, -31.0, 1.0))):
        E.krzew(S, lod, x, y, q, k)
    for k, (x, y, h, rodz) in enumerate(((-20.0, -44.0, 6.2, 'kuliste'), (20.0, -44.0, 6.0, 'kuliste'), (-25.6, -33.0, 5.6, 'kuliste'), (25.0, -34.6, 5.4, 'kuliste'), (-66.6, -34.0, 6.0, 'kuliste'))):
        tn_zielen.drzewko(lod, x, y, ZP + 0.1, h, rodz, k + 3, 0.58)
    if lod:
        return
    B.punkt('M_wjazd_1', (0, -50.4, ZP), (0, -1, 0), szerokosc=15.4, wysokosc=8.0)
    B.modul('medycyna', 56.0, -33.0, 34.0, 28.0, 40.0, 'wydział medycyny: lepsze szpitale i przychodnie')
    B.modul('inzynieria', -54.6, 42.6, 40.0, 14.0, 30.0, 'wydział inżynierii: wydajniejsze fabryki i roboty')
    B.modul('akademik', 54.6, 42.6, 40.0, 14.0, 40.0, 'akademik: studenci spoza miasta')
    for s in (-1, 1):                                       # ławki wokół placu
        for a in (28, -28):
            S.M = T(SX, SY) @ Rz((0 if s > 0 else 180) + a)
            S.skrzynka(10.3, 11.0, -1.5, 1.5, ZP + 0.42, ZP + 0.58, 'lakier')
            S.skrzynka(10.45, 10.85, -1.2, 1.2, ZP, ZP + 0.42, 'rama', gora='brak')
    S.M = None
    for k in range(26):                                     # studenci: na osi, na placu, przed gmachami
        if k < 9:
            x, y = -5.5 + 11 * los(k + 100), -48 + 36 * los(k + 120)
            if abs(y - SY) < 8:
                x = 8.0 * (1 if x > 0 else -1)
        elif k < 18:
            x, y = -70 + 140 * los(k + 140), -11.6 + 6.0 * los(k + 160)
            if abs(x) < 10:
                x += 22
            if math.hypot(x, y - KY) < 27.5:                # nie w podium gmachu
                y = KY - math.sqrt(27.5 ** 2 - x * x)
        else:
            x, y = (-1 if k % 2 else 1) * (18 + 50 * los(k + 180)), -47 + 28 * los(k + 190)
            if x < -28 and abs(x - AX) < 20:
                x = -20.5 + los(k)
        czlowiek(S, T(x, y, ZP + (0.14 if k >= 18 else 0)) @ Rz(360 * los(k + 210)), k)


for lod in (0, 1):
    S = Ksztalt()
    for fn in (kampus, dna, amfiteatr, biret, biblioteka, laboratoria):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'uczelnia', S)
zapisz(B, OUT)
