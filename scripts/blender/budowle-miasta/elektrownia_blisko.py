# -*- coding: utf-8 -*-
"""Elektrownia Terra Nova, poziom „blisko” (próba siatki, zlecenie 2026-12-28: „wszystkie modele maja slaba jakosc”).

Układ, wymiary i barwy z modelu gry (`tn-bo-elektrownia`, paczka „elektrownia” z 2026-12-12); LOD0 i LOD1 zostają bez zmian. Ten poziom
zastępuje LOD0 w całości, gdy kamera jest blisko, dlatego obrys i kolory muszą się zgadzać: dokłada krągłość, fazy i szczegóły, nie nowe bryły.

  blender -b --factory-startup --python scripts/blender/budowle-miasta/elektrownia_blisko.py -- <katalog oddania>
"""
import math
import os
import sys
from mathutils import Vector
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from tn_blisko import Blisko, segm, tor_kola, tor_lamanej, zaokr  # noqa: E402
from tn_detal import *  # noqa: E402,F401,F403
from tn_detal import uklad, RAD  # noqa: E402

H, Z = 77.85, 0.10                                          # pół boku działki, wierzch placu
RC = (-2.5, 18.5)
N1, N2 = 128, 128                                           # podział pierścienia (35 m) i bębna z kopułą (22 m): strzałka 11 i 7 mm


# ================================================================================================ REAKTOR
R_OUT, OKNA = 35.0, (4.2, 8.2)
R_K, Z_K, H_K = 21.9, 21.2, 11.0                            # kopuła: elipsa
TE = math.degrees(math.acos(6.6 / 22.0))                    # kąt, przy którym zaczyna się latarnia
SEKT = [45.0 * k for k in range(8)]                         # środki pól okiennych; między nimi stoją pylony (22,5° + k · 45°)


def pierscien(S):
    pelny = lambda r=R_OUT: tor_kola(0, 0, N1, r)
    z0, z1 = OKNA
    S.zamiec(pelny(), [(R_OUT + 0.22, Z), (R_OUT + 0.22, 1.38), (R_OUT, 1.52)], 'beton')
    for s in SEKT:
        a0, a1 = s - 16.875, s + 16.875
        t = tor_kola(0, 0, 12, R_OUT, 0, a0, a1)
        S.zamiec(t, [(R_OUT, 1.45), (R_OUT, z0 - 0.2)], 'okladzina')
        S.zamiec(t, [(R_OUT, z1 + 0.2), (R_OUT, 12.5)], 'okladzina')
        S.zamiec(tor_kola(0, 0, 4, R_OUT, 0, a1, a1 + 11.25), [(R_OUT, 1.45), (R_OUT, 12.5)], 'okladzina')
        # pas okien: rama z parapetem i nadprożem, sześć giętych tafli, prawdziwe słupki
        S.zamiec(t, [(R_OUT, z0 - 0.33), (R_OUT + 0.16, z0 - 0.33), (R_OUT + 0.16, z0 - 0.04), (R_OUT + 0.1, z0 + 0.03), (R_OUT - 0.28, z0 + 0.07)], 'rama', b=0.02)
        S.zamiec(t, [(R_OUT - 0.28, z1 - 0.04), (R_OUT + 0.16, z1 - 0.04), (R_OUT + 0.16, z1 + 0.33), (R_OUT, z1 + 0.33)], 'rama', b=0.02)
        for j in range(6):
            tafla_luk(S, R_OUT - 0.24, a0 + 5.625 * j + 0.2, a0 + 5.625 * (j + 1) - 0.2, z0 + 0.04, z1 - 0.02, 2, 'okno')
            if j:
                slupek_luk(S, a0 + 5.625 * j, R_OUT - 0.26, R_OUT + 0.04, 0.26, z0, z1)
        for a in (a0 + 0.3, a1 - 0.3):
            slupek_luk(S, a, R_OUT - 0.26, R_OUT + 0.16, 0.42, z0 - 0.33, z1 + 0.33, gora=True)
        S.zamiec(t, [(R_OUT, 12.42), (R_OUT + 0.08, 12.42), (R_OUT + 0.08, 12.74), (R_OUT, 12.74)], 'zloto', b=0.025, konce='zloto')
    # gzyms, rynna, połać i próg tarasu
    S.zamiec(pelny(), [(35.0, 12.5), (35.0, 13.3), (35.1, 13.36), (35.1, 13.56), (34.72, 13.56)], 'okladzina', maty={2: 'okladzina-2', 3: 'okladzina-2'})
    S.zamiec(pelny(), [(34.72, 13.56), (34.72, 13.44), (34.36, 13.44), (34.36, 13.62)], 'rama', b=0)
    S.zamiec(pelny(), [(34.36, 13.62), (31.75, 14.3), (31.75, 14.52), (31.45, 14.52), (31.45, 14.38)], 'okladzina', maty={1: 'okladzina-2', 2: 'okladzina-2', 3: 'rama'}, b=0.03)
    S.zamiec(pelny(), [(31.5, 14.4), (27.9, 14.4)], 'dach')
    balustrada(S, kolo(31.6, 96, 14.52), slupki=[Vector(p) for p in kolo(31.6, 96, 14.52)[:-1:2]], cokol=False)


def taras(S):
    t = tor_kola(0, 0, N2, 28.0)
    S.zamiec(t, [(28.0, 14.35), (28.0, 14.86), (27.86, 15.0), (21.8, 15.0)], 'rama', maty={1: 'okladzina-2', 2: 'okladzina-3'})
    for R, r, z, nn in ((29.8, 0.85, 14.4, 104), (25.0, 0.70, 15.0, 88)):       # rury obwodowe: spód schowany, więc bez niego
        zs = z + r + 0.22
        m = segm(r, 260, 0.018)
        S.zamiec(tor_kola(0, 0, nn, R), [(R + r * math.cos((-40 + 260 * k / m) * RAD), zs + r * math.sin((-40 + 260 * k / m) * RAD)) for k in range(m + 1)], 'metal', b=0, kat=60, metry='tor')
        for k in range(12):
            a = (15 + 30 * k) * RAD
            siodlo(S, (R * math.cos(a), R * math.sin(a), zs), (-math.sin(a), math.cos(a), 0), r, z)
        for k in range(4 if R > 27 else 2):
            a = (90 * k if R > 27 else 80 + 180 * k) * RAD
            kolnierz(S, (R * math.cos(a), R * math.sin(a), zs), (-math.sin(a), math.cos(a), 0), r, 10)
    for a in (258,):
        zawor(S, (29.8 * math.cos(a * RAD), 29.8 * math.sin(a * RAD), 14.4 + 1.07), (-math.sin(a * RAD), math.cos(a * RAD), 0), 0.85)
    for k, a in enumerate((236, 304, 36, 128)):               # szafy przy balustradzie, włazy i odpowietrzniki na stopniu
        szafka(S, 30.95 * math.cos(a * RAD), 30.95 * math.sin(a * RAD), 14.4, a - 90, 1.3, 0.5, 1.5)
        wlaz(S, 22.9 * math.cos((a + 14) * RAD), 22.9 * math.sin((a + 14) * RAD), 15.0, 1.0, 1.0, 0.3, a + 14 + 90)
    for a in range(8, 360, 60):
        x, y = 26.8 * math.cos(a * RAD), 26.8 * math.sin(a * RAD)
        S.obrot(x, y, [(0.16, 15.0), (0.16, 15.42), (0.34, 15.46), (0.3, 15.58), (0.0, 15.68)], 12, 'metal', b=0, dokladnie=True)


def beben(S):
    t = tor_kola(0, 0, N2, 21.7)
    S.zamiec(t, [(21.95, 14.98), (21.95, 15.42), (21.62, 15.52)], 'rama', b=0.03)
    for i in range(32):
        a = 16.875 + 11.25 * i
        tafla_luk(S, 21.68, a + 0.42, a + 11.25 - 0.42, 15.5, 20.5, 4, 'szklo-hali')
        slupek_luk(S, a, 21.6, 21.98, 0.26, 15.45, 20.55)
    # obręcz: belka z półkami, złoty wałek w gnieździe i rynna przed kopułą
    w = [(22.06, 20.82), (22.155, 20.87), (22.19, 21.0), (22.155, 21.13), (22.06, 21.18)]
    S.zamiec(t, [(21.6, 20.48), (22.24, 20.48), (22.24, 20.66), (22.06, 20.74), (22.06, 20.82)], 'rama', b=0.03)
    S.zamiec(t, w, 'zloto', b=0, kat=80, metry='tor')
    S.zamiec(t, [(22.06, 21.18), (22.06, 21.24), (22.3, 21.3), (22.3, 21.48), (22.1, 21.48), (22.1, 21.36), (21.7, 21.36)], 'rama', b=0.025)


def poludnik(a, t0=0.0, t1=TE, n=19, d=0.0):
    """Punkty południka kopuły co równy łuk: [(punkt, styczna w bok, normalna)]; d — nad powłoką."""
    q = [t0 + (t1 - t0) * k / 200 for k in range(201)]
    P = [(R_K * math.cos(x * RAD), Z_K + H_K * math.sin(x * RAD)) for x in q]
    s = [0.0]
    for u, v in zip(P, P[1:]):
        s.append(s[-1] + math.hypot(v[0] - u[0], v[1] - u[1]))
    w, c, sn = [], math.cos(a * RAD), math.sin(a * RAD)
    for k in range(n + 1):
        cel = s[-1] * k / n
        i = min(199, max(j for j in range(201) if s[j] <= cel + 1e-9))
        x = (q[i] + (q[i + 1] - q[i]) * (cel - s[i]) / max(1e-9, s[i + 1] - s[i])) * RAD
        r, z = R_K * math.cos(x), Z_K + H_K * math.sin(x)
        m = Vector((math.cos(x) / R_K, math.sin(x) / H_K)).normalized()
        nn = Vector((m.x * c, m.x * sn, m.y))
        w.append((Vector((r * c, r * sn, z)) + nn * d, Vector((-sn, c, 0)), nn))
    return w


POL = 180.0 / N2                                             # powłoka obrócona o pół oczka: rąbek i żebro wypadają między wierzchołkami


def kopula(S):
    M = poludnik(0.0, 0.8, TE, 22)
    prof = [(p.x, p.z) for p, _, _ in M]
    pietra = ((0, 9, 19.6), (9, 16, 13.8), (16, 22, 9.0))       # panele zwężają się ku górze, więc co piętro jest ich mniej
    for i, j, ref in pietra:
        S.zamiec(tor_kola(0, 0, N2, ref, POL * RAD), prof[i:j + 1], 'okladzina', b=0, kat=60, metry='tor', v0=0.0)
        if i:                                                # listwa na styku pięter
            p, _, n = M[i]
            n2, t2 = Vector((n.x, n.z)), Vector((-n.z, n.x))
            q = Vector((p.x, p.z))
            S.zamiec(tor_kola(0, 0, N2, ref, POL * RAD), [tuple(q + t2 * a + n2 * b) for a, b in ((-0.07, -0.01), (-0.045, 0.04), (0.045, 0.04), (0.07, -0.01))], 'okladzina-2', b=0, metry='tor')
    zebra = [22.5 + 45 * k for k in range(8)]
    for a in (11.25 * k for k in range(32)):                 # rąbki stojące między żebrami
        if min(abs(a - z) for z in zebra) > 1:
            po_sciezce(S, poludnik(a, 0.8, TE, 22)[:-1], [(0.05, -0.01), (0.03, 0.055), (-0.03, 0.055), (-0.05, -0.01)], 'okladzina', b=0)
    for k, a in enumerate(zebra):
        if k % 2 == 0:                                       # żebro nośne: stopa ze śrubami i skrzynkowy grzbiet
            sc = poludnik(a, 0.8, TE, 22)
            po_sciezce(S, sc, [(0.56, -0.02), (0.56, 0.06), (0.31, 0.075), (0.27, 0.42), (-0.27, 0.42), (-0.31, 0.075), (-0.56, 0.06), (-0.56, -0.02)], 'rama', b=0.035)
            for p, u, n in poludnik(a, 8.0, TE - 3, 11, 0.06):
                for zn in (-1, 1):
                    with uklad(S, p + u * 0.435 * zn, os=n):
                        sruby(S, [(0, 0, 0)], 0.045, 0.04, 'rama')
        else:                                                # złoty wałek na wspornikach
            S.rura([p for p, _, _ in poludnik(a, 0.8, TE, 22, 0.24)[:-1]], 0.19, mat='zloto', blad=0.012, mn=10)
            for p, u, n in poludnik(a, 7.0, TE - 3, 12):      # wsporniki w barwie powłoki, żeby z daleka nie robiły rządka kropek
                t = u.cross(n)
                S.belka(p - t * 0.07 + n * 0.02, p + t * 0.07 + n * 0.02, 0.44, 0.2, 'okladzina-2', kap=True, b=0)
        kotwa(S, a, k % 2 == 0)
    # schodnia konserwatorów od obręczy do latarni: szczeble, a powyżej połowy także poręcze
    sc = poludnik(275.0, 2.2, TE - 0.8, 22)
    drabina(S, [p for p, _, _ in sc], [n for _, _, n in sc], 0.2, 0.62, 0, wspor=2.2)
    gora = [q for q in sc if q[0].z > 25.5]
    zk, sz = Z_K + H_K * math.sin(TE * RAD) + 0.36, gora[-1][1]
    ks = Vector((7.0 * math.cos(275 * RAD), 7.0 * math.sin(275 * RAD), zk))      # poręcz schodzi słupkiem na kołnierz latarni
    for zn in (-1, 1):
        S.rura([p + n * 1.05 + u * 0.42 * zn for p, u, n in gora] + [ks + Vector((0, 0, 1.05)) + sz * 0.42 * zn, ks + sz * 0.42 * zn], 0.028, mat='rama', mn=6)
        for p, u, n in gora[::2]:
            S.rura([p + u * 0.42 * zn, p + n * 1.05 + u * 0.42 * zn], 0.022, mat='rama', mn=6)
    p, u, n = poludnik(284.0, 46, 47, 1)[0]
    with uklad(S, p - n * 0.06, os=n):
        S.obrot(0, 0, [(0.85, 0), (0.85, 0.16), (0.7, 0.2), (0.7, 0.13), (0, 0.13)], 0, 'okladzina-2', maty={3: 'metal'}, b=0.02)
        sruby(S, wianek(0.78, 12, 0.19), 0.03, 0.03)
        S.rura([(-0.18, 0, 0.13), (-0.18, 0, 0.22), (0.18, 0, 0.22), (0.18, 0, 0.13)], 0.02, mat='rama', mn=6)


def kotwa(S, a, nosna):
    """Zamocowanie żebra na obręczy: płyta ze śrubami, dwa policzki i sworzeń; złoty wałek dostaje stożkowy but. U góry czop pod latarnią."""
    with uklad(S, (0, 0, 0), kat=a):
        if nosna:
            S.box(22.2, 22.42, -0.95, 0.95, 20.44, 21.62, 'rama', dol='rama', bez='W')
            for y in (-0.42, 0.42):
                S.wyciagnij(zaokr_naroza([(22.3, 20.5), (22.62, 20.5), (23.08, 21.25), (23.08, 22.5), (21.95, 22.5), (21.95, 21.55), (22.3, 21.55)], {1: 0.12, 2: 0.2, 3: 0.42, 4: 0.12}),
                            (0, y + 0.07, 0), (0, y - 0.07, 0), (1, 0, 0), (0, 0, 1), 'metal', 'metal', 'metal', b=0.02)
            S.rura([(22.66, -0.66, 22.06), (22.66, 0.66, 22.06)], 0.17, mat='rama', kap0=True, kap1=True, blad=0.005)
            for y in (-0.6, 0.6):
                with uklad(S, (22.66, y, 22.06), os=(0, 1 if y > 0 else -1, 0)):
                    S.obrot(0, 0, [(0.25, -0.1), (0.25, 0.0), (0.0, 0.0)], 0, 'zloto-ciche', b=0.02)
            with uklad(S, (22.42, 0, 21.03), front=(1, 0)):
                with uklad(S, (0, 0, 0), os=(0, -1, 0)):
                    sruby(S, [(x, y, 0) for x in (-0.78, 0.78) for y in (-0.42, 0.0, 0.42)] + [(0, -0.42, 0), (0, 0.42, 0)], 0.06, 0.05)
        else:
            S.box(22.2, 22.36, -0.42, 0.42, 20.6, 21.56, 'rama', dol='rama', bez='W')
            p, _, n = poludnik(0.0, 2.2, 3, 1)[0]
            q, _, m = poludnik(0.0, 6.0, 7, 1)[0]
            with uklad(S, p + n * 0.24 - (q - p).normalized() * 0.35, os=q + m * 0.24 - (p + n * 0.24)):
                S.obrot(0, 0, [(0.4, 0), (0.4, 0.16), (0.32, 0.24), (0.24, 1.05), (0.19, 1.1)], 0, 'rama', b=0.02)
            with uklad(S, (22.36, 0, 21.08), os=(1, 0, 0)):
                sruby(S, [(x, y, 0) for x in (-0.3, 0.3) for y in (-0.32, 0.32)], 0.045, 0.04)
        p, u, n = poludnik(0.0, TE - 3.4, TE - 2.6, 1)[0]
        with uklad(S, p, os=n):
            w = 0.62 if nosna else 0.36
            S.box(-w, w, -0.75, 0.4, -0.05, 0.56 if nosna else 0.5, 'rama')


def latarnia_kopuly(S):
    zl = Z_K + 11.0 * math.sin(TE * RAD)
    zt = zl + 2.2
    t = tor_kola(0, 0, 64, 7.35)
    S.zamiec(t, [(7.38, zl - 0.85), (7.38, zl + 0.16), (7.18, zl + 0.36), (5.8, zl + 0.36)], 'rama', b=0.05)
    S.zamiec(t, [(6.02, zl + 0.34), (6.02, zl + 0.56), (5.76, zl + 0.62)], 'rama', b=0.02)
    for k in range(16):
        tafla_luk(S, 5.82, 22.5 * k + 1.3, 22.5 * (k + 1) - 1.3, zl + 0.6, zt - 0.26, 4, 'okno')
        slupek_luk(S, 22.5 * k, 5.74, 6.0, 0.24, zl + 0.5, zt - 0.2)
    S.zamiec(t, [(5.76, zt - 0.28), (6.02, zt - 0.28), (6.02, zt - 0.02), (6.44, zt), (6.52, zt + 0.1), (6.52, zt + 0.34), (6.34, zt + 0.52), (3.7, zt + 0.6)], 'okladzina', maty={0: 'rama', 1: 'rama'}, b=0.04)
    S.zamiec(t, [(6.52, zt + 0.14), (6.56, zt + 0.16), (6.56, zt + 0.26), (6.52, zt + 0.28)], 'zloto', b=0)
    S.obrot(0, 0, [(3.8, zt + 0.55), (3.8, zt + 1.06), (3.62, zt + 1.2), (0, zt + 1.2)], 0, 'okladzina-2')
    balustrada(S, kolo(6.1, 32, zt + 0.52), 1.0, slupki=[Vector(p) for p in kolo(6.1, 16, zt + 0.52)[:-1]], cokol=False)
    for k in range(8):                                       # żaluzje wywietrznika
        with uklad(S, (3.8 * math.cos(45 * k * RAD), 3.8 * math.sin(45 * k * RAD), zt + 0.62), front=(math.cos(45 * k * RAD), math.sin(45 * k * RAD))):
            kratka(S, -0.62, 0.62, 0.0, 0.42, 'rama', 3, 0.05)
    S.obrot(0, 0, [(0.62, zt + 1.18), (0.62, zt + 1.3), (0.44, zt + 1.36), (0.44, zt + 1.42)], 0, 'rama', b=0.02)
    S.obrot(0, 0, [(0.4, zt + 1.4), (0.4, zt + 1.82), (0.28, zt + 1.98), (0, zt + 1.98)], 0, 'lampa', b=0.02)
    wlaz(S, 2.2, -1.2, zt + 1.18, 0.9, 0.9, 0.22, 30)


def pylony(S):
    ri, ro, z1 = 27.4, 36.3, 15.3
    wi, wo = ri * math.tan(4.2 * RAD), ro * math.tan(4.2 * RAD)
    for k in range(8):
        with uklad(S, (0, 0, 0), kat=22.5 + 45 * k):
            tor = tor_lamanej(zaokr_naroza([(ri, -wi), (ro, -wo), (ro, wo), (ri, wi)], {1: 0.5, 2: 0.5}), 0.05, True)
            S.zamiec(tor, [(0, Z), (0, z1 - 0.32), (-0.05, z1 - 0.14), (-0.17, z1 - 0.03), (-0.34, z1)], 'okladzina-2', b=0, kat=50, metry='tor')
            S.pokrywa(tor, -0.34, z1, 'okladzina-2')
            S.zamiec(tor_lamanej(zaokr_naroza([(ri + 7.6, -wo + 0.1), (ro, -wo), (ro, wo), (ri + 7.6, wo - 0.1)], {1: 0.5, 2: 0.5})[0:], 0.05), [(0.16, Z), (0.16, 0.78), (0, 0.92)], 'beton', b=0.03)
            with uklad(S, (ro, 0, 0), front=(1, 0)):
                w = wo - 1.05
                ramka(S, -w, w, 4.0, 14.5, 0.14, 0.15, 'rama')
                S.f([(-w + 0.1, -0.05, 4.1), (w - 0.1, -0.05, 4.1), (w - 0.1, -0.05, 14.4), (-w + 0.1, -0.05, 14.4)], 'rama', nor=(0, -1, 0))
                for q in range(7):                           # poprzeczki pola serwisowego
                    z = 5.4 + q * 1.3
                    S.box(-w + 0.12, w - 0.12, -0.11, -0.04, z - 0.05, z + 0.05, 'rama', bez='N', b=0)
                S.box(-w + 0.25, w - 0.25, -0.12, 0, 3.52, 3.84, 'lampa', dol='lampa', bez='N')
                for za, zb in ((3.42, 3.52), (3.84, 3.94)):
                    S.box(-w + 0.15, w - 0.15, -0.17, 0, za, zb, 'rama', dol='rama', bez='N', b=0)
            wlaz(S, 33.2, 0, z1, 1.2, 1.2, 0.16, 90)


def fartuch(S):
    t = tor_kola(0, 0, 72, 37.8, 0, 190, 350)
    S.zamiec(t, [(37.98, Z), (37.98, 0.46), (37.8, 0.58), (37.8, 2.86), (37.9, 2.92), (37.9, 3.2), (37.52, 3.2), (37.52, 3.06), (34.9, 3.06)], 'okladzina',
             maty={0: 'beton', 1: 'beton', 4: 'okladzina-2', 5: 'okladzina-2', 6: 'rama', 7: 'dach'}, b=0.03, konce='okladzina', dom=[(34.9, Z)])
    sc = lambda a: ((37.8 * math.cos(a * RAD), 37.8 * math.sin(a * RAD), 0), (math.cos(a * RAD), math.sin(a * RAD)))
    for a, w in ((262, 'drzwi'), (278, 'drzwi'), (196, 'kratka'), (212, 'kratka'), (228, 'kratka'), (244, 'kratka'), (296, 'kratka'), (312, 'kratka'), (328, 'kratka'), (344, 'kratka')):
        p, n = sc(a)
        with uklad(S, p, front=n):
            if w == 'drzwi':
                drzwi(S, 0, 0.26, 1.9, 2.15, dwoje=True)
            else:
                kratka(S, -1.3, 1.3, 1.0, 2.3)
    for a in (236, 304):
        x, y = 38.35 * math.cos(a * RAD), 38.35 * math.sin(a * RAD)
        szafka(S, x, y, Z, a + 90, 1.4, 0.55, 1.75)


def reaktor(S):
    with uklad(S, (*RC, 0)):
        for f in (pierscien, taras, beben, kopula, latarnia_kopuly, pylony, fartuch):
            n = S.trojkaty()
            f(S)
            LICZ[f.__name__] = S.trojkaty() - n

# ================================================================================================ CHŁODNIE
CHL = [(-10.5, 63.8), (16.0, 63.0), (40.3, 62.0)]
NC = 64                                                     # podział chłodni (10,8 m)


def r_chl(z):
    return 6.5 * math.sqrt(1.0 + ((z - 25.5) / 14.62) ** 2)


def chlodnia(S, nr):
    t = lambda r: tor_kola(0, 0, NC, r)
    # cokół z gzymsem i pasem, taras za balustradą
    S.zamiec(t(10.8), [(11.0, Z), (11.0, 1.12), (10.8, 1.26), (10.8, 4.44), (10.92, 4.5), (10.92, 4.74), (10.5, 4.74)], 'okladzina-2', maty={0: 'beton', 1: 'beton'}, b=0.03)
    S.zamiec(t(10.8), [(10.5, 4.74), (10.5, 4.6), (7.3, 4.6)], 'dach', maty={0: 'rama'}, b=0)
    S.zamiec(t(10.8), [(10.8, 4.02), (10.93, 4.04), (10.93, 4.34), (10.8, 4.36)], 'zloto', b=0)
    balustrada(S, kolo(10.72, 36, 4.74), slupki=[Vector(p) for p in kolo(10.72, 18, 4.74)[:-1]], cokol=False)
    # żar za zastrzałami: gięte tafle między słupkami
    for k in range(24):
        a = 15 * k
        tafla_luk(S, 7.8, a + 0.9, a + 14.1, 4.62, 8.4, 3, 'zar')
        slupek_luk(S, a, 7.74, 7.98, 0.24, 4.6, 8.4, b=0)
    for k in range(20):                                      # zastrzały w stalowych butach
        a0, a1 = 18 * k * RAD, 18 * (k + 1) * RAD
        d0, d1 = Vector((10.3 * math.cos(a0), 10.3 * math.sin(a0), 4.6)), Vector((10.3 * math.cos(a1), 10.3 * math.sin(a1), 4.6))
        g0, g1 = Vector((9.7 * math.cos(a0), 9.7 * math.sin(a0), 8.42)), Vector((9.7 * math.cos(a1), 9.7 * math.sin(a1), 8.42))
        S.rura([d0, g1], 0.2, mat='rama', blad=0.02, mn=8)
        S.rura([d1, g0], 0.2, mat='rama', blad=0.02, mn=8)
        S.obox(d0.x, d0.y, 0.95, 0.62, 18 * k + 90, 4.6, 4.84, 'metal', b=0)
    # płaszcz: pierścień dolny, hiperboloida, żebra i opaski
    rp = r_chl(8.4)
    S.zamiec(t(10.0), [(7.4, 8.36), (rp + 0.12, 8.36), (rp + 0.12, 8.8), (r_chl(9.0), 9.0)], 'okladzina-2', maty={0: 'rama'}, b=0.03)
    zs = [9.0, 10.9, 13.0, 15.3, 17.9, 20.7, 23.6, 26.4, 29.1, 31.9]
    P = [(r_chl(z), z) for z in zs]
    S.zamiec(t(8.0), P, 'okladzina', b=0, kat=60, metry='tor')
    for k in range(20):
        c, s_ = math.cos((18 * k + 2.5) * RAD), math.sin((18 * k + 2.5) * RAD)
        sc = []
        for j, (r, z) in enumerate(P):
            q = Vector((P[min(j + 1, len(P) - 1)][0] - P[max(j - 1, 0)][0], P[min(j + 1, len(P) - 1)][1] - P[max(j - 1, 0)][1])).normalized()
            sc.append((Vector((r * c, r * s_, z)), Vector((-s_, c, 0)), Vector((q.y * c, q.y * s_, -q.x))))
        po_sciezce(S, sc, [(0.07, -0.02), (0.05, 0.1), (-0.05, 0.1), (-0.07, -0.02)], 'okladzina', b=0)
    for zb in (15.5, 30.4):
        S.zamiec(t(7.0), [(r_chl(zb), zb), (r_chl(zb) + 0.15, zb + 0.03), (r_chl(zb + 0.4) + 0.15, zb + 0.37), (r_chl(zb + 0.4), zb + 0.4)], 'zloto', b=0)
    # korona i wnętrze: gardziel, pierścienie i belki odkraplaczy
    rt = r_chl(33.0)
    S.zamiec(t(7.5), [(r_chl(31.85), 31.85), (rt + 0.32, 31.95), (rt + 0.32, 32.86), (rt + 0.2, 33.0), (rt - 0.5, 33.0)], 'okladzina-2', b=0.05)
    S.zamiec(t(7.5), [(rt - 0.5, 33.0), (rt - 0.62, 32.86), (rt - 0.75, 29.5)], 'rama', b=0)
    S.pokrywa(tor_kola(0, 0, NC, 7), rt - 0.75, 29.5, 'metal')
    for k in range(4):
        c, s_ = math.cos((45 * k + 20) * RAD), math.sin((45 * k + 20) * RAD)
        S.belka((-6.5 * c, -6.5 * s_, 29.75), (6.5 * c, 6.5 * s_, 29.75), 0.22, 0.4, 'rama', b=0)
    for r in (2.4, 4.6):
        S.zamiec(tor_kola(0, 0, 24, r), [(r + 0.1, 29.6), (r + 0.1, 29.95), (r, 29.95), (r, 29.6)], 'rama', b=0)
    S.obrot(0, rt - 0.3, [(0.36, 33.0), (0.36, 33.1), (0.28, 33.14), (0.28, 33.45), (0.16, 33.56), (0, 33.56)], 12, 'lampa', maty={0: 'rama', 1: 'rama'}, b=0, dokladnie=True)
    # drabina od tarasu po koronę
    a = (292, 268, 246)[nr] * RAD
    c, s_ = math.cos(a), math.sin(a)
    pr = [(10.16, 4.74), (10.12, 8.6)] + [(r + 0.06, z) for r, z in P[1:]] + [(rt + 0.34, 32.4), (rt + 0.34, 33.4)]
    drabina(S, [(r * c, r * s_, z) for r, z in pr], [(c, s_, 0)] * len(pr), 0.24, 0.46, 2.6, blad=0.02)
    # drzwi, kratki czerpni i szafa przy cokole
    for q, w in ((262, 'drzwi'), (238, 'kratka'), (286, 'kratka'), (310, 'kratka'), (214, 'kratka')):
        n = (math.cos(q * RAD), math.sin(q * RAD))
        with uklad(S, (10.8 * n[0], 10.8 * n[1], 0), front=n):
            if w == 'drzwi':
                drzwi(S, 0, 0.26, 1.1, 2.1)
            else:
                kratka(S, -0.9, 0.9, 1.7, 3.1)


def chlodnie(S):
    for k, (x, y) in enumerate(CHL):
        with uklad(S, (x, y, 0)):
            chlodnia(S, k)


# ================================================================================================ HALA TURBIN
XWH, XEH, YFH, YBH, H_FR, Y_SZ = 41.0, 73.0, -28.0, 29.5, 18.0, -17.5
N_SZ, ZV, ZR = 5, 17.6, 21.6
BR_X, BR_SZ, BR_H = (48.6, 57.0, 65.4), 6.2, 7.3
AN = (35.4, -27.0, -13.5, 6.4)


def brama(S, xc, y, w, hb, gl=0.5):
    """Brama rolowana w ościeżu: portal, prowadnice, pancerz z lameli, oprawy, odbojnice, odwodnienie. Środek progu w (xc, y)."""
    with uklad(S, (xc, y, 0)):
        for zn in (-1, 1):
            S.box(min(zn * w / 2, zn * (w / 2 + 0.42)), max(zn * w / 2, zn * (w / 2 + 0.42)), -0.14, 0, Z, hb + 0.42, 'rama', bez='N', b=0.03)
            S.box(min(zn * (w / 2 - 0.16), zn * w / 2), max(zn * (w / 2 - 0.16), zn * w / 2), gl - 0.22, gl - 0.05, Z, hb, 'metal', bez='NG', b=0.01)
            ramka(S, zn * (w / 2 + 0.21) - 0.16, zn * (w / 2 + 0.21) + 0.16, 0.86, 2.64, 0.05, 0.06, 'rama', y=-0.14)
            S.box(zn * (w / 2 + 0.21) - 0.11, zn * (w / 2 + 0.21) + 0.11, -0.18, -0.14, 0.92, 2.58, 'lampa', dol='lampa', bez='N', b=0.01)
            pacholek(S, zn * (w / 2 + 0.55), -1.15)
        S.box(-w / 2 - 0.42, w / 2 + 0.42, -0.2, 0, hb, hb + 0.42, 'rama', dol='rama', bez='N', b=0.03)
        n = round((hb - Z) / 0.3)
        P = [(-gl + 0.12, hb - 0.0)]
        P = []
        for k in range(n):
            z = Z + (hb - Z) * k / n
            h = (hb - Z) / n
            P += [(-gl + 0.1, z), (-gl + 0.14, z + h * 0.22), (-gl + 0.14, z + h * 0.78)]
        P.append((-gl + 0.1, hb))
        S.zamiec(tor_lamanej([(-w / 2 + 0.1, 0), (w / 2 - 0.1, 0)]), P, 'metal', b=0, kat=70)
        S.box(-w / 2 + 0.16, w / 2 - 0.16, gl - 0.26, gl - 0.1, Z, Z + 0.22, 'rama', bez='N', b=0.02)
        with uklad(S, (0, 0, hb + 0.98)):
            lampa_scienna(S, 3.2, 0.42)
        S.box(-w / 2 - 0.4, w / 2 + 0.4, -3.4, -0.62, Z, Z + 0.1, 'pasy', b=0)
        krata_sciekowa(S, 0, -0.34, Z, w, 0.36, 0, 24)


def szed(S, k):
    dl = (YBH - Y_SZ) / N_SZ
    ya, yb = Y_SZ + k * dl, Y_SZ + (k + 1) * dl
    # połać: świetlik od frontu, kalenica, długi spadek z rąbkami
    S.zamiec(tor_lamanej([(XWH - 0.02, 0), (XEH + 0.02, 0)]), [(-ya, ZV), (-(ya + 3.0), ZR), (-(ya + 4.3), ZR), (-yb, ZV)], 'okladzina', maty={0: 'okladzina-2', 2: 'dach'}, b=0.14)
    d1 = Vector((0, yb - (ya + 4.3), ZV - ZR)).normalized()
    n1 = Vector((0, -d1.z, d1.y))
    for i in range(1, 15):
        x = XWH + (XEH - XWH) * i / 15
        a, b = Vector((x, ya + 4.3, ZR)) + d1 * 0.45, Vector((x, yb, ZV)) - d1 * 0.15
        po_sciezce(S, [(a, (1, 0, 0), n1), (b, (1, 0, 0), n1)], [(0.035, -0.03), (0.025, 0.09), (-0.025, 0.09), (-0.035, -0.03)], 'dach', b=0)
    # świetlik w płaszczyźnie pochylonej: X w prawo, Y w górę połaci, Z na zewnątrz
    s = Vector((0, 3.0, ZR - ZV))
    with uklad(S, (0, ya, ZV), os=(0, -s.z / s.length, s.y / s.length)):
        x0, x1, y0, y1 = XWH + 2.6, XEH - 2.6, 1.5, s.length - 0.5
        S.f([(x0, y0, 0.12), (x1, y0, 0.12), (x1, y1, 0.12), (x0, y1, 0.12)], 'szklo-hali', uv=True, nor=(0, 0, 1))
        S.zamiec(tor_lamanej([(x0 - 0.12, y0 - 0.12), (x1 + 0.12, y0 - 0.12), (x1 + 0.12, y1 + 0.12), (x0 - 0.12, y1 + 0.12)], 0.02, True), [(0, 0), (0, 0.24), (-0.16, 0.24), (-0.16, 0.12)], 'rama', b=0.02)
        n = round((x1 - x0) / 1.6)
        for i in range(1, n):
            x = x0 + (x1 - x0) * i / n
            S.box(x - 0.035, x + 0.035, y0, y1, 0.12, 0.2, 'rama', b=0)
    # szczyty: ściana nad koszem i opaska wzdłuż krawędzi
    for x, zn in ((XWH, -1), (XEH, 1)):
        S.f([(x, ya, ZV), (x, yb, ZV), (x, ya + 4.3, ZR), (x, ya + 3.0, ZR)], 'okladzina', nor=(zn, 0, 0))
        for (y0_, z0_), (y1_, z1_) in (((yb, ZV), (ya + 4.3, ZR)), ((ya + 4.3, ZR), (ya + 3.0, ZR)), ((ya + 3.0, ZR), (ya, ZV))):
            S.wyciagnij([(y1_, z1_ - 1.0), (y0_, z0_ - 1.0), (y0_, z0_ + 0.06), (y1_, z1_ + 0.06)][::-1 if zn > 0 else 1][::-1], (x, 0, 0), (x + zn * 0.35, 0, 0), (0, 1, 0), (0, 0, 1), 'okladzina-2', None, 'okladzina-2', b=0.03)
        if k:
            S.box(min(x, x + zn * 0.35), max(x, x + zn * 0.35), ya - 0.6, ya + 0.6, Z, ZV - 1.0, 'okladzina-2', bez='E' if zn < 0 else 'W')
            # rura spustowa z koszem i obejmami
            q = x + zn * 0.52
            S.box(q - 0.2, q + 0.2, ya + 0.72, ya + 1.12, ZV - 1.6, ZV - 1.1, 'metal', dol='metal', b=0.02)
            S.rura([(q, ya + 0.92, ZV - 1.6), (q, ya + 0.92, 0.55), (q + zn * 0.3, ya + 0.92, 0.3)], 0.1, mat='metal', mn=10)
            for z in (3.0, 7.5, 12.0):
                S.obrot(q, ya + 0.92, [(0.125, z), (0.125, z + 0.08)], 10, 'rama', b=0, dokladnie=True)
                S.box(min(x, q), max(x, q), ya + 0.88, ya + 0.96, z, z + 0.08, 'rama', b=0)


def hala(S):
    blok(S, XWH, XEH, YFH, Y_SZ, H_FR, 3.0, 1.4, rogi=(1, 0, 0, 1), gl=0.5, otwory={'S': [(x - BR_SZ / 2, x + BR_SZ / 2, Z, BR_H, None) for x in BR_X]})
    for x in BR_X:
        brama(S, x, YFH, BR_SZ, BR_H)
    for k in range(N_SZ):
        szed(S, k)
    # ściany podłużne: kosz przy każdym szedzie, szwy okładziny, cokół, złote linie
    dl = (YBH - Y_SZ) / N_SZ
    sciana_otwory(S, (XWH, YBH), (XWH, Y_SZ), 0, ZV, [], 'okladzina')
    sciana_otwory(S, (XEH, Y_SZ), (XEH, YBH), 0, ZV, [], 'okladzina')
    sciana_otwory(S, (XEH, YBH), (XWH, YBH), 0, ZV, [], 'okladzina')
    for k in range(N_SZ):
        for q in range(1, 4):
            y = Y_SZ + k * dl + q * dl / 4
            S.pas([(XWH, y + 0.08), (XWH, y - 0.08)], 1.32, ZV - 1.2, 0, 0.09, 'okladzina-2', b=0.02)
    S.pas([(XWH, YBH - 0.5), (XWH, AN[2] + 0.4)], Z, 1.3, 0, 0.2, 'beton', b=0.05)
    S.pas([(XWH + 3.0, YFH), (BR_X[0] - BR_SZ / 2 - 0.45, YFH)], Z, 1.3, 0, 0.2, 'beton', b=0.05)
    S.pas([(BR_X[2] + BR_SZ / 2 + 0.45, YFH), (XEH - 3.0, YFH)], Z, 1.3, 0, 0.2, 'beton', b=0.05)
    S.pas([(XWH + 3.2, YFH), (XEH - 3.2, YFH)], 14.6, 14.95, 0, 0.12, 'zloto', dol=True)
    S.pas([(XWH, Y_SZ - 0.6), (XWH, YFH + 3.2)], 14.6, 14.95, 0, 0.12, 'zloto', dol=True)
    for x in (XWH + 3.2, XEH - 3.55):
        S.pas([(x, YFH), (x + 0.35, YFH)], 1.32, 14.6, 0, 0.12, 'zloto', gora=False)
    for y0 in (-25.6, -22.0):
        for x0 in (60.5, 64.8):
            klimatyzator(S, x0, x0 + 3.5, y0, y0 + 2.8, H_FR - 0.36, 1.8, 2)
    wlaz(S, 45.5, -22.5, H_FR - 0.36, 1.2, 1.2, 0.4)
    drabina(S, [(XWH, -19.4, Z), (XWH, -19.4, H_FR + 0.9)], [(-1, 0, 0)] * 2, 0.22, blad=0.02)
    # ściana zachodnia: drzwi, kratki i szafy
    for y, w in ((21.5, 'drzwi'), (24.6, 'kratka'), (2.4, 'kratka'), (-3.2, 'kratka'), (-9.5, 'drzwi')):
        with uklad(S, (XWH, y, 0), front=(-1, 0)):
            if w == 'drzwi':
                drzwi(S, 0, 0.26, 1.1, 2.15)
            else:
                kratka(S, -1.1, 1.1, 1.9, 3.3)
    # aneks z wejściem
    ax, ay0, ay1, ah = AN
    blok(S, ax, XWH + 0.5, ay0, ay1, ah, 1.3, 0.7, rogi=(0, 0, 1, 1), gl=0.35, otwory={'W': [(-21.6, -19.0, 0.4, 3.8, dict(mat='drzwi', krok=1.3, parapet=False))]})
    S.box(ax - 1.7, ax, -22.5, -18.1, 4.12, 4.34, 'rama', dol='rama', bez='E')
    S.box(ax - 1.4, ax - 0.4, -21.6, -19.0, 4.06, 4.13, 'lampa', dol='lampa', bez='G', b=0)
    for k in range(2):
        S.box(ax - 1.5 + k * 0.45, ax, -22.2, -18.4, Z, Z + 0.15 * (k + 1), 'beton', bez='E', b=0.02)
    S.pas([(ax, ay1 - 1.4), (ax, -18.0)], 4.62, 4.9, 0, 0.1, 'zloto', dol=True)
    for y in (-18.55, -22.05):
        with uklad(S, (ax, y, 0), front=(-1, 0)):
            ramka(S, -0.2, 0.2, 1.5, 2.7, 0.05, 0.1, 'rama')
            S.box(-0.14, 0.14, -0.07, 0, 1.56, 2.64, 'lampa', bez='N', dol='lampa', b=0.01)


# ================================================================================================ KOTŁOWNIA I BUDYNKI
KX0, KX1, KY0, KY1, K_H1 = 52.5, 74.0, 29.5, 60.0, 11.0
KG = (58.0, 72.0, 34.0, 52.0, 15.0)
KOMINY = [(65.5, 44.0), (69.2, 43.7)]
ZAL = (-71.0, -60.5, -18.4, -0.3, 11.3)
POM = (-38.7, -24.6, -25.5, -13.0, 8.6)
POMP = (-41.0, -29.0, 45.0, 59.0, 10.5)
SKRZ = (-22.0, -12.5, -25.0, -19.5, 4.8)


def komin(S, x, y, z0, z1, r, drab):
    n = 26
    ob = lambda P, m, **k: S.obrot(x, y, P, n, m, dokladnie=True, **k)
    ob([(1.6, z0), (1.6, z0 + 0.95), (1.44, z0 + 1.15), (r, z0 + 1.25), (r, z1 - 1.05), (r + 0.2, z1 - 0.95), (r + 0.2, z1 - 0.06), (r + 0.1, z1), (r - 0.22, z1), (r - 0.26, z1 - 1.2), (0, z1 - 1.2)], 'metal',
       maty={0: 'rama', 1: 'rama', 2: 'rama', 8: 'rama', 9: 'rama'}, b=0.03)
    sruby(S, [(x + 1.52 * math.cos(k * 30 * RAD), y + 1.52 * math.sin(k * 30 * RAD), z0 + 1.03) for k in range(12)], 0.05, 0.05)
    for z in (z0 + 3.4, z0 + 7.0):
        ob([(r, z - 0.07), (r + 0.09, z - 0.07), (r + 0.09, z + 0.07), (r, z + 0.07)], 'metal', b=0)
    ob([(r, z0 + 6.0), (r + 0.1, z0 + 6.03), (r + 0.1, z0 + 6.37), (r, z0 + 6.4)], 'zloto', b=0)
    # pomost obsługi z balustradą
    zp = z1 - 3.0
    ob([(r, zp - 0.1), (r + 0.95, zp - 0.1), (r + 0.95, zp), (r, zp)], 'rama', b=0)
    for k in range(8):
        c, s_ = math.cos(k * 45 * RAD), math.sin(k * 45 * RAD)
        S.belka((x + r * c, y + r * s_, zp - 0.75), (x + (r + 0.85) * c, y + (r + 0.85) * s_, zp - 0.1), 0.07, 0.07, 'rama', b=0)
    with uklad(S, (x, y, 0)):
        balustrada(S, kolo(r + 0.9, 16, zp), slupki=[Vector(p) for p in kolo(r + 0.9, 8, zp)[:-1]], cokol=False)
    c, s_ = math.cos(drab * RAD), math.sin(drab * RAD)
    drabina(S, [(x + (r + 0.02) * c, y + (r + 0.02) * s_, z0 + 1.3), (x + (r + 0.02) * c, y + (r + 0.02) * s_, zp + 0.1)], [(c, s_, 0)] * 2, 0.2, 0.42, 2.0, blad=0.02)
    S.obrot(x + r, y, [(0.3, z1), (0.3, z1 + 0.1), (0.22, z1 + 0.13), (0.22, z1 + 0.5), (0, z1 + 0.62)], 12, 'lampa', maty={0: 'rama', 1: 'rama'}, b=0, dokladnie=True)


def kotlownia(S):
    blok(S, KX0, KX1, KY0 - 0.5, KY1, K_H1, 2.0, 1.0, rogi=(0, 1, 1, 0), otwory={'W': [(37.5, 50.5, 5.2, 8.6)]})
    gx0, gx1, gy0, gy1, gh = KG
    blok(S, gx0, gx1, gy0, gy1, gh, 1.8, 1.0, z0=K_H1 - 0.4)
    komin(S, *KOMINY[0], gh - 0.36, 25.5, 1.15, 250)
    komin(S, *KOMINY[1], gh - 0.36, 25.5, 1.15, 300)
    S.belka((KOMINY[0][0] + 1.1, 43.9, 22.9), (KOMINY[1][0] - 1.1, 43.8, 22.9), 0.16, 0.16, 'rama')      # rozpora między kominami
    z = K_H1 - 0.36
    for x0, x1, y0, y1, h in ((54.0, 56.8, 33.0, 36.0, 1.6), (54.0, 56.8, 43.0, 46.0, 1.6), (54.0, 56.8, 47.0, 50.0, 1.6), (59.0, 64.0, 54.2, 57.6, 2.0), (65.0, 70.0, 54.2, 57.6, 2.0)):
        klimatyzator(S, x0, x1, y0, y1, z, h, 2 if x1 - x0 > 4 else 1)
    klimatyzator(S, gx0 + 2.0, gx0 + 5.0, gy0 + 3.0, gy0 + 6.5, gh - 0.36, 1.5)
    S.pas([(KX0, KY1 - 2.0), (KX0, KY0)], 9.6, 9.95, 0, 0.12, 'zloto', dol=True)
    S.pas([(KX0, KY1 - 2.0), (KX0, KY0)], Z, 1.3, 0, 0.2, 'beton', b=0.05)
    S.pas([(gx0, gy1 - 1.8), (gx0, gy0 + 1.8)], gh - 2.2, gh - 1.85, 0, 0.12, 'zloto', dol=True)
    S.pas([(gx0 + 1.8, gy0), (gx1 - 1.8, gy0)], gh - 2.2, gh - 1.85, 0, 0.12, 'zloto', dol=True)
    for x in (61.0, 65.0, 69.0):
        with uklad(S, (x, gy0, 0), front=(0, -1)):
            kratka(S, -1.2, 1.2, K_H1 + 0.3, K_H1 + 1.5)
    with uklad(S, (KX0, 55.0, 0), front=(-1, 0)):
        drzwi(S, 0, 0.26, 1.9, 2.2, dwoje=True)
        kratka(S, 1.8, 3.6, 2.0, 3.4)
    drabina(S, [(KX0, 53.0, Z), (KX0, 53.0, K_H1 + 0.9)], [(-1, 0, 0)] * 2, 0.22, blad=0.02)


def budynki(S):
    x0, x1, y0, y1, h = ZAL
    xc = (x0 + x1) / 2
    zl = lambda h: [(h - 2.3, h - 1.98)]
    blok(S, x0, x1, y0, y1, h, 1.6, 1.0, gl=0.5, opaska=zl(h), otwory={'S': [(xc - 3.0, xc + 3.0, Z, 6.3, None)], 'W': [(-13.5, -5.0, 5.4, 8.4)]})
    brama(S, xc, y0, 6.0, 6.3)
    klimatyzator(S, -68.5, -65.5, -15.5, -12.5, h - 0.36, 1.5)
    klimatyzator(S, -65.0, -62.0, -15.5, -12.5, h - 0.36, 1.5)
    wlaz(S, -65.7, -4.0, h - 0.36)
    x0, x1, y0, y1, h = POM
    blok(S, x0, x1, y0, y1, h, 1.5, 0.9, opaska=zl(h), otwory={'S': [(x0 + 2.2, x1 - 2.2, 2.6, 5.6)], 'W': [(y0 + 2.4, y1 - 2.4, 2.6, 5.6)]})
    for i in range(4):
        ux, uy = x0 + 3.0 + (i % 2) * 4.2, y0 + 2.6 + (i // 2) * 4.0
        klimatyzator(S, ux, ux + 3.4, uy, uy + 3.0, h - 0.36, 1.5)
    with uklad(S, (x1, -19.0, 0), front=(1, 0)):
        drzwi(S, 0, 0.26, 1.1, 2.15)
    drabina(S, [(x1, -16.0, Z), (x1, -16.0, h + 0.9)], [(1, 0, 0)] * 2, 0.22, blad=0.02)
    x0, x1, y0, y1, h = POMP
    blok(S, x0, x1, y0, y1, h, 1.5, 0.9, opaska=zl(h), otwory={'W': [(y0 + 2.5, y1 - 2.5, 4.6, 7.6)]})
    klimatyzator(S, x0 + 2.5, x0 + 5.5, y0 + 3.0, y0 + 6.0, h - 0.36, 1.4)
    klimatyzator(S, x0 + 6.3, x0 + 9.3, y0 + 3.0, y0 + 6.0, h - 0.36, 1.4)
    with uklad(S, (x0, y0 + 4.0, 0), front=(-1, 0)):
        drzwi(S, 0, 0.26, 1.9, 2.2, dwoje=True)
    with uklad(S, (-35.0, y0, 0), front=(0, -1)):
        kratka(S, -3.4, -1.0, 1.6, 3.2)
        kratka(S, 1.0, 3.4, 1.6, 3.2)
    x0, x1, y0, y1, h = SKRZ
    blok(S, x0, x1, y0, y1, h, 1.0, 0.6, att=0.3, otwory={'S': [(x0 + 5.2, x1 - 1.2, 1.6, 3.4)]})
    with uklad(S, (x0, y0, 0), front=(0, -1)):
        drzwi(S, 2.6, 0.26, 1.1, 2.1)


# ================================================================================================ ZBIORNIKI, ESTAKADA
def zbiornik(S, cx, cy, r, h, stozek, blad=0.012):
    """Zbiornik: stopa z kotwami, płaszcz, opaska, kątownik okapu, stożek, króciec z odpowietrznikiem i właz przy ziemi."""
    n = segm(r, blad=blad)
    ob = lambda P, m, **k: S.obrot(cx, cy, P, n, m, dokladnie=True, **k)
    ob([(r + 0.32, Z), (r + 0.32, 0.62), (r + 0.05, 0.74), (r, 0.74), (r, h - 0.42), (r + 0.13, h - 0.38), (r + 0.13, h - 0.02), (r - 0.05, h + 0.06), (r * 0.2 + 0.1, h + stozek)], 'okladzina',
       maty={0: 'beton', 1: 'beton', 2: 'beton', 4: 'okladzina-2', 5: 'okladzina-2', 6: 'okladzina-2'}, b=0.03 if r > 4 else 0)
    S.obrot(cx, cy, [(r * 0.2 + 0.1, h + stozek - 0.04), (r * 0.2 + 0.1, h + stozek + 0.44), (r * 0.2, h + stozek + 0.5), (0, h + stozek + 0.5)], 0, 'rama')
    ob([(r, h * 0.55), (r + 0.1, h * 0.55 + 0.02), (r + 0.1, h * 0.55 + 0.43), (r, h * 0.55 + 0.45)], 'zloto', b=0)
    ile = max(6, round(2 * math.pi * r / 2.7))
    for k in range(ile):                                     # krzesełka kotwiące
        a = 360 * k / ile
        with uklad(S, (cx, cy, 0), kat=a):
            S.box(r - 0.02, r + 0.2, -0.13, 0.13, 0.74, 0.98, 'metal', bez='W', b=0)
            sruby(S, [(r + 0.12, 0, 0.98)], 0.045, 0.07, 'rama')


def zbiorniki(S):
    for (cx, cy), a0, zn in (((-50.0, 14.0), 200, 1), ((-46.5, 1.5), 330, -1)):
        r, h = 6.0, 11.5
        zbiornik(S, cx, cy, r, h, 1.6)
        schody_spiralne(S, cx, cy, r, Z, h + 0.05, a0, zn)
        with uklad(S, (cx, cy, 0)):
            balustrada(S, kolo(r - 0.1, 28, h + 0.06), slupki=[Vector(p) for p in kolo(r - 0.1, 14, h + 0.06)[:-1]], cokol=False)
            for a in (a0 - zn * 40,):                        # właz inspekcyjny
                n = (math.cos(a * RAD), math.sin(a * RAD))
                with uklad(S, (r * n[0], r * n[1], 1.6), os=(*n, 0)):
                    S.obrot(0, 0, [(0.42, -0.05), (0.42, 0.14), (0.56, 0.14), (0.56, 0.22), (0, 0.22)], 0, 'metal', b=0.015)
                    sruby(S, wianek(0.49, 12, 0.22), 0.03, 0.03, 'rama')
    for (cx, cy), a in (((23.7, -13.0), 200), ((24.6, -19.0), 200)):
        zbiornik(S, cx, cy, 2.7, 13.0, 1.0)
        n = (math.cos(a * RAD), math.sin(a * RAD))
        drabina(S, [(cx + 2.72 * n[0], cy + 2.72 * n[1], Z), (cx + 2.72 * n[0], cy + 2.72 * n[1], 13.9)], [(*n, 0)] * 2, 0.24, blad=0.02)
    for cx, cy in ((-36.0, 62.3), (-31.0, 66.2)):
        zbiornik(S, cx, cy, 2.6, 8.0, 1.0)
        drabina(S, [(cx + 2.62, cy, Z), (cx + 2.62, cy, 8.8)], [(1, 0, 0)] * 2, 0.24, kosz=0, blad=0.02)


EST = [Vector(p) for p in ((-66.0, -0.3, 6.6), (-66.0, 29.5, 8.6), (-31.5, 38.5, 8.6))]


def estakada(S):
    hz = Vector((0, 0, 2.0))
    kon = EST[2] + (EST[2] - EST[1]).normalized() * 3.0
    prz = zaokr(-2.5, 2.5, -2.0, 2.0, 0.45, blad=0.012)
    prz2 = zaokr(-2.62, 2.62, -2.12, 2.12, 0.5, blad=0.012)
    for a, b in ((EST[0], EST[1]), (EST[1], kon)):
        t = (b - a).normalized()
        u = Vector((0, 0, 1)).cross(t).normalized()
        S.wyciagnij(prz, a + hz, b + hz, u, t.cross(u), 'okladzina', b=0)
    c = EST[1]
    S.obrot(c.x, c.y, [(0, c.z - 0.25), (3.7, c.z - 0.25), (3.7, c.z + 4.25), (0, c.z + 4.25)], 8, 'okladzina-2', gl=False, faza=22.5 * RAD)
    wlaz(S, c.x, c.y, c.z + 4.25, 1.2, 1.2, 0.3)
    for a, b, ile in ((EST[0], EST[1], 3), (EST[1], EST[2], 4)):
        t = (b - a).normalized()
        bok = Vector((t.y, -t.x, 0)).normalized()
        L = (b - a).length
        kat = math.degrees(math.atan2(t.y, t.x))
        u = Vector((0, 0, 1)).cross(t).normalized()
        for q in range(ile):
            c = a + t * (L * (q + (0.6 if a is EST[0] else 0.9)) / (ile + (0.2 if a is EST[0] else 0.6)))
            for zn in (1, -1):
                p = c + bok * 2.0 * zn
                S.belka((p.x, p.y, 0.86), (p.x, p.y, c.z), 0.46, 0.46, 'rama')
                S.obox(p.x, p.y, 1.1, 1.1, kat, Z, 0.8, 'pasy', b=0)
                S.obox(p.x, p.y, 0.8, 0.8, kat, 0.8, 0.87, 'metal', b=0.01)
                with uklad(S, (p.x, p.y, 0.87), kat):
                    sruby(S, [(i, j, 0) for i in (-0.31, 0.31) for j in (-0.31, 0.31)], 0.05, 0.09)
            f1, f2 = c + bok * 2.0, c - bok * 2.0
            S.rura([(f1.x, f1.y, 1.05), (f2.x, f2.y, c.z - 0.6)], 0.1, mat='rama', mn=8)
            S.rura([(f2.x, f2.y, 1.05), (f1.x, f1.y, c.z - 0.6)], 0.1, mat='rama', mn=8)
            S.belka((f1.x, f1.y, c.z - 0.3), (f2.x, f2.y, c.z - 0.3), 0.36, 0.5, 'rama')
        for q in range(1, int(L / 6.0)):
            c = a + t * (q * 6.0) + hz
            S.wyciagnij(prz2, c - t * 0.2, c + t * 0.2, u, t.cross(u), 'okladzina-2', 'okladzina-2', 'okladzina-2', b=0)
        for q in range(int(L / 12)):                          # kratki wentylacji galerii
            c = a + t * (9.0 + q * 12.0) + hz
            for zn in (1, -1):
                n = bok * zn
                with uklad(S, c + n * 2.5, front=(n.x, n.y)):
                    kratka(S, -0.9, 0.9, -0.2, 0.9)


# ================================================================================================ RUROCIĄGI
def rury(S):
    for k, (tx, ty) in enumerate(CHL):                       # chłodnie → taras reaktora
        d = (Vector(RC) - Vector((tx, ty))).normalized()
        p0, q, e = Vector((tx, ty)) + d * 9.4, Vector(RC) - d * 36.2, Vector(RC) - d * 32.6
        rurociag(S, [(p0.x, p0.y, 4.4), (p0.x, p0.y, 7.0), (q.x, q.y, 7.0), (q.x, q.y, 15.6), (e.x, e.y, 15.6), (e.x, e.y, 14.0)], 0.9, sciany=(0.2, 0.42), dwa=k == 1)
        ile = max(1, round((q - p0).length / 7))
        for i in range(ile):
            c = p0.lerp(q, (i + 0.5) / ile)
            siodlo(S, (c.x, c.y, 7.0), (d.x, d.y, 0), 0.9, 4.6 if (c - Vector((tx, ty))).length < 10.4 else Z)
    for y in (13.5, 16.0, 18.5):                             # reaktor → hala
        rurociag(S, [(31.5, y, 10.5), (37.6, y, 10.5), (37.6, y, 14.5), (41.1, y, 14.5)], 0.75, sciany=(1.2, 0.12), dwa=True, blad=0.011)
    for y in (12.2, 19.8):
        S.belka((35.3, y, Z), (35.3, y, 9.35), 0.46, 0.46, 'rama')
        S.box(34.85, 35.75, y - 0.45, y + 0.45, Z, 0.55, 'beton')
    S.belka((35.3, 11.7, 9.48), (35.3, 20.3, 9.48), 0.4, 0.5, 'rama', kap=True)
    S.rura([(35.3, 12.4, 0.8), (35.3, 19.6, 9.0)], 0.09, mat='rama', mn=8)
    S.rura([(35.3, 19.6, 0.8), (35.3, 12.4, 9.0)], 0.09, mat='rama', mn=8)
    rurociag(S, [(49.5, 57.0, 3.2), (52.9, 57.0, 3.2)], 1.3, sciany=(1.0, 0.45))
    rurociag(S, [(52.8, 40.0, 7.0), (46.5, 40.0, 7.0), (46.5, 29.1, 7.0)], 0.9, sciany=(0.35, 0.45))
    rurociag(S, [(40.3, 51.8, 3.0), (40.3, 33.5, 3.0), (44.0, 33.5, 3.0), (44.0, 29.1, 3.0)], 1.1, sciany=(0.6, 0.45))
    for y in (48.0, 42.0, 36.5):
        siodlo(S, (40.3, y, 3.0), (0, 1, 0), 1.1, Z)
    siodlo(S, (46.5, 35.0, 7.0), (0, 1, 0), 0.9, Z)
    zawor(S, (40.3, 45.0, 3.0), (0, 1, 0), 1.1)
    rurociag(S, [(-44.3, 14.0, 2.2), (-40.5, 14.0, 2.2), (-40.5, 17.5, 2.2), (-37.0, 17.5, 2.2)], 0.7, 1.0, sciany=(0.32, 0), kol=6)
    rurociag(S, [(-40.8, 1.5, 2.2), (-38.5, 1.5, 2.2), (-38.5, 6.5, 2.2), (-35.0, 6.5, 2.2)], 0.7, 1.0, sciany=(0.32, 0), kol=6)
    for x in (-42.5, -40.6):
        rurociag(S, [(x, -6.2, Z), (x, -6.2, 6.5), (x, -9.8, 6.5), (x, -9.8, Z)], 0.6, 1.0, sciany=(0.06, 0.06), kol=6)
    for y in (-13.0, -19.0):
        rurociag(S, [(26.1, y, 9.0), (29.0, y, 9.0), (29.0, y, Z)], 0.55, 1.0, sciany=(0.32, 0.06), kol=6)
    rurociag(S, [(23.7, -10.6, 5.0), (23.7, -7.5, 5.0), (21.5, -7.5, 5.0)], 0.6, 1.0, sciany=(0.3, 0))
    rurociag(S, [(-29.3, 50.0, 3.0), (-25.5, 50.0, 3.0), (-25.5, 56.0, 3.0), (-20.1, 60.0, 3.0)], 0.7, 1.0, sciany=(0.35, 0.5))
    rurociag(S, [(-36.0, 60.0, 2.0), (-36.0, 58.7, 2.0)], 0.45, 0.8, sciany=(0.32, 0.32))


# ================================================================================================ ROZDZIELNIA
ROZ = (-9.0, 34.5, -67.5, -33.0, 0.5)
SLUPY = [(1.5, -40.0, 'Y'), (13.5, -40.0, 'Y'), (22.0, -40.0, 'Y'), (31.0, -47.0, 'X'), (31.0, -56.0, 'X'), (31.0, -64.0, 'X'), (11.0, -64.0, 'Y')]
IZOL = [(x, -46.0) for x in (-4.0, -0.5, 3.0, 6.5, 10.0, 13.5, 17.0, 20.5, 24.0)] + [(x, -58.5) for x in (9.0, 12.5, 16.0, 19.5, 23.0)]
TRAFO = [(9.0, 15.5, -54.5, -50.5, 4.2), (17.5, 24.0, -54.5, -50.5, 4.2)]
ODB = (-1.0, 5.0, -53.5, -49.0, 3.2)
RURY_SW = [Vector(p) for p in ((1.3, -16.0), (-4.6, -20.6), (-5.7, -38.8), (2.2, -50.9))]


def slup_krat(S, x, y, z0, h, os_):
    """Słup kratowy: kątowniki nóg na fundamentach, zastrzały, węzłówki, poprzeczniki z łańcuchami izolatorów."""
    rogi = ((-1, -1), (1, -1), (1, 1), (-1, 1))

    def pt(c, s):
        w = 1.9 + (0.45 - 1.9) * s
        return Vector((x + c[0] * w, y + c[1] * w, z0 + h * s))
    for c in rogi:
        a, b = pt(c, 0), pt(c, 1)
        ux, uy = Vector((-c[0], 0, 0)), Vector((0, -c[1], 0))
        prz = [(0.0, 0.0), (0.3, 0.0), (0.3, 0.05), (0.05, 0.05), (0.05, 0.3), (0.0, 0.3)]
        S.wyciagnij(prz if c[0] * c[1] > 0 else [(q, p) for p, q in prz][::-1], a, b, ux if c[0] * c[1] > 0 else uy, uy if c[0] * c[1] > 0 else ux, 'rama', b=0)
        S.box(a.x - 0.45, a.x + 0.45, a.y - 0.45, a.y + 0.45, z0, z0 + 0.32, 'beton', b=0.03)
    lv = [0.0, 0.32, 0.58, 0.8, 1.0]
    for a in range(4):
        for q in range(4):
            c0, c1 = rogi[q], rogi[(q + 1) % 4]
            S.rura([pt(c0, lv[a]), pt(c1, lv[a + 1])], 0.065, mat='rama', blad=0.02, mn=6)
            if a < 2:
                S.rura([pt(c1, lv[a]), pt(c0, lv[a + 1])], 0.065, mat='rama', blad=0.02, mn=6)
            if a:
                h0, h1 = pt(c0, lv[a]), pt(c1, lv[a])
                S.rura([h0, h1], 0.06, mat='rama', blad=0.02, mn=6)
    S.box(x - 0.5, x + 0.5, y - 0.5, y + 0.5, z0 + h - 0.05, z0 + h + 0.05, 'rama', b=0.012)
    S.obrot(x, y, [(0.26, z0 + h), (0.26, z0 + h + 0.14), (0.2, z0 + h + 0.16), (0.2, z0 + h + 0.5), (0, z0 + h + 0.62)], 12, 'lampa', maty={0: 'rama', 1: 'rama'}, b=0, dokladnie=True)
    konce = []
    for s_, L in ((0.70, 4.4), (0.90, 3.2)):
        z = z0 + h * s_
        k = Vector((1, 0, 0)) if os_ == 'X' else Vector((0, 1, 0))
        p = Vector((x, y, z))
        S.belka(p - k * L, p + k * L, 0.36, 0.36, 'rama', kap=True)
        for zn in (-1, 1):
            S.rura([p + k * zn * L * 0.92 + Vector((0, 0, 0.15)), Vector((x, y, z + 1.5)) + k * zn * 0.7], 0.04, mat='rama', blad=0.02, mn=5)
            e = p + k * zn * (L - 0.3)
            izolator(S, e.x, e.y, z - 0.86, z - 0.18, 0.18, 3, 8, 'szklo', 0.45)
            S.obrot(e.x, e.y, [(0, z - 1.36), (0.14, z - 1.32), (0.14, z - 0.9), (0.08, z - 0.84)], 8, 'zloto', b=0, dokladnie=True)      # złota końcówka jak w dalszym poziomie
            if s_ < 0.8:
                konce.append(e - Vector((0, 0, 1.32)))
    return konce


def przewod(S, a, b, zwis=0.35, r=0.035):
    S.rura([a.lerp(b, k / 8) - Vector((0, 0, zwis * 4 * (k / 8) * (1 - k / 8))) for k in range(9)], r, mat='rama', blad=0.02, mn=5)


def transformator(S, x0, x1, y0, y1, h):
    """Transformator: kadź z pokrywą, żebrowane radiatory, konserwator, przepusty, tory z rolkami i skrzynka."""
    z = ROZ[4]
    for y in (y0 + 0.7, y1 - 0.9):
        S.box(x0 - 0.4, x1 + 0.4, y, y + 0.2, z, z + 0.18, 'rama', b=0)
    S.box(x0 + 0.5, x1 - 0.5, y0 + 0.55, y1 - 0.45, z + 0.18, z + h - 0.12, 'okladzina', dol='rama')
    S.box(x0 + 0.4, x1 - 0.4, y0 + 0.45, y1 - 0.35, z + h - 0.12, z + h, 'okladzina-2', dol='okladzina-2')
    S.box(x0 + 0.62, x1 - 0.62, y0 + 0.67, y1 - 0.57, z + h, z + h + 0.1, 'rama', b=0.02)      # grafitowa pokrywa, jak w dalszym poziomie
    for y, zn in ((y0, 1), (y1, -1)):                        # radiatory: kolektory i cienkie płyty
        for zz in (z + 0.7, z + h - 0.8):
            S.rura([(x0 + 0.7, y + zn * 0.3, zz), (x1 - 0.7, y + zn * 0.3, zz)], 0.09, mat='metal', kap0=True, kap1=True, mn=8)
        for k in range(12):
            x = x0 + 0.8 + k * (x1 - x0 - 1.6) / 11
            S.box(x - 0.05, x + 0.05, min(y, y + zn * 0.5), max(y, y + zn * 0.5), z + 0.5, z + h - 0.6, 'metal', b=0.012)
    xc, yc = (x0 + x1) / 2, (y0 + y1) / 2
    for k in range(3):                                       # przepusty z kloszami
        x = x0 + 1.2 + k * (x1 - x0 - 2.4) / 2
        S.obrot(x, yc, [(0.34, z + h), (0.34, z + h + 0.18), (0.24, z + h + 0.22)], 14, 'metal', b=0, dokladnie=True)
        izolator(S, x, yc, z + h + 0.18, z + h + 1.72, 0.28, 5, 12)
        S.obrot(x, yc, [(0.09, z + h + 1.7), (0.09, z + h + 2.0), (0, z + h + 2.0)], 10, 'zloto', b=0, dokladnie=True)
    S.rura([(x0 + 0.9, y1 - 0.9, z + h + 0.75), (x1 - 0.9, y1 - 0.9, z + h + 0.75)], 0.42, mat='okladzina', kap0=True, kap1=True)
    for x in (x0 + 1.6, x1 - 1.6):
        S.box(x - 0.1, x + 0.1, y1 - 1.1, y1 - 0.7, z + h, z + h + 0.5, 'rama', b=0)
    szafka(S, x0 + 0.24, yc, z, -90, 1.1, 0.5, 1.6)


def rozdzielnia(S):
    x0, x1, y0, y1, hp = ROZ
    S.box(x0, x1, y0, y1, 0, hp, 'beton', b=0.05)
    S.pas([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], Z + 0.02, hp - 0.08, 0.0, 0.08, 'pasy', gora=True, zamk=True, b=0)
    kon = [slup_krat(S, x, y, hp, 15.0, o) for x, y, o in SLUPY]
    for t in TRAFO:
        transformator(S, *t)
    ox0, ox1, oy0, oy1, oh = ODB
    S.box(ox0, ox1, oy0, oy1, hp, hp + oh, 'metal')
    S.box(ox0 + 0.35, ox1 - 0.35, oy0 + 0.35, oy1 - 0.35, hp + oh, hp + oh + 0.22, 'rama')
    with uklad(S, (2.0, oy0, 0), front=(0, -1)):
        kratka(S, -2.4, -0.6, hp + 0.6, hp + 2.4)
        drzwi(S, 1.1, hp + 0.05, 1.2, 2.2, lampa=False, stopien=False)
    # ogrodzenie płyty z furtką od frontu
    P = [(x0 + 0.4, y0 + 0.4, hp), (x1 - 0.4, y0 + 0.4, hp), (x1 - 0.4, y1 - 0.4, hp), (x0 + 0.4, y1 - 0.4, hp), (x0 + 0.4, y0 + 0.4, hp)]
    balustrada(S, P, 1.3, co=2.9, r=0.04, srodek=True)
    for ix, iy in IZOL:                                      # aparaty: szafka napędu, izolator, głowica
        S.box(ix - 0.5, ix + 0.5, iy - 0.5, iy + 0.5, hp, hp + 1.24, 'metal', b=0.03)
        S.box(ix - 0.56, ix + 0.56, iy - 0.56, iy + 0.56, hp + 1.24, hp + 1.32, 'rama', dol='rama', b=0.012)
        with uklad(S, (ix, iy - 0.5, hp)):
            ramka(S, -0.36, 0.36, 0.14, 1.08, 0.03, 0.018, 'metal')
            S.box(0.2, 0.24, -0.05, 0, 0.55, 0.75, 'rama', bez='N', b=0)
        izolator(S, ix, iy, hp + 1.32, hp + 4.0, 0.36, 5, 12)
        S.obrot(ix, iy, [(0.22, hp + 3.98), (0.22, hp + 4.56), (0.16, hp + 4.62), (0, hp + 4.62)], 14, 'zloto', b=0, dokladnie=True)
    for ya, xa, xb in ((-46.0, -4.0, 24.0), (-58.5, 9.0, 23.0)):
        S.rura([(xa - 0.4, ya, hp + 4.75), (xb + 0.4, ya, hp + 4.75)], 0.12, mat='rama', kap0=True, kap1=True, mn=10)
    for i in range(len(SLUPY) - 1):
        for q in range(2):
            przewod(S, kon[i][q], kon[i + 1][1 - q if i == len(SLUPY) - 2 else q])
    for (tx0, tx1, ty0, ty1, th) in TRAFO:                   # przewody transformator → szyna
        for k in range(3):
            x = tx0 + 1.2 + k * (tx1 - tx0 - 2.4) / 2
            przewod(S, Vector((x, (ty0 + ty1) / 2, hp + th + 2.0)), Vector((x, -46.0, hp + 4.75)), 0.25, 0.03)


def rury_swiecace(S):
    """Dwa świecące kanały: tafle w grafitowych narożnikach, obejmy na podporach, kolana jako bębny z pokrywą."""
    w = 0.5
    for i in range(len(RURY_SW) - 1):
        a, b = RURY_SW[i], RURY_SW[i + 1]
        t = (b - a).normalized()
        nr = Vector((t.y, -t.x))
        dz = 1.6 if i == 0 else 0.0
        z0, z1 = 1.7 + dz, 2.5 + dz
        kat = math.degrees(math.atan2(t.y, t.x))
        for off in (-0.95, 0.95):
            a2, b2 = a + nr * off + t * 1.0, b + nr * off - t * 1.0
            ar, br, al, bl = a2 + nr * w, b2 + nr * w, a2 - nr * w, b2 - nr * w
            S.grupa()
            S.f([(*ar, z1), (*br, z1), (*bl, z1), (*al, z1)], 'szklo-hali', uv=True, nor=(0, 0, 1))
            S.sciana(ar, br, z0, z1, 'szklo-hali', uv=True)
            S.sciana(bl, al, z0, z1, 'szklo-hali', uv=True)
            S.f([(*al, z0), (*bl, z0), (*br, z0), (*ar, z0)], 'rama', nor=(0, 0, -1))
            for p, q in ((ar, br), (al, bl)):
                for z in (z0, z1):
                    S.belka((*p, z), (*q, z), 0.09, 0.09, 'rama', b=0.02)
        L = (b - a).length
        for q in range(max(1, int(L / 6.5))):
            c = a + t * (L * (q + 0.5) / max(1, int(L / 6.5)))
            zd = Z if i else 3.2
            for zn in (-1, 1):
                p = c + nr * zn * 1.2
                S.obox(p.x, p.y, 0.3, 0.3, kat, zd, z0 - 0.02, 'rama', bez='G', b=0.02)
                S.obox(p.x, p.y, 0.62, 0.62, kat, zd, zd + 0.06, 'metal', b=0.01)
            S.obox(c.x, c.y, 0.5, 3.4, kat, z0 - 0.2, z0 - 0.02, 'rama', dol='rama')
            for off in (-0.95, 0.95):
                p = c + nr * off
                with uklad(S, (p.x, p.y, 0), kat):
                    S.box(-0.2, 0.2, -w - 0.12, w + 0.12, z1, z1 + 0.12, 'rama', dol='rama', b=0.02)
                    for zn in (-1, 1):
                        S.box(-0.2, 0.2, min(zn * w, zn * (w + 0.12)), max(zn * w, zn * (w + 0.12)), z0 - 0.02, z1 + 0.02, 'rama', bez='G', b=0.02)
    for i, p in enumerate(RURY_SW[1:-1]):
        zk = 4.6 if i == 0 else 2.9
        S.obrot(p.x, p.y, [(2.0, Z), (2.0, 0.42), (1.9, 0.5), (1.9, zk - 0.16), (1.74, zk), (1.0, zk), (1.0, zk + 0.1), (0, zk + 0.1)], 0, 'rama')
        sruby(S, [(p.x + 1.4 * math.cos(k * 45 * RAD), p.y + 1.4 * math.sin(k * 45 * RAD), zk) for k in range(8)], 0.06, 0.05)
    p, t = RURY_SW[0], RURY_SW[1] - RURY_SW[0]
    S.obox(p.x, p.y, 2.4, 4.6, math.degrees(math.atan2(t.y, t.x)), 3.2, 5.2, 'rama')


# ================================================================================================ SUWNICA, KONTENERY, PLAC
SX, SY, SG, ZS, ZG = -37.8, -47.5, 10.8, 12.4, 14.6
KONT = (8.0, 3.6, 3.6)
_B, _C = 'okladzina', 'metal'
KONTENERY = [(-60.0, -37.0, [_B, _B]), (-56.2, -37.0, [_C, _B]), (-52.4, -37.0, [_B, _C]), (-48.6, -37.0, [_B]), (-58.0, -28.6, [_C, _B]), (-54.2, -28.6, [_B]),
             (-66.0, -66.0, [_B, _C]), (-62.2, -66.0, [_C, _B]), (-58.4, -66.0, [_B, _B]), (-54.6, -66.0, [_C]), (-66.0, -57.6, [_B]), (-62.2, -57.6, [_C, _B])]


def kontener(S, x0, y0, z0, mat, dach=True):
    """Kontener: rama z narożnikami, ściany z blachy trapezowej, drzwi z ryglami od frontu."""
    L, W, H_ = KONT
    x1, y1, z1 = x0 + W, y0 + L, z0 + H_
    e, g = 0.16, 0.05                                         # szerokość ramy, cofnięcie blachy
    for x in (x0, x1 - e):                                   # słupki i podłużnice
        for y in (y0, y1 - e):
            S.box(x, x + e, y, y + e, z0, z1, mat, bez='G', b=0.02)
        S.box(x, x + e, y0 + e, y1 - e, z0 + 0.02, z0 + 0.22, mat, bez='SN', b=0)
        S.box(x, x + e, y0 + e, y1 - e, z1 - 0.16, z1, mat, bez='SN', b=0)
    for y in (y0, y1 - e):
        S.box(x0 + e, x1 - e, y, y + e, z0 + 0.02, z0 + 0.22, mat, bez='EW', b=0)
        S.box(x0 + e, x1 - e, y, y + e, z1 - 0.16, z1, mat, bez='EW', b=0)
    for A, B, n in (((x1 - g, y0 + e), (x1 - g, y1 - e), 10), ((x0 + g, y1 - e), (x0 + g, y0 + e), 10), ((x1 - e, y1 - g), (x0 + e, y1 - g), 4)):
        a, b = Vector(A), Vector(B)
        d = (b - a) / n
        P = []
        for k in range(n):
            q = a + d * k
            t = Vector((d.y, -d.x)).normalized()
            P += [q, q + d * 0.5, q + d * 0.62 - t * 0.09, q + d * 0.88 - t * 0.09]
        P.append(b)
        S.zamiec(tor_lamanej(P), [(0, z0 + 0.22), (0, z1 - 0.16)], mat, b=0)
    # drzwi
    xc = (x0 + x1) / 2
    with uklad(S, (xc, y0 + 0.05, z0)):
        S.f([(-W / 2 + e, 0, 0.22), (W / 2 - e, 0, 0.22), (W / 2 - e, 0, H_ - 0.16), (-W / 2 + e, 0, H_ - 0.16)], mat, nor=(0, -1, 0))
        for zn in (-1, 1):
            ramka(S, min(0.03 * zn, zn * (W / 2 - e - 0.04)), max(0.03 * zn, zn * (W / 2 - e - 0.04)), 0.28, H_ - 0.22, 0.1, 0.035, mat)
            for q in (0.5, 1.15):
                S.rura([(zn * q, -0.05, 0.3), (zn * q, -0.05, H_ - 0.24)], 0.028, mat='metal' if mat != 'metal' else 'rama', mn=6)
                if q > 1:
                    S.box(zn * q - 0.09, zn * q + 0.09, -0.1, -0.03, 1.3, 1.42, 'rama', b=0)
    if dach:
        S.box(x0 + e, x1 - e, y0 + e, y1 - e, z1 - 0.1, z1 - 0.05, mat, bez='SENW')
    for x in (x0 - 0.01, x1 - e + 0.0):                       # naroża zaczepowe
        for y in (y0 - 0.01, y1 - 0.29):
            for z in ((z0,) if z0 < 1 else ()) + ((z1 - 0.18,) if dach else ()):
                S.box(x, x + 0.17, y, y + 0.3, z, z + 0.19, 'rama', b=0)


def kontenery(S):
    for x0, y0, poz in KONTENERY:
        for k, m in enumerate(poz):
            kontener(S, x0, y0, Z + k * KONT[2], m, k == len(poz) - 1)
        if len(poz) > 1:                                      # złota listwa między poziomami
            z = Z + KONT[2]
            S.pas([(x0, y0), (x0 + KONT[1], y0), (x0 + KONT[1], y0 + KONT[0]), (x0, y0 + KONT[0])], z - 0.12, z + 0.12, 0, 0.07, 'zloto', dol=True, zamk=True, b=0.02)


def suwnica(S):
    with uklad(S, (SX, SY, 0)):
        G = SG + 1.4
        for sx in (-1, 1):
            x = sx * SG
            S.box(x - 0.75, x + 0.75, -5.9, 5.9, 1.1, 2.75, 'metal', dol='metal')
            for y in (-4.6, -3.0, 3.0, 4.6):                  # koła w obudowach
                with uklad(S, (x, y, 0.72), os=(1, 0, 0)):
                    S.obrot(0, 0, [(0.4, -0.2), (0.4, 0.2), (0.12, 0.2), (0.12, 0.26), (0, 0.26)], 20, 'rama', b=0.02, dokladnie=True)
                    S.obrot(0, 0, [(0, -0.2), (0.4, -0.2)], 20, 'rama', b=0, dokladnie=True)
                S.box(x - 0.42, x + 0.42, y - 0.62, y + 0.62, 0.78, 1.12, 'rama', dol='rama', b=0.03)
            for ye in (-1, 1):
                S.box(x - 0.78, x + 0.78, min(ye * 5.9, ye * 6.45), max(ye * 5.9, ye * 6.45), 0.6, 1.75, 'pasy', dol='pasy', b=0)
                S.rura([(x, ye * 6.45, 1.2), (x, ye * 6.8, 1.2)], 0.2, mat='rama', kap1=True)
                S.belka((x, ye * 4.2, 2.8), (x, ye * 0.7, ZS + 0.3), 1.24, 1.24, 'rama', b=0.08)
                S.box(x - 0.8, x + 0.8, ye * 4.2 - 0.9, ye * 4.2 + 0.9, 2.75, 4.3, 'pasy', bez='G', b=0)
            S.belka((x, -2.9, 6.0), (x, 2.9, 6.0), 0.6, 0.6, 'rama', b=0.05)
            S.box(x - 0.6, x + 0.6, -1.0, 1.0, 2.75, 4.1, 'okladzina', b=0.04)      # skrzynia napędu
            with uklad(S, (x - 0.6, 0, 2.75), front=(-1, 0)):
                kratka(S, -0.7, 0.7, 0.3, 1.1)
        r = 1.3
        P = [(-G, ZS), (G, ZS), (G, ZG - r)] + [(G - r + r * math.cos(k * 15 * RAD), ZG - r + r * math.sin(k * 15 * RAD)) for k in range(1, 7)] + \
            [(-G + r - r * math.sin(k * 15 * RAD), ZG - r + r * math.cos(k * 15 * RAD)) for k in range(0, 6)] + [(-G, ZG - r)]
        S.wyciagnij(P, (0, -1.4, 0), (0, 1.4, 0), (1, 0, 0), (0, 0, 1), 'rama', 'rama', 'rama', b=0.06)
        for zn in (-1, 1):
            with uklad(S, (zn * G, 0, 0), front=(zn, 0)):
                S.box(-1.15, 1.15, -0.1, 0, ZS + 0.18, ZG - r - 0.1, 'pasy', dol='pasy', bez='N', b=0)
            S.box(-G + r + 0.4, G - r - 0.4, min(zn * 0.62, zn * 0.8), max(zn * 0.62, zn * 0.8), ZS - 0.2, ZS, 'metal', dol='metal', bez='G', b=0.02)      # szyny wózka
        S.pas([(-G + r + 0.5, -1.4), (G - r - 0.5, -1.4)], ZG - 1.3, ZG - 0.98, 0, 0.08, 'zloto', dol=True)
        # pomost na belce, drabina z nogi
        balustrada(S, [(-3.8, 1.2, ZG), (G - r - 0.3, 1.2, ZG)], co=2.2)
        balustrada(S, [(-1.6, -1.2, ZG), (G - r - 0.3, -1.2, ZG)], co=2.2)
        drabina(S, [(SG + 0.62, 0.9, 6.3), (SG + 0.62, 0.9, ZG + 1.0)], [(1, 0, 0)] * 2, 0.9, 0.46, 1.6, blad=0.02)
        # kabina: rama, tafle, dach z okapem, oprawy
        k0, k1, kh = -9.5, -4.5, 3.0
        S.box(k0, k1, -1.8, 1.8, ZG, ZG + 0.6, 'metal')
        for a, b in (((k0, -1.8), (k1, -1.8)), ((k1, -1.8), (k1, 1.8)), ((k1, 1.8), (k0, 1.8)), ((k0, 1.8), (k0, -1.8))):
            v, w_ = Vector(a), Vector(b)
            t = (w_ - v).normalized()
            n = Vector((t.y, -t.x)) * -0.1
            S.sciana(v + t * 0.1 + n, w_ - t * 0.1 + n, ZG + 0.6, ZG + kh - 0.4, 'okno', uv=True)
            m = max(2, round((w_ - v).length / 1.25))
            for i in range(1, m):
                q = v.lerp(w_, i / m) - Vector((t.y, -t.x)) * 0.06
                S.belka((q.x, q.y, ZG + 0.58), (q.x, q.y, ZG + kh - 0.38), 0.07, 0.1, 'rama', b=0.012)
        for cx, cy in ((k0 + 0.1, -1.7), (k1 - 0.1, -1.7), (k1 - 0.1, 1.7), (k0 + 0.1, 1.7)):
            S.box(cx - 0.12, cx + 0.12, cy - 0.12, cy + 0.12, ZG + 0.6, ZG + kh - 0.4, 'rama', bez='G', b=0.02)
        S.box(k0 - 0.18, k1 + 0.18, -1.98, 1.98, ZG + kh - 0.4, ZG + kh, 'okladzina', dol='okladzina', b=0.07)
        klimatyzator(S, -8.6, -6.6, -0.8, 0.8, ZG + kh, 0.75)
        S.box(k1 + 0.5, k1 + 2.6, -1.1, 1.1, ZG, ZG + 1.6, 'metal')
        with uklad(S, (k1 + 1.55, -1.1, ZG)):
            kratka(S, -0.8, 0.8, 0.4, 1.3)
        for zn in (-1, 1):
            S.obrot(zn * (G - 0.9), -0.9, [(0.26, ZG - 0.05), (0.26, ZG + 0.12), (0.2, ZG + 0.14), (0.2, ZG + 0.55), (0, ZG + 0.68)], 12, 'lampa', maty={0: 'rama', 1: 'rama'}, b=0, dokladnie=True)
        # wózek z chwytakiem i kontenerem
        with uklad(S, (1.5, 0, ZS)):
            S.box(-1.3, 1.3, -1.55, 1.55, -0.95, -0.22, 'rama', dol='rama')
            for y in (-1.0, 1.0):
                S.rura([(-0.8, y * 0.72, -0.6), (0.8, y * 0.72, -0.6)], 0.32, mat='metal', kap0=True, kap1=True)
            for x in (-0.55, 0.55):
                for y in (-2.1, 2.1):
                    S.rura([(x, y * 0.36, -0.9), (x, y, -3.2)], 0.028, mat='metal', mn=5)
            S.box(-0.75, 0.75, -3.0, 3.0, -3.62, -3.2, 'zloto', dol='zloto', b=0.03)
            for y in (-3.4, 3.4):
                S.box(-1.7, 1.7, min(y, y * 1.09), max(y, y * 1.09), -3.8, -3.4, 'zloto', dol='zloto', b=0.03)
                S.belka((0, y * 0.86, -3.45), (0, y * 1.02, -3.55), 0.6, 0.3, 'zloto', b=0.02)
            kontener(S, -KONT[1] / 2, -KONT[0] / 2, -3.8 - KONT[2], _B)


OBRYS = [(-H + 11.0, -H), (H - 48.0, -H), (H, -H + 48.0), (H, H), (-H + 48.0, H), (-H, H - 48.0), (-H, -H + 11.0)]
WJAZD = (-19.5, -11.5)
LAMPY = [(-52.0, -18.0), (-71.0, -42.0), (17.0, -25.5), (-10.3, -70.5), (58.0, -40.0), (-10.5, -30.5), (-58.0, 41.0), (44.5, -60.0)]


def granica():
    """Słupki murka (x, y, kąt, naroże?) i odcinki złotej linii między nimi, jak w modelu gry."""
    from tn_siatka import odsun
    sl, od, n, c = [], [], len(OBRYS), odsun(OBRYS, -1.2, True)
    for i in range(n):
        A, B = Vector(OBRYS[i]), Vector(OBRYS[(i + 1) % n])
        L, t = (B - A).length, (B - A).normalized()
        nin = Vector((-t.y, t.x))
        k = max(1, int(round(L / 23.0)))
        ss, wj = [L * j / k for j in range(k + 1)], None
        if i == 0:
            sa, sb = WJAZD[0] - 1.2 - A.x, WJAZD[1] + 1.2 - A.x
            ss = sorted([s for s in ss if not sa - 2.5 < s < sb + 2.5] + [sa, sb])
            wj = sa
        kat = math.degrees(math.atan2(t.y, t.x))
        for j, s in enumerate(ss[:-1]):
            p = Vector(c[i]) if j == 0 else A + t * s + nin * 1.2
            sl.append((p.x, p.y, 0.0 if j == 0 else kat))
        for s0, s1 in zip(ss[:-1], ss[1:]):
            if wj is not None and abs(s0 - wj) < 1e-6:
                continue
            a, b = s0 + (3.2 if s0 == ss[0] else 1.9), s1 - (3.2 if s1 == ss[-1] else 1.9)
            if b - a > 1:
                od.append((A + t * a, A + t * b))
    return sl, od


def linia(S, pts, w=0.3, mat='zloto', h=0.08):
    S.zamiec(tor_lamanej(pts), [(w / 2, Z), (w / 2, Z + h), (-w / 2, Z + h), (-w / 2, Z)], mat, b=0.02, konce=mat)


def ramka_placu(S, pts, w, mat, h=0.08):
    S.zamiec(tor_lamanej(pts, 0, True), [(w / 2, Z), (w / 2, Z + h), (-w / 2, Z + h), (-w / 2, Z)], mat, b=0.02)


def plac(S):
    S.f([(x, y, Z) for x, y in OBRYS], 'nawierzchnia', nor=(0, 0, 1))
    kolo_ = lambda x, y, r, n: [(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    pros = lambda x0, x1, y0, y1, r: zaokr(x0, x1, y0, y1, r, blad=0.12)
    for i, ob in enumerate([kolo_(*RC, 35.2, 64), kolo_(*CHL[0], 11.0, 32), kolo_(*CHL[1], 11.0, 32), kolo_(*CHL[2], 11.0, 32), pros(XWH, XEH, YFH, YBH, 1.0), pros(KX0, KX1, KY0, KY1, 1.5),
                            pros(*ZAL[:4], 1.5), pros(*POM[:4], 1.5), pros(*POMP[:4], 1.5), pros(*SKRZ[:4], 1.0), pros(AN[0], XWH, AN[1], AN[2], 1.0), kolo_(-50.0, 14.0, 6.3, 20), kolo_(-46.5, 1.5, 6.3, 20),
                            kolo_(23.7, -13.0, 3.0, 12), kolo_(24.6, -19.0, 3.0, 12), kolo_(-36.0, 62.3, 2.9, 12), kolo_(-31.0, 66.2, 2.9, 12), [(ROZ[0], ROZ[2]), (ROZ[1], ROZ[2]), (ROZ[1], ROZ[3]), (ROZ[0], ROZ[3])]]):
        cien_styku(S, ob, Z + 0.012 + 0.0012 * i)
    # murek z czapą i kapinosem; końce schowane w słupkach wjazdu
    a, b = WJAZD
    P = [(b + 0.5, -H)] + OBRYS[1:] + [OBRYS[0], (a - 0.5, -H)]
    S.zamiec(tor_lamanej(P), [(-0.10, 0), (-0.10, 2.66), (-0.04, 2.7), (-0.04, 2.94), (-0.12, 3.0), (-2.08, 3.0), (-2.16, 2.94), (-2.16, 2.7), (-2.10, 2.66), (-2.10, Z)], 'beton', b=0.02)
    S.box(a, b, -H + 0.1, -H + 2.1, Z, Z + 0.1, 'pasy', b=0)
    sl, od = granica()
    for x, y, kat in sl:
        with uklad(S, (x, y, 0), kat):
            S.box(-1.2, 1.2, -1.2, 1.2, 0, 3.55, 'beton', bez='G', b=0.06)
            S.zamiec(tor_lamanej([(-1.2, -1.2), (1.2, -1.2), (1.2, 1.2), (-1.2, 1.2)], 0.06, True), [(0, 3.5), (0.07, 3.56), (0.07, 3.8), (0.0, 3.9), (-0.8, 3.9)], 'beton', b=0)
            # klosz świeci także z góry: opaska trzyma go tylko na obwodzie
            S.obrot(0, 0, [(0.54, 3.88), (0.54, 3.98), (0.42, 4.02), (0.42, 4.44), (0.49, 4.46), (0.49, 4.56), (0.40, 4.6), (0, 4.82)], 14, 'lampa', maty={0: 'rama', 1: 'rama', 3: 'rama', 4: 'rama', 5: 'rama'}, b=0, dokladnie=True)
    for A, B in od:
        t = (B - A).normalized()
        w = Vector((-t.y, t.x)) * 2.1
        S.pas([A, B], 1.5, 1.8, -0.10, -0.01, 'zloto', dol=True)
        S.pas([B + w, A + w], 1.5, 1.8, 0, 0.09, 'zloto', dol=True)
    for x, y in LAMPY:
        latarnia(S, x, y, Z, 9.5, 45.0)
    # tory suwnicy: ława, szyny z główką, łapki, kozły na końcach
    y0, y1 = -57.5, -38.4
    szyna = [(-0.16, 0), (0.16, 0), (0.16, 0.035), (0.04, 0.06), (0.04, 0.15), (0.085, 0.165), (0.085, 0.22), (-0.085, 0.22), (-0.085, 0.165), (-0.04, 0.15), (-0.04, 0.06), (-0.16, 0.035)]
    for x in (SX - SG, SX + SG):
        S.box(x - 1.5, x + 1.5, y0, y1, Z, Z + 0.1, 'metal', b=0.03)
        for dx in (-0.95, 0.95):
            S.wyciagnij(szyna, (x + dx, y0 + 0.3, Z + 0.1), (x + dx, y1 - 0.3, Z + 0.1), (-1, 0, 0), (0, 0, 1), 'rama', 'rama', 'rama', b=0)
            for k in range(10):
                y = y0 + 0.9 + k * (y1 - y0 - 1.8) / 9
                for zn in (-1, 1):
                    S.box(x + dx + zn * 0.2 - 0.07, x + dx + zn * 0.2 + 0.07, y - 0.1, y + 0.1, Z + 0.1, Z + 0.16, 'rama', b=0)
        for y in (y0 + 0.45, y1 - 0.45):
            S.box(x - 1.25, x + 1.25, y - 0.22, y + 0.22, Z + 0.1, 1.25, 'pasy', b=0)
    # lądowisko
    cx, cy, r = -28.0, -66.0, 7.5
    ramka_placu(S, zaokr(cx - r, cx + r, cy - r, cy + r, 3.5, blad=0.012), 0.4, 'okladzina')
    ramka_placu(S, [(cx + 4 * math.cos(k * 7.5 * RAD), cy + 4 * math.sin(k * 7.5 * RAD)) for k in range(48)], 0.4, 'zloto')
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        S.obrot(cx + dx * r, cy + dy * r, [(0.72, Z), (0.72, 0.2), (0.6, 0.26), (0.52, 0.26), (0.5, 0.42), (0.3, 0.54), (0, 0.56)], 16, 'lampa', maty={0: 'rama', 1: 'rama', 2: 'rama'}, b=0, dokladnie=True)
    for poly in ([(-61.0, -38.0), (-44.0, -38.0), (-44.0, -19.6), (-61.0, -19.6)], [(-67.0, -67.0), (-50.8, -67.0), (-50.8, -48.6), (-67.0, -48.6)]):
        ramka_placu(S, poly, 0.3, 'zloto')
    for x in WJAZD:
        linia(S, [(x, -H + 2.5), (x, -34.0)])
    linia(S, [(WJAZD[1], -31.5), (36.0, -31.5)])
    linia(S, [(-23.0, -34.0), (-23.0, -27.0), (-41.5, -27.0)])
    # odwodnienie, studzienki, odbojnice przy wjeździe
    for x, y, k in ((-15.5, -73.5, 0), (-15.5, -54.0, 0), (-15.5, -36.5, 0), (-44.0, -44.0, 90), (-24.5, -40.0, 90), (4.0, -29.5, 0), (24.0, -29.5, 0), (46.0, -34.5, 0), (62.0, -34.5, 0), (-65.7, -24.5, 0), (-54.0, 27.0, 40), (30.0, 40.0, 0)):
        krata_sciekowa(S, x, y, Z, 1.8, 0.44, k)
    for x, y in ((-17.8, -62.0), (-13.0, -45.0), (-33.0, -33.0), (-47.0, -14.5), (38.5, -36.5), (54.0, -37.5), (-60.0, 20.0), (-20.0, 60.5), (28.5, 50.5), (47.5, 47.5)):
        studzienka(S, x, y, Z)
    for x in (WJAZD[0] - 0.6, WJAZD[1] + 0.6):
        for y in (-72.0, -70.0):
            pacholek(S, x, y)


LICZ = {}
CZESCI = [reaktor, chlodnie, hala, kotlownia, budynki, zbiorniki, estakada, rury, rozdzielnia, rury_swiecace, suwnica, kontenery, plac]


def main():
    import bpy
    import tn_budowla
    argv = sys.argv[sys.argv.index('--') + 1:]
    wy = os.path.join(argv[0], '03-elektrownia')
    tylko = argv[1].split(',') if len(argv) > 1 else None
    os.makedirs(wy, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S = Blisko()
    for f in CZESCI:
        if tylko and f.__name__ not in tylko:
            continue
        n = S.trojkaty()
        f(S)
        LICZ[f.__name__] = S.trojkaty() - n
    o = S.gotowa('blisko', tn_budowla._material)
    bpy.context.scene.collection.objects.link(o)
    print('BLISKO', S.trojkaty(), 'trójkątów', LICZ)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(wy, 'elektrownia-blisko.blend'))
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(wy, 'elektrownia-blisko.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_cameras=False, export_lights=False, export_animations=False)


if __name__ == '__main__':
    main()
