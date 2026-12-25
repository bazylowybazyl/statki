# Kontrola siatek (sam numpy): zwrot ścian, NaN, obrys, liczba trójkątów. python scripts/blender/lewa21/kontrola_siatek.py [id …]
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import barwy_lewa


def raport(nazwa, b):
    P, N, I, M = b.gotowe(1); a, c, d = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; n = np.cross(c - a, d - a); q = np.linalg.norm(n, axis=1); w = q > 1e-7; zg = (np.einsum('ij,ij->i', n, N[I[:, 0]] + N[I[:, 1]] + N[I[:, 2]]) > 0)[w].mean()
    szyb = np.isin(M[I[:, 0]], (barwy_lewa.barwy.SZYBA, barwy_lewa.barwy.GALERIA)).sum()
    print(f'{nazwa:24s} {len(I) - szyb:6d} tr + szyb {szyb:4d}  drzew {len(b.drzewa):3d}  zgodne {zg:.4f}  NaN {int(np.isnan(P).sum() + np.isnan(N).sum())}  ' + ' '.join(f'{x:.0f}…{y:.0f}' for x, y in zip(P.min(0), P.max(0)))); return zg


if __name__ == '__main__':
    import czesci
    for n, f in czesci.CZESCI.items():
        if len(sys.argv) < 2 or any(n.startswith(k) for k in sys.argv[1:]):
            for d in (2, 1, 0): raport(f'{n} {d}', f(d, 0))
