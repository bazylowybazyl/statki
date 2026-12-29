# -*- coding: utf-8 -*-
"""ROBOTY i LUDZIE miasta Terra Nova jako część budowli. Front −Y, stopy na z = 0; `tyl=False` — stoi przy ścianie, tyłu nie widać.

Humanoidalny (2 m) to zastępca do czasu, aż roboty w budowlach rysować będzie moduł pojazdów. Ciężkich na kołach nie ma: użytkownik
wybrał w ich miejsce mechy na nogach („zaSTAPIC JE CIĘZKIMI MECHAMI”, 2026-12-28).
"""
from tn_elementy import z_bliska
from tn_ksztalt import V

RZUT = lambda z, a, b, x=0.0, y=0.0: [V(x - a, y - b, z), V(x + a, y - b, z), V(x + a, y + b, z), V(x - a, y + b, z)]


def _slup(S, dol, gora, mat, kap=None, bez=(), przod=None):
    """Graniastosłup między dwoma prostokątami bez ścian `bez` (0 przód, 1 prawa, 2 tył, 3 lewa); `przod` — inny materiał przodu."""
    S.loft([dol, gora], mat, kap1=kap, maty=lambda i, j: None if j in bez else (przod if przod and j == 0 else mat), gl=False)


UBRANIA = ('ubranie-1', 'ubranie-4', 'ubranie-2', 'ubranie-3', 'okladzina-2')


@z_bliska
def czlowiek(S, M, nr=0, lod=0, walizka=False):
    """Człowiek 1,75 m w prostym ubraniu; `nr` wybiera barwę i wzrost."""
    S.M = M
    u = UBRANIA[nr % 5]
    h = 1.0 + 0.05 * ((nr * 7) % 5 - 2)
    if lod:
        S.grupa()
        S.f([V(-0.22, -0.1, 0.0), V(0.22, -0.1, 0.0), V(0.2, 0.05, 1.7 * h), V(-0.2, 0.05, 1.7 * h)], u)
        S.M = None
        return
    _slup(S, RZUT(0.0, 0.13, 0.12), RZUT(0.86 * h, 0.16, 0.12), 'ubranie-1' if nr % 5 else 'rama')
    _slup(S, RZUT(0.86 * h, 0.17, 0.12), RZUT(1.44 * h, 0.24, 0.13), u, kap=u)
    _slup(S, RZUT(1.48 * h, 0.09, 0.10), RZUT(1.75 * h, 0.10, 0.11), 'skora', kap='rama')
    if walizka:
        S.skrzynka(0.34, 0.62, -0.22, 0.22, 0.05, 0.62, 'ubranie-%d' % (1 + (nr * 3) % 4), gora='rama')
    S.M = None


def humanoid(S, M, lod=0, tyl=True):
    S.M = M
    if lod:
        S.grupa()
        S.f([V(-0.32, -0.16, 0.05), V(0.32, -0.16, 0.05), V(0.32, 0.1, 1.95), V(-0.32, 0.1, 1.95)], 'lakier')
        S.M = None
        return
    t = () if tyl else (2,)
    for s, wew in ((-1, 1), (1, 3)):                         # nogi i ręce bez ścian od środka
        _slup(S, RZUT(0.0, 0.10, 0.16, s * 0.15, -0.02), RZUT(0.96, 0.095, 0.12, s * 0.12), 'okladzina-2', bez=t + (wew,))
        _slup(S, RZUT(0.74, 0.07, 0.08, s * 0.50, -0.10), RZUT(1.54, 0.09, 0.10, s * 0.44), 'okladzina-2', kap='rama', bez=t + (wew,))
    _slup(S, RZUT(0.94, 0.22, 0.14), RZUT(1.60, 0.33, 0.19), 'lakier', kap='rama', bez=t)
    _slup(S, RZUT(1.66, 0.14, 0.15, 0, -0.02), RZUT(2.0, 0.11, 0.12, 0, -0.01), 'lakier', kap='lakier', bez=t, przod='lampa-energii')
    S.M = None
