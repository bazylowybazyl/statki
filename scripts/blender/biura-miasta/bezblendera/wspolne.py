# -*- coding: utf-8 -*-
# Wspólny początek narzędzi bez Blendera: ścieżki przepisów i atrapy `bpy` oraz `mathutils` z tego katalogu. Przepisy modeli potrzebują z nich tylko
# wektorów i macierzy, więc cały budynek liczy się w zwykłym Pythonie w ułamku sekundy. Eksport do gry nadal robi Blender (`eksport.py`).
import os, sys
TU = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.normpath(os.path.join(TU, '..', '..', '..', '..'))
for p in ('scripts/blender/rezydencje-tn', 'scripts/blender/galerie-miasta', 'scripts/blender/biura-miasta', '.tmp/blender/generator-budynkow'): sys.path.insert(0, os.path.join(REPO, p))
sys.path.insert(0, TU)
import spis  # noqa: E402
from gb.siatka import Siatka, Los  # noqa: E402

ROLE = {'okladzina', 'zloto', 'grafit', 'dach', 'nawierzchnia', 'panel-pv', 'urzadzenia', 'drzwi', 'okno-biuro', 'okno', 'swiatlo', 'szyba'}


def zbuduj(nazwa, dal=False):
    """Model z przepisu: (siatka, rysik)."""
    FUN, KW, *_ = spis.MODELE[nazwa]; S = Siatka(); S.role = ROLE; S.FID = []; S.daleka = dal; m = spis.Wysoki(S, Los('biura-tn', nazwa), dal); FUN(m, **KW); return S, m
