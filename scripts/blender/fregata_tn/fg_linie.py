"""Linie teoretyczne fregaty Terra Novy „Velox”. Lewa burta, x rośnie ku dziobowi, 1 j. = 1 j. gry, z = 0 to oś dyszy.

Najlżejszy okręt wojenny floty: smukły kadłub z jednym wielkim silnikiem. Pancernik ma ich trzy, niszczyciel dwa, więc klasę widać
z daleka po rufie. Dwa pasy pancerza biegną jednym ciągiem od rufy po dziób i mają ostre załamanie wzdłuż całego kadłuba. Za talią
burty rozchodzą się we wloty, a dalej łagodnie schodzą do dyszy. Dziób rozcina krótki kanał z wyrzutnią torped, więc pasy kończą się
dwoma gładkimi ostrzami. To jedyny ślad „odwróconych skrzydeł”: całość ma się czytać jak dziób okrętu.
"""
import numpy as np

from powierzchnie import Pow, pas, szyna

XK = (-61.0, 79.5)                              # pas pancerza: od rufy do czubka ostrza
KROK = 53.0                                     # tu kończy się pokład, a zaczyna kanał między ostrzami

_X = (-61, -52, -41, -28, -14, 0, 14, 28, 42, 55, 67.5, 79.5)


def _s(y, z, x=_X):
    return szyna(list(zip(x, y, z)))


# górny pancerz: krawędź przy pokładzie (prawie prosta od rufy po czubek), załamanie, krawędź nad pasem burtowym
B1 = _s((7.6, 8.4, 8.8, 8.6, 8.2, 8.0, 7.8, 7.5, 6.9, 6.0, 5.0, 4.0), (15.2, 16.4, 16.3, 15.0, 13.6, 12.8, 12.3, 11.5, 10.0, 7.5, 4.0, -.6))
B2 = _s((13.0, 15.2, 16.6, 16.0, 12.8, 10.9, 11.0, 11.7, 11.1, 9.2, 7.0, 4.7), (15.4, 16.8, 16.8, 15.6, 14.0, 13.1, 12.5, 11.6, 9.9, 7.2, 3.6, -1.0))
B4 = _s((18.6, 21.6, 23.6, 22.6, 17.4, 14.6, 15.2, 16.9, 17.4, 15.1, 11.0, 5.6), (3.6, 4.4, 4.8, 4.7, 4.4, 4.1, 3.8, 3.3, 2.5, 1.2, -.6, -2.9))
# dolny pancerz: krawędź pod pasem, obło, krawędź przy stępce (w ostrzu: jego dolna wewnętrzna krawędź)
D1 = _s((18.1, 21.1, 23.1, 22.1, 16.9, 14.1, 14.7, 16.4, 16.9, 14.6, 10.6, 5.4), (-3.4, -4.4, -4.7, -4.5, -4.1, -3.8, -3.6, -3.4, -3.2, -3.1, -3.4, -4.0))
D2 = _s((12.8, 14.4, 15.6, 15.0, 12.2, 10.7, 10.8, 11.6, 11.6, 10.1, 7.8, 4.9), (-12.8, -13.4, -13.0, -11.9, -10.6, -9.9, -9.4, -8.8, -7.8, -6.6, -5.4, -4.8))
D3 = _s((4.2,) * 7 + (4.4, 4.9, 5.5, 4.8, 3.9), (-16.0, -16.4, -16.3, -15.6, -14.9, -14.4, -13.8, -12.9, -11.6, -9.8, -7.6, -5.4))
# pokład między pasami pancerza
P0 = szyna([(-61, 0, 14.6), (-52, 0, 14.9), (-41, 0, 14.6), (-28, 0, 13.4), (-14, 0, 12.5), (0, 0, 11.9), (14, 0, 11.4), (28, 0, 10.7), (42, 0, 9.4), (57, 0, 7.0)])


def przesun(k, dy=0.0, dz=0.0):
    """Ta sama linia przesunięta w bok i w pionie."""
    return szyna([(p[0], p[1] + dy, p[2] + dz) for p in k.Y])


P1 = szyna([(x, float(B1(np.array(x))[1]) - .8, float(P0(np.array(x))[2]) - .3) for x in (-61, -52, -41, -28, -14, 0, 14, 28, 42, 57)])

wierzch = pas(B1, B2, 0, 1, XK)               # górna półka pancerza, od pokładu do załamania
skos = pas(B2, B4, lambda x: np.interp(x, [-61, -41, -14, 28, 84], [.5, .6, .4, .4, .1]), 1, XK)      # pochyła burta nad pasem okien
burta = pas(B4, D1, 0, 1, XK)                   # ciemny pas z oknami albo pancerz pasa
dol = pas(D1, D2, lambda x: np.interp(x, [-61, -41, -14, 28, 84], [.5, .6, .4, .4, .1]), 1, XK)
dno = pas(D2, D3, .3, 1, XK)
wnetrze = pas(B1, D3, 0, -1, (KROK, XK[1]))     # ściana ostrza od strony kanału
poklad = pas(P0, P1, .2, 1, (XK[0], KROK + 1))

# ---------------- biodro: druga warstwa pancerza nad silnikiem. Przednia krawędź odstaje od burty i tworzy skośny wlot
RUFA = -58.0


def _gladko(x, a, b):
    """0 w a, 1 w b, łagodnie."""
    k = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def odstep(x):
    """Odległość pancerza biodra od burty: przy wlocie pełna, dalej do grubości warstwy."""
    return 1.0 + 2.9 * (1 - _gladko(x, -10.0, -36.0))


def warstwa(S, ksztalt):
    """Powierzchnia podniesiona nad S; ksztalt(v) od 0 do 1 mówi, gdzie warstwa schodzi się z burtą."""
    def f(u, v):
        p, n, _, _ = S.ramka(u, v)
        return p + n * (odstep(u) * ksztalt(v))[..., None]
    return Pow(f, S.znak, S.u, S.v)


biodro_g = warstwa(skos, lambda v: _gladko(v, 0, .36))              # u góry schodzi się z załamaniem kadłuba
biodro_p = warstwa(burta, lambda v: np.ones(np.shape(v)))
biodro_d = warstwa(dol, lambda v: 1 - _gladko(v, .10, .72))         # u dołu wtapia się w burtę
WARGA = {'g': lambda v: -6.0 - 9.0 * np.asarray(v, float), 'p': lambda v: -15.0 - 2.0 * np.asarray(v, float),
         'd': lambda v: -17.0 - 8.0 * np.asarray(v, float)}         # x przedniej krawędzi: im niżej, tym dalej do tyłu

SILNIKI = [((-38.5, 0.0, 0.0), 14.3, 43.5)]      # (początek osi, promień, długość)
REAKTOR = (1.0, 13.0)                           # okno reaktora w pokładzie
WIEZA_A, WIEZA_X = 31.0, -46.0                  # wieża dziobowa i rufowa (zwrócona do tyłu)
K_WIEZY = .37                                   # skala małej kuli laserowej z Aquili (promień 12 j.)
