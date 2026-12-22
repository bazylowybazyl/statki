"""Supercapital Terra Novy „oko”: składa moduły w całość. Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie)."""
import importlib

import uzbrojenie  # noqa: F401 (wieże z Aquili; jej miejsca zajęte przez broń tu nie obowiązują)
import warsztat as W

W.ZAJETE.clear()
MODULY = ('bron', 'powieki', 'teczowka', 'wnetrze', 'rufa', 'detal')


def farby():
    """Barwy, których Aquila nie ma: nasycona plazma tęczówki i jej jasne włókna."""
    from materialy import dodaj
    dodaj(W.PALETA, 'plazma', (.012, .105, 1.0), 0, .4, 2.3)
    dodaj(W.PALETA, 'plazma_j', (.16, .50, 1.0), 0, .4, 9.0)
    dodaj(W.PALETA, 'linia', (.62, .82, 1.0), 0, .4, 5.0)


def zbuduj(tylko=None):
    farby()
    M = {}
    for n in MODULY:                                        # moduł broni wczytuje się pierwszy: zgłasza miejsca bez drobnego osprzętu
        try:
            M[n] = importlib.import_module('oko_' + n)
        except ModuleNotFoundError as e:
            if e.name != 'oko_' + n:
                raise
    for n in (tylko.split(',') if tylko else M):
        M[n].zbuduj()
