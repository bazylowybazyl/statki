"""Superkapitał Terra Novy: składa moduły w całość. Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie)."""
import importlib

import detal  # noqa: F401 (napisy i godło z Aquili)
import uzbrojenie  # noqa: F401 (kule i działka z Aquili; miejsca zajęte przez jej broń i napisy tu nie obowiązują)
import warsztat as W

W.ZAJETE.clear()
MODULY = ('bron', 'kadlub', 'burty', 'ostrza', 'doliny', 'cytadela', 'rufa', 'spod', 'detal')


def zbuduj(tylko=None):
    if tylko == 'bryla':
        importlib.import_module('au_bryla').zbuduj()
        return
    M = {}
    for n in MODULY:
        try:
            M[n] = importlib.import_module('au_' + n)
        except ModuleNotFoundError as e:
            if e.name != 'au_' + n:
                raise
    for n in (tylko.split(',') if tylko else M):
        M[n].zbuduj()
