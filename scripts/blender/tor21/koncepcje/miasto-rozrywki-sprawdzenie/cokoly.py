# Ile podłogi świetlnej chowa się pod modelem budynku (powierzchnie modelu od 0,2 do 14 m nad polem) i do jakiego promienia sięga jego przyziemie.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
import uklad as U, swiatla as W
KAT = M.REPO / '.tmp/miasto-rozrywki/projekt/wzory'; WODNE = dict(lodzik=U.H_WODY + 4, zagiel=float(U.h_pietra(8)), stepka=U.PIETRA[2][1] + 14); KR = 4.0
for n in ('wir', 'meduza', 'wachlarz', 'lodzik', 'manta', 'perla', 'zagiel', 'grzywacz'):
    x0, g0, kt = W._miejsce(n); a = math.radians(kt); v = np.load(KAT / f'{n}.npz')['v'].reshape(-1, 3, 3).astype(float); h = WODNE.get(n, U.H_BULWARU if n == 'manta' else float(U.wysokosc(np.array([x0]), np.array([g0]))[0])); K = W.komorki(n); C = K['Q'].mean(1); hp = np.median(C[:, 2])
    t = v[v[:, :, 2].min(1) < 20]; p = np.concatenate([M.chmura(t[i:i + 40000], 3.0)[0] for i in range(0, len(t), 40000)]).astype(float); q = np.column_stack([x0 + p[:, 0] * math.cos(a) + p[:, 1] * math.sin(a), g0 + p[:, 0] * math.sin(a) - p[:, 1] * math.cos(a), h + p[:, 2]]); kl = lambda x, g: (np.floor(x / KR).astype(np.int64) << 24) + np.floor(g / KR).astype(np.int64); dod = C[:, 2]; k = kl(C[:, 0], C[:, 1])
    # najwyższa niska powierzchnia modelu w komórce (do 14 m nad podłogą) i najniższa
    d = q[:, 2] - hp; m = (d > .2) & (d < 14); kq = np.unique(kl(q[m, 0], q[m, 1])); s = np.isin(k, kq); Q = K['Q']; e1, e2 = Q[:, 2] - Q[:, 0], Q[:, 3] - Q[:, 1]; pw = .5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 1e4; r = np.hypot(q[m, 0] - x0, q[m, 1] - g0); X, Y = p[m, 0], p[m, 1]
    print(f'{n:9} zero modelu h {h:.1f}, podłoga h {hp:.1f}; podłoga {pw.sum():.1f} ha, pod modelem {pw[s].sum():.1f} ha ({pw[s].sum() / pw.sum():.0%}); przyziemie modelu: x {X.min():.0f}…{X.max():.0f}, y {Y.min():.0f}…{Y.max():.0f}, promień do {r.max():.0f}; h nad podłogą mediana {np.median(d[m]):.1f}; r0 w projekcie {W.PODLOGI[n].get("r0")}')
