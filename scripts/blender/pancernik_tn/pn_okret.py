"""Pancernik Terra Novy: składa moduły w całość. Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie)."""
import importlib

import uzbrojenie  # noqa: F401 (wieże z Aquili; jej miejsca zajęte przez broń tu nie obowiązują)
import warsztat as W

W.ZAJETE.clear()
MODULY = ('bron', 'kadlub', 'rdzen', 'nadbudowka', 'rufa', 'detal')


def zbuduj(tylko=None):
    M = {}
    for n in MODULY:
        try:
            M[n] = importlib.import_module('pn_' + n)
        except ModuleNotFoundError as e:
            if e.name != 'pn_' + n:
                raise
    for n in (tylko.split(',') if tylko else M):
        M[n].zbuduj()
