"""Supercapital Terra Novy: skrzydła jako dziób, wąska talia, biodra z silnikami.

Układ: +X dziób, +Y lewa burta, +Z góra, 1 jednostka = 1 j. gry, z = 0 to oś dysz.
Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie).
"""
import math

import numpy as np

import detal  # noqa: F401 (miejsca napisów)
import skrzydla
import uzbrojenie  # noqa: F401 (miejsca wież trzeba znać przed poszyciem)
import warsztat as W


def zbuduj(tylko=None):
    import kadlub
    etapy = {
        'skrzydla': skrzydla.zbuduj,
        'kadlub': kadlub.zbuduj,
    }
    for modul, funkcja in (('biodra', 'biodra'), ('rdzen', 'rdzen'), ('nadbudowka', 'nadbudowka'),
                           ('spod', 'spod'), ('naped', 'naped'), ('uzbrojenie', 'uzbrojenie'), ('detal', 'detal')):
        try:
            etapy[funkcja] = __import__(modul).zbuduj
        except ModuleNotFoundError as e:
            if e.name != modul:
                raise
    wybor = tylko.split(',') if tylko else list(etapy)
    for n in wybor:
        etapy[n]()
