# -*- coding: utf-8 -*-
"""KASYNO LUKSUSOWE „PAŁAC”: kamienny pałac z dwiema wieżami, portykiem i miedzianymi kopułami. Zamiast zegara kręci się koło ruletki, dziedziniec
wypełnia wielka fontanna, a za szkłem parteru widać salę gry. Wzór: kasyna Riwiery. Użytkownik przyjął projekt 2026-12-28.

Trzy poziomy szczegółu z jednego opisu: `dok` 2 z kilku metrów, 1 z ulicy, 0 z daleka. Obrys, okna i światła są na każdym w tych samych miejscach.
Podgląd i eksport: `buduj.py kasyno-luksusowe`.
"""
import math
import numpy as np
import auta
import czesci as C
import kasyna_czesci as K
import kasyna_wnetrza as W
import klasyka as X
import liscie
import postacie as L
import taras as T
from czesci import Z0
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr

DZ = (130.0, 104.0); YF, YT, YP, YC = 6.0, 34.0, 3.0, -1.0      # lica: skrzydła, tył, pawilony na końcach, korpus środkowy
ZC, Z1, ZP = 1.5, 9.0, 9.7                                    # cokół, pas nad parterem i wysokość piętra
ZE, ZK = 15.8, 17.3                                           # belkowanie: spód i wierzch
ZG0, ZG = 18.9, 20.5                                          # belkowanie korpusu środkowego
SC, SP, SD, SG = 'kamien', 'kamien-2', 'kamien-3', 'kamien-4'      # ściana piętra, parter, cokół, gzymsy i oprawy
# obrys pałacu od narożnika korpusu środkowego w prawo, dookoła, do drugiego narożnika
OBRYS = np.array([(16, YC), (16, -4), (26, -4), (26, YF), (46, YF), (46, YP), (60, YP), (60, YT + 1), (46, YT + 1), (46, YT), (-46, YT), (-46, YT + 1), (-60, YT + 1), (-60, YP), (-46, YP), (-46, YF), (-26, YF), (-26, -4), (-16, -4), (-16, YC)], float)


def elewacja(S, r, x0, x1, osi, dok, fronty=True, pil=True, boki=(True, True)):
    """Odcinek ściany z `osi` osiami okien: boniowany parter z łukami, piętro z pilastrami i naczółkami nad oknami. r — płaszczyzna ściany."""
    dx = (x1 - x0) / osi; w1, w2 = min(2.3, dx * .54), min(1.8, dx * .42); osie = [x0 + dx * (i + .5) for i in range(osi)]; h1, h2 = 5.2, 3.6; p = lambda x, z: tuple(r.pkt([(x, z)], [0.0])[0])
    X.mur(S, r, x0, x1, ZC, Z1, [(x, ZC + 1.0, w1, h1, True) for x in osie], SP, dok); X.mur(S, r, x0, x1, ZP, ZE, [(x, ZP + .95, w2, h2, False) for x in osie], SC, dok)
    for i, x in enumerate(osie):
        X.okno(S, p(x, ZC + 1.0), r.n, w1, h1, X.zgaszone(p(x, ZC + 1.0), 0.35), SG, dok=dok, szer=.28); X.okno(S, p(x, ZP + .95), r.n, w2, h2, X.zgaszone(p(x, ZP + .95), 0.35), SG, dok=dok, luk_=False, szer=.24, front=(('trojkat', 'luk')[i % 2] if fronty and dok else None))
    if dok:
        kr = [x0] + [v for x in osie for v in (x - w1 / 2 - .34, x + w1 / 2 + .34)] + [x1]
        for a, b in zip(kr[::2], kr[1::2]):
            if b - a > .3: X.boniowanie(S, r, a + (.0 if a > x0 else .02), b - (.0 if b < x1 else .02), ZC, Z1 - .02, m=SP, dok=dok, przewiaz=0.0, gr=.09)
        for i in range(osi + 1):
            if not pil or (i == 0 and not boki[0]) or (i == osi and not boki[1]): continue
            w = min(.80, dx * .20); X.pilaster(S, r, x0 + dx * i + (w / 2 + .06 if i == 0 else -w / 2 - .06 if i == osi else 0), ZP, ZE, w, .18, SG, 'zloto-okucia', dok)
    # delikatna linia światła pod gzymsem piętra: nocą rysuje bryłę
    S.lico(r.pkt([(x0, Z1 - .10), (x1, Z1 - .10), (x1, Z1 - .04), (x0, Z1 - .04)], np.full(4, .12)), 'obrys', kier=tuple(r.n))


def sciany(S, dok):
    """Skrzydła, pawilony i tył: ściany, wspólne gzymsy dookoła, dachy."""
    t = max(dok - 1, 0) if dok < 2 else 1; fr = lambda c, n: X.Rama(c, n)
    for e in (-1, 1):
        a, b = sorted((e * 26.0, e * 46.0)); elewacja(S, fr((0, YF, 0), (0, -1, 0)), a, b, 5, dok, boki=(e > 0 or True, True)); a, b = sorted((e * 46.0, e * 60.0)); elewacja(S, fr((0, YP, 0), (0, -1, 0)), a, b, 3, dok)
        elewacja(S, fr((e * 60, 19.0, 0), (e, 0, 0)), -16.0, 16.0, 6, min(dok, 1)); elewacja(S, fr((e * 53.0, YT + 1, 0), (0, 1, 0)), -7.0, 7.0, 3, t, fronty=False)
        for y0, y1 in ((YP, YF), (YT, YT + 1)): X.mur(S, fr((e * 46, 0, 0), (-e, 0, 0)), *sorted((e * y0, e * y1)) if e < 0 else (-y1, -y0), ZC, ZE, [], SC, dok) if False else S.lico([(e * 46, y0, ZC), (e * 46, y1, ZC), (e * 46, y1, ZE), (e * 46, y0, ZE)], SC, kier=(-e, 0, 0))
        r = fr((e * 26, 1.0, 0), (e, 0, 0)); X.mur(S, r, -5.0, 5.0, ZC, Z1, [(0, ZC + 1.0, 2.3, 5.2, True)], SP, dok); X.mur(S, r, -5.0, 5.0, ZP, ZE, [(0, ZP + .95, 1.8, 3.6, False)], SC, dok); X.okno(S, (e * 26, 1.0, ZC + 1.0), (e, 0, 0), 2.3, 5.2, X.zgaszone((e * 26, 1.0, ZC + 1.0), 0.35), SG, dok=dok); X.okno(S, (e * 26, 1.0, ZP + .95), (e, 0, 0), 1.8, 3.6, X.zgaszone((e * 26, 1.0, ZP + .95), 0.35), SG, dok=dok, luk_=False, front='luk' if dok else None)
        S.lico([(e * 16, -4, ZC), (e * 16, YC, ZC), (e * 16, YC, ZE), (e * 16, -4, ZE)], SC, kier=(-e, 0, 0))
    elewacja(S, fr((0, YT, 0), (0, 1, 0)), -46.0, 46.0, 18, t, fronty=False)
    X.sciana_cienia(S, OBRYS, .2, ZK - .2)
    if dok: [S.plat([z_wys(odsun(OBRYS, u, False), Z0 + .020), z_wys(odsun(OBRYS, v, False), Z0 + .020)], m, kier=(0, 0, 1), gl=False) for u, v, m in ((.30, 1.10, SD), (1.10, 1.32, SG))]      # opaska z ciemnego kamienia przy murze
    k = dict(zamk=False); X.wyciag(S, OBRYS, [(.30, Z0, SD), (.30, ZC - .42, SD), *X.zmat(X.luk(.30, ZC - .42, .12, ZC - .16, False, 3 if dok > 1 else 1), SD), (.12, ZC - .06, SD), (.0, ZC, SD), (-.3, ZC)], **k)
    X.wyciag(S, OBRYS, [(0, Z1, SG), (.10, Z1 + .02, SG), (.10, Z1 + .16, 'zloto-okucia'), (.14, Z1 + .19, SG), *X.zmat(X.luk(.14, Z1 + .19, .36, Z1 + .40, True, 4 if dok > 1 else 1), SG), (.48, Z1 + .42, SG), (.48, Z1 + .60, SG), (.44, Z1 + .66, SG), (0, ZP + .02)], **k)
    prof, zz, zp, wy = X.gzyms_glowny(0, ZE, ZK - ZE, .95, SG, 'zloto-okucia', dok); X.wyciag(S, OBRYS, prof, **k)
    if dok > 1:
        F = [OBRYS[i:i + 2] for i in range(len(OBRYS) - 1) if OBRYS[i][1] < 30 and OBRYS[i + 1][1] < 36]
        for q in F: X.zabki(S, q, .10, zz, zz + .165, .13, .24, .76, SG); X.kroksztyny(S, q, .24, zp, .56, .28, .22, 1.4, SG)


def dachy(B, S, dok):
    """Mansardy nad skrzydłami, attyka z tralkami i wazami od ulicy, kopuły pawilonów."""
    dd = 'blacha-2'
    for e in (-1, 1):
        a, b = sorted((e * 26.5, e * 45.4)); P = [(a, YF + 1.0), (b, YF + 1.0), (b, YT - .6), (a, YT - .6)]; X.mansarda(S, P, ZK, 5.4, dok=dok)
        for i in range(4):
            x = a + (b - a) * (i + .5) / 4; X.lukarna(S, x, YF + 1.06, ZK + .25, 1.35, 2.25, 2.4, SG, dok); X.lukarna(S, x, YT - .66, ZK + .25, 1.35, 2.25, 2.4, SG, min(dok, 1), kier=1) if dok else None
        gz = [(e * 26.4, YF + .15), (e * 46.15, YF + .15)][::e] if e > 0 else [(-46.15, YF + .15), (-26.4, YF + .15)]; xs = np.linspace(gz[0][0], gz[1][0], 6); L_ = np.array([(x, YF + .15) for x in xs]); X.balustrada(S, L_, ZK, 1.05, SG, dok, slupki=range(6), tralki=1.5 if dok > 1 else None); [X.wazon(S, x, YF + .15, ZK + (1.18 if dok else 1.05), 1.25, SG, dok) for x in xs[1:-1:2]]
        a, b = sorted((e * 46.15, e * 59.85)); L_ = np.array([(a, YT + .8), (a, YP + .15), (b, YP + .15), (b, YT + .8)]) if e > 0 else np.array([(a, YT + .8), (a, YP + .15), (b, YP + .15), (b, YT + .8)]); L_ = np.vstack([L_[0], L_[1], ((a + b) / 2, YP + .15), L_[2], L_[3]]); S.lico([(a, YP + .1, ZK + .02), (b, YP + .1, ZK + .02), (b, YT + .9, ZK + .02), (a, YT + .9, ZK + .02)], dd, kier=(0, 0, 1)); X.balustrada(S, L_[1:4], ZK, 1.05, SG, dok, slupki=(0, 1, 2), tralki=1.5 if dok > 1 else None); [X.balustrada(S, q, ZK, 1.05, SG, dok, slupki=(), tralki=0 if dok > 1 else None) for q in (L_[:2], L_[3:])]; [X.wazon(S, x, y, ZK + (1.18 if dok else 1.05), 1.35, SG, dok) for x, y in (L_[1], L_[3])]
        cx, cy = e * 53.0, YP + 8.6; n = 40 if dok > 1 else 28 if dok else 14; X.tocz(S, cx, cy, [(6.7, 0, SG), (6.7, .30, SG), (6.35, .42, SC), (6.35, 2.30, SG), (6.5, 2.36, SG), *X.zmat(X.luk(6.5, 2.36, 6.95, 2.72, False, 3 if dok > 1 else 1), SG), (6.95, 2.86, 'zloto-okucia'), (6.90, 2.96, 'blacha'), (6.2, 3.05)], n, z=ZK)
        if dok:
            for i in range(8):
                q = 2 * PI * (i + .5) / 8; c, s = math.cos(q), math.sin(q); X.oculus(S, (cx + 6.35 * c, cy + 6.35 * s, ZK + 1.36), (c, s, 0), .62, 0, SG, dok=dok)
        prof = X.krzywa_kopuly(6.2, 6.4, 11 if dok > 1 else 8 if dok else 4, .8, 2.0); X.kopula(S, cx, cy, ZK + 3.0, prof, n, zebra=8, rabkow=16, dok=dok, zeb=.20); z = ZK + 9.4; X.tocz(S, cx, cy, [(.95, -.10, 'zloto-okucia'), (.95, .10, 'zloto-okucia'), (.62, .22, SG), (.55, 1.55, SG), (.80, 1.66, 'zloto-okucia'), (.80, 1.80, 'blacha'), (.58, 2.10, 'blacha'), (.20, 2.55, 'zloto-okucia'), (.10, 2.70, 'zloto-okucia'), (.17, 2.86, 'zloto-okucia'), (.08, 3.05, 'zloto-okucia'), (0, 4.4)], 20 if dok > 1 else 8 if dok else 5, z=z)
    X.mansarda(S, [(-25.4, YF + 1.2), (25.4, YF + 1.2), (25.4, YT - .6), (-25.4, YT - .6)], ZK, 4.9, dok=dok); dach_z_gory(B, S, dok)


def dach_z_gory(B, S, dok):
    """To, na co patrzy gracz z góry: świetliki nad salami, kominy, a na skrajnych pawilonach tarasy z basenem."""
    for e in (-1, 1):
        T.szklany_dach(S, e * 36 - 3.6, e * 36 + 3.6, 13.6, 27.2, ZK + 5.4, 2.0, dok); T.szklany_dach(S, e * 19.0 - 1.9, e * 19.0 + 1.9, 12.4, 28.4, ZK + 4.9, 1.3, dok)
        for x, y in ((31.0, 11.6), (41.0, 11.6), (31.0, 29.0), (41.0, 29.0)): T.komin(S, e * x, y, ZK + 5.3, 1.7, 1.0, 2.5, dok)
        cx = e * 53.0; z = ZK + .03; S.lico([(cx - 6.5, 19.6, z), (cx + 6.5, 19.6, z), (cx + 6.5, 35.6, z), (cx - 6.5, 35.6, z)], SG, kier=(0, 0, 1)); T.basen(S, cx - 2.6, cx + 2.6, 23.0, 32.4, z, dok); g = B.zielen[1 if dok == 0 else 0]
        if not dok: [T.parasol(S, cx + s * 5.5, y, z, 1.25, 2.35, 'ub-szmaragd', 'ub-krem', 0) for s in (-1, 1) for y in (24.8, 30.0)]; continue
        for i, y in enumerate((23.6, 26.0, 28.6, 31.4)): [T.lezak(S, cx + s * 5.15, y, z, 0 if s < 0 else 180, dok) for s in (-1, 1)]
        for s, y in ((-1, 24.8), (1, 24.8), (-1, 30.0), (1, 30.0)): T.parasol(S, cx + s * 5.5, y, z, 1.25, 2.35, 'ub-szmaragd', 'ub-krem', dok)
        for x, y in ((cx - 5.6, 34.7), (cx - 2.0, 34.7), (cx + 2.0, 34.7), (cx + 5.6, 34.7), (cx - 5.6, 20.6), (cx + 5.6, 20.6)): X.blok(S, x - 1.1, x + 1.1, y - .42, y + .42, z, z + .55, .03, SP, dok=dok); g.krzew(x, y, z + .5, 'tawula', .62, x, .35)
        if dok > 1 and e > 0:
            S.wn = True; [L.osoba(S, x, y, z, k, nr, poza, nr % 4, nr, 1) for x, y, k, nr, poza in ((cx - 4.0, 21.6, 40, 3, 'rozmowa'), (cx - 3.2, 22.1, 215, 9, 'rozmowa'))]; S.wn = False


def wieze(B, S, dok):
    """Dwie wieże: parter i piętro jak skrzydła, wyżej belweder z arkadami i światłem, cebulasty hełm z latarnią."""
    for e in (-1, 1):
        cx, cy, h = e * 21.0, 1.0, 5.0; r = X.Rama((cx, -4.0, 0), (0, -1, 0)); X.mur(S, r, -h, h, ZC, Z1, [(0, ZC + 1.0, 2.9, 5.6, True)], SP, dok); X.mur(S, r, -h, h, ZP, ZE, [(0, ZP + .8, 2.5, 4.3, True)], SC, dok); X.okno(S, (cx, -4, ZC + 1.0), (0, -1, 0), 2.9, 5.6, 'okno-zgaszone', SG, dok=dok, szprosy=(3, 3)); X.okno(S, (cx, -4, ZP + .8), (0, -1, 0), 2.5, 4.3, X.zgaszone((cx, -4, ZP + .8), 0.5), SG, dok=dok, szprosy=(3, 2))
        if dok: [X.boniowanie(S, r, a, b, ZC, Z1 - .02, m=SP, dok=dok, gr=.09) for a, b in ((-h + .02, -1.82), (1.82, h - .02))]; [X.pilaster(S, r, x, ZP, ZE, .85, .20, SG, 'zloto-okucia', dok) for x in (-4.45, -2.9, 2.9, 4.45)]
        ZB, ZW, ZH = 21.2, 27.6, 29.2; P = np.array([(cx - h, cy - h), (cx + h, cy - h), (cx + h, cy + h), (cx - h, cy + h)]); k = h - .35; Pk = np.array([(cx - k, cy - k), (cx + k, cy - k), (cx + k, cy + k), (cx - k, cy + k)])
        S.lico(z_wys(P, ZK + .035), 'blacha-2', kier=(0, 0, 1)); S.lico(z_wys(Pk, ZH + .03), 'blacha-2', kier=(0, 0, 1)); X.wyciag(S, Pk, [(0, ZK, SC), (0, ZB - .5, SG), (.14, ZB - .42, SG), (.26, ZB - .20, SG), (.26, ZB - .04, 'zloto-okucia'), (.22, ZB, SG), (-.6, ZB)], zamk=True)
        for nx, ny in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            R = X.Rama((cx + nx * k, cy + ny * k, 0), (nx, ny, 0)); fr = ny < 0 or nx == e
            if dok: X.znak(S, X.Rama((cx + nx * (k + .02), cy + ny * (k + .02), 19.25), (nx, ny, 0)), ('kier', 'pik', 'karo', 'trefl')[(0 if nx == 0 and ny < 0 else 1 if nx else 2) + (1 if e > 0 else 0)], .92, .22, dok=dok if fr else 1, mb='zloto-okucia')
            X.mur(S, R, -k, k, ZB, ZW, [(0, ZB + .02, 4.4, 5.4, True)], SC, dok); O = X.rama_luku(4.4, 5.4, True, 18 if dok > 1 else 8 if dok else 5) + (0, ZB + .02); q = 'zloto-okucia'; X.wyciag(S, O, [(.42, 0, SG), (.42, .10, SG), (.34, .16, SG), (.12, .16, q), (.06, .18, SG), (0, .12, SG), (0, -.75)], rama=R, zamk=False); X.mur(S, X.Rama((cx + nx * (k - .75), cy + ny * (k - .75), 0), (-nx, -ny, 0)), -k + .75, k - .75, ZB, ZW, [(0, ZB + .02, 4.4, 5.4, True)], SP, min(dok, 1)) if dok else None
            if dok: [X.pilaster(S, R, x, ZB, ZW, .80, .18, SG, 'zloto-okucia', dok if fr else 1) for x in (-k + .55, k - .55)]; X.balustrada(S, np.array([R.pkt([(-2.2, 0)], [-.30])[0][:2], R.pkt([(2.2, 0)], [-.30])[0][:2]]), ZB, 1.0, SG, dok, tralki=1.5 if dok > 1 else None)
        S.lico(z_wys(Pk, ZB + .01), 'posadzka', kier=(0, 0, 1)); S.lico(z_wys(Pk, ZW - .02), 'schody-cieple', kier=(0, 0, -1)); W.zyrandol(B, S, cx, cy, ZW - 1.5, 1.2, min(dok, 1), 8, lampa=False) if dok else X.kula(S, (cx, cy, ZW - 2.2), .8, 'lampa-cicha', 6, 4)
        prof, zz, zp, _ = X.gzyms_glowny(0, ZW, ZH - ZW, .85, SG, 'zloto-okucia', dok); X.wyciag(S, Pk, prof, zamk=True)
        if dok > 1: X.zabki(S, Pk[[0, 1, 2]] if e > 0 else Pk[[3, 0, 1]], .10, zz, zz + .17, .13, .24, .76, SG)      # od ulicy i od zewnątrz
        n = 32 if dok > 1 else 24 if dok else 12; X.tocz(S, cx, cy, [(4.75, 0, SG), (4.75, .45, SG), (4.55, .60, 'blacha')], n, z=ZH); hel = X.krzywa_kopuly(4.55, 7.6, 13 if dok > 1 else 10 if dok else 5, 1.15, 1.55, .17); X.kopula(S, cx, cy, ZH + .55, hel, n, zebra=8, rabkow=0, dok=dok, zeb=.17); z = ZH + 8.1
        X.tocz(S, cx, cy, [(1.55, -.08, 'zloto-okucia'), (1.55, .14, 'zloto-okucia'), (1.20, .24, 'posadzka'), (.85, .26)], 24 if dok > 1 else 10, z=z); X.tocz(S, cx, cy, [(.62, .26, 'lampa-cicha'), (.62, 2.0, 'lampa-cicha')], 16 if dok > 1 else 6, z=z)
        if dok: [X.tocz(S, cx + 1.02 * math.cos(q), cy + 1.02 * math.sin(q), [(.15, .24, SG), (.15, .36, SG), (.095, .42, SG), (.085, 1.86, 'zloto-okucia'), (.16, 1.98, 'zloto-okucia'), (.16, 2.06)], 8 if dok > 1 else 4, z=z) for q in np.arange(8) * PI / 4]
        X.tocz(S, cx, cy, [(.7, 2.02, SG), (1.30, 2.06, SG), (1.42, 2.22, 'zloto-okucia'), (1.42, 2.34, 'blacha'), (1.05, 2.80, 'blacha'), (.62, 3.30, 'blacha'), (.25, 3.85, 'zloto-okucia'), (.14, 4.0, 'zloto-okucia'), (.30, 4.24, 'zloto-okucia'), (.14, 4.48, 'zloto-okucia'), (.07, 4.9, 'zloto-okucia'), (0, 7.4)], 24 if dok > 1 else 10 if dok else 5, z=z); B.punkt('M_lampa_ostrz_%d' % (1 if e < 0 else 2), (cx, cy, z + 7.4)) if len(B.punkty) < 2 else None


def korpus(B, S, dok, lod):
    """Środek pałacu: siedem wysokich okien między pilastrami, szczyt z kołem ruletki, kopuła z kartami."""
    r = X.Rama((0, YC, 0), (0, -1, 0)); osie = [-13.35, -8.9, -4.45, 0, 4.45, 8.9, 13.35]; X.mur(S, r, -16, 16, ZP, ZG0, [(x, ZP + .55, 2.6, 7.6, True) for x in osie], SC, dok)
    for x in osie: X.okno(S, (x, YC, ZP + .55), (0, -1, 0), 2.6, 7.6, 'szyba' if dok else 'szklo-hali', SG, dok=dok, szprosy=(3, 4), prog=False, szer=.26)
    if dok: sala_balowa(B, S, dok)
    if dok: [X.pilaster(S, r, x, ZP, ZG0, .92, .30, SG, 'zloto-okucia', dok) for x in (-15.45, -11.12, -6.68, -2.22, 2.22, 6.68, 11.12, 15.45)]
    P = np.array([(-16, 30), (-16, YC), (16, YC), (16, 30)], float); prof, zz, zp, _ = X.gzyms_glowny(0, ZG0, ZG - ZG0, .95, SG, 'zloto-okucia', dok); X.wyciag(S, P, prof, zamk=False)
    if dok > 1: X.zabki(S, P, .10, zz, zz + .17, .13, .20, .62, SG); X.kroksztyny(S, P[1:3], .24, zp, .56, .30, .24, 1.4, SG)
    for e in (-1, 1): S.lico([(e * 16, YC, ZK - .3), (e * 16, 31.6, ZK - .3), (e * 16, 31.6, ZG0), (e * 16, YC, ZG0)], SC, kier=(e, 0, 0))
    S.lico([(-16, 31.6, ZK), (16, 31.6, ZK), (16, 31.6, ZG), (-16, 31.6, ZG)], SC, kier=(0, 1, 0)); S.lico([(-16, YC, ZG), (16, YC, ZG), (16, 31.6, ZG), (-16, 31.6, ZG)], 'blacha-2', kier=(0, 0, 1))
    for e in (-1, 1): q = np.array([(-15.7, YC + .2), (-11.4, YC + .2), (-8.1, YC + .2)]) if e < 0 else np.array([(8.1, YC + .2), (11.4, YC + .2), (15.7, YC + .2)]); X.balustrada(S, q, ZG, 1.1, SG, dok, slupki=(0, 1, 2), tralki=1.5 if dok > 1 else None); X.wazon(S, e * 15.7, YC + .2, ZG + (1.23 if dok else 1.1), 1.5, SG, dok); X.wazon(S, e * 11.4, YC + .2, ZG + (1.23 if dok else 1.1), 1.2, SG, dok)
    # szczyt: kamienna arkada z kołem ruletki, po bokach esownice
    y0, z0, a, b, zl, rk = YC - .55, ZG, 5.85, 5.75, 4.9, .92; n = 40 if dok > 1 else 18 if dok else 10; t = np.linspace(0, PI, n + 1); O = np.vstack([[(a, 0)], np.stack([a * np.cos(t), zl + b * np.sin(t)], 1), [(-a, 0)]]); R = X.Rama((0, y0, z0), (0, -1, 0)); S.grupa(); S.lico(R.pkt(O * (.96, .985), np.full(len(O), .02)), SC, kier=(0, -1, 0))
    S.grupa(); S.lico(R.pkt(O * (1.09, 1.03), np.full(len(O), -7.0)), 'blacha', kier=(0, 1, 0)); X.wyciag(S, O, [(.55, -7.0, 'blacha'), (.55, .20, SG), (.50, .30, 'zloto-okucia'), (.40, .34, SG), (.30, .26, SG), (.02, .26, SG), (-.02, .20, 'zloto-okucia'), (-.12, .20, SG), (-.16, .10, SG), (-.36, .10, SG), (-.40, .02)], rama=R, zamk=False); X.wyciag(S, np.array([(-8.6, y0 + 1.0), (-8.6, y0 - .35), (8.6, y0 - .35), (8.6, y0 + 1.0)]), [(0, ZG, SG), (0, ZG + .30, SG), *X.zmat(X.luk(0, ZG + .30, .16, ZG + .46, False, 3 if dok > 1 else 1), SG), (.16, ZG + .56, SG), (.10, ZG + .60, SG), (-.6, ZG + .62)], zamk=False)
    if dok:
        for e in (-1, 1): X.esownica(S, R, e * 6.38, .62, 2.15, 4.3, .30, e, SG, SC, dok)
        K.zeton(S, (0, y0 - .50, z0 + zl + b + .55), 1.25, .34, (0, -1, 0), 'pik', 0 if dok > 1 else 1)
    else: q = np.arange(8) * PI / 4; U = lambda r, d: np.stack([r * np.cos(q), np.full(8, y0 - .72 - d), z0 + zl + b + .55 + r * np.sin(q)], 1); S.plat([U(1.25, 0), U(.85, .02)], lambda i, j: 'biel-sw' if j % 2 else 'karmin-ciche', kier=(0, -1, 0), zj=True, gl=False); S.lico(U(.85, .02), 'biel-sw', kier=(0, -1, 0))
    Q = B.cz(lod, 'ruch_ruletka'); c = np.array((0, y0 - .10, z0 + 5.62)); w = K.uklad(tuple(c), (0, -1, 0)); m = 74 if dok > 1 else 37; kr = lambda q, d, m=m: w(np.stack([q * rk * np.cos(np.arange(m) * 2 * PI / m), q * rk * np.sin(np.arange(m) * 2 * PI / m)], 1), d); g = lambda i, j: 'zeton-3' if j * 37 // m == 0 else 'karmin-ciche' if (j * 37 // m) % 2 else 'czern'
    with Q.wstaw(tuple(c), R=np.stack([(1.0, 0, 0), (0, 0, 1.0), (0, -1.0, 0)], 1)):
        pr = lambda L_: [(p[0] * rk, *p[1:]) for p in L_]; X.tocz(Q, 0, 0, pr([(5.0, 0, 'zloto-okucia'), (5.02, .22, 'zloto-okucia'), (4.90, .34, 'zloto-okucia'), (4.55, .34, 'zloto-okucia'), (4.45, .26)]), m); X.tocz(Q, 0, 0, pr([(3.05, .12, 'zloto-okucia'), (3.0, .26, 'mahon'), (2.1, .44, 'mahon'), (1.2, .52, 'zloto-okucia'), (.95, .62, 'zloto-okucia'), (.50, .78, 'zloto-okucia'), (.30, 1.0, 'zloto-okucia'), (0, 1.06)]), 48 if dok > 1 else 16)
    Q.plat([kr(4.46, .26), kr(3.05, .14)], g, kier=(0, -1, 0), zj=True, gl=False)
    if dok:
        for i in range(37): q = 2 * PI * i / 37; u = np.array((math.cos(q), math.sin(q))) * rk; Q.belka(tuple(w([u * 3.1], .22)[0]), tuple(w([u * 4.45], .32)[0]), .07, .12, 'zloto-okucia')
        for q in np.arange(4) * PI / 2 + PI / 4: u = np.array((math.cos(q), math.sin(q))) * rk; Q.rura([tuple(w([u * .4], .86)[0]), tuple(w([u * 2.0], .80)[0])], .10, 'zloto-okucia', 8 if dok > 1 else 4); X.kula(Q, tuple(w([u * 2.15], .80)[0]), .24, 'zloto-okucia', 14 if dok > 1 else 6, 8 if dok > 1 else 4)
        X.rzad_zarowek(S, w(np.stack([5.32 * rk * np.cos(np.linspace(0, 2 * PI, 97)[:-1]), 5.32 * rk * np.sin(np.linspace(0, 2 * PI, 97)[:-1])], 1), .12), (0, -1, 0), .70, .105, zamk=True, dok=dok)
    if lod == 0: B.ruch('ruch_ruletka', 'obrot', tuple(c), (0, -1, 0), 'Koło ruletki w szczycie nad wejściem kręci się jak zegar.', okres=24, cien=False)
    # kopuła na planie zaokrąglonego kwadratu
    cy, n = 15.8, 72 if dok > 1 else 64 if dok else 24; D = owal(15.0, 15.0, n, 3.8, 0, cy); X.wyciag(S, D, [(.25, ZG, SG), (.25, ZG + .35, SG), (0, ZG + .48, SC), (0, ZG + 1.05, SG), (.10, ZG + 1.10, SG), *X.zmat(X.luk(.10, ZG + 1.10, .42, ZG + 1.42, False, 3 if dok > 1 else 1), SG), (.42, ZG + 1.56, 'zloto-okucia'), (.36, ZG + 1.66, 'blacha'), (-.35, ZG + 1.74)], zamk=True)
    if dok == 1: X.rzad_zarowek(S, z_wys(odsun(D, .03), ZG + .77), lambda q: (q[0], q[1] - cy, 0), 1.6, .12, zamk=True, dok=1)
    elif dok: X.rzad_zarowek(S, z_wys(odsun(D, .03), ZG + .77), lambda q: (q[0], q[1] - cy, 0), 1.6, .13, zamk=True, dok=2)
    else: S.plat([z_wys(odsun(D, .02 + X.przed(dok)), ZG + .60), z_wys(odsun(D, .02 + X.przed(dok)), ZG + .94)], 'zarowki', od=(0, cy, ZG), zj=True, uv='pas')
    prof = X.krzywa_kopuly(14.65, 12.6, 14 if dok > 1 else 13 if dok else 5, 3.4, 1.75); X.kopula(S, 0, cy, ZG + 1.7, prof, n, zebra=8, rabkow=32, dok=dok, kwadrat=1.8, zeb=.36); z = ZG + 14.3
    for i in range(8 if dok else 0):                                             # okrągłe okienka między żebrami, wieniec świateł nad gzymsem
        p = owal(1, 1, 720, 3.8)[(45 + 90 * i) % 720]; d = jedn(np.sign(p) * np.abs(p) ** 2.8); zo = 3.6; Rk = lambda h: float(np.interp(h, prof[:, 1], prof[:, 0])); c0 = np.array([0, cy]) + p * Rk(zo); c1 = c0 + d * ((Rk(zo - 1.15) - Rk(zo)) + .10); X.oculus(S, (*c1, ZG + 1.7 + zo), (*d, 0), .82, 2.2, SG, dok=dok)
    X.tocz(S, 0, cy, [(3.7, -.12, 'zloto-okucia'), (3.75, .14, 'zloto-okucia'), (3.5, .30, SG), (3.3, .75, SG), (3.45, .84, 'zloto-okucia'), (3.45, .98, 'zloto-okucia'), (3.2, 1.06, 'blacha-2'), (0, 1.12)], 48 if dok > 1 else 20 if dok else 10, z=z)
    for s in (-1, 1): karty(S, (0, cy + s * .55, z + 1.0), 8.2, s, dok)
    B.dodatki['wys_kart'] = round(z, 1)


def sala_balowa(B, S, dok):
    """Sala balowa nad portykiem: za wysokimi oknami widać z ulicy złocony sufit, trzy wielkie żyrandole i gości przy oknach."""
    S.wn = True; z0, z1, y0, y1 = ZP + .30, ZG0 - .15, YC + .02, 6.9; q = lambda P, k, m: S.lico(P, m, kier=k); q([(-15.9, y0, z0), (15.9, y0, z0), (15.9, y1, z0), (-15.9, y1, z0)], (0, 0, 1), 'orzech'); q([(-15.9, y1, z0), (15.9, y1, z0), (15.9, y1, z1), (-15.9, y1, z1)], (0, -1, 0), 'kamien'); q([(-15.9, y0, z1), (15.9, y0, z1), (15.9, y1, z1), (-15.9, y1, z1)], (0, 0, -1), 'kamien-4')
    for e in (-1, 1): q([(e * 15.9, y0, z0), (e * 15.9, y1, z0), (e * 15.9, y1, z1), (e * 15.9, y0, z1)], (-e, 0, 0), 'kamien')
    r = X.Rama((0, y1, 0), (0, -1, 0)); X.wyciag(S, np.array([(-15.9, y1), (15.9, y1)]), [(0, z1 - 1.1, 'kamien-4'), (.10, z1 - 1.0, 'zloto-okucia'), (.10, z1 - .8, 'kamien-4'), (.55, z1 - .12, 'zloto-okucia'), (.55, z1)], zamk=False)
    for x in (-13.35, -8.9, -4.45, 0, 4.45, 8.9, 13.35): X.okno(S, (x, y1, z0 + .8), (0, -1, 0), 2.4, 6.6, 'krysztal', 'zloto-okucia', dok=1, prog=False, klucz=False, gleb=.05, szer=.18); X.pilaster(S, r, x + 2.22, z0, z1 - 1.1, .7, .16, 'kamien-4', 'zloto-okucia', 1) if x < 13 else None
    for x in (-13.35, -8.9, -4.45, 0, 4.45, 8.9, 13.35):                         # zasłony upięte po bokach okien
        for e in (-1, 1): X.wyciag(S, np.array([(x + e * 1.75 + u * e, YC + .42 + .07 * (i % 2)) for i, u in enumerate(np.linspace(0, -.62, 7 if dok > 1 else 3))][::e]), [(0, z0 + .1, 'aksamit'), (0, z0 + 6.9)], zamk=False, kat=75)
    for x in (-9.6, 0, 9.6): W.zyrandol(B, S, x, 3.0, z1 - 2.1, 1.9, dok if x == 0 else min(dok, 1), 9, 2.0, lampa=dok == 1)
    if dok == 1: [B.lampa(x, 3.4, z1 - .8, .5, 6.0) for x in (-13, -5, 5, 13)]
    if dok > 1: [L.osoba(S, x, y, z0, k, nr, 'rozmowa', nr % 4, nr, 1) for x, y, k, nr in ((-9.3, .4, -70, 3), (-8.4, .7, 200, 8), (4.9, .6, -60, 13), (5.7, 1.0, 170, 5))]
    S.wn = False


def karty(S, c, h, s, dok):
    """Cztery karty w dłoni na szczycie kopuły, lico w stronę s·y."""
    K.wachlarz_kart(S, c, h, (0, s, 0), ('trefl', 'karo', 'pik', 'kier') if s < 0 else ('karo', 'pik', 'kier', 'trefl'), 0 if dok > 1 else 1, 20.0, tyl=True)


def zbuduj():
    B = C.Budowla('29', 'kasyno-luksusowe', 'Kasyno „Pałac”', DZ, 80.0, (92000, 13500)); from kasyno_luksusowe_dziedziniec import dziedziniec, portyk
    for lod, dok in ((0, 1), (1, 0), (-1, 2)):
        z = B.zielen[0]; B.zielen[0] = liscie.Sredna(0) if lod < 0 else liscie.Rzadka(0) if lod == 0 else z; S = B.cz(lod); X.poziom(dok); sciany(S, dok); dachy(B, S, dok); wieze(B, S, dok); korpus(B, S, dok, lod); portyk(B, S, dok, lod); dziedziniec(B, S, dok, lod)
        if lod < 0: B.zielen[-1], B.zielen[0] = B.zielen[0], z
    B.dodatki['lampy'] = B.lampy; return B
