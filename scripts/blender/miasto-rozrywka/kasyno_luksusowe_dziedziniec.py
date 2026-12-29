# -*- coding: utf-8 -*-
"""KASYNO „PAŁAC”: portyk z salą gry za szkłem i dziedziniec z fontanną (część `kasyno_luksusowe.py`)."""
import math
import numpy as np
import auta
import czesci as C
import fontanny as F
import kasyna_czesci as K
import kasyna_wnetrza as W
import klasyka as X
import postacie as L
import taras as T
from czesci import Z0
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr

ZC, Z1, ZT = 1.5, 9.0, 9.6; Y0, Y1 = -1.0, -11.0; SG, SC, SP, SD = 'kamien-4', 'kamien', 'kamien-2', 'kamien-3'; OSIE = (-13.35, -8.9, -4.45, 0, 4.45, 8.9, 13.35)


def sala(B, S, dok, lod):
    """Sala gry za siedmioma łukami parteru: boazeria, dywan, automaty, ruletka, stoły, bar i ludzie."""
    z = ZC + .03; S.wn = True; q = lambda P, k, m: S.lico(P, m, kier=k); T.szachownica(S, -15.8, 15.8, -.98, 8.8, z, 1.2, 'posadzka', 'posadzka-3', .4, 'posadzka-2') if dok > 1 else q([(-15.8, -.98, z), (15.8, -.98, z), (15.8, 8.8, z), (-15.8, 8.8, z)], (0, 0, 1), 'posadzka')
    q([(-15.8, 8.8, z), (15.8, 8.8, z), (15.8, 8.8, 8.9), (-15.8, 8.8, 8.9)], (0, -1, 0), 'kamien')
    for e in (-1, 1): q([(e * 15.8, -.98, z), (e * 15.8, 8.8, z), (e * 15.8, 8.8, 8.9), (e * 15.8, -.98, 8.9)], (-e, 0, 0), 'kamien')
    q([(-15.8, -.98, 8.9), (15.8, -.98, 8.9), (15.8, 8.8, 8.9), (-15.8, 8.8, 8.9)], (0, 0, -1), 'kamien-4'); q([(-1.5, -.9, z + .012), (1.5, -.9, z + .012), (1.5, 6.6, z + .012), (-1.5, 6.6, z + .012)], (0, 0, 1), 'aksamit')
    if dok:
        r = X.Rama((0, 8.8, 0), (0, -1, 0)); X.wyciag(S, np.array([(-15.8, 8.76), (15.8, 8.76)]), [(0, z, 'mahon'), (.05, z, 'mahon'), (.05, z + 1.35, 'mahon'), (.10, z + 1.40, 'zloto-okucia'), (.10, z + 1.48, 'zloto-okucia'), (0, z + 1.5)], zamk=False)
        for x in (-12.4, -7.4, 7.4, 12.4): X.pilaster(S, r, x, z + 1.5, 8.6, .8, .16, 'kamien-4', 'zloto-okucia', min(dok, 1))
        for x in (-10.0, -4.8, 4.8, 10.0): X.okno(S, (x, 8.8, 3.6), (0, -1, 0), 2.4, 3.6, 'schody-cieple', 'zloto-okucia', dok=min(dok, 1), prog=False, klucz=False, gleb=.05, szer=.16)
    d = dok; gx = lambda i: i * 3 + 1; bl = d > 1
    for j, y in enumerate((2.4, 5.6)):
        for i in range(5): W.automat(S, -13.6 + 1.12 * i, y, z, 0, i + j, d if j == 0 else min(d, 1), gx(i + j) if j == 0 and i % 2 == 0 else None)
    if d: W.ruletka(B, S, 4.9, 2.5, z, 8, d, (1, 4, 7)); W.ruletka(B, S, -4.9, 4.4, z, -6, 1, (2,)); W.stolik(B, S, 10.9, 1.9, z, 180, d, (2, 5, 8) if d > 1 else (2, 5)); W.stolik(B, S, 13.4, 5.2, z, 90, 1, ()); W.lada(B, S, 0, 7.9, z, 0, 6.4, d, (3, 6, 10) if bl else (3, 6), True); W.lada(B, S, 9.2, 7.9, z, 0, 3.4, 1, (15,) if bl else (), False)
    for x in (-9.6, 0, 9.6): W.zyrandol(B, S, x, 3.2, 7.4, 1.35, d if x == 0 else min(d, 1), 10, 1.2, lampa=d == 1)
    if d == 1: [B.lampa(x, y, 7.6, .6, 4.0) for x in (-13, -5, 5, 13) for y in (1.0, 6.5)]
    if d > 1: [L.osoba(S, x, y, z, k, nr, 'idzie' if i % 2 else 'rozmowa', nr % 5, nr, 1) for i, (x, y, k, nr) in enumerate(((-1.0, 1.6, 80, 3), (1.9, .6, 200, 12)))]
    S.wn = False


def portyk(B, S, dok, lod):
    """Szeroki portyk na parach kolumn: marmurowe stopnie, kasetonowy strop z żarówkami, taras z balustradą, portierzy i goście."""
    n = 8 if dok > 1 else 3 if dok else 1; P = zaokr(-17.6, 17.6, Y1 - .4, Y0 + .6, 1.6, min(n, 5)); X.stopnie(S, P, ZC, 6, .23, .42, 'marmur', dok) if dok else S.plat([z_wys(odsun(P, 2.1), Z0), z_wys(P, ZC)], 'marmur', od=(0, -5, 0), zj=True, gl=False); S.lico(z_wys(odsun(P, -.05), ZC), SG, kier=(0, 0, 1)); T.szachownica(S, -16.6, 16.6, Y1 - .1, Y0 - .05, ZC + .008, .92, SG, SP, .30, SD) if dok > 1 else None
    xs = np.linspace(-15.6, 15.6, 8)
    for i, x in enumerate(xs): X.kolumna(S, x, Y1 + .95, ZC, 8.1, .40, 'marmur', 'zloto-okucia', dok); X.kolumna(S, x, Y1 + 2.55, ZC, 8.1, .40, 'marmur', 'zloto-okucia', min(dok, 1)) if dok else None
    r = X.Rama((0, Y0, 0), (0, -1, 0)); w, h = 3.1, 6.25; X.mur(S, r, -16, 16, ZC, Z1 + .3, [(x, ZC + .02, w, h, True) for x in OSIE], SC, dok); [X.pilaster(S, r, x, ZC, 8.3, .80, .16, SG, 'zloto-okucia', min(dok, 1)) for x in (-15.5, -11.12, -6.68, -2.22, 2.22, 6.68, 11.12, 15.5)] if dok else None
    for x in OSIE:
        dz = abs(x) < 5; X.okno(S, (x, Y0, ZC + .02), (0, -1, 0), w, h, 'szyba' if dok else 'okno', SG, 'zloto-okucia', dok=dok, prog=False, szprosy=(4 if dz else 3, 3), szer=.26, gleb=.30, klucz=dok > 1)
        if dz and dok:                                                             # drzwi: mosiężne skrzydła z cokołem i pionowym pochwytem
            for e in (-1, 1): S.skrzynka(x + e * .775 - .73, x + e * .775 + .73, Y0 + .25, Y0 + .31, ZC + .03, ZC + .42, 'zloto-okucia'); S.belka((x + e * .05, Y0 + .26, ZC + .4), (x + e * .05, Y0 + .26, ZC + 2.9), .09, .08, 'zloto-okucia'); S.rura([(x + e * .16, Y0 + .15, ZC + .75), (x + e * .16, Y0 + .15, ZC + 2.0)], .022, 'zloto-okucia', 8 if dok > 1 else 4, (True, True))
            S.belka((x - w / 2, Y0 + .27, ZC + 2.95), (x + w / 2, Y0 + .27, ZC + 2.95), .12, .14, 'zloto-okucia')
    sala(B, S, dok, lod) if dok else None
    # belkowanie, żarówki we fryzie, kasetony
    E = np.array([(-16.45, Y0), (-16.45, Y1 + .45), (16.45, Y1 + .45), (16.45, Y0)]); prof, zz, zp, _ = X.gzyms_glowny(0, 8.1, 1.5, .80, SG, 'zloto-okucia', dok); X.wyciag(S, E, prof, zamk=False)
    if dok > 1: X.zabki(S, E, .10, zz, zz + .165, .13, .20, .62, SG); X.kroksztyny(S, E, .24, zp, .42, .26, .22, 1.4, SG); X.rzad_zarowek(S, z_wys(odsun(E, .05, False), 8.72), lambda c: (0, -1, 0) if c[1] < Y1 + .6 else (np.sign(c[0]), 0, 0), .52, .09, dok=2)
    else: S.plat([z_wys(odsun(E, .05 + X.przed(dok), False), 8.50), z_wys(odsun(E, .05 + X.przed(dok), False), 8.96)], 'zarowki', od=(0, -4, 8.7), uv='pas')
    ky = [Y1 + .5, Y1 + 1.75, Y1 + 5.8, Y0 - .1]; S.lico([(-16.4, Y1 + .5, 8.42), (16.4, Y1 + .5, 8.42), (16.4, Y0, 8.42), (-16.4, Y0, 8.42)], 'kamien-4', kier=(0, 0, -1)) if dok else None
    for a, b in zip(ky, ky[1:]):
        for x0, x1 in zip(xs, xs[1:]):
            u0, u1, v0, v1 = x0 + .42, x1 - .42, a + .28, b - .28; k = max(1, round((v1 - v0) / .75)); S.plat([[(u0, v0 + (v1 - v0) * j / k, 8.40), (u1, v0 + (v1 - v0) * j / k, 8.40)] for j in range(k + 1)], 'zarowki', kier=(0, 0, -1), uv=np.array([[(0, j), (1, j)] for j in range(k + 1)], float))
            if dok > 1: X.wyciag(S, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], [(0, 8.40, SG), (.0, 8.22, 'zloto-okucia'), (.08, 8.16, SG), (.42, 8.12)], zamk=True)
    if dok: [S.belka((x, Y1 + .5, 8.20), (x, Y0, 8.20), .62, .24, SG) for x in xs] if dok < 2 else None
    S.wn = True; [W.zyrandol(B, S, x, Y1 + 5.6, 7.2, 1.0, dok, 8, .9, lampa=dok == 1) for x in (-8.9, 0, 8.9)] if dok else None; S.wn = False
    # taras nad wejściem
    S.lico([(-17.1, Y1 - .2, ZT + .01), (17.1, Y1 - .2, ZT + .01), (17.1, Y0, ZT + .01), (-17.1, Y0, ZT + .01)], SP, kier=(0, 0, 1)); T.szachownica(S, -16.3, 16.3, Y1 + .55, Y0 - .1, ZT + .018, 1.15, SG, SP, .35, SD) if dok > 1 else None
    BL = np.array([(-16.75, Y0 + .1), *[(x, Y1 + .12) for x in (-16.75, *xs[1:-1], 16.75)], (16.75, Y0 + .1)]); X.balustrada(S, BL, ZT, 1.05, SG, dok, slupki=range(1, 9), tralki=1.55 if dok > 1 else None); [T.stolik_kawiarniany(S, x, Y1 + 2.7 + .5 * (i % 2), ZT + .02, dok, i, ludzie=(2, 0, 2, 1)[i % 4] if dok > 1 else i % 2, kat=x) for i, x in enumerate((-13.6, -9.4, -5.2, 5.2, 9.4, 13.6))]; g = B.zielen[1 if dok == 0 else 0]
    for x in (-16.75, *xs[1:-1], 16.75): X.tocz(S, x, Y1 + .12, [(.16, 0, SG), (.12, .08, SG), (.30, .26, SG), (.34, .32, SG), (.30, .33)], 14 if dok > 1 else 6, z=ZT + (1.18 if dok else 1.05)); g.krzew(x, Y1 + .12, ZT + (1.36 if dok else 1.2), 'niski', .46, x, .35)
    # dywan po stopniach, złote pręty, liny, portierzy
    b, y = 2.1, Y1 - .4
    if not dok: S.plat([[(-b, u, v), (b, u, v)] for u, v in ((Y0, ZC + .02), (y, ZC + .02), (y - 2.4, Z0 + .10), (y - 5.2, Z0 + .04))], 'dywan-czerwony', kier=(0, -.5, 1), gl=False); [S.plat([[(e * (b + .02), u, v + .02), (e * (b + .12), u, v + .02)] for u, v in ((Y0, ZC + .02), (y, ZC + .02), (y - 2.4, Z0 + .10), (y - 5.2, Z0 + .04))], 'linia-ciepla', kier=(0, -.5, 1), gl=False) for e in (-1, 1)]
    if dok:
        W2 = [(Y0 - .05, ZC + .015)] + [v for i in range(6) for v in ((y - .42 * i - .035, ZC - .23 * i + .015), (y - .42 * i - .035, ZC - .23 * (i + 1) + .015))] + [(y - 5.2, Z0 + .035)]; S.plat([[(-b, u, v), (b, u, v)] for u, v in W2], 'dywan-czerwony', kier=(0, -.5, 1), gl=False); [S.plat([[(e * (b + .02), u, v + .004), (e * (b + .10), u, v + .004)] for u, v in W2], 'linia-ciepla', kier=(0, -.5, 1), gl=False) for e in (-1, 1)]
        for e in (-1, 1): S.plat([[(e * (b - .16), u, v + .006), (e * (b - .06), u, v + .006)] for u, v in W2], 'zloto-okucia', kier=(0, -.5, 1), gl=False)
        if dok > 1: [S.rura([(-b - .12, y - .42 * i - .075, ZC - .23 * (i + 1) + .05), (b + .12, y - .42 * i - .075, ZC - .23 * (i + 1) + .05)], .018, 'zloto-okucia', 6, (True, True)) for i in range(5)]
        for e in (-1, 1): W.poslupki(S, [(e * 2.75, y - 2.75 - 1.5 * i) for i in range(3)], Z0 + .02, dok)
        S.wn = True; pz = 1
        for e in (-1, 1): L.osoba(S, e * 2.9, Y1 + .1, ZC, -90 + e * 14, 0, 'rozmowa', 3 if e < 0 else 1, 1, pz, kto=L.PORTIER)
        for i, (px, py, pzz, k, nr, poza) in enumerate(((-.7, y - 3.9, Z0 + .04, 90, 3, 'idzie'), (.35, y - 3.8, Z0 + .04, 92, 6, 'idzie'), (-6.4, Y1 + 4.2, ZC, 40, 11, 'rozmowa'), (-5.5, Y1 + 4.8, ZC, 215, 2, 'rozmowa'), (7.0, Y1 + 5.0, ZC, 180, 9, 'rozmowa'), (6.1, Y1 + 5.1, ZC, 5, 13, 'rozmowa'), (.9, Y1 + 3.2, ZC, 80, 7, 'idzie'))): L.osoba(S, px, py, pzz, k, nr, poza, nr % 6, nr, 1) if dok > 1 or i in (0, 3) else None
        if dok > 1: [L.osoba(S, px, py, ZT + .02, k, nr, 'rozmowa', nr % 4, nr, 1) for px, py, k, nr in ((-1.2, Y1 + 1.0, -80, 4), (-.3, Y1 + 1.3, 200, 10), (1.6, Y1 + 5.6, -95, 15), (2.4, Y1 + 5.4, 170, 1))]
        S.wn = False


def dziedziniec(B, S, dok, lod):
    """Dziedziniec: podjazd dookoła owalnego basenu, fontanna z misami, ogrody ze złotymi kolorami kart, kandelabry, limuzyny."""
    l = 1 if dok == 0 else 0; C.plac(S, *DZ_, l, 0, oczko=6.5 if dok > 1 else 13.0, pod=lambda x, y: abs(x) < 57 and 8 < y < 33); z = Z0 + .014; x, y = 0.0, -34.5; n = 84 if dok > 1 else 56 if dok else 28; O = owal(27.0, 10.4, n, 2.3, x, y); hx, hy = DZ_[0] / 2 - .5, DZ_[1] / 2 - .5
    # murek działki: kamienny z czapą, na słupkach kule
    M = np.array([(hx, -hy), (hx, hy), (-hx, hy), (-hx, -hy)]); X.wyciag(S, M, [(.18, Z0, SP), (.18, Z0 + .72, SG), (.26, Z0 + .76, SG), (.26, Z0 + .86, SG), (0, Z0 + .94, SG), (-.26, Z0 + .86, SG), (-.26, Z0 + .76, SG), (-.18, Z0 + .72, SP), (-.18, Z0)], zamk=False, konce=(True, True))
    for a, b in zip(M, M[1:]):
        L_ = np.linalg.norm(b - a); k = max(1, round(L_ / 12.5))
        for i in range(k + 1):
            c = a + (b - a) * i / k
            if not dok: X.tocz(S, c[0], c[1], [(0, Z0 + .95, None), (.30, Z0 + 1.35, 'lampa-cicha'), (0, Z0 + 1.80)], 3); continue
            X.blok(S, c[0] - .34, c[0] + .34, c[1] - .34, c[1] + .34, Z0, Z0 + 1.15, .03, SG, dok=1); X.kula(S, (c[0], c[1], Z0 + 1.42), .26, 'lampa-cicha', 8 if dok > 1 else 6, 4 if dok > 1 else 3)
    # basen i fontanna
    X.wyciag(S, O, [(.42, Z0, 'marmur'), (.42, Z0 + .16, 'marmur'), (.38, Z0 + .20, 'marmur'), (.12, Z0 + .22, 'marmur'), (.05, Z0 + .30, 'marmur'), (.05, Z0 + .52, 'linia-ciepla'), (.05, Z0 + .56, 'marmur'), *X.zmat(X.wal(.05, Z0 + .56, Z0 + .76, .12, 5 if dok > 1 else 2), 'marmur'), (-.42, Z0 + .78, 'marmur'), (-.50, Z0 + .74, 'marmur'), (-.50, Z0 + .40)], zamk=True); F.lustro(S, odsun(O, -.5), Z0 + .56); zw = Z0 + .56
    F.misa(S, x, y, zw - .4, 2.7, 3.3, 'marmur', dok); F.misa(S, x, y, 2.65, 4.5, 1.7, 'marmur', dok); X.tocz(S, x, y, [(.42, 0, 'marmur'), (.30, .2, 'marmur'), (.22, .7, 'marmur'), (.34, .95, 'zloto-okucia'), (.10, 1.1)], 16 if dok > 1 else 6, z=4.45); [X.znak(S, X.Rama((x, y, 6.35), (0, s, 0)), 'pik', .85, .20, dok=dok) for s in (-1, 1)]
    if dok:
        w = 2 * PI / 28 if dok > 1 else 2 * PI / 12
        for i in range(int(round(2 * PI / w))):                                    # woda spływa z mis
            q = i * w; c, s = math.cos(q), math.sin(q); F.struga(S, (x + 3.42 * c, y + 3.42 * s, 2.72), (x + 4.05 * c, y + 4.05 * s, zw), .10, .04, dok, nr=i, krople=False)
            if i % 2 == 0: F.struga(S, (x + 1.77 * c, y + 1.77 * s, 4.52), (x + 2.25 * c, y + 2.25 * s, 2.72), .08, .035, dok, nr=i + 40, krople=False)
    k = 18 if dok > 1 else 14
    for i in range(k): q = 2 * PI * (i + .5) / k; c, s = math.cos(q), math.sin(q); p0, p1 = (x + 23.6 * c, y + 7.6 * s, zw), (x + 12.6 * c, y + 4.6 * s, zw); F.struga(S, p0, p1, 4.4, .055, dok, nr=i + 80); F.dysza(S, p0[0], p0[1], zw, dok)
    fale = (('ruch_fontanna_1', [(-15.5, 0), (15.5, 0)], 9.0, 9), ('ruch_fontanna_2', [(-9.5, 0), (9.5, 0)], 7.0, 7), ('ruch_fontanna_3', [(-20.5, 0), (20.5, 0)], 5.5, 8)); nr = 1
    for nz, pk, h, okres in fale:
        Q = B.cz(lod, nz)
        for px, py in pk: F.slup(B, Q, px, y + py, zw, h, .12, dok, nr=nr if dok == 1 else None); nr += 1; F.dysza(S, px, y + py, zw, dok)
        if lod == 0: B.ruch(nz, 'przesuw', (0, 0, zw), (0, 0, -1), 'Słupy wody rosną i opadają na zmianę.', zakres=round(h * .38, 2), okres=okres, postoj=.05, cien=False)
    # podjazd z krawężnikami
    R = lambda a, b: owal(a, b, n, 2.3, x, y); I, Wz = R(29.0, 12.2), R(37.0, 17.0); Wz[:, 1] = np.clip(Wz[:, 1], -51.2, -17.4); I[:, 1] = np.clip(I[:, 1], -46.5, -22.2); S.plat([z_wys(I, z), z_wys(Wz, z)], 'rama', kier=(0, 0, 1), zj=True, gl=False)
    for e in (-1, 1): S.lico([(e * 27.0 - 3.4, -51.85, z - .001), (e * 27.0 + 3.4, -51.85, z - .001), (e * 27.0 + 3.0, -44.0, z - .001), (e * 27.0 - 3.0, -44.0, z - .001)], 'rama', kier=(0, 0, 1))
    zb = Z0 + .006
    if dok:
        kr = [(0, Z0, SP), (0, Z0 + .10, SG), (-.03, Z0 + .13, SG), (-.17, Z0 + .13, SG), (-.20, Z0 + .10, SP), (-.20, Z0)]; X.wyciag(S, odsun(I, .1), kr, zamk=True); g = Wz[Wz[:, 1] > -43.5]; j = int(np.argmax(np.linalg.norm(np.diff(np.vstack([g, g[:1]]), axis=0), axis=1))); X.wyciag(S, odsun(np.roll(g, -j - 1, 0), .1, False), kr, zamk=False, konce=(True, True))
    for e in (-1, 1):
        for dx, rodzaj in ((43.5, 'pik' if e < 0 else 'trefl'), (56.0, 'kier' if e < 0 else 'karo')):
            px, py = e * dx, -25.3; P = [(px - 1.35, py - 1.35), (px + 1.35, py - 1.35), (px + 1.35, py + 1.35), (px - 1.35, py + 1.35)]; X.wyciag(S, P, [(.42, Z0, SD), (.42, Z0 + .26, SD), (.30, Z0 + .34, SG), (.12, Z0 + .48, SG), (.04, Z0 + .56, SC), (0, Z0 + .60, SC), (0, Z0 + 1.72, SG), (.10, Z0 + 1.78, SG), *X.zmat(X.luk(.10, Z0 + 1.78, .30, Z0 + 1.98, False, 3 if dok > 1 else 1), SG), (.30, Z0 + 2.12, 'zloto-okucia'), (.24, Z0 + 2.18, SG), (-.6, Z0 + 2.24)], zamk=True) if dok else S.bryla(P, Z0, 2.3, SC, gora=SG)
            S.lico([(px - .8, py - .8, Z0 + 2.24), (px + .8, py - .8, Z0 + 2.24), (px + .8, py + .8, Z0 + 2.24), (px - .8, py + .8, Z0 + 2.24)], SG, kier=(0, 0, 1)); [X.znak(S, X.Rama((px, py + s * .0, 5.0), (0, s, 0)), rodzaj, 2.5, .34, dok=dok) for s in (-1, 1)]
        for y0, y1, dr in ((-44.0, -31.0, ((42.6, -33.4), (58.6, -41.6))), (-18.6, -2.4, ((42.6, -16.2), (58.4, -4.8)))):
            q0, q1 = sorted((e * 40.0, e * 61.0)); P = zaokr(q0, q1, y0, y1, 2.2, 6 if dok > 1 else 3 if dok else 1); T.pas(S, P, .28, 1.15, zb, SD, dok=dok); T.pas(S, P, 1.15, 1.45, zb, SG, dok=dok); T.parter(S, q0 + 4.2, q1 - 4.2, y0 + 3.2, y1 - 3.2, Z0 + .24, dok); B.zielen[1 if l else 0].krzew((q0 + q1) / 2, (y0 + y1) / 2, Z0 + .3, 'hortensja', 1.15, e, .4)
            C.rabata(S, zaokr(q0, q1, y0, y1, 2.2, 6 if dok > 1 else 3 if dok else 1), l, 6, [(e * a, b) for a, b in dr])      # tyle samo krzewów na każdym poziomie, inaczej przy zbliżaniu przeskakują
    # latarnie dają kręgi na placu, a fasadę oświetlają od dołu reflektory: pary na trawniku przed pawilonami i na cokolikach przed skrzydłami, po jednym
    # przed wieżami i na tarasie (stamtąd do ściany jest dwa razy bliżej)
    for e in (-1, 1):
        for px, py, pz, ile, cok in ((47.4, -16.5, Z0 + .10, 2, False), (54.6, -16.5, Z0 + .10, 2, False), (33.6, -14.6, Z0, 2, True), (23.4, -15.2, Z0, 1, True), (5.6, -10.25, ZT + .02, 1, False), (13.4, -10.25, ZT + .02, 1, False)):
            sz = 1.6 if pz < 5 else .95
            if cok and dok: h_ = (ile - 1) * 1.05 + 1.05; X.blok(S, e * px - h_, e * px + h_, py - .34, py + .34, Z0, Z0 + .22, .03, SG, dok=dok)
            [X.reflektor(S, e * px + q * 1.05, py, 0, dok, pz + (.22 if cok else 0), sz, 32 if ile > 1 else 38) for q in ((-1, 1) if ile > 1 else (0,))]
    for e in (-1, 1):
        for px, py, r_ in ((48.8, -48.6, 3.1), (38.6, -25.3, 5.0), (14.0, -50.2, 4.0), (21.5, -8.6, 4.2), (36.0, 1.2, 4.4), (53.0, -1.2, 3.8)): X.kandelabr(B, S, e * px, py, Z0, 4.6, dok, r_)
    for px, k in ((-30, -90), (30, -90)): C.lampa(B, S, px, 48, l, 6.0, k, 1.4, 7.0)
    [auta.auto(S, *p, model='limuzyna', lakier=m, poziom=(1 if m == 'auto-biel' else 2) if dok > 1 else 2 if dok else 3) for p, m in (((-7.4, -19.9, 180), 'auto-czern'), ((9.6, -19.9, 182), 'auto-biel'), ((33.4, -30.0, 98), 'auto-bordo'), ((-33.0, -38.5, -82), 'auto-czern'))]
    if lod == 0: B.punkt('M_wejscie', (0, Y1 - 8.0, Z0), (0, -1, 0)); B.punkt('M_ladowisko_1', (48, 44, 3.66), szerokosc=14.0, glebokosc=14.0); B.punkt('M_wjazd_1', (-40, 42, Z0), (0, 1, 0), szerokosc=6.0, wysokosc=4.2); K.modul(B, 'ogrod_lewy', -50.0, -38.0, 18.0, 9.0); K.modul(B, 'ogrod_prawy', 50.0, -38.0, 18.0, 9.0); K.modul(B, 'tyl', -10.0, 43.0, 70.0, 14.0)
    C.ladowisko(S, 48.0, 44.0, 3.6, 7.0, l)


DZ_ = (130.0, 104.0)
