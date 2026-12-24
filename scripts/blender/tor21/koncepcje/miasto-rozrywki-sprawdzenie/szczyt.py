# Wycieki i najwyższe lustro palmy z bliska (siatka 2 m).
import sys
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
sys.path[:0] = [str(Path(__file__).resolve().parent.parent / 'miasto-rozrywki')]
import uklad as U
def mapa(u0, u1, v0, v1, kr=2.0): u, v = np.meshgrid(np.arange(u0, u1, kr), np.arange(v0, v1, kr), indexing='ij'); return u, v, U.opisz(u, v)
u, v, o = mapa(2000, 3000, 0, 520); wo = o['brzeg'] <= 0; r = -o['grani']
for k in (8, 7, 6, 5): m = (o['woda'] == k); print(f'pole lustra {k}: razem {m.sum() * 4 * 2 / 1e4:.1f} ha, z czego woda {(m & wo).sum() * 8 / 1e4:.2f} ha; odległość od krawędzi szczytu {r[m].min():.0f}…{r[m].max():.0f} m, mediana {np.median(r[m]):.0f}')
# wycieki
u, v, o = mapa(-1500, 2150, 100, 1850, 4.0); lad = o['brzeg'] > 0; hw = U.h_basenu(o['woda']); hl = np.where(o['plaza'], np.where(o['woda'] > 0, hw + 4, 17.), np.where(o['wierzch'] > 0, U.h_pietra(o['wierzch']), U.H_PLAZY)); W = []
for os in (0, 1):
    a = tuple(slice(None, -1) if i == os else slice(None) for i in (0, 1)); b = tuple(slice(1, None) if i == os else slice(None) for i in (0, 1))
    for p, q in ((a, b), (b, a)):
        m = ~lad[p] & lad[q] & (hl[q] < hw[p] - .5); W += list(zip(u[p][m], v[p][m], hw[p][m], hl[q][m], o['woda'][q][m], o['plaza'][q][m], o['bok'][q][m], o['t'][q][m]))
W = np.array(W, float); print('par', len(W), 'na plaży', int(W[:, 5].sum())); g = np.unique(np.round(W[:, :2] / 60), axis=0, return_index=True)[1]
for q in W[g][:30]: print(np.round(q, 2))
