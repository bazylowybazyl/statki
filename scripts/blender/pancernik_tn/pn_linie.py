"""Linie teoretyczne pancernika Terra Novy. Lewa burta, x rośnie ku dziobowi, 1 j. = 1 j. gry.

Okręt wojenny z długim pokładem i kulami laserowymi. Dwa błotniki pancerza biegną przez całą długość: biodra nad silnikami, talia, barki,
a przed dziobem kończą się dwoma gładkimi ostrzami. Te ostrza (jak skrzydła odwrócone do przodu) to jedyne nawiązanie do ptaka.
"""
import numpy as np

from powierzchnie import Krzywa, Pow, pas, szyna

XB = (-285.0, 352.0)                                        # błotnik: od rufy do czubka ostrza
XD = (-285.0, 296.0)                                        # kadłub środkowy: od rufy do szpica dziobnicy
KROK = 192.0                                                # tu ostrze odchodzi od kadłuba


SZER, WYS = 1.25, 1.06                                      # tabele niżej to smukły projekt; pancernik jest od niego szerszy i wyższy


def _szyna(x, y, z):
    return szyna([(a, b * SZER, c * WYS) for a, b, c in zip(x, y, z)])


_X = (-285, -250, -200, -150, -100, -50, 0, 50, 100, 150, 200, 250, 300, 330, 352)
# błotnik w przekroju: krawędź od pokładu, grzbiet, bok, dolna krawędź nad pasem okien
B1 = _szyna(_X, (62, 63, 61, 55, 50, 48, 50, 57, 64, 66, 64, 58, 50, 44.5, 40), (27, 34, 39, 38, 35, 34, 38, 44, 48, 46, 39, 28, 13, 3, -6))
B2 = _szyna(_X, (76, 79, 77, 66, 57, 54.5, 60, 72, 82, 84, 79, 70, 58, 49, 41), (26, 33.5, 39, 38, 35, 34, 39, 46.5, 51, 49.5, 42, 30, 14, 3.4, -6.2))
B3 = _szyna(_X, (94, 100, 97, 81, 67, 64, 74, 93, 108, 110, 101, 86, 66, 53, 41.6), (16, 21, 24, 24, 23, 23, 25, 29, 31, 29.5, 23, 13.5, 2.5, -4, -8.4))
B4 = _szyna(_X, (100, 108, 106, 87, 70, 66.5, 78, 100, 118, 121, 111, 93, 70, 55, 42), (6, 7, 8, 9, 9.5, 10, 10, 9.5, 8.5, 6.5, 3, -1.5, -6, -8.6, -10.4))
# pod pasem okien: krawędź dolnego pancerza i kolano, które za krokiem jest wewnętrzną krawędzią ostrza
D1 = _szyna(_X, (99, 107, 105, 86, 69, 65.5, 77, 99, 117, 120, 110, 92, 69.4, 54.6, 41.8), (-8, -9, -9, -9.5, -10, -10, -10.5, -11, -11.5, -12.5, -14, -15, -15, -14, -11.6))
D2 = _szyna(_X, (83, 91, 91, 77, 63, 60, 67, 80, 86, 80, 67, 59, 50.6, 45, 40.4), (-22, -26, -30, -32, -33.5, -34.5, -35, -33.5, -29, -22.5, -17, -17, -16.6, -15, -12))

_K = (-285, -250, -200, -150, -100, -50, 0, 50, 100, 150, 186, 215, 245, 272, 296)
# pokład: krawędź i oś; przed krokiem dziobnica zwęża się w klin
P1 = _szyna(_K, (57, 58, 56, 50, 45, 43, 45, 52, 59, 60, 53, 41.5, 27, 13, .6), (22, 29, 34, 33, 30, 29, 33, 39, 42.5, 40.5, 35, 28.5, 18.5, 6, -9))
P0 = _szyna(_K, [0] * 15, (25, 32.5, 38, 37, 34, 33, 37, 43, 46.5, 44.5, 39, 32, 21.5, 8.5, -7.5))
D3 = _szyna(_K, (66, 74, 75, 65, 54, 49, 51, 57, 58, 53, 45, 36, 23.5, 11.5, .5), (-35, -43, -51, -56, -59, -61, -61, -59, -55, -48, -41, -34, -26.5, -20, -14.5))
D4 = _szyna(_K, [0] * 15, (-40, -50, -59, -64, -68, -70, -70, -68, -64, -57, -49.5, -41.5, -32.5, -24.5, -15.5))


def przesun(k, dy=0.0, dz=0.0):
    """Ta sama linia przesunięta w bok i w pionie."""
    return szyna([(p[0], p[1] + dy, p[2] + dz) for p in k.Y])


def _splot(szyny, wezly, znak, zakres):
    baza = Krzywa(np.eye(len(szyny)), wezly)

    def f(u, v):
        w = baza(v)
        return sum(w[..., i:i + 1] * s(u) for i, s in enumerate(szyny))
    return Pow(f, znak, zakres, (0.0, 1.0))


blotnik = _splot((B1, B2, B3, B4), (0, .20, .66, 1), 1, XB)
spod_b = pas(D1, D2, 1.2, 1, XB)
wnetrze_o = pas(B1, D2, 0, -1, (KROK, XB[1]))               # ściana ostrza od strony dziobnicy
spod_k = pas(D2, D3, 1.0, 1, (XD[0], KROK))
burta_d = pas(P1, D3, lambda x: np.interp(x, [180, 230, 296], [3.5, 3.0, 0]), 1, (KROK - 8, XD[1]))      # burta dziobnicy
kil = pas(D3, D4, lambda x: np.interp(x, [-285, 200, 296], [2.5, 2.0, 0]), 1, XD)
poklad = pas(P0, P1, .8, 1, XD)



def warstwa(S, x0, x1, h):
    """Powierzchnia podniesiona o h, od zera w x0 do pełnej wysokości w x1: druga warstwa pancerza bez tylnego progu."""
    def f(u, v):
        p, n, _, _ = S.ramka(u, v)
        k = np.clip((u - x0) / (x1 - x0), 0, 1)
        return p + n * (h * k * k * (3 - 2 * k))[..., None]
    return Pow(f, S.znak, S.u, S.v)


bark = warstwa(blotnik, 40, 110, 2.6)                       # pancerz barku leży na błotniku i kończy się krawędzią przed ostrzem
RDZEN = (-3.0, 60.0)                                        # odsłonięty reaktor w pokładzie: zakres x
RDZEN_V = .60                                               # i ułamek półszerokości pokładu
SILNIKI = [((-228, 0, -2), 42, 112), ((-216, 87, -3), 38, 108)]       # (początek osi, promień, długość)
