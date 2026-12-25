"""Linie superkapitału Marsa („Olimp”). Każda szyna to krzywa kadłuba lewej burty jako funkcja x (przekroje w płaszczyznach x = const).

Przekrój od osi: KAN (brzeg kanału superlasera), GRZ (grzbiet błotnika, na nim stoją wieże), BRK (bark), ROW_G i ROW_D (brzegi ciemnego
rowu burtowego), OBL (obło), KIL (brzeg stępki). Linie są proste jak od linijki, a załamania miękkie: ostre płaszczyzny, płynny bieg.
"""
import numpy as np

from powierzchnie import Krzywa

DZIOB, RUFA = 2770.0, -2050.0                                # końce kadłuba bez dysz
XK = (RUFA, DZIOB)
_X = np.linspace(RUFA, DZIOB, 141)


def miekko(tab, r=95.0, x=_X):
    """Łamana przez punkty (x, wartości…) z załamaniami zaokrąglonymi na długości około 2r."""
    t = np.array(sorted(tab), float)
    q = np.linspace(-2.2, 2.2, 45)
    w = np.exp(-q * q)
    w /= w.sum()
    kr = [np.r_[t[0, k] - (t[1, k] - t[0, k]) * 9, t[:, k], t[-1, k] + (t[-1, k] - t[-2, k]) * 9] for k in range(t.shape[1])]
    return np.stack([sum(a * np.interp(x + b * r, kr[0], kr[k]) for a, b in zip(w, q)) for k in range(1, t.shape[1])], -1)


def szyna(tab, r=95.0):
    return Krzywa(np.c_[_X, miekko(tab, r)], _X)


KAN = szyna([(-2050, 96, 212), (-1400, 96, 266), (-700, 96, 296), (-230, 97, 296), (-10, 98, 204), (500, 99, 172), (1300, 104, 122), (2100, 110, 72), (2430, 114, 54), (2700, 120, 34)], 80)
GRZ = szyna([(-2050, 262, 246), (-1400, 300, 300), (-700, 322, 330), (-100, 330, 326), (500, 316, 292), (1300, 268, 218), (2100, 222, 128), (2430, 202, 90), (2700, 178, 50)], 80)
BRK = szyna([(-2050, 430, 160), (-1400, 460, 186), (-760, 505, 204), (-180, 606, 208), (420, 590, 186), (1500, 385, 108), (2430, 262, 44), (2700, 200, 22)], 80)
ROW_G = szyna([(-2050, 520, 54), (-1100, 558, 72), (-760, 612, 76), (-180, 762, 80), (420, 742, 70), (1500, 474, 36), (2430, 300, 2), (2700, 212, -10)], 80)
ROW_D = szyna([(-2050, 512, -60), (-1100, 550, -66), (-760, 602, -68), (-180, 750, -68), (420, 730, -64), (1500, 464, -52), (2430, 292, -46), (2700, 206, -44)], 80)
OBL = szyna([(-2050, 310, -176), (-1100, 372, -246), (-760, 420, -262), (-180, 492, -268), (420, 476, -244), (1500, 318, -158), (2430, 220, -104), (2700, 176, -84)], 80)
KIL = szyna([(-2050, 118, -214), (-1100, 138, -308), (-760, 146, -326), (-180, 156, -336), (420, 146, -300), (1500, 122, -194), (2700, 124, -98)])

# Superlaser: jedna prosta oś przez cały okręt. Wylot stoi w głębi, między ramionami dziobu.
OS_Z = 0.0
LUFA_R = 80.0
WYLOT = 2440.0                                               # czoło lufy; dalej ramiona są już osobno
KANAL = (-40.0, 2440.0)                                      # odcinek, na którym kanał jest otwarty od góry

# Gondola na biodrze: osiem krawędzi od wewnętrznej góry przez grzbiet, burtę i spód: (y, z) na wlocie i na rufie, x krawędzi wlotu.
# Wlot jest ścięty na skos, a rufa zbiega się dopiero przy dyszy, więc z góry gondola jest wydłużonym sześciokątem jak na okręcie klasy Capital.
GON_P = ((430, 192), (640, 220), (812, 176), (912, 68), (904, -62), (776, -176), (560, -214), (390, -196))
GON_X = (-600, -690, -870, -985, -1010, -960, -860, -760)
GON_R = ((446, 164), (628, 184), (738, 148), (796, 64), (790, -56), (708, -144), (560, -172), (420, -160))
GON_K = -2235.0


def gondola():
    """Osiem szyn gondoli, parametr od wlotu (0) do rufy (1)."""
    s = np.linspace(0, 1, 49)
    k = miekko([(-1, 0), (0, 0), (.70, .10), (1, 1), (1.4, 2.2)], .05, s)
    w = []
    for (y, z), x, (yr, zr) in zip(GON_P, GON_X, GON_R):
        w.append(Krzywa(np.c_[x + (GON_K - x) * s, np.array([[y, z]]) + (np.array([[yr, zr]]) - np.array([[y, z]])) * k], s))
    return w


# Wyloty dysz: szczeliny w rufie (środek, połowa szerokości, połowa wysokości, promień naroża, długość) i beczki w gondolach (środek, promień, długość).
SZCZELINY = [((RUFA, 112.0, 14.0), 78.0, 176.0, 34.0, 250.0), ((RUFA, 304.0, 0.0), 70.0, 142.0, 32.0, 200.0)]
BECZKI = [((-2205.0, 616.0, 4.0), 122.0, 330.0)]
KOREKTORY = [((-2222.0, 466.0, 74.0), 32.0, 92.0), ((-2222.0, 466.0, -70.0), 32.0, 92.0)]
# Strugi silników do ujęć: (wylot, promień, ile razy wyższa niż szersza, długość).
STRUGI = [((x - .8 * L, y, z), a, b / a, 1150.0) for (x, y, z), a, b, _, L in SZCZELINY] + [((x - .8 * L, y, z), r * .8, 1.0, 900.0) for (x, y, z), r, L in BECZKI] \
    + [((x - .8 * L, y, z), r * .8, 1.0, 260.0) for (x, y, z), r, L in KOREKTORY]


def przy(k, x):
    """Punkt szyny w danym x."""
    return k(np.array(float(x)))
