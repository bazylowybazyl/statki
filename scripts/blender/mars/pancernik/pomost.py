"""Niski mostek pancernika. Podwieszona sterówka z parą pomostów obserwacyjnych."""

from stocznia import (belka, box, cyl, grupa, kratka, panel, plyta, prostokat,
                      wyciagnij)


KOLEKCJA = '03 • Mostek'


def _obrys(polowa):
    return [(x, -y) for x, y in polowa] + list(reversed(polowa))


def _bok(s, y0, y1, obrys, kolor, faza=.7):
    """Wyciągnięcie wzdłuż osi poprzecznej ze szkicu w płaszczyźnie XZ."""
    wyciagnij([(x, s*y0, z) for x, z in obrys],
              [(x, s*y1, z) for x, z in obrys], kolor, faza)


def _podstawa():
    grupa(KOLEKCJA, 'Cokół • pancerz i poprzecznice', (764, 0, 167))
    stopa = _obrys([(580, 72), (645, 129), (835, 129), (965, 54)])
    dol = _obrys([(588, 69), (648, 124), (833, 124), (961, 51)])
    gora = _obrys([(634, 56), (672, 86), (808, 86), (878, 51)])
    plyta(stopa, 163, 173, 'grafit', 1.4)
    plyta(dol, 171, 230, 'pancerz', 1.2, gora)
    plyta([(x*.98+15,y*.98) for x,y in gora], 228, 234, 'ciemny', .74)
    plyta(_obrys([(638, 52), (674, 81), (806, 81), (873, 48)]),
          233, 237, 'szary', .68)
    # Na pochyłej ścianie czołowej właz między dwiema prowadnicami.
    def czolo(a, b, y0, y1, h, kolor, boki=.35):
        xz = [(961-83*u+przes, 171+59*u)
              for u, przes in ((a, -.7), (b, -.7), (b, h), (a, h))]
        _bok(1, y0, y1, xz, kolor, boki)

    czolo(.04, .94, -46, 46, 1.45, 'stal')
    czolo(.09, .76, -36, 36, 3.2, 'szary')
    czolo(.79, .93, -36, 36, 3.1, 'jasny')
    for s in (-1, 1):
        czolo(.05, .96, s*39, s*47, 5, 'tytan')
        czolo(.15, .20, s*24, s*31, 4.4, 'nikiel', .19)
        czolo(.69, .72, s*24, s*30, 4.4, 'nikiel', .18)
        # Wsporniki wystają poza obrys dolnego odlewu. Ciemna listwa
        # biegnie pod skośną okładziną, która zwęża się ku górze.
        stopka = [(611, 88), (653, 144), (809, 144), (871, 100),
                  (854, 70), (628, 70)]
        korona = [(647, 63), (672, 105), (795, 105), (834, 85),
                  (814, 60), (663, 58)]
        plyta([(x, s*y) for x, y in stopka], 166, 221, 'ciemny', 1.1,
              [(x, s*y) for x, y in korona])
        def policzek(xz, wys, kolor):
            def rzad(h):
                return [(x, s*(144-(z-166)*39/55+h), z) for x, z in xz]
            wyciagnij(rzad(-.9), rzad(wys), kolor, .49)

        policzek([(656, 171), (806, 171), (796, 214), (672, 214)], 1.8, 'grafit')
        policzek([(705, 174), (802, 174), (795, 207), (782, 212), (705, 212)],
                 4.4, 'pancerz')
        policzek([(660, 174), (701, 174), (701, 212), (674, 212)], 3.1, 'stal')
        for x in (677, 686, 695):
            policzek([(x-2, 184), (x+2, 184), (x+2, 201), (x-2, 201)], 5.2, 'tytan')
        policzek([(715, 178), (747, 178), (747, 181), (715, 181)], 5, 'czerwien')
        # Ramiona nośne pod rozpiętym pomostem. Pomiędzy nimi widać szyb.
        _bok(s, 35, 62, [(666, 232), (699, 232), (730, 266), (701, 266)], 'tytan')
        _bok(s, 39, 61, [(779, 232), (841, 232), (808, 267), (765, 267)], 'pancerz')
        _bok(s, 60, 64, [(787, 237), (827, 237), (805, 261), (775, 261)], 'ciemny')
        belka((723, s*50, 233), (742, s*50, 264), 3.6, 'stal', 14)
    box(740, 0, 249, 114, 81, 33, 'grafit', 1.1, 11)
    box(740, 0, 252, 117, 84, 5, 'wnetrze', .5, 12)


def _sterowka():
    grupa(KOLEKCJA, 'Sterówka • pas szyb i okap', (764, 0, 259))
    # Szyby są cofnięte pod wystający wizjer. Po obu stronach pasa okien
    # światło łapie wąska, odsłonięta krawędź metalu.
    plyta(prostokat(758, 0, 144, 122, 18), 258, 275, 'szary', 1.2,
          prostokat(764, 0, 160, 143, 17))
    box(764, 0, 274.8, 159, 142, 2.8, 'tytan', .4, 17)
    box(764, 0, 282, 151, 133, 14.5, 'szklo', .46, 14)
    box(764, 0, 289.5, 160, 145, 3.8, 'grafit', .55, 17)
    plyta(prostokat(764, 0, 161, 146, 17), 290.5, 301.4, 'jasny', .7,
          prostokat(762, 0, 148, 135, 14))
    box(762, 0, 301.5, 145, 132, 2.8, 'tytan', .44, 13)
    for j in range(-4, 5):
        y = 12.5*j
        box(839.5, y, 282, 1.8, 1.7 if j else 3.2, 13.2, 'stal', .19)
        if j in (-3, -1, 2):
            box(839.6, y+5, 278.5, .5, 3.1, .6, 'lod', .08)
    for s in (-1, 1):
        for x in (705, 718, 731, 744, 758, 776, 794, 810, 825):
            box(x, s*66.5, 282, 1.6, 1.9, 13.4, 'stal', .2)
        box(724, s*67.3, 282.4, 42, 3, 11.6, 'ciemny', .34)
        box(724, s*68.7, 282.5, 39, 1.3, 4, 'szew', .21)
        box(724, s*69.3, 282.5, 34, .54, 1.25, 'bialy', .1)
        box(696, s*66.5, 282, 14, 4, 13.6, 'pancerz', .5, 1)
        box(843.2, s*38, 272.8, 2, 17, 1.1, 'nikiel', .14)
    # Osobne płyty dachu i zagłębione gniazda zawiasów.
    panel(737, 0, 302.9, 78, 118, 'szary', 1.3, 6)
    panel(802, 0, 302.9, 48, 113, 'jasny', 1.3, 5)
    panel(803, -7, 304.2, 28, 64, 'pancerz', .83, 4)
    for y in (-30, 15):
        box(801, y, 305.2, 12, 4, 1.2, 'stal', .17, .7)
        cyl(799, y, 305.8, 1.25, .75, 'nikiel', 8, b=.1)
    kratka(804, 39, 304.2, 26, 13, 6)
    for s in (-1, 1):
        # Narożne peryskopy w oprawach klinowych.
        x = 746 if s < 0 else 735
        box(x, s*42, 305.4, 22, 14, 3.7, 'grafit', .36, 2)
        _bok(s, 36, 48, [(x-9, 306), (x+9, 306), (x+5, 317), (x-3, 317)], 'pancerz')
        box(x+5.4, s*42, 314, 3, 10, 4, 'szklo', .2)
        box(x+1.5, s*42, 317, 10, 13, 2, 'jasny', .4, 1)
    for x, y, dl in ((720, -55, 7), (730, -55, 3), (811, 53, 5), (787, 51, 2.2)):
        box(x, y, 304.22, dl, .7, .18, 'nikiel', .04, a=.07)


def _skrzydlo(s, burta):
    grupa(KOLEKCJA, 'Skrzydło obserwacyjne ' + burta, (693, s*63, 275))
    # Ukos i zastrzał pod platformą zostawiają prześwit nad pancerzem.
    box(691, s*87, 275, 29, 66, 9, 'grafit', .84, 4)
    box(692, s*106, 278, 51, 48, 12, 'szary', .75, 4)
    box(692, s*106, 284, 47, 45, 2.1, 'tytan', .32, 3)
    panel(691, s*106, 285, 41, 38, 'pancerz', 1.5, 3)
    for x in (683, 701):
        belka((x, s*52, 237), (x, s*104, 274), 3.5, 'stal', 10)
    box(692, s*130, 278, 31, 1.5, 5, 'grafit', .18)
    for j in (-1, 0, 1):
        box(692+9*j, s*130.8, 278, 5, .55, 1.6, 'led' if j == 0 else 'tytan', .09)
    cyl(698, s*111, 288, 9, 5, 'ciemny', 16)
    cyl(698, s*111, 291, 7.6, 4, 'jasny', 12, r2=6)
    cyl(698, s*111, 294, 3.5, 3, 'stal', 12)
    cyl(698, s*111, 301, 1.15, 13, 'nikiel', 10)
    cyl(698, s*111, 308, .7, 4, 'led', 8, b=.11)
    for x, y, h in ((677, 119, 70), (681, 96, 42)):
        cyl(x, s*y, 291, 4.4, 11, 'grafit', 10, r2=2.8)
        cyl(x, s*y, 298, 2.7, 7, 'tytan', 10, r2=1.6)
        cyl(x, s*y, 300+h/2, 1, h, 'stal', 10, b=.09, r2=.53)
        cyl(x, s*y, 300+h, .7, 1.6, 'nikiel', 8, b=.1)


def _maszty():
    grupa(KOLEKCJA, 'Łączność • maszty i poprzeczka', (703, 0, 304))
    for s in (-1, 1):
        y = 33*s
        box(703, y, 305, 17, 14, 4.6, 'tytan', .42, 2)
        cyl(703, y, 311, 6, 11, 'stal', 12, r2=3.7)
        cyl(703, y, 339, 2.6, 47, 'grafit', 14, r2=1.9)
        cyl(703, y, 362, 2.6, 5, 'tytan', 12)
        cyl(703, y, 388, 1.75, 50, 'stal', 12, b=.1, r2=1)
        cyl(703, y, 413, 1.06, 2, 'nikiel', 10, b=.12)
        belka((713, y, 304), (703, y, 330), 1.4, 'tytan', 10)
        cyl(703, y, 388.5, 2.3, 8, 'tytan', 12)
    cyl(703, 0, 390, 1.35, 102, 'tytan', 12, 'Y', b=.16)
    cyl(703, 0, 383, .82, 102, 'stal', 10, 'Y', b=.1)
    for y in (-50, -45, 45, 50):
        cyl(703, y, 388, .71, 27, 'stal', 8, b=.08)


def zbuduj():
    _podstawa()
    _sterowka()
    _skrzydlo(1, 'L')
    _skrzydlo(-1, 'P')
    _maszty()
