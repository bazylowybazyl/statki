"""Superkapitał Marsa: składa moduły w całość. Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie)."""
import importlib

import warsztat as W

W.ZAJETE.clear()
MODULY = ('bron', 'blotnik', 'row', 'dno', 'kanal', 'dziob', 'gondole', 'rufa', 'cytadela', 'doki', 'detal')


def zbuduj(tylko=None):
    if tylko == 'bryla':
        importlib.import_module('ol_bryla').zbuduj()
        return
    M = {}
    for n in MODULY:
        try:
            M[n] = importlib.import_module('ol_' + n)
        except ModuleNotFoundError as e:
            if e.name != 'ol_' + n:
                raise
    for n in (tylko.split(',') if tylko else M):
        M[n].zbuduj()
