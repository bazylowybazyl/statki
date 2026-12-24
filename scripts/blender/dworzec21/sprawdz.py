# Kontrola siatek dworca (sam numpy): zwrot ścian (objętość i zgodność normalnych), NaN, wymiary, budżet. python scripts/blender/dworzec21/sprawdz.py
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import barwy


def raport(nazwa, b):
    P, N, I, M = b.gotowe(1); a, c, d = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; n = np.cross(c - a, d - a); q = np.linalg.norm(n, axis=1); w = q > 1e-7; zg = (np.einsum('ij,ij->i', n, N[I[:, 0]] + N[I[:, 1]] + N[I[:, 2]]) > 0)[w].mean()
    s = (P.min(0) + P.max(0)) / 2; v = np.einsum('ij,ij->i', a - s, np.cross(c - s, d - s)).sum() / 6; print(f'{nazwa:22s} {len(I):7d} tr  zgodne {zg:.4f}  objętość {v:14.0f}  NaN {int(np.isnan(P).sum() + np.isnan(N).sum())}  ' + ' '.join(f'{x:.0f}…{y:.0f}' for x, y in zip(P.min(0), P.max(0)))); return zg


if __name__ == '__main__':
    import hala, koniec, molo, pociag, sciana, taras, wieza
    import drobne as D
    for n, f in {'wagon': lambda: pociag.wagon(2), 'człon': lambda: pociag.czlo(2), 'latarnia': D.latarnia, 'ławka': D.lawka, 'donica': D.donica, 'kiosk': D.kiosk, 'zegar': D.zegar_peronowy, 'ściana': lambda: sciana.sciana(), 'loggia': lambda: sciana.sciana('loggia'), 'meble': sciana.meble, 'wieża': lambda: wieza.wieza(),
                 'hala': lambda: hala.hala(), 'czoło hali': hala.czolo_hali, 'taras rotunda': lambda: taras.taras('rotunda'), 'taras ogrody': lambda: taras.taras('ogrody'), 'molo': molo.molo, 'koniec': koniec.koniec}.items(): raport(n, f())
