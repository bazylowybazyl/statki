# -*- coding: utf-8 -*-
"""PORT KOLONISTÓW miasta Terra Nova (budowla osobna, działka 156 × 156 m, `tn-bo-port-kolonistow`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/ladowisko.py -- <katalog oddania>

Okrągła płyta z osłonami przed płomieniem, a wokół niej łukowa hala przylotów ze szkła. STATEK przylatuje wtedy, gdy gospodarka
przywozi ludzi (stan budowli z gry, nie zegar). Numer stanu: 0 — pusto, 2 — leci na silnikach, a na płycie zależy od liczby osób:
3 — nikt nie wysiada, 4 / 5 / 6 / 1 — wysiada jedna, dwie, trzy albo wszystkie cztery grupy ludzi. Drugie pole stanu to w locie wysokość
(0 — na płycie, 1 — `WYSOKO` metrów nad nią), a na płycie postęp wysiadania. Nic nie wyskakuje w jednej klatce: rampa i klapa luku
chodzą tuż nad płytą, a ludzie czekają schowani w kadłubie i znikają dopiero w tunelu hali.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V, krzywa, obrot_osi  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402
from tn_roboty import UBRANIA, czlowiek  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('20', 'port-kolonistow', 'Port kolonistów', (156.0, 156.0), 60.0, (30000, 6000))
PX, PY, ZD = -12.0, 13.0, 4.0                               # środek płyty i jej wysokość
RD, RS = 46.0, 50.0                                         # brzeg płyty, stopa skarpy
A0, A1, RI, RZ = -82.0, 22.0, 54.0, 71.0                    # hala: kąty, ściana od płyty i od ulicy
Z1, Z2 = 7.0, 13.4                                          # strop parteru, wierzch ścian
WYSOKO = 700.0
LECI, GRUPY = 2, (4, 5, 6, 1)                               # stan w locie i stany na płycie z jedną, dwiema, trzema i czterema grupami
NA_PLYCIE = sum(1 << s for s in (3,) + GRUPY)
XR0, XR1, XT = 9.3, 22.5, 36.0                              # szczyt i stopa rampy, wylot tunelu (od osi płyty)
P = T(PX, PY)
los = lambda k: math.fmod(abs(math.sin((k + 0.71) * 91.17) * 43758.5453), 1.0)
bieg = lambda r, a, z=0.0: V(PX + r * math.cos(a * RAD), PY + r * math.sin(a * RAD), z)
xy = lambda r, a: tuple(bieg(r, a))[:2]
na_luku = lambda r, a, z=0.0: P @ Rz(a) @ T(r, 0, z)        # +X od środka płyty
KROK = -28.0                                                # kierunek przejścia ze statku do hali


# ------------------------------------------------------------------------------------------------ płyta
def plyta(S, lod):
    n = 28 if lod else 60
    S.M = P
    S.toczona([(RS, ZP), (RD + 0.7, ZD - 0.4)], n, 'okladzina', metry=312.0)
    S.toczona([(RD + 0.7, ZD - 0.4), (RD + 0.4, ZD), (RD - 0.3, ZD)], n, 'zloto', maty=['zloto', 'lakier'])
    S.toczona([(RD - 0.3, ZD), (31.0, ZD), (30.4, ZD), (17.0, ZD), (16.4, ZD), (9.4, ZD)], n, 'nawierzchnia', maty=['nawierzchnia', 'zloto', 'nawierzchnia', 'lampa-energii', 'rama'], gl=False, metry=200.0)
    S.toczona([(9.4, ZD), (9.4, ZD - 0.5), (0, ZD - 0.5)], n, 'rama', maty=['lakier', 'rama'])
    S.M = None
    for k in range(12 if not lod else 0):                   # ruszt nad kanałem płomieni i linie naprowadzania
        S.M = P @ Rz(k * 30)
        S.skrzynka(1.0, 9.4, -0.16, 0.16, ZD - 0.5, ZD - 0.02, 'metal')
        S.grupa()
        S.f([V(18.4, -0.35, ZD + 0.03), V(27.5, -0.12, ZD + 0.03), V(27.5, 0.12, ZD + 0.03), V(18.4, 0.35, ZD + 0.03)], 'lampa-energii' if k % 3 == 0 else 'zloto')
    S.M = None
    for k in range(6):                                      # osłony przed płomieniem; przy przejściu do hali jest przerwa
        a = KROK + 30 + k * 60
        prof = [(41.2, ZD), (43.4, ZD), (45.0, ZD + 9.4), (43.6, ZD + 9.9), (42.6, ZD + 5.0)]
        S.M = P
        S.lukowa(prof if not lod else [prof[0], prof[1], prof[2], prof[3]], a - 14, a + 14, 3 if lod else 8, 'lakier', maty={0: None, 2: 'zloto'}, konce='lakier')
        if not lod:
            S.toczona([(42.0, ZD + 2.2), (42.4, ZD + 2.9)][::-1], 8, 'lampa-cicha', a0=a - 12, a1=a + 12)
            for j in range(3):
                E.pletwa(S, P, a + (j - 1) * 9.5, (ZD, ZD + 4.5, ZD + 9.0), lambda z: 43.2 + 0.17 * (z - ZD), lambda z: 45.8 - 0.06 * (z - ZD), h0=0.4, h1=0.2)
    S.M = None
    for k in range(0 if lod else 24):                       # światła krawędzi
        S.M = P @ Rz(k * 15 + 7.5)
        S.skrzynka(RD - 1.5, RD - 0.9, -0.3, 0.3, ZD, ZD + 0.35, 'rama', gora='lampa-energii')
    S.M = None
    # zjazd dla wózków z tyłu
    S.M = P @ Rz(128)
    S.skrzynka(RD - 0.4, RD + 0.2, -3.6, 3.6, ZD - 0.6, ZD + 0.02, 'nawierzchnia')
    S.grupa()
    S.f([V(RD, 3.4, ZD), V(RD, -3.4, ZD), V(RD + 15.5, -3.4, ZP + 0.03), V(RD + 15.5, 3.4, ZP + 0.03)], 'nawierzchnia')
    for s in (-1, 1):
        q = [V(RD, s * 3.4, ZP), V(RD + 15.5, s * 3.4, ZP), V(RD + 15.5, s * 3.4, ZP + 0.4), V(RD, s * 3.4, ZD + 0.35)]
        S.f(q if s < 0 else list(reversed(q)), 'okladzina')
        w = [V(RD, s * 3.4, ZD + 0.35), V(RD + 15.5, s * 3.4, ZP + 0.4), V(RD + 15.5, s * 3.05, ZP + 0.4), V(RD, s * 3.05, ZD + 0.35)]
        S.f(w if s < 0 else list(reversed(w)), 'zloto')
        q = [V(RD, s * 3.05, ZD), V(RD, s * 3.05, ZD + 0.35), V(RD + 15.5, s * 3.05, ZP + 0.4), V(RD + 15.5, s * 3.05, ZP)]
        S.f(q if s > 0 else list(reversed(q)), 'lakier')
    S.M = None
    # przejście ze statku: ruchomy chodnik i tunel do hali
    S.M = P @ Rz(KROK)

    def pasy(x0, x1, z, podzial):
        """Pasy wzdłuż drogi obok siebie, na jednej wysokości: nic na sobie nie leży, więc z daleka nic nie miga."""
        for y0, y1, m in podzial:
            S.grupa()
            S.f([V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z)], m)
    if lod:
        chodnik = [(-1.45, 1.45, 'rama')]
    else:
        chodnik = [(-1.45 + k * 0.6, -0.95 + k * 0.6, 'rama') for k in range(5)] + [(-0.95 + k * 0.6, -0.85 + k * 0.6, 'metal') for k in range(4)]
    boki = [(-2.1, -1.6, 'lakier'), (-1.6, -1.45, 'zloto'), (1.45, 1.6, 'zloto'), (1.6, 2.1, 'lakier')]
    pasy(12.5, 22.4, ZD + 0.05, [(-2.1, 2.1, 'lakier')])
    pasy(22.4, 23.1, ZD + 0.05, [(-2.1, -1.6, 'lakier'), (-1.6, 1.6, 'zloto'), (1.6, 2.1, 'lakier')])
    pasy(23.1, XT + 2.2, ZD + 0.05, boki + chodnik)
    for s in (-1, 1):
        S.f([V(12.5, s * 2.35 - 0.14, ZD + 0.05), V(XT, s * 2.35 - 0.14, ZD + 0.05), V(XT, s * 2.35 + 0.14, ZD + 0.05), V(12.5, s * 2.35 + 0.14, ZD + 0.05)], 'lampa-energii')
    n = 4 if lod else E.gesto(9, 2)
    r = 2.9
    luk = lambda x, d=0.0: [V(x, -(r + d) * math.cos(math.pi * i / n), ZD + 0.9 + (r + d) * math.sin(math.pi * i / n)) for i in range(n + 1)]
    S.loft([luk(RI + 0.4), luk(XT)], 'lakier', zamk=False, maty=lambda i, j: 'szklo-hali' if lod and 0 < j < n - 1 else 'lakier')
    S.loft([luk(XT), luk(XT, -0.3)], 'zloto', zamk=False, gl=False)
    S.grupa()
    if lod:
        S.f([V(XT + 0.3, r - 0.3, ZD + 0.05), V(XT + 0.3, -r + 0.3, ZD + 0.05)] + list(luk(XT + 0.3, -0.3)), 'rama')
    else:                                                   # jasny przedsionek: tu ludzie znikają z oczu
        S.wn = True
        S.f([V(XT + 2.2, r - 0.3, ZD + 0.05), V(XT + 2.2, -r + 0.3, ZD + 0.05)] + list(luk(XT + 2.2, -0.3)), 'okladzina')
        S.loft([luk(XT, -0.3), luk(XT + 2.2, -0.3)], 'lakier', zamk=False, gl=False)
        for s in (-1, 1):
            q = [V(XT, s * (r - 0.3), ZD + 0.05), V(XT + 2.2, s * (r - 0.3), ZD + 0.05), V(XT + 2.2, s * (r - 0.3), ZD + 0.9), V(XT, s * (r - 0.3), ZD + 0.9)]
            S.f(q if s < 0 else list(reversed(q)), 'lakier')
        S.wn = False
        B.lampa(*(S.M @ V(XT + 1.2, 0, ZD + 3.1)), moc=1.2)
    for s in (-1, 1):
        q = [V(XT, s * r, ZD - 0.6), V(RI + 0.4, s * r, ZD - 0.6), V(RI + 0.4, s * r, ZD + 0.9), V(XT, s * r, ZD + 0.9)]
        S.f(q if s < 0 else list(reversed(q)), 'lakier')
        q = [V(XT, s * (r - 0.3), ZD), V(XT, s * r, ZD), V(XT, s * r, ZD + 0.9), V(XT, s * (r - 0.3), ZD + 0.9)]
        S.f(q if s < 0 else list(reversed(q)), 'zloto')
        if not lod:
            for k in range(6):
                x0 = XT + 1.0 + k * 2.9
                q = [V(x0, s * (r + 0.06), ZD + 0.5), V(x0 + 2.4, s * (r + 0.06), ZD + 0.5), V(x0 + 2.4, s * (r - 0.02), ZD + 1.7), V(x0, s * (r - 0.02), ZD + 1.7)]
                S.tafla(q if s < 0 else [q[1], q[0], q[3], q[2]], 'szklo-hali')
    S.M = None


# ------------------------------------------------------------------------------------------------ statek
KADLUB = [(9.0, 4.4), (10.2, 6.6), (12.5, 8.0), (17.0, 8.9), (23.0, 9.0), (29.0, 8.4), (35.0, 6.9), (40.0, 4.9), (44.0, 2.7), (46.2, 1.2)]     # z nad płytą, promień


def statek(lod):
    """Prom kolonistów na czterech nogach; osobna część, bo przylatuje i odlatuje."""
    S = Ksztalt()
    M = P @ T(0, 0, ZD) @ Rz(KROK)                          # rampa ku hali
    S.M = M
    n = 14 if lod else 30
    zs = [9.0 + (46.2 - 9.0) * i / (7 if lod else 14) for i in range((7 if lod else 14) + 1)]
    r = lambda z: krzywa(KADLUB, z)
    S.toczona([(r(z), z) for z in zs], n, 'lakier')
    S.toczona([(1.2, 46.2), (0.7, 47.4), (0, 47.7)], 8, 'zloto', maty=['rama', 'zloto'])
    S.toczona([(0, 8.4), (3.6, 8.4), (4.4, 9.0)], n, 'rama')
    for z0, z1, m in ((14.0, 14.7, 'zloto'), (33.2, 33.9, 'zloto'), (24.0, 24.35, 'lampa-energii')):
        S.toczona([(r(z0) + 0.08, z0), (r(z1) + 0.08, z1)], n, m)
    for z in (17.2, 20.4, 26.0, 29.2):                      # rzędy okien
        if lod:
            S.toczona([(r(z) + 0.06, z), (r(z + 1.5) + 0.06, z + 1.5)], n, 'szklo')
            continue
        S.toczona([(r(z - 0.2) + 0.05, z - 0.2), (r(z + 1.7) + 0.05, z + 1.7)], n, 'rama')
        E.tafle_kolo(S, r(z) + 0.14, z, z + 1.5, 20, 'okno', M, r1=r(z + 1.5) + 0.14, luz=0.08)
        S.M = M
    for k in range(4):
        S.M = M @ Rz(k * 90 + 45)                           # nogi z amortyzatorem i stopą
        S.belka(V(7.6, 0, 13.0), V(14.6, 0, 1.2), 1.0, 1.2, 'lakier', kap=False)
        S.belka(V(4.4, 0, 9.8), V(13.4, 0, 2.6), 0.5, 0.5, 'metal')
        S.M = M @ Rz(k * 90 + 45) @ T(14.9, 0, 0)
        S.toczona([(2.1, 0.0), (2.1, 0.35), (0.9, 1.3)], 6 if lod else 12, 'rama', maty=['zloto', 'rama'])
        if not lod:
            S.M = M @ Rz(k * 90 + 45)
            for s in (-1, 1):
                S.belka(V(7.2, s * 2.6, 11.4), V(13.8, s * 0.3, 2.2), 0.36, 0.36, 'rama')
            if k:
                E.pletwa(S, M, k * 90, (10.5, 14.0, 19.0, 25.0), r, lambda z: r(z) + 2.6 * (1 - ((z - 10.5) / 14.5) ** 0.7), h0=0.5, h1=0.2)
            else:                                           # nad lukiem krótka, żeby nie przecinała wejścia
                E.pletwa(S, M, 0, (15.8, 17.2, 20.0, 25.0), r, lambda z: r(z) + 0.1 + 1.1 * math.sin(math.pi * (z - 15.8) / 9.2), h0=0.5, h1=0.2)
    if not lod:
        for k in range(8):                                  # linie płatów kadłuba
            S.M = M @ Rz(k * 45 + 22.5)
            E.pasek(S, [V(r(z), 0, z) for z in zs[2:]], 0.16, 'zloto' if k % 4 == 1 else 'rama', d=0.05)
    for k in range(1 if lod else 5):                        # dysze
        a = k * 72
        S.M = M @ (T(0, 0, 0) if lod else Rz(a) @ T(2.6, 0, 0))
        S.toczona([(3.4 if lod else 1.25, 6.6), (2.4 if lod else 0.75, 8.6)], 8 if lod else 10, 'metal')
        S.toczona([(2.4 if lod else 0.72, 8.4), (3.3 if lod else 1.2, 6.65)], 8 if lod else 10, 'rama')
    S.M = M
    # luk: jasny przedsionek w rękawie z kadłuba
    for y0, y1, z0, z1 in ((-2.2, -1.65, 10.2, 15.6), (1.65, 2.2, 10.2, 15.6), (-1.65, 1.65, 14.8, 15.6), (-1.65, 1.65, 10.2, 10.8)):
        S.skrzynka(6.4, 9.4, y0, y1, z0, z1, 'lakier', gora='zloto' if z1 > 15 else 'rama', spod='rama')
    S.grupa()
    S.wn = not lod
    x0, x1, y1, z0, z1 = 7.9, 9.38, 1.63, 10.82, 14.78
    S.f([V(x0, y1, z0), V(x0, -y1, z0), V(x0, -y1, z1), V(x0, y1, z1)][::-1], 'okladzina')
    for s in (-1, 1):
        q = [V(x0, s * y1, z0), V(x1, s * y1, z0), V(x1, s * y1, z1), V(x0, s * y1, z1)]
        S.f(list(reversed(q)) if s > 0 else q, 'lakier')
    S.f([V(x0, -y1, z1), V(x1, -y1, z1), V(x1, y1, z1), V(x0, y1, z1)][::-1], 'lakier')
    S.wn = False
    S.f([V(x0, -y1, z0), V(x1, -y1, z0), V(x1, y1, z0), V(x0, y1, z0)], 'rama')
    if not lod:
        B.lampa(*(M @ V(8.7, 0, 14.4)), moc=1.2)
    S.M = None
    B.dodaj(lod, 'ruch_statek', S)

    S = Ksztalt()                                           # klapa luku: otwarta jest daszkiem, w locie zamyka przedsionek
    S.M = M @ T(9.4, 0, 14.98) @ obrot_osi((0, 1, 0), -8)
    S.skrzynka(0.02, 4.15, -1.62, 1.62, 0.0, 0.16, 'lakier', spod='okladzina-3')
    if not lod:
        S.grupa()
        S.f([V(3.86, -1.62, 0.17), V(4.15, -1.62, 0.17), V(4.15, 1.62, 0.17), V(3.86, 1.62, 0.17)], 'zloto')
        S.f([V(1.0, 1.2, -0.01), V(1.25, 1.2, -0.01), V(1.25, -1.2, -0.01), V(1.0, -1.2, -0.01)], 'lampa-cicha')
    S.M = None
    B.dodaj(lod, 'ruch_klapa', S)

    S = Ksztalt()                                           # rampa ze stopniami: w locie wsunięta w kadłub
    S.M = M
    gora, dol = V(XR0, 0, 10.8), V(XR1, 0, 0.25)
    w = lambda u, y, d=0.0: gora.lerp(dol, u) + V(0, y, d)
    stopni = 1 if lod else 20
    for k in range(stopni):
        a, b, c = k / stopni, (k + (1.0 if lod else 0.86)) / stopni, (k + 1) / stopni
        S.grupa()
        S.f([w(a, -1.6), w(b, -1.6), w(b, 1.6), w(a, 1.6)], 'rama')
        if not lod:
            S.f([w(b, -1.6), w(c, -1.6), w(c, 1.6), w(b, 1.6)], 'metal')
    S.grupa()
    S.f([w(0, 1.6, -0.3), w(1, 1.6, -0.25), w(1, -1.6, -0.25), w(0, -1.6, -0.3)], 'okladzina-3')
    for s in (-1, 1):
        q = [w(0, s * 1.6, -0.3), w(1, s * 1.6, -0.25), w(1, s * 1.6), w(0, s * 1.6)]
        S.f(q if s < 0 else list(reversed(q)), 'zloto')
        if not lod:
            S.barierka([V(9.6, s * 1.45, 10.6), V(22.2, s * 1.45, 0.5)], h=1.1, co=4.2, r=0.05, srodkowa=False)
    S.M = None
    B.dodaj(lod, 'ruch_rampa', S)
    F = Ksztalt()                                           # płomienie: tylko w locie
    for k in range(1 if lod else 5):
        F.M = M @ (T(0, 0, 0) if lod else Rz(k * 72) @ T(2.6, 0, 0))
        q = 2.6 if lod else 1.0
        F.toczona([(0.0, -9.0), (0.55 * q, -3.0), (1.05 * q, 2.0), (0.95 * q, 6.7)], 7 if lod else 8, 'struga')
    F.M = None
    B.dodaj(lod, 'ruch_struga', F)
    if lod:
        return
    widac, w3 = NA_PLYCIE | 1 << LECI, M.to_3x3()
    B.ruch('ruch_statek', 'stan-przesuw', (PX, PY, ZD), (0, 0, 1), zakres=WYSOKO, cien=True, maska=widac, tylko=LECI, opis='Prom z kolonistami: położenie nad płytą podaje gra.')
    B.ruch('ruch_rampa', 'stan-przesuw', M @ gora, w3 @ (gora - dol), zakres=17.2, rodzic='ruch_statek', cien=True, maska=widac, tylko=LECI, nasycenie=WYSOKO / 20,
           opis='Rampa promu: w locie wsunięta w kadłub, wysuwa się na ostatnich 20 metrach.')
    B.ruch('ruch_klapa', 'stan-obrot', M @ V(9.4, 0, 14.98), w3 @ V(0, 1, 0), zakres=98.0, rodzic='ruch_statek', cien=True, maska=widac, tylko=LECI, nasycenie=WYSOKO / 20,
           opis='Klapa luku: na płycie jest daszkiem, w locie zamyka przedsionek.')
    B.ruch('ruch_struga', 'stan-przesuw', (PX, PY, ZD + 6), (0, 0, 1), zakres=WYSOKO, cien=False, maska=1 << LECI, tylko=LECI, opis='Płomienie silników, tylko w locie.')


def kolonisci(lod):
    """Czterdzieści osiem osób z walizkami: cztery grupy po trzy rzędy. Jedna postać to sześcioro kolonistów, więc grupa to 72 osoby, a ile
    grup wysiada, wybiera gospodarka (`stanyBudowli.js`). Ruch `stan-pochod` prowadzi każdego po rampie i chodniku; na początku wszyscy
    stoją w kadłubie, na końcu są za wylotem tunelu. W modelu stoją na chodniku, w komórkach co metr (`krok`)."""
    M = P @ T(0, 0, ZD) @ Rz(KROK)
    nachylenie = (10.8 - 0.25) / (XR1 - XR0)
    x0 = XR1 + 0.2 / nachylenie                             # tu płaszczyzna rampy schodzi do chodnika
    rzedy, stoi, znika = 12, 7.8, XT + 2.3                  # przód pierwszego rzędu na starcie, tył ostatniego na mecie
    if not lod:                                             # szerokie lampy z boków: każdy dostaje prawie tyle samo i nocą widać go w całej drodze
        for x in (x0 - 5, x0 + 6, x0 + 17):
            for y in (-7, 7):
                B.lampa(*(M @ V(x, y, 4.0)), moc=3.6, r2=45.0)
    for g in range(len(GRUPY)):
        S = Ksztalt()
        S.wn = True
        for rz in range(3):
            i = rzedy - 1 - g * 3 - rz                      # pierwsza grupa idzie przodem
            for tor in range(4):
                nr = i * 4 + tor
                waliz = (nr + i) % 2 == 0
                s = i + (0.72 + 0.1 * (los(nr) - 0.5) if waliz else 0.3 + 0.4 * los(nr))
                Q = M @ T(x0 + s, (tor - 1.5) * 0.72 + 0.14 * (los(nr + 90) - 0.5), 0.05) @ Rz(90 + 10 * (los(nr + 9) - 0.5))
                if lod:                                     # z daleka słupek w barwie ubrania, widoczny z każdej strony
                    S.M = Q
                    S.skrzynka(-0.23, 0.23, -0.14, 0.14, 0.0, 1.7, UBRANIA[(nr * 3 + 1) % 5], gora='rama')
                    S.M = None
                    continue
                czlowiek(S, Q, nr * 3 + 1)
                if waliz:                                   # walizka na kółkach za plecami
                    S.M = Q
                    S.skrzynka(-0.2, 0.2, 0.36, 0.6, 0.05, 0.66, 'ubranie-%d' % (1 + nr % 4), gora='rama')
                    S.M = None
        n = 'ruch_ludzie_%d' % (g + 1)
        B.dodaj(lod, n, S)
        if not lod:
            cofniecie = rzedy + x0 - stoi
            B.ruch(n, 'stan-pochod', M @ V(x0, 0, 0.05), M.to_3x3() @ V(1, 0, 0), zakres=cofniecie + znika - x0, krok=1.0, cofniecie=cofniecie, schody=x0 - XR0, nachylenie=nachylenie, cien=False,
                   maska=sum(1 << s for s in GRUPY[g:]), opis='Koloniści schodzą ze statku i idą do hali; postęp podaje gra.')


# ------------------------------------------------------------------------------------------------ hala przylotów
def hala(S, lod):
    n = 10 if lod else 24
    da = (A1 - A0) / n
    kat = [A0 + da * i for i in range(n + 1)]
    S.M = P
    if not lod:                                             # wnętrze: posadzka, strop ze światłem, taśmy bagażowe
        for i in range(2 * n):
            for r in (57.6, 62.5, 67.4):
                q = bieg(r, A0 + (A1 - A0) * (i + 0.5) / (2 * n), Z1 - 0.8)
                B.lampa(q.x, q.y, q.z)
        S.wn = True
        S.toczona([(RZ, ZP + 0.08), (RI, ZP + 0.08)], n, 'okladzina', a0=A0, a1=A1, gl=False, metry=124.0)
        S.toczona([(RI, Z1 - 0.45), (RZ, Z1 - 0.45)], n, 'okladzina-2', a0=A0, a1=A1, gl=False)
        for r in (57.6, 62.5, 67.4):
            S.toczona([(r - 0.3, Z1 - 0.5), (r + 0.3, Z1 - 0.5)], n, 'lampa', a0=A0 + 2, a1=A1 - 2, gl=False)
        S.wn = False
    # ściany piętra, wieniec stropu, attyka
    S.toczona([(RZ, Z1 - 0.45), (RZ, Z2)], n, 'lakier', a0=A0, a1=A1)
    S.toczona([(RI, Z2), (RI, Z1 - 0.45)], n, 'lakier', a0=A0, a1=A1)
    S.toczona([(RZ + 0.08, Z1 - 0.3), (RZ + 0.08, Z1 - 0.05)], n, 'zloto', a0=A0, a1=A1)
    S.toczona([(RI - 0.08, Z1 - 0.05), (RI - 0.08, Z1 - 0.3)], n, 'zloto', a0=A0, a1=A1)
    # dach: biała soczewka z okapem, złota krawędź, pas świetlików
    S.lukowa([(RI - 3.4, Z2 - 0.2), (RZ + 3.6, Z2 - 0.2), (RZ + 3.9, Z2 + 0.5), (RZ - 3.0, Z2 + 2.7), (RI + 3.0, Z2 + 2.7), (RI - 3.7, Z2 + 0.5)], A0 - 2.4, A1 + 2.4, n, 'lakier',
             maty={0: 'okladzina-2', 1: 'zloto', 5: 'zloto'}, konce='lakier')
    if not lod:
        S.toczona([(65.0, Z2 + 2.72), (60.0, Z2 + 2.72)], n, 'rama', a0=A0 + 3, a1=A1 - 3, gl=False)
    S.M = None
    for i in range(1, n) if not lod else ():                # szwy płatów dachu
        S.M = P @ Rz(kat[i])
        pr = [(RZ + 3.92, Z2 + 0.5), (RZ - 3.0, Z2 + 2.74), (RI + 3.0, Z2 + 2.74), (RI - 3.72, Z2 + 0.5)]
        S.loft([[V(r, -0.11, z + 0.04), V(r, 0.11, z + 0.04)] for r, z in pr], 'zloto' if i % 6 == 0 else 'rama', zamk=False)
    S.M = None
    for i in range(n):
        a, b = kat[i], kat[i + 1]
        l_ = 0.03 if not lod else 0.0
        a_, b_ = a + da * l_, b - da * l_
        # świetliki
        if 0 < i < n - 1:
            u, v = (a + 0.25, b - 0.25)
            S.tafla([bieg(64.7, u, Z2 + 2.85), bieg(64.7, v, Z2 + 2.85), bieg(60.3, v, Z2 + 2.85), bieg(60.3, u, Z2 + 2.85)], 'szklo-hali')
        # parter: prawdziwe szkło od ulicy i od płyty, wejścia od ulicy
        wejscie = not lod and i in (6, 11, 16)
        tunel = abs((a + b) / 2 - KROK) < da * 0.8
        szk = 'szklo-hali' if lod else 'szyba'
        if not wejscie:
            S.tafla([bieg(RZ, a_, ZP + 0.3), bieg(RZ, b_, ZP + 0.3), bieg(RZ, b_, Z1 - 0.5), bieg(RZ, a_, Z1 - 0.5)], szk)
        if not tunel:
            S.tafla([bieg(RI, b_, ZP + 0.3), bieg(RI, a_, ZP + 0.3), bieg(RI, a_, Z1 - 0.5), bieg(RI, b_, Z1 - 0.5)], szk)
        else:
            S.grupa()
            S.f([bieg(RI, b, ZP), bieg(RI, a, ZP), bieg(RI, a, Z1 - 0.45), bieg(RI, b, Z1 - 0.45)], 'lakier')
    # okna piętra
    for i in range(0, n, 1 if not lod else 5):
        a, b = kat[i], kat[min(n, i + (1 if not lod else 5))]
        E.wstega(S, lod, [xy(RZ, a + (b - a) * u) for u in ((0.04, 0.5, 0.96) if not lod else (0.02, 0.98))], Z1 + 1.1, Z2 - 1.3)
        E.wstega(S, lod, [xy(RI, b - (b - a) * u) for u in ((0.04, 0.5, 0.96) if not lod else (0.02, 0.98))], Z1 + 1.1, Z2 - 1.3)
    # szczyty hali
    for a, s in ((A0, -1), (A1, 1)):
        q = [bieg(RI, a, ZP), bieg(RZ, a, ZP), bieg(RZ, a, Z2), bieg(RI, a, Z2)]
        S.grupa()
        S.f(q if s < 0 else list(reversed(q)), 'okladzina')
        p0, p1 = (xy(RI + 2.5, a), xy(RZ - 2.5, a)) if s < 0 else (xy(RZ - 2.5, a), xy(RI + 2.5, a))
        E.okna(S, lod, p0, p1, 1.5, 5.6, 5, 'szklo-hali')
        E.okna(S, lod, p0, p1, Z1 + 1.1, Z2 - 1.3, 5)
    # słupy: ciemne w linii szkła, białe ukośne pod okapem
    for i, a in enumerate(kat):
        for r in (RZ, RI):
            S.M = na_luku(r, a)
            S.belka(V(0, 0, ZP), V(0, 0, Z1 - 0.45), 0.5, 0.42, 'rama')
        if i % 2 == 0 or lod:
            S.M = P @ Rz(a)
            S.belka(V(RZ + 2.2, 0, ZP), V(RZ + 3.0, 0, Z2 - 0.2), 0.55, 0.7, 'lakier')
    S.M = None
    if lod:
        return
    for i in (6, 11, 16):                                   # wejścia od ulicy
        a = (kat[i] + kat[i + 1]) / 2
        w = RZ * math.sin(da / 2 * RAD)
        S.M = na_luku(RZ * math.cos(da / 2 * RAD), a) @ Rz(90)
        S.grupa()
        S.f([V(-w, 0, ZP + 4.4), V(w, 0, ZP + 4.4), V(w, 0, Z1 - 0.45), V(-w, 0, Z1 - 0.45)], 'lakier')
        for s in (-1, 1):
            x0, x1 = sorted((s * w, s * 2.0))
            S.f([V(x0, 0, ZP), V(x1, 0, ZP), V(x1, 0, ZP + 4.4), V(x0, 0, ZP + 4.4)], 'lakier')
        S.M = None
        E.portal(S, B, 0, na_luku(RZ + 1.1, a) @ Rz(90), glebia=1.4, w=2.2, zg=3.4)
    # wnętrze hali: taśmy bagażowe, punkty informacji, ludzie
    S.wn = True
    for k, a in enumerate((-66, -44, -8, 10)):
        S.M = na_luku(63.0, a, ZP + 0.08) @ Rz(90)
        ob = [(6.0 + 1.5 * math.cos(t), 1.5 * math.sin(t)) for t in (math.pi * (-0.5 + i / 4) for i in range(5))] + [(-6.0 - 1.5 * math.cos(t), -1.5 * math.sin(t)) for t in (math.pi * (-0.5 + i / 4) for i in range(5))]
        S.loft([[V(*p, z) for p in ob] for z in (0, 0.55)], 'lakier', kap1='rama')
        S.skrzynka(-5.5, 5.5, -0.35, 0.35, 0.55, 1.3, 'lakier', gora='zloto')
        for j in range(6):
            x = -5.0 + j * 2.0 + los(j + k * 9) * 0.6
            S.skrzynka(x - 0.35, x + 0.35, -1.3, -0.75, 0.55, 1.05, 'ubranie-%d' % (1 + (j + k) % 4), gora='rama')
    S.M = None
    for k, a in enumerate((-55, -26, 1)):
        S.M = na_luku(66.0, a, ZP + 0.08)
        S.toczona([(1.7, 0), (1.7, 1.1), (1.25, 1.1)], 12, 'lakier', maty=['lakier', 'zloto'])
        S.toczona([(0.18, 0), (0.18, 3.6)], 6, 'rama')
        S.toczona([(0.9, 3.2), (0.9, 4.0)], 10, 'lampa-energii')
    S.M = None
    for k in range(34):
        a, r = A0 + 5 + (A1 - A0 - 10) * (k + 0.7 * los(k)) / 34, 56.2 + 12.4 * los(k + 70)
        if abs((r - 63.0)) < 2.4 and min(abs(a - q) for q in (-66, -44, -8, 10)) < 7.5:
            r = 57.4 + 1.4 * los(k + 3)
        czlowiek(S, na_luku(r, a, ZP + 0.08) @ Rz(360 * los(k + 21)), k, 0, walizka=k % 3 == 0)
    S.wn = False


# ------------------------------------------------------------------------------------------------ wieża kontroli, zbiorniki
def wieza(S, lod):
    M = T(-60.0, 60.0)
    S.M = M
    n = 12 if lod else 24
    prof = [(ZP, 7.4), (3.0, 5.4), (8.0, 3.9), (18.0, 3.1), (34.0, 2.9), (41.0, 3.4)]
    zs = (ZP, 4.0, 12.0, 34.0, 41.0) if lod else (ZP, 1.8, 3.6, 6.0, 9.5, 16.0, 26.0, 36.0, 41.0)
    S.toczona([(krzywa(prof, z), z) for z in zs], n, 'lakier')
    S.toczona([(3.4, 41.0), (6.4, 43.4), (7.6, 44.4), (7.7, 45.0)], n, 'lakier', maty=['lakier', 'lakier', 'zloto'])
    S.toczona([(7.3, 45.0), (7.9, 48.6)], n, 'rama')
    S.toczona([(7.7, 45.0), (7.3, 45.0)], n, 'rama', gl=False)
    E.tafle_kolo(S, 7.45, 45.25, 48.4, 12 if lod else 16, 'szklo-hali', M, r1=8.0, luz=0.04)
    S.M = M
    S.toczona([(7.9, 48.6), (8.7, 48.7), (8.7, 49.1), (6.0, 50.4), (2.2, 51.0), (0, 51.0)], n, 'lakier', maty=['lakier', 'zloto', 'lakier', 'lakier', 'rama'])
    S.toczona([(krzywa(prof, 30.0) + 0.06, 30.0), (krzywa(prof, 30.7) + 0.06, 30.7)], n, 'lampa-energii')
    if not lod:
        for k in range(6):
            E.pletwa(S, M, k * 60 + 30, (ZP, 2.4, 6.0, 11.0), lambda z: krzywa(prof, z), lambda z: krzywa([(ZP, 10.4), (2.4, 7.6), (6.0, 5.2), (11.0, 3.8)], z), h0=0.6, h1=0.2)
            S.M = M @ Rz(k * 60)
            E.pasek(S, [V(krzywa(prof, z), 0, z) for z in (9.5, 16, 26, 36, 41)] + [V(6.4, 0, 43.4), V(7.6, 0, 44.4)], 0.2, 'zloto' if k % 3 == 0 else 'rama', d=0.06)
        S.M = M
        S.toczona([(0.4, 51.0), (0.25, 54.6), (0, 54.6)], 6, 'rama')
        S.M = None
        B.punkt('M_lampa_ostrz_1', (-60.0, 60.0, 54.6))
        E.portal(S, B, 0, M @ Rz(45) @ T(0, -7.2), glebia=2.6, w=1.9, zg=3.2, wejscie=None)
    S.M = None
    K = Ksztalt()
    K.M = M @ T(0, 0, 52.4)
    K.lukowa([(2.9, -0.7), (3.12, -0.7), (3.12, 0.8), (2.9, 0.8)], -52, 52, 4 if lod else 8, 'lakier', maty={3: 'metal'}, konce='zloto')
    K.belka(V(0, 0, 0), V(2.95, 0, 0), 0.24, 0.2, 'rama')
    B.dodaj(lod, 'ruch_radar', K)
    if not lod:
        B.ruch('ruch_radar', 'obrot', M @ V(0, 0, 52.4), (0, 0, 1), okres=5.5, cien=False, opis='Radar na wieży kontroli.')


def zbiorniki(S, lod):
    for x, y, r, h in ((56.5, 65.0, 6.6, 17.0), (41.0, 67.4, 5.4, 14.0), (66.6, 51.0, 5.2, 13.0)):
        E.zbiornik(S, lod, x, y, r, h, n=22, pas=0.72)
    if lod:
        return
    E.rurociag(S, 0, [V(56.5, 57.8, 1.6), V(56.5, 52.4, 1.6), V(29.0, 52.4, 1.6), V(23.5, 46.4, 2.6)], 0.55, kolnierze=False, obejmy=[(1, 0.25), (1, 0.75)])
    E.rurociag(S, 0, [V(41.0, 61.6, 1.6), V(41.0, 53.0, 1.6)], 0.45, kolnierze=False, obejmy=[(0, 0.5)])
    S.barierka([V(47.6, 57.0, ZP), V(33.4, 57.0, ZP), V(33.4, 74.0, ZP)], h=1.2, co=7.0, r=0.06, srodkowa=False)


def skrzynie(S, lod):
    """Plac bagażowy: skrzynie kolonistów w dwóch rzędach."""
    for k in range(14):
        x, y = -66.0 + (k % 7) * 4.6, -50.4 + (k // 7) * 5.4
        h = 2.6 if (k * 5) % 3 else 5.2
        S.skrzynka(x - 1.9, x + 1.9, y - 2.2, y + 2.2, ZP, ZP + h, ('lakier', 'okladzina-2', 'zloto', 'metal')[(k * 3) % 4], gora='rama', f=0.0 if lod else 0.14)
        if not lod:
            S.skrzynka(x - 1.94, x + 1.94, y - 2.24, y + 2.24, ZP + h * 0.42, ZP + h * 0.5, 'rama', gora='brak')


def reszta(S, lod):
    E.plac(S, B, lod, 156, 156, wjazdy=[(27.0, 36.0), (56.0, 65.0)], oczko=13.0, r=6.0, plamy=[xy(75.4, a) + (5.2,) for a in (-54.0, -32.3, -10.7)],
           latarnie=[(20.0, -73.4, 180, 7.6), (46.0, -72.6, 180, 7.6), (75.6, -46.0, -90, 7.4), (75.6, -20.0, -90, 7.0), (75.4, 34.0, -90, 7.0), (-31.0, -45.4, 180, 7.0), (-68.0, -18.0, 90, 7.2), (-72.6, 24.0, 90, 6.6), (-24.0, 71.6, 0, 6.8), (16.0, 71.0, 0, 6.8), (-52.0, -69.0, 180, 7.2)])
    # trawniki: przed halą wzdłuż ulicy i w lewym rogu wokół placu bagażowego
    E.trawnik(S, lod, E.obly(-74.6, -24.0, -74.6, -58.0, 3.0, 1 if lod else 3))
    E.trawnik(S, lod, E.obly(-18.0, 24.4, -75.0, -69.4, 2.4, 1 if lod else 3))
    E.trawnik(S, lod, E.obly(66.8, 75.0, -4.0, 26.0, 3.0, 1 if lod else 3))
    for k, (x, y, q, h) in enumerate(((-70.0, -70.0, 2.0, 1.8), (-64.0, -63.0, 1.5, 1.3), (-56.0, -71.0, 1.7, 1.5), (-45.0, -62.4, 1.6, 1.4), (-36.0, -70.4, 2.0, 1.7), (-28.0, -62.0, 1.4, 1.2), (70.6, 0.6, 1.5, 1.3), (71.0, 9.0, 1.9, 1.7), (70.4, 19.0, 1.5, 1.3))):      # krzewy
        E.krzew(S, lod, x, y, q, k)
    if lod:
        return
    B.punkt('M_wjazd_1', (31.5, -76.0, ZP), (0, -1, 0), szerokosc=9.0, wysokosc=6.0)
    B.punkt('M_wjazd_2', (60.5, -76.0, ZP), (0, -1, 0), szerokosc=9.0, wysokosc=6.0)
    for k in range(6):
        a = KROK + k * 60
        B.punkt('M_lampa_ostrz_%d' % (k + 2), bieg(RD + 0.1, a + 14, ZD + 0.1))
    S.skrzynka(-15.6, 22.0, -73.0, -71.4, ZP, ZP + 1.1, 'zywoplot', gora='zywoplot-2')
    # podjazd przed halą: łuk z pasami i trzy lekkie wiaty
    S.M = P
    S.toczona([(RZ + 5.2, ZP + 0.03), (RZ + 4.9, ZP + 0.03)], 30, 'zloto', a0=A0 + 14, a1=A1 - 16, gl=False)
    for k in range(9):
        S.toczona([(RZ + 9.2, ZP + 0.03), (RZ + 8.95, ZP + 0.03)], 2, 'zloto', a0=-60 + k * 7, a1=-57 + k * 7, gl=False)
    S.M = None


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, plyta, hala, wieza, zbiorniki, skrzynie):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'port-kolonistow', S)
    statek(lod)
    kolonisci(lod)
zapisz(B, OUT)
