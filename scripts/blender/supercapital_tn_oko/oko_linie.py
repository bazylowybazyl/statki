"""Linie teoretyczne okrętu-oka: szyny, z których powstają wszystkie powierzchnie. Lewa burta, x rośnie ku dziobowi.

Okręt rozcina wzdłuż osi świetlna szczelina, która na środku otwiera się w oko. Lewy i prawy kadłub są jak powieki: schodzą się
w podwójnym ostrzu dziobu i nad grotem pięciu silników. W oku leży tęczówka (reaktor pierścieniowy), przed nią pokład startowy,
za nią przewody mocy. Pod spodem oba kadłuby łączy płytka soczewka dna.
"""
import numpy as np

from powierzchnie import Krzywa, Pow, szyna

R_TECZ = 208.0                              # promień tęczówki razem z obręczą
DZIOB, RUFA = 897.0, -800.0                 # końce poszycia na osi
KACIK_D, KACIK_R = 570.0, -486.0            # tu oko przechodzi w szczelinę
Z_POKLAD = -30.0                            # pokład startowy między powiekami

# ---------------- powieka: przekrój od brzegu szczeliny (I) przez pokład i bark do krawędzi ostrza (E)
I = szyna([(900, 2.5, -14), (840, 5, -3), (760, 8, 9), (660, 11.5, 22), (610, 15, 27), (560, 24, 32), (500, 43, 37), (420, 81, 44), (320, 127, 53),
           (220, 166, 62), (120, 195, 69), (30, 208, 72), (-60, 208, 73), (-150, 196, 72), (-240, 169, 70), (-330, 127, 69), (-400, 84, 69),
           (-450, 47, 70), (-490, 25, 71), (-530, 16, 71), (-600, 13, 70), (-700, 12, 67), (-800, 11, 60), (-860, 11, 55)])
B = szyna([(900, 3.3, -14.2), (840, 8.4, -2.4), (760, 17.5, 10), (660, 33, 24), (560, 63, 38), (420, 122, 54), (240, 196, 76), (70, 239, 89),
           (-100, 254, 94), (-260, 236, 94), (-400, 178, 91), (-520, 122, 85), (-600, 104, 81), (-700, 94, 75), (-800, 86, 66), (-860, 82, 60)])
C = szyna([(900, 4.2, -14.8), (840, 12, -5), (760, 28, 5), (660, 56, 17), (560, 100, 30), (420, 166, 47), (240, 238, 67), (70, 281, 80),
           (-100, 297, 84), (-260, 291, 84), (-400, 264, 82), (-520, 232, 77), (-600, 214, 72), (-700, 200, 65), (-800, 190, 56), (-860, 186, 50)])
D = szyna([(900, 5.2, -15.8), (840, 15.6, -9.5), (760, 36.5, -3), (660, 73, 5), (560, 124, 12), (420, 192, 21), (240, 262, 31), (70, 306, 39),
           (-100, 321, 42), (-260, 317, 41), (-400, 300, 38), (-520, 279, 33), (-600, 268, 28), (-700, 264, 20), (-800, 264, 11), (-860, 265, 6)])
E = szyna([(900, 6, -17), (840, 19, -15), (760, 45, -12), (660, 90, -8), (540, 156, -3), (400, 228, 1), (240, 292, 4), (70, 336, 6),
           (-100, 352, 6), (-260, 349, 4), (-400, 335, 1), (-520, 319, -2), (-620, 309, -4), (-700, 308, -6), (-800, 315, -7), (-860, 322, -7)])


def splot(szyny, wezly, u, znak=1):
    """Powierzchnia przez szyny: w każdym przekroju x gładka krzywa przez ich punkty (v = 0 pierwsza szyna, 1 ostatnia)."""
    baza = Krzywa(np.eye(len(szyny)), wezly)

    def f(x, v):
        w = baza(v)
        return sum(w[..., i:i + 1] * s(x) for i, s in enumerate(szyny))
    return Pow(f, znak, u)


powieka = splot((I, B, C, D, E), (0, .27, .55, .80, 1), (RUFA, DZIOB))

# ---------------- spód: od krawędzi ostrza do stępki, płytka soczewka
EL = szyna([(900, 5.6, -20), (840, 17.5, -23), (760, 42, -26), (660, 86, -27), (540, 151, -25), (400, 222, -21), (240, 286, -18), (70, 330, -16),
            (-100, 346, -16), (-260, 343, -18), (-400, 329, -21), (-520, 313, -24), (-620, 303, -25), (-700, 304, -21), (-800, 314, -11), (-860, 321, -9)])
G1 = szyna([(900, 4, -21), (840, 13, -30), (760, 32, -38), (660, 69, -45), (540, 121, -51), (400, 178, -55), (240, 231, -59), (70, 268, -62),
            (-100, 280, -64), (-260, 277, -66), (-400, 264, -68), (-520, 247, -68), (-620, 236, -65), (-700, 232, -60), (-800, 232, -52), (-860, 234, -46)])
G2 = szyna([(900, 2, -22), (840, 7, -36), (760, 18, -48), (660, 39, -60), (540, 69, -72), (400, 101, -84), (240, 131, -94), (70, 151, -101),
            (-100, 158, -104), (-260, 157, -104), (-400, 150, -101), (-520, 140, -95), (-620, 130, -88), (-700, 124, -80), (-800, 118, -69), (-860, 116, -62)])
K = szyna([(900, 0, -22), (840, 0, -39), (760, 0, -53), (660, 0, -67), (540, 0, -82), (400, 0, -96), (240, 0, -108), (70, 0, -115),
           (-100, 0, -118), (-260, 0, -117), (-400, 0, -112), (-520, 0, -104), (-620, 0, -95), (-700, 0, -86), (-800, 0, -74), (-860, 0, -66)])
dno = splot((EL, G1, G2, K), (0, .30, .66, 1), (RUFA, DZIOB))

# ---------------- rufa: grot z pięciu silników między zadziorami burt
SILNIKI = [((-672, 0, 0), 64, 190), ((-588, 126, 0), 56, 176), ((-500, 233, -7), 46, 162)]      # początek osi, promień, długość
GROT = .78                                  # skos tylnej krawędzi: o ile x rośnie na jednostkę y
Y_GROT = 283.0                              # tu tylna krawędź dochodzi do zadzioru
X_GROT = RUFA + Y_GROT * GROT               # nasada zadzioru
ZADZIOR = -792.0                            # czub zadzioru


def tyl(S):
    """Tylna krawędź poszycia powierzchni S jako funkcja v: prosta w planie od osi w bok ku dziobowi."""
    v = np.linspace(0, 1, 200)
    x = np.full(200, X_GROT)
    for _ in range(12):
        x = RUFA + np.minimum(S.f(x, v)[..., 1], Y_GROT) * GROT
    return lambda q: np.interp(np.asarray(q, float), v, x)


def v_z_y(S, yf, rosnie=True):
    """v, przy którym powierzchnia S ma w przekroju x zadany y (funkcja x)."""
    v = np.linspace(0, 1, 160)

    def g(x):
        x = np.asarray(x, float)
        q = np.atleast_1d(x).ravel()
        y = yf(q)
        Y = S.f(np.repeat(q[:, None], 160, 1), np.repeat(v[None], len(q), 0))[..., 1]
        w = np.array([np.interp(yy, r, v) if rosnie else np.interp(yy, r[::-1], v[::-1]) for yy, r in zip(y, Y)])
        return w.reshape(np.shape(x))
    return g


def y_zadzioru(x):
    """Wewnętrzna krawędź zadzioru w planie."""
    return np.interp(np.asarray(x, float), [ZADZIOR, -722, -664, X_GROT + 14], [313.6, 295, 285, Y_GROT - 2])


def szer(x):
    """Szerokość powieki w planie."""
    return (E(x) - I(x))[..., 1]
