"""Fregata „Velox”: składa moduły w całość. Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie)."""
import importlib

MODULY = ('bron', 'kadlub', 'biodra', 'rdzen', 'nadbudowka', 'rufa', 'detal')


def zbuduj(tylko=None):
    M = {}
    for n in MODULY:                            # moduł broni wczytuje się pierwszy: zgłasza miejsca bez drobnego osprzętu
        try:
            M[n] = importlib.import_module('fg_' + n)
        except ModuleNotFoundError as e:
            if e.name != 'fg_' + n:
                raise
    for n in (tylko.split(',') if tylko else M):
        M[n].zbuduj()
