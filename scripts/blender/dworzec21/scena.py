# STYK Z BLENDEREM: bufory dworca → siatki Blendera z wspólnym materiałem kodów ringu (scripts/blender/tor21/wspolne/materialy.py).
import os
import sys
from pathlib import Path
import numpy as np
import bpy

TU = Path(__file__).resolve().parent
WSP = TU.parent / 'tor21/wspolne'
for p in (str(TU), str(WSP)):
    if p not in sys.path: sys.path.insert(0, p)
sys.dont_write_bytecode = True
import barwy
import siatka


def obiekt(nazwa, bufor, strona=1, material=None):
    """Siatka Blendera z bufora: barwa z kodem w atrybucie „Color”, normalne z bufora, szyby w osobnym materiale."""
    import baza
    P, N, I, M = bufor.gotowe(strona); T = barwy.tabela(); P, N, C, I = siatka.zespawaj(P, N, T[M], I)
    me = baza.siatka(nazwa, P, I.ravel(), [('Color', 'FLOAT_COLOR', C)], material or baza.material_kodow(), plaskie=False)
    me.normals_split_custom_set_from_vertices(N.tolist()); return bpy.data.objects.new(nazwa, me)


def ludek(barwa=(.10, .12, .17), nazwa='Pasażer'):
    """Prosta sylwetka 1,75 m do obrazów: nogi, tułów, głowa."""
    b = siatka.Bufor(); K = barwy
    b.slup([([(-.13, -.09), (.13, -.09), (.13, .09), (-.13, .09)], 0), ([(-.16, -.10), (.16, -.10), (.16, .10), (-.16, .10)], .85), ([(-.23, -.12), (.23, -.12), (.23, .12), (-.23, .12)], 1.42), ([(-.09, -.07), (.09, -.07), (.09, .07), (-.09, .07)], 1.52)], K.GRANAT, dol=False)
    b.toczenie((0, 0, 1.64), [(0, -.13), (.10, -.06), (.105, .05), (0, .13)], K.SKORA, 6)
    P, N, I, M = b.gotowe(1); T = barwy.tabela().copy(); T[K.GRANAT, :3] = barwa
    import baza
    P, N, C, I = siatka.zespawaj(P, N, T[M], I); me = baza.siatka(nazwa, P, I.ravel(), [('Color', 'FLOAT_COLOR', C)], baza.material_kodow(), plaskie=True); return bpy.data.objects.new(nazwa, me)
