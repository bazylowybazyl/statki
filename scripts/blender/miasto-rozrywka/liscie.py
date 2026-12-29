# -*- coding: utf-8 -*-
"""Krzewy i drzewka z liśćmi z parków (`scripts/blender/miasto-parki/zielen_budowli.py`) dla budowli rozrywki. Tamten katalog ma własne
`siatka` i `czesci`, więc moduł wczytuje się osobno, bez podmiany naszych."""
import os, sys
_KAT, _NAZWY = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'miasto-parki'), ('siatka', 'czesci', 'zielen', 'zielen_budowli')


def _wczytaj():
    nasze = {k: sys.modules.pop(k) for k in _NAZWY if k in sys.modules}; sciezka = list(sys.path); sys.path.insert(0, _KAT)
    try: import zielen_budowli as z
    finally: [sys.modules.pop(k, None) for k in _NAZWY]; sys.modules.update(nasze); sys.path[:] = sciezka
    return z


_Z = _wczytaj(); Zielen, MATERIALY, ROLE = _Z.Zielen, _Z.MATERIALY, _Z.ROLE


class Rzadka(Zielen):
    """Zieleń budowli, która ma osobny poziom z bliska: z ulicy krzewy i korony mają trzecią część liści, za to większych."""
    def krzew(z, x, y, h=0.0, rodzaj='tawula', skala=1.0, kat=0.0, gestosc=.35): return super().krzew(x, y, h, rodzaj, skala, kat, round(gestosc * .34, 3))

    def drzewko(z, x, y, h=0.0, wys=4.5, rodzaj='kuliste', barwa='swieza', ziarno=1, gestosc=.7): return super().drzewko(x, y, h, wys, rodzaj, barwa, ziarno, gestosc * .5)


class Sredna(Zielen):
    """Zieleń poziomu z bliska: trochę rzadsza niż w parkach, bo krzewów przy budowli jest kilkadziesiąt."""
    def krzew(z, x, y, h=0.0, rodzaj='tawula', skala=1.0, kat=0.0, gestosc=.35): return super().krzew(x, y, h, rodzaj, skala, kat, round(gestosc * .44, 3))

    def drzewko(z, x, y, h=0.0, wys=4.5, rodzaj='kuliste', barwa='swieza', ziarno=1, gestosc=.7): return super().drzewko(x, y, h, wys, rodzaj, barwa, ziarno, gestosc * .5)
