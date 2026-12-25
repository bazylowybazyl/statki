# BARWY MAŁYCH STATKÓW: (nazwa, barwa liniowa, kod alfy). Kody to słownik ringu (`dworzec21/barwy.py`), a do niego jeden nowy: 0,52 = LAKIER.
# LAKIER nie niesie koloru, tylko wybór i zacienienie, bo ten sam kadłub stoi na parkingu w dwunastu malowaniach:
#   barwa w grze = mix(lakier A, lakier B, r / g) · g          r / g: 0 pierwsza barwa, 1 druga; g: zacienienie z wypieku (biel = 1); b = g
# Pary barw są w `LAKIERY`, w tej samej kolejności co numer `lakier` z `lewa21.js` (`LAKIERY_LEWA` = 12). Mosiądz, szkło i światła mają stałe barwy.
import numpy as np

KOD_LAKIERU = .52
BARWY = [
    ('LAK_A', (0.0, 1.0, 1.0), KOD_LAKIERU),
    ('LAK_B', (1.0, 1.0, 1.0), KOD_LAKIERU),
    ('PORCELANA', (.73, .690, .605), .035),       # osłony i obramienia, wspólne z budowlami ringu
    ('MOSIADZ', (.80, .47, .145), .17),
    ('GRAFIT', (.050, .058, .070), .035),         # spód, dysze, szczeliny
    ('CZERN', (.012, .014, .018), .035),          # wnętrze dysz i wlotów
    ('STAL', (.29, .32, .35), .035),
    ('SZYBA', (.012, .020, .030), .47),           # przydymione szkło: kabiny i galerie
    ('CIEPLE', (1.0, .56, .235), .61),            # oświetlone wnętrze za szybą
    ('LAMPA', (1.0, .64, .31), .81),
    ('BIALE', (.80, .90, 1.0), .85),              # reflektory i światło rufowe
    ('CYJAN', (.055, .74, .87), 1.0),             # linia prowadząca przy śluzie
    ('CZERWONE', (1.0, .060, .025), .81),         # światło lewej burty
    ('ZIELONE', (.040, 1.0, .22), .81),           # światło prawej burty
    ('ZIELEN', (.052, .150, .050), .035),         # ogród pod szkłem
    ('POKLAD', (.33, .20, .105), .035),           # drewniany pokład tarasów
]
NUMER = {n: i for i, (n, _, _) in enumerate(BARWY)}
globals().update(NUMER)


def tabela(): return np.array([(*b, k) for _, b, k in BARWY], np.float32)


# Dwanaście malowań: (nazwa, barwa A — kadłub, barwa B — pas i skrzydła), liniowo.
LAKIERY = [
    ('perłowy z granatem', (.74, .715, .655), (.018, .046, .135)),
    ('granatowy z perłą', (.017, .043, .128), (.70, .675, .615)),
    ('karmazynowy z kością', (.300, .016, .020), (.68, .610, .500)),
    ('turkusowy z perłą', (.012, .165, .185), (.72, .700, .640)),
    ('szampański z brązem', (.500, .365, .200), (.075, .040, .022)),
    ('grafitowy z pomarańczem', (.036, .041, .050), (.780, .190, .028)),
    ('perłowy z czerwienią', (.74, .715, .655), (.420, .022, .020)),
    ('lodowy z granatem', (.300, .450, .560), (.016, .040, .120)),
    ('butelkowy z kością', (.012, .085, .048), (.66, .600, .480)),
    ('perłowy z turkusem', (.74, .715, .655), (.012, .230, .250)),
    ('śliwkowy z szampanem', (.095, .018, .085), (.560, .410, .230)),
    ('srebrny z czernią', (.430, .455, .480), (.016, .018, .022)),
]
