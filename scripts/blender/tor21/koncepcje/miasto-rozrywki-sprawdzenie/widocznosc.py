# Czy skład widać w każdym z ośmiu kadrów przelotu: piksele wagonów po zasłonięciu przez miasto i okręt, dla wielu chwil rozkładu.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
M.atrapy()
import rysunek as RY, kolejka as F
K = F.SKLAD; ob = F.czas_obiegu()
def pudlo_okretu(oko):
    """Głębia pudła Atlasa 1698 × 594 × 376 w ramie okrętu z kadru."""
    m = np.asarray(oko.k['okret'], float); g = np.stack(np.meshgrid(np.linspace(-849, 849, 230), np.linspace(-200, 200, 60), np.linspace(-120, 120, 40), indexing='ij'), -1).reshape(-1, 3); p = g @ m[:3, :3].T + m[:3, 3]; d = p - oko.o; z = d @ oko.f; px, py = oko.W / 2 + oko.F * (d @ oko.r) / z, oko.H / 2 - oko.F * (d @ oko.u) / z; n = np.zeros((oko.H, oko.W), bool); X, Y = px.astype(int), py.astype(int); w = (X >= 0) & (X < oko.W) & (Y >= 0) & (Y < oko.H) & (z > 10)
    for a in range(-3, 4):
        for b in range(-3, 4): n[np.clip(Y[w] + a, 0, oko.H - 1), np.clip(X[w] + b, 0, oko.W - 1)] = True
    return n
for x in (0, 3000, 6000, 9000, 12000, 16000, 21000, 27000):
    oko = RY.Oko(RY.kadr_gry(float(x))); oko.miasto(); zb = oko.zb.reshape(oko.H, oko.W); ok = pudlo_okretu(oko); W = []
    for t in np.linspace(0, ob / F.SKLADOW, 12, endpoint=False):
        S = F.polozenie(t, np.arange(F.SKLADOW)); L = []
        for s in S:
            q = s + np.linspace(-F.DL_SKLADU / 2, F.DL_SKLADU / 2, 160); P, T_, R, U_ = F.ramka(q); X = np.concatenate([P + R * b + U_ * h for b in np.linspace(-13.5, 13.5, 9) for h in np.linspace(-14, 6, 7)]); px, py, z = oko.rzut(X); w = (z > 25) & (px >= 0) & (px < oko.W - 1) & (py >= 0) & (py < oko.H - 1)
            if not w.any(): continue
            a, b = px[w].astype(int), py[w].astype(int); wid = (z[w] < zb[b, a] + 30) & ~ok[b, a]; n = len(np.unique(b[wid] * oko.W + a[wid]))
            if n: L.append((n, round(float(np.hypot(np.ptp(px[w][wid]), np.ptp(py[w][wid])))), round(float(np.median(z[w])))))
        W.append(sorted(L, reverse=True))
    ile = [sum(q[0] >= 12 and q[1] >= 6 for q in w) for w in W]; naj = [w[0] if w else (0, 0, 0) for w in W]; print(f'x = {x / 1000:4.0f} km: widocznych składów {min(ile)}…{max(ile)}; największy w kadrze: od {min(naj)} do {max(naj)}  (piksele, długość px, odległość m)')
