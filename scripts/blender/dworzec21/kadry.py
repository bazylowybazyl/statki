# Zestawy modułów i ujęcia dla podglad.py. Układ ringu: y = strona · g, tu brzeg kosmosu (strona +1): widz patrzy w +y.
import numpy as np
import sciana as S
from wymiary import L, W


def _sciana(arg):
    a, b, m = S.sciana('ekran'), S.sciana('loggia'), S.meble()
    return [('Ściana ekran', a, 1, [(-L, 0, 0), (L, 0, 0)]), ('Ściana loggia', b, 1, [(0, 0, 0), (2 * L, 0, 0)]), ('Meble', m, 1, [(0, 0, 0)])]


ZESTAWY = {'sciana': _sciana}
KADRY = {
    'lico': ((0, -900, -1700), (0, 1400, -1750), 48),
    'gra': ((-2600, 0, 900), (600, 1300, -1600), 44),
    'peron': ((-150, 1262, -1782), (60, 1330, -1772), 62),
    'arkada': ((-240, 1010, -1700), (20, 1330, -1660), 50),
}
