# WARSZTAT MIASTA WOJSKOWEGO: ścieżki, osie i przeliczenia. Bryły i tworzywa ringu bierze z `ring_tn`, żeby miasto, stocznia i ring były jedną rodziną.
# OSIE MIASTA (metry): x wzdłuż obwodu od środka miasta ku R01, y w poprzek ringu (0 na torze szybkiej kolei, + ku portowi), h nad zerem lądu, w górę ku Ziemi.
# SCENA (kilometry) ma osie projektu ringu: X wzdłuż, Y ku kosmosowi, Z ku portowi. Środek sceny leży na torze w środku miasta, h = 0.
import json
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
for p in (TU.parent / 'tor21/wspolne', TU.parent / 'ring_tn', TU): sys.path.insert(0, str(p))
from blokada import Blokada, MiejsceBudowy, wspolne_repo                                    # noqa: E402,F401
from miara import R, Miejsce                                                              # noqa: E402

GRA = wspolne_repo(); WY = GRA / '.tmp/miasto-wojskowe'; DANE = WY / 'dane'
S0, B0, Z0 = -900.0, -6.0, -75.0                    # środek miasta: droga od R01, bok, z [km]
RL = R + B0                                         # promień zera lądu [km]
MIEJSCE = Miejsce(S0, B0, Z0)


def scena(P):
    """Osie miasta [m] → scena [km], z krzywizną obręczy: ku bokom ląd się wznosi."""
    P = np.asarray(P, float); a = P[..., 0] * .001 / RL; r = RL - P[..., 2] * .001; return np.stack([r * np.sin(a), r * np.cos(a) - RL, P[..., 1] * .001], -1)


def baza(x, kat=0.0, skala=.001):
    """Macierz 3 × 3 budynku (x, y, z w górę, metry) stojącego w x miasta i obróconego o `kat` wokół pionu."""
    c, s = np.cos(kat), np.sin(kat); a = x * .001 / RL; ca, sa = np.cos(a), np.sin(a); E = np.array([[ca, 0, -sa], [-sa, 0, -ca], [0, 1, 0]])      # kolumny: wzdłuż, w poprzek, w górę
    return E @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) * skala


def macierz(x, y, h, kat=0.0, skala=.001): M = np.eye(4); M[:3, :3] = baza(x, kat, skala); M[:3, 3] = scena(np.array([x, y, h])); return M


def miasto(): return json.loads((DANE / 'miasto.json').read_text(encoding='utf-8'))
