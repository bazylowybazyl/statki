# MIARY RINGU DO ZIEMI. Kilometry. Układ rozwinięty: s wzdłuż obwodu od R01 z ruchem w kanale, b od osi kanału ku kosmosowi, z ku górnej krawędzi (0).
# Liczby kształtu z src/game/ringSzeroki/wymiary.js i src/game/tor21/lad21.js. Scena stoi w osiach miejsca s0: X wzdłuż ringu, Y ku kosmosowi, Z w górę.
import numpy as np

R, ZIEMIA = 6721.0, 6371.0
OBWOD = 2 * np.pi * R
KROK = OBWOD / 22320                              # przęsło portu: 1,892 km
LICO, PLECY, DOL, GORA = -6.0, 4.0, -150.0, -4.33
KAT_R01, KAT_SLONCA = 1.0044487790733472, 1.9244487790733473     # stan świata ze zrzutów gry (widoki/raport.json)

# ── Rytm projektu ──
ILE_KLAMER = 72
KLAMRA = 310 * KROK                                # 586,5 km: przy 90 km/s jedna co 6,5 s
ZEBRO = KLAMRA / 20                                # 29,3 km: na odnodze (10 km/s) jedno żebro co 3 s
KLAMRA_S0 = 2060.03 + 4.5 * ZEBRO                  # faza: brama odnogi wypada w połowie przęsła dolnej ściany, żadna klamra nie trafia w wyspę miasta
S_BRAMY, S_POWROT = 2060.0, 2460.0                 # przewroty odnogi przez dolną krawędź
TOR_B, TOR_Z = -14.8, -75.0
ODNOGA_LAD, ODNOGA_R, ODNOGA_Z = -10.2, 13.5, -152.4
ODNOGA_PLECY = ODNOGA_LAD + 2 * ODNOGA_R           # 16,8


class Miejsce:
    """Układ sceny wokół punktu (s0, b0, z0). Liczy w podwójnej precyzji, do Blendera idą małe liczby."""
    def __init__(self, s0, b0=0.0, z0=0.0):
        self.s0, self.p0 = float(s0), np.array([0.0, R + b0, z0])

    def __call__(self, s, b, z):
        a = (np.asarray(s, float) - self.s0) / R; r = R + np.asarray(b, float)
        return np.stack(np.broadcast_arrays(r * np.sin(a), r * np.cos(a), np.asarray(z, float)), -1) - self.p0

    def p(self, q): q = np.asarray(q, float); return self(q[..., 0], q[..., 1], q[..., 2])

    def kier(self, s, ds, db, dz):
        """Wektor zapisany w osiach ringu przy s → osie sceny."""
        a = (s - self.s0) / R; c, n = np.cos(a), np.sin(a)
        return np.array([ds * c + db * n, -ds * n + db * c, dz], float)

    def macierz(self, s, b=0.0, z=0.0, baza=None):
        """4 × 4 dla bryły w osiach (s, b, z) postawionej przy s. `baza`: dodatkowa macierz 3 × 3 (kolumny w osiach ringu)."""
        a = (s - self.s0) / R; c, n = np.cos(a), np.sin(a); M = np.eye(4); O = np.array([[c, n, 0], [-n, c, 0], [0, 0, 1.0]])
        M[:3, :3] = O if baza is None else O @ np.asarray(baza, float); M[:3, 3] = self(s, b, z); return M

    @property
    def ziemia(self): return -self.p0                # środek Ziemi leży na wysokości z = 0

    def slonce(self):
        """Kierunek ku Słońcu. Kąt na obręczy maleje z drogą s, Słońce leży w płaszczyźnie ringu."""
        d = KAT_SLONCA - (KAT_R01 - self.s0 / R); return np.array([-np.sin(d), np.cos(d), 0.0])


def klamry(s0, ile):
    k = round((s0 - KLAMRA_S0) / KLAMRA); return [KLAMRA_S0 + (k + i) * KLAMRA for i in range(-ile, ile + 1)]


def zebra(s0, zasieg):
    a, b = np.ceil((s0 - zasieg - KLAMRA_S0) / ZEBRO), np.floor((s0 + zasieg - KLAMRA_S0) / ZEBRO)
    return [(KLAMRA_S0 + i * ZEBRO, int(i) % 20) for i in np.arange(a, b + 1)]
