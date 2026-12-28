# -*- coding: utf-8 -*-
"""RATUSZ miasta Terra Nova (budowla osobna, działka 104 × 104 m, `tn-bo-ratusz`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/ratusz.py -- <katalog oddania>

Gmach w kształcie podkowy obejmuje plac. W środku pod szklaną kopułą widać salę obrad: rzędy radnych w półkolu, prezydium i obracającą się
świetlną makietę miasta. Z tyłu stoi wieża z zegarem na cztery strony, a przed schodami wielki zegar kwiatowy, czytelny z góry.

Wszystkie wskazówki pokazują godzinę miasta: `ruch_godzina*` i `ruch_minuta*` jadą ze stanu gry (`stanyBudowli.js`), w spoczynku stoją na
10:10. Stan 0 i 2 — rada obraduje, 1 — sala pusta, został robot, który sprząta. W czterech narożach jest miejsce na wydziały (`M_modul_*`).
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix  # noqa: E402
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V, krzywa  # noqa: E402
import tn_elementy as E  # noqa: E402
import tn_zielen  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402
from tn_roboty import RZUT, _slup, czlowiek  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('23', 'ratusz', 'Ratusz', (104.0, 104.0), 88.0, (14000, 2800))
CY, RI, RO, A0, A1, HS = 8.0, 29.5, 42.0, -30.0, 210.0, 15.5      # podkowa: środek, promienie, kąty, wysokość
WY = 35.5                                                   # wieża
KY, KR, ZK = 8.0, 13.0, 2.7                                 # sala obrad: środek, promień, poziom podłogi
ZX, ZY, ZR = 0.0, -30.0, 12.0                               # zegar kwiatowy
WJAZD = (-8.0, 8.0)
C = T(0, CY)
los = lambda k: math.fmod(abs(math.sin((k + 0.37) * 91.17) * 43758.5453), 1.0)
bieg = lambda r, a, z, y=CY: V(r * math.cos(a * RAD), y + r * math.sin(a * RAD), z)


# ------------------------------------------------------------------------------------------------ podkowa
def skrzydla(S, lod):
    n, zaok = 14 if lod else 40, 2.2
    d = zaok / ((RI + RO) / 2) / RAD
    a0, a1 = A0 + d, A1 - d
    S.M = C
    S.lukowa([(RO, ZP), (RO, HS - 0.9), (RO - 0.3, HS - 0.25), (RO - 0.9, HS), (RI + 0.9, HS), (RI + 0.3, HS - 0.25), (RI, HS - 0.9), (RI, ZP)], A0, A1, n, 'lakier', maty={7: None}, zaok=zaok, zaok_n=1 if lod else 3)
    # dach: ogród w białym krawężniku, wzdłuż placu linia światła, która nocą rysuje podkowę
    S.toczona([(RI + 1.5, HS + 0.06), (RI + 1.08, HS + 0.06)], n, 'lampa-cicha', a0=a0, a1=a1, gl=False)
    S.toczona([(RO - 3.0, HS + 0.02), (RO - 3.0, HS + 0.3), (RO - 3.35, HS + 0.3), (RO - 3.35, HS + 0.2), (RI + 3.75, HS + 0.2), (RI + 3.75, HS + 0.3), (RI + 3.4, HS + 0.3), (RI + 3.4, HS + 0.02)] if not lod else
              [(RO - 3.35, HS + 0.25), (RI + 3.75, HS + 0.25)], n, 'okladzina-2', maty=['okladzina-2', 'okladzina-2', None, 'murawa-1', None, 'okladzina-2', 'okladzina-2'] if not lod else ['murawa-1'], a0=a0 + 3, a1=a1 - 3, gl=False)
    S.M = None
    for k in range(9):                                      # krzewy w ogrodzie na dachu (nad wieżą ich nie ma)
        a = a0 + 9 + (a1 - a0 - 18) * k / 8
        if abs(a - 90) > 15:
            p = bieg((RI + RO) / 2 + (1.6 if k % 2 else -1.4), a, HS + 0.2)
            tn_zielen.krzew(lod, p.x, p.y, p.z, 1.25, k)
    # trzy piętra okien po obu stronach, na granicach pól białe pilastry
    da = (a1 - a0) / n
    pietra = ((1.1, 4.5), (5.7, 8.7), (9.7, 12.7))
    for r, s in ((RI, -1), (RO, 1)):
        for z0, z1 in pietra:
            if not lod:
                q = [(r + s * 0.05, z0 - 0.2), (r + s * 0.05, z1 + 0.2)]
                S.M = C
                S.toczona(q if s > 0 else q[::-1], n, 'rama', a0=a0, a1=a1, gl=False)
                S.M = None
            for i in range(n):
                sr = a0 + da * (i + 0.5)
                if abs(sr - 90) < (13 if s < 0 else 0):      # tu wchodzi wieża
                    continue
                u = 0.0 if lod else 0.07
                a, b = a0 + da * (i + u), a0 + da * (i + 1 - u)
                if s < 0:
                    a, b = b, a
                S.tafla([bieg(r + s * 0.12, a, z0), bieg(r + s * 0.12, b, z0), bieg(r + s * 0.12, b, z1), bieg(r + s * 0.12, a, z1)], 'okno')
        if lod:                                             # pilastry z daleka: same białe paski, w tych samych miejscach
            for i in range(41):
                a = a0 + (a1 - a0) * i / 40
                if s > 0 or abs(a - 90) > 13:
                    u, w = (a - 0.42, a + 0.42) if s > 0 else (a + 0.6, a - 0.6)
                    S.f([bieg(r + s * 0.5, u, ZP), bieg(r + s * 0.5, w, ZP), bieg(r + s * 0.5, w, 13.2), bieg(r + s * 0.5, u, 13.2)], 'lakier')
            continue
        S.M = C
        q = [(r + s * 0.08, 13.35), (r + s * 0.08, 13.6)]
        S.toczona(q if s > 0 else q[::-1], n, 'zloto', a0=a0, a1=a1, gl=False)
        for i in range(n + 1):
            a = a0 + da * i
            if s < 0 and abs(a - 90) < 13:
                continue
            S.M = C @ Rz(a)
            x0, x1 = (r - 0.1, r + 0.55) if s > 0 else (r - 0.55, r + 0.1)
            S.skrzynka(x0, x1, -0.3, 0.3, ZP, 13.2, 'lakier', boki={'W' if s > 0 else 'E': None})
        S.M = None

    # okna na końcach skrzydeł
    for a, zn in ((A0, 1), (A1, -1)):
        u, w = bieg(RI + 3.0, a, 0), bieg(RO - 3.0, a, 0)
        for z0, z1 in pietra:
            E.okna(S, lod, *(((u.x, u.y), (w.x, w.y)) if zn > 0 else ((w.x, w.y), (u.x, u.y))), z0, z1, 1 if lod else 2)


# ------------------------------------------------------------------------------------------------ wieża
def tarcza(S, lod, k):
    """Tarcza zegara na boku `k` głowicy wieży; Z układu patrzy na zewnątrz, Y w górę."""
    M = T(0, WY, 60.8) @ Rz(k * 90) @ T(0, -6.62, 0) @ Matrix.Rotation(90 * RAD, 4, 'X')
    S.M = M
    n = 12 if lod else 22
    S.toczona([(5.0, 0.0), (5.0, 0.3), (4.55, 0.3), (0, 0.14)], n, 'zloto', maty=['rama', 'zloto', 'lampa-biala'])
    for h in range(0, 12, 3 if lod else 1):
        S.M = M @ Rz(-h * 30)
        w, a = (0.26, 3.2) if h % 3 == 0 else (0.13, 3.7)
        S.f([V(-w, a, 0.34), V(w, a, 0.34), V(w, 4.35, 0.34), V(-w, 4.35, 0.34)], 'rama')
    S.M = None
    return M


def wskazowki(lod, M, nazwa, g, m, z, grub, mat):
    """Para wskazówek ustawiona na 10:10 w płaszczyźnie XY układu M; `g`, `m` — (długość, połowa szerokości)."""
    for rodzaj, kat, zakres, (dl, w), zz in (('godzina', -(10 + 10 / 60) * 30, -720.0, g, z), ('minuta', -60.0, -8640.0, m, z + grub * 1.25)):
        K = Ksztalt()
        K.M = M @ Rz(kat)
        ob = [(w * 0.7, -dl * 0.16), (w, dl * 0.72), (0.0, dl), (-w, dl * 0.72), (-w * 0.7, -dl * 0.16)]
        K.loft([[V(x, y, zz) for x, y in ob], [V(x, y, zz + grub) for x, y in ob]], mat, gl=False, kap1=mat)
        if rodzaj == 'minuta':
            K.M = M
            K.toczona([(w * 1.9, zz), (w * 1.9, zz + grub * 1.6), (0, zz + grub * 2.0)], 5 if lod else 10, 'zloto')
        n = 'ruch_%s_%s' % (rodzaj, nazwa)
        B.dodaj(lod, n, K)
        if not lod:
            B.ruch(n, 'stan-obrot', M @ V(0, 0, 0), M.to_3x3() @ V(0, 0, 1), zakres=zakres, cien=False, opis='Wskazówka: %s miasta.' % rodzaj)


def wieza(S, lod):
    M = T(0, WY)
    pr = [(ZP, 8.8), (14.0, 7.7), (30.0, 6.5), (44.0, 5.95), (52.6, 5.85)]
    r = lambda z: krzywa(pr, z)
    zs = [ZP, 15.0, 27.0, 39.0, 52.6] if not lod else [ZP, 16.0, 16.0 + 35.6 / 3, 16.0 + 71.2 / 3, 52.6]
    n = 12 if lod else 24
    S.M = M
    S.toczona([(r(z), z) for z in zs], n, 'lakier', faza=15 if lod else 0)      # z daleka pośrodku pasa szkła leży płaska ściana
    S.toczona([(r(52.6), 52.6), (6.45, 54.5)], n, 'okladzina-2')
    S.M = None
    # cztery szklane pasy i osiem białych przypór
    k = 3 if lod else 9
    for b in range(4):
        for i in range(k):
            z0, z1 = 16.0 + 35.6 * i / k, 16.0 + 35.6 * (i + (1 if lod else 0.93)) / k
            q = 13.5 if lod else 17.0
            a, c = b * 90 + 90 - q, b * 90 + 90 + q
            e = 1.02 if lod else 1.03
            if not lod:
                S.tafla([bieg(r(z0) * 1.015, a - 1, z0, WY), bieg(r(z0) * 1.015, c + 1, z0, WY), bieg(r(z1) * 1.015, c + 1, z1 + 0.3, WY), bieg(r(z1) * 1.015, a - 1, z1 + 0.3, WY)], 'rama')
            for h in range(1 if lod else 2):
                u = a + (c - a) * h / (1 if lod else 2) + (0 if lod else 0.6)
                w = a + (c - a) * (h + 1) / (1 if lod else 2) - (0 if lod else 0.6)
                S.tafla([bieg(r(z0) * e, u, z0, WY), bieg(r(z0) * e, w, z0, WY), bieg(r(z1) * e, w, z1, WY), bieg(r(z1) * e, u, z1, WY)], 'okno')
    for b in range(4 if lod else 8):
        a = b * 90 + 45 if lod else 22.5 + b * 45
        if lod:
            S.M = M @ Rz(a)
            S.loft([[V(r(z) - 0.2, -0.8, z), V(r(z) + 1.5 * (1 - z / 70), -0.5, z), V(r(z) + 1.5 * (1 - z / 70), 0.5, z), V(r(z) - 0.2, 0.8, z)] for z in (ZP, 27.0, 52.6)], 'lakier', zamk=False)
            S.M = None
        else:
            E.pletwa(S, M, a, [ZP, 10.0, 22.0, 36.0, 54.8], lambda z: r(min(z, 52.6)), lambda z: r(min(z, 52.6)) + 1.9 - 1.25 * z / 54.8, h0=0.62, h1=0.34)
    # głowica z zegarem
    S.M = M
    S.skrzynka(-6.6, 6.6, -6.6, 6.6, 54.4, 67.2, 'lakier', gora='okladzina-2', f=0.0 if lod else 0.9, spod='okladzina-2')
    if not lod:
        for z in (55.1, 66.0):
            E.pas_sciany(S, E.obly(-6.6, 6.6, -6.6, 6.6, 0.9, 1), z, z + 0.24, 0.07, 'zloto', zamk=True)
    S.M = None
    for k in range(4):
        wskazowki(lod, tarcza(S, lod, k), 'nesw'[k], (2.75, 0.30), (4.05, 0.20), 0.44, 0.10, 'rama')
    # latarnia, żebra korony i iglica
    S.M = M
    S.toczona([(4.0, 67.2), (4.0, 68.0)], 8 if lod else 16, 'rama')
    S.toczona([(4.3, 72.6), (3.9, 73.5), (0.5, 75.2)] if not lod else [(4.2, 72.6), (0.4, 75.2)], 8 if lod else 16, 'lakier')
    S.toczona([(3.5, 72.62), (4.3, 72.6)], 8 if lod else 16, 'okladzina-2', gl=False)
    S.M = None
    E.tafle_kolo(S, 3.6, 68.0, 72.6, 4 if lod else 8, 'szklo-hali', M, luz=0.0 if lod else 0.05)
    for b in range(4 if lod else 8):
        a = b * 90 + 45 if lod else b * 45 + 22.5
        q = lambda rr, z: bieg(rr, a, z, WY)
        P = [q(6.4, 67.0), q(6.1, 71.0), q(4.4, 75.4), q(1.6, 78.6), q(0.25, 80.6)]
        for u, w in zip(P[::2] if lod else P, P[2::2] if lod else P[1:]):
            S.belka(u, w, 0.42, 0.42, 'zloto')
    S.os(V(0, WY, 75.0), V(0, WY, 86.6), 0.42, 0.06, 4 if lod else 6, 'zloto')
    if not lod:
        B.punkt('M_lampa_ostrz_1', (0, WY, 86.4))
    # wejście do wieży od placu
    E.portal(S, B, lod, T(0, WY - 10.0), glebia=2.0, w=2.6, zg=4.4, wejscie=None)


# ------------------------------------------------------------------------------------------------ sala obrad
KOPULA = [(KR, 1.1), (12.35, 3.9), (10.2, 6.6), (6.8, 8.6), (2.7, 9.6)]


def sala(S, lod):
    M = T(0, KY)
    n = 12 if lod else 40
    S.M = M
    if lod:
        S.toczona([(17.0, ZP), (17.0, ZK), (KR, ZK), (KR, ZK + 1.1)], n, 'lakier', maty=['okladzina-2', 'nawierzchnia', 'lakier'])
        for (r0, z0), (r1, z1) in zip(KOPULA[::2], KOPULA[2::2]):
            E.tafle_kolo(S, r0, ZK + z0, ZK + z1, 8, 'szklo-hali', M, r1=r1, luz=0.0)
        S.M = M
        S.toczona([(2.8, ZK + 9.55), (0, ZK + 10.4)], 8, 'zloto-ciche')
        S.M = None
        S.loft([[V(-7, KY - 21.4, ZP), V(7, KY - 21.4, ZP)], [V(-7, KY - 16.6, ZK + 0.02), V(7, KY - 16.6, ZK + 0.02)]], 'okladzina-2', zamk=False)
        E.portal(S, B, 1, T(0, KY - KR - 1.6), glebia=2.4, w=2.6, zg=4.2, z=ZK)
        return
    S.toczona([(17.05, ZP), (17.05, ZP + 0.35), (17.0, ZP + 0.35), (17.0, ZK - 0.5), (17.05, ZK - 0.5), (17.05, ZK - 0.3), (16.75, ZK), (KR + 0.25, ZK), (KR + 0.25, ZK + 0.95), (KR - 0.1, ZK + 1.1)], n, 'lakier',
              maty=['rama', None, 'okladzina-2', None, 'zloto', 'lakier', 'nawierzchnia', 'lakier', 'lakier'])
    # kopuła: tafle prawdziwego szkła, białe żebra, złoty zwornik
    m = 20
    for (r0, z0), (r1, z1) in zip(KOPULA, KOPULA[1:]):
        E.tafle_kolo(S, r0, ZK + z0, ZK + z1, m, 'szyba', M, r1=r1, luz=0.03)
    for k in range(m):
        P = [bieg(r + 0.06, k * 360 / m, ZK + z, KY) for r, z in KOPULA]
        if k % 2:                                           # co drugie żebro cienkie i tylko do połowy
            for u, w in zip(P[:2], P[1:3]):
                S.belka(u, w, 0.14, 0.14, 'lakier')
        else:
            for u, w in zip(P, P[1:]):
                S.belka(u, w, 0.3, 0.34, 'lakier')
    S.M = M
    for r, z in KOPULA[1:3]:
        S.toczona([(r + 0.1, ZK + z - 0.1), (r + 0.1, ZK + z + 0.1)], m, 'lakier', gl=False)
    S.toczona([(2.95, ZK + 9.35), (2.95, ZK + 9.75), (2.3, ZK + 10.1), (0.5, ZK + 10.5), (0.18, ZK + 12.4), (0, ZK + 12.4)], 14, 'zloto', maty=['zloto', 'zloto-ciche', 'zloto-ciche', 'zloto', 'zloto'])
    S.M = None
    # schody od frontu między białymi policzkami
    for i in range(8):
        S.skrzynka(-7.0, 7.0, KY - 21.4 + i * 0.6, KY - 15.0, ZP + i * 0.3, ZP + (i + 1) * 0.3 - 0.02, 'okladzina-2', gora='nawierzchnia', boki=dict(N=None, E=None, W=None))
    for x in (-7.5, 7.5):
        S.loft([[V(x - 0.5, y, ZP), V(x + 0.5, y, ZP), V(x + 0.5, y, z), V(x - 0.5, y, z)] for y, z in ((KY - 21.8, 1.1), (KY - 15.1, ZK + 0.9))][::-1], 'lakier', gl=False, kap1='zloto', kap0='lakier')
    E.portal(S, B, 0, T(0, KY - KR - 1.9), glebia=2.6, w=2.6, zg=4.2, z=ZK)
    wnetrze(S)


def radny(S, x, y, kat, z, nr):
    """Radny w ławie: tułów i głowa nad pulpitem."""
    u = ('ubranie-1', 'ubranie-4', 'ubranie-2', 'ubranie-3', 'okladzina-3', 'rama')[nr % 6]
    S.M = T(x, y, z) @ Rz(kat)
    _slup(S, RZUT(0.45, 0.2, 0.15), RZUT(1.18, 0.27, 0.15), u, kap=u)
    _slup(S, RZUT(1.22, 0.1, 0.11), RZUT(1.48, 0.11, 0.12), 'skora', kap='rama' if nr % 3 else 'ubranie-4')
    S.M = None


def wnetrze(S):
    """Pod szkłem: półkole ław wznosi się od mównicy, prezydium pod godłem, na środku świetlna makieta miasta."""
    M = T(0, KY)
    F = T(0, KY + 4.2)                                      # środek półkola ław
    for k in range(6):
        a = k * 60 + 30
        B.lampa(8.5 * math.cos(a * RAD), KY + 8.5 * math.sin(a * RAD), ZK + 6.0)
    B.lampa(0, KY + 1.5, ZK + 7.5, 1.6)
    S.wn = True
    S.M = M
    S.toczona([(KR - 0.1, ZK + 0.04), (0, ZK + 0.04)], 24, 'dywan-granat', gl=False)
    S.toczona([(KR - 0.12, ZK + 1.1), (KR - 0.12, ZK)], 24, 'okladzina-2', gl=False)
    ludzie = Ksztalt()
    ludzie.wn = True
    nr = 0
    for i, (r, ile, pol) in enumerate(((4.6, 6, 66), (6.8, 9, 70), (9.0, 12, 70), (11.2, 13, 60))):
        h = ZK + 0.06 + 0.42 * i
        a0, a1 = 270 - pol - 6, 270 + pol + 6
        S.M = F
        S.toczona([(r + 1.55, h), (r - 0.65, h), (r - 0.65, h - 0.42)], 14, 'okladzina-3', maty=['dywan-granat', 'okladzina-2'], a0=a0, a1=a1, gl=False)
        S.toczona([(r + 0.3, h), (r + 0.3, h + 0.92), (r - 0.2, h + 0.92), (r - 0.2, h)], 14, 'lakier', maty=['okladzina-3', 'zloto', 'lakier'], a0=a0 + 3, a1=a1 - 3, gl=False)
        for k in range(ile):
            a = 270 - pol + 2 * pol * k / (ile - 1)
            nr += 1
            if los(nr) < 0.12:                              # ktoś wyszedł
                continue
            p = bieg(r + 0.85, a, h, KY + 4.2)
            radny(ludzie, p.x, p.y, a - 90, h, nr)
    S.M = None
    # prezydium pod godłem
    y = KY + 9.4
    S.skrzynka(-7.2, 7.2, y - 2.6, y + 1.7, ZK, ZK + 0.7, 'okladzina-2', gora='dywan-granat')
    S.skrzynka(-4.4, 4.4, y - 1.6, y - 0.9, ZK + 0.7, ZK + 1.75, 'lakier', gora='zloto', f=0.1)
    S.skrzynka(-5.6, 5.6, y + 1.3, y + 1.7, ZK + 0.7, ZK + 5.0, 'lakier', gora='zloto')
    S.wn = False
    yy = y + 1.27
    pas = lambda P: S.f([V(x, yy, ZK + 3.1 + z) for x, z in P], 'lampa-cicha')      # godło: strzałka w górę
    for s in (-1, 1):
        q = [(0, 1.35), (0, 0.55), (s * 1.0, -1.15), (s * 1.35, -1.15)]
        pas(q if s < 0 else q[::-1])
    S.wn = True
    S.skrzynka(-0.45, 0.45, KY + 5.2, KY + 5.7, ZK, ZK + 1.25, 'lakier', gora='zloto', f=0.08)
    S.wn = False
    for k, x in enumerate((-3.0, -1.0, 1.0, 3.0)):
        radny(ludzie, x, y - 0.4, 0, ZK + 0.7, k * 2 + 1)
    czlowiek(ludzie, T(0, KY + 6.3, ZK + 0.05), 2)
    ludzie.M = None
    B.dodaj(0, 'ruch_rada', ludzie)
    B.ruch('ruch_rada', 'stoi', (0, KY, ZK), (0, 0, 1), cien=False, maska=1 << 0 | 1 << 2, opis='Rada obraduje w godzinach pracy.')
    # makieta miasta ze światła nad podłogą półkola
    K = Ksztalt()
    K.M = T(0, KY + 3.0, ZK + 0.9)
    K.toczona([(1.9, 0.0), (1.9, 0.06), (0, 0.06)], 14, 'ladunek')
    for k, (x, yk, a, h) in enumerate(((0, 0, 0.36, 1.7), (0.7, 0.3, 0.26, 0.95), (-0.7, 0.35, 0.28, 1.15), (0.3, -0.8, 0.3, 0.7), (-0.5, -0.65, 0.24, 1.3), (1.15, -0.45, 0.2, 0.55), (-1.25, -0.2, 0.2, 0.5), (0.1, 1.05, 0.26, 0.6))):
        K.skrzynka(x - a, x + a, yk - a, yk + a, 0.06, h, 'ladunek', gora='lampa-energii')
    B.dodaj(0, 'ruch_makieta', K)
    B.ruch('ruch_makieta', 'obrot', (0, KY + 3.0, ZK + 0.9), (0, 0, 1), okres=48, cien=False, maska=1 << 0 | 1 << 2, opis='Świetlna makieta miasta na sali obrad.')
    # po godzinach sprząta robot
    B.robot(T(-5.2, KY - 0.8, ZK + 0.9) @ Rz(200), 15, 3, 'ruch_dyzur')      # część bez siatki: niesie samą maskę stanu, w którym robota widać
    B.ruch('ruch_dyzur', 'stoi', (0, KY, ZK), (0, 0, 1), cien=False, maska=1 << 1, opis='Robot sprząta salę po godzinach.')


# ------------------------------------------------------------------------------------------------ plac
def zegar(S, lod):
    """Zegar kwiatowy: dwanaście rabat na obwodzie, trawnik i złote wskazówki."""
    M = T(ZX, ZY)
    n = 14 if lod else 36
    S.M = M
    S.toczona([(ZR + 0.4, ZP), (ZR + 0.4, ZP + 0.45), (ZR, ZP + 0.45), (ZR, ZP + 0.2), (8.7, ZP + 0.2), (0, ZP + 0.24)], n, 'lakier', maty=['lakier', 'lakier', 'lakier', 'murawa-2', 'murawa-1'], gl=False)
    if not lod:
        S.toczona([(8.75, ZP + 0.24), (8.55, ZP + 0.24)], n, 'okladzina-2', gl=False)
        S.toczona([(ZR + 1.9, ZP + 0.02), (ZR + 1.5, ZP + 0.02)], n, 'zloto', gl=False)
    kol = ('kwiat-czerwony', 'kwiat-zolty', 'kwiat-czerwony')
    for h in range(12):
        a0, a1 = 90 - h * 30 + 2.6, 90 - h * 30 + 27.4       # rabata między znakami godzin
        S.M = M
        z = ZP + 0.2
        if lod:
            S.toczona([(11.5, z), (10.2, z + 0.65), (8.95, z)], 1, kol[h % 3], a0=a0, a1=a1)
        else:
            pasy = ((11.75, 10.8, ('kwiat-bialy', 'lisc-5')), (10.8, 9.85, (kol[h % 3], kol[h % 3])), (9.85, 8.9, (('kwiat-fiolet', 'kwiat-rozowy') if h % 3 == 1 else ('kwiat-zolty', 'lisc-5'))))
            S.toczona([(11.75, z), (11.75, z + 0.26)], 5, 'lisc-4', a0=a0, a1=a1, gl=False)
            S.toczona([(8.9, z + 0.26), (8.9, z)], 5, 'lisc-4', a0=a0, a1=a1, gl=False)
            for p, (ra, rb, mat) in enumerate(pasy):        # kępki: każda ma własny czubek, więc rabata nie jest gładka
                for i in range(5):
                    u, w = a0 + (a1 - a0) * i / 5, a0 + (a1 - a0) * (i + 1) / 5
                    q = [bieg(ra, u, z + 0.26, 0), bieg(ra, w, z + 0.26, 0), bieg(rb, w, z + 0.26, 0), bieg(rb, u, z + 0.26, 0)]
                    c = sum(q, V(0, 0, 0)) / 4 + V(0, 0, 0.26 + 0.2 * los(h * 15 + p * 5 + i))
                    S.grupa()
                    for x, y in zip(q, q[1:] + q[:1]):
                        S.f([x, y, c], mat[(i + p + h) % 2])
        S.M = M @ Rz(-h * 30)
        w = 0.42 if h % 3 == 0 else 0.24
        S.skrzynka(-w, w, 8.9 if h % 3 == 0 else 9.6, ZR - 0.15, z, z + 0.55, 'lakier', gora='lampa-cicha')
    S.M = None
    wskazowki(lod, M, 'plac', (6.3, 0.62), (9.9, 0.44), ZP + 1.0, 0.3, 'zloto')


def ogrody(S, lod):
    """Naroża placu: dopóki nie stanie tu wydział, jest ogród z lustrem wody, ławkami i rabatami."""
    n = 1 if lod else 3
    for s in (-1, 1):
        x0, x1 = sorted((s * 24.5, s * 50.2))
        E.trawnik(S, lod, E.obly(x0, x1, -50.2, -24.0, 3.4, n))
        cx = s * 37.3
        ob = E.obly(cx - 8.2, cx + 8.2, -40.4, -34.0, 3.1, 2 if lod else 5)
        if lod:
            E.lustro(S, ob, ZP + 0.4, 'woda-filtra', pasy=((0.0, 0.0), (2.2, 1.0)))
        else:
            E.wzdluz(S, ob, [(0.55, ZP + 0.1), (0.55, ZP + 0.5), (0, ZP + 0.5), (0, ZP + 0.36)], 'lakier', maty={3: None}, zamk=True, gl=False)
            E.lustro(S, ob, ZP + 0.36, 'woda-filtra', pasy=((0.0, 0.0), (1.2, 0.6), (2.4, 1.0)))
            for x in (-4.6, 0, 4.6):                        # ławki nad wodą
                S.skrzynka(cx + x - 1.2, cx + x + 1.2, -32.4, -31.8, ZP + 0.5, ZP + 0.66, 'lakier')
                S.skrzynka(cx + x - 0.9, cx + x + 0.9, -32.25, -31.95, ZP, ZP + 0.5, 'rama', gora='brak')
            for x, y, m in ((-8.6, -28.0, 'kwiat-zolty'), (8.6, -28.0, 'kwiat-czerwony'), (-8.6, -46.2, 'kwiat-czerwony'), (8.6, -46.2, 'kwiat-zolty')):
                S.M = T(cx + x, y)
                S.toczona([(2.3, ZP + 0.14), (2.0, ZP + 0.5), (1.1, ZP + 0.62), (0, ZP + 0.66)], 12, m, maty=['kwiat-bialy', m, 'lisc-4'])
                S.M = None
        for k, (x, y, r) in enumerate(((-10.6, -34.0, 1.2), (10.6, -40.0, 1.1), (0.0, -46.8, 1.45), (0.0, -27.0, 1.2), (10.8, -33.4, 1.0), (-10.8, -40.6, 1.0))):
            E.krzew(S, lod, cx + x, y, r, k + (3 if s > 0 else 0))
        # naroże z tyłu: trawnik idzie za łukiem gmachu
        R = RO + 2.3
        P = [bieg(R, a, 0) for a in ((24, 45, 66) if lod else (24, 33, 42, 51, 60, 66))]
        kon = [(50.2, P[0].y), (50.2, 47.4), (49.4, 49.4), (47.4, 50.2), (P[-1].x, 50.2)]
        ob = [(p.x, p.y) for p in P[:1]] + kon + [(p.x, p.y) for p in reversed(P[1:])]
        E.trawnik(S, lod, ob if s > 0 else [(-x, y) for x, y in reversed(ob)])
        for k, (x, y, r) in enumerate(((45.6, 31.6, 1.3), (46.6, 40.0, 1.0), (38.0, 46.6, 1.2), (29.6, 47.6, 1.0))):
            E.krzew(S, lod, s * x, y, r, k + (5 if s > 0 else 1))
    if lod:
        return
    B.modul('finanse', -37.3, -37.1, 25.0, 25.0, 30.0, 'wydział finansów: tańsze pożyczki i plan budżetu')
    B.modul('oswiata', 37.3, -37.1, 25.0, 25.0, 30.0, 'wydział oświaty: szkoły o większym zasięgu, uczelnia')
    B.modul('bezpieczenstwo', -43.0, 42.0, 14.0, 14.0, 30.0, 'wydział bezpieczeństwa: szybsza policja i straż')
    B.modul('transport', 43.0, 42.0, 14.0, 14.0, 30.0, 'wydział transportu: szersze drogi i linie lotnicze')


def flagi(S, lod):
    for k, x in enumerate((-20.5, -15.5, 15.5, 20.5)):
        y, h = -12.4 if abs(x) < 18 else -9.0, 13.0
        S.os(V(x, y, ZP), V(x, y, h), 0.16, 0.09, 3 if lod else 6, 'lakier', kap1='zloto')
        K = Ksztalt()
        K.M = T(x, y)
        m, dl, g = 2 if lod else 6, 5.0, 3.0
        fala = lambda u: 0.42 * u * math.sin(u * 5.2 + k)
        for s in (-1, 1):
            for j, mat in enumerate(('flaga', 'zloto-ciche', 'lakier')):
                za, zb = h - 0.3 - g * (0, 0.45, 0.57, 1.0)[j + 1], h - 0.3 - g * (0, 0.45, 0.57, 1.0)[j]
                K.grupa()
                for i in range(m):
                    a, b = i / m, (i + 1) / m
                    q = [V(fala(a) + s * 0.03, 0.12 + a * dl, za), V(fala(b) + s * 0.03, 0.12 + b * dl, za), V(fala(b) + s * 0.03, 0.12 + b * dl, zb), V(fala(a) + s * 0.03, 0.12 + a * dl, zb)]
                    K.f(q if s > 0 else q[::-1], mat, True)
        n = 'ruch_flaga_%d' % (k + 1)
        B.dodaj(lod, n, K)
        if not lod:
            B.ruch(n, 'wiatr', (x, y, h), (0, 0, 1), okres=7.0 + k, zakres=9.0, cien=False, opis='Flaga miasta.')


def plac(S, lod):
    lat = [(-21.5, -18.6, 90, 6.4), (21.5, -18.6, -90, 6.4), (-17.0, -44.8, 90, 6.4), (17.0, -44.8, -90, 6.4), (-25.0, 8.0, 90, 6.0), (25.0, 8.0, -90, 6.0), (-17.4, 25.4, 45, 5.6), (17.4, 25.4, -45, 5.6)]
    E.plac(S, B, lod, 104, 104, wjazdy=[WJAZD], oczko=8.7, plamy=[(0, WY - 13.4, 4.4)], latarnie=lat)
    # jaśniejsze płyty: oś od bramy przez zegar do schodów i pierścień wokół sali
    S.M = T(0, KY)
    S.toczona([(20.6, ZP + 0.025), (18.2, ZP + 0.025)], 14 if lod else 40, 'okladzina-3', gl=False, a0=-52 + 360 * 0, a1=232)
    S.M = None
    for a, b in ((-51.0, ZY - ZR - 2.2), (ZY + ZR + 2.2, KY - 22.2)):
        S.f([V(-4.5, a, ZP + 0.025), V(4.5, a, ZP + 0.025), V(4.5, b, ZP + 0.025), V(-4.5, b, ZP + 0.025)], 'okladzina-3')
    if lod:
        return
    B.punkt('M_wjazd_1', (0, -50.4, ZP), (0, -1, 0), szerokosc=15.4, wysokosc=8.0)
    for k in range(14):                                     # ludzie na placu, nie na zegarze
        a, r = 360 * los(k + 3), 15.5 + 5.5 * los(k + 40)
        x, y = r * math.cos(a * RAD), ZY + r * math.sin(a * RAD)
        if abs(x) > 22 or y < -50 or y > -15.5:
            x, y = -13 + 26 * los(k + 70), -47 + 3.2 * los(k + 90)
        czlowiek(S, T(x, y, ZP) @ Rz(360 * los(k + 11)), k)
    S.M = None


for lod in (0, 1):
    S = Ksztalt()
    for fn in (plac, zegar, ogrody, flagi, skrzydla, sala, wieza):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-10s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'ratusz', S)
zapisz(B, OUT)
