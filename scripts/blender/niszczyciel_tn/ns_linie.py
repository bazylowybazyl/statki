"""Linie teoretyczne niszczyciela Terra Novy. Lewa burta, x rośnie ku dziobowi, 1 j. = 1 j. gry, z = 0 to oś silników.

Smukły kadłub rozcięty na dziobie na dwa wąskie ostrza (jak skrzydła odwrócone do przodu; to jedyny ślad po ptakach), talia z odsłoniętym
reaktorem i dwa biodra nad wielkimi silnikami. Biodra są osobnymi skorupami: nasuwają się na kadłub i zostawiają z przodu wloty.
"""
import numpy as np

from powierzchnie import Krzywa, Pow, szyna

SILNIK = ((-94, 36, 0), 19.0, 66.0)         # początek osi, promień, długość
XO = 62.0                                   # tu kadłub rozcina się na dwa ostrza
XR = -78.0                                  # kadłub środkowy kończy się pod biodrem
XT = 160.0


def siec(punkty, uu, vv, znak=1):
    """Powierzchnia przez siatkę punktów [u][v], gładka w obu kierunkach; poza końcami biegnie dalej prosto."""
    P = np.array(punkty, float)
    szyny = [Krzywa(P[:, j], uu) for j in range(P.shape[1])]
    baza = Krzywa(np.eye(P.shape[1]), vv)

    def f(u, v):
        w = baza(v)
        return sum(w[..., j:j + 1] * s(u) for j, s in enumerate(szyny))
    return Pow(f, znak, (uu[0], uu[-1]), (vv[0], vv[-1]))


def splot(szyny, wezly, znak, zakres):
    """Powierzchnia przez szyny kadłuba (u = x)."""
    baza = Krzywa(np.eye(len(szyny)), wezly)

    def f(u, v):
        w = baza(v)
        return sum(w[..., i:i + 1] * s(u) for i, s in enumerate(szyny))
    return Pow(f, znak, zakres, (0.0, 1.0))


def linia(S, v, n=60, u=None):
    """Krzywa v = const na powierzchni."""
    t = np.linspace(*(u or S.u), n)
    return Krzywa(S.p(t, np.full(n, float(v))), t)


# ---------------- kadłub i ostrza: szyny od wewnętrznej krawędzi (przy grzbiecie, dalej w rozcięciu) po burtę i stępkę
_X = (-78, -58, -42, -28, -10, 10, 30, 48, 62, 74, 92, 112, 132, 149, 160)


def _sz(y, z):
    return szyna(list(zip(_X, y, z)))


K1 = _sz((10, 10, 10, 10, 10, 10, 9.4, 6.0, .6, 2.8, 5.8, 8.4, 10.4, 11.7, 12.4),
         (18.6, 18.4, 18.2, 18.0, 18.6, 19.2, 19.0, 17.6, 15.4, 13.0, 9.0, 4.4, 0, -3.9, -6.4))
K2 = _sz((21, 20.6, 19.8, 19.6, 21.6, 24.8, 26.2, 25.2, 22.6, 19.9, 16.7, 14.6, 13.5, 12.9, 12.7),
         (17.6, 17.4, 17.0, 16.8, 17.6, 18.2, 17.6, 16.0, 13.6, 11.4, 7.6, 3.2, -1.0, -4.6, -6.8))
K3 = _sz((33, 31, 29.2, 29.2, 33, 40, 43.6, 43.2, 40.0, 36.0, 29.6, 23.4, 18.2, 14.7, 13.0),
         (5, 5, 5, 5, 4.8, 4.2, 3.2, 2.2, 1.2, .2, -1.5, -3.6, -5.5, -6.9, -7.6))
K4 = _sz((32, 30, 28.4, 28.4, 32.2, 39.2, 42.8, 42.4, 39.2, 35.3, 29.0, 22.9, 17.8, 14.4, 12.9),
         (-5, -5, -5, -5, -5.2, -5.4, -5.6, -5.7, -5.9, -6.1, -6.6, -7.2, -7.9, -8.5, -8.7))
K5 = _sz((19, 18.6, 17.8, 17.6, 19.6, 23, 24.6, 24.2, 21.8, 19.4, 16.4, 14.4, 13.3, 12.7, 12.55),
         (-23, -23, -22.8, -22.6, -22.8, -22.6, -21.8, -20.4, -18.6, -17.2, -15.2, -13.0, -11.1, -9.7, -8.9))
K6 = _sz((0, 0, 0, 0, 0, 0, 0, 0, .5, 2.6, 5.6, 8.2, 10.2, 11.5, 12.3),
         (-28, -28.4, -28.6, -28.6, -28.4, -27.8, -26.6, -24.4, -21.6, -19.4, -16.6, -13.8, -11.5, -9.8, -9.0))

poklad = splot((K1, K2), (0, 1), 1, (XR, XT))               # wierzch pancerza, do ostrej linii ramienia
bok = splot((K2, K3), (0, 1), 1, (XR, XT))                  # pochyła burta nad pasem okien
spod = splot((K4, K5, K6), (0, .52, 1), 1, (XR, XT))        # dolny pancerz
sciana = splot((K1, K6), (0, 1), -1, (XO, XT))              # wewnętrzna ściana ostrza

# ---------------- biodro: osobna skorupa nad silnikiem. u: 0 krawędź wlotu, 1 rufa. Wierzch kończy się ostrym ramieniem, niżej stroma burta
UB = (0, .3, .65, 1)
_R = [(-57, 44.0, 20.4), (-76, 50.6, 23.4), (-100, 55.2, 23.6), (-125, 54.0, 19.4)]          # ramię
biodro = siec([
    [(-43, 11.6, 20.6), (-49, 27.0, 24.0), _R[0]],
    [(-66, 12.6, 23.2), (-70, 31.0, 27.4), _R[1]],
    [(-96, 13.0, 23.6), (-98, 34.4, 28.4), _R[2]],
    [(-124, 12.0, 19.0), (-121, 34.6, 24.8), _R[3]]], UB, (0, .52, 1), -1)
biodro_b = siec([
    [_R[0], (-62, 51.0, 14.8), (-66, 54.6, 8.4)],
    [_R[1], (-79, 57.4, 16.4), (-82, 60.8, 8.8)],
    [_R[2], (-102, 62.2, 16.0), (-104, 65.6, 8.2)],
    [_R[3], (-129, 60.2, 12.2), (-134, 63.0, 5.0)]], UB, (0, .5, 1), -1)
biodro_d = siec([
    [(-65, 53.2, -6.0), (-58, 45.0, -16.0), (-50, 29.0, -23.4), (-44, 12.0, -26.6)],
    [(-81, 59.4, -6.6), (-77, 50.4, -18.8), (-71, 32.0, -25.8), (-66, 12.0, -27.4)],
    [(-103, 64.2, -7.2), (-101, 55.0, -19.6), (-98, 35.4, -26.0), (-96, 11.0, -25.4)],
    [(-131, 61.8, -7.8), (-124, 53.8, -18.0), (-120, 36.0, -23.4), (-122, 10.0, -19.4)]], UB, (0, .42, .78, 1), -1)

# ---------------- grzbiet: podniesiony pokład na osi, z przodu klin nad rozcięciem
_G = (-126, -98, -64, -30, 0, 24, 44, 58, 67)
G0 = szyna(list(zip(_G, [0] * 9, (20.6, 26.8, 25.4, 22.4, 22.6, 22.8, 22.0, 19.6, 16.0))))
G1 = szyna(list(zip(_G, (10.6, 12.6, 12.0, 10.8, 10.8, 10.6, 9.0, 5.2, .6), (19.6, 25.8, 24.4, 21.4, 21.6, 21.8, 21.0, 18.8, 15.6))))
G2 = szyna(list(zip(_G, (12.0, 14.2, 13.6, 12.2, 12.2, 12.0, 10.4, 6.4, 1.0), (15, 20, 20, 16, 16.6, 17, 16.4, 15, 12.6))))
grzbiet = splot((G0, G1), (0, 1), 1, (_G[0], _G[-1]))
grzbiet_b = splot((G1, G2), (0, 1), 1, (_G[0], _G[-1]))
RDZEN = (-34.0, -4.0)                       # odsłonięty reaktor w talii: zakres x

# ---------------- rufa między silnikami: ogon kadłuba z lekko podniesioną krawędzią i galerią okien na końcu
RUFA = [  # x, połowa szerokości góry, z góry, połowa szerokości dołu, z dołu, z stępki
    (-104, 12.6, 24.4, 11.4, -22.4, -24.6), (-118, 11.6, 21.4, 10.2, -19.6, -21.4), (-132, 10.6, 18.8, 8.6, -15.2, -16.6),
    (-144, 10.0, 17.8, 7.2, -10.6, -11.6), (-151, 10.2, 18.4, 6.6, -8.4, -9.2)][::-1]
stepka = splot((szyna([(-106, 0, -24.4), (-84, 0, -27.0), (-60, 0, -28.6)]), szyna([(-106, 12.6, -22.0), (-84, 13.4, -25.2), (-60, 13.4, -26.4)])), (0, 1), -1, (-105.0, -62.0))
