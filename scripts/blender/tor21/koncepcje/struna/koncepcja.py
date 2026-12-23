# KONCEPCJA „STRUNA”: tor jako jedna napięta linia nad planetą. Klinga z obuchem do kosmosu i ostrzem do planety, płetwy z harfą
# naciągów, ciągła cięciwa, platformy-płaszczki i tunel z długich wstęg światła. Części: tor.py, platformy.py, tunel.py,
# narzędzia siatek: rzezba.py.
import sys
from pathlib import Path
TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
for _n in ('rzezba', 'tor', 'platformy', 'tunel'): sys.modules.pop(_n, None)      # kontrola.py zaczyna każde miejsce od pustego pliku
import tor
import platformy
import tunel
import statki

CO_ILE = 5                                           # co które przęsło jest wyróżnione
ODCINKI = {'koniec_a': (60000, 120000), 'odkryty': (-70000, 160000), 'czolo_b': (-160000, 0)}


def zbuduj(miejsce, baza):
    if miejsce in ODCINKI:
        xs = baza.przesla_od_do(*ODCINKI[miejsce]); s0 = baza.MIEJSCA[miejsce] * 1000
        nr = [round((s0 + x) / baza.KROK - .5) for x in xs]
        zw = [x for x, n in zip(xs, nr) if n % CO_ILE != 2]; wy = [x for x, n in zip(xs, nr) if n % CO_ILE == 2]
        baza.postaw(tor.przeslo(), [(x, 0, 0) for x in zw])
        baza.postaw(tor.przeslo(True), [(x, 0, 0) for x in wy])
    else: w_centrum(baza)
    ruch(miejsce, baza)


def w_centrum(baza):
    """Tunel do początku rampy, dalej same pasy boczne; studnie co czwarty segment."""
    s0 = baza.MIEJSCA['centrum'] * 1000; xs = baza.przesla_od_do(-75000, baza.X_RAMPY); nr = [round((s0 + x) / baza.KROK - .5) for x in xs]
    st = [x for x, n in zip(xs, nr) if n % 4 == 2]
    baza.postaw(tunel.segment(), [(x, 0, 0) for x in xs if x not in st]); baza.postaw(tunel.segment(True), [(x, 0, 0) for x in st])
    baza.postaw(tunel.pasy_boczne(), [(x, 0, 0) for x in baza.przesla_od_do(baza.X_RAMPY, 45000)], z_pasa=baza.Z_TUNELU)
    for x in xs:
        if x < -26000: continue
        baza.swiatlo(x, 0, 735, .34, (1800, 500), (.80, .90, 1.0))
        for y in (-1850, 1850): baza.swiatlo(x, y, 560, .36, (1800, 300), (1.0, .84, .62))
    for x in st:
        if x < -30000: continue
        baza.swiatlo(x, -2300, 1440, 4.5, (1300, 900), (1.0, .95, .86)); baza.swiatlo(x, -1950, 690, 1.1, (1100, 300), (1.0, .92, .80), (0, -.9, -.3)); baza.swiatlo(x, -2000, 700, 1.6, (1100, 300), (1.0, .92, .80), (0, .8, -.6))
    baza.wytnij_rampe()
    for x in range(-12600, 2000, 2600): baza.swiatlo(x, 0, -4240, 2.4, (2300, 900), (.66, .82, 1.0), (0, 0, 1), na_osi=False)      # spód dna kanału nad rampą


def na_torze(miejsce, baza, x, pas='glowny'):
    """Czy w punkcie x leży już tor tego pasa (zejście, czoło i rampa to następny krok, a światło cewek nie może wisieć w pustce)."""
    if miejsce == 'centrum': return x < baza.X_RAMPY if pas == 'glowny' else True
    a, b = ODCINKI[miejsce]; return a < x < b


def ruch(miejsce, baza):
    """Płaszczki pod statkami i fala światła w cewkach, która jedzie razem z nimi."""
    statki.ruch(miejsce, platformy.platforma, platformy.uchwyt_z); kol = baza.kolekcja_ruchu()
    xs = [x for x in statki.platforma_okretu(miejsce, platformy.platforma('atlas')) if na_torze(miejsce, baza, x)]
    if xs: baza.postaw(platformy.fala('LP', 1700, 1150, 'Struna · fala Atlasa'), [(x, 0, 0) for x in xs], kolekcja=kol)
    for pas, n in (('wewnetrzny', 'W'), ('zewnetrzny', 'Z')):
        p = [x for _, x, q, _ in statki.rozklad(miejsce) if q == pas and na_torze(miejsce, baza, x, pas)]
        if p: baza.postaw(platformy.fala(n, 480, 330, 'Struna · fala ' + pas), [(x, 0, 0) for x in p], z_pasa=baza.Z_TUNELU, kolekcja=kol)
