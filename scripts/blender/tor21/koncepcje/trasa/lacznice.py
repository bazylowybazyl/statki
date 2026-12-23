# ŁĄCZNICE: małe rozjazdy dolnego pasa do dworców po stronie planety. Lustro src/game/tor21/lacznice21.js: te same liczby i wzór (test
# `tor21Obwod`). Tu sama droga i jej rama dla `wiraz.postaw`; bryły dworców i dźwigara: `lacznice_bryly.py`.
import math
import numpy as np
import baza
import obwod

LACZNICE = (217, 452, 575)                           # przęsła, w których stoją dworce
RAMIE, PROSTO, BOK, GORA, NAD = 22, 1.5, -4300.0, 1450.0, 2.5
RAMIE_PRZESEL = 23


def waga(ds):
    """0 — szyna na dolnym pasie, 1 — przy dworcu. `ds` [m] od środka dworca."""
    t = np.clip(1 - (np.abs(np.asarray(ds, float)) - PROSTO * baza.KROK) / (RAMIE * baza.KROK), 0, 1); return t * t * t * (t * (6 * t - 15) + 10)


def poza(ds):
    """(y, z) osi szyny względem osi toru; z od osi pasów."""
    w = waga(ds); return obwod.Y_DOLNY + BOK * w, obwod.Z_DOLNY + NAD + (GORA - NAD) * w


class Droga:
    """Łącznica w układzie miejsca, z tym samym wejściem co `wiraz.Droga`: `u` to droga ringu [m]."""
    def __init__(s, srodek, miejsce=None):
        s.s0 = (srodek + .5) * baza.KROK; s.m = baza.MIEJSCA[miejsce or baza.S.miejsce] * 1000; s.krok = baza.KROK; s.o = type('o', (), dict(dl=1e9))

    def ramy(s, u):
        u = np.asarray(u, float); f = lambda q: poza(q - s.s0); y, z = f(u); (ya, za), (yb, zb) = f(u - 5), f(u + 5); R = baza.R_RINGU; a = (u - s.m) / R; r = R + y
        P = np.stack([r * np.sin(a), r * np.cos(a) - R, baza.Z_TUNELU + z], 1); w = np.stack([np.sin(a), np.cos(a), 0 * a], 1); p = np.stack([np.cos(a), -np.sin(a), 0 * a], 1); g = np.array([0, 0, 1.0])
        F = p + w * ((yb - ya) / 10)[:, None] + g * ((zb - za) / 10)[:, None]; F /= np.linalg.norm(F, axis=1)[:, None]; Le = np.cross(g, F); Le /= np.linalg.norm(Le, axis=1)[:, None]; return P, F, Le, np.cross(F, Le)

    def macierz(s, u):
        P, F, Le, G = (q[0] for q in s.ramy([u])); m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = F, Le, G, P; return m


def szyna():
    """Przęsło szyny małego pasa w osi części."""
    import powrot
    import siatki as R
    import szyny
    powrot._mala(0.0, szyny.CEWKI_ODKRYTE); return R.czesc('Łącznica · szyna', 'przeslo', szyny=True)
