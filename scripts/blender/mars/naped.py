"""Dwie gondole główne, ich wspólny łącznik i pancerz rufowy."""

from math import cos, sin, tau

from stocznia import belka, box, bryla, cyl, grupa, kratka, luk, panel, plyta, prostokat, szczelina, sekcje, wyciagnij
from profil import profiluj


KOLEKCJA = 'Napęd główny'
GRZBIET = 147
OS_DYSZY = -5


def obrys_dyszy(x, y, z, szer, wys, rog, n):
    """Przekrój w płaszczyźnie YZ. Cztery proste boki i ćwiartki okręgu na narożach."""
    punkty = []
    for i, (sy, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(n+1):
            a = (i + j/n)*tau/4
            punkty.append((x, y + sy*(szer-rog) + rog*cos(a), z + sz*(wys-rog) + rog*sin(a)))
    return punkty


def ramka_dyszy(y, z, profil, n):
    """Zamknięty płaszcz. Profil biegnie po obudowie i wraca wewnątrz dyszy."""
    vs = [v for x, sy, sz, rog in profil for v in obrys_dyszy(x, y, z, sy, sz, rog, n)]
    fs = []
    w = 4*(n+1)
    for i in range(len(profil)):
        a, b = i*w, (i+1)*w % len(vs)
        for j in range(w):
            k = (j+1) % w
            fs.append((a+j, a+k, b+k, b+j))
    return vs, fs


def _skos(x, y):
    # Płaski wierzch na 105, potem połać pod kątem 34°.
    return 83 - .67 * max(0, abs(y) - GRZBIET)


def _przesun(czesci, przyrost, od=0):
    for i in range(od, len(czesci)):
        vs, fs, m, b = czesci[i]
        czesci[i] = [(x, y, z + przyrost) for x, y, z in vs], fs, m, b


def _obramowanie(s, burta):
    """Głęboka wnęka z oprawą wokół kołnierza i pancerzem pod wylotem."""
    grupa(KOLEKCJA, 'Grodź silnika • ' + burta, (289, 164*s, OS_DYSZY))

    def przekroj(x0, x1, yz, mat, b):
        n = len(yz)
        vs = [(x, y*s, z) for x in (x0, x1) for y, z in yz]
        fs = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
        fs.extend((i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n))
        bryla(vs, fs, mat, b)

    przekroj(289, 320, [(94, -83), (215, -83), (232, -64), (232, 34),
                         (151, 92), (94, 92)], 'wnetrze', 1.5)
    przekroj(263, 305, [(99, -78), (116, -78), (116, 55),
                         (129, 83), (129, 93), (99, 93)], 'grafit', 1)
    przekroj(252, 298, [(105, -88), (207, -88), (215, -70), (197, -62),
                         (181, -77), (147, -77), (121, -62), (105, -68)], 'grafit', 1.35)
    przekroj(276, 318, [(213, -50), (226, -46), (226, 31), (208, 43),
                         (208, 38), (218, 16), (218, -18)], 'stal', .7)
    # Boczne prowadnice flanszy zostawiają miejsce na proste ścianki silnika.
    for y in (119, 209):
        box(289, s*y, OS_DYSZY, 19, 9, 96, 'stal', .7, 2)
        for z in (-36, -12, 12, 36):
            box(280, s*y, OS_DYSZY+z, 6, 11, 12, 'tytan', .5, 1)
    for y in (119, 204):
        box(254, s*y, -71, 9, 12, 12, 'tytan', .7, 2)
    for z in (-85, -80):
        box(251, s*164, z, 3.5, 65, 2.8, 'stal', .35)
    for y in (129, 141):
        box(277, s*y, 70, 38, 7, 16, 'grafit', .6, 2)
    box(280, s*134, 80, 43, 51, 17, 'ciemny', 1, 4)
    box(258, s*136, 81, 5, 38, 8, 'stal', .6, 1)
    for y in (131, 136, 141):
        box(255, s*y, 81, 2, 2.7, 2, 'bialy', .2)


def _dysza(y, z, burta):
    """Wysoki wylot o prostych bokach. Szerokość 56, wysokość 148, promień naroży 10."""
    grupa(KOLEKCJA, 'Dysza • ' + burta, (212, y, z))

    def ramka(profil, mat, faza=.15):
        bryla(*ramka_dyszy(y, z, profil, 6), mat, faza)

    def blok(x0, x1, szer, wys, rog, mat):
        wyciagnij(obrys_dyszy(x0, y, z, szer, wys, rog, 6),
                  obrys_dyszy(x1, y, z, szer, wys, rog, 6), mat, .25)

    def opaska(x0, x1, szer, wys, rog, grubosc, mat):
        a = (szer, wys, rog)
        b = (szer-grubosc, wys-grubosc, rog-grubosc)
        ramka([(x0, *a), (x1, *a), (x1, *b), (x0, *b)], mat, .09)

    # Korpus pod skośnym pancerzem, z kołnierzem wpuszczonym w grodź.
    blok(255, 311, 39, 57, 14, 'grafit')
    blok(276, 288, 44, 60, 17, 'stal')
    blok(267, 271, 41, 58, 15, 'tytan')
    blok(256, 260, 41, 59, 15, 'nikiel')
    ramka([(212, 34, 80, 16), (222, 36, 79, 17), (256, 39, 56, 15),
           (259, 25, 50, 9), (228, 25, 65, 9), (211, 28, 74, 10)], 'wnetrze')
    ramka([(211, 28, 74, 10), (211, 34, 80, 16), (213, 36, 82, 18),
           (217, 36, 82, 18), (219, 33, 79, 15), (216, 27, 72, 10)], 'tytan', .3)
    opaska(213, 216, 28, 74, 10, 1.8, 'lod')
    opaska(219, 222, 27, 71, 10, 2.2, 'stal')

    # Tarcza i ramki plazmy przed pierwszą wręgą. Żar w pionowej szczelinie między szynami.
    blok(229, 257, 32, 67, 13, 'szew')
    opaska(226, 230, 24, 64, 9, 2, 'lod')
    opaska(225, 230, 19, 58, 8, 4, 'dysza')
    opaska(223, 230, 13, 53, 6, 2, 'nikiel')
    blok(225, 230, 7, 48, 4, 'dysza')
    for s in (-1, 1):
        for v in (-57, -34, -11.5, 11.5, 34, 57):
            # Okucia na bokach wylotu oraz rygle, które spinają pancerz z komorą.
            box(214, y+s*32, z+v, 6, 7, 19, 'grafit', .35, 1)
            cyl(210.9, y+s*32, z+v, 1.05, 1, 'nikiel', 6, 'X', .09)
            if abs(v) > 50:
                continue
            box(233, y+s*36, z+v, 34, 7, 16, 'stal', .5, 2)
            box(232, y+s*39, z+v, 23, 3, 10, 'ciemny', .4, 1)
        for v in (-44, -22, 0, 22, 44):
            box(222, y+s*20, z+v, 10, 16, 1.6, 'grafit', .2)
        for u in (-12, 0, 12):
            box(213, y+u, z+s*77, 4.5, 9, 3, 'stal', .25)
        box(224, y, z+s*61, 8, 3, 14, 'grafit', .2)


def _malowanie(wielobok, znak, z0, z1):
    """Przytnij oba skośne pasy do obrysu osłony w planie."""
    def cięcie(obrys, granica, kierunek):
        def strona(p):
            return (p[0] - .29*(p[1]-164) - granica) * kierunek

        wynik = []
        for p, q in zip(obrys, obrys[1:] + obrys[:1]):
            a, b = strona(p), strona(q)
            if a >= 0:
                wynik.append(p)
            if a*b < 0:
                t = a/(a-b)
                wynik.append((p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t))
        return wynik

    for x, w in [(285, 43), (341, 9)]:
        odcinek = cięcie(cięcie(wielobok, x, 1), x+w, -1)
        plyta([(u, znak*v) for u, v in odcinek], z0, z1, 'czerwien', .07)


def _dno_gondoli(s, czesci, poczatek):
    """Wyprofiluj denny pancerz razem z malowaniem i wyposażeniem."""
    # Dwie rampy podłużne prowadzą do wypłaszczenia pod komorą główną.
    # Boczne skosy schodzą jeszcze o 10 jednostek do osłony kolektora.
    def spad(x, y):
        xz = min((x-261)/145, 1, (608-x)/100)
        yz = min((abs(y)-99)/33, 1, (238-abs(y))/46)
        return -26*max(0, xz) - 10*max(0, yz)

    ciecia = [((x, 0, 0), (1, 0, 0), x, x) for x in (261, 406, 508, 608)]
    ciecia.extend(((0, s*y, 0), (0, s, 0), 0, 800) for y in (99, 132, 192, 238))
    for i in range(poczatek, len(czesci)):
        vs, fs, m, b = profiluj(czesci[i], profil=spad, ciecia=ciecia)
        if i == poczatek:
            # Górne lico nadal wchodzi pod burtę. Grubość korpusu wzrasta
            # bez odsuwania całej osłony od dolnych rygli.
            # Wnęka pod dolnym łukiem dyszy do pierwszego załamania płyty.
            vs = [(x, y, (-111 if x <= 261 else -102) if z-spad(x, y) > -110 else z) for x, y, z in vs]
        czesci[i] = vs, fs, m, b


def _kolektor(s):
    """Dolny blok chłodzenia silnika między krawędzią pasa a stępką."""
    # Te elementy podlegają temu samemu profilowaniu co pasy i włazy.
    for y in (112, 221):
        box(458, s*y, -128, 154, 11, 3.8, 'grafit', .45, 3)
        for x, w in ((411, 48), (473, 64), (521, 19)):
            box(x, s*y, -130, w, 7.5, 2.4, 'tytan', .35, 1.8)
    for x in (398, 452, 501):
        box(x, s*218, -130, 9, 22, 6, 'pancerz', .5, 2)
        box(x, s*218, -133, 5, 15, 1.6, 'szary', .3, 1)
    # Osobne, łamane obudowy wymiennika i zaworu. Ich czarne ramki
    # wchodzą w istniejące blachy rewizyjne od dołu.
    box(418, s*165, -130.4, 45, 48, 4, 'tytan', .55, 6)
    box(418, s*165, -132.4, 40, 43, 2, 'szew', .4, 4)
    for x in (403, 409, 415, 421, 427, 433):
        box(x, s*165, -133.6, 3.9, 35, 4.1, 'ciemny', .58, 1.2)
    for r, z, h, m in ((25, -130, 3.5, 'grafit'), (22, -132, 3.3, 'tytan'),
                        (18, -134, 2.7, 'wnetrze'), (13, -135, 3, 'pancerz')):
        cyl(482, s*164, z, r, h, m, 12, b=.45)
    box(482, s*164, -136.5, 21, 4.2, 1.7, 'stal', .3, 1)
    for k in range(6):
        a = tau*k/6
        cyl(482+20*cos(a), s*(164+20*sin(a)), -133.8, 1.7, 1.65, 'nikiel', 6, b=.22)
    box(483, s*199, -130, 34, 7, 3, 'wnetrze', .4, 2)
    for x in range(471, 496, 6):
        box(x, s*199, -131.7, 3.2, 2.9, 1.5, 'led', .18)


def _gondola(s, burta):
    grupa(KOLEKCJA, 'Komora • ' + burta, (448, s*164, -12))
    ciecia = [((0, s*GRZBIET, 0), (0, s, 0), 0, 800)]
    czesci = sekcje[-1][-1]

    def pl(obrys, z0, z1, mat, b=.7):
        plyta([(x, s*y) for x, y in obrys], z0, z1, mat, b)

    korpus = [(300, 103), (314, 87), (508, 87), (562, 99), (639, 122),
              (639, 224), (588, 253), (445, 253), (411, 233), (325, 233), (300, 207)]
    pl(korpus, -112, 11, 'wnetrze', 3)
    # Górne krawędzie komory podpierają obie połacie, dno nie zmienia wysokości.
    vs, fs, m, b = profiluj(czesci[0], rdzen=False, profil=_skos, ciecia=ciecia)
    czesci[0] = [(x, y, -88 if z < 0 else z) for x, y, z in vs], fs, m, b
    # Wylot między przedłużeniami poszycia. Boczna ścianka osłania tylko dół komory.
    bok = [(260, 196), (305, 212), (325, 219), (449, 219), (448, 242),
           (321, 242), (303, 231), (260, 212)]
    pl(bok, -105, -55, 'ciemny', 1.5)
    pl([(298, 206), (347, 210), (375, 221), (374, 237), (325, 237), (298, 220)],
       -76, 15, 'grafit', 1.1)
    for x, szer in [(343, 23), (363, 15)]:
        box(x, s*239, -41, szer, 8, 101, 'pancerz', 1, 2)
    box(393, s*235, -52, 69, 8, 67, 'szew', 1)
    for k in range(5):
        box(396, s*241, -70+k*9, 58, 8, 4.5, 'stal' if k%2 else 'tytan', .5)
    for x in [370, 423]:
        box(x, s*245, -52, 3, 4, 45, 'grafit', .45)
    for x in (318, 321, 337, 341, 345):
        box(x, s*245, -30, 1.65, 6, 6, 'bialy' if x > 330 else 'nikiel', .2)
    box(327, s*235, -30, 47, 19, 11, 'ciemny', .5, 2)
    box(292, s*227, -83, 24, 8, 24, 'grafit', .6, 3, s*.24)
    box(292, s*231, -83, 18, 3, 18, 'pancerz', .5, 1, s*.24)
    box(292, s*233, -82, 11, 1, 2, 'stal', .25, 0, s*.24)
    for x in (461, 504, 547, 590):
        box(x, s*251, -56, 40, 13, 119, 'grafit', .8, 4)
        for z in (-93, -20):
            box(x, s*258, z, 32, 5, 33, 'ciemny', 1, 2)
        for z in (-65, -58, -51):
            box(x, s*259, z, 37, 5, 4, 'stal', .3)

    # Pancerz denny i rygle przy krawędzi dyszy.
    poczatek_dna = len(czesci)
    denny = [(236, 107), (261, 91), (536, 91), (636, 118), (636, 219),
             (595, 256), (453, 256), (424, 244), (322, 244), (305, 234), (236, 211)]
    pl(denny, -123, -102, 'ciemny', 1.6)
    pl(denny, -127, -123, 'pancerz', .7)
    _malowanie(denny, s, -127.3, -126.8)
    for x, y, w, h in [(255, 163, 37, 85), (411, 154, 69, 93), (483, 162, 68, 109),
                        (563, 173, 86, 128)]:
        box(x, s*y, -127.5, w, h, 2, 'grafit', .4, 6)
        box(x, s*y, -128.4, w-3, h-3, 2, 'szary', .4, 5)
    for x in range(537, 590, 6):
        box(x, s*172, -129.5, 3, 76, 1, 'stal', .2)
    for x in [394, 408, 422]:
        box(x, s*131, -129.4, 9, 8, 1.2, 'tytan', .18, 1)
        box(x, s*131, -130, 6, 4, .45, 'grafit', .1)
    _kolektor(s)
    _dno_gondoli(s, czesci, poczatek_dna)

    # Burty i pancerz denny zachowują oś kadłuba. Pod połacią biegnie belka.
    box(376, s*235, 8, 118, 11, 19, 'grafit', .9, 3)
    box(383, s*240, 7, 86, 5, 5, 'tytan', .45, 1)
    for x in (346, 380, 414):
        box(x, s*244, 5, 10, 4, 17, 'pancerz', .55, 1.5)
    _przesun(czesci, 24, od=1)

    grupa(KOLEKCJA, 'Pancerz skośny • ' + burta, (424, s*164, 85))
    obrys = [(215, 111), (222, 97), (251, 97), (261, 84), (501, 84),
             (643, 130), (643, 218), (607, 263), (451, 263), (431, 246),
             (329, 246), (313, 231), (215, 217)]
    pl(obrys, 7, 17, 'ciemny', 1.6)
    pl(obrys, 17, 22, 'szary', 1.1)
    if s > 0:
        _malowanie(obrys, s, 21.82, 22.26)
    else:
        # Na prawej gondoli zostaje szary pancerz z listwami ochronnymi.
        panel(301, s*186, 22, 38, 67, 'szary', .85, 2)
        box(305, s*162, 22.93, 21, 2, .4, 'tytan', .05)
        for i in range(3):
            box(290+5*i, s*210, 22.9, 3, 5, .45, 'jasny', .08, .3)
        box(309, s*127, 22.14, 44, 1.8, .48, 'pancerz', .1)
        box(324, s*132, 22.16, 16, 1.2, .46, 'jasny', .07)
    # Krótkie kreski kalibracyjne, otarcia metalu i oznaczenia serwisowe.
    for x, y, w in [(240, 104, 13), (235, 211, 23), (230, 158, 16),
                    (399, 239, 17), (461, 254, 21), (565, 253, 47)]:
        box(x, s*y, 22.09, w, 1.5, .35, 'pancerz', .04)
        box(x-w*.25, s*(y-2.6), 22.08, .47*w, .66, .32, 'jasny', .03)
    for x, y in [(232, 179), (377, 222), (439, 138), (510, 243)]:
        box(x-1, s*y, 22.14, 16, 2.2, .38, 'ciemny', .06)
        for i, h in enumerate((2.3, 2.3, 3.8, 1.9, 2.7)):
            box(x-6+3*i, s*(y+4), 22.12, 1.85, h, .39, 'jasny', .08)
    for x, y, w, a in [(223, 138, 12, 1.54), (224, 142, 7, 1.47),
                       (371, 130, 9, .18), (378, 132, 4, .11), (425, 218, 8, .46)]:
        box(x, s*y, 22.13, w, .77, .39, 'srebro', .05, .27, s*a)
    # Przetłoczenia blach i podział poszycia dopasowany do włazów.
    for ciag in [
        [(250, 98), (250, 217)], [(216, 152), (250, 152)],
        [(265, 86), (265, 101), (277, 101), (277, 225)],
        [(322, 87), (322, 140), (356, 140), (356, 245)],
        [(362, 85), (362, 124), (412, 124), (412, 245)],
        [(412, 204), (466, 204), (475, 215), (533, 215), (533, 262)],
        [(466, 85), (466, 135), (490, 135), (490, 204)],
        [(523, 94), (523, 138), (593, 138), (593, 115)],
        [(636, 160), (611, 160), (611, 225), (631, 225)],
    ]:
        for (x, y), (u, v) in zip(ciag, ciag[1:]):
            szczelina((x, s*y, 22.25), (u, s*v, 22.25), 1.08, 'stal')
    luk(394, s*105, 22, 61, 31, 'szary')
    panel(447, s*175, 22, 64, 54, 'szary', .9, 1)
    panel(560, s*185, 22, 82, 102, 'pancerz', 1, 8)
    panel(560, s*186, 23, 75, 96, 'szary', .85, 6)
    for x in [529, 590]:
        for y in [151, 221]:
            cyl(x, s*y, 24, 1.65, .9, 'tytan', 8, b=.12)
    box(560, s*147, 24, 46, 9, 2.8, 'jasny', .5, 2)
    box(555, s*228, 24.3, 39, 7, 1.6, 'ciemny', .22, 1)
    for x in [544, 548, 552, 560]:
        box(x, s*228, 25, 2, 4, 1.2, 'bialy', .15)
    box(497, s*171, 22.2, 36, 34, 1.9, 'tytan', .55, 2)
    box(497, s*171, 23.2, 32, 29, 1.1, 'szew', .35, 1)
    for x in [487, 497, 507]:
        box(x, s*171, 24, 7, 21, 2.3, 'stal', .25, 1)
        cyl(x, s*171, 25.2, 3, 1.3, 'nikiel', 10, b=.25)
    # Wąska listwa ochronna na osi płaszcza i małe punkty mocowań.
    box(368, s*169, 23, 74, 6, 3.3, 'stal', .55, 2)
    box(372, s*169, 24.5, 61, 4, 1.9, 'tytan', .3, 1)
    for x in [226, 270, 317, 349, 405, 452, 497]:
        for y in [114, 211]:
            cyl(x, s*y, 22.37, 1.45, .8, 'tytan', 8, b=.12)
    for x in [585, 595, 605]:
        box(x, s*262, 11, 7, 8, 19, 'tytan', .6, 2)
        box(x, s*265, 11, 3, 4, 15, 'grafit', .35, 1)
    for x, w in [(302, 81), (366, 37), (438, 83), (492, 17)]:
        box(x, s*145, 22.65, w, 2.5, 1.55, 'tytan', .3, .7)
    for x, y, w in [(381, 195, 43), (448, 231, 27), (621, 187, 14)]:
        panel(x, s*y, 22, w, 33, 'pancerz', 1.2, 2)
        for i in (-6, 0, 6):
            box(x, s*(y+i), 23.3, w-7, 2, .8, 'ciemny', .15)

    # Lejek dyszy wystaje poza tylną krawędź kapy. Zawiasy, podziały
    # i malowanie podążają za skosem, a dysza zachowuje pionowe boki.
    kapa = sekcje[-1][-1]
    for i, czesc in enumerate(kapa):
        vs, fs, m, b = profiluj(czesc, rdzen=False, profil=_skos, ciecia=ciecia)
        kapa[i] = [(x+max(0, 370-x)*.2, y, z) for x, y, z in vs], fs, m, b


def _dno_lacznika():
    """Odlew pod łącznikiem, z mechanizmem ryglującym między dwiema osłonami."""
    grupa(KOLEKCJA, 'Łącznik rufowy • dno', (459, 0, -122))

    def obrys(x, dl, szer, skos):
        return prostokat(x, 0, dl, szer, skos)

    # Górna krawędź wiąże sześć płyt dennych, węższy koniec łączy się
    # z początkiem stępki. Uskok zostawia ciemną szczelinę pod osłoną.
    plyta(obrys(461, 197, 122, 23), -121, -96, 'pancerz', 1.55,
          obrys(451, 230, 160, 31))
    plyta(obrys(466, 173, 107, 22), -135, -119, 'wnetrze', 1.3,
          obrys(461, 188, 118, 22))
    plyta(obrys(465, 152, 88, 16), -143, -130, 'szary', 1.2,
          obrys(464, 183, 109, 20))
    # Dwa przewody wzdłuż kanału przechodzą pod rozdzielnymi ryglami.
    box(465, 0, -143.3, 137, 27, 4, 'grafit', .65, 6)
    for s in (-1, 1):
        belka((401, s*6, -146), (528, s*6, -146), 2.8, 'tytan' if s > 0 else 'stal')
        for x in (407, 421, 448, 487, 515, 526):
            cyl(x, s*6, -146, 3.7, 4.6, 'stal' if s > 0 else 'nikiel', 10, 'X', .3)
        for x, dl in ((427, 51), (489, 66)):
            box(x, s*28, -143.8, dl, 26, 3.5, 'ciemny', .42, 4)
            box(x, s*28, -145.5, dl-4, 22, 2.8, 'pancerz', .35, 3)
            for dx in (-1, 1):
                box(x+dx*(dl/2-7), s*28, -146.9, 4.1, 13, 1.55, 'tytan', .28, .95)
        for x in (402, 464, 522):
            box(x, s*63, -118, 32, 13, 16, 'grafit', 1, 4)
            box(x, s*65, -125.6, 26, 10, 4.6, 'tytan', .57, 2.5)
        for x in (417, 436, 455, 474, 493, 512):
            box(x, s*52, -127.3, 8, 12, 8, 'stal', .55, 1.5)
    for x in (404, 462, 521):
        box(x, 0, -146.1, 12, 32, 7, 'pancerz', .75, 2.3)
        box(x, 0, -149.3, 8, 20, 2, 'jasny', .37, 1.6)


def _lacznik():
    grupa(KOLEKCJA, 'Łącznik rufowy', (430, 0, -9))
    box(440, 0, -37, 273, 199, 158, 'grafit', 2, 14)
    box(333, 0, -31, 66, 180, 170, 'ciemny', 1.6, 8)
    box(450, 0, -111, 254, 172, 20, 'pancerz', 1.5, 8)
    for z in (4, 33):
        box(299, 0, z, 9, 163, 26, 'pancerz', 1.5, 4)
        for y in (-48, 0, 48):
            box(294, y, z, 4, 43, 16, 'ciemny', .55, 1)
            box(292, y, z, 2, 35, 10, 'szary', .38, 1)
    for s in (-1, 1):
        # Kraty wywiewu i klapy rufowe pomiędzy komorami silników.
        box(300, s*42, -50, 9, 73, 78, 'stal', 1.6)
        box(295, s*42, -50, 4, 65, 72, 'szew', .6)
        for z in range(-79, -16, 8):
            box(293, s*42, z, 6, 58, 4.7, 'tytan', .48)
        for y in (16, 69):
            box(291, s*y, -50, 4, 4.7, 76, 'pancerz', .4)
        box(295, s*37, -96, 15, 32, 7, 'wnetrze', .5)
        for y in (26, 30, 34, 38):
            box(287, s*y, -96, 2, 2, 4, 'led', .14)
        czesci = sekcje[-1][-1]
        poklad = len(czesci)
        panel(329, s*42, 6, 51, 75, 'pancerz', 1.4, 5)
        panel(330, s*42, 7.4, 27, 47, 'szary', 1.4, 2)
        # Dwa bloki rewizyjne i przewody wychodzące spod mostka.
        box(411, s*42, -1, 98, 79, 24, 'ciemny', .8, 3)
        luk(409, s*47, 11, 78, 42, 'pancerz')
        kratka(408, s*13, 11, 66, 11, 10)
        box(516, s*45, -4, 115, 80, 8, 'wnetrze', .7)
        for k, y in enumerate((16, 30, 54, 68, 76)):
            r = (4, 3.5, 4, 2.5, 2)[k]
            mat = ('tytan', 'stal', 'nikiel', 'stal', 'rdza')[k]
            belka((456, s*y, 5), (581, s*y, 5), r, mat, 10)
            for x in [472, 496, 540, 557]:
                cyl(x, s*y, 5, r+1.6, 5, 'tytan' if k%2 else 'stal', 10, 'X')
        box(486, s*42, 3, 39, 21, 12, 'stal', .8, 3)
        box(486, s*42, 11, 24, 17, 7, 'tytan', .65, 2)
        cyl(486, s*42, 15, 6.3, 3, 'stal', 10)
        for x in (462, 508):
            box(x, s*46, 7.5, 5, 75, 9, 'pancerz', .45)
        # Podłużnice i druga warstwa przewodów we wnęce pod klinem mostka.
        for y, start, koniec in ((8, 456, 571), (82, 496, 637)):
            box((start+koniec)/2, s*y, 9.5, koniec-start, 3.4, 21,
                'stal', .45, 1.1)
            box((start+koniec)/2, s*y, 20.25, koniec-start+2, 6, 2,
                'tytan', .36, 1)
        for x in (505, 554, 586, 613):
            box(x, s*53, 8, 6, 60, 18, 'grafit', .55, 1.3)
            box(x, s*53, 17, 7, 64, 4, 'pancerz', .4)
        for y, r, mat, koniec in ((18, 2.5, 'nikiel', 572), (27, 1.6, 'rdza', 579),
                                  (47, 2, 'tytan', 609), (59, 2.8, 'nikiel', 622),
                                  (69, 1.7, 'stal', 634)):
            belka((504, s*y, 20), (koniec, s*y, 20), r, mat)
            for x in (508, 535, 553, koniec-5):
                cyl(x, s*y, 20, r+1.35, 4, 'tytan' if mat == 'stal' else 'stal', 10, 'X')
            belka((koniec, s*y, 20), (koniec+7, s*y, -2), r, mat)
        for x in (532, 575):
            box(x, s*38, 12, 21, 10, 26, 'pancerz', .8, 2)
            for i in (-6, 0, 6):
                box(x+i, s*38, 25.5, 3.4, 7, 2.3, 'tytan', .2)
        for y in (71, 76):
            belka((558, s*y, 11), (587, s*(y+13), 11), 2, 'nikiel')
            belka((587, s*(y+13), 11), (639, s*(y+13), 11), 2, 'nikiel')
            cyl(636, s*(y+13), 6, 3, 14, 'stal', 10)
        _przesun(czesci, 48, od=poklad)
        for x in (356, 434, 512):
            box(x, s*43, -122, 74, 80, 5, 'ciemny', .7, 5)
            box(x, s*43, -125, 62, 62, 2, 'pancerz', .4, 3)
    _przesun(sekcje[-1][-1], 24)


def zbuduj():
    _lacznik()
    _dno_lacznika()
    for s, burta in ((1, 'L'), (-1, 'P')):
        _gondola(s, burta)
        _obramowanie(s, burta)
        _dysza(s*164, OS_DYSZY, burta)
