# MIASTO ROZRYWKI „WIELKA FALA” (projekt „panorama”): bryła kompozycyjna na wspólnej bazie, miejsce „centrum” (Korona zespołu 13).
#   python scripts/blender/tor21/koncepcje/miasto-rozrywki-panorama/mapa.py                                      # raz, po zmianie uklad.py
#   blender … --python scripts/blender/tor21/wspolne/render.py -- koncepcja=miasto-rozrywki-panorama widok=mr_wyjazd
# Widoki: mr_wyjazd, mr_6km, mr_marina (kamera gry), mr_laguna (z góry), mr_promenada (z lotu), dodatkowe mr_amfiteatr i mr_nabrzeze. ROZRYWKA_CZESCI=woda,lad,znaki — szybka próba.
import os
import sys
from pathlib import Path

if str(Path(__file__).parent) not in sys.path: sys.path.insert(0, str(Path(__file__).parent))
MIEJSCA = ('centrum',)


def _gra(x, ciasno, kadr=None, **q):
    import trasa
    return dict(miejsce='centrum', **trasa.kamera_gry('centrum', x, ciasno=ciasno, strop=650.0, kadr=kadr), **q)


def kadr_mr_wyjazd(): return _gra(2600.0, 1.0)                           # koniec prowadzenia po rampie: jeszcze niski kadr toru
def kadr_mr_6km():                                                       # 12 s dalej kamera jest w połowie drogi do kadru kanału (`wygasanie`, 14 km)
    import trasa
    return _gra(8600.0, .55, trasa.KADR_KANALU)
def kadr_mr_marina():                                                    # zwykły kadr kanału przy marinie
    import trasa
    return _gra(24600.0, 0.0, trasa.KADR_KANALU)


def kadr_mr_laguna():
    """Z góry i z ukosa: zatoka, palma na brzuchu fali, morze do krawędzi nad Ziemią."""
    import przyroda
    return przyroda.kadr((2300, -7300, 15000), (18600, 6900, 300), 53)


def kadr_mr_promenada():
    """Lot przy promenadzie, 150 m nad plażą."""
    import przyroda
    return przyroda.kadr((17350, 650, 150), (21100, 1830, 270), 56)


def kadr_mr_amfiteatr():
    """Dodatkowy: znad zatoki na Loże, noc pod grzywą i welon."""
    import przyroda
    return przyroda.kadr((-1500, 3300, 900), (9200, 9900, 2700), 58)


def kadr_mr_nabrzeze():
    """Dodatkowy: Dolne Nabrzeże w burcie kanału pod kasynem „Wachlarz”."""
    import trasa
    return dict(miejsce='centrum', **trasa.z_punktu(trasa.punkt(6450, 520, -260), trasa.punkt(8350, -1800, -1420), 50))


def zbuduj(miejsce, baza):
    if miejsce != 'centrum': return
    import miasto_b
    baza.wytnij_rampe(); t = os.environ.get('ROZRYWKA_CZESCI'); miasto_b.zbuduj(t.split(',') if t else None)
