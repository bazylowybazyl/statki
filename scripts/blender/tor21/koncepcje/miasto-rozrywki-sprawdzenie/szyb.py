# Ile miejsca naprawdę ma okręt w Zapadlisku: rzut wszystkich brył i ścian z danego przedziału wysokości, największe wolne koło i prostokąt.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
M.atrapy()
import uklad as U, kolejka as F, bryly_kolejki as BK
from rysunek import trojkaty
K = M.klocki(); T = F.tor(); X = np.concatenate([K['p'], (T.P + T.U * -40).astype(np.float32), M.chmura(trojkaty(BK.maszty())[0], 9.0)[0]]); KR = 20.0; x = np.arange(6500, 13300, KR); g = np.arange(-1060, 3300, KR); XX, GG = np.meshgrid(x, g); q = U.zapad_q(XX, GG)
def odl(z):
    """Odległość do najbliższej zajętej komórki (dwa przebiegi, metryka euklidesowa po wierszach)."""
    n, m = z.shape; d = np.full(z.shape, 1e6); a = np.full(m, 1e6)
    for i in list(range(n)): a = np.where(z[i], 0, a + 1); d[i] = a
    a = np.full(m, 1e6)
    for i in range(n - 1, -1, -1): a = np.where(z[i], 0, a + 1); d[i] = np.minimum(d[i], a)
    j = np.arange(m); w = np.empty(z.shape)
    for i in range(n): w[i] = np.sqrt(((j[:, None] - j[None]) ** 2 + np.minimum(d[i], 1e4)[None] ** 2).min(1))
    return w * KR
for lo, hi in ((-1900, 26), (-1500, 26), (-1100, 26), (-560, 26), (-1900, -1500), (-300, 700)):
    m = (X[:, 2] > lo) & (X[:, 2] < hi) & (X[:, 0] > 6500) & (X[:, 0] < 13280) & (X[:, 1] > -1060) & (X[:, 1] < 3280); z = np.zeros(XX.shape, bool); z[((X[m, 1] + 1060) / KR).astype(int), ((X[m, 0] - 6500) / KR).astype(int)] = True
    if lo < 26 and hi <= 26:                                                  # ściany pięter (kontur elipsy) dla wysokości z przedziału
        r = min([p for (p, h0), top in zip(U.PIETRA, [26] + [h for _, h in U.PIETRA]) if h0 < hi and top > lo]); z |= (q > r) & (GG > -620)
    b = z.copy(); b[0] = True; d = odl(b); i = np.unravel_index(d.argmax(), d.shape); print(f'h {lo}…{hi}: największe wolne koło Ø {2 * d.max():.0f} m, środek ({XX[i]:.0f}, {GG[i]:.0f})', end='; ')
    s = z[(GG < 1380) & (np.abs(XX - 9900) < 1500) & (GG > -620)]; print(f'z prostokąta 3,0 × 2,0 km zajęte {s.mean():.0%}', end='; ')
    for sk in (0.3, .5, .7, 1.0):                                            # pół na skali prostokąta przy kanale: szerokość wolna na całej głębokości
        gm = -620 + 2000 * sk; kol = ~(z & (GG > -620) & (GG < gm)).any(0); k = np.flatnonzero(np.diff(np.r_[0, kol.astype(int), 0])); L = [(a, b_) for a, b_ in zip(k[::2], k[1::2])]; a, b_ = max(L, key=lambda e: e[1] - e[0]) if L else (0, 0); print(f'do {2 * sk:.1f} km w głąb: szer. {(b_ - a) * KR:.0f} m (x {x[a]:.0f}…{x[min(b_, len(x) - 1)]:.0f})', end='; ')
    print()
KAT = M.REPO / '.tmp/miasto-rozrywki/projekt/wzory'
for i in range(4): v = np.load(KAT / f'fala{i}.npz')['v']; m = v[:, 2] < 60; print('fala', i, 'promień przy ziemi', np.hypot(v[m, 0], v[m, 1]).max().round(), 'x', v[m, 0].min().round(), v[m, 0].max().round(), 'y', v[m, 1].min().round(), v[m, 1].max().round(), 'wysokość', v[:, 2].max().round())
for n in ('perla', 'grzywacz', 'lisc0', 'kaskada'): v = np.load(KAT / f'{n}.npz')['v']; print(n, v.min(0).round(), v.max(0).round())
