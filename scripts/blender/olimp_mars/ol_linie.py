"""Linie superkapitału Marsa („Olimp”). Każda szyna to krzywa kadłuba lewej burty jako funkcja x (przekroje w płaszczyznach x = const).

Przekrój od osi: KAN (brzeg kanału superlasera), GRZ i BRK (wewnętrzny i zewnętrzny brzeg pokładu dział), ROW_G i ROW_D (brzegi ciemnego
rowu burtowego), OBL (obło), KIL (dolny brzeg ramienia przy kanale).

Kształt jak u reszty floty Marsa: proste bloki ze ścięciami, nie krzywizny (użytkownik 2026-12-27: „ksztalt jest niedopracowany”). Od dziobu:
ścięty nos, niski blok dziobowy, rampa, szeroki blok barkowy z płaskim pokładem dział, talia i rufa. Między ramionami bloku dziobowego
nie ma nic poza lufą superlasera: ani stępki, ani brody (użytkownik: „koniecznie bez tego prostokąta pod laserem”).
"""
import numpy as np

from powierzchnie import Krzywa

DZIOB, RUFA = 2770.0, -2050.0                                # końce kadłuba bez dysz
XK = (RUFA, DZIOB)
_X = np.linspace(RUFA, DZIOB, 483)                          # co 10 j., żeby załamania zostały ostre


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


# Załamania burty: nos / blok dziobowy / rampa / blok barkowy / ścięcie / talia. Na nich kończą się przęsła pancerza.
NOS, RAMPA, BARK, SCIECIE_, TALIA = 2420.0, 1660.0, 1240.0, -90.0, -460.0
_R = 20                                                      # zaokrąglenie załamań

KAN = szyna([(-2050, 96, 212), (-1400, 96, 266), (-760, 96, 296), (TALIA, 98, 302), (-230, 100, 300), (SCIECIE_, 104, 252), (BARK, 108, 250), (RAMPA, 116, 156), (NOS, 126, 146), (2700, 152, 88)], _R)
GRZ = szyna([(-2050, 262, 246), (-1400, 300, 300), (-760, 318, 330), (TALIA, 250, 322), (SCIECIE_, 188, 306), (BARK, 188, 300), (RAMPA, 188, 206), (NOS, 200, 192), (2700, 212, 118)], _R)
BRK = szyna([(-2050, 430, 160), (-1400, 460, 186), (-760, 505, 204), (TALIA, 540, 256), (SCIECIE_, 872, 292), (BARK, 846, 286), (RAMPA, 520, 196), (NOS, 446, 180), (2700, 300, 108)], _R)
ROW_G = szyna([(-2050, 520, 54), (-1100, 558, 72), (-760, 612, 76), (TALIA, 652, 84), (SCIECIE_, 1016, 112), (BARK, 986, 108), (RAMPA, 660, 66), (NOS, 566, 50), (2700, 372, 22)], _R)
ROW_D = szyna([(-2050, 512, -60), (-1100, 550, -66), (-760, 602, -68), (TALIA, 642, -72), (SCIECIE_, 1006, -86), (BARK, 976, -84), (RAMPA, 650, -66), (NOS, 556, -56), (2700, 364, -48)], _R)
OBL = szyna([(-2050, 310, -176), (-1100, 372, -246), (-760, 420, -262), (TALIA, 470, -276), (SCIECIE_, 716, -286), (BARK, 690, -250), (RAMPA, 470, -190), (NOS, 392, -144), (2700, 270, -108)], _R)
KIL = szyna([(-2050, 118, -214), (-1100, 138, -308), (-760, 146, -326), (TALIA, 152, -334), (SCIECIE_, 154, -334), (BARK, 140, -262), (RAMPA, 128, -198), (NOS, 134, -150), (2700, 156, -112)], _R)

# Czterolufowe wieże: (x, y). Na bloku barkowym stoją schodkowo, jak grot strzały: każda ma własny tor strzału obok poprzedniej, więc wszystkie
# siedzą równo z pokładem. Piąta para jest na niższym bloku dziobowym, blok barkowy strzela ponad nią.
# ODSTĘP: na płaskim pokładzie lufy obracają się na wysokości sąsiednich wież, więc środki dzieli co najmniej zasięg luf i narożnik
# wieży (SK4 · (328 + 119) = 367 j.). Małe działka też stoją poza kołem obrotu luf (269 j.), pilnuje tego `sprawdz` w `ol_bron.py`.
SK4 = .82                                                    # wielkość czterolufowej wieży wobec jej modelu
WIEZE4 = ((1960.0, 330.0), (1075.0, 312.0), (735.0, 457.0), (395.0, 602.0), (55.0, 747.0))
WIEZE4_D = ((560.0, 430.0),)                                 # pod blokiem barkowym

# Superlaser: jedna prosta oś przez cały okręt. Wylot stoi w głębi, między ramionami dziobu.
OS_Z = 0.0
LUFA_R = 80.0
WYLOT = 2440.0                                               # czoło lufy; dalej ramiona są już osobno
KANAL = (-40.0, 2440.0)                                      # odcinek, na którym kanał jest otwarty od góry

# Gondola na biodrze: osiem krawędzi od wewnętrznej góry przez grzbiet, burtę i spód: (y, z) na wlocie i na rufie, x krawędzi wlotu.
# Wlot jest ścięty na skos, a rufa zbiega się dopiero przy dyszy, więc z góry gondola jest wydłużonym sześciokątem jak na okręcie klasy Capital.
GON_P = ((450, 192), (704, 234), (948, 190), (1100, 76), (1092, -66), (908, -186), (640, -222), (408, -196))
GON_X = (-600, -690, -870, -985, -1010, -960, -860, -760)
GON_R = ((476, 164), (716, 190), (874, 152), (960, 66), (954, -58), (840, -150), (650, -176), (452, -160))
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
BECZKI = [((-2205.0, 722.0, 4.0), 122.0, 330.0)]
KOREKTORY = [((-2222.0, 534.0, 74.0), 32.0, 92.0), ((-2222.0, 534.0, -70.0), 32.0, 92.0)]
# Strugi silników do ujęć: (wylot, promień, ile razy wyższa niż szersza, długość).
STRUGI = [((x - .8 * L, y, z), a, b / a, 1150.0) for (x, y, z), a, b, _, L in SZCZELINY] + [((x - .8 * L, y, z), r * .8, 1.0, 900.0) for (x, y, z), r, L in BECZKI] \
    + [((x - .8 * L, y, z), r * .8, 1.0, 260.0) for (x, y, z), r, L in KOREKTORY]


def przy(k, x):
    """Punkt szyny w danym x."""
    return k(np.array(float(x)))
