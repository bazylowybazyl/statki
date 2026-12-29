# -*- coding: utf-8 -*-
# REZYDENCJE TERRA NOVY: willa na małej (29,2 × 23,2 m) i średniej działce (49,2 × 23,2 m), pałac na dużej (77,7 × 77,7 m).
# Front (ulica) po stronie −Y. Podłoga na z = 0,12, pod nią własny mur na zbocze (`Dom.posesja`).
from dom import *          # noqa: F401,F403
from dom import Dom


def dom_z(b):
    """Zwykły rysik budynków dostaje części rezydencji."""
    b.__class__ = Dom; return b


def pod_okapem(b, x0, x1, y0, y1, z, los):
    """Letni salon pod nadwieszonym piętrem: kanapy, bar i światło w stropie."""
    b.deski(x0, x1, y0, y1, z + .03, LASTRYKO, LASTRYKO2, 1.6); xm, ym = (x0 + x1) / 2, (y0 + y1) / 2; b.kanapa(x0 + 1.0, ym, z + .04, 0.0, KREMOWY, min(3.2, y1 - y0 - 1.6), los.pod(1), 2); b.kanapa(x0 + 3.6, ym, z + .04, PI, SZALWIA, min(3.2, y1 - y0 - 1.6), los.pod(2), 1); b.prost(x0 + 1.9, x0 + 2.7, ym - .7, ym + .7, z, z + .40, DREWNO)
    if x1 - x0 > 6: b.prost(x1 - 1.9, x1 - 1.3, ym - 1.6, ym + 1.6, z, z + 1.08, GRAFIT, gora=ZLOTO); b.osoba(x1 - .7, ym, z + .04, PI, los.pod(3)); [b.osoba(x1 - 2.5, ym + d, z + .20, 0.0, los.pod(4, d), siedzi=True) for d in (-.9, .7)]
    b.lampa(xm, ym, z + 2.6, 7.0, 1.2, 1)


def salonik(b, x0, x1, y0, y1, z, los, k=KORAL):
    """Mały taras na dachu: deski, dwa leżaki, parasol i donice za szklaną balustradą."""
    b.deski(x0, x1, y0, y1, z + .03); b.balustrada([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z + .03, True); xm, ym = (x0 + x1) / 2, (y0 + y1) / 2; [b.lezak(xm + d * (x1 - x0) * .24, ym - .2, z + .04, -PI / 2, BIEL, los.pod('l', d), d > 0) for d in (-1, 1)]; b.parasol(xm, ym + .9, z + .03, k, 1.25); [b.donica(xm + d * (x1 - x0) * .28, y1 - .4, z + .03, los.pod('d', d), 1.3, .55, 0.0, .5, (KORAL, MIOD)[d > 0]) for d in (-1, 1)]; b.kinkiet(x0 + .3, y0 + .3, z + .03, .7, 2.6)


# ================================================================ WILLA MAŁA
def willa_s(b, odmiana=1):
    b = dom_z(b); los = b.los; z = .12
    if odmiana == 1:          # dwa białe tarasy, piętro wystaje nad letnim salonem, obok długi basen
        b.posesja(29.2, 23.2, -8.2, 3.2, los.pod('p')); b.sciezka([(-8.2, -11.3), (-8.2, 1.9)], 2.2); b.deski(-3.0, 13.2, -10.2, 2.4, z + .05); b.woda(prostokat(-.8, 12.0, -8.9, -4.2, 0 if b.dal else 1.1, 4), z + .05)
        h1 = b.kondygnacja(-12.4, 4.8, 2.4, 10.1, z, 3.7, los.pod('d'), [('kuchnia', -11.9, -5.8), ('salon', -5.8, 4.3)], pelne='tl'); h2 = b.kondygnacja(-4.6, 12.0, 3.0, 10.0, h1 - .1, 3.5, los.pod('g'), [('sypialnia', -4.1, 1.0), ('gabinet', 1.0, 5.6), ('sypialnia', 5.6, 11.5)], okap=1.3, pelne='t')
        [b.S.prost(x - .16, x + .16, 3.6, 9.6, z, h1 - .1, 'okladzina', bez='dg', barwa=BIELA) for x in (11.6,)]; pod_okapem(b, 5.2, 11.3, 3.4, 9.7, z, los.pod('okap')); b.ogrod(-12.8, -5.9, 2.0, 10.2, h1, los.pod('og'), 3, 4.2); b.ladowisko(6.6, 6.4, h2, 4.0, los.pod('l')); salonik(b, -4.2, 1.4, 3.6, 9.2, h2, los.pod('sal'))
        [b.lezak(1.4 + 2.1 * i, -2.0, z + .06, -PI / 2, (BIEL, KORAL, BIEL, MORSKI, BIEL)[i], los.pod('lz', i), i in (1, 3)) for i in range(5)]; b.parasol(3.5, -.2, z, KORAL); b.parasol(7.7, -.2, z, MIOD); [b.cyprys(-12.7, y, z, 6.0, los.pod('c', y)) for y in (-9.0, -6.2, -3.4, -.6)]; b.drzewo(-5.2, -8.2, z, 6.0, 2.0, los.pod('t1')); b.drzewo(-5.6, -2.8, z, 5.2, 1.8, los.pod('t2')); b.palma(12.9, -1.2, z, 6.4, 2.0, los.pod('t3'))
        kr = ((-10.8, -8.8), (-10.6, -4.8), (-6.2, -5.6), (-4.4, -4.8), (-10.6, -1.8), (-4.6, .4)); kin = ((-6.7, -9.6), (-9.8, -4.0), (-6.7, .8), (13.4, -9.4))
    elif odmiana == 2:          # długi pawilon z garażem i basenem zawiniętym wokół salonu
        b.posesja(29.2, 23.2, -9.4, 3.8, los.pod('p')); b.sciezka([(-9.4, -11.3), (-9.4, 3.2)], 3.4, MARMUR2); P = [(-1.6, -8.7), (12.6, -8.7), (12.6, 1.6), (8.2, 1.6), (8.2, -4.8), (-1.6, -4.8)]; b.deski(-3.4, 13.4, -10.2, 3.2, z + .05); b.woda(P, z + .05)
        h1 = b.kondygnacja(-13.2, 13.0, 3.6, 10.4, z, 3.7, los.pod('d'), [('garaz', -12.7, -6.6), ('kuchnia', -6.6, -.8), ('salon', -.8, 7.4), ('jadalnia', 7.4, 12.5)], pelne='t'); h2 = b.kondygnacja(3.0, 13.0, 3.8, 10.2, h1 - .1, 3.4, los.pod('g'), [('sypialnia', 3.5, 8.0), ('spa', 8.0, 12.5)], pelne='t', okap=1.0)
        b.taras(-12.8, 1.8, 3.2, 10.4, h1, los.pod('ta'), 4, True); b.ladowisko(8.0, 6.8, h2, 3.6, los.pod('l')); b.ognisko(-4.6, -3.0, z, los.pod('og'))
        [b.lezak(.4 + 2.2 * i, -3.0, z + .06, -PI / 2, (KORAL, BIEL, MORSKI)[i], los.pod('lz', i), i == 1) for i in range(3)]; b.parasol(5.4, -1.0, z, MORSKI); b.palma(6.6, -2.0, z, 6.6, 2.1, los.pod('p1')); b.palma(-3.0, -8.4, z, 5.8, 1.9, los.pod('p2')); b.drzewo(-12.2, -7.8, z, 5.6, 1.7, los.pod('t1')); [b.cyprys(-12.9, y, z, 5.6, los.pod('c', y)) for y in (-4.2, -1.6, 1.0)]
        kr = ((-6.4, -8.6), (-6.2, -6.2), (-12.0, -5.8), (-7.0, 1.4), (-3.2, 1.2), (-5.4, -9.4)); kin = ((-7.2, -9.8), (-11.6, -3.0), (-7.2, .6), (13.2, -10.0))
    else:          # muszla: owalny dom, okrągły basen i okrągłe lądowisko
        b.posesja(29.2, 23.2, 8.6, 3.0, los.pod('p'), kier=-1); b.sciezka([(8.6, -11.3), (8.6, -4.6), (4.6, .4)], 2.0); n = 14 if b.dal else 32
        h1 = b.owal_domu(-.6, 4.6, 12.0, 5.6, z, 3.7, los.pod('d'), [('kuchnia', -8.6, -3.6), ('salon', -3.6, 3.4), ('jadalnia', 3.4, 7.8)], n); h2 = b.owal_domu(2.4, 5.0, 8.4, 4.7, h1 - .1, 3.5, los.pod('g'), [('sypialnia', -2.4, 2.4), ('sypialnia', 2.4, 7.2)], n)
        b.ladowisko(3.4, 5.0, h2, 3.7, los.pod('l')); [b.swietlik(x, y, h2, .85) for x, y in ((8.7, 4.0), (8.7, 6.2), (-2.2, 5.0))]; b.w_owalu(-.6, 4.6, 11.6, 5.2, 2.4, 5.0, 9.0, 5.4, h1, los.pod('ta')); b.f([(*p, z + .05) for p in owal(-3.2, -4.6, 7.4, 5.4, n)], DESKA, na=GORA); b.woda(owal(-3.2, -5.4, 5.2, 3.6, n), z + .05)
        [b.lezak(-3.2 + 6.4 * math.cos(a), -4.8 + 4.6 * math.sin(a), z + .06, a, (BIEL, KORAL, BIEL, MIOD)[i], los.pod('lz', i), i % 2 == 0) for i, a in enumerate((.35, .75, 2.4, 2.8))]; b.parasol(2.4, -1.4, z, MIOD); b.parasol(-9.6, -1.1, z, KORAL); b.palma(-9.8, -8.6, z, 6.8, 2.2, los.pod('p1')); b.palma(2.8, -9.4, z, 6.0, 2.0, los.pod('p2')); b.drzewo(11.6, -7.6, z, 5.8, 1.9, los.pod('t1')); b.drzewo(-12.0, -4.6, z, 5.0, 1.6, los.pod('t2')); [b.cyprys(12.8, y, z, 5.8, los.pod('c', y)) for y in (-3.6, -.8, 2.0)]
        kr = ((-12.2, -8.4), (-11.4, -1.6), (5.6, -8.6), (11.2, -4.6), (10.8, -1.2), (6.0, -6.4)); kin = ((7.2, -9.8), (10.2, -6.0), (-11.6, -6.6), (6.6, -3.4))
    [b.krzew(x, y, z - .02, .75, 1.0, los.pod('kr', i), kwiat=(KORAL, None, ROZ, MIOD)[i % 4]) for i, (x, y) in enumerate(kr)]; [b.kinkiet(x, y, z, .85, 4.0) for x, y in kin]; b.osoba(kin[0][0] - .4, kin[0][1] + 1.6, z + .04, PI / 2, los.pod('gosc'), idzie=True)


# ================================================================ WILLA ŚREDNIA
def willa_m(b, odmiana=1):
    b = dom_z(b); los = b.los; z = .12
    if odmiana == 1:          # trzy białe bryły tarasami, w środku wieżyczka z lądowiskiem, przed domem 25 m basenu
        b.posesja(49.2, 23.2, -17.0, 3.8, los.pod('p')); b.sciezka([(-17.0, -11.3), (-17.0, 1.2)], 2.6); b.deski(-13.4, 17.8, -10.2, 1.4, z + .05); b.woda(prostokat(-10.8, 14.8, -8.9, -4.4, 0 if b.dal else 1.4, 4), z + .05)
        a = b.kondygnacja(-22.6, -7.2, 1.6, 10.0, z, 3.7, los.pod('a'), [('garaz', -22.1, -15.4), ('kuchnia', -15.4, -7.7)], pelne='tl'); a2 = b.kondygnacja(-20.0, -7.6, 2.8, 9.9, a - .1, 3.4, los.pod('a2'), [('sypialnia', -19.5, -13.8), ('sypialnia', -13.8, -8.1)], okap=1.0, pelne='t')
        c = b.kondygnacja(9.2, 22.6, 1.0, 10.0, z, 3.7, los.pod('c'), [('jadalnia', 9.7, 16.0), ('spa', 16.0, 22.1)], pelne='tp'); c2 = b.kondygnacja(10.8, 22.2, 2.4, 9.9, c - .1, 3.4, los.pod('c2'), [('sypialnia', 11.3, 16.6), ('gabinet', 16.6, 21.7)], okap=1.0, pelne='tp'); h = z
        for k, P in enumerate((('salon', 'hol'), ('biblioteka', 'galeria'), ('sypialnia', 'bar'))): d = .45 * k; h = b.kondygnacja(-7.2 + d, 9.2 - d, 2.4 + d, 10.1, h - (.1 if k else 0), 3.75, los.pod('b', k), [(P[0], -6.7 + d, 2.2), (P[1], 2.2, 8.7 - d)], okap=1.2, r=2.2, pelne='t')
        b.ladowisko(1.0, 6.5, h, 3.7, los.pod('l')); b.ogrod(-20.4, -9.0, 2.6, 10.0, a2, los.pod('og'), 5, 4.6); b.deski(11.2, 21.8, 2.9, 9.5, c2 + .03); b.woda(prostokat(12.4, 20.4, 4.4, 8.2, 0 if b.dal else .9, 3), c2 + .03); b.balustrada([(10.4, 9.8), (10.4, 2.0), (22.4, 2.0), (22.4, 9.8)], c2)
        [b.lezak(-9.4 + 2.2 * i, -2.7, z + .06, -PI / 2, (BIEL, KORAL, BIEL, MORSKI)[i % 4], los.pod('lz', i), i % 3 == 1) for i in range(10)]; [b.parasol(x, -1.0, z, k) for x, k in ((-7.2, KORAL), (-.6, MIOD), (6.0, MORSKI), (12.2, KORAL))]; b.palma(16.8, -9.4, z, 7.0, 2.2, los.pod('p1')); b.palma(16.4, -1.2, z, 6.2, 2.0, los.pod('p2'))
        [b.cyprys(s * 22.6, y, z, 6.4, los.pod('c', s, y)) for s in (-1, 1) for y in (-9.4, -6.4, -3.4)]; [b.drzewo(x, y, z, 6.0, 2.0, los.pod('t', x)) for x, y in ((-20.6, -4.6), (-13.8, -8.8), (20.0, -8.4), (19.6, -3.0))]
        kr = [(x, y) for x in (-21.2, -19.4) for y in (-8.6, -1.6)] + [(-14.8, -5.4), (-14.6, -1.6), (18.6, -6.0), (21.4, -6.0), (20.8, -1.0), (18.4, -9.8)]; kin = ((-15.4, -9.6), (-15.4, -4.0), (-18.6, -6.8), (18.0, -4.4), (-15.4, .6), (21.0, -9.6))
    elif odmiana == 2:          # dwa domy nad kanałem, spięte szklanym mostem
        b.posesja(49.2, 23.2, -14.0, 3.8, los.pod('p')); b.sciezka([(-14.0, -11.3), (-14.0, .6)], 2.6); P = [(-4.2, -8.7), (16.4, -8.7), (16.4, -4.8), (3.4, -4.8), (3.4, 9.6), (-4.2, 9.6)]; b.deski(-7.0, 18.4, -10.2, 1.0, z + .05); b.woda(P, z + .05)
        a = b.kondygnacja(-22.6, -5.6, 1.2, 10.0, z, 3.7, los.pod('a'), [('garaz', -22.1, -15.6), ('kuchnia', -15.6, -10.2), ('hol', -10.2, -6.1)], pelne='tl'); a2 = b.kondygnacja(-20.6, -5.6, 1.8, 9.9, a - .1, 3.5, los.pod('a2'), [('sypialnia', -20.1, -15.0), ('biblioteka', -15.0, -10.6), ('sypialnia', -10.6, -6.1)], okap=1.1, pelne='t')
        c = b.kondygnacja(4.8, 22.6, .8, 10.0, z, 3.7, los.pod('c'), [('salon', 5.3, 14.2), ('jadalnia', 14.2, 22.1)], pelne='tp'); c2 = b.kondygnacja(4.8, 20.8, 1.6, 9.9, c - .1, 3.5, los.pod('c2'), [('galeria', 5.3, 10.8), ('sypialnia', 10.8, 15.8), ('spa', 15.8, 20.3)], okap=1.1, pelne='t')
        h = b.kondygnacja(-6.4, 5.6, 4.0, 8.2, a - .1, 3.5, los.pod('m'), [('bar', -4.9, 4.1)], okap=.5, r=.6, pelne=''); b.ladowisko(12.8, 5.8, c2, 4.4, los.pod('l')); [b.swietlik(x, y, c2, .9) for x, y in ((6.6, 3.6), (6.6, 7.8), (19.0, 5.8))]; b.ogrod(-21.0, -5.4, 1.4, 10.0, a2, los.pod('og'), 6, 4.8)
        [b.lezak(6.0 + 2.2 * i, -3.2, z + .06, -PI / 2, (BIEL, MORSKI, BIEL, KORAL)[i % 4], los.pod('lz', i), i % 2 == 0) for i in range(5)]; [b.parasol(x, -1.6, z, k) for x, k in ((8.2, MORSKI), (12.8, KORAL))]; b.ognisko(-9.8, -5.0, z, los.pod('ogn')); b.palma(-5.6, -8.8, z, 6.8, 2.2, los.pod('p1')); b.palma(18.2, -8.8, z, 7.2, 2.3, los.pod('p2')); b.palma(17.4, -2.0, z, 6.0, 2.0, los.pod('p3'))
        [b.cyprys(-22.4, y, z, 6.2, los.pod('c', y)) for y in (-9.4, -6.6, -3.8, -1.0)]; [b.drzewo(x, y, z, 5.8, 1.9, los.pod('t', x)) for x, y in ((-18.6, -7.4), (-18.0, -2.4), (21.0, -8.0), (21.4, -2.8))]
        kr = [(-20.8, -5.0), (-16.4, -9.4), (-16.2, -4.6), (-11.8, -9.2), (-11.6, -1.4), (-7.6, -1.0), (19.6, -5.4), (22.2, -5.4), (20.2, -.8), (22.2, -10.0)]; kin = ((-12.4, -8.0), (-12.4, -1.6), (-19.6, -.6), (19.4, -9.8), (19.6, -1.8), (-7.4, -9.8))
    else:          # trzy długie płyty przesunięte względem siebie, basen wisi nad ogrodem
        b.posesja(49.2, 23.2, 17.0, 3.8, los.pod('p'), kier=-1); b.sciezka([(17.0, -11.3), (17.0, 1.4)], 2.6); b.deski(-21.6, 1.0, -7.4, 1.6, z + .05)
        a = b.kondygnacja(-22.6, 15.0, 2.2, 10.1, z, 3.8, los.pod('a'), [('spa', -22.1, -15.4), ('salon', -15.4, -5.4), ('kuchnia', -5.4, 1.4), ('jadalnia', 1.4, 8.0), ('garaz', 8.0, 14.5)], pelne='tl'); c = b.kondygnacja(-10.4, 22.4, .6, 10.0, a - .1, 3.6, los.pod('c'), [('gabinet', -9.9, -4.0), ('biblioteka', -4.0, 3.0), ('galeria', 3.0, 11.0), ('sypialnia', 11.0, 16.4), ('sypialnia', 16.4, 21.9)], okap=1.2, pelne='t')
        h = b.kondygnacja(-3.0, 12.4, 2.6, 9.9, c - .1, 3.6, los.pod('g'), [('sypialnia', -2.5, 4.4), ('bar', 4.4, 11.9)], okap=1.2, r=1.8, pelne='t'); b.S.prost(20.6, 20.95, 2.0, 9.4, z, a - .1, 'okladzina', bez='dg', barwa=BIELA); pod_okapem(b, 15.8, 20.4, 2.6, 9.6, z, los.pod('okap'))
        b.ladowisko(4.7, 6.2, h, 3.6, los.pod('l')); salonik(b, -3.2, .7, 3.4, 9.0, h, los.pod('sal'), MORSKI); [b.swietlik(10.6, y, h, .9) for y in (4.6, 7.8)]; b.ogrod(-22.8, -11.8, 1.8, 10.2, a, los.pod('og'), 5, 4.6); b.deski(14.2, 22.6, .2, 9.6, c + .03); b.woda(prostokat(15.0, 21.8, 1.0, 5.4, 0 if b.dal else .8, 3), c + .03, .35, .5); b.balustrada([(13.9, -.3), (23.2, -.3), (23.2, 10.2)], c); b.taras(-9.8, -4.4, .4, 9.8, c, los.pod('ta'), 2, False)
        b.woda(owal(-10.6, -3.4, 8.6, 2.9, 12 if b.dal else 34), z + .05); [b.lezak(-17.4 + 2.2 * i, .6, z + .06, -PI / 2, (BIEL, KORAL, BIEL, MIOD)[i % 4], los.pod('lz', i), i % 2 == 1) for i in range(7)]; b.parasol(-14.2, 1.0, z, KORAL, 1.3); b.parasol(-7.6, 1.0, z, MIOD, 1.3); b.fontanna(8.2, -5.6, z, 1.7, los.pod('f')); b.sciezka([(15.6, -5.6), (10.3, -5.6)], 1.5); b.sciezka([(6.2, -5.6), (1.6, -5.6)], 1.5)
        [b.cyprys(x, -9.4, z, 5.6, los.pod('c', x)) for x in (-21.8, -17.0, -12.2, -7.4, -2.6, 2.2)]; [b.cyprys(8.2 + dx, -5.6 + dy, z, 4.6, los.pod('cc', dx, dy)) for dx, dy in ((-3.0, -3.0), (3.0, -3.0), (-3.0, 3.0), (3.0, 3.0))]; b.palma(-21.4, -4.2, z, 7.0, 2.2, los.pod('p1')); b.palma(-1.0, -3.0, z, 6.4, 2.1, los.pod('p2')); b.drzewo(21.6, -8.0, z, 6.0, 2.0, los.pod('t1')); b.drzewo(21.4, -3.0, z, 5.4, 1.8, los.pod('t2')); b.drzewo(13.2, -9.0, z, 5.2, 1.7, los.pod('t3'))
        kr = [(4.0, -8.6), (12.4, -2.4), (4.0, -2.4), (19.4, -5.4), (22.4, -5.4), (19.6, -.6), (-19.6, -8.8), (-14.6, -8.8), (-9.8, -8.8), (-5.0, -8.8)]; kin = ((15.2, -9.6), (15.2, -3.2), (18.8, -9.6), (2.0, -4.4), (-16.6, -8.0), (-4.6, -8.0))
    [b.krzew(x, y, z - .02, .8, 1.05, los.pod('kr', i), kwiat=(KORAL, None, ROZ, MIOD)[i % 4]) for i, (x, y) in enumerate(kr)]; [b.kinkiet(x, y, z, .85, 4.0) for x, y in kin]; [b.osoba(kin[i][0] - .5, kin[i][1] + 1.4, z + .04, PI / 2, los.pod('gosc', i), idzie=True) for i in range(3)]


# ================================================================ PAŁAC
def palac(b, odmiana=1):
    b = dom_z(b); S, los = b.S, b.los; z = .12; b.lekkie = .7
    if odmiana == 1:          # czworobok z dziedzińcem, na narożach okrągłe pawilony, wejście pod wielką kopułą
        b.posesja(77.7, 77.7, 0.0, 6.4, los.pod('p')); b.sciezka([(0, -38.4), (0, -17.0)], 6.2, MARMUR); w = 10.0; X, Y0, Y1 = 31.5, -12.0, 33.0
        H = b.skrzydlo(-X + 4, X - 4, Y1 - w, Y1, z, 2, 4.1, los.pod('t'), 'ft'); [b.skrzydlo(*q, Y0, Y0 + w, z, 2, 4.1, los.pod('f', i), 'ft') for i, q in enumerate(((-X + 4, -8.4), (8.4, X - 4)))]; [b.skrzydlo(*q, Y0 + w, Y1 - w, z, 2, 4.1, los.pod('b', i), 'lp') for i, q in enumerate(((-X, -X + w), (X - w, X)))]
        # brama główna: sala tronowa za szkłem, portyk i wielka kopuła
        C = z + 13.0; b.skrzydlo(-8.6, 8.6, Y0 - 2.4, Y0 + w + 1.0, z, 3, 4.33, los.pod('c'), 'lp'); P = [(-8.6, Y0 - 2.4), (8.6, Y0 - 2.4)]; b.plat(((*P[0], z + 8.9), (*P[1], z + 8.9), (*P[1], C), (*P[0], C)), 'okladzina', (0, -1, 0), barwa=BIELA); b.okna_muru(P[0], P[1], z + 9.6, C - .9, los.pod('cg'))
        b.plat(((-8.6, Y0 + w + 1, z), (8.6, Y0 + w + 1, z), (8.6, Y0 + w + 1, C), (-8.6, Y0 + w + 1, C)), 'okladzina', (0, 1, 0), barwa=BIELA); [b.okna_muru((8.6, Y0 + w + 1), (-8.6, Y0 + w + 1), z + 4.33 * k + .8, z + 4.33 * (k + 1) - .85, los.pod('ct', k)) for k in range(3)]
        b.sala_palacowa(-8.3, 8.3, Y0 - 2.2, Y0 + w - 1, z + .1, z + 8.7, los.pod('hol')); b.szyby(-8.3, 8.3, z + .1, z + 8.7, Y0 - 2.4, krok=4.2, slup=1.4); b.wejscie(0, Y0 - 2.4, 5.0, 4.6, 1.6)
        b.S.prost(-9.4, 9.4, Y0 - 6.2, Y0 - 2.4, z, z + .42, 'okladzina', bez='d', barwa=BIELA); [b.kolumna(-7.9 + 15.8 * i / 7, Y0 - 5.4, z + .42, z + 9.0, .46) for i in range(8)]; b.plyta(prostokat(-9.2, 9.2, Y0 - 6.2, Y0 - 1.9), z + 9.0, z + 10.2, spod=.16); b.zlota_kopula(0, Y0 + 4.2, C + .1, 5.6, los.pod('kop'), 3.2); b.straznicy((-8.8, Y0 - 5.7), (8.8, Y0 - 5.7), z + 10.2, 6, los.pod('str')); [b.straznicy((s * 9.6, Y0 + .1), (s * 25.6, Y0 + .1), H + .85, 4, los.pod('strs', s), 1.0) for s in (-1, 1)]; [b.lampa(x, Y0 - 4.4, z + 7.6, 12.0, 2.0, 1) for x in (-5, 5)]
        T = b.skrzydlo(-8.0, 8.0, Y1 - w - 1.0, Y1 + 1.0, z, 3, 4.33, los.pod('tb')); b.ladowisko(-0, Y1 - w / 2, T, 4.9, los.pod('l'))
        for sx in (-1, 1):
            for sy, y in ((-1, Y0 + 2.2), (1, Y1 - 2.2)):          # okrągłe pawilony: szkło, kolumny, złota kopuła
                x = sx * (X - 2.2); R = 5.5; n = 12 if b.dal else 20; K = owal(x, y, R, R, n); h = b.pawilon(x, y, R, z, 3, 4.1, los.pod('n', sx, sy), n); b.zlota_kopula(x, y, h, 3.9, los.pod('k', sx, sy), 1.9)
        # dachy skrzydeł: tarasy i ogrody
        b.taras(-26.0, -10.0, Y1 - w + .6, Y1 - .6, H, los.pod('d1'), 5, True); b.ogrod(10.0, 26.0, Y1 - w + .6, Y1 - .6, H, los.pod('d2'), 5, 4.8); [b.ogrod(s * (X - 5) - 4.3, s * (X - 5) + 4.3, 2.4, 18.4, H, los.pod('d3', s), 5, 4.8) for s in (-1, 1)]; [b.taras(*q, Y0 + .7, Y0 + w - .7, H, los.pod('d4', i), 4, False) for i, q in enumerate(((-25.0, -10.4), (10.4, 25.0)))]
        # dziedziniec i ogród od ulicy
        b.obrecz(0, 10.5, .1, 8.0, z + .03, 14 if b.dal else 32, MARMUR); b.fontanna(0, 10.5, z, 4.4, los.pod('f')); [b.sciezka([(8 * math.cos(a), 10.5 + 8 * math.sin(a)), (l * math.cos(a), 10.5 + l * math.sin(a))], 2.6, MARMUR) for a, l in ((0, 21.2), (PI, 21.2), (PI / 2, 11.4), (-PI / 2, 11.4))]
        for sx in (-1, 1):
            q = (9.0, 20.6) if sx > 0 else (-20.6, -9.0); [b.parter(*q, y0, y1, z, los.pod('pa', sx, y0)) for y0, y1 in ((-.2, 8.4), (12.6, 21.4))]; q = (8.0, 34.0) if sx > 0 else (-34.0, -8.0); B_ = prostokat(*q, -25.2, -19.8, 0 if b.dal else 1.6, 4); b.obramowanie(B_, z + .05, .9); b.woda(B_, z + .04); [b.zywoplot(*sorted((sx * u, sx * v)), Y0 - 1.0, Y0 - .45, z, .62, los.pod('zyw', sx, u)) for u, v in ((9.4, 14.0), (15.2, 19.6), (20.8, 24.0))]; [b.krzew(sx * u, Y0 - 1.6, z, .55, .8, los.pod('kw', sx, u), kwiat=(KORAL, ROZ, MIOD)[int(u) % 3]) for u in (14.6, 20.2, 11.6, 17.4, 22.4)]
            [b.parter(*q, -36.4, -28.2, z, los.pod('pf', sx, i)) for i, q in enumerate(((7.4, 20.6), (22.6, 35.8)) if sx > 0 else ((-20.6, -7.4), (-35.8, -22.6)))]; [b.cyprys(sx * 5.0, y, z, 7.4, los.pod('ca', sx, y)) for y in range(-36, -19, 4)]; [b.cyprys(sx * 36.2, y, z, 6.8, los.pod('cb', sx, y)) for y in range(-22, 34, 6)]; [b.kinkiet(sx * 3.7, y, z, .9, 5.0) for y in (-34, -26, -20)]
            [b.lezak(sx * (12 + 3 * i), -17.9, z + .05, PI / 2, (BIEL, KORAL, BIEL)[i % 3], los.pod('lz', sx, i), i % 2 == 0) for i in range(6)]; [b.kinkiet(sx * x, y, z, .9, 5.0) for x, y in ((8.4, 10.5), (21, 10.5), (21.6, -27.4))]
        [b.drzewo(x, 36.3, z, 5.4, 1.7, los.pod('tt', x)) for x in range(-30, 31, 6)]; [b.osoba(2.0 * (-1) ** i, -36 + 3.4 * i, z + .05, PI / 2 * (-1) ** i, los.pod('g', i), idzie=True) for i in range(6)]; [b.osoba(6.4 * math.cos(a), 10.5 + 6.4 * math.sin(a), z + .05, a + PI / 2, los.pod('gd', i), idzie=i % 2 == 0) for i, a in enumerate((.3, 1.2, 2.2, 3.0, 4.1, 5.4))]
    else:          # podkowa otwarta na ulicę: kolumnady, długi basen w osi, jedna wielka kopuła
        b.posesja(77.7, 77.7, 0.0, 7.0, los.pod('p')); w = 10.0; X, Y0, Y1 = 32.0, -10.0, 33.0; b.f(((-22, Y0 - 8, z + .03), (22, Y0 - 8, z + .03), (22, 22.4, z + .03), (-22, 22.4, z + .03)), MARMUR2, na=GORA); b.sciezka([(0, -38.4), (0, Y0 - 8)], 7.0, MARMUR)
        H = b.skrzydlo(-X, -11.0, Y1 - w, Y1, z, 2, 4.2, los.pod('t1'), 'ftl'); b.skrzydlo(11.0, X, Y1 - w, Y1, z, 2, 4.2, los.pod('t2'), 'ftp'); [b.skrzydlo(*q, Y0, Y1 - w, z, 2, 4.2, los.pod('b', i), 'lp') for i, q in enumerate(((-X, -X + w), (X - w, X)))]
        for s in (-1, 1):          # kolumnady wzdłuż dziedzińca i pawilony na końcach skrzydeł
            x = s * (X - w - 2.6); [b.kolumna(x, Y0 + 3 + (Y1 - w - Y0 - 6) * i / 8, z, z + 4.6, .34) for i in range(9)]; q = sorted((s * (X - w), x - s * .9)); b.plyta(prostokat(*q, Y0 + 1.6, Y1 - w - .1), z + 4.6, z + 5.3, spod=.16); b.balustrada([(x - s * .7, Y0 + 1.8), (x - s * .7, Y1 - w - .3)][::s], z + 5.3); [b.lampa(x + s * 1.2, Y0 + 6 + 8 * i, z + 4.0, 8.0, 2.0, 1) for i in range(4)]
            n = 12 if b.dal else 22; h = b.pawilon(s * (X - 5), Y0 - 2.6, 6.4, z, 3, 4.2, los.pod('n', s), n); b.zlota_kopula(s * (X - 5), Y0 - 2.6, h, 4.6, los.pod('k', s), 2.0)
        C = z + 13.4; b.skrzydlo(-11.0, 11.0, Y1 - w - 4.0, Y1 + .6, z, 3, 4.46, los.pod('c'), 'tlp'); yf = Y1 - w - 4.0; b.plat(((-11, yf, z + 9.2), (11, yf, z + 9.2), (11, yf, C), (-11, yf, C)), 'okladzina', (0, -1, 0), barwa=BIELA); b.okna_muru((-11, yf), (11, yf), z + 9.9, C - .9, los.pod('cg')); b.sala_palacowa(-10.7, 10.7, yf + .2, yf + 11.0, z + .1, z + 9.0, los.pod('hol')); b.szyby(-10.7, 10.7, z + .1, z + 9.0, yf, krok=4.3, slup=1.4); b.wejscie(0, yf, 6.0, 4.6, 1.6)
        b.S.prost(-12.0, 12.0, yf - 4.4, yf, z, z + .5, 'okladzina', bez='d', barwa=BIELA); [b.kolumna(-10.4 + 20.8 * i / 9, yf - 3.4, z + .5, z + 9.3, .50) for i in range(10)]; b.plyta(prostokat(-11.8, 11.8, yf - 4.4, yf + .4), z + 9.3, z + 10.6, spod=.16); b.zlota_kopula(0, yf + 7.0, C + .1, 7.4, los.pod('kop'), 3.8); b.straznicy((-11.2, yf - 3.9), (11.2, yf - 3.9), z + 10.6, 8, los.pod('str')); [b.straznicy((s * (X - w), Y0 + 6), (s * (X - w), Y1 - w - 2), H + .85, 5, los.pod('strs', s), 1.0) for s in (-1, 1)]; [b.lampa(x, yf - 2.0, z + 7.8, 13.0, 2.0, 1) for x in (-7, 0, 7)]
        P = prostokat(-5.0, 5.0, Y0 - 5, 13.4, 0 if b.dal else 2.0, 5); b.woda(P, z + .03, .6, .34); [b.fontanna(0, y, z + .2, 1.5, los.pod('f', y)) for y in (-9.0, 8.8)]; [b.cyprys(s * 8.2, y, z, 7.0, los.pod('ca', s, y)) for s in (-1, 1) for y in range(-12, 13, 5)]; [b.kinkiet(s * 6.6, y, z, .9, 5.0) for s in (-1, 1) for y in (-9.5, .5, 10.5)]
        b.ladowisko(-X + 5 + 1.0, 14.0, H, 4.4, los.pod('l1')); b.ladowisko(-X + 6, 3.6, H, 4.4, los.pod('l2')); b.ogrod(X - w + .6, X - .7, -6.0, 20.0, H, los.pod('d1'), 7, 4.8); [b.taras(*q, Y1 - w + .7, Y1 - .7, H, los.pod('d2', i), 5, True) for i, q in enumerate(((-X + 1, -12.4), (12.4, X - 1)))]; b.ogrod(-X + .8, -X + w - .6, -8.6, -2.6, H, los.pod('d3'), 2, 4.4)
        for sx in (-1, 1):
            for i, (y0, y1) in enumerate(((-36.4, -28.6), (-26.8, -19.6))): [b.parter(*q, y0, y1, z, los.pod('pf', sx, i, j)) for j, q in enumerate(((5.6, 18.6), (20.8, 35.4)) if sx > 0 else ((-18.6, -5.6), (-35.4, -20.8)))]
            [b.cyprys(sx * 36.4, y, z, 6.8, los.pod('cb', sx, y)) for y in range(-14, 34, 6)]; [b.kinkiet(sx * 4.2, y, z, .9, 5.0) for y in (-35, -27.7, -20)]; [b.lezak(sx * 11.8, y, z + .05, 0 if sx < 0 else PI, (BIEL, KORAL, MIOD)[i % 3], los.pod('lz', sx, i), i % 2 == 0) for i, y in enumerate((-8, -5, -2, 1, 4, 7))]; [b.parasol(sx * 13.6, y, z, k) for y, k in ((-6.5, KORAL), (-.5, MIOD), (5.5, MORSKI))]
        [b.drzewo(x, 36.3, z, 5.4, 1.7, los.pod('tt', x)) for x in range(-30, 31, 6)]; [b.osoba(2.4 * (-1) ** i, -36 + 3.2 * i, z + .05, PI / 2 * (-1) ** i, los.pod('g', i), idzie=True) for i in range(6)]; [b.osoba(s * los.pod('gd', s, i).u(13.5, 18.0), -8 + 6.0 * i, z + .05, i * 1.3, los.pod('ge', s, i), idzie=i % 2 == 0) for s in (-1, 1) for i in range(5)]


REZYDENCJE = {
    **{'tn-rw-29x23-d-z%d' % i: (willa_s, dict(odmiana=i), (29.2, 23.2), 'd', (3.8, 3.6), 2, True, (24000, 4200)) for i in (1, 2, 3)},
    **{'tn-rw-49x23-d-z%d' % i: (willa_m, dict(odmiana=i), (49.2, 23.2), 'd', (3.8, 3.6), 3, True, (38000, 6200)) for i in (1, 2, 3)},
    **{'tn-rp-78x78-n-z%d' % i: (palac, dict(odmiana=i), (77.7, 77.7), 'n', (4.1, 4.1), 3, False, (80000, 13000)) for i in (1, 2)},
}
