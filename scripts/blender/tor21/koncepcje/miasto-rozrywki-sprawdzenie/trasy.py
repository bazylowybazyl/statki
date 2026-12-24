# Trasy promów, jachtów i liniowców, pas gracza, szyb okrętów i otwór Koła wobec wszystkich brył miasta; budynki powtarzalne wobec jedynych i podłóg.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
M.atrapy()
import uklad as U, swiatla as W, kolejka as F, bryly_parku as BP, park as PK
from rysunek import trojkaty
K = M.klocki(); p, o, nz = K['p'], K['o'], K['nazwy']; H = {f'hologram {n}': W.trojkaty_hologramu(n, 3.0)[0] for n in W.HOLOGRAMY}; S = {f'park {n}': M.chmura(trojkaty(b)[0], 8.0)[0] for n, b in BP.wszystko()}
for n, Q, sz, wy in U.trasy():
    L = np.linalg.norm(np.diff(Q, axis=0), axis=1).sum(); q = Q[(np.linspace(0, len(Q) - 1, max(2, int(L / 25)))).astype(int)]; w = {}
    for zr, (X, naz) in {'miasto': (p, None), **{k: (v, k) for k, v in H.items()}, **{k: (v, k) for k, v in S.items()}}.items():
        lo, hi = Q.min(0) - (sz, sz, wy), Q.max(0) + (sz, sz, wy); j = np.nonzero(((X > lo) & (X < hi)).all(1))[0]
        for a in range(0, len(j), 20000):
            e = X[j[a:a + 20000]]; d = np.hypot(e[:, None, 0] - q[None, :, 0], e[:, None, 1] - q[None, :, 1]); m = (d < sz) & (np.abs(e[:, None, 2] - q[None, :, 2]) < wy); t = m.any(1)
            for i in np.nonzero(t)[0]: k = naz or str(nz[o[j[a + i]]]); r = m[i].argmax() / len(q); w.setdefault(k, []).append((r, *e[i]))
    print(f'{n} ({L / 1000:.1f} km):', {k: (len(v), 'udział drogi %.2f…%.2f' % (min(a[0] for a in v), max(a[0] for a in v)), np.round(np.median([a[1:] for a in v], 0)).astype(int).tolist()) for k, v in w.items()} or 'wolna')
print('pas gracza (g < −1060, h > −1900):', {str(nz[k]): int(((o == k) & (p[:, 1] < -1060) & (p[:, 2] > -1900)).sum()) for k in np.unique(o[(p[:, 1] < -1060) & (p[:, 2] > -1900)])} or 'pusty')
m = (np.abs(p[:, 0] - 9900) < 1500) & (p[:, 1] < 1380) & (p[:, 2] < 26) & (p[:, 2] > -1900) & (p[:, 1] > -620); print('szyb okrętów, bryły w środku:', {str(nz[k]): (int((m & (o == k)).sum()), np.round(np.median(p[m & (o == k)], 0)).astype(int).tolist()) for k in np.unique(o[m])} or 'pusty')
u, v = U.w_osi(p[:, 0].astype(float), p[:, 1].astype(float), U.KOLO['s']); r = np.hypot(v, p[:, 2] - U.KOLO['h']); m = (np.abs(u) < 130) & (r < 1400) & (p[:, 2] > 230); print('otwór Koła nad mostem:', {str(nz[k]): int((m & (o == k)).sum()) for k in np.unique(o[m])} or 'pusty')
# budynki w budynkach: punkty jednego obiektu wewnątrz kolumny (8 m) innego, wspólne wysokości
jed = {f'PN {q[0]}' for q in U.JEDYNE}; kl = lambda X: (np.floor(X[:, 0] / 12).astype(np.int64) << 40) | (np.floor(X[:, 1] / 12).astype(np.int64) + 4096 << 20) | (np.floor(X[:, 2] / 12).astype(np.int64) + 4096); KK = kl(p.astype(float)); print('styki brył (wspólne sześciany 12 m, od 30):')
naz = [i for i, n in enumerate(nz) if any(str(n).startswith(q) for q in ('PN wydmy', 'PN Fala', 'PN falochron', 'PN lisc', 'PN posesje', 'PN krople', 'PN Kaskada', 'PN bastion', 'PN atr')) or str(n) in jed]; Z = {i: np.unique(KK[o == i]) for i in naz}
for a, i in enumerate(naz):
    for k in naz[a + 1:]:
        c = np.intersect1d(Z[i], Z[k], assume_unique=True)
        if len(c) >= 30: m = (o == k) & np.isin(KK, c); print('  ', nz[i], '×', nz[k], len(c), 'przy', np.round(p[m].mean(0)).astype(int).tolist(), 'zakres x', p[m][:, 0].min().round(), p[m][:, 0].max().round())
