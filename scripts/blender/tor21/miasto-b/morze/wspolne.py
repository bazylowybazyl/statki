# PALMA NOVA W GRZE · MORZE: ścieżki i uruchamianie modułów projektu bez Blendera. Wołają to wypiek.py i kontrola.py.
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
KORZEN = TU.parents[4]
PROJEKT = KORZEN / 'scripts/blender/tor21/koncepcje/miasto-rozrywki'
WYNIK = KORZEN / 'assets/terra-nova/miasto-b'
ROBOCZE = KORZEN / '.tmp/miasto-b/morze'
sys.dont_write_bytecode = True
for q in (str(PROJEKT.parents[1] / 'wspolne'), str(PROJEKT)):
    if q not in sys.path: sys.path.insert(0, q)
if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')

# Raster gruntu i brzegu: oczko 12 m, wiersz g = 0 leży dokładnie na linii tarasu.
KR, X0, G0, NX, NY = 12.0, -1500.0, -996.0, 3350, 1042


def siatka_mapy(): return X0 + KR * np.arange(NX), G0 + KR * np.arange(NY)


def rozmyj(a, r):
    """Średnia z kwadratu o boku 2r + 1, brzeg powtórzony."""
    for os_ in (0, 1):
        b = np.pad(a, [(r + 1, r) if q == os_ else (0, 0) for q in range(2)], 'edge').cumsum(os_, dtype=np.float64); n = a.shape[os_]
        a = (np.take(b, np.arange(2 * r + 1, 2 * r + 1 + n), os_) - np.take(b, np.arange(n), os_)) / (2 * r + 1)
    return a
