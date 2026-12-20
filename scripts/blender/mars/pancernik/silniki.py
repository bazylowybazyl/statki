"""Pancernik Marsa. Dwa bloki napędowe, każdy z pionową parą dysz."""

from math import cos, sin, sqrt, tau

from stocznia import (
    belka, box, bryla, cyl, grupa, kratka, panel, plyta,
    sekcje, szczelina, wyciagnij,
)


NAPED = '05 • Napęd'


def _dysza(y, z, nazwa):
    """Otwarty kielich z chłodzonych segmentów i cofnięta komora jonizacyjna."""
    grupa(NAPED, 'Dysza • ' + nazwa, (0, y, z))

    def os(x0, x1, r, mat, r2=None):
        cyl((x0+x1)/2, y, z, r, x1-x0, mat, 48, 'X', .4, r2)

    def wycinek(profil, a, kat, mat, b=.25, n=3):
        # Obrót przekroju (długość, promień) wokół osi X. Każdy listek
        # ma zamknięte boki, można go oddzielić w trybie edycji.
        w = len(profil)
        vs = []
        fs = [tuple(reversed(range(w))), tuple(range(n*w, (n+1)*w))]
        for i in range(n+1):
            t = a + kat*(i/n-.5)
            vs.extend((x, y+r*cos(t), z+r*sin(t)) for x,r in profil)
            for j in range(w):
                if i < n:
                    u, v = i*w+j, i*w+(j+1)%w
                    fs.append((u, v, v+w, u+w))
        bryla(vs, fs, mat, b)

    # Ciemny kołnierz i dwa wąskie metalowe pierścienie po stronie kadłuba.
    # Przy górnej dyszy do skosu pozostaje 63,8 j. Kołnierz musi
    # zwężać się już za pierścieniem, aby nie przebijał płyty pod lampą.
    os(62, 92, 62.5, 'wnetrze', 61)
    os(59, 65, 66, 'stal')
    os(56, 59.5, 64.5, 'tytan')
    os(49, 57, 59, 'grafit')
    os(46, 51, 61.5, 'stal')
    os(43, 48, 57, 'wnetrze')
    os(39, 45, 50.5, 'lod')
    os(36, 42, 42, 'dysza')
    os(29, 37, 18, 'lod', 25)
    os(27, 30, 13, 'dysza')
    for k in range(16):
        a = tau*k/16
        wycinek([(0, 51), (44, 43), (47, 57), (3, 60), (0, 58)],
                a, tau/16, 'wnetrze', .08)
        wycinek([(1, 52), (40, 40), (44, 40), (44, 45), (1, 55)],
                a, .368, 'stal', .19)
        wycinek([(1, 57), (48, 55), (48, 62), (40, 63), (4, 62)],
                a, .352, 'grafit' if k%4 else 'ciemny', .58)
        wycinek([(5, 61), (42, 61), (41, 63.8), (9, 63.8)],
                a, .257, 'stal' if k%4 else 'tytan', .31)
        wycinek([(.1, 51), (3, 50), (3, 59), (.1, 58)],
                a, .379, 'tytan', .15)
        cyl(.75, y+55*cos(a), z+55*sin(a), 1.24, 1.5, 'nikiel', 6, 'X', .14)
        if k%2 == 0:
            belka((34, y+18*cos(a), z+18*sin(a)),
                  (37, y+44*cos(a), z+44*sin(a)), .85, 'tytan', 6)
            wycinek([(54, 60), (65, 60), (65, 68), (59, 68), (54, 65)],
                    a, .2, 'grafit', .35)


def _komora(s, burta):
    grupa(NAPED, 'Korpus komory • ' + burta, (316, s*192, 55))

    def profil(x0, x1, yz, mat, b=.85):
        wyciagnij([(x0, s*y, z) for y,z in yz], [(x1, s*y, z) for y,z in yz], mat, b)

    # Gródź widziana od rufy ma kształt ośmiokąta. Podział na dwie
    # płyty zostawia po zewnętrznej stronie kanał na zawory i orurowanie.
    profil(70, 557, [(122, -70), (145, -90), (221, -90), (260, -46),
                     (260, 121), (218, 192), (139, 192), (122, 175)], 'wnetrze', 2)
    profil(66, 560, [(119, 89), (273, 89), (279, 96), (227, 196),
                     (222, 201), (125, 201), (119, 195)], 'szary', 1.75)
    profil(69, 557, [(119, -73), (137, -99), (229, -99), (269, -47),
                     (269, -30), (119, -30)], 'pancerz', 1.5)
    profil(67, 83, [(121, -67), (144, -88), (223, -88), (259, -39),
                    (259, 118), (218, 189), (138, 189), (121, 171)], 'grafit', .9)
    # Właz rewizyjny na pionowym czole. Pochyła część grodzi ma osobną
    # osłonę z trzema żebrami, zgodną z linią grzbietu przy mostku.
    profil(559, 562, [(132, 168), (187, 168), (187, 195), (132, 195)],
           'grafit', .55)
    profil(561, 565, [(134, 170), (185, 170), (185, 193), (134, 193)],
           'pancerz', .75)
    for y in (141, 177):
        box(565, s*y, 182, 3, 5, 14, 'tytan', .4)
        cyl(566.5, s*y, 185, 1.4, 1.4, 'nikiel', 6, 'X', .16)
    box(565, s*159, 177, 2, 18, 3, 'stal', .25)
    profil(559, 562, [(189, 154), (242, 103), (266, 103),
                      (219, 195), (189, 195)], 'ciemny', .55)
    profil(561, 564, [(192, 155), (242, 106), (261, 106),
                      (217, 192), (192, 192)], 'pancerz', .61)
    profil(563, 565, [(198, 155), (215, 136), (240, 136), (229, 155)],
           'grafit', .46)
    for i in range(3):
        box(565, s*(220-i*2), 140+5*i, 3, 28-i*3, 2.8, 'tytan', .34)
    box(564.5, s*206, 177, 2, 20, 7, 'wnetrze', .35)
    for y in (200, 206, 212):
        box(565.7, s*y, 177, 1.5, 3.2, 3, 'bialy', .19)
    for y, z in ((197,188), (215,188), (243,111), (253,111)):
        cyl(564.5, s*y, z, 1.8, 1.8, 'nikiel', 8, 'X', .15)
    for x in (94, 151, 212, 278, 349, 414, 489, 542):
        box(x, s*260, 30, 14, 15, 126, 'grafit', 1.15, 3)
        for z in (-17, 74):
            box(x, s*269, z, 17, 10, 26, 'pancerz', .75, 2)
            box(x, s*274, z, 11, 3, 16, 'ciemny', .3, 1)
    for z, r, mat in ((4, 4, 'stal'), (18, 5, 'tytan'), (37, 3.2, 'rdza'), (52, 4.2, 'stal')):
        belka((82, s*265, z), (554, s*265, z), r, mat, 10)
        for x in (120, 198, 288, 362, 447, 532):
            cyl(x, s*265, z, r+1.65, 7, 'grafit', 10, 'X')
    for x in (118, 258, 391, 515):
        box(x, s*269, 30, 32, 13, 61, 'ciemny', .9, 4)
        box(x, s*276, 30, 25, 4.5, 46, 'stal', .45, 2)
        for i in range(4):
            box(x, s*279, 15+10*i, 19, 3.8, 5.5, 'tytan', .45)
    # Od środka widoczny jest wąski uskok nad płytą łączącą silniki.
    box(312, s*119, 172, 474, 6, 43, 'ciemny', .75, 2)
    for x, dl in ((114, 65), (231, 153), (364, 99), (483, 125)):
        box(x, s*115, 174, dl, 6, 29, 'pancerz', .75, 2)
        box(x, s*112, 184, dl-6, 4, 5, 'tytan', .35, 1)
    # Krótsze pokrywy od spodu, z ryglami i żebrami chłodnic.
    for x, dl in ((121, 84), (228, 119), (354, 124), (482, 121)):
        box(x, s*182, -99.5, dl, 77, 3, 'grafit', .5, 5)
        box(x, s*182, -101, dl-4, 73, 2, 'szary', .4, 4)
        for j in (-1, 1):
            box(x+j*(dl/2-9), s*182, -102, 5, 31, 2, 'tytan', .3, 1)
    for x in (228, 482):
        box(x, s*182, -102.5, 74, 44, 2, 'szew', .4, 3)
        for i in range(8):
            box(x+8*i-28, s*182, -104, 5, 37, 4, 'ciemny', .48, 1)


def _dach(s, burta):
    grupa(NAPED, 'Płyty grzbietu • ' + burta, (313, s*173, 201))
    # Dwa pasy lakieru na jednym arkuszu. Złamane krawędzie na obu
    # burtach odbijają się symetrycznie względem płaszczyzny kadłuba.
    for x, w in ((121, 37), (169, 8)):
        plyta([(x, s*125), (x+w, s*125), (x+w+18, s*222), (x+18, s*222)],
              200.68, 201.28, 'czerwien', .09)
    for x in (115, 201, 269, 373, 392, 537):
        szczelina((x, s*125, 201), (x, s*222, 201), 1.18, 'stal')
    for x, y, dl in ((90, 133, 24), (94, 212, 28), (294, 135, 24), (330, 204, 67)):
        box(x, s*y, 201.05, dl, 1.9, .7, 'tytan', .12)
    # Długa pokrywa ma dwa narożne uchwyty, przed nią dwie wyższe klapy.
    panel(236, s*172, 201, 64, 86, 'jasny', 2.4, 2)
    panel(290, s*172, 201, 44, 86, 'szary', 2.4, 2)
    for y in (141, 202):
        box(295, s*y, 203.4, 14, 9, .9, 'tytan', .14, 1)
        box(295, s*y, 204, 11, 6.5, .8, 'szary', .13)
    for y in (144, 158, 172):
        box(214, s*y, 203.4, 14, 6, 1, 'pancerz', .22, 1)
        box(215, s*y, 204, 9, 2, .75, 'tytan', .12)
    for y in (151, 174, 197):
        box(363, s*y, 201.8, 5, 15, 2.8, 'tytan', .36, 1)
    for x, dx in ((418, 43), (484, 74)):
        box(x, s*175, 203.6, dx, 83, 7, 'ciemny', .7, 2)
        box(x, s*175, 207, dx-3, 80, 4, 'szary', .65, 2)
    box(484, s*179, 209, 45, 8, 1, 'stal', .24, 1)
    box(484, s*179, 209.5, 39, 5, .75, 'ciemny', .12)
    box(86, s*211, 201.8, 12, 8, 3.2, 'stal', .48, 2)
    box(86, s*211, 203.7, 7, 5, 2, 'bialy', .35, 1)


def _oslona(s, burta):
    grupa(NAPED, 'Pancerz boczny • ' + burta, (314, s*254, 145))
    # Współrzędne na połaci od punktu (227,196) do (279,96) w YZ.
    # Wszystkie łączenia, lampy i uchwyty leżą w tej samej płaszczyźnie.
    czesci = sekcje[-1][-1]
    for x in (115, 184, 258, 334, 365, 443, 530):
        szczelina((x, 0, 0), (x, 112.6, 0), 1.35, 'stal')
    for x, u, w, h in ((149, 58, 60, 75), (224, 57, 62, 77),
                       (300, 52, 52, 67), (403, 59, 61, 58), (475, 59, 75, 58)):
        panel(x, u, 0, w, h, 'pancerz' if x in (149, 403) else 'szary', 3.25, 2.5)
        for j in (-1, 1):
            box(x+j*(w/2-6), u-h/2+8, 3.45, 3.2, 6.2, 1.2, 'tytan', .22)
        box(x, u+h/2-7, 3.43, w*.5, 2, .66, 'ciemny', .13)
    box(96, 59, .25, 10, 15, 3, 'ciemny', .5, 2)
    box(96, 59, 2, 6, 9, 2.5, 'led', .45, 1)
    kratka(345, 72, 0, 23, 40, 4)
    for x in (80, 280, 399, 520):
        box(x, 101, 0, 13, 3, 1.4, 'tytan', .25)
    d = sqrt(52**2 + 100**2)
    for i, (vs, fs, mat, b) in enumerate(czesci):
        czesci[i] = [(x, s*(227 + (52*u+100*h)/d), 196 + (52*h-100*u)/d)
                     for x,u,h in vs], fs, mat, b


def zbuduj():
    for s, burta in ((1, 'L'), (-1, 'P')):
        _komora(s, burta)
        _dach(s, burta)
        _oslona(s, burta)
        _dysza(s*192, 125, burta + ' górna')
        _dysza(s*192, -15, burta + ' dolna')
