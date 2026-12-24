# DWORZEC MIEJSKI przy alei: hala ekspresu i hala kolejki pod szklanymi kolebkami, w poprzek nich wysoka nawa z łukiem-wachlarzem od alei,
# z prawej wieża zegarowa, przez której bramę kolejka wjeżdża do hali. Metry, x ∈ [−300, 300], g ∈ [−70, 105], z = 0 na główce szyny.
#   dworzec('tn' | 'perla', detal)   budynek z placem; tory, wiadukt i pociąg: `miejski_tory.py`, `miejski_kolej.py`
# Poziomy: 2 z bliska, 1 z kilometra, 0 sylwetka. Funkcje części znają też 1,5: strona od placu w poziomie 2, bez drobnicy.
# Poziomy: aleja −33, hol −32,5, perony kolejki +1, perony ekspresu +2,1. Podtorze ekspresu rysuje gra: tutaj zostaje na nie koryto.
import functools
import sys
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import kiosk, lawka, tarcza_zegara
from sciana import gwiazda, kolumna
from miejski_czesci import *
from miejski_tory import GRUNT, HALA_G, KR_E, KR_K, ROZSTAW, XH, ZE, ZP, ekspres

LICO, WN = -66.0, -62.0                    # lico i wewnętrzna strona ściany od alei
TYL, TYLW = 58.0, 54.0                     # to samo od placu
SPOD = -3.6                                # spód płyty peronów
M = 24.0                                   # moduł konstrukcji: słupy, żebra i filary stoją na wielokrotnościach
POP, POPZ = 42.0, 48.0                     # poprzeczna nawa: wnętrze i zewnętrzne lico murów
FRONT = Kolebka(-42.5, 19.5, 15.0, 19.5)   # hala kolejki
GLOWNA = Kolebka(18.5, 35.5, 21.0, 37.0)   # hala ekspresu
NAWA = Kolebka(0.0, 43.0, 62.0, 43.0)      # poprzeczna; jej lokalne x to g
GRZB = (-23.0, -17.0)                      # rząd filarów między halami
WX, WG, WH = 188.4, -48.6, 20.2            # wieża: środek i pół boku
KRAW = (HALA_G - ROZSTAW / 2 - KR_K, HALA_G + ROZSTAW / 2 + KR_K)      # krawędzie peronów kolejki
STOP = (-14.0, -12.2)                      # stopnie między peronem kolejki i ekspresu
STUDNIA = (-46.0, 46.0, -38.0, -25.5)
RUCH_A = [(s * 112, s * 56, -58.6) for s in (-1, 1)]                    # schody ruchome: x dołu, x góry, g
RUCH_T = [(s * 96, s * 40, 44.0) for s in (-1, 1)] + [(s * 104, s * 160, 44.0) for s in (-1, 1)]
def otwor(x0, x1, g): a, c = sorted((x1, x1 - np.sign(x1 - x0) * 17)); return (a, c, g - 2.9, g + 2.9)


# ── ściany od ulicy ──
def skrzydlo(b, x0, x1, n, detal=2, wejscia=()):
    """Skrzydło licem ku −g: podcienie ze sklepami, pas ekranu na grubości płyty peronów, okna hali, gzyms z balustradą."""
    a = (x1 - x0) / n; xs = x0 + (np.arange(n) + .5) * a; fx = x0 + np.arange(n + 1) * a; g = LICO; k = 14 if detal > 1.5 else 8 if detal > 1 else 4; w, wo = a * .36, a * .37; zl, zo = -20.6, 9.6; P = lambda p, m: b.profil(p, x0, x1, m, zamkniety=False)
    b.sciana_z_lukami(x0, x1, GRUNT, -9.4, g, g + 4.6, [(c, w, zl, w) for c in xs], KAMIEN, KAMIEN_J, n=k)
    P([(g + 4.6, GRUNT + .4), (g + 4.6, GRUNT + 1.1)], COKOL); P([(g + 4.6, GRUNT + 1.1), (g + 4.6, zl + 1.4)], CIEPLE); P([(g + 4.6, zl + 1.4), (g + 4.3, zl + 1.4), (g + 4.3, zl + 3.2), (g + 4.6, zl + 3.2), (g + 4.6, -10)], [MOSIADZ, GRANAT, MOSIADZ, KAMIEN_C])
    P([(g + 4.6, -12.6), (g, -12.6)], KAMIEN_C)
    P([(g, -9.4), (g - 1.3, -8.8), (g - 1.3, -8.0), (g - .5, -7.7)], KAMIEN_J); P([(g - .5, -7.7), (g - .5, -.9)], TABLICA); P([(g - .5, -.9), (g - 1.6, -.3), (g - 1.6, .7), (g, .9)], [MOSIADZ, KAMIEN_J, KAMIEN_J]); P([(g - 1.32, -8.6), (g - 1.32, -8.2)], LAMPA)
    b.sciana_z_lukami(x0, x1, .9, 19.6, g, g + 4, [(c, wo, zo, wo) for c in xs], KAMIEN, KAMIEN_J, n=k); obroc(b, lambda q: tylko_lico(q, -x1, -x0, ZP, 19.6, 62.0, [(-c, wo, zo, wo) for c in xs], KAMIEN_J, k)) if detal > 1 else None
    P([(g, 19.6), (g - .8, 20.4), (g - .8, 21.4), (g - 2.4, 22.6), (g - 2.4, 24.0)], KAMIEN_J); P([(g - 2.4, 24.0), (g - 2.4, 25.1), (g - 1.9, 25.1), (g - 1.9, 24), (WN - .5, 24), (WN + 1.0, 20)], [KAMIEN_J, MOSIADZ, KAMIEN_J, STAL, STAL]); P([(g - .82, 20.6), (g - .82, 21.0)], LAMPA)
    if detal == 1.5: v = (xs[:, None] + w * np.array([-.6, -.2, .2, .6])).ravel(); b.skrzynie(np.column_stack([v, 0 * v + g + 4.45, 0 * v + GRUNT + 1.1]), (.26, .3, zl + .3 - GRUNT), MOSIADZ, 'z- z+ g+'); P([(g + 4.6, -27.6), (g + 4.35, -27.6), (g + 4.35, -27.2), (g + 4.6, -27.2)], MOSIADZ)
    for c in xs:
        b.witraz(c, wo, zo, wo, ZP + .4, g + 2.4, GALERIA, MOSIADZ_C, piony=5 if detal > 1.5 else 3 if detal > 1 else 1, poziomy=(4.6,) if detal > 1.5 else (), gr=.34 if detal > 1 else .6, gl=.6, wachlarz=7 if detal > 1.5 else 3, pierscienie=(.6,) if detal > 1 else (), n=k)
        if detal > 1.5:
            sklep(b, c, w, g + 4.6, zl); b.archiwolta(c, w, zl, w, g, KAMIEN_J, 1.1, .55, k, dol=GRUNT + 2.4); b.archiwolta(c, w - .35, zl, w - .35, g + 1.2, LAMPA, .22, .2, k, dol=GRUNT + 2.4); b.archiwolta(c, wo, zo, wo, g, KAMIEN_J, 1.0, .5, k, dol=.9); b.archiwolta(c, wo - .3, zo, wo - .3, g + .9, MOSIADZ, .32, .7, k, dol=.9)
            for z, h in ((zl + w, 2.6), (zo + wo, 2.2)): b.pudlo(c - .8, c + .8, g - 1.1, g, z - .6, z + h - .6, KAMIEN_J, 'g+')
    for x in fx if detal else ():                                              # pilastry: na dole granit z kinkietem, wyżej emalia z mosiądzem
        x = float(np.clip(x, x0 + 1.9, x1 - 1.9))
        if detal <= 1: b.pudlo(x - 1.7, x + 1.7, g - .9, g, GRUNT, -9.4, KAMIEN_J, 'z- g+ z+'); b.pudlo(x - 1.6, x + 1.6, g - .8, g, 2, 19.6, KAMIEN_J, 'g+ z- z+'); lico(b, x - .9, x + .9, g - .85, 3.5, 17, MOSIADZ); continue
        b.pudlo(x - 1.9, x + 1.9, g - 1.0, g, GRUNT, GRUNT + 2.6, COKOL, 'z- g+'); b.pudlo(x - 1.5, x + 1.5, g - .7, g, GRUNT + 2.6, -10.6, KAMIEN_J, 'z- g+'); b.pudlo(x - 1.9, x + 1.9, g - 1.2, g, -10.6, -9.2, KAMIEN_J, 'g+')
        plycina(b, x - 1.25, x + 1.25, g, 3.2, 17.0, 3 if detal > 1.5 else 1, .62, rama=detal > 1.5); b.pudlo(x - 1.9, x + 1.9, g - 1.2, g, 18.0, 19.6, KAMIEN_J, 'g+')
        if detal > 1.5: b.pudlo(x - .3, x + .3, g - 1.15, g - .7, -26.5, -22.5, LAMPA, 'g+'); b.toczenie((x, g - 1.4, 25.1), [(.55, 0), (.4, .5), (.16, .8), (.16, 1.5)], MOSIADZ, 6); kulka(b, x, g - 1.4, 27.2, .62, LAMPA)
    if detal > 1.5: u = np.arange(x0 + 1.3, x1, a / 8); b.skrzynie(np.column_stack([u, 0 * u + g - 1.5, 0 * u + 21.5]), (.9, 1.5, 1.0), KAMIEN_J, 'z+ g+')


def sklep(b, c, w, g, zl):
    """Witryna pod podcieniem: podział szyb, drzwi w granatowej ramie, szyld i markiza."""
    z0, z1 = GRUNT + 1.1, zl + 1.4; u = c + w * np.array([-.98, -.62, -.24, .24, .62, .98]); b.skrzynie(np.column_stack([u, 0 * u + g - .15, 0 * u + z0]), (.18, .3, z1 - z0), MOSIADZ, 'z- z+ g+')
    for z in (z0 + 3.0, z0 + 6.2): b.pudlo(c - w, c + w, g - .2, g, z, z + .2, MOSIADZ, 'g+ x- x+')
    d = w * .24; lico(b, c - d + .15, c + d - .15, g - .12, GRUNT + .4, z0 + 2.9, GRANAT)
    for e in (-1, 1): lico(b, c + e * d * .5 - d * .33, c + e * d * .5 + d * .33, g - .16, GRUNT + .9, z0 + 2.5, SZYBA_P); b.pudlo(c + e * .16 - .06, c + e * .16 + .06, g - .34, g - .2, GRUNT + 1.2, GRUNT + 2.5, MOSIADZ, 'g+ z- z+')
    for e in (-1, 1): m = c + e * w * .60; q = w * .34; b.kw([[(m - q, g - 1.7, z0 + 2.7), (m + q, g - 1.7, z0 + 2.7), (m + q, g - .1, z0 + 3.5), (m - q, g - .1, z0 + 3.5)], [(m - q, g - .1, z0 + 3.4), (m + q, g - .1, z0 + 3.4), (m + q, g - 1.7, z0 + 2.6), (m - q, g - 1.7, z0 + 2.6)], [(m - q, g - 1.7, z0 + 2.35), (m + q, g - 1.7, z0 + 2.35), (m + q, g - 1.7, z0 + 2.7), (m - q, g - 1.7, z0 + 2.7)]], [GRANAT, KAMIEN_C, MOSIADZ])
    lico(b, c - w * .55, c + w * .55, g - .36, zl + 1.95, zl + 2.7, LITERY)


def pylon(b, x, g, w, z0, z1, detal=2, k=1.0, d=None, ekran=False):
    """Filar-latarnia: granitowa stopa, trzon z emalią na licu i bokach, schodkowa korona ze światłem; k — skala detalu, `ekran` — pionowa tablica u dołu lica."""
    d = w if d is None else d; o = lambda e: [(x + u, g + v) for u, v in osmiokat(w + e, (w + e) * .16, d + e)]; h = z1 - z0; r = min(w, d); q = Bufor()
    if detal <= 1:
        b.slup([(o(.8 * k), z0), (o(.8 * k), z0 + 6 * k), (o(0), z0 + 6 * k), (o(0), z1 - 4 * k), (o(1.6 * k), z1 - 2 * k), (o(1.6 * k), z1)], [COKOL, KAMIEN_J, KAMIEN, KAMIEN_J, KAMIEN_J], dol=False)
        for s in (0, 1, 2, 3): u, v = (w, d) if s % 2 == 0 else (d, w); p = Bufor(); lico(p, -u * .50, u * .50, -v - .2, z0 + h * .34, z1 - 11 * k, GRANAT); p.skrzynie([(c * u * .5, -v - .3, z0 + h * .34) for c in (-.6, 0, .6)], (u * .14, .6, z1 - 11 * k - z0 - h * .34), MOSIADZ, 'z- z+ g+ x- x+'); b.wstaw(p, [(x, g, 0, s * PI / 2)])
        zz = korona_schodkowa(q, ((r * .78, 9 * k, GRANAT, 0), (r * .5, 7 * k, MOSIADZ, 0)), 1); q.toczenie((0, 0, zz), [(r * .3, 0), (r * .3, r * .6), (0, r * 1.5)], [LAMPA, GRANAT], 5); b.wstaw(q, [(x, g, z1, 0, (1, d / r, 1))]); return
    b.slup([(o(1.0 * k), z0), (o(1.0 * k), z0 + 5 * k), (o(.35 * k), z0 + 6.2 * k), (o(0), z0 + 6.4 * k), (o(0), z1 - 6 * k), (o(.8 * k), z1 - 5 * k), (o(.8 * k), z1 - 3.4 * k), (o(1.7 * k), z1 - 2 * k), (o(1.7 * k), z1)], [COKOL, KAMIEN_J, KAMIEN_J, KAMIEN, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], dol=False)
    for s in (0, 1, 2, 3):
        u, v = (w, d) if s % 2 == 0 else (d, w); p = Bufor(); zd = z0 + h * .34; plycina(p, -u * .50, u * .50, -v, zd, z1 - 11 * k, 5 if detal > 1.5 else 3, k * .8, lampy=detal > 1.5, rama=detal > 1.5)
        if detal > 1.5 and k > .8:
            p.pudlo(-u * .78, u * .78, -v - .9, -v, zd - 5.0, zd - 3.2, KAMIEN_J, 'g+')
            if ekran and s == 0:                                               # pionowy ekran w mosiężnej ramie
                a, c, e, f = -u * .52, u * .52, z0 + 9.5, zd - 8.0; lico(p, a, c, -v - .5, e, f, TABLICA)
                for x0, x1, y0, y1 in ((a - .5, a, e - .5, f + .5), (c, c + .5, e - .5, f + .5), (a, c, e - .5, e), (a, c, f, f + .5)): p.pudlo(x0, x1, -v - .8, -v, y0, y1, MOSIADZ, 'g+')
            else:
                m = (z0 + 6.4 + zd - 5) / 2; p.toczenie((0, -v, m), [(3.0, 0), (3.0, .6), (2.5, .9), (2.4, .35), (0, .35)], [KAMIEN_J, MOSIADZ, MOSIADZ, GRANAT], 14, 'g'); gwiazda(p, 0, -v - .4, m, 2.0)
        b.wstaw(p, [(x, g, 0, s * PI / 2)])
    zz = korona_schodkowa(q, ((r * .86, 5 * k, KAMIEN_J, 0), (r * .68, 6 * k, GRANAT, 5), (r * .48, 5 * k, GRANAT, 4)), detal); latarnia_szczytu(q, zz, r * .30, r * 2.4, 8 if detal > 1.5 else 5); b.wstaw(q, [(x, g, z1, 0, (1, d / r if d > r else 1, 1))])


def fasada(b, detal=2):
    """Czoło nawy poprzecznej: trzy bramy na poziomie ulicy, balkon z tablicą odjazdów, nad nim okno-wachlarz z zegarem w środku."""
    g = LICO; n = 28 if detal > 1.5 else 16 if detal > 1 else 10; k = 10 if detal > 1.5 else 6 if detal > 1 else 4; bramy = [(c, 11.0, -11.0, 11.0) for c in (-28.0, 0.0, 28.0)]; P = lambda p, m, x=46.0: b.profil(p, -x, x, m, zamkniety=False)
    b.sciana_z_lukami(-47, 47, GRUNT, 3.4, g, g + 8, bramy, KAMIEN, KAMIEN_J, n=k); obroc(b, lambda q: tylko_lico(q, -47, 47, GRUNT, SPOD, 58.0, [(c, 11.0, -11.0, 7.39) for c in (-28, 0, 28)], KAMIEN, k)) if detal > 1 else None
    for c, w, zs, h in bramy:
        b.archiwolta(c, w, zs, h, g, KAMIEN_J, 1.7, 1.2, k, dol=GRUNT + 3)
        if detal > 1.5:
            b.archiwolta(c, w - .5, zs, h - .5, g + 1.6, MOSIADZ, .55, 1.3, k, dol=GRUNT + 3); b.archiwolta(c, w - .5, zs, h - .5, g + 5, LAMPA, .4, .3, k, dol=GRUNT + 3); b.pudlo(c - 1.5, c + 1.5, g - 2.1, g, .4, 4.6, KAMIEN_J, 'g+', faza=.3); gwiazda(b, c, g - 2.15, 2.6, 1.15)
        b.witraz(c, w, zs, h, zs, g + 5.5, GALERIA, MOSIADZ_C, piony=0, gr=.4 if detal > 1 else .7, gl=.7, wachlarz=9 if detal > 1.5 else 5 if detal > 1 else 3, pierscienie=(.6,) if detal > 1 else (), n=k); b.pudlo(c - w, c + w, g + 4.7, g + 6.0, zs - 1.3, zs, KAMIEN_J, 'x- x+'); b.kw([[(c - w, g + 4.6, zs - 1.05), (c + w, g + 4.6, zs - 1.05), (c + w, g + 4.6, zs - .25), (c - w, g + 4.6, zs - .25)]], LITERY if detal > 1.5 else CIEPLE)
    for x in (-42.6, -14, 14, 42.6):                                           # pary półkolumn między bramami, na nich latarnie
        b.pudlo(x - 2.4, x + 2.4, g - 1.9, g, GRUNT, GRUNT + 3, COKOL, 'z- g+')
        for d in (-1.15, 1.15) if detal > 1.5 else (0,) if detal > 1 else (): kolumna(b, x + d, g - .9, GRUNT + 3, 27.6, .82, 8 if detal > 1.5 else 5)
        if detal <= 1: b.pudlo(x - 1.5, x + 1.5, g - 1.4, g, GRUNT + 3, -2.4, KAMIEN_J, 'z- z+ g+')
        b.pudlo(x - 2.4, x + 2.4, g - 2.1, g, -2.4, 3.4, KAMIEN_J, 'g+')
        if detal > 1.5: b.pudlo(x - .5, x + .5, g - 2.4, g - 2.1, -1.4, 2.4, LAMPA, 'g+')
    # balkon, tablica na całą szerokość, drugi gzyms
    P([(g, 3.4), (g - 3.2, 4.4), (g - 3.2, 6.6), (g - 2.7, 6.6), (g - 2.7, 5.4), (g - .2, 5.4), (g - .2, 7.6)], [KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, POSADZKA, KAMIEN_J]); P([(g - 3.22, 4.7), (g - 3.22, 5.2)], LAMPA); P([(g - .2, 7.6), (g - .8, 7.8), (g - .8, 8.4), (g - .4, 8.6)], MOSIADZ); P([(g - .4, 8.6), (g - .4, 18.6)], TABLICA); P([(g - .4, 18.6), (g - .8, 18.8), (g - .8, 19.4), (g - 2.2, 20.4), (g - 2.2, 22), (g + 7, 22)], [MOSIADZ, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_J])
    # łuk-wachlarz
    r, zs = 38.0, 62.0; b.witraz(0, r, zs, r, 22, g + 7, GALERIA, MOSIADZ_C, piony=13 if detal > 1.5 else 7, poziomy=(32, 42, 52) if detal > 1.5 else (42,), gr=.55 if detal > 1 else .9, gl=1.0, wachlarz=23 if detal > 1.5 else 13 if detal > 1 else 9, pierscienie=(.62, .84) if detal > 1.5 else (.62,), n=n)
    b.prety([(s * r / 3.5 * q, g + 5.8, 22) for s in (-1, 1) for q in (1,)], [(s * r / 3.5 * q, g + 5.8, zs) for s in (-1, 1) for q in (1,)], 1.5, 1.6, MOSIADZ); b.pudlo(-r, r, g + 4.9, g + 6.6, zs - 1.2, zs + 1.2, MOSIADZ, 'x- x+')
    if detal > 1: listwa_luku(b, 0, zs, r, r, g + 8, [(0, 1), (0, 9.2), (2.8, 9.2), (2.8, 10.2), (3.7, 10.2), (3.7, 8.0), (8.9, 8.0), (8.9, 10.2), (9.8, 10.2), (9.8, 9.4), (12.6, 9.4), (12.6, 0)], [KAMIEN_J] * 2 + [MOSIADZ] * 3 + [GRANAT] + [MOSIADZ] * 3 + [KAMIEN_J] * 2, n, 22)
    else: listwa_luku(b, 0, zs, r, r, g + 8, [(0, 1), (0, 9.2), (3.4, 9.2), (9.0, 8.4), (12.6, 9.6), (12.6, 0)], [KAMIEN_J, KAMIEN_J, GRANAT, MOSIADZ, KAMIEN_J], n, 22)
    t = np.linspace(0, PI, n + 1); e = r + 12.6; X = lambda q: np.column_stack([-e * np.cos(t), 0 * t + q, zs + e * np.sin(t)]); b.siec(np.stack([X(g + 8), X(g + 13)], 1), KAMIEN_J, True); i = np.column_stack([-NAWA.r * np.cos(t), 0 * t + g + 13, zs + NAWA.h * np.sin(t)]); b.siec(np.stack([X(g + 13), i], 1), KAMIEN_J)
    if detal > 1.5:
        b.archiwolta(0, r + .3, zs, r + .3, g + 4, LAMPA, .5, .6, n, dol=22)
        for a in np.linspace(0, PI, 15): gwiazda(b, -(r + 6.3) * np.cos(a), g - .1, zs + (r + 6.3) * np.sin(a), 1.7)
    b.pudlo(-3.2, 3.2, g - 3.4, g + 10, zs + r - .5, zs + e + 3.0, KAMIEN_J, 'z-', faza=.6)
    if detal > 1: gwiazda(b, 0, g - 3.5, zs + r + 7, 2.8); q = Bufor(); latarnia_szczytu(q, 0, 2.0, 17, 8); b.wstaw(q, [(0, g + 3, zs + e + 3)])
    if detal > 1: obroc(b, lambda q: (pas_wewnetrzny(q), wnetrze_fasady(q, r, zs, n)), g=g + 8)
    zegar_wachlarza(b, 0, g + 5.0, zs, 9.4, detal)
    for s in (-1, 1): pylon(b, s * 54.0, g + 4.0, 7.6, GRUNT, 88.0, detal, 1.0, 6.9, True)


def pas_wewnetrzny(q):
    """Mur pod wielkim oknem od środka z tablicą odjazdów na całą szerokość; bez niego widać stamtąd miasto przez jednostronne lico fasady."""
    lico(q, -POP, POP, 0, ZP, 8.2, KAMIEN); lico(q, -POP, POP, -.4, 9.0, 20.0, TABLICA)
    for z in (8.2, 20.0): q.pudlo(-POP, POP, -1.1, 0, z, z + .8, MOSIADZ, 'g+ x- x+')
    lico(q, -POP, POP, 0, 20.8, 22, KAMIEN_J); q.pudlo(-POP, POP, -1.2, 0, 22, 23.2, KAMIEN_J, 'g+ x- x+'); lico(q, -POP + 1, POP - 1, -1.24, 22.3, 22.8, LAMPA)


def wnetrze_fasady(q, r, zs, n):
    """Wielkie okno od środka: szprosy, linia światła i drugi zegar."""
    q.witraz(0, r, zs, r, 22, 0, GALERIA, MOSIADZ_C, piony=13, poziomy=(32, 42, 52), gr=.55, gl=.8, wachlarz=23, pierscienie=(.62, .84), n=n, szyba=False); q.archiwolta(0, r - .8, zs, r - .8, -.4, LAMPA, .5, .5, n, dol=23.2)
    q.toczenie((0, -1.0, zs), [(9.6, 0), (9.6, .6), (8.4, .9), (8.2, .5)], [MOSIADZ, GRANAT, MOSIADZ], 28, 'g'); tarcza_zegara(q, 0, -1.5, zs, 8.2, wskazowki=False, obwod=28)


def zegar_wachlarza(b, x, g, z, r, detal=2, wskazowki=True):
    if detal > 1.5: b.toczenie((x, g, z), [(r * 1.42, 0), (r * 1.42, .9), (r * 1.34, 1.5), (r * 1.20, 1.0), (r * 1.18, .6)], [MOSIADZ, MOSIADZ, GRANAT, MOSIADZ], 24, 'g'); tarcza_zegara(b, x, g - .8, z, r, wskazowki=wskazowki, obwod=24)
    else: ob = 16 if detal > 1 else 12; b.toczenie((x, g, z), [(r * 1.42, 0), (r * 1.42, 1.0), (r * 1.2, 1.2), (r * 1.02, 1.2)] if detal > 1 else [(r * 1.42, 1.0), (r * 1.2, 1.2), (r * 1.02, 1.2)], [MOSIADZ, GRANAT, MOSIADZ][-3 if detal > 1 else -2:], ob, 'g'); k = np.arange(ob) * 2 * PI / ob; b.wielokat(np.column_stack([x + r * 1.04 * np.cos(k), 0 * k + g - 1.15, z + r * 1.04 * np.sin(k)]), TARCZA)
    if detal == 1.5:                                                           # kreski i wskazówki jednym kwadratem każda
        for a, r0, r1, sz in ([(i * PI / 6, .74, .92, .03) for i in range(12)] + [(5.06, -.12, .5, .045), (.84, -.14, .78, .03)]) if wskazowki else (): d, m = A(np.sin(a), 0, np.cos(a)) * r, A(np.cos(a), 0, -np.sin(a)) * r * sz; o = A(x, g - 1.22, z); b.kw([[o + d * r0 - m, o + d * r0 + m, o + d * r1 + m, o + d * r1 - m]], GRANAT)


# ── sklepienia i mury ──
def hale(b, detal=2):
    """Dwie kolebki po obu stronach nawy poprzecznej: żebra co 24 m, szprosy, płatwie, świetlik; między halami arkada."""
    for K, n, ni, szer in ((GLOWNA, 18, 3, 2.2), (FRONT, 12, 2, 1.6)):
        for s in (-1, 1):
            x0, x1 = sorted((s * POPZ, s * XH)); nn = n if detal > 1.5 else 8; K.szyba(b, x0, x1, nn)
            for i in range(6):
                x = s * (POPZ + i * M + (.8 if i == 0 else 0)); K.zebro(b, x, szer, szer * 1.1, szer * .45, KAMIEN_J, nn, KAMIEN_J if detal > 1.5 else None)
                if detal > 1.5: K.zebro(b, x, szer * .36, .7, szer * .45 + .5, MOSIADZ, nn)
                if i < 5:
                    for j in range(1, ni + 1) if detal > 1.5 else (.5 * (ni + 1),): K.zebro(b, s * (POPZ + (i + j / (ni + 1)) * M), .34 if detal > 1 else .7, .8, .3, MOSIADZ_C, nn, 'klin' if detal > 1.5 else None, detal > 1.5)
            K.platwie(b, x0, x1, (13 if K is GLOWNA else 9) if detal > 1.5 else 3, .34 if detal > 1 else .6, .7, MOSIADZ_C); K.grzbiet(b, x0, x1, 4.4 if K is GLOWNA else 3.0, 2.6, detal)
    arkada_srodkowa(b, detal)


def arkada_srodkowa(b, detal=2):
    a, c = GRZB
    for s in (-1, 1):                                                          # filary co 24 m, łuki i rynna między dachami hal
        x0, x1 = sorted((s * POPZ, s * XH)); cs = [s * (POPZ + (i + .5) * M) for i in range(5)]; kn = 18 if detal > 1.5 else 4
        b.sciana_z_lukami(x0, x1, ZP, 15.4, a, c, [(q, 10.2, 2.6, 9.4) for q in cs], KAMIEN, KAMIEN_J, n=kn); obroc(b, lambda q: tylko_lico(q, -x1, -x0, ZP, 21.4, -c, [(-u, 10.2, 2.6, 9.4) for u in cs], KAMIEN, kn))
        b.profil([(a, 15.4), (a - .9, 16.0), (a - .9, 16.8), (a + .5, 16.8), (a + 1.6, 19.6), (c - 1.4, 22), (c + .9, 22), (c + .9, 21.2), (c, 20.6)], x0, x1, [KAMIEN_J, KAMIEN_J, KAMIEN_J, STAL, STAL, KAMIEN_J, KAMIEN_J, KAMIEN_J], zamkniety=False)
        if detal > 1.5:
            for f, z in ((a - .92, 16.2), (c + .92, 21.4)): b.profil([(f, z), (f, z + .35)][:: 1 if f < -20 else -1], x0, x1, LAMPA, zamkniety=False)
            for q in cs:
                b.archiwolta(q, 10.2, 2.6, 9.4, a, KAMIEN_J, .9, .4, kn, dol=ZP); obroc(b, lambda w: w.archiwolta(-q, 10.2, 2.6, 9.4, -c, KAMIEN_J, .9, .4, kn, dol=ZP))
            for i in range(1, 6):
                x = s * min(POPZ + i * M, XH - 1.4)
                for g, kt in ((a, 0), (c, PI)): q = Bufor(); plycina(q, -.8, .8, 0, 4.4, 13.2, 2, .4); q.pudlo(-.22, .22, -.9, -.4, 5.6, 7.6, LAMPA, 'g+'); b.wstaw(q, [(x, g, 0, kt)])


def nawa(b, detal=2):
    """Nawa poprzeczna: mury z łukami obu hal i górnymi oknami, kolebka, na środku latarnia."""
    n = 17 if detal > 1.5 else 8; q = Bufor(); g0, g1 = LICO + 13, TYL + 4 - 13
    NAWA.szyba(q, g0, g1, n); xs = np.linspace(g0 + 1, g1 - 1, 8 if detal > 1.5 else 5)
    for i, x in enumerate(xs):
        NAWA.zebro(q, x, 2.4, 2.6, 1.1, KAMIEN_J, n, KAMIEN_J if detal > 1.5 else None)
        if detal > 1.5:
            NAWA.zebro(q, x, .9, .8, 1.7, MOSIADZ, n)
            if i < 7:
                for f in (.25, .5, .75): NAWA.zebro(q, x + f * (xs[1] - xs[0]), .40, .8, .3, MOSIADZ_C, n, 'klin')
    NAWA.platwie(q, g0, g1, 15 if detal > 1.5 else 3, .36, .7, MOSIADZ_C); NAWA.grzbiet(q, g0, g1, 6, 3.4, detal); b.wstaw(q, [(0, 0, 0, PI / 2)])
    gs, zs = .5 * (LICO + TYL + 4), NAWA.zw + NAWA.h + 2.5; q = Bufor(); m = 16 if detal > 1.5 else 8                       # latarnia nad skrzyżowaniem naw
    q.toczenie((0, 0, 0), [(8.6, -1), (8.6, 2), (7.6, 2.4), (7.6, 7.4), (8.8, 8), (8.8, 9.2), (8.2, 9.6), (7.0, 12.6), (4.6, 15.2), (1.6, 16.6), (.5, 17.2), (.3, 25), (0, 26)], [KAMIEN_J, KAMIEN_J, CIEPLE, KAMIEN_J, KAMIEN_J, MOSIADZ, GRANAT, GRANAT, GRANAT, MOSIADZ, MOSIADZ, MOSIADZ], m)
    if detal > 1.5:
        k = np.arange(12) * PI / 6; q.skrzynie(np.column_stack([7.9 * np.cos(k), 7.9 * np.sin(k), 0 * k + 2.2]), (.8, .8, 5.6), KAMIEN_J, 'z- z+')
        for u in k: q.lamana(np.array([(8.25 * np.cos(u), 8.25 * np.sin(u), 9.6), (7.05 * np.cos(u), 7.05 * np.sin(u), 12.7), (4.65 * np.cos(u), 4.65 * np.sin(u), 15.3), (1.6 * np.cos(u), 1.6 * np.sin(u), 16.7)]), .3, .3, MOSIADZ, gora=(np.cos(u), np.sin(u), .5))
    b.wstaw(q, [(0, gs, zs)])
    mury(b, detal)


def mury(b, detal=2):
    """Mury nawy poprzecznej z łukami obu hal i górnymi oknami."""
    kn = 30 if detal > 1.5 else 6; G0, GM, G1 = -61.0, -20.0, 54.0; ok = [(-52.4 + 8.2 * i, 2.7, 53.0, 2.7) for i in range(4)]
    for s in (-1, 1):
        def mur(q, zn, g, wn, s=s):
            Z = lambda a, c: sorted((zn * a, zn * c)); lf, lg = (zn * FRONT.gs, 18.0, 15.0, 18.0), (zn * GLOWNA.gs, 34.0, 21.0, 35.5); f = (lambda x0, x1, z0, z1, l, m, k, dol=None: q.sciana_z_lukami(x0, x1, z0, z1, g, wn, l, m, KAMIEN_J, n=k, dol=dol)) if wn is not None else (lambda x0, x1, z0, z1, l, m, k, dol=None: tylko_lico(q, x0, x1, z0, z1, g, l, m, k, dol))
            f(*Z(G0, GM), ZP, 40, [lf], KAMIEN, kn); f(*Z(G0, GM), 40, 62, [(zn * o[0], *o[1:]) for o in ok] if detal > 1.5 else [], KAMIEN, 8 if detal > 1.5 else 4, 44.5); f(*Z(GM, G1), ZP, 62, [lg], KAMIEN, kn)
            if detal > 1: q.archiwolta(lf[0], *lf[1:], g, KAMIEN_J, 1.6, .7, kn, dol=ZP); q.archiwolta(lg[0], *lg[1:], g, KAMIEN_J, 2.2, .8, kn, dol=ZP)
            q.profil([(g, 57.6), (g - 1.4, 58.6), (g - 1.4, 60.4), (g - 2.4, 61.2), (g - 2.4, 62.4), (g + 3, 62.6)], *Z(G0, G1), KAMIEN_J, zamkniety=False); q.profil([(g - 1.42, 59), (g - 1.42, 59.6)], *Z(G0, G1), LAMPA, zamkniety=False)
            if detal > 1.5:
                for o in ok if wn is not None else (): q.witraz(zn * o[0], *o[1:], 44.5, g + 2, GALERIA, MOSIADZ_C, piony=2, gr=.25, gl=.4, wachlarz=3, pierscienie=(), n=8); q.archiwolta(zn * o[0], *o[1:], g, KAMIEN_J, .6, .35, 8, dol=44.5)
                for u in np.linspace(-9, 49, 8): gwiazda(q, zn * u, g - .1, 60.0 - .2, 1.0) if wn is None else None
        obroc(b, lambda q: mur(q, s, -POPZ, -POP), kat=s * PI / 2); obroc(b, lambda q: mur(q, -s, POP, None), kat=-s * PI / 2)


def czolo(b, K, xl, tor, skr, zb, detal=2, dziel=2):
    """Koniec hali licem ku −g, środek łuku w lokalnym x = xl: pierścień z emalii, wachlarz szprosów, belka z tablicą, niżej szklane ekrany wokół wjazdu."""
    n = 22 if detal > 1.5 else 10; r, h, zs = K.r - 1.2, K.h - 1.2, K.zw
    if detal > 1: listwa_luku(b, xl, zs, r, h, 1.2, [(0, 1.0), (0, 2.4), (.9, 2.4), (.9, 2.9), (1.3, 2.9), (1.3, 2.0), (3.0, 2.0), (3.0, 2.9), (3.4, 2.9), (3.4, 2.4), (4.4, 2.4), (4.4, 0)], [KAMIEN_J] * 2 + [MOSIADZ] * 3 + [GRANAT] + [MOSIADZ] * 3 + [KAMIEN_J] * 2, n, ZP)
    else: listwa_luku(b, xl, zs, r, h, 1.2, [(0, 2.4), (1.3, 2.4), (3.2, 2.0), (4.4, 2.6), (4.4, 0)], [KAMIEN_J, GRANAT, MOSIADZ, KAMIEN_J], n, ZP)
    t = np.linspace(0, PI, n + 1); e = 4.4; o, i = (np.column_stack([xl - (r + d) * np.cos(t), 0 * t + 1.2, zs + (h + d) * np.sin(t)]) for d in (e, 0)); b.siec(np.stack([o, i], 1), KAMIEN_J)
    b.witraz(xl, r, zs, h, zb + 1.6, 0, GALERIA, MOSIADZ_C, piony=(9 if K is GLOWNA else 5) if detal > 1.5 else 3, gr=.4 if detal > 1 else .7, gl=.8, wachlarz=(19 if K is GLOWNA else 11) if detal > 1.5 else 5, pierscienie=(.40, .70) if detal > 1.5 else (.55,), n=n)
    b.pudlo(xl - r, xl + r, -1.6, 1.2, zb - 2.2, zb + 1.6, KAMIEN_J, 'x- x+'); lico(b, xl - r + .5, xl + r - .5, -1.72, zb - 1.7, zb + 1.0, TABLICA)
    if K is GLOWNA and detal: zegar_wachlarza(b, xl, -1.6, zs + h * .17, 5.6, min(detal, 1.5))
    for a, c in ((xl - r, tor - skr), (tor + skr, xl + r)):
        if c - a < 2: continue
        lico(b, a, c, .4, ZE - 1.1, zb - 2.2, GALERIA); m = max(1, round((c - a) / (3.4 if detal > 1.5 else 9))); x = np.linspace(a, c, m + 1); b.skrzynie(np.column_stack([x, 0 * x + .3, 0 * x + ZP]), (.34, .7, zb - 2.2 - ZP), MOSIADZ_C, 'z- z+')
        if detal > 1.5: b.pudlo(a, c, 0, .7, 6.6, 7.0, MOSIADZ_C, 'x- x+')
    for x in (tor - skr, tor + skr): b.pudlo(x - .7, x + .7, -1.4, 1.2, SPOD, zb - 2.2, KAMIEN_J, 'z- z+'); b.pudlo(x - .2, x + .2, -1.6, -1.4, 3, zb - 3, LAMPA, 'g+') if detal else None
    b.pudlo(tor - 1.6, tor + 1.6, -1.9, -1.6, zb - 3.4, zb - 2.6, CYJAN, 'g+')


def poza_torami(s):
    """Odcinki końca hali bez wjazdów, w układzie lica (x lokalne = s · g): tędy biegną gzymsy na grubości płyty."""
    e = float(ekspres(s * XH)); g = [LICO, HALA_G - 6.6, HALA_G + 6.6, e - 6.9, e + 6.9, TYL]; return [tuple(sorted((s * a, s * c))) for a, c in zip(g[::2], g[1::2])]


def czola(b, detal=2):
    ze = [float(ekspres(s * XH)) for s in (-1, 1)]
    for s, e in zip((-1, 1), ze):
        obroc(b, lambda q: czolo(q, GLOWNA, s * GLOWNA.gs, s * e, 7.4, 17.2, detal), x=s * XH, kat=s * PI / 2)
        if s < 0: obroc(b, lambda q: czolo(q, FRONT, s * FRONT.gs, s * HALA_G, 6.2, 11.4, detal), x=s * XH, kat=s * PI / 2)
        for g, r in ((-20.0, 3.4), (57.6, 3.8), *(((-65.4, 3.8),) if s < 0 else ())): pylon(b, s * (XH + 1.2), g, r, GRUNT, 40.0 if g > 0 else 32.0, min(detal, 1.5), .5)
        # ściana boczna holu pod torami: trzy bramy na plac
        def bok(q, s=s):
            a, c = sorted((s * LICO, s * TYL)); l = [(s * g, 7.0, -17.0, 7.0) for g in (-42.0, 5.0, 36.0)]; q.sciana_z_lukami(a, c, GRUNT, SPOD, 0, 3, l, KAMIEN, KAMIEN_J, n=8 if detal > 1.5 else 4); [(q.pudlo(y0, y1, -1.2, .6, SPOD + .2, ZP + .5, KAMIEN_J, 'g+'), q.profil([(-1.25, SPOD + 1.4), (-1.25, SPOD + 2.0)], y0, y1, CYJAN, zamkniety=False)) for y0, y1 in poza_torami(s)]
            for u, w, zz, h in l if detal > 1 else (): q.witraz(u, w, zz, h, GRUNT + 4.2, 2, GALERIA, MOSIADZ_C, piony=3, gr=.3, gl=.5, wachlarz=3, pierscienie=(), n=8); q.archiwolta(u, w, zz, h, 0, KAMIEN_J, 1.0, .5, 8, dol=GRUNT)
            if detal <= 1: q.wielokat([(a, 2.5, GRUNT), (c, 2.5, GRUNT), (c, 2.5, SPOD), (a, 2.5, SPOD)], CIEPLE)
            if detal > 1.5:
                for u in (s * -20.0, s * 20.5): plycina(q, u - 2.2, u + 2.2, 0, -26, -10, 4, .7, lampy=True)
        obroc(b, bok, x=s * XH, kat=s * PI / 2)


# ── perony i hol ──
def tor_kolejki(b, g, x0, x1, detal=2):
    b.profil([(g - 1.3, -1.2), (g - 1.1, -.36), (g + 1.1, -.36), (g + 1.3, -1.2)], x0, x1, [GRAFIT, GRAFIT, GRAFIT], zamkniety=False); b.profil([(g - .15, -.34), (g + .15, -.34)], x0, x1, CYJAN, zamkniety=False)
    for d in (-.75, .75): b.profil([(g + d - .1, -.36), (g + d - .1, 0), (g + d + .1, 0), (g + d + .1, -.36)], x0, x1, STAL, zamkniety=False)


def krawedz(b, x, g, z, s, detal=2):
    """Brzeg peronu wzdłuż g(x), tor po stronie s: ścianka, listwa światła, ciemny pas."""
    P = lambda d, h: np.column_stack([x, g + d, 0 * x + h]); f = lambda a, c, m: b.siec(np.stack([a, c] if s < 0 else [c, a], 1), m); f(P(0, z), P(0, z - 2.2 if z < 2 else -3.4), KAMIEN_C)
    if detal: f(P(-s * .42, z + .03), P(-s * .18, z + .03), LAMPA); f(P(-s * 1.7, z + .02), P(-s * .8, z + .02), POSADZKA_C)


def perony(b, detal=2):
    d1, d2 = ([otwor(*r) for r in RUCH_A], [otwor(*r) for r in RUCH_T]) if detal > 1 else ((), ()); X = np.linspace(-XH, XH, 15 if detal > 1 else 5); e = ekspres(X); a, c = KRAW
    plyta(b, -XH, XH, WN, a, ZP, SPOD, POSADZKA, None, d1 if detal else ()); plyta(b, -XH, XH, c, STOP[0], ZP, SPOD, POSADZKA, None, [STUDNIA] if detal else ())
    b.profil([(a, -1.2), (c, -1.2)], -XH, XH, TOROWISKO, zamkniety=False); f = lambda g, z: np.column_stack([X, g + 0 * X, 0 * X + z])
    n = 6 if detal > 1.5 else 1; u = np.linspace(0, 1, n + 1); p = [(STOP[0], ZP)]                                             # stopnie między peronami
    for j in range(n): p += [(STOP[0] + (STOP[1] - STOP[0]) * u[j], ZP + (ZE - ZP) * u[j + 1]), (STOP[0] + (STOP[1] - STOP[0]) * u[j + 1], ZP + (ZE - ZP) * u[j + 1])]
    b.profil(p, -XH, XH, [KAMIEN_J if j % 2 == 0 else POSADZKA for j in range(len(p) - 1)], zamkniety=False)
    b.siec(np.stack([f(STOP[1], ZE), f(e - KR_E, ZE)], 1), POSADZKA); b.siec(np.stack([f(e + KR_E, ZE), f(14.0, ZE)], 1), POSADZKA); b.siec(np.stack([f(e - KR_E, -3.4), f(e + KR_E, -3.4)], 1), GRAFIT)
    plyta(b, -XH, XH, 14, TYLW, ZE, SPOD, POSADZKA, None, d2 if detal else ())
    krawedz(b, X, a + 0 * X, ZP, 1, detal); krawedz(b, X, c + 0 * X, ZP, -1, detal); krawedz(b, X, e - KR_E, ZE, 1, detal); krawedz(b, X, e + KR_E, ZE, -1, detal)
    if detal:
        for g in (HALA_G - ROZSTAW / 2, HALA_G + ROZSTAW / 2): tor_kolejki(b, g, -XH, XH, detal)
        plyta(b, -XH, XH, WN, TYLW, 0, SPOD, None, KAMIEN_C, [*d1, *d2, STUDNIA])
    if detal > 1.5:
        x = np.arange(-6.5, 7) * M                                             # ciemne pasy marmuru w osiach modułu
        for g0, g1, z in ((c + 1.9, -38.0, ZP), (-25.5, STOP[0], ZP), (14, 38, ZE), (47.4, TYLW, ZE)): b.kw(np.array([[-.45, g0, 0], [.45, g0, 0], [.45, g1, 0], [-.45, g1, 0]])[None] + np.column_stack([x, 0 * x, 0 * x + z + .02])[:, None], POSADZKA_C)
        for g, z in ((16.0, ZE), (34.0, ZE), (-24.4, ZP)): b.profil([(g, z + .025), (g + .6, z + .025)], -XH, XH, POSADZKA_C, zamkniety=False)
        for a0, c0, e0, f0 in (*d1, *d2):                                        # balustrady przy schodach ruchomych, otwarte od strony wyjścia
            z = ZP if e0 < 0 else ZE; s = 1 if any(abs(r[1] - c0) < .1 for r in RUCH_A + RUCH_T) else -1; q = a0 if s > 0 else c0; poreczka(b, (a0, e0, z), (c0, e0, z)); poreczka(b, (a0, f0, z), (c0, f0, z)); poreczka(b, (q, e0, z), (q, f0, z))
        a0, c0, e0, f0 = STUDNIA; poreczka(b, (a0, e0, ZP), (c0, e0, ZP)); poreczka(b, (a0, f0, ZP), (c0, f0, ZP))


def hol(b, detal=2):
    """Hol pod peronami: słupy co 24 m, sklepy wzdłuż ścian, świecące kasetony, cesarskie schody spod łuków na peron środkowy."""
    z = GRUNT + .5; plaszcz(b, -XH, XH, LICO + 8, TYL - 8, z, POSADZKA); b.profil([(LICO + 7.2, GRUNT + .15), (LICO + 7.2, GRUNT + .32), (LICO + 7.6, GRUNT + .32), (LICO + 7.6, z), (LICO + 8, z)], -46, 46, KAMIEN_J, zamkniety=False)
    for s in (-1, 1):                                                          # tylne ściany sklepów pod skrzydłami i witryny holu
        x0, x1 = sorted((s * POPZ, s * XH))
        for g, k in ((WN + 7, PI), (TYLW - 7, 0)):
            def f(q, k=k, g=g):
                a, c = (x0, x1) if k == 0 else (-x1, -x0); q.profil([(0, z), (0, z + .8)], a, c, GRANAT, zamkniety=False); q.profil([(0, z + .8), (0, z + 5.6)], a, c, CIEPLE, zamkniety=False); q.profil([(0, z + 5.6), (-.6, z + 5.7), (-.6, z + 7.4), (0, z + 7.6), (0, SPOD)], a, c, [KAMIEN_J, GRANAT, KAMIEN_J, KAMIEN], zamkniety=False)
                if detal > 1.5: u = np.arange(a + 3, c, 6.0); q.skrzynie(np.column_stack([u, 0 * u - .2, 0 * u + z]), (.5, .7, SPOD - z), KAMIEN_J, 'z- z+ g+'); q.kw([[(v + 1, -.66, z + 6.1), (v + 5, -.66, z + 6.1), (v + 5, -.66, z + 7.0), (v + 1, -.66, z + 7.0)] for v in u[:-1:2]], LITERY)
            obroc(b, f, g=g, kat=k)
    if detal < 2: return
    for x in np.arange(-6, 7) * M:
        for g in (-40.6, -20.0, 14.0, 34.0):
            if abs(x) < 13 and g < -30: continue
            b.wstaw(filar_holu(SPOD - z), [(x, g, z)])
        b.pudlo(x - .8, x + .8, WN + 7, TYLW - 7, SPOD - 1.3, SPOD, KAMIEN, 'z+ g- g+')
    for g in (-51, -30, -3, 24):
        for x in np.arange(-6.5, 7) * M:
            if g == -30 and abs(x) < 47: continue
            plaszcz(b, x - 6.5, x + 6.5, g - 3.4, g + 3.4, SPOD - .06, CIEPLE, True)
    for g in (-55, 10, 38): b.profil([(g, z + .02), (g + .8, z + .02)], -XH, XH, POSADZKA_C, zamkniety=False)
    for g in (-46, 20): b.profil([(g, z + .03), (g + .3, z + .03)], -XH, XH, CYJAN, zamkniety=False)
    # cesarskie schody: bieg środkowy pod torami, podest, dwa biegi boczne ze schodami ruchomymi
    zp = -18.0; stopnie(b, -8.5, 8.5, -60.0, -38.0, z, zp, 26, boki=KAMIEN_J); b.pudlo(-13, 13, -38, -25.5, zp - 1.4, zp, KAMIEN_J, 'z+'); plaszcz(b, -13, 13, -38, -25.5, zp, POSADZKA); b.pudlo(-11, 11, -36, -28, z, zp - 1.4, KAMIEN, 'z- z+')
    lico(b, -9, 9, -36.1, -29.5, -20.4, TABLICA); obroc(b, lambda q: (lico(q, -10, 10, -28, z + 1.5, zp - 2, GRANAT), gwiazda(q, 0, -28.1, -25.5, 3.4)), x=0, g=-56, kat=PI)
    for s in (-1, 1):
        x0, x1 = (31.2, 38.0) if s > 0 else (-38.0, -31.2); obroc(b, lambda q: stopnie(q, x0, x1, 13.0, 46.0, zp, ZP, 32, boki=KAMIEN_J), kat=-s * PI / 2); bieg_ruchomy(b, s * 15, s * 45, -28.2, zp, ZP, 2, 2.1, 14)
    poreczka(b, (-13, -25.6, zp), (13, -25.6, zp))
    for x0, x1, g in RUCH_A + RUCH_T: bieg_ruchomy(b, x0, x1, g, z, ZP if g < 0 else ZE, 2)


@functools.lru_cache(None)
def zyrandol(r, kul, lina):
    """Wiszące koło z mosiądzu z kulami światła, początek w osi koła."""
    b = Bufor(); b.toczenie((0, 0, 0), [(r - .45, -.35), (r + .45, -.35), (r + .55, .35), (r - .55, .35), (r - .45, -.35)], MOSIADZ, 24, gladko=False); b.toczenie((0, 0, 0), [(r - .3, -.42), (r + .3, -.42)], LAMPA, 24)
    for k in range(kul): a = k * 2 * PI / kul; kulka(b, r * np.cos(a), r * np.sin(a), 1.15, .82, KLOSZ, 7, 4)
    a = np.arange(6) * PI / 3; b.prety(np.column_stack([r * np.cos(a), r * np.sin(a), 0 * a + .3]), np.column_stack([0 * a, 0 * a, 0 * a + r * .85]), .16, .16, MOSIADZ); b.toczenie((0, 0, r * .85), [(.7, -.6), (.9, 0), (.35, .8), (.12, 1.4), (.12, lina)], MOSIADZ, 6); return b


def meble(b):
    """Wyposażenie peronów i holu, tylko w najbliższym poziomie."""
    b.wstaw(zyrandol(4.6, 10, 20.5), [(s * (POPZ + (i + .5) * M), GLOWNA.gs, 33.0) for s in (-1, 1) for i in range(5)]); b.wstaw(zyrandol(2.8, 7, 12.6), [(s * (POPZ + (i + .5) * M), FRONT.gs, 19.0) for s in (-1, 1) for i in range(5)]); b.wstaw(zyrandol(10.5, 20, 37.5), [(0, g, 58.0) for g in (-32.0, 26.0)])
    b.wstaw(kiosk(12, 4.6), [(s * x, 27.0, ZE) for s in (-1, 1) for x in (66, 126)] + [(s * 108, -20 + 0, GRUNT + .5) for s in (-1, 1)])
    b.wstaw(lawka(6), [(s * x, g, z) for s in (-1, 1) for x in (60, 96, 138) for g, z in ((15.6, ZE), (-30.5, ZP))]); b.wstaw(skrzynia_zieleni(8, 2.4), [(s * x, 19.6, ZE, PI) for s in (-1, 1) for x in (54, 84, 102, 144)])
    zielen(b, [(s * x, 19.6) for s in (-1, 1) for x in (54, 84, 102, 144)], ZE + .4, 7.5, 4); b.wstaw(lampa_placu(6.5), [(s * x, g, z) for s in (-1, 1) for x in (60, 108, 156) for g, z in ((32, ZE), (-33, ZP))])
    # stół informacji z zegarem pod środkiem nawy, nad studnią schodów zawieszona tablica
    b.toczenie((0, 27, ZE), [(5.2, 0), (5.2, 1.2), (5.5, 1.3), (4.6, 1.35), (3.2, 1.35), (3.2, 3.4), (3.8, 3.6), (3.8, 4.4), (2.0, 5.0), (.5, 5.4), (.35, 7.6)], [GRANAT, MOSIADZ, KAMIEN_J, KAMIEN_J, CIEPLE, MOSIADZ, KAMIEN_J, KAMIEN_J, MOSIADZ, MOSIADZ], 16, gladko=False)
    for k in range(4): q = Bufor(); zegar_wachlarza(q, 0, .1, 9.0, 1.5, 1.5); b.wstaw(q, [(0, 27, ZE, k * PI / 2, (1, .8, 1))])
    b.pudlo(-24, 24, -19.2, -18.0, 12, 21, GRANAT); lico(b, -23.4, 23.4, -19.3, 12.6, 20.4, TABLICA); obroc(b, lambda q: lico(q, -23.4, 23.4, 17.9, 12.6, 20.4, TABLICA)); b.prety([(x, -18.6, 21) for x in (-20, 20)], [(x, -18.6, 62) for x in (-20, 20)], .3, .3, MOSIADZ)
    for z in (11.6, 21): b.pudlo(-24.4, 24.4, -19.6, -17.6, z, z + .5, MOSIADZ)


# ── wieża ──
def wieza(b, detal=2):
    """Wieża zegarowa 240 m: brama kolejki w podstawie, trzon z emalii i mosiądzu, cztery tarcze, schodkowa korona z latarnią. Początek w osi."""
    h, c = WH, 5.0; o = osmiokat(h, c); kn = 10 if detal > 1.5 else 4
    for k in (0, 2):                                                           # lica od alei i od hali: portal, nad nim ekran i okno
        def f(q):
            q.sciana_z_lukami(-h + c, h - c, GRUNT, -8, -h, -h + 5, [(0, 8.5, -21, 8.5)], KAMIEN, KAMIEN_J, n=kn); q.witraz(0, 8.5, -21, 8.5, GRUNT + 5, -h + 3.5, GALERIA if detal else SZKLO_M, MOSIADZ_C, piony=3, gr=.35, gl=.6, wachlarz=7, pierscienie=(.6,), n=kn) if detal > 1 else None; lico(q, -8.5, 8.5, -h + 4.5, GRUNT, -12, CIEPLE)
            q.archiwolta(0, 8.5, -21, 8.5, -h, KAMIEN_J, 1.6, 1.0, kn, dol=GRUNT); lico(q, -h + c, h - c, -h, -8, 40, KAMIEN); q.pudlo(-h + c - .5, h - c + .5, -h - 1.0, -h, -7.9, -6.6, KAMIEN_J, 'g+'); lico(q, -h + c + 1, h - c - 1, -h - .25, -6, 1, TABLICA); q.pudlo(-h + c - .5, h - c + .5, -h - 1.0, -h, 1.4, 2.6, KAMIEN_J, 'g+')
            if detal: plycina(q, -8.5, 8.5, -h, 8, 31, 7 if detal > 1.5 else 3, 1.0, lampy=True, rama=detal > 1.5)
            if detal > 1.5: q.archiwolta(0, 8.0, -21, 8.0, -h + 1.4, MOSIADZ, .5, 1.0, kn, dol=GRUNT)
        obroc(b, f, kat=k * PI / 2)
    for s in (-1, 1):                                                          # boki: brama torów na wylot, pod nią przejście piesze
        def f(q, s=s):
            u = -s * .9; q.sciana_z_lukami(-h + c, h - c, GRUNT, -5, -h, -h + 5, [(0, 7, -21, 7)], KAMIEN, KAMIEN_J, n=kn); lico(q, -7, 7, -h + 4.5, GRUNT, -13, CIEPLE); q.sciana_z_lukami(-h + c, h - c, -5, 40, -h, 0, [(u, 9.6, 8, 9.6)], KAMIEN, KAMIEN_J, n=kn, dol=-1.5)
            q.archiwolta(u, 9.6, 8, 9.6, -h, KAMIEN_J, 2.0, 1.6, kn, dol=-1.2); q.archiwolta(u, 11.6, 8, 11.6, -h, GRANAT, 1.5, 1.1, kn, dol=-1.2); q.archiwolta(u, 13.1, 8, 13.1, -h, MOSIADZ, .5, 1.6, kn, dol=-1.2) if detal > 1 else None; q.pudlo(u - 1.6, u + 1.6, -h - 2.6, -h, 16.6, 24, KAMIEN_J, 'g+', faza=.4)
            if detal: gwiazda(q, u, -h - 2.7, 20.6, 1.5); q.archiwolta(u, 9.2, 8, 9.2, -h + 3, LAMPA, .4, .5, kn, dol=-1.2); q.pudlo(-h + c, h - c, -h - 1.2, -h, -5, -3.2, KAMIEN_J, 'g+'); q.pudlo(-h + c, h - c, -h - 1.24, -h - 1.2, -4.4, -3.9, CYJAN, 'g+ x- x+ z- z+')
        obroc(b, f, kat=s * PI / 2)
    for i in range(4): p, q = o[2 * i + 1], o[(2 * i + 2) % 8]; b.kw([[(*p, GRUNT), (*q, GRUNT), (*q, 40), (*p, 40)]], KAMIEN); m, v = (A(*p, 0) + A(*q, 0)) / 2, A(p[0] + q[0], p[1] + q[1], 0); v = v / np.linalg.norm(v); b.prety(m + v * .2 + A(0, 0, -24), m + v * .2 + A(0, 0, 33), .7, .6, LAMPA, gora=tuple(v))
    e = np.array(o) * (1 + 1.0 / h)                                              # granitowy cokół z przerwami na bramy
    for i in range(8):
        p, q = A(*e[i], GRUNT), A(*e[(i + 1) % 8], GRUNT); f = .5 - (10.2 if i % 4 == 0 else 8.4) / np.linalg.norm(q - p) if i % 2 == 0 else .5; u = A(0, 0, 4.6)
        for r, t in ((p, p + (q - p) * f), (q + (p - q) * f, q)): v = np.cross(t - r, u); v = -v / np.linalg.norm(v) * 1.1; b.kw([[r, t, t + u, r + u], [r + u, t + u, t + u + v, r + u + v]], [COKOL, KAMIEN_J])
    opaska(b, o, 35, 5, 2.6, KAMIEN_J); b.wielokat([(*p, 40) for p in np.array(o) * 1.12], KAMIEN_J); b.slup([(np.array(o) * 1.10, 34.4), (np.array(o) * 1.10, 35.0)], LAMPA, dol=False, gora=False)
    # trzon
    w = 16.6; o2 = osmiokat(w, 4.2); b.slup([(np.array(o2) * 1.1, 40), (np.array(o2) * 1.1, 43), (o2, 46), (o2, 104)], [KAMIEN_J, KAMIEN_J, KAMIEN], dol=False, gora=False)
    for k in range(4):
        q = Bufor(); plycina(q, -8.6, 8.6, -w, 52, 96, 7 if detal > 1.5 else 3, 1.1, lampy=True, rama=True)
        if detal > 1.5:
            for z in (60, 67, 74, 81, 88): q.pudlo(-8.6, 8.6, -w - 1.15, -w, z, z + .7, MOSIADZ, 'g+ x- x+')
        b.wstaw(q, [(0, 0, 0, k * PI / 2)])
    # piętro zegarów i korona
    h3 = 19.0; o3 = osmiokat(h3, 5.2); b.slup([(o2, 104), (np.array(o3) * 1.02, 109), (np.array(o3) * 1.02, 111.5), (o3, 112), (o3, 146)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN], dol=False, gora=False); b.slup([(np.array(o3) * 1.026, 109.6), (np.array(o3) * 1.026, 110.4)], LAMPA, dol=False, gora=False)
    opaska(b, o3, 144, 5, 2.8, KAMIEN_J); b.wielokat([(*p, 149) for p in np.array(o3) * 1.1], KAMIEN_J)
    for k in range(4): q = Bufor(); zegar_wachlarza(q, 0, -h3, 128.4, 11.6, detal); b.wstaw(q, [(0, 0, 0, k * PI / 2)])
    if detal > 1.5:
        for i in range(4): p = (np.array(o3[2 * i + 1]) + np.array(o3[(2 * i + 2) % 8])) / 2 * 1.02; b.pudlo(p[0] - 1.5, p[0] + 1.5, p[1] - 1.5, p[1] + 1.5, 114, 142, MOSIADZ, 'z- z+')
        for i in range(8): b.toczenie((*(np.array(o3[i]) * 1.02), 149), [(1.1, 0), (.8, 1.4), (.25, 3.4), (.05, 5.4)], [KAMIEN_J, MOSIADZ, MOSIADZ], 6)
    q = Bufor(); z = korona_schodkowa(q, ((15.4, 7, KAMIEN_J, 0), (12.6, 11, GRANAT, 9), (9.4, 9, GRANAT if detal > 1 else MOSIADZ, 7), (6.6, 8, GRANAT, 5)), detal); latarnia_szczytu(q, z, 4.4, 27, 12 if detal > 1.5 else 6); b.wstaw(q, [(0, 0, 149)])


# ── otoczenie ──
def plac(b, detal=2):
    """Bruk całej działki, z tyłu plac z fontanną i szpalerami, po bokach skwery pod łukami kolejki."""
    z = GRUNT + .15; plaszcz(b, -300, 300, -70, 105, z, POSADZKA); b.pudlo(-300, 300, -70.4, -70, GRUNT, z, KAMIEN_J, 'z- g+ z+')
    if not detal: return
    for g in (-69.2, 63, 103): b.profil([(g, z + .03), (g + .5, z + .03)], -300, 300, POSADZKA_C, zamkniety=False)
    b.profil([(66, z + .035), (66.3, z + .035)], -300, 300, CYJAN, zamkniety=False)
    lustro_wody(b, 0, 86, z, 11, 24 if detal > 1.5 else 6)
    if detal > 1: b.toczenie((0, 86, z), [(1.6, .4), (1.2, 1.6), (4.2, 2.6), (4.3, 2.8), (.7, 2.7), (.6, 4.4), (1.8, 5.0), (0, 5.1)], [KAMIEN_J, KAMIEN_J, MOSIADZ, WODA, KAMIEN_J, MOSIADZ, WODA], 14)
    for s in (-1, 1): lustro_wody(b, s * 252, 24, z, 13, 24 if detal > 1.5 else 6)
    # rabaty szpalerami za dworcem i wokół basenów, w nich drzewa; środek placu zostaje wolny
    for s in (-1, 1):
        for x0, x1 in ((30, 78), (90, 138), (150, 198), (226, 278)): a, c = sorted((s * x0, s * x1)); rabata(b, a, c, 70, 76.5, z, detal); rabata(b, a, c, 95, 101.5, z, detal)
        for g0, g1 in ((-26, -14), (50, 60)): a, c = sorted((s * 224, s * 280)); rabata(b, a, c, g0, g1, z, detal)
    rz = [(s * x, g) for s in (-1, 1) for x0 in (30, 90, 150, 230) for x in x0 + np.array([8.0, 24, 40]) for g in (73.2, 98.2)]; bo = [(s * x, g) for s in (-1, 1) for x in (229, 240, 252, 264, 275) for g in (-20, 55)]
    if detal > 1.5:
        zielen(b, rz, z + .4, 9.5, 1); zielen(b, bo, z + .4, 11, 2); b.wstaw(lampa_placu(8), [(s * x, 86, z) for s in (-1, 1) for x in (24, 84, 144, 210)] + [(s * x, -68.9, z) for s in (-1, 1) for x in (82, 124, 232, 276)] + [(s * x, 24, z) for s in (-1, 1) for x in (226, 278)])
        for s in (-1, 1): b.wstaw(lawka(7), [(s * 252 + 17 * np.cos(a), 24 + 17 * np.sin(a), z, a + PI / 2) for a in np.arange(4) * PI / 2 + PI / 4] + [(s * x, 78.5, z) for x in (54, 114, 174)])
        b.wstaw(kiosk(14, 5), [(s * 212, 86, z) for s in (-1, 1)])
    else: zielen(b, rz[::2] + bo[::2], z, 13, 1, True)


@functools.lru_cache(None)
def _dworzec(styl, detal):
    if styl == 'perla': import miejski_perla; return miejski_perla.dworzec(detal)
    if detal == 0: return daleki()
    b = Bufor(); f = 1.5 if detal > 1 else 1; fasada(b, detal); q = Bufor(); fasada(q, f); b.wstaw(q, [(0, -4, 0, PI)]); q = Bufor()
    for x0, x1 in ((-XH, -61.6), (61.6, XH)): skrzydlo(b, x0, x1, 5, detal); skrzydlo(q, x0, x1, 5, f)
    b.wstaw(q, [(0, -8, 0, PI)]); hale(b, detal); nawa(b, detal); czola(b, detal); perony(b, detal); hol(b, detal); plac(b, detal); w = Bufor(); wieza(w, detal); b.wstaw(w, [(WX, WG, 0)])
    if detal > 1: meble(b)
    return b


# ── sylwetka z daleka ──
def daleki():
    """Poziom 0: te same bryły i barwy bez detalu; szkło malowane, żebra i emalia jako pasy, żeby z 12 km zgadzała się plama."""
    b = Bufor(); plaszcz(b, -300, 300, -70, 105, GRUNT + .15, POSADZKA); luk = lambda c, w, z0, zs, h, g, n=5: [(c - w, g, z0), (c + w, g, z0), *[(c + w * np.cos(t), g, zs + h * np.sin(t)) for t in np.linspace(0, PI, n)]]
    def elewacja(q, przod=True):
        for x0, x1 in ((-XH, -61.6), (61.6, XH)):
            for z0, z1, m in ((GRUNT, -8, KAMIEN), (-8, -.8, TABLICA), (-.8, 19.6, KAMIEN), (19.6, 24.6, KAMIEN_J)): lico(q, x0, x1, LICO - (1 if m == KAMIEN_J else 0), z0, z1, m)
            plaszcz(q, x0, x1, LICO - 1, WN, 24.6, KAMIEN_J); a = (x1 - x0) / 5
            for i in range(5): c = x0 + (i + .5) * a; q.wielokat(luk(c, a * .33, GRUNT, -20, a * .33, LICO - .3, 4), CIEPLE) if przod else None; q.wielokat(luk(c, a * .35, 1.4, 9.6, a * .35, LICO - .3, 4), SZKLO_M)
        for z0, z1, m in ((GRUNT, 5, KAMIEN), (5, 19, TABLICA), (19, 22, KAMIEN_J)): lico(q, -46, 46, LICO - 1, z0, z1, m)
        for c in (-28, 0, 28): q.wielokat(luk(c, 10.5, GRUNT, -11, 10.5, LICO - 1.3), CIEPLE)
        t = np.linspace(0, PI, 9); X = lambda r, g: np.column_stack([np.concatenate([[-r], -r * np.cos(t), [r]]), np.full(11, g), np.concatenate([[22], 62 + r * np.sin(t), [22]])]); q.wielokat(X(38, LICO + 4)[::-1], SZKLO_M)
        q.siec(np.stack([X(38, LICO - 1), X(41.4, LICO - 1), X(47, LICO - 1), X(50.6, LICO - 1), X(50.6, LICO + 14)], 1), [KAMIEN_J, GRANAT, MOSIADZ, KAMIEN_J]); p = X(38, LICO + 3.6)[1:-1]; o = A(0, LICO + 3.6, 62)
        [lico(q, x - 1, x + 1, LICO + 3.6, 22, z1, MOSIADZ_C) for x, z1 in ((-25, 90), (-12.5, 96), (0, 60), (12.5, 96), (25, 90))]; lico(q, -38, 38, LICO + 3.4, 60.6, 63.4, MOSIADZ_C); k = np.arange(8) * PI / 4
        for r, m, d in ((13, MOSIADZ, 1.5), (9.6, TARCZA, 1.0)): q.wielokat(np.column_stack([r * np.cos(k), 0 * k + LICO + d, 62 + r * np.sin(k)]), m)
        for s in (-1, 1): slupek(q, s * 54, LICO + 5, 7.8, 9, GRUNT, 88, 18)
    def slupek(q, x, g, w, d, z0, z1, h, plyc=True):
        q.pudlo(x - w, x + w, g - d, g + d, z0, z1, KAMIEN, 'z-'); o = lambda e: [(x - w * e, g - d * e), (x + w * e, g - d * e), (x + w * e, g + d * e), (x - w * e, g + d * e)]; q.slup([(o(.75), z1), (o(.55), z1 + h * .6), (o(.05), z1 + h)], [GRANAT, KAMIEN_J], dol=False, gora=False)
        if plyc:
            for y, n in ((g - d - .3, 1), (g + d + .3, -1)): p = [(x - n * w * .5, y, z0 + (z1 - z0) * .36), (x + n * w * .5, y, z0 + (z1 - z0) * .36), (x + n * w * .5, y, z1 - 8), (x - n * w * .5, y, z1 - 8)]; q.kw([p], MOSIADZ)
    elewacja(b); obroc(b, lambda q: elewacja(q, False), g=-4)
    def kolebka(q, K, x0, x1, n, ile):
        a = (x1 - x0) / ile; xs = np.array([v for i in range(ile) for v in (x0 + i * a, x0 + (i + .15) * a, x0 + (i + .62) * a)] + [x1]); p = K.luk(np.linspace(0, PI, n + 1), .5); q.siec(np.stack([np.column_stack([np.full(n + 1, x), p]) for x in xs], 1)[::-1], [KAMIEN_J, SZKLO_M, MOSIADZ_C] * ile, True)
    for s in (-1, 1):
        x0, x1 = sorted((s * POPZ, s * XH)); kolebka(b, GLOWNA, x0, x1, 5, 4); kolebka(b, FRONT, x0, x1, 3, 4); b.kw([[(x0, GRZB[0], 15), (x1, GRZB[0], 15), (x1, GRZB[1], 21), (x0, GRZB[1], 21)]], STAL)
        for K, xl in ((GLOWNA, s * GLOWNA.gs), (FRONT, s * FRONT.gs)):
            if K is FRONT and s > 0: continue
            def f(q): t = np.linspace(0, PI, 7); X = lambda e, y: np.column_stack([xl - (K.r + e) * np.cos(t), 0 * t + y, K.zw + (K.h + e) * np.sin(t)]); q.wielokat(np.concatenate([X(0, 0)[::-1]]), SZKLO_M); q.siec(np.stack([X(-1.5, -1), X(1, -1), X(3, -1), X(3, 2)], 1), [GRANAT, MOSIADZ, KAMIEN_J]); lico(q, xl - K.r, xl + K.r, 0, ZP, K.zw, SZKLO_M); lico(q, xl - K.r, xl + K.r, -.4, K.zw - 4, K.zw, KAMIEN_J)
            obroc(b, f, x=s * XH, kat=s * PI / 2)
        obroc(b, lambda q: lico(q, *sorted((s * LICO, s * TYL)), 0, GRUNT, ZP, KAMIEN), x=s * XH, kat=s * PI / 2)
        obroc(b, lambda q: (lico(q, *sorted((s * -58, s * 54)), -POPZ, 15, 62, KAMIEN)), kat=s * PI / 2); slupek(b, s * XH, 57, 3.8, 3.8, GRUNT, 40, 14, False)
    slupek(b, -XH, -65, 3.8, 3.8, GRUNT, 32, 14, False); q = Bufor(); kolebka(q, NAWA, LICO + 13, TYL - 9, 6, 4); b.wstaw(q, [(0, 0, 0, PI / 2)]); b.toczenie((0, -2, 104), [(8.4, 0), (8.4, 9), (5, 15), (.4, 26)], [KAMIEN_J, GRANAT, MOSIADZ], 5)
    h, w = WH, 16.6; b.pudlo(WX - h, WX + h, WG - h, WG + h, GRUNT, 40, KAMIEN, 'z-'); b.pudlo(WX - w, WX + w, WG - w, WG + w, 40, 106, KAMIEN, 'z- z+'); b.pudlo(WX - 19.4, WX + 19.4, WG - 19.4, WG + 19.4, 106, 149, KAMIEN_J, '')
    for k in range(4):
        q = Bufor(); lico(q, -8.6, 8.6, -w - .4, 52, 96, MOSIADZ); lico(q, -8.6, 8.6, -h - .4, 8, 31, MOSIADZ) if k % 2 == 0 else q.wielokat(luk(0, 9.6, -1, 8, 9.6, -h - .4), GRAFIT); a = np.arange(8) * PI / 4 + PI / 8
        for r, m, d in ((16.5, GRANAT, .4), (12.4, TARCZA, .8)): q.wielokat(np.column_stack([r * np.cos(a), 0 * a - 19.4 - d, 128 + r * np.sin(a)]), m)
        b.wstaw(q, [(WX, WG, 0, k * PI / 2)])
    o = lambda e: [(WX - e, WG - e), (WX + e, WG - e), (WX + e, WG + e), (WX - e, WG + e)]; b.slup([(o(15), 149), (o(15), 156), (o(12), 156), (o(12), 166), (o(8.6), 166), (o(7.4), 184), (o(3.8), 184), (o(3.8), 192), (o(.3), 211)], [KAMIEN_J, KAMIEN_J, GRANAT, KAMIEN_J, MOSIADZ, KAMIEN_J, LAMPA, GRANAT], dol=False, gora=False)
    return b


def dworzec(styl='tn', detal=2): return _dworzec(styl, detal)


# ── dane dla gry ──
def tarcze(b):
    """Zegary odczytane z bryły: trójkąty tarczy mają wspólny pierwszy róg. kat: 0 — lico ku −g, π/2 — ku +x."""
    P, N, m = b.tablice(); w = m == TARCZA; P, N = P[w], N[w, 0]; _, nr = np.unique(np.round(P[:, 0], 3), axis=0, return_inverse=True); r = []
    for i in range(nr.max() + 1): q = P[nr.ravel() == i].reshape(-1, 3); n = N[nr.ravel() == i][0]; s = (q.min(0) + q.max(0)) / 2; r.append(dict(zip('xgz', s), r=(q[:, 2].max() - q[:, 2].min()) / 2, kat=float(np.arctan2(n[0], -n[1]))))
    return sorted(r, key=lambda q: (-round(q['r'], 1), q['x'], q['g']))


def dane():
    """Zapis do src/game/dworzec21/miejski.json: tory, postoje, perony, wejścia, zegary obu stylów, rozstaw modułów."""
    import json
    import miejski_kolej as K
    from miejski_tory import ALEJA, KONIEC_LUKU, tory
    from wymiary import REPO
    a, c = KRAW; pr = lambda x0, x1, g0, g1, z, tor, kr: dict(x0=x0, x1=x1, g0=g0, g1=g1, z=z, tor=tor, krawedz=kr); per = [pr(-165, 165, -55.4, a - .3, ZP, 'kolejka0', a), pr(-165, 165, c + .3, -38.3, ZP, 'kolejka1', c)]
    for i in range(6): x0, x1 = -165 + 55 * i, -110 + 55 * i; e = ekspres(np.linspace(x0, x1, 9)); per += [pr(x0, x1, STOP[1] + .2, e.min() - KR_E - .3, ZE, 'ekspres', float(ekspres((x0 + x1) / 2)) - KR_E), pr(x0, x1, e.max() + KR_E + .3, 13.8, ZE, 'ekspres', float(ekspres((x0 + x1) / 2)) + KR_E)]
    per += [pr(-165, 165, 14.0, 40.8, ZE, None, None)]; we = lambda x, g, z, k, r: dict(x=x, g=g, z=z, kat=k, rodzaj=r)
    wej = [we(x, LICO - 2, GRUNT + .15, 0, 'ulica') for x in (-28, 0, 28)] + [we(x, TYL + 6, GRUNT + .15, PI, 'plac') for x in (-28, 0, 28)] + [we(s * (XH + 2), g, GRUNT + .15, s * PI / 2, 'skwer') for s in (-1, 1) for g in ((-42, 5, 36) if s < 0 else (5, 36))]
    wej += [we(r[1] - 4 * np.sign(r[1] - r[0]) * -1, r[2], ZP if r[2] < 0 else ZE, float(np.sign(r[1] - r[0])) * PI / 2, 'schody') for r in RUCH_A + RUCH_T] + [we(s * 48.5, -31.5, ZP, s * PI / 2, 'schody') for s in (-1, 1)]; x = np.linspace(0, 330, 23)
    d = dict(opis='Dworzec miejski: dane wspólne dla modeli (scripts/blender/dworzec21/miejski*.py) i gry [m]. x — wzdłuż ekspresu, g — w głąb (aleja po stronie ujemnej), z = 0 na główce szyny, grunt −33. Plik zapisuje `python miejski.py dane`.',
             dzialka=dict(x=300, g0=-70, g1=105, grunt=GRUNT), aleja=dict(g=ALEJA, rozstaw=ROZSTAW), postoj=dict(kolejka=dict(x=0, dlugosc=5 * K.CZLON), ekspres=dict(x=0, g=float(ekspres(0)), dlugosc=147)), sklad=[dict(czlon=n, x=v, obrot=o) for n, v, o in K.sklad()],
             perony=per, wejscia=wej, zegary=dict(tn=tarcze(dworzec('tn', 2)), perla=tarcze(dworzec('perla', 2))), moduly=dict(wiadukt=K.MODUL, lacznik=[XH, KONIEC_LUKU], rampa=330, portal=K.PORTAL), rampa=np.column_stack([x, K.rampa_z(x)]).tolist(), tory=[t.tolist() for t in tory()])
    def zaok(v): return round(float(v), 3) + 0.0 if isinstance(v, (float, np.floating)) else {k: zaok(q) for k, q in v.items()} if isinstance(v, dict) else [zaok(q) for q in v] if isinstance(v, (list, tuple)) else int(v) if isinstance(v, np.integer) else v
    tx = lambda v: json.dumps(zaok(v), ensure_ascii=False); w = []
    for k, v in d.items(): w.append(f'  "{k}": ' + ('[\n    ' + ',\n    '.join(tx(q) for q in v) + '\n  ]' if k in ('perony', 'wejscia', 'tory') else '{\n    ' + ',\n    '.join(f'"{a}": ' + '[\n      ' + ',\n      '.join(tx(q) for q in b) + '\n    ]' for a, b in v.items()) + '\n  }' if k == 'zegary' else tx(v)))
    p = REPO / 'src/game/dworzec21/miejski.json'; p.write_text('{\n' + ',\n'.join(w) + '\n}\n', encoding='utf-8', newline='\n'); print(p, p.stat().st_size, 'B'); return d


if __name__ == '__main__' and 'dane' in sys.argv: dane()
elif __name__ == '__main__':
    import sprawdz
    for d in (2, 1):
        for f in (fasada, hale, nawa, czola, perony, hol, plac, wieza): q = Bufor(); f(q, d); print(f'{d} {f.__name__:8s} {q.trojkaty()}')
        q = Bufor(); skrzydlo(q, 61.6, XH, 5, d); print(d, 'skrzydło', q.trojkaty())
    q = Bufor(); meble(q); print('meble', q.trojkaty())
    for st in ('tn', 'perla'):
        for d in (2, 1, 0): sprawdz.raport(f'dworzec {st} {d}', dworzec(st, d))
