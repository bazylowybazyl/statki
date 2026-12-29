# -*- coding: utf-8 -*-
"""FARMA SŁONECZNA miasta Terra Nova (budowla osobna, działka 104 × 78 m, `tn-bo-farma-sloneczna`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/farma_sloneczna.py -- <katalog oddania>

Panele na masztach stoją łukami wokół sterowni jak widownia. Każdy patrzy wprost w Słońce (`slonecznik`), a po zachodzie wszystkie
kładą się płasko. Plac jest tylko przy sterowni i pod ścieżkami, między rzędami zostaje grunt planety, dlatego farma ma
własne fundamenty (`podstawa=False`) i wygląda dobrze na łące i na pochyłości.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('14', 'farma-sloneczna', 'Farma słoneczna', (104.0, 78.0), 25.0, (12000, 2400), podstawa=False)
CX, CY, RH = 0.0, -21.0, 9.6                                # sterownia: środek łuków i promień jej placu
PW, PG, HM = 9.4, 7.0, 5.0                                  # panel: szerokość, głębokość, wysokość osi obrotu
RZEDY = [18.6, 30.4, 42.2, 54.0]                            # promienie łuków paneli
X, Y = 51.6, 38.6                                           # pół działki z zapasem


def panele():
    """Środki paneli: łuki z odstępem mieszczącym panel obrócony w dowolną stronę, w całości na działce."""
    P = []
    po_przek = math.hypot(PW, PG) / 2 * 0.93
    for r in RZEDY:
        n = max(1, int(math.pi * 2 * r / 12.0))
        dk = 360 / n
        k0 = int(math.ceil(-100 / dk))
        for i in range(k0, -k0 + 1):
            a = 90 + i * dk
            x, y = CX + r * math.cos(a * RAD), CY + r * math.sin(a * RAD)
            if abs(x) <= X - po_przek and -Y + po_przek <= y <= Y - po_przek and not (abs(x) < 8.5 and y < CY):
                P.append((x, y, a, r))
    return P


PANELE = panele()


def panel(lod, k, x, y):
    """Tafla 2 × 3 pola w białej ramie na ruchomej głowicy; oś obrotu w szczycie masztu."""
    W = Ksztalt()
    W.M = T(x, y, ZP + HM)
    w, g, z = PW / 2, PG / 2, 0.55
    if lod:
        W.grupa()
        W.f([V(-w, g, z - 0.2), V(w, g, z - 0.2), V(w, -g, z - 0.2), V(-w, -g, z - 0.2)], 'rama')
        W.f([V(-w, -g, z), V(w, -g, z), V(w, g, z), V(-w, g, z)], 'lakier')
        W.f([V(-w, -g - 0.06, z - 0.2), V(w, -g - 0.06, z - 0.2), V(w, -g - 0.06, z + 0.06), V(-w, -g - 0.06, z + 0.06)], 'zloto')
        for i in range(3):
            for j in range(2):
                x0, y0 = -w + 0.2 + i * (PW - 0.3) / 3, -g + 0.2 + j * (PG - 0.3) / 2
                W.tafla([V(x0, y0, z + 0.1), V(x0 + (PW - 0.3) / 3 - 0.1, y0, z + 0.1), V(x0 + (PW - 0.3) / 3 - 0.1, y0 + (PG - 0.3) / 2 - 0.1, z + 0.1), V(x0, y0 + (PG - 0.3) / 2 - 0.1, z + 0.1)], 'solar')
    else:
        W.skrzynka(-w, w, -g, g, z - 0.22, z, 'lakier', spod='rama')
        for i in range(3):
            for j in range(2):
                x0, x1 = -w + 0.14 + i * (PW - 0.28) / 3 + 0.05, -w + 0.14 + (i + 1) * (PW - 0.28) / 3 - 0.05
                y0, y1 = -g + 0.14 + j * (PG - 0.28) / 2 + 0.05, -g + 0.14 + (j + 1) * (PG - 0.28) / 2 - 0.05
                W.tafla([V(x0, y0, z + 0.1), V(x1, y0, z + 0.1), V(x1, y1, z + 0.1), V(x0, y1, z + 0.1)], 'solar')
        W.skrzynka(-w - 0.03, w + 0.03, -g - 0.09, -g, z - 0.2, z + 0.04, 'zloto', gora='zloto', boki=dict(N=None))
        # głowica: belka skrętna i dwa wsporniki pod taflą
        W.belka(V(-w * 0.72, 0, 0.12), V(w * 0.72, 0, 0.12), 0.42, 0.42, 'rama', kap=True)
        for s in (-1, 1):
            W.belka(V(s * w * 0.55, -g * 0.72, 0.28), V(s * w * 0.55, g * 0.72, 0.28), 0.2, 0.2, 'rama')
        W.toczona([(0.42, -0.5), (0.5, -0.1), (0.42, 0.3)], 8, 'metal')
    nazwa = 'ruch_panel_%02d' % (k + 1)
    B.dodaj(lod, nazwa, W)
    if not lod:
        B.ruch(nazwa, 'slonecznik', (x, y, ZP + HM), (0, 0, 1), zakres=52, cien=True, opis='Panel patrzy w Słońce, nocą leży płasko.')


def maszt(S, lod, x, y, a):
    S.M = T(x, y)
    if lod:
        S.toczona([(0.42, -0.5), (0.3, ZP + HM)], 4, 'lakier')
    else:
        S.toczona([(1.25, -1.5), (1.25, ZP + 0.05), (1.05, ZP + 0.2), (0.46, ZP + 0.35)], 10, 'okladzina-2')
        S.toczona([(0.46, ZP + 0.35), (0.34, ZP + HM * 0.5), (0.32, ZP + HM - 0.4)], 10, 'lakier')
        S.toczona([(0.40, ZP + HM - 0.95), (0.40, ZP + HM - 0.7)], 10, 'zloto')
    S.M = None


def sciezki(S, lod):
    """Wąskie łuki serwisowe przed rzędami i promień dojazdu; brzegi schodzą pod grunt."""
    for r in RZEDY:
        rs = r - 5.9
        if rs < RH + 1:
            continue
        # odcinki łuku mieszczące się na działce
        kr = [a for _, _, a, q in PANELE if q == r]          # od pierwszego do ostatniego panela rzędu
        zap = 5.0 / r / RAD
        a0, a1 = min(kr) - zap, max(kr) + zap
        n = max(4, round((a1 - a0) / (7 if not lod else 18)))
        S.M = T(CX, CY)
        S.lukowa([(rs - 1.1, -1.2), (rs + 1.1, -1.2), (rs + 1.1, ZP), (rs - 1.1, ZP)], a0, a1, n, 'okladzina-2', maty={0: None, 2: 'nawierzchnia'}, konce='okladzina-2')
        S.pierscien(rs + 0.72, rs + 0.86, ZP + 0.1, n, 'zloto', a0=a0, a1=a1)
        S.M = None
    # trzy promienie od sterowni
    for a in ((90, 38, 142) if not lod else (90,)):
        S.M = T(CX, CY) @ Rz(a)
        r1 = {90: 54.6, 38: 45.0, 142: 45.0}[a]
        S.skrzynka(RH, r1, -1.0, 1.0, -1.2, ZP - 0.02, 'okladzina-2', gora='nawierzchnia')
        S.M = None


def sterownia(S, lod):
    M = T(CX, CY)
    n = 20 if lod else 48
    plamy = [] if lod else [(CX, CY - 7.6, 4.8)]
    S.M = M
    S.toczona([(RH + 1.0, -1.6), (RH + 0.6, ZP - 0.1), (RH + 0.4, ZP)], n, 'okladzina-2')
    S.M = None
    # plac: posadzka biegunowa z plamą światła przed drzwiami
    S.M = M
    S.posadzka(5.0, RH + 0.4, ZP, n, 'nawierzchnia', 48, [(a - CX, b - CY, r) for a, b, r in plamy])
    S.pierscien(8.1, 8.35, ZP + 0.1, n, 'zloto')
    # rotunda: szklany pas, biały dach-soczewka z panelami na grzbiecie
    r = 5.6
    if lod:
        S.toczona([(r, ZP), (r, 3.6), (r + 0.9, 4.1), (r + 0.5, 4.5), (0, 5.4)], n, 'lakier', maty=['okladzina', 'lakier', 'lakier', 'lakier'])
        E.tafle_kolo(S, r + 0.12, 1.3, 3.3, 10, 'okno', M, luz=0.05, a0=-66, a1=246)
    else:
        S.toczona([(r + 0.15, ZP), (r + 0.15, ZP + 0.4), (r, ZP + 0.5), (r, 3.7)], n, 'lakier', maty=['rama', 'rama', 'lakier'])
        S.toczona([(r, 3.7), (r + 1.0, 3.95), (r + 1.12, 4.12), (r + 1.0, 4.34), (r - 0.6, 4.86), (r - 2.6, 5.2), (2.2, 5.3)], n, 'lakier', maty=['rama', 'zloto', 'zloto', 'lakier', 'lakier', 'lakier'])
        S.toczona([(2.2, 5.3), (2.2, 5.75), (1.9, 5.9), (0, 5.9)], 20, 'rama', maty=['rama', 'zloto', 'rama'])
        S.toczona([(r + 0.06, 1.15), (r + 0.06, 3.5)], n, 'rama', a0=-64, a1=244)
        E.tafle_kolo(S, r + 0.16, 1.32, 3.34, 18, 'okno', M, luz=0.05, a0=-64, a1=244)
        for k in range(8):
            S.M = M @ Rz(k * 45 + 22.5)
            S.tafla([V(3.0, -0.95, 5.32), V(4.9, -1.5, 5.06), V(4.9, 1.5, 5.06), V(3.0, 0.95, 5.32)], 'solar')
    S.M = None
    E.portal(S, B, lod, T(CX, CY - r - 0.9), glebia=1.6, w=1.7, zg=3.0)
    # maszt pomiarowy: słońce i wiatr, widać go nad panelami
    S.M = M
    if lod:
        S.toczona([(0.3, 5.4), (0.16, 17.5)], 4, 'lakier')
    else:
        S.toczona([(0.42, 5.9), (0.3, 9), (0.18, 17.6)], 8, 'lakier')
        for z in (9.0, 13.2):
            S.toczona([(0.5, z), (0.5, z + 0.22)], 8, 'zloto')
        S.belka(V(-1.5, 0, 16.4), V(1.5, 0, 16.4), 0.14, 0.14, 'rama', kap=True)
        for s in (-1, 1):
            S.M = M @ T(s * 1.5, 0, 16.4)
            S.toczona([(0.3, 0), (0.34, 0.25), (0, 0.42)], 8, 'metal' if s < 0 else 'lampa-energii')
    S.M = None
    B.punkt('M_lampa_ostrz_1', (CX, CY, 17.6)) if not lod else None


def dojazd(S, lod):
    """Droga od frontu do placu sterowni, dwa pylony, falowniki po bokach."""
    y0, y1, x = -38.85, CY - RH + 0.1, 2.9
    S.grupa()
    k = 1 if lod else 3
    for i in range(k):
        a, b = y0 + (y1 - y0) * i / k, y0 + (y1 - y0) * (i + 1) / k
        S.f([V(-x, a, ZP), V(x, a, ZP), V(x, b, ZP), V(-x, b, ZP)], 'nawierzchnia')
    S.f([V(-x, y0, -1.5), V(x, y0, -1.5), V(x, y0, ZP), V(-x, y0, ZP)], 'okladzina-2')
    for zn in (-1, 1):
        S.skrzynka(zn * x - (0.4 if zn < 0 else 0), zn * x + (0.4 if zn > 0 else 0), y0, y1, -1.5, ZP + 0.2, 'okladzina-2')
        E.pylon(S, lod, zn * (x + 0.75), y0 + 1.1, zn)
        if not lod:
            u0, u1 = sorted((zn * (x - 0.5), zn * (x - 0.36)))
            S.grupa()
            S.f([V(u0, y0, ZP + 0.1), V(u1, y0, ZP + 0.1), V(u1, y1, ZP + 0.1), V(u0, y1, ZP + 0.1)], 'zloto')
    for zn in (-1, 1):
        cx = zn * 13.2
        S.skrzynka(cx - 3.8, cx + 3.8, -34.6, -27.6, -1.2, ZP - 0.02, 'okladzina-2', gora='nawierzchnia')
        E.transformator(S, lod, cx + zn * 1.6, -31.0, 90, 0.85)
        for i in range(2):
            y = -33.0 + i * 3.6
            S.skrzynka(cx - zn * 2.2 - 0.85, cx - zn * 2.2 + 0.85, y - 1.3, y + 1.3, ZP, 2.7, 'lakier', gora='rama', f=0.0 if lod else 0.12)
            if not lod:
                S.skrzynka(cx - zn * 2.2 - 0.9, cx - zn * 2.2 + 0.9, y - 1.34, y + 1.34, 2.36, 2.46, 'zloto', gora='zloto')
        E.kanal(S, lod, (zn * 8.6, CY - 4.6), (zn * 13.2, -27.4), w=1.1, h=0.35)
    if not lod:
        B.punkt('M_wjazd_1', (0, -38.0, ZP), (0, -1, 0), szerokosc=5.8, wysokosc=6.0)


for lod in (0, 1):
    S = Ksztalt()
    for fn in (sterownia, dojazd, sciezki):
        p = S.trojkaty()
        fn(S, lod)
        print('LOD%d %-10s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    p = S.trojkaty()
    for k, (x, y, a, r) in enumerate(PANELE):
        maszt(S, lod, x, y, a)
        panel(lod, k, x, y)
    print('LOD%d maszty     %5d, paneli %d' % (lod, S.trojkaty() - p, len(PANELE)))
    B.dodaj(lod, 'farma-sloneczna', S)
zapisz(B, OUT)
